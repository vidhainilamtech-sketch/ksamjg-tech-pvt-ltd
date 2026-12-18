from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select, or_, String, cast
from sqlalchemy.orm import Session
from ..auth import get_current_user
from ..database import get_db
from ..models import WorkLog, Employee, Station, User
from ..pagination import paginate
from .. import schemas

router = APIRouter(prefix="/api/worklog")


def _admin(user: User) -> bool:
    return user.is_super or "worklog" in user.perms


def _access(request: Request, user: User = Depends(get_current_user)) -> User:
    """Work Done is office-only now: field staff logins do not see or add work reports."""
    if not _admin(user):
        raise HTTPException(403, "You do not have permission for this action")
    if request.method != "GET" and user.role and user.role.read_only and not user.is_super:
        raise HTTPException(403, "View-only login: you can see everything but cannot change it")
    return user


def _out(w: WorkLog, names: dict[int, str], user: User, db: Session) -> dict:
    creator = db.get(User, w.created_by) if w.created_by else None
    return {"id": w.id, "date": w.date, "employee_id": w.employee_id,
            "employee_name": w.employee.name if w.employee else (creator.full_name if creator else ""),
            "designation_name": w.employee.designation_name if w.employee else "",
            "content": w.content, "station_ids": w.station_ids or [], "all_stations": w.all_stations,
            "stations": ["All stations"] if w.all_stations else [names.get(i, "?") for i in (w.station_ids or [])],
            "created_by_name": creator.full_name if creator else "",
            "can_edit": _admin(user) or w.created_by == user.id or (user.employee_id is not None and w.employee_id == user.employee_id)}


def _names(db: Session) -> dict[int, str]:
    return {s.id: f"{s.name} ({s.code})" for s in db.scalars(select(Station)).all()}


@router.get("", response_model=schemas.Page[schemas.WorkLogOut])
def list_logs(q: str = "", date_from: date | None = None, date_to: date | None = None, station_id: int | None = None,
              employee_id: int | None = None, sort: str = "date", order: str = "desc", page: int = 1,
              page_size: int = Query(10, le=100), user: User = Depends(_access), db: Session = Depends(get_db)):
    stmt = select(WorkLog).outerjoin(Employee, WorkLog.employee_id == Employee.id)
    if not _admin(user):  # field staff: only their own reports
        stmt = stmt.where(or_(WorkLog.employee_id == user.employee_id, WorkLog.created_by == user.id))
    if q:
        stmt = stmt.where(or_(WorkLog.content.ilike(f"%{q}%"), Employee.name.ilike(f"%{q}%")))
    if date_from:
        stmt = stmt.where(WorkLog.date >= date_from)
    if date_to:
        stmt = stmt.where(WorkLog.date <= date_to)
    if employee_id:
        stmt = stmt.where(WorkLog.employee_id == employee_id)
    if station_id:
        ids = cast(WorkLog.station_ids, String)
        stmt = stmt.where(or_(WorkLog.all_stations.is_(True), *[ids.like(p) for p in
                              (f"[{station_id}]", f"[{station_id},%", f"%, {station_id},%", f"%, {station_id}]", f"%,{station_id},%", f"%,{station_id}]")]))
    sort_map = {"date": WorkLog.date, "employee_name": Employee.name}
    rows, total, page, page_size = paginate(db, stmt, sort_map, sort, order, page, page_size, "date",
                                            [WorkLog.date.desc(), WorkLog.id.desc()])
    names = _names(db)
    return {"items": [_out(r[0], names, user, db) for r in rows], "total": total, "page": page, "page_size": page_size}


def _apply(w: WorkLog, body: schemas.WorkLogIn, user: User, db: Session):
    if body.date > date.today():
        raise HTTPException(400, "Work done cannot be reported for a future date")
    if not body.all_stations and not body.station_ids:
        raise HTTPException(400, "Choose at least one station (or All stations)")
    valid = {s for (s,) in db.execute(select(Station.id).where(Station.id.in_(body.station_ids))).all()}
    if set(body.station_ids) - valid:
        raise HTTPException(400, "Choose valid stations")
    emp = body.employee_id if _admin(user) else user.employee_id
    if emp and not db.get(Employee, emp):
        raise HTTPException(400, "Employee not found")
    w.date, w.content, w.employee_id = body.date, body.content, emp
    w.all_stations = body.all_stations
    w.station_ids = [] if body.all_stations else sorted(valid)


@router.post("", response_model=schemas.WorkLogOut, status_code=201)
def create(body: schemas.WorkLogIn, user: User = Depends(_access), db: Session = Depends(get_db)):
    w = WorkLog(created_by=user.id)
    _apply(w, body, user, db)
    db.add(w)
    db.commit()
    db.refresh(w)
    return _out(w, _names(db), user, db)


@router.put("/{wid}", response_model=schemas.WorkLogOut)
def update(wid: int, body: schemas.WorkLogIn, user: User = Depends(_access), db: Session = Depends(get_db)):
    w = db.get(WorkLog, wid)
    if not w or not _out(w, {}, user, db)["can_edit"]:
        raise HTTPException(404, "Report not found")
    _apply(w, body, user, db)
    db.commit()
    db.refresh(w)
    return _out(w, _names(db), user, db)


@router.delete("/{wid}")
def delete(wid: int, user: User = Depends(_access), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete")
    w = db.get(WorkLog, wid)
    if not w:
        raise HTTPException(404, "Report not found")
    db.delete(w)
    db.commit()
    return {"ok": True}


@router.get("/options")
def options(user: User = Depends(_access), db: Session = Depends(get_db)):
    """Choices for the work done form: active stations, and (for managers) employees."""
    stations = [{"id": s.id, "name": s.name, "code": s.code}
                for s in db.scalars(select(Station).where(Station.is_active.is_(True)).order_by(Station.name)).all()]
    emps = [{"id": e.id, "name": e.name, "emp_code": e.emp_code, "designation": e.designation_name}
            for e in db.scalars(select(Employee).where(Employee.status == "active").order_by(Employee.name)).all()] if _admin(user) else []
    return {"stations": stations, "employees": emps, "admin": _admin(user)}

