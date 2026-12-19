"""Import attendance marks (from the owner's Excel) – adds only days that are not marked yet.

Run from backend/ (uses DATABASE_URL like the app):
    python -m tools.import_attendance marks.json            # dry run: shows what would change
    python -m tools.import_attendance marks.json --apply    # writes

marks.json: {"rate": 800, "marks": [{"name": "Jagan", "date": "2026-07-10", "half": false}, ...]}
- Present = rate, half day = rate / 2 (stored on each attendance row, so later rate changes don't alter them).
- Employees whose per-day salary is 0 get `rate` as their per-day salary; others keep theirs.
- Existing marks for the same employee + date are left untouched (reported as "already marked").
"""
import json
import sys
from datetime import date
from app.database import SessionLocal
from app.models import Attendance, Employee, User


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    apply = "--apply" in sys.argv
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    rate = float(data["rate"])
    db = SessionLocal()
    emps = {e.name.strip().lower(): e for e in db.query(Employee).all()}
    by = db.query(User).filter(User.username == "vijayakumar").first()
    added = skipped = 0
    missing, rate_set = set(), set()
    for m in data["marks"]:
        e = emps.get(m["name"].strip().lower())
        if not e:
            missing.add(m["name"])
            continue
        d = date.fromisoformat(m["date"])
        if db.query(Attendance).filter_by(employee_id=e.id, date=d).first():
            skipped += 1
            continue
        half = bool(m.get("half"))
        db.add(Attendance(employee_id=e.id, date=d, half_day=half, absent=False, per_day_salary=rate,
                          extra_amount=0, amount=round(rate * (0.5 if half else 1), 2),
                          marked_by=by.id if by else None))
        added += 1
        if not e.per_day_salary:
            rate_set.add(e.name)
            e.per_day_salary = rate
    if data.get("zero_rates_to_rate"):  # every employee still at 0 gets `rate`
        for e in emps.values():
            if not e.per_day_salary:
                rate_set.add(e.name)
                e.per_day_salary = rate
    print(f"{'APPLY' if apply else 'DRY RUN'}: add {added} marks, already marked {skipped}")
    print("per-day salary set to", rate, "for:", ", ".join(sorted(rate_set)) or "nobody")
    if missing:
        print("NOT FOUND (skipped):", ", ".join(sorted(missing)))
    if apply:
        db.commit()
    else:
        db.rollback()
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
