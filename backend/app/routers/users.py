from fastapi import Request, APIRouter, Depends, HTTPException, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session
from ..auth import get_current_user, require, hash_password, verify_password, create_token
from ..database import get_db
from ..models import User, Role, Employee, PERMISSIONS
from ..pagination import paginate
from .. import schemas

router = APIRouter(prefix="/api")


def user_out(u: User) -> dict:
    d = schemas.UserOut.model_validate(u).model_dump()
    d.update(role_name=u.role.name if u.role else "", is_super=u.is_super, read_only=bool(u.role and u.role.read_only), permissions=u.perms,
             employee_name=u.employee.name if u.employee_id and u.employee else "")
    return d


def _check_employee(db: Session, emp_id: int | None, uid: int | None = None):
    if emp_id is None:
        return
    if not db.get(Employee, emp_id):
        raise HTTPException(400, "Employee not found")
    if db.scalar(select(User).where(User.employee_id == emp_id, User.id != (uid or 0))):
        raise HTTPException(400, "This employee already has a login")


# ---------------- Auth ----------------
_DUMMY_HASH = hash_password("not-a-real-password")
# Brute-force protection: too many wrong passwords from one IP, or for one user ID, locks login for a while.
_FAILS: dict[str, list[float]] = {}
_WINDOW = _LOCK = 15 * 60
_MAX = {"user": 5, "ip": 20}  # 5 wrong tries per user ID; 20 per network (office Wi-Fi is shared)


def _client_ip(request: Request) -> str:
    # Caddy appends the real client address last; earlier values can be faked by the visitor.
    return (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[-1].strip()


def _locked(key: str, now: float) -> bool:
    hits = [t for t in _FAILS.get(key, []) if now - t < _WINDOW]
    _FAILS[key] = hits
    return len(hits) >= _MAX[key.split(":", 1)[0]] and now - hits[-1] < _LOCK


@router.post("/auth/login", response_model=schemas.Token)
def login(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    import time
    now = time.time()
    uname = form.username.strip().lower()[:50]
    keys = (f"ip:{_client_ip(request)}", f"user:{uname}")
    if any(_locked(k, now) for k in keys):
        raise HTTPException(429, "Too many wrong attempts. Please wait 15 minutes and try again.")
    user = db.scalar(select(User).where(func.lower(User.username) == uname))
    # Always run one hash check so a wrong user ID takes as long as a wrong password (no user-ID probing).
    ok = verify_password(form.password, user.password_hash if user else _DUMMY_HASH)
    if not user or not ok:
        for k in keys:
            _FAILS.setdefault(k, []).append(now)
        raise HTTPException(401, "Incorrect username or password")
    if not user.is_active:
        raise HTTPException(403, "Account is inactive")
    for k in keys:
        _FAILS.pop(k, None)
    return {"access_token": create_token(user), "user": user_out(user)}


@router.get("/auth/me", response_model=schemas.UserOut)
def me(user: User = Depends(get_current_user)):
    return user_out(user)


@router.post("/auth/change-password")
def change_password(body: schemas.PasswordChange, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if not verify_password(body.old_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    if body.new_password == body.old_password:
        raise HTTPException(400, "Choose a new password different from the temporary one")
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    db.commit()
    return {"ok": True}


# ---------------- Users (login accounts) ----------------
USER_SORT = {"username": User.username, "full_name": User.full_name, "role_name": Role.name,
             "is_active": User.is_active}


def _guard_super(actor: User, target: User | None, role: Role | None):
    """Only Super Admin may create/modify Super Admin accounts or assign the Super Admin role."""
    if actor.is_super:
        return
    if (target and target.is_super) or (role and role.is_super):
        raise HTTPException(403, "Only Super Admin can manage Super Admin accounts")


@router.get("/users", response_model=schemas.Page[schemas.UserOut])
def list_users(q: str = "", sort: str = "full_name", order: str = "asc", page: int = 1,
               page_size: int = Query(10, le=100), user: User = Depends(require("users")),
               db: Session = Depends(get_db)):
    stmt = select(User).join(Role, User.role_id == Role.id)
    if not user.is_super:
        stmt = stmt.where(Role.is_super.is_(False))  # Super Admin accounts are hidden from everyone else
    if q:
        stmt = stmt.where(or_(User.full_name.ilike(f"%{q}%"), User.username.ilike(f"%{q}%")))
    rows, total, page, page_size = paginate(db, stmt, USER_SORT, sort, order, page, page_size, "full_name",
                                            [User.id.asc()])
    return {"items": [user_out(r[0]) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/users", response_model=schemas.UserOut, status_code=201)
def create_user(body: schemas.UserCreate, actor: User = Depends(require("users")), db: Session = Depends(get_db)):
    role = db.get(Role, body.role_id)
    if not role:
        raise HTTPException(400, "Role not found")
    _guard_super(actor, None, role)
    _check_employee(db, body.employee_id)
    if db.scalar(select(User).where(func.lower(User.username) == body.username.lower())):
        raise HTTPException(400, "Username already exists")
    u = User(**body.model_dump(exclude={"password"}), password_hash=hash_password(body.password))
    db.add(u)
    db.commit()
    db.refresh(u)
    return user_out(u)


@router.put("/users/{uid}", response_model=schemas.UserOut)
def update_user(uid: int, body: schemas.UserUpdate, actor: User = Depends(require("users")),
                db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if not u:
        raise HTTPException(404, "User not found")
    role = db.get(Role, body.role_id) if body.role_id else None
    if body.role_id and not role:
        raise HTTPException(400, "Role not found")
    _guard_super(actor, u, role)
    if "employee_id" in body.model_fields_set:
        _check_employee(db, body.employee_id, u.id)
    if u.id == actor.id and (body.is_active is False or (role and role.id != u.role_id)):
        raise HTTPException(400, "You cannot deactivate yourself or change your own role")
    data = body.model_dump(exclude_unset=True)
    if pw := data.pop("password", None):
        u.password_hash = hash_password(pw)
        u.must_change_password = True  # password set by an admin = temporary
    for k, v in data.items():
        setattr(u, k, v)
    db.commit()
    db.refresh(u)
    return user_out(u)


# ---------------- Roles ----------------
@router.get("/permissions")
def permissions(user: User = Depends(get_current_user)):
    return [{"key": k, "label": v} for k, v in PERMISSIONS.items()]


@router.get("/roles", response_model=list[schemas.RoleOut])
def list_roles(user: User = Depends(require("roles", "users")), db: Session = Depends(get_db)):
    counts = dict(db.execute(select(User.role_id, func.count()).group_by(User.role_id)).all())
    out = []
    # The Super Admin role is never listed (it cannot be edited or assigned from the app).
    for r in db.scalars(select(Role).where(Role.is_super.is_(False)).order_by(Role.name)).all():
        d = schemas.RoleOut.model_validate(r).model_dump()
        d["permissions"] = list(PERMISSIONS) if r.is_super else r.permissions
        d["user_count"] = counts.get(r.id, 0)
        d["user_names"] = [n for (n,) in db.execute(select(User.full_name).where(User.role_id == r.id).order_by(User.full_name)).all()]
        out.append(d)
    return out


def _clean_perms(perms: list[str]) -> list[str]:
    bad = [p for p in perms if p not in PERMISSIONS]
    if bad:
        raise HTTPException(400, f"Unknown permission: {', '.join(bad)}")
    return sorted(set(perms))


@router.post("/roles", response_model=schemas.RoleOut, status_code=201)
def create_role(body: schemas.RoleIn, user: User = Depends(require("roles")), db: Session = Depends(get_db)):
    if db.scalar(select(Role).where(func.lower(Role.name) == body.name.lower())):
        raise HTTPException(400, "A role with this name already exists")
    r = Role(name=body.name, description=body.description, permissions=_clean_perms(body.permissions), read_only=body.read_only)
    db.add(r)
    db.commit()
    db.refresh(r)
    return {**schemas.RoleOut.model_validate(r).model_dump(), "user_count": 0}


@router.put("/roles/{rid}", response_model=schemas.RoleOut)
def update_role(rid: int, body: schemas.RoleIn, user: User = Depends(require("roles")), db: Session = Depends(get_db)):
    r = db.get(Role, rid)
    if not r:
        raise HTTPException(404, "Role not found")
    if r.is_super:
        raise HTTPException(400, "The Super Admin role cannot be changed")
    if db.scalar(select(Role).where(func.lower(Role.name) == body.name.lower(), Role.id != rid)):
        raise HTTPException(400, "A role with this name already exists")
    if r.id == user.role_id and (body.read_only or not {"roles"} <= set(_clean_perms(body.permissions))):
        # Changing your own role to view-only (or dropping Roles access) would lock you out of undoing it.
        raise HTTPException(400, "You can't make your own role view-only or remove its Roles access")
    r.name, r.description, r.permissions, r.read_only = body.name, body.description, _clean_perms(body.permissions), body.read_only
    db.commit()
    db.refresh(r)
    n = db.scalar(select(func.count()).select_from(User).where(User.role_id == rid))
    return {**schemas.RoleOut.model_validate(r).model_dump(), "user_count": n}


@router.delete("/roles/{rid}")
def delete_role(rid: int, user: User = Depends(require("roles")), db: Session = Depends(get_db)):
    if not user.is_super:
        raise HTTPException(403, "Only Super Admin can delete. Use Hide instead.")
    r = db.get(Role, rid)
    if not r:
        raise HTTPException(404, "Role not found")
    if r.is_super:
        raise HTTPException(400, "The Super Admin role cannot be deleted")
    if db.scalar(select(func.count()).select_from(User).where(User.role_id == rid)):
        raise HTTPException(400, "This role is assigned to users. Move them to another role first.")
    db.delete(r)
    db.commit()
    return {"ok": True}


@router.get("/users/employee-options")
def employee_options(user: User = Depends(require("users")), db: Session = Depends(get_db)):
    """Employees that can be linked to a login (field-staff self-service)."""
    linked = {u.employee_id: u.id for u in db.scalars(select(User).where(User.employee_id.is_not(None))).all()}
    return [{"id": e.id, "name": e.name, "emp_code": e.emp_code, "linked_user_id": linked.get(e.id)}
            for e in db.scalars(select(Employee).where(Employee.status == "active").order_by(Employee.name)).all()]
