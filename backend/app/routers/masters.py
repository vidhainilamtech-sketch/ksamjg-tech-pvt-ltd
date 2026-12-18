"""Stations and shifts."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session
from ..auth import require
from ..database import get_db
from ..models import Station, Shift, Attendance, User, Designation, Employee
from ..pagination import paginate
from .. import schemas

router = APIRouter(prefix="/api")


# ---------------- Stations ----------------
ST_SORT = {"name": Station.name, "code": Station.code, "is_active": Station.is_active}


@router.get("/stations", response_model=schemas.Page[schemas.StationOut])
def list_stations(q: str = "", sort: str = "name", order: str = "asc", page: int = 1,
                  page_size: int = Query(10, le=100), user: User = Depends(require("stations")),
                  db: Session = Depends(get_db)):
    stmt = select(Station)
    if q:
        stmt = stmt.where(or_(Station.name.ilike(f"%{q}%"), Station.code.ilike(f"%{q}%")))
    rows, total, page, page_size = paginate(db, stmt, ST_SORT, sort, order, page, page_size, "name", [Station.id.asc()])
    return {"items": [r[0] for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/stations/options", response_model=list[schemas.StationOut])
def station_options(user: User = Depends(require("attendance", "stations", "reports")), db: Session = Depends(get_db)):
    return db.scalars(select(Station).where(Station.is_active).order_by(Station.name)).all()


def _dup_station(db: Session, code: str, exclude: int | None = None):
    stmt = select(Station).where(func.upper(Station.code) == code.upper())
    if exclude:
        stmt = stmt.where(Station.id != exclude)
    if db.scalar(stmt):
        raise HTTPException(400, f"Station code {code} already exists")


@router.post("/stations", response_model=schemas.StationOut, status_code=201)
def create_station(body: schemas.StationIn, user: User = Depends(require("stations")), db: Session = Depends(get_db)):
    _dup_station(db, body.code)
    s = Station(**body.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@router.post("/stations/bulk")
def bulk_stations(body: schemas.StationBulk, user: User = Depends(require("stations")), db: Session = Depends(get_db)):
    """Add many stations at once; skips codes that already exist."""
    existing = {c.upper() for c in db.scalars(select(Station.code)).all()}
    added, skipped = 0, []
    for s in body.stations:
        if s.code.upper() in existing:
            skipped.append(s.code)
            continue
        db.add(Station(**s.model_dump()))
        existing.add(s.code.upper())
        added += 1
    db.commit()
    return {"added": added, "skipped": skipped}


@router.put("/stations/{sid}", response_model=schemas.StationOut)
def update_station(sid: int, body: schemas.StationIn, user: User = Depends(require("stations")),
                   db: Session = Depends(get_db)):
    s = db.get(Station, sid)
    if not s:
        raise HTTPException(404, "Station not found")
    _dup_station(db, body.code, sid)
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    db.commit()
    db.refresh(s)
    return s


@router.delete("/stations/{sid}")
def delete_station(sid: int, user: User = Depends(require("stations")), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete. Use Hide instead.")
    s = db.get(Station, sid)
    if not s:
        raise HTTPException(404, "Station not found")
    if db.scalar(select(func.count()).select_from(Attendance).where(Attendance.station_id == sid)):
        raise HTTPException(400, "Station is used in attendance records. Mark it inactive instead.")
    db.delete(s)
    db.commit()
    return {"ok": True}


# ---------------- Shifts ----------------
SH_SORT = {"shift_type": Shift.shift_type, "details": Shift.details, "start_time": Shift.start_time,
           "extra_pay": Shift.extra_pay, "is_active": Shift.is_active}


@router.get("/shifts", response_model=schemas.Page[schemas.ShiftOut])
def list_shifts(q: str = "", sort: str = "shift_type", order: str = "asc", page: int = 1,
                page_size: int = Query(10, le=100), user: User = Depends(require("shifts")),
                db: Session = Depends(get_db)):
    stmt = select(Shift)
    if q:
        stmt = stmt.where(or_(Shift.shift_type.ilike(f"%{q}%"), Shift.details.ilike(f"%{q}%")))
    rows, total, page, page_size = paginate(db, stmt, SH_SORT, sort, order, page, page_size, "shift_type", [Shift.id.asc()])
    return {"items": [r[0] for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/shifts/options", response_model=list[schemas.ShiftOut])
def shift_options(user: User = Depends(require("attendance", "shifts", "reports")), db: Session = Depends(get_db)):
    return db.scalars(select(Shift).where(Shift.is_active).order_by(Shift.shift_type)).all()


def _dup_shift(db: Session, t: str, exclude: int | None = None):
    stmt = select(Shift).where(func.upper(Shift.shift_type) == t.upper())
    if exclude:
        stmt = stmt.where(Shift.id != exclude)
    if db.scalar(stmt):
        raise HTTPException(400, f"Shift type {t} already exists")


@router.post("/shifts", response_model=schemas.ShiftOut, status_code=201)
def create_shift(body: schemas.ShiftIn, user: User = Depends(require("shifts")), db: Session = Depends(get_db)):
    _dup_shift(db, body.shift_type)
    s = Shift(**body.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@router.put("/shifts/{sid}", response_model=schemas.ShiftOut)
def update_shift(sid: int, body: schemas.ShiftIn, user: User = Depends(require("shifts")), db: Session = Depends(get_db)):
    s = db.get(Shift, sid)
    if not s:
        raise HTTPException(404, "Shift not found")
    _dup_shift(db, body.shift_type, sid)
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    db.commit()
    db.refresh(s)
    return s


@router.delete("/shifts/{sid}")
def delete_shift(sid: int, user: User = Depends(require("shifts")), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete. Use Hide instead.")
    s = db.get(Shift, sid)
    if not s:
        raise HTTPException(404, "Shift not found")
    if db.scalar(select(func.count()).select_from(Attendance).where(Attendance.shift_id == sid)):
        raise HTTPException(400, "Shift is used in attendance records. Mark it inactive instead.")
    db.delete(s)
    db.commit()
    return {"ok": True}


# ---------------- Designations (employee job roles) ----------------
DG_SORT = {"name": Designation.name, "code": Designation.code, "is_active": Designation.is_active}


@router.get("/designations", response_model=schemas.Page[schemas.DesignationOut])
def list_designations(q: str = "", sort: str = "name", order: str = "asc", page: int = 1,
                      page_size: int = Query(10, le=100), user: User = Depends(require("employees")),
                      db: Session = Depends(get_db)):
    stmt = select(Designation)
    if q:
        stmt = stmt.where(or_(Designation.name.ilike(f"%{q}%"), Designation.code.ilike(f"%{q}%")))
    rows, total, page, page_size = paginate(db, stmt, DG_SORT, sort, order, page, page_size, "name", [Designation.id.asc()])
    return {"items": [r[0] for r in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/designations/options", response_model=list[schemas.DesignationOut])
def designation_options(user: User = Depends(require("employees", "attendance", "reports")), db: Session = Depends(get_db)):
    return db.scalars(select(Designation).where(Designation.is_active).order_by(Designation.name)).all()


def _dup_designation(db: Session, code: str, exclude: int | None = None):
    stmt = select(Designation).where(func.upper(Designation.code) == code.upper())
    if exclude:
        stmt = stmt.where(Designation.id != exclude)
    if db.scalar(stmt):
        raise HTTPException(400, f"Designation code {code} already exists")


@router.post("/designations", response_model=schemas.DesignationOut, status_code=201)
def create_designation(body: schemas.DesignationIn, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    _dup_designation(db, body.code)
    d = Designation(**body.model_dump())
    db.add(d)
    db.commit()
    db.refresh(d)
    return d


@router.put("/designations/{did}", response_model=schemas.DesignationOut)
def update_designation(did: int, body: schemas.DesignationIn, user: User = Depends(require("employees")),
                       db: Session = Depends(get_db)):
    d = db.get(Designation, did)
    if not d:
        raise HTTPException(404, "Designation not found")
    _dup_designation(db, body.code, did)
    for k, v in body.model_dump().items():
        setattr(d, k, v)
    db.commit()
    db.refresh(d)
    return d


@router.delete("/designations/{did}")
def delete_designation(did: int, user: User = Depends(require("employees")), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete. Use Hide instead.")
    d = db.get(Designation, did)
    if not d:
        raise HTTPException(404, "Designation not found")
    if db.scalar(select(func.count()).select_from(Employee).where(Employee.designation_id == did)):
        raise HTTPException(400, "Designation is assigned to employees. Mark it inactive instead.")
    db.delete(d)
    db.commit()
    return {"ok": True}
