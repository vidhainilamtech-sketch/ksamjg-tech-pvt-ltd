import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./ksamjg.db")

# SQLite (default, local dev) or PostgreSQL, e.g. postgresql+pg8000://ksamjg:<pw>@127.0.0.1:5432/ksamjg
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    pool_pre_ping=not DATABASE_URL.startswith("sqlite"),
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def upgrade_schema(existed: set | None = None):
    """Small in-place upgrades for SQLite databases created by older versions (keeps existing data).
    `existed`: table names that were there before create_all() added any new tables."""
    import json
    from sqlalchemy import inspect, text
    if engine.dialect.name != "sqlite":
        # PostgreSQL databases are created from the current models (create_all / tools/sqlite_to_pg.py),
        # so none of the old SQLite upgrade steps below apply. Add future steps portably above this line.
        return
    insp = inspect(engine)
    tables = set(insp.get_table_names())

    def cols(t):
        return {c["name"] for c in insp.get_columns(t)} if t in tables else set()

    with engine.begin() as con:
        # v2.13: database backups – roles that already manage logins (full admin / view-all) get the new
        # "backup" permission once, when the feature arrives. Admins can untick it later in Roles.
        if existed is not None and "roles" in existed and "backup_logs" not in existed:
            for rid, perms in con.execute(text("SELECT id, permissions FROM roles")).all():
                ps = json.loads(perms or "[]")
                if "users" in ps and "backup" not in ps:
                    con.execute(text("UPDATE roles SET permissions = :p WHERE id = :i"),
                                {"p": json.dumps(ps + ["backup"]), "i": rid})
        # v2.1: double shift pays per-day salary + an extra amount entered when marking (was a 2× multiplier).
        if "shifts" in tables and "extra_pay" not in cols("shifts"):
            con.execute(text("ALTER TABLE shifts ADD COLUMN extra_pay BOOLEAN NOT NULL DEFAULT 0"))
            con.execute(text("UPDATE shifts SET extra_pay = 1 WHERE upper(shift_type) = 'DS'"))
        if "pay_multiplier" in cols("shifts"):
            con.execute(text("ALTER TABLE shifts DROP COLUMN pay_multiplier"))
        if "attendance" in tables and "extra_amount" not in cols("attendance"):
            con.execute(text("ALTER TABLE attendance ADD COLUMN extra_amount FLOAT NOT NULL DEFAULT 0"))
            con.execute(text("UPDATE attendance SET amount = per_day_salary"))
        if "salaries" in tables and "extra_total" not in cols("salaries"):
            con.execute(text("ALTER TABLE salaries ADD COLUMN extra_total FLOAT NOT NULL DEFAULT 0"))
        if "pay_units" in cols("salaries"):
            con.execute(text("ALTER TABLE salaries DROP COLUMN pay_units"))
        # v2.2: employees get a designation (Electrician, Painter, HR, IT…).
        if "employees" in tables and "designation_id" not in cols("employees"):
            con.execute(text("ALTER TABLE employees ADD COLUMN designation_id INTEGER REFERENCES designations(id)"))
        # v2.3: day-salaried or fixed monthly salary.
        if "employees" in tables and "salary_type" not in cols("employees"):
            con.execute(text("ALTER TABLE employees ADD COLUMN salary_type VARCHAR(10) NOT NULL DEFAULT 'daily'"))
            con.execute(text("ALTER TABLE employees ADD COLUMN monthly_salary FLOAT NOT NULL DEFAULT 0"))
        # v2.4: self-service logins linked to an employee.
        if "users" in tables and "employee_id" not in cols("users"):
            con.execute(text("ALTER TABLE users ADD COLUMN employee_id INTEGER REFERENCES employees(id)"))
        if "roles" in tables and not con.execute(text("SELECT 1 FROM roles WHERE name = 'Employee'")).first():
            con.execute(text("INSERT INTO roles (name, description, permissions, is_super) VALUES "
                             "('Employee', 'Field staff login: sees only their own attendance and work done. Never salary.', '[]', 0)"))
        # v2.4: salary for any date range (15 / 30 / 45 days…) – rebuild table without the one-per-month rule.
        if "salaries" in tables and "date_from" not in cols("salaries"):
            for (ix,) in con.execute(text("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='salaries' AND sql IS NOT NULL")).all():
                con.execute(text(f'DROP INDEX "{ix}"'))
            con.execute(text("ALTER TABLE salaries RENAME TO salaries_old"))
            Base.metadata.tables["salaries"].create(bind=con)
            con.execute(text("""INSERT INTO salaries (id, employee_id, date_from, date_to, year, month, days_present, extra_total, earned,
                allowances, deductions, net_pay, status, generated_at)
                SELECT id, employee_id, printf('%04d-%02d-01', year, month), date(printf('%04d-%02d-01', year, month), '+1 month', '-1 day'),
                year, month, days_present, extra_total, earned, allowances, deductions, net_pay, status, generated_at FROM salaries_old"""))
            con.execute(text("DROP TABLE salaries_old"))
        # v2.12: per-user enquiry alerts.
        if "users" in tables and "enquiries_seen_at" not in cols("users"):
            con.execute(text("ALTER TABLE users ADD COLUMN enquiries_seen_at DATETIME"))
        # v2.11: attendance can be marked Absent.
        if "attendance" in tables and "absent" not in cols("attendance"):
            con.execute(text("ALTER TABLE attendance ADD COLUMN absent BOOLEAN NOT NULL DEFAULT 0"))
        # v2.10: employee ID number + notes; temporary passwords must be changed at first login.
        if "employees" in tables and "id_no" not in cols("employees"):
            con.execute(text("ALTER TABLE employees ADD COLUMN id_no VARCHAR(40) NOT NULL DEFAULT ''"))
            con.execute(text("ALTER TABLE employees ADD COLUMN notes TEXT NOT NULL DEFAULT ''"))
        if "users" in tables and "must_change_password" not in cols("users"):
            con.execute(text("ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT 0"))
        # v2.9: attendance needs only "present" (station / shift optional), half day; view-only roles.
        if "roles" in tables and "read_only" not in cols("roles"):
            con.execute(text("ALTER TABLE roles ADD COLUMN read_only BOOLEAN NOT NULL DEFAULT 0"))
        if "attendance" in tables and "half_day" not in cols("attendance"):
            for (ix,) in con.execute(text("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='attendance' AND sql IS NOT NULL")).all():
                con.execute(text(f'DROP INDEX "{ix}"'))
            con.execute(text("ALTER TABLE attendance RENAME TO attendance_old"))
            Base.metadata.tables["attendance"].create(bind=con)
            con.execute(text("""INSERT INTO attendance (id, employee_id, date, station_id, shift_id, half_day, check_in, check_out,
                per_day_salary, extra_amount, amount, marked_by, updated_at)
                SELECT id, employee_id, date, station_id, shift_id, 0, check_in, check_out, per_day_salary, extra_amount, amount,
                marked_by, updated_at FROM attendance_old"""))
            con.execute(text("DROP TABLE attendance_old"))
        # v2.8: everyone in payroll by default (per-employee "Salary included"), joining date, advances.
        if "employees" in tables and "in_payroll" not in cols("employees"):
            con.execute(text("ALTER TABLE employees ADD COLUMN joining_date DATE"))
            con.execute(text("ALTER TABLE employees ADD COLUMN in_payroll BOOLEAN NOT NULL DEFAULT 1"))
            if "designations" in tables and "in_payroll" in cols("designations"):
                con.execute(text("UPDATE designations SET in_payroll = 1"))
        if "salaries" in tables and "advance" not in cols("salaries"):
            con.execute(text("ALTER TABLE salaries ADD COLUMN advance FLOAT NOT NULL DEFAULT 0"))
        # v2.7: salary amount can be edited by hand in Payroll.
        if "salaries" in tables and "earned_manual" not in cols("salaries"):
            con.execute(text("ALTER TABLE salaries ADD COLUMN earned_manual BOOLEAN NOT NULL DEFAULT 0"))
        # v2.6: designations can be kept out of payroll; Supervisor added (not in payroll); extra amount on every shift.
        if "designations" in tables and "in_payroll" not in cols("designations"):
            con.execute(text("ALTER TABLE designations ADD COLUMN in_payroll BOOLEAN NOT NULL DEFAULT 1"))
        if "designations" in tables and not con.execute(text("SELECT 1 FROM designations WHERE upper(name) = 'SUPERVISOR'")).first():
            con.execute(text("INSERT INTO designations (name, code, in_payroll, is_active) VALUES ('Supervisor', 'SUP', 0, 1)"))
        if "shifts" in tables:
            con.execute(text("UPDATE shifts SET extra_pay = 1"))
        # v2.5: roles that already had every other permission (e.g. Administrator) also get the new Work Done permission.
        if "roles" in tables:
            import json
            for rid, perms in con.execute(text("SELECT id, permissions FROM roles WHERE is_super = 0")).all():
                cur = json.loads(perms or "[]")
                if "worklog" not in cur and {"attendance", "stations", "shifts", "employees", "salary", "reports", "users", "roles"} <= set(cur):
                    con.execute(text("UPDATE roles SET permissions = :p WHERE id = :i"), {"p": json.dumps(sorted(cur + ["worklog"])), "i": rid})
