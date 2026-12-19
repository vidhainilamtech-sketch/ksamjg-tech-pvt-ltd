import calendar
import csv
import io
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from ..auth import get_current_user, require
from ..database import get_db
from ..models import Attendance, Employee, Salary, Shift, Station, User, WorkLog

router = APIRouter(prefix="/api/reports")


@router.get("/dashboard")
def dashboard(date_from: date | None = None, date_to: date | None = None,
              user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    today = date.today()
    here = Attendance.absent == False  # noqa: E712  present (or half day) only
    active = db.scalar(select(func.count()).select_from(Employee).where(Employee.status == "active")) or 0
    present = db.scalar(select(func.count()).select_from(Attendance).where(Attendance.date == today, here)) or 0
    by_station = db.execute(select(Station.name, func.count()).join(Attendance, Attendance.station_id == Station.id)
                            .where(Attendance.date == today, here).group_by(Station.name)
                            .order_by(func.count().desc()).limit(8)).all()
    by_shift = db.execute(select(Shift.shift_type, Shift.details, func.count()).join(Attendance, Attendance.shift_id == Shift.id)
                          .where(Attendance.date == today, here).group_by(Shift.shift_type, Shift.details)
                          .order_by(Shift.shift_type)).all()
    m1, m2 = date_from or today.replace(day=1), date_to or today
    if m2 < m1:
        m1, m2 = m2, m1
    custom = bool(date_from or date_to)
    in_month = (Attendance.date.between(m1, m2)) & here
    month_marks = db.scalar(select(func.count()).select_from(Attendance).where(in_month)) or 0
    month_people = db.scalar(select(func.count(func.distinct(Attendance.employee_id))).where(in_month)) or 0
    month_station = db.execute(select(Station.name, func.count()).join(Attendance, Attendance.station_id == Station.id)
                               .where(in_month).group_by(Station.name).order_by(func.count().desc()).limit(8)).all()
    month_work = db.scalar(select(func.count()).select_from(WorkLog).where(WorkLog.date.between(m1, m2))) or 0
    return {
        "month_label": f"{m1:%d %b %Y} – {m2:%d %b %Y}" if custom else today.strftime("%B %Y"),
        "month_from": m1.isoformat(), "month_to": m2.isoformat(),
        "month_marks": month_marks, "month_people": month_people,
        "month_days": (m2 - m1).days + 1, "month_work": month_work,
        "month_by_station": [{"name": n, "count": c} for n, c in month_station],
        "active_employees": active, "present_today": present, "not_marked": max(active - present, 0),
        "stations": db.scalar(select(func.count()).select_from(Station).where(Station.is_active)) or 0,
        "shifts": db.scalar(select(func.count()).select_from(Shift).where(Shift.is_active)) or 0,
        "by_station": [{"name": n, "count": c} for n, c in by_station],
        "by_shift": [{"type": t, "details": d, "count": c} for t, d, c in by_shift],
    }


@router.get("/trend")
def trend(date_from: date, date_to: date, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Employees present per day between two dates (inclusive), max ~1 year."""
    if date_to < date_from:
        date_from, date_to = date_to, date_from
    date_from = max(date_from, date_to - timedelta(days=366))
    counts = dict(db.execute(select(Attendance.date, func.count()).where(Attendance.date.between(date_from, date_to), Attendance.absent == False)  # noqa: E712
                             .group_by(Attendance.date)).all())
    days = (date_to - date_from).days + 1
    return [{"date": (date_from + timedelta(days=i)).isoformat(), "present": counts.get(date_from + timedelta(days=i), 0)}
            for i in range(days)]


def _period(year: int | None, month: int | None, date_from: date | None, date_to: date | None) -> tuple[date, date]:
    """Either an explicit date range (month, quarter, custom…) or a year + month."""
    if date_from and date_to:
        if date_to < date_from:
            raise HTTPException(400, "End date is before start date")
        if (date_to - date_from).days > 366:
            raise HTTPException(400, "Choose a range of at most one year")
        return date_from, date_to
    if not (year and month):
        raise HTTPException(400, "Give year and month, or date_from and date_to")
    return date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1])


def fixed_pay(monthly: float, start: date, end: date) -> float:
    """Fixed monthly salary for a period: full months pay in full, part months pro-rata by calendar days."""
    total, d = 0.0, start
    while d <= end:
        last = date(d.year, d.month, calendar.monthrange(d.year, d.month)[1])
        stop = min(last, end)
        total += monthly * ((stop - d).days + 1) / last.day
        d = stop + timedelta(days=1)
    return total


def _monthly(db: Session, start: date, end: date):
    shifts = db.scalars(select(Shift).order_by(Shift.shift_type)).all()
    counts: dict[int, dict] = {}
    for emp_id, st, n, amt, extra in db.execute(
            select(Attendance.employee_id, Shift.shift_type, func.count(), func.sum(Attendance.amount), func.sum(Attendance.extra_amount))
            .outerjoin(Shift, Attendance.shift_id == Shift.id).where(Attendance.date.between(start, end), Attendance.absent == False)  # noqa: E712
            .group_by(Attendance.employee_id, Shift.shift_type)).all():
        c = counts.setdefault(emp_id, {"days": 0, "earned": 0.0, "extra": 0.0})
        if st:
            c[st] = n
        c["days"] += n
        c["earned"] += float(amt or 0)
        c["extra"] += float(extra or 0)
    rows = []
    for e in db.scalars(select(Employee).order_by(Employee.name)).all():
        c = counts.get(e.id)
        if not c and e.status != "active":
            continue
        c = c or {"days": 0, "earned": 0.0, "extra": 0.0}
        earned = fixed_pay(e.monthly_salary, start, end) + c["extra"] if e.salary_type == "monthly" else c["earned"]
        rows.append({"emp_code": e.emp_code, "name": e.name, "designation": e.designation_name,
                     "salary_type": e.salary_type, "monthly_salary": e.monthly_salary,
                     "per_day_salary": e.per_day_salary, "days": c["days"], "extra": round(c["extra"], 2),
                     "earned": round(earned, 2),
                     "shifts": {s.shift_type: c.get(s.shift_type, 0) for s in shifts}})
    return [s.shift_type for s in shifts], rows


@router.get("/monthly-attendance")
def monthly_attendance(year: int | None = None, month: int | None = Query(None, ge=1, le=12), date_from: date | None = None,
                       date_to: date | None = None, user: User = Depends(require("reports")),
                       db: Session = Depends(get_db)):
    start, end = _period(year, month, date_from, date_to)
    shift_types, rows = _monthly(db, start, end)
    # Payroll adjustments (allowances / deductions / hand-edited salary) flow into the report.
    sal: dict[str, list] = {}
    for s in db.scalars(select(Salary).where(Salary.date_to >= start, Salary.date_from <= end)).all():
        sal.setdefault(s.employee.emp_code, []).append(s)
    for r in rows:
        ss = sal.get(r["emp_code"], [])
        exact = [s for s in ss if s.date_from == start and s.date_to == end]
        if exact:
            r["earned"] = exact[0].earned
            ss = exact
        r["allowances"] = round(sum(s.allowances for s in ss), 2)
        r["deductions"] = round(sum(s.deductions for s in ss), 2)
        r["advance"] = round(sum(s.advance or 0 for s in ss), 2)
        r["net_pay"] = round(r["earned"] + r["allowances"] - r["deductions"] - r["advance"], 2)
    return {"shift_types": shift_types, "rows": rows}


def _csv(name: str, header: list, rows: list) -> StreamingResponse:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename={name}"})


@router.get("/monthly-attendance.csv")
def monthly_attendance_csv(year: int, month: int = Query(ge=1, le=12), user: User = Depends(require("reports")),
                           db: Session = Depends(get_db)):
    types, rows = _monthly(db, *_period(year, month, None, None))
    return _csv(f"attendance_{year}_{month:02d}.csv",
                ["Name", "Designation", "Per Day Salary", "Days Present", "Extra (DS)", "Earned"],
                [[r["name"], r["designation"], r["per_day_salary"], r["days"], r["extra"], r["earned"]] for r in rows])


@router.get("/salary.csv")
def salary_csv(year: int, month: int = Query(ge=1, le=12), user: User = Depends(require("salary")),
               db: Session = Depends(get_db)):
    rows = db.scalars(select(Salary).join(Employee, Salary.employee_id == Employee.id)
                      .where(Salary.year == year, Salary.month == month).order_by(Employee.name)).all()
    return _csv(f"salary_{year}_{month:02d}.csv",
                ["Emp Code", "Name", "Days Present", "Extra (DS)", "Earned", "Allowances", "Deductions", "Net Pay", "Status"],
                [[s.employee.emp_code, s.employee.name, s.days_present, s.extra_total, s.earned, s.allowances,
                  s.deductions, s.net_pay, s.status] for s in rows])


@router.get("/month-sheet")
def month_sheet(year: int | None = None, month: int | None = Query(None, ge=1, le=12), date_from: date | None = None,
                date_to: date | None = None, user: User = Depends(require("reports", "salary")),
                db: Session = Depends(get_db)):
    """Excel-style sheet: one row per employee, one column per day (P = present, AB = absent, - = not yet)."""
    start, end = _period(year, month, date_from, date_to)
    if (end - start).days > 92:
        raise HTTPException(400, "The day-by-day sheet covers at most 3 months")
    dates = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    today = date.today()
    present: dict[int, dict[int, str]] = {}
    for emp_id, d, st, hd, ab in db.execute(select(Attendance.employee_id, Attendance.date, Shift.shift_type, Attendance.half_day, Attendance.absent)
                                    .outerjoin(Shift, Attendance.shift_id == Shift.id)
                                    .where(Attendance.date.between(start, end))).all():
        present.setdefault(emp_id, {})[d] = "AB" if ab else ("HD" if hd else "P")
    from ..models import Holiday
    hols = {h for (h,) in db.execute(select(Holiday.date).where(Holiday.date.between(start, end))).all()}
    _, monthly = _monthly(db, start, end)
    by_code = {r["emp_code"]: r for r in monthly}
    rows = []
    for e in db.scalars(select(Employee).order_by(Employee.name)).all():
        r = by_code.get(e.emp_code)
        if not r:
            continue
        marks = present.get(e.id, {})
        days = [marks[d] if d in marks else ("H" if d in hols else ("AB" if d <= today else "-")) for d in dates]
        rows.append({"name": e.name, "designation": r["designation"], "salary_type": e.salary_type,
                     "rate": e.monthly_salary if e.salary_type == "monthly" else e.per_day_salary,
                     "days": days, "worked": r["days"], "extra": r["extra"], "total": r["earned"]})
    return {"dates": [d.isoformat() for d in dates], "day_count": len(dates), "rows": rows}
