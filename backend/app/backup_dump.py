"""Whole-database backup as one plain .sql file.

SQLite: the standard SQLite dump.   Restore: sqlite3 ksamjg-restored.db < backup.sql
PostgreSQL: CREATE TABLE + INSERT statements for every table, in foreign-key order, then the id
sequences are moved past the highest id.   Restore into an EMPTY database:
    psql -U ksamjg -d ksamjg_restored -f backup.sql
"""
import json
from datetime import date, datetime, time, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.schema import CreateTable
from .database import Base, engine

IST = timezone(timedelta(hours=5, minutes=30))


def now_ist() -> datetime:
    return datetime.now(IST)


def _lit(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (dict, list)):
        v = json.dumps(v, ensure_ascii=False)
    elif isinstance(v, (datetime, date, time)):
        v = v.isoformat()
    return "'" + str(v).replace("'", "''") + "'"


def _pg_lines() -> list[str]:
    from . import models  # noqa: F401  (registers every table)
    lines = ["BEGIN;"]
    with engine.connect() as con:
        for t in Base.metadata.sorted_tables:
            lines.append(str(CreateTable(t).compile(dialect=engine.dialect)).strip() + ";")
            cols = [c.name for c in t.columns]
            head = f'INSERT INTO "{t.name}" (' + ", ".join(f'"{c}"' for c in cols) + ") VALUES "
            for row in con.execute(select(t)).all():
                lines.append(head + "(" + ", ".join(_lit(v) for v in row) + ");")
            if "id" in t.c and t.c.id.autoincrement is not False and t.c.id.type.python_type is int:
                lines.append(f"SELECT setval(pg_get_serial_sequence('\"{t.name}\"', 'id'), "
                             f'COALESCE((SELECT MAX(id) FROM "{t.name}"), 1));')
    lines.append("COMMIT;")
    return lines


def sql_dump(taken_by: str) -> str:
    if engine.dialect.name == "sqlite":
        raw = engine.raw_connection()
        try:
            lines = list(raw.driver_connection.iterdump())
        finally:
            raw.close()
        restore = "sqlite3 ksamjg-restored.db < this-file.sql"
    elif engine.dialect.name == "postgresql":
        lines = _pg_lines()
        restore = "psql -d <empty database> -f this-file.sql"
    else:
        raise RuntimeError("SQL backup is not available for this database")
    head = [
        "-- KSAMJG TECHNOLOGIES PRIVATE LIMITED - database backup",
        f"-- Taken: {now_ist():%d/%m/%Y %I:%M %p} IST by {taken_by}",
        "-- Contains ALL data (employees, attendance, salaries, logins). Keep this file private.",
        f"-- Restore into an EMPTY database:  {restore}",
        "",
    ]
    return "\n".join(head + lines) + "\n"
