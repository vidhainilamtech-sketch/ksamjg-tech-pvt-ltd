"""Public Terms & Conditions and FAQ pages – read by anyone, edited by admins (Masters → Terms & FAQ)."""
import json
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from ..auth import require
from ..database import get_db
from ..models import SitePage, User

router = APIRouter(prefix="/api/pages")

# Starting drafts, shown until an admin saves their own version. Plain text: a line starting
# with "## " is a heading, a blank line starts a new paragraph.
DEFAULT_TERMS = """## About this website
This website (ksamjg.vidhainilam.com) belongs to KSAMJG TECHNOLOGIES PRIVATE LIMITED (CIN: U62010TZ2026PTC038429), an independent private limited company registered in Dindigul, Tamil Nadu, India. By using this website you agree to these terms.

## Website and software provider
This website, its hosting and its web address, and the KSAMJG staff management system (employee records, attendance tracking and payroll), are designed, developed and provided by VidhaiNilam (vidhainilam.com) as a technology service provider. VidhaiNilam is a separate company. It is not an owner, partner or division of KSAMJG and is not responsible for KSAMJG's services, quotations or projects.

## Information on this website
The information about our services is for general guidance and may change without notice. Prices, timelines and technical details are confirmed only in a written quotation or agreement from KSAMJG.

## Enquiries and your details
Details you send through the enquiry form (name, phone, email, company and message) are used only to reply to your enquiry. We do not sell or share them with others for marketing.

## Staff login
The Staff Login is only for authorised KSAMJG employees. Repeated failed sign-in attempts are blocked automatically.

## Logos, images and content
The KSAMJG name, logo and content belong to KSAMJG TECHNOLOGIES PRIVATE LIMITED and may not be copied without permission. The website design and software belong to VidhaiNilam.

## Limitation of liability
We try to keep this website accurate and available, but we do not guarantee that it will always be error-free or uninterrupted, and we are not liable for any loss arising from its use.

## Changes to these terms
We may update these terms from time to time. The date at the top of this page shows the latest version.

## Governing law
These terms are governed by the laws of India. Any dispute is subject to the courts at Dindigul, Tamil Nadu.

## Contact
Questions about these terms: sales@ksamjg.com"""

DEFAULT_FAQ = [
    {"q": "What does KSAMJG TECHNOLOGIES PRIVATE LIMITED do?",
     "a": "KSAMJG delivers integrated IT and digital systems engineering: CCTV and security systems, Automated Fare "
          "Collection (AFC), Passenger Information Display Systems (PIDS), telecom networking and custom software for "
          "transit and urban infrastructure."},
    {"q": "Where is KSAMJG located?",
     "a": "Our registered office is at D.No.10/3/99, C1, Siva Sakthi Nagar, Tadicombu, Dindigul – 624709, Tamil Nadu."},
    {"q": "Which industries do you serve?",
     "a": "Transit and transport, telecom systems, digital enterprise and public safety projects."},
    {"q": "Do you provide maintenance and support?",
     "a": "Yes. We offer proactive maintenance and 24/7 technical support for CCTV, AFC and networking systems."},
    {"q": "How can I request a quote or start a project?",
     "a": "Send us a message through the enquiry form on the home page, or email sales@ksamjg.com. Our team will get back to you."},
    {"q": "Who designed and developed this website?",
     "a": "VidhaiNilam (vidhainilam.com), a separate company that provides business websites, hosting, and employee "
          "management, attendance tracking and payroll software. VidhaiNilam provides this website, the staff "
          "management system and the web address only."},
    {"q": "Is VidhaiNilam part of KSAMJG?",
     "a": "No. KSAMJG TECHNOLOGIES PRIVATE LIMITED is an independent private limited company. VidhaiNilam is its "
          "technology service provider for this website and the staff management system; the two are separate companies."},
    {"q": "Why is the web address ksamjg.vidhainilam.com?",
     "a": "The website currently runs on a web address provided by VidhaiNilam. KSAMJG will move to its own domain later."},
    {"q": "Who can use the Staff Login?",
     "a": "Only KSAMJG employees, with the account given to them by the company."},
]


def _out(slug: str, row: SitePage | None) -> dict:
    if slug == "terms":
        return {"slug": slug, "content": row.content if row else DEFAULT_TERMS,
                "updated_at": row.updated_at if row else None, "updated_by": row.updated_by if row else ""}
    items = DEFAULT_FAQ
    if row:
        try:
            items = json.loads(row.content or "[]")
        except ValueError:
            items = []
    return {"slug": slug, "items": items, "updated_at": row.updated_at if row else None,
            "updated_by": row.updated_by if row else ""}


def _slug(slug: str) -> str:
    if slug not in ("terms", "faq"):
        raise HTTPException(404, "Page not found")
    return slug


@router.get("/{slug}")
def read_page(slug: str, db: Session = Depends(get_db)):
    return _out(_slug(slug), db.get(SitePage, slug))


class FaqItem(BaseModel):
    q: str = Field(..., max_length=200)
    a: str = Field(..., max_length=2000)


class PageIn(BaseModel):
    content: str = Field("", max_length=30000)
    items: list[FaqItem] = Field(default_factory=list, max_length=40)


@router.put("/{slug}")
def save_page(slug: str, body: PageIn, user: User = Depends(require("users")), db: Session = Depends(get_db)):
    _slug(slug)
    if slug == "terms":
        text = body.content.strip()
        if not text:
            raise HTTPException(400, "Terms & Conditions cannot be empty")
        content = text
    else:
        items = [{"q": i.q.strip(), "a": i.a.strip()} for i in body.items if i.q.strip() or i.a.strip()]
        if any(not i["q"] or not i["a"] for i in items):
            raise HTTPException(400, "Each FAQ needs both a question and an answer")
        content = json.dumps(items, ensure_ascii=False)
    row = db.get(SitePage, slug) or SitePage(slug=slug)
    row.content = content
    row.updated_at = datetime.utcnow()
    row.updated_by = user.full_name or user.username
    db.add(row)
    db.commit()
    return _out(slug, row)
