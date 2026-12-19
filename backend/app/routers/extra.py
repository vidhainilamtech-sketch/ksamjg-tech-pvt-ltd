"""Holidays (attendance register) and public enquiries (home page form)."""
import re
import time as _time
from collections import defaultdict, deque
from datetime import date, datetime
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from ..auth import require, get_current_user
from ..database import get_db
from ..models import Holiday, Enquiry, User, SiteSetting

router = APIRouter(prefix="/api")


# ---------- Holidays ----------
class HolidayIn(BaseModel):
    date: date
    name: str = Field("Holiday", max_length=80)


@router.get("/holidays")
def holidays(date_from: date, date_to: date, user: User = Depends(require("attendance", "reports", "salary")),
             db: Session = Depends(get_db)):
    rows = db.scalars(select(Holiday).where(Holiday.date.between(date_from, date_to)).order_by(Holiday.date)).all()
    return [{"id": h.id, "date": h.date, "name": h.name} for h in rows]


@router.post("/holidays")
def set_holiday(body: HolidayIn, user: User = Depends(require("attendance")), db: Session = Depends(get_db)):
    h = db.scalar(select(Holiday).where(Holiday.date == body.date)) or Holiday(date=body.date)
    h.name = (body.name or "Holiday").strip() or "Holiday"
    db.add(h)
    db.commit()
    return {"id": h.id, "date": h.date, "name": h.name}


@router.delete("/holidays/{d}")
def clear_holiday(d: date, user: User = Depends(require("attendance")), db: Session = Depends(get_db)):
    h = db.scalar(select(Holiday).where(Holiday.date == d))
    if not h:
        raise HTTPException(404, "Not a holiday")
    db.delete(h)
    db.commit()
    return {"ok": True}


# ---------- Enquiries ----------
class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field("", max_length=20)
    email: str = Field("", max_length=120)
    company: str = Field("", max_length=120)
    message: str = Field(min_length=5, max_length=3000)
    website: str = ""  # honeypot: real visitors never fill this

    @field_validator("name", "phone", "email", "company", "message", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v


_hits: dict[str, deque] = defaultdict(deque)


def _throttle(ip: str, limit: int = 5, window: int = 3600):
    q, now = _hits[ip], _time.time()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many enquiries – please try again later or call us.")
    q.append(now)


@router.post("/enquiries")
def send_enquiry(body: EnquiryIn, request: Request, db: Session = Depends(get_db)):
    if body.website:  # bot
        return {"ok": True}
    if not body.phone and not body.email:
        raise HTTPException(400, "Please give a phone number or an email so we can reply")
    if body.email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email):
        raise HTTPException(400, "Please enter a valid email")
    if body.phone and not re.fullmatch(r"[0-9+\-\s]{7,20}", body.phone):
        raise HTTPException(400, "Please enter a valid phone number")
    _throttle(request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[-1].strip())
    db.add(Enquiry(**body.model_dump(exclude={"website"})))
    db.commit()
    return {"ok": True}


@router.get("/enquiries")
def list_enquiries(page: int = 1, page_size: int = 20, user: User = Depends(require("users")),
                   db: Session = Depends(get_db)):
    page, page_size = max(page, 1), min(max(page_size, 1), 100)
    total = db.scalar(select(func.count()).select_from(Enquiry)) or 0
    rows = db.scalars(select(Enquiry).order_by(Enquiry.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {"items": [{"id": e.id, "name": e.name, "phone": e.phone, "email": e.email, "company": e.company,
                       "message": e.message, "is_read": e.is_read, "created_at": e.created_at} for e in rows],
            "total": total, "page": page, "page_size": page_size,
            "unread": db.scalar(select(func.count()).select_from(Enquiry).where(Enquiry.is_read.is_(False))) or 0}


@router.post("/enquiries/{eid}/read")
def mark_read(eid: int, user: User = Depends(require("users")), db: Session = Depends(get_db)):
    e = db.get(Enquiry, eid)
    if not e:
        raise HTTPException(404, "Enquiry not found")
    e.is_read = True
    db.commit()
    return {"ok": True}


@router.delete("/enquiries/{eid}")
def delete_enquiry(eid: int, user: User = Depends(require("users")), db: Session = Depends(get_db)):
    e = db.get(Enquiry, eid)
    if not e:
        raise HTTPException(404, "Enquiry not found")
    db.delete(e)
    db.commit()
    return {"ok": True}


def _can_enquiries(user: User) -> bool:
    return user.is_super or "users" in user.perms


@router.get("/enquiries/alerts")
def enquiry_alerts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """New enquiries since this user last looked (for the bell / dashboard bar). Works for view-only logins too."""
    if not _can_enquiries(user):
        raise HTTPException(403, "You do not have permission for this action")
    stmt = select(Enquiry)
    if user.enquiries_seen_at:
        stmt = stmt.where(Enquiry.created_at > user.enquiries_seen_at)
    new = db.scalars(stmt.order_by(Enquiry.created_at.desc()).limit(5)).all()
    count = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    return {"count": count, "latest": [{"id": e.id, "name": e.name, "company": e.company, "message": e.message[:140],
                                        "created_at": e.created_at} for e in new]}


@router.post("/enquiries/seen")
def enquiries_seen(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Personal 'I have seen them' marker – allowed for view-only logins (changes no business data)."""
    if not _can_enquiries(user):
        raise HTTPException(403, "You do not have permission for this action")
    user.enquiries_seen_at = datetime.utcnow()
    db.commit()
    return {"ok": True}


# ---------- Website contact settings (public read, admin edit) ----------
SITE_KEYS = {
    "website": "url", "phone": "phone", "email": "email", "email2": "email", "whatsapp": "phone",
    "facebook": "url", "instagram": "url", "linkedin": "url", "youtube": "url", "x": "url", "address": "text",
}


def _site(db: Session) -> dict:
    vals = {k: "" for k in SITE_KEYS}
    vals.update(email="sales@ksamjg.com", email2="ksamjg91@gmail.com",
                address="D.No.10/3/99, C1, Siva Sakthi Nagar, Tadicombu, Dindigul – 624709, Tamil Nadu.")
    vals.update({s.key: s.value for s in db.scalars(select(SiteSetting)).all() if s.key in SITE_KEYS})
    return vals


@router.get("/site")
def site_settings(db: Session = Depends(get_db)):
    return _site(db)


@router.put("/site")
def save_site(body: dict, user: User = Depends(require("users")), db: Session = Depends(get_db)):
    out = {}
    for k, kind in SITE_KEYS.items():
        v = str(body.get(k) or "").strip()[:300]
        if v and kind == "url":
            if not re.fullmatch(r"https?://[^\s]+\.[^\s]+", v):
                if re.fullmatch(r"[^\s]+\.[^\s]+", v):
                    v = "https://" + v
                else:
                    raise HTTPException(400, f"{k.capitalize()}: enter a web address like https://…")
        if v and kind == "phone":
            digits = re.sub(r"[^0-9+]", "", v)
            if not re.fullmatch(r"\+?[0-9]{7,15}", digits):
                raise HTTPException(400, f"{'WhatsApp' if k == 'whatsapp' else 'Phone'}: enter a valid number")
            v = digits
        if v and kind == "email" and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise HTTPException(400, "Enter a valid email")
        row = db.get(SiteSetting, k) or SiteSetting(key=k)
        row.value = v
        db.add(row)
        out[k] = v
    db.commit()
    return out
