from datetime import date, datetime, time
from sqlalchemy import (String, Integer, Float, Date, DateTime, Time, ForeignKey, Boolean, JSON, Text,
                        UniqueConstraint)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base

# Permission keys a role can hold. Super Admin role implicitly holds all of them.
PERMISSIONS = {
    "attendance": "Mark & edit attendance",
    "stations": "Manage stations",
    "shifts": "Manage shifts",
    "employees": "Manage employees (incl. Aadhaar/PAN documents)",
    "salary": "Generate & manage salary",
    "reports": "View reports",
    "worklog": "View & manage everyone's work done reports",
    "users": "Manage user logins",
    "roles": "Manage roles & permissions",
    "backup": "Database backup",
}


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)
    description: Mapped[str] = mapped_column(String(255), default="")
    permissions: Mapped[list] = mapped_column(JSON, default=list)
    is_super: Mapped[bool] = mapped_column(Boolean, default=False)  # the locked Super Admin role
    read_only: Mapped[bool] = mapped_column(Boolean, default=False)  # can open everything it is given, but change nothing


class User(Base):
    """A login account (Super Admin, managers, admins). Workforce staff are `Employee` rows."""
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    full_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(120), default="")
    phone: Mapped[str] = mapped_column(String(20), default="")
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"))
    # Self-service login for a workforce employee: sees only their own attendance & work (never salary).
    employee_id: Mapped[int | None] = mapped_column(ForeignKey("employees.id"), nullable=True)
    enquiries_seen_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)  # enquiry alerts: last time this user looked
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True)  # temp password: change at first login
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    role = relationship("Role", lazy="joined")
    employee = relationship("Employee", lazy="joined", foreign_keys=[employee_id])

    @property
    def is_super(self) -> bool:
        return bool(self.role and self.role.is_super)

    @property
    def perms(self) -> list[str]:
        return list(PERMISSIONS) if self.is_super else list(self.role.permissions or [])


class Station(Base):
    __tablename__ = "stations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Shift(Base):
    __tablename__ = "shifts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    shift_type: Mapped[str] = mapped_column(String(10), unique=True)  # A, B, C, G, DS …
    details: Mapped[str] = mapped_column(String(120))  # e.g. Morning
    start_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    end_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    extra_pay: Mapped[bool] = mapped_column(Boolean, default=False)  # DS: ask for an extra amount when marking
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Designation(Base):
    """Job role of a workforce employee, e.g. Electrician (ELEC), Painter (PNT), HR, IT."""
    __tablename__ = "designations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    in_payroll: Mapped[bool] = mapped_column(Boolean, default=True)  # False e.g. Supervisor: never in payroll
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Employee(Base):
    __tablename__ = "employees"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    emp_code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    designation_id: Mapped[int | None] = mapped_column(ForeignKey("designations.id"), nullable=True)
    dob: Mapped[date | None] = mapped_column(Date, nullable=True)
    joining_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    id_no: Mapped[str] = mapped_column(String(40), default="")    # company / ID card number
    notes: Mapped[str] = mapped_column(Text, default="")          # any other details
    in_payroll: Mapped[bool] = mapped_column(Boolean, default=True)  # "Salary included" – untick for owners etc.
    gender: Mapped[str] = mapped_column(String(10), default="")
    blood_group: Mapped[str] = mapped_column(String(5), default="")
    salary_type: Mapped[str] = mapped_column(String(10), default="daily")  # daily / monthly (fixed)
    per_day_salary: Mapped[float] = mapped_column(Float, default=0)
    monthly_salary: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(10), default="active")  # active / inactive
    aadhaar_file: Mapped[str | None] = mapped_column(String(255), nullable=True)
    pan_file: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    designation = relationship("Designation", lazy="joined")

    @property
    def designation_name(self) -> str:
        return self.designation.name if self.designation else ""


class Attendance(Base):
    """One row = employee present on that date (no row = not marked)."""
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("employee_id", "date", name="uq_emp_date"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    station_id: Mapped[int | None] = mapped_column(ForeignKey("stations.id"), nullable=True)  # optional
    shift_id: Mapped[int | None] = mapped_column(ForeignKey("shifts.id"), nullable=True)        # optional
    half_day: Mapped[bool] = mapped_column(Boolean, default=False)
    absent: Mapped[bool] = mapped_column(Boolean, default=False)  # marked absent: counts 0 days, ₹0
    check_in: Mapped[time | None] = mapped_column(Time, nullable=True)
    check_out: Mapped[time | None] = mapped_column(Time, nullable=True)
    per_day_salary: Mapped[float] = mapped_column(Float)  # snapshot at marking time
    extra_amount: Mapped[float] = mapped_column(Float, default=0)  # e.g. double-shift extra (only for extra_pay shifts)
    amount: Mapped[float] = mapped_column(Float)  # day's pay = per_day_salary (½ if half day) + extra_amount
    marked_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    employee = relationship("Employee", lazy="joined")
    station = relationship("Station", lazy="joined")
    shift = relationship("Shift", lazy="joined")


class Salary(Base):
    """Pay for one employee over any period (15 days, a month, 45 days…)."""
    __tablename__ = "salaries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id"), index=True)
    date_from: Mapped[date] = mapped_column(Date, index=True)
    date_to: Mapped[date] = mapped_column(Date, index=True)
    year: Mapped[int] = mapped_column(Integer)   # = date_from's year/month (kept for sorting)
    month: Mapped[int] = mapped_column(Integer)
    days_present: Mapped[int] = mapped_column(Integer)
    extra_total: Mapped[float] = mapped_column(Float, default=0)  # sum of extra amounts (double shifts)
    earned: Mapped[float] = mapped_column(Float)
    earned_manual: Mapped[bool] = mapped_column(Boolean, default=False)  # salary typed by hand: kept on recalculation
    allowances: Mapped[float] = mapped_column(Float, default=0)
    deductions: Mapped[float] = mapped_column(Float, default=0)
    advance: Mapped[float] = mapped_column(Float, default=0)  # advances recovered from this salary
    net_pay: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(20), default="generated")  # generated / paid
    generated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    employee = relationship("Employee", lazy="joined")



class Advance(Base):
    """Money given early; taken off the employee's next salary that is calculated (salary_id set once recovered)."""
    __tablename__ = "advances"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    amount: Mapped[float] = mapped_column(Float)
    note: Mapped[str] = mapped_column(String(255), default="")
    salary_id: Mapped[int | None] = mapped_column(ForeignKey("salaries.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", lazy="joined")


class WorkLog(Base):
    """Daily work done report: what was done, on which date, at which station(s)."""
    __tablename__ = "work_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    employee_id: Mapped[int | None] = mapped_column(ForeignKey("employees.id"), nullable=True, index=True)
    content: Mapped[str] = mapped_column(Text)
    station_ids: Mapped[list] = mapped_column(JSON, default=list)
    all_stations: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    employee = relationship("Employee", lazy="joined")


class Holiday(Base):
    """A company holiday: the whole day shows "H" in the attendance register."""
    __tablename__ = "holidays"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    date: Mapped[date] = mapped_column(Date, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80), default="Holiday")


class Enquiry(Base):
    """Contact / project enquiry sent from the public home page."""
    __tablename__ = "enquiries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), default="")
    email: Mapped[str] = mapped_column(String(120), default="")
    company: Mapped[str] = mapped_column(String(120), default="")
    message: Mapped[str] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)


class SiteSetting(Base):
    """Public website contact details and social links (key → value), edited by admins."""
    __tablename__ = "site_settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(String(300), default="")


class BackupLog(Base):
    """Who downloaded a database backup, and when (manual tap or the daily automatic save)."""
    __tablename__ = "backup_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10), default="manual")  # manual | daily
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    user: Mapped["User"] = relationship()


class SitePage(Base):
    """Editable public pages: Terms & Conditions (text) and FAQ (JSON list of {q, a})."""
    __tablename__ = "site_pages"
    slug: Mapped[str] = mapped_column(String(20), primary_key=True)  # terms | faq
    content: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_by: Mapped[str] = mapped_column(String(120), default="")
