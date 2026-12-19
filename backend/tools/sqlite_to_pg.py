"""One-time copy: SQLite file -> PostgreSQL (empty database). Run from backend/:

    python -m tools.sqlite_to_pg --sqlite ksamjg.db --pg postgresql+pg8000://ksamjg:<pw>@127.0.0.1:5432/ksamjg

- Upgrades the SQLite copy to the current schema first (same steps the app runs at start-up).
- Creates all tables in PostgreSQL (create_all), refuses if they already hold data (use --force to wipe).
- Copies every table in foreign-key order, then moves each id sequence past the highest id.
- Prints row counts for both databases; exits with code 1 if any table differs.
"""
import argparse
import os
import sys


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sqlite", required=True, help="path to the SQLite file, e.g. ksamjg.db")
    ap.add_argument("--pg", required=True, help="postgresql+pg8000://user:pw@host:5432/db")
    ap.add_argument("--force", action="store_true", help="empty the PostgreSQL tables first")
    a = ap.parse_args()
    if not os.path.exists(a.sqlite):
        print("SQLite file not found:", a.sqlite)
        return 1

    # the app's engine points at the SQLite file → run its in-place upgrades on it
    os.environ["DATABASE_URL"] = "sqlite:///" + os.path.abspath(a.sqlite).replace("\\", "/")
    from sqlalchemy import create_engine, inspect, select, func, text
    from app.database import Base, engine as src, upgrade_schema
    from app import models  # noqa: F401
    existed = set(inspect(src).get_table_names())
    Base.metadata.create_all(src)
    try:
        upgrade_schema(existed)
    except TypeError:  # older app version without the argument
        upgrade_schema()

    dst = create_engine(a.pg)
    Base.metadata.create_all(dst)
    tables = Base.metadata.sorted_tables
    with dst.begin() as d:
        filled = [t.name for t in tables if d.scalar(select(func.count()).select_from(t))]
        if filled and not a.force:
            print("PostgreSQL already has data in:", ", ".join(filled), "- rerun with --force to replace it.")
            return 1
        for t in reversed(tables):
            d.execute(t.delete())
        with src.connect() as s:
            for t in tables:
                rows = [dict(r._mapping) for r in s.execute(select(t)).all()]
                if rows:
                    d.execute(t.insert(), rows)
        for t in tables:
            if "id" in t.c and t.c.id.type.python_type is int and t.c.id.autoincrement is not False:
                d.execute(text(f"SELECT setval(pg_get_serial_sequence('\"{t.name}\"', 'id'), "
                               f'COALESCE((SELECT MAX(id) FROM "{t.name}"), 1))'))

    bad = 0
    print(f"{'table':<16}{'sqlite':>8}{'postgres':>10}")
    with src.connect() as s, dst.connect() as d:
        for t in tables:
            n1 = s.scalar(select(func.count()).select_from(t))
            n2 = d.scalar(select(func.count()).select_from(t))
            bad += n1 != n2
            print(f"{t.name:<16}{n1:>8}{n2:>10}{'' if n1 == n2 else '   <-- DIFFERENT'}")
    print("OK - all tables match" if not bad else f"{bad} table(s) differ")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
