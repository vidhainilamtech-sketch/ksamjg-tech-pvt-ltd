"""Re-price attendance in a date range at each employee's current per-day salary.
Run from backend/:  python -m tools.recalc_month 2026-12-01 2026-12-31 [--apply]
Half day = half rate; extra amounts kept; absent stays 0."""
import sys
from datetime import date
from app.database import SessionLocal
from app.models import Attendance

d1, d2 = date.fromisoformat(sys.argv[1]), date.fromisoformat(sys.argv[2])
db = SessionLocal()
rows = db.query(Attendance).filter(Attendance.date.between(d1, d2)).all()
before = sum(a.amount for a in rows)
for a in rows:
    a.per_day_salary = a.employee.per_day_salary or 0
    a.amount = 0.0 if a.absent else round(a.per_day_salary * (0.5 if a.half_day else 1) + (a.extra_amount or 0), 2)
after = sum(a.amount for a in rows)
print(f"{len(rows)} marks: total {before:.0f} -> {after:.0f}", "APPLIED" if "--apply" in sys.argv else "(dry run)")
db.commit() if "--apply" in sys.argv else db.rollback()
