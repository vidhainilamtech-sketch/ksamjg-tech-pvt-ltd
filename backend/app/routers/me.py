"""Self-service for field staff logins linked to an employee: own attendance & work only, never salary."""
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from ..auth import get_current_user
from ..database import get_db
from ..models import Attendance, Employee, Station, Shift, WorkLog, User

router = APIRouter(prefix="/api/me")


def _emp(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Employee:
    if not user.employee_id:
        raise HTTPException(404, "This login is not linked to an employee")
    e = db.get(Employee, user.employee_id)
    if not e:
        raise HTTPException(404, "Employee not found")
    return e


def _day(a: Attendance) -> dict:  # no money fields
    return {"id": a.id, "date": a.date, "station_name": a.station.name if a.station else "", "station_code": a.station.code if a.station else "",
            "shift_type": a.shift.shift_type if a.shift else "", "shift_details": a.shift.details if a.shift else "",
            "half_day": bool(a.half_day), "absent": bool(a.absent), "check_in": a.check_in, "check_out": a.check_out}


@router.get("/summary")
def summary(date_from: date, date_to: date, emp: Employee = Depends(_emp), db: Session = Depends(get_db)):
    rng = Attendance.date.between(date_from, date_to) & (Attendance.absent == False)  # noqa: E712
    days = db.scalar(select(func.count()).select_from(Attendance).where(Attendance.employee_id == emp.id, rng)) or 0
    by_station = db.execute(select(Station.name, func.count()).join(Attendance, Attendance.station_id == Station.id)
                            .where(Attendance.employee_id == emp.id, rng).group_by(Station.name).order_by(func.count().desc())).all()
    by_shift = db.execute(select(Shift.shift_type, Shift.details, func.count()).join(Attendance, Attendance.shift_id == Shift.id)
                          .where(Attendance.employee_id == emp.id, rng).group_by(Shift.shift_type, Shift.details)).all()
    logs = db.scalar(select(func.count()).select_from(WorkLog).where(WorkLog.employee_id == emp.id,
                                                                    WorkLog.date.between(date_from, date_to))) or 0
    total_days = (date_to - date_from).days + 1
    upto = min(date_to, date.today())
    elapsed = max(0, (upto - date_from).days + 1)
    return {"employee": {"name": emp.name, "emp_code": emp.emp_code, "designation": emp.designation_name},
            "days_present": days, "days_in_range": total_days, "days_elapsed": elapsed, "work_reports": logs,
            "by_station": [{"name": n, "count": c} for n, c in by_station],
            "by_shift": [{"shift_type": t, "details": d, "count": c} for t, d, c in by_shift]}


@router.get("/attendance")
def my_attendance(date_from: date | None = None, date_to: date | None = None, page: int = 1,
                  page_size: int = Query(10, le=400), emp: Employee = Depends(_emp), db: Session = Depends(get_db)):
    stmt = select(Attendance).where(Attendance.employee_id == emp.id)
    if date_from:
        stmt = stmt.where(Attendance.date >= date_from)
    if date_to:
        stmt = stmt.where(Attendance.date <= date_to)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Attendance.date.desc()).offset((max(page, 1) - 1) * page_size).limit(page_size)).all()
    return {"items": [_day(a) for a in rows], "total": total, "page": page, "page_size": page_size}


@router.get("/profile")
def my_profile(emp: Employee = Depends(_emp)):
    """Own bio details as entered by the manager – never any salary field."""
    return {"name": emp.name, "emp_code": emp.emp_code, "designation": emp.designation_name, "dob": emp.dob,
            "joining_date": emp.joining_date, "id_no": emp.id_no, "notes": emp.notes, "gender": emp.gender, "blood_group": emp.blood_group, "status": emp.status,
            "has_aadhaar": bool(emp.aadhaar_file), "has_idcard": bool(emp.pan_file)}


@router.get("/documents/{kind}")
def my_document(kind: str, emp: Employee = Depends(_emp)):
    from fastapi.responses import FileResponse
    from .employees import UPLOAD_DIR, ALLOWED
    col = {"aadhaar": "aadhaar_file", "idcard": "pan_file"}.get(kind)
    name = getattr(emp, col) if col else None
    if not name or not (UPLOAD_DIR / name).is_file():
        raise HTTPException(404, "Document not found")
    path = UPLOAD_DIR / name
    ext = path.suffix.lower()
    return FileResponse(path, media_type={**ALLOWED, ".pdf": "application/pdf"}.get(ext, "application/octet-stream"),
                        filename=f"{emp.emp_code}_{kind}{ext}")
