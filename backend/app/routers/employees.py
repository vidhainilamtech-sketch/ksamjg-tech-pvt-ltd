import os
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session
from ..auth import require
from ..database import get_db
from ..models import Employee, Attendance, User, Designation
from ..pagination import paginate
from .. import schemas

router = APIRouter(prefix="/api/employees")

# Private folder — documents are never served statically, only through the permission-checked endpoint.
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", Path(__file__).resolve().parents[2] / "uploads" / "employees"))
ALLOWED = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}
MAX_BYTES = 5 * 1024 * 1024
KINDS = {"aadhaar": "aadhaar_file", "pan": "pan_file", "idcard": "pan_file"}  # pan_file column now holds the ID card photo

SORT = {"emp_code": Employee.emp_code, "name": Employee.name, "designation_name": Designation.name, "dob": Employee.dob, "gender": Employee.gender,
        "blood_group": Employee.blood_group, "per_day_salary": Employee.per_day_salary, "salary_type": Employee.salary_type, "status": Employee.status}


def out(e: Employee, db: Session | None = None, viewer: User | None = None) -> dict:
    d = schemas.EmployeeOut.model_validate(e).model_dump()
    d.update(designation_name=e.designation_name, has_aadhaar=bool(e.aadhaar_file), has_pan=bool(e.pan_file))
    if db is not None:
        from .salary import paid_till
        d["paid_till"] = paid_till(db, e.id)
    if viewer is not None and viewer.employee_id == e.id:  # never show anyone their own salary
        d.update(per_day_salary=0, monthly_salary=0)
    return d


def _next_code(db: Session) -> str:
    n = (db.scalar(select(func.max(Employee.id))) or 0) + 1
    while db.scalar(select(Employee).where(Employee.emp_code == f"KSE{n:04d}")):
        n += 1
    return f"KSE{n:04d}"


@router.get("", response_model=schemas.Page[schemas.EmployeeOut])
def list_employees(q: str = "", status: str = "", sort: str = "name", order: str = "asc", page: int = 1,
                   page_size: int = Query(10, le=100), user: User = Depends(require("employees")),
                   db: Session = Depends(get_db)):
    stmt = select(Employee).outerjoin(Designation, Employee.designation_id == Designation.id)
    if q:
        stmt = stmt.where(or_(Employee.name.ilike(f"%{q}%"), Employee.emp_code.ilike(f"%{q}%"), Designation.name.ilike(f"%{q}%")))
    if status:
        stmt = stmt.where(Employee.status == status)
    rows, total, page, page_size = paginate(db, stmt, SORT, sort, order, page, page_size, "name", [Employee.id.asc()])
    return {"items": [out(r[0], db, user) for r in rows], "total": total, "page": page, "page_size": page_size}


def _check_designation(db: Session, did: int):
    if not db.get(Designation, did):
        raise HTTPException(400, "Choose a valid designation")


@router.post("", response_model=schemas.EmployeeOut, status_code=201)
def create_employee(body: schemas.EmployeeIn, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    _check_designation(db, body.designation_id)
    code = (body.emp_code or "").upper() or _next_code(db)
    if db.scalar(select(Employee).where(Employee.emp_code == code)):
        raise HTTPException(400, f"Employee code {code} already exists")
    e = Employee(**body.model_dump(exclude={"emp_code"}), emp_code=code)
    db.add(e)
    db.commit()
    db.refresh(e)
    return out(e)


@router.put("/{eid}", response_model=schemas.EmployeeOut)
def update_employee(eid: int, body: schemas.EmployeeIn, user: User = Depends(require("employees")),
                    db: Session = Depends(get_db)):
    e = db.get(Employee, eid)
    if not e:
        raise HTTPException(404, "Employee not found")
    _check_designation(db, body.designation_id)
    code = (body.emp_code or e.emp_code).upper()
    if code != e.emp_code and db.scalar(select(Employee).where(Employee.emp_code == code)):
        raise HTTPException(400, f"Employee code {code} already exists")
    for k, v in body.model_dump(exclude={"emp_code"}).items():
        setattr(e, k, v)
    e.emp_code = code
    db.commit()
    db.refresh(e)
    return out(e)


@router.delete("/{eid}")
def delete_employee(eid: int, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete. Use Hide instead.")
    e = db.get(Employee, eid)
    if not e:
        raise HTTPException(404, "Employee not found")
    if db.scalar(select(func.count()).select_from(Attendance).where(Attendance.employee_id == eid)):
        raise HTTPException(400, "Employee has attendance records. Set status to Inactive instead.")
    for kind in KINDS.values():
        if getattr(e, kind):
            (UPLOAD_DIR / getattr(e, kind)).unlink(missing_ok=True)
    db.delete(e)
    db.commit()
    return {"ok": True}


@router.post("/{eid}/documents/{kind}", response_model=schemas.EmployeeOut)
async def upload_document(eid: int, kind: str, file: UploadFile = File(...),
                          user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    if kind not in KINDS:
        raise HTTPException(400, "Document type must be aadhaar or idcard")
    e = db.get(Employee, eid)
    if not e:
        raise HTTPException(404, "Employee not found")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(400, "Only photos (JPG or PNG) are allowed")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(400, "File is larger than 5 MB")
    if not data:
        raise HTTPException(400, "File is empty")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{eid}_{kind}_{uuid.uuid4().hex}{ext}"  # never trust the client filename
    (UPLOAD_DIR / name).write_bytes(data)
    if old := getattr(e, KINDS[kind]):
        (UPLOAD_DIR / old).unlink(missing_ok=True)
    setattr(e, KINDS[kind], name)
    db.commit()
    db.refresh(e)
    return out(e)


@router.get("/{eid}/documents/{kind}")
def download_document(eid: int, kind: str, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    e = db.get(Employee, eid)
    if kind not in KINDS or not e or not getattr(e, KINDS[kind]):
        raise HTTPException(404, "Document not found")
    name = getattr(e, KINDS[kind])
    path = UPLOAD_DIR / name
    if not path.is_file():
        raise HTTPException(404, "Document file missing")
    ext = path.suffix.lower()
    return FileResponse(path, media_type={**ALLOWED, ".pdf": "application/pdf"}.get(ext, "application/octet-stream"),
                        filename=f"{e.emp_code}_{kind}{ext}")


@router.delete("/{eid}/documents/{kind}", response_model=schemas.EmployeeOut)
def delete_document(eid: int, kind: str, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    e = db.get(Employee, eid)
    if kind not in KINDS or not e:
        raise HTTPException(404, "Document not found")
    if name := getattr(e, KINDS[kind]):
        (UPLOAD_DIR / name).unlink(missing_ok=True)
        setattr(e, KINDS[kind], None)
        db.commit()
        db.refresh(e)
    return out(e)
