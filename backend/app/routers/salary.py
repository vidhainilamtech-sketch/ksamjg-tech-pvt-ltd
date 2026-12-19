from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session
from ..auth import require
from ..database import get_db
from ..models import Attendance, Salary, Employee, User, Advance
from ..pagination import paginate
from .. import schemas
from .reports import fixed_pay

router = APIRouter(prefix="/api/salary")


def out(s: Salary) -> dict:
    return {"id": s.id, "employee_id": s.employee_id, "emp_code": s.employee.emp_code, "employee_name": s.employee.name,
            "salary_type": s.employee.salary_type, "date_from": s.date_from, "date_to": s.date_to,
            "year": s.year, "month": s.month, "days_present": s.days_present, "extra_total": s.extra_total,
            "earned": s.earned, "allowances": s.allowances, "deductions": s.deductions, "advance": s.advance or 0, "net_pay": s.net_pay,
            "status": s.status}


SORT = {"period": Salary.date_from, "emp_code": Employee.emp_code, "employee_name": Employee.name,
        "days_present": Salary.days_present, "earned": Salary.earned, "net_pay": Salary.net_pay, "status": Salary.status}


def _not_own(stmt, user: User):
    """Nobody sees their own salary in the app (phones get shared on site)."""
    return stmt.where(Salary.employee_id != user.employee_id) if user.employee_id else stmt


@router.get("", response_model=schemas.Page[schemas.SalaryOut])
def list_salary(date_from: date | None = None, date_to: date | None = None, q: str = "", status: str = "",
                sort: str = "period", order: str = "desc", page: int = 1, page_size: int = Query(10, le=100),
                user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    """Salary periods overlapping [date_from, date_to]."""
    stmt = _not_own(select(Salary).join(Employee, Salary.employee_id == Employee.id), user)
    if date_from:
        stmt = stmt.where(Salary.date_to >= date_from)
    if date_to:
        stmt = stmt.where(Salary.date_from <= date_to)
    if status:
        stmt = stmt.where(Salary.status == status)
    if q:
        stmt = stmt.where(or_(Employee.name.ilike(f"%{q}%"), Employee.emp_code.ilike(f"%{q}%")))
    rows, total, page, page_size = paginate(db, stmt, SORT, sort, order, page, page_size, "period",
                                            [Salary.date_from.desc(), Employee.name.asc()])
    return {"items": [out(r[0]) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/generate")
def generate(body: schemas.SalaryGenerate, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    """Pay for any period (15, 30, 45 days…).
    Daily staff: Σ day's pay in the period. Monthly staff: fixed salary (pro-rata for part months) + DS extras.
    The same period is recalculated; a period overlapping another salary of that employee is skipped."""
    start, end = body.date_from, body.date_to
    if end < start:
        raise HTTPException(400, "To date is before From date")
    if (end - start).days > 120:
        raise HTTPException(400, "A salary period can be at most 120 days")
    rows = db.execute(select(Attendance.employee_id, func.count(), func.sum(Attendance.extra_amount), func.sum(Attendance.amount))
                      .where(Attendance.date.between(start, end), Attendance.absent == False)  # noqa: E712
                      .group_by(Attendance.employee_id)).all()
    data = {emp_id: (days, float(extra or 0), float(earned or 0)) for emp_id, days, extra, earned in rows}
    for e in db.scalars(select(Employee).where(Employee.salary_type == "monthly", Employee.status == "active")).all():
        data.setdefault(e.id, (0, 0.0, 0.0))
    if body.employee_ids is not None:
        data = {k: v for k, v in data.items() if k in set(body.employee_ids)}
    if user.employee_id:
        data.pop(user.employee_id, None)
    # Employees with "Salary included" unticked (e.g. owner) are never paid through payroll.
    excluded = set(db.scalars(select(Employee.id).where(Employee.in_payroll.is_(False))).all())
    data = {k: v for k, v in data.items() if k not in excluded}
    created = updated = skipped = overlap = 0
    for emp_id, (days, extra, earned) in data.items():
        emp = db.get(Employee, emp_id)
        if emp.salary_type == "monthly":
            earned = fixed_pay(emp.monthly_salary, start, end) + extra
        same = db.scalar(select(Salary).where(Salary.employee_id == emp_id, Salary.date_from == start, Salary.date_to == end))
        clash = db.scalar(select(Salary).where(Salary.employee_id == emp_id, Salary.date_to >= start, Salary.date_from <= end,
                                               or_(Salary.date_from != start, Salary.date_to != end)))
        if same and same.status == "paid":
            skipped += 1
            continue
        if clash:
            overlap += 1
            continue
        s = same
        if not s:
            s = Salary(employee_id=emp_id, date_from=start, date_to=end, year=start.year, month=start.month, allowances=0, deductions=0)
            db.add(s)
            created += 1
        else:
            updated += 1
        s.days_present, s.extra_total = days, round(extra, 2)
        if not s.earned_manual:
            s.earned = round(earned, 2)
        s.net_pay = round(s.earned + s.allowances - s.deductions, 2)
        db.flush()
        apply_advances(db, s)
    db.commit()
    return {"created": created, "updated": updated, "skipped_paid": skipped, "overlap": overlap}


@router.put("/{sid}", response_model=schemas.SalaryOut)
def update(sid: int, body: schemas.SalaryUpdate, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    s = db.get(Salary, sid)
    if not s or (user.employee_id and s.employee_id == user.employee_id):
        raise HTTPException(404, "Salary record not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    if body.earned is not None:
        s.earned_manual = True
    if body.status == "paid" and not s.paid_at:
        s.paid_at = datetime.utcnow()
    if body.status == "generated":
        s.paid_at = None
    apply_advances(db, s)
    db.commit()
    db.refresh(s)
    return out(s)


@router.delete("/{sid}")
def delete(sid: int, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    """Remove a not-yet-paid salary (e.g. generated for the wrong dates)."""
    s = db.get(Salary, sid)
    if not s:
        raise HTTPException(404, "Salary record not found")
    if s.status == "paid":
        raise HTTPException(400, "Paid salary cannot be removed")
    for a in db.scalars(select(Advance).where(Advance.salary_id == s.id)).all():
        a.salary_id = None  # advance goes back to "to recover"
    db.delete(s)
    db.commit()
    return {"ok": True}


def apply_advances(db: Session, s: Salary):
    """Unpaid salary picks up every not-yet-recovered advance given up to its To date; net pay = salary + allow − deduct − advance."""
    if s.status != "paid":
        for a in db.scalars(select(Advance).where(Advance.employee_id == s.employee_id, Advance.salary_id.is_(None),
                                                  Advance.date <= s.date_to)).all():
            a.salary_id = s.id
    db.flush()
    s.advance = round(db.scalar(select(func.coalesce(func.sum(Advance.amount), 0)).where(Advance.salary_id == s.id)) or 0, 2)
    s.net_pay = round(s.earned + s.allowances - s.deductions - s.advance, 2)


# ---------------- Advances ----------------
def adv_out(a: Advance, db: Session) -> dict:
    s = db.get(Salary, a.salary_id) if a.salary_id else None
    return {"id": a.id, "employee_id": a.employee_id, "employee_name": a.employee.name, "date": a.date, "amount": a.amount,
            "note": a.note, "salary_id": a.salary_id, "recovered_in": f"{s.date_from:%d/%m/%Y} – {s.date_to:%d/%m/%Y}" if s else None}


@router.get("/advances")
def list_advances(employee_id: int | None = None, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    stmt = select(Advance).order_by(Advance.date.desc(), Advance.id.desc())
    if employee_id:
        stmt = stmt.where(Advance.employee_id == employee_id)
    if user.employee_id:
        stmt = stmt.where(Advance.employee_id != user.employee_id)
    return [adv_out(a, db) for a in db.scalars(stmt.limit(500)).all()]


@router.post("/advances", status_code=201)
def add_advance(body: schemas.AdvanceIn, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    if not db.get(Employee, body.employee_id) or user.employee_id == body.employee_id:
        raise HTTPException(400, "Choose a valid employee")
    a = Advance(**body.model_dump())
    db.add(a)
    db.flush()
    # If an unpaid salary already covers this date, take it off straight away.
    s = db.scalar(select(Salary).where(Salary.employee_id == a.employee_id, Salary.status != "paid", Salary.date_to >= a.date)
                  .order_by(Salary.date_from.asc()))
    if s:
        apply_advances(db, s)
    db.commit()
    return adv_out(a, db)


@router.delete("/advances/{aid}")
def delete_advance(aid: int, user: User = Depends(require("salary")), db: Session = Depends(get_db)):
    a = db.get(Advance, aid)
    if not a:
        raise HTTPException(404, "Advance not found")
    s = db.get(Salary, a.salary_id) if a.salary_id else None
    if s and s.status == "paid":
        raise HTTPException(400, "This advance was already recovered from a paid salary")
    db.delete(a)
    db.flush()
    if s:
        apply_advances(db, s)
    db.commit()
    return {"ok": True}


def paid_till(db: Session, emp_id: int) -> date | None:
    return db.scalar(select(func.max(Salary.date_to)).where(Salary.employee_id == emp_id, Salary.status == "paid"))


def paid_days(db: Session, emp_ids: set[int]) -> dict[int, list[tuple[date, date]]]:
    """Paid periods per employee (to label each attendance day paid / unpaid)."""
    out: dict[int, list[tuple[date, date]]] = {}
    if emp_ids:
        for e, a, b in db.execute(select(Salary.employee_id, Salary.date_from, Salary.date_to)
                                  .where(Salary.employee_id.in_(emp_ids), Salary.status == "paid")).all():
            out.setdefault(e, []).append((a, b))
    return out
