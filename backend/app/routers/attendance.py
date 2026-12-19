import calendar
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from ..auth import require
from ..database import get_db
from ..models import Attendance, Employee, Station, Shift, User, Holiday
from ..pagination import paginate
from .. import schemas

router = APIRouter(prefix="/api/attendance")


def out(a: Attendance) -> dict:
    return {"id": a.id, "employee_id": a.employee_id, "emp_code": a.employee.emp_code, "employee_name": a.employee.name,
            "designation_name": a.employee.designation_name,
            "date": a.date, "station_id": a.station_id, "station_name": a.station.name if a.station else "",
            "station_code": a.station.code if a.station else "",
            "shift_id": a.shift_id, "shift_type": a.shift.shift_type if a.shift else "", "shift_details": a.shift.details if a.shift else "",
            "shift_extra_pay": True, "half_day": bool(a.half_day), "absent": bool(a.absent), "check_in": a.check_in, "check_out": a.check_out,
            "per_day_salary": a.per_day_salary, "extra_amount": a.extra_amount, "amount": a.amount}


def with_paid(rows: list[dict], db: Session) -> list[dict]:
    """Tag each attendance day as covered by a paid salary period or not."""
    from .salary import paid_days
    periods = paid_days(db, {r["employee_id"] for r in rows})
    for r in rows:
        r["paid"] = any(a <= r["date"] <= b for a, b in periods.get(r["employee_id"], []))
    return rows


def _month(month: str) -> tuple[date, date]:
    try:
        y, m = (int(x) for x in month.split("-"))
        return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])
    except Exception:
        raise HTTPException(400, "month must be YYYY-MM")


@router.get("/register")
def register(month: str, q: str = "", sort: str = "name", order: str = "asc", page: int = 1,
             page_size: int = Query(25, le=100), user: User = Depends(require("attendance")),
             db: Session = Depends(get_db)):
    """Grid data: employees (rows, paginated) × days of month (columns, newest first)."""
    start, end = _month(month)
    days = [end - timedelta(days=i) for i in range((end - start).days + 1)]  # DESC
    # Active employees, plus inactive ones who have attendance in this month (history stays visible).
    has_marks = select(Attendance.employee_id).where(Attendance.date.between(start, end))
    stmt = select(Employee).where(or_(Employee.status == "active", Employee.id.in_(has_marks)))
    if q:
        stmt = stmt.where(or_(Employee.name.ilike(f"%{q}%"), Employee.emp_code.ilike(f"%{q}%")))
    sort_map = {"name": Employee.name, "emp_code": Employee.emp_code}
    rows, total, page, page_size = paginate(db, stmt, sort_map, sort, order, page, page_size, "name", [Employee.id.asc()])
    emps = [r[0] for r in rows]
    marks: dict[int, dict] = {e.id: {} for e in emps}
    if emps:
        for a in db.scalars(select(Attendance).where(Attendance.employee_id.in_(marks.keys()),
                                                     Attendance.date.between(start, end))).all():
            marks[a.employee_id][a.date.isoformat()] = out(a)
    return {
        "days": [d.isoformat() for d in days],
        "today": date.today().isoformat(),
        "holidays": {h.date.isoformat(): h.name for h in db.scalars(select(Holiday).where(Holiday.date.between(start, end))).all()},
        "items": [{"id": e.id, "emp_code": e.emp_code, "name": e.name, "designation_name": e.designation_name,
                   "per_day_salary": e.per_day_salary, "salary_type": e.salary_type,
                   "status": e.status, "marks": marks[e.id],
                   "present": sum(1 for m in marks[e.id].values() if not m["absent"])} for e in emps],
        "total": total, "page": page, "page_size": page_size,
    }


@router.get("", response_model=schemas.Page[schemas.AttendanceOut])
def records(q: str = "", station_id: int | None = None, employee_id: int | None = None, shift_id: int | None = None,
            date_from: date | None = None, date_to: date | None = None,
            sort: str = "date", order: str = "desc", page: int = 1, page_size: int = Query(10, le=100),
            user: User = Depends(require("attendance", "reports")), db: Session = Depends(get_db)):
    stmt = (select(Attendance).join(Employee, Attendance.employee_id == Employee.id)
            .outerjoin(Station, Attendance.station_id == Station.id).outerjoin(Shift, Attendance.shift_id == Shift.id))
    if q:
        stmt = stmt.where(or_(Employee.name.ilike(f"%{q}%"), Employee.emp_code.ilike(f"%{q}%")))
    if station_id:
        stmt = stmt.where(Attendance.station_id == station_id)
    if employee_id:
        stmt = stmt.where(Attendance.employee_id == employee_id)
    if shift_id:
        stmt = stmt.where(Attendance.shift_id == shift_id)
    if date_from:
        stmt = stmt.where(Attendance.date >= date_from)
    if date_to:
        stmt = stmt.where(Attendance.date <= date_to)
    sort_map = {"date": Attendance.date, "emp_code": Employee.emp_code, "employee_name": Employee.name,
                "station_name": Station.name, "shift_type": Shift.shift_type, "check_in": Attendance.check_in,
                "check_out": Attendance.check_out, "amount": Attendance.amount}
    # Newest date first by default, and as the tiebreaker under any other sort.
    rows, total, page, page_size = paginate(db, stmt, sort_map, sort, order, page, page_size, "date",
                                            [Attendance.date.desc(), Attendance.id.desc()])
    return {"items": with_paid([out(r[0]) for r in rows], db), "total": total, "page": page, "page_size": page_size}


@router.post("", response_model=schemas.AttendanceOut)
def mark(body: schemas.AttendanceIn, user: User = Depends(require("attendance")), db: Session = Depends(get_db)):
    """Mark (or update) an employee as present on a date."""
    if body.date > date.today():
        raise HTTPException(400, "Attendance cannot be marked for a future date")
    emp = db.get(Employee, body.employee_id)
    if not emp:
        raise HTTPException(404, "Employee not found")
    # Only "present" is required; station and shift are optional.
    station = db.get(Station, body.station_id) if body.station_id else None
    shift = db.get(Shift, body.shift_id) if body.shift_id else None
    if (body.station_id and not station) or (body.shift_id and not shift):
        raise HTTPException(400, "Choose a valid station and shift")
    a = db.scalar(select(Attendance).where(Attendance.employee_id == emp.id, Attendance.date == body.date))
    if not a:
        if (station and not station.is_active) or (shift and not shift.is_active):
            raise HTTPException(400, "Station or shift is inactive")
        # Fixed monthly staff: the day itself adds nothing (salary is fixed); only a DS extra counts.
        a = Attendance(employee_id=emp.id, date=body.date,
                       per_day_salary=emp.per_day_salary if emp.salary_type == "daily" else 0)
        db.add(a)
    if body.absent:  # absent day: no station / shift / time / pay
        station = shift = None
        body.half_day, body.check_in, body.check_out, body.extra_amount = False, None, None, 0
    a.station_id, a.shift_id = (station.id if station else None), (shift.id if shift else None)
    a.absent = body.absent
    a.half_day = body.half_day
    a.check_in, a.check_out = body.check_in, body.check_out  # check-out before check-in = overnight shift
    # Day's pay = per-day salary + extra (extra only allowed on shifts like DS that ask for it).
    a.extra_amount = round(body.extra_amount or 0, 2)  # extra allowed on every shift
    a.amount = 0.0 if a.absent else round(a.per_day_salary * (0.5 if a.half_day else 1) + a.extra_amount, 2)
    a.marked_by = user.id
    db.commit()
    db.refresh(a)
    return out(a)


@router.delete("/{aid}")
def unmark(aid: int, user: User = Depends(require("attendance")), db: Session = Depends(get_db)):
    a = db.get(Attendance, aid)
    if not a:
        raise HTTPException(404, "Attendance record not found")
    db.delete(a)
    db.commit()
    return {"ok": True}


@router.get("/employees")
def employee_options(user: User = Depends(require("attendance")), db: Session = Depends(get_db)):
    return [{"id": e.id, "emp_code": e.emp_code, "name": e.name, "per_day_salary": e.per_day_salary}
            for e in db.scalars(select(Employee).where(Employee.status == "active").order_by(Employee.name)).all()]
