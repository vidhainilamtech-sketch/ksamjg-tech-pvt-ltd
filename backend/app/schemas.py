import re
from datetime import date, time
from typing import Generic, TypeVar, Literal
from pydantic import model_validator, BaseModel, ConfigDict, Field, field_validator

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


def _strip(v):
    return v.strip() if isinstance(v, str) else v


# ---------- Roles & users ----------
class RoleIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str = ""
    permissions: list[str] = []
    read_only: bool = False
    _s = field_validator("name", mode="before")(_strip)


class RoleOut(RoleIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_super: bool
    user_count: int = 0
    user_names: list[str] = []


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    full_name: str
    email: str
    phone: str
    role_id: int
    role_name: str = ""
    is_active: bool
    is_super: bool = False
    read_only: bool = False
    must_change_password: bool = False
    permissions: list[str] = []
    employee_id: int | None = None
    employee_name: str = ""


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=1)
    email: str = ""
    phone: str = ""
    role_id: int
    employee_id: int | None = None
    is_active: bool = True
    _s = field_validator("username", "full_name", mode="before")(_strip)


class UserUpdate(BaseModel):
    full_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role_id: int | None = None
    employee_id: int | None = None
    is_active: bool | None = None
    password: str | None = Field(None, min_length=6)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PasswordChange(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6)


# ---------- Masters ----------
class StationIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str = Field("", max_length=20)  # optional: blank → taken from the name
    is_active: bool = True
    _s = field_validator("name", "code", mode="before")(_strip)

    @model_validator(mode="after")
    def default_code(self):
        self.code = (self.code or re.sub(r"[^A-Za-z0-9]+", "", self.name)[:20] or self.name[:20]).upper()
        return self


class StationOut(StationIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class StationBulk(BaseModel):
    stations: list[StationIn]


class ShiftIn(BaseModel):
    shift_type: str = Field(min_length=1, max_length=10)
    details: str = Field(min_length=1, max_length=120)
    start_time: time | None = None
    end_time: time | None = None
    extra_pay: bool = False
    is_active: bool = True
    _s = field_validator("shift_type", "details", mode="before")(_strip)

    @field_validator("shift_type")
    @classmethod
    def upper(cls, v: str) -> str:
        return v.upper()


class ShiftOut(ShiftIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class DesignationIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    code: str = Field(min_length=1, max_length=20)
    in_payroll: bool = True
    is_active: bool = True
    _s = field_validator("name", "code", mode="before")(_strip)

    @field_validator("code")
    @classmethod
    def upper(cls, v: str) -> str:
        return v.upper()


class DesignationOut(DesignationIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


Gender = Literal["Male", "Female", "Other", ""]
Blood = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", ""]


class EmployeeIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    emp_code: str | None = None  # auto-generated when blank
    designation_id: int
    dob: date | None = None
    joining_date: date | None = None
    id_no: str = Field("", max_length=40)
    notes: str = Field("", max_length=5000)
    in_payroll: bool = True
    gender: Gender = ""
    blood_group: Blood = ""
    salary_type: Literal["daily", "monthly"] = "daily"
    per_day_salary: float = Field(0, ge=0)
    monthly_salary: float = Field(0, ge=0)
    status: Literal["active", "inactive"] = "active"
    _s = field_validator("name", "emp_code", mode="before")(_strip)


class EmployeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    emp_code: str
    name: str
    designation_id: int | None
    designation_name: str = ""
    dob: date | None
    joining_date: date | None = None
    id_no: str = ""
    notes: str = ""
    in_payroll: bool = True
    gender: str
    blood_group: str
    salary_type: str = "daily"
    per_day_salary: float
    monthly_salary: float = 0
    status: str
    has_aadhaar: bool = False
    has_pan: bool = False
    paid_till: date | None = None


# ---------- Attendance ----------
class AttendanceIn(BaseModel):
    employee_id: int
    date: date
    station_id: int | None = None
    shift_id: int | None = None
    half_day: bool = False
    absent: bool = False
    check_in: time | None = None
    check_out: time | None = None
    extra_amount: float = Field(0, ge=0, le=100000)


class AttendanceOut(BaseModel):
    id: int
    employee_id: int
    emp_code: str
    employee_name: str
    designation_name: str = ""
    date: date
    station_id: int | None = None
    station_name: str = ""
    station_code: str = ""
    shift_id: int | None = None
    shift_type: str = ""
    shift_details: str = ""
    shift_extra_pay: bool = True
    half_day: bool = False
    absent: bool = False
    check_in: time | None
    check_out: time | None
    per_day_salary: float
    extra_amount: float
    amount: float
    paid: bool = False


# ---------- Salary ----------
class SalaryOut(BaseModel):
    id: int
    employee_id: int
    emp_code: str
    employee_name: str
    salary_type: str = "daily"
    date_from: date
    date_to: date
    year: int
    month: int
    days_present: int
    extra_total: float
    earned: float
    allowances: float
    deductions: float
    advance: float = 0
    net_pay: float
    status: str


class SalaryGenerate(BaseModel):
    date_from: date
    date_to: date
    employee_ids: list[int] | None = None  # None = everyone with attendance (+ active monthly staff)


class AdvanceIn(BaseModel):
    employee_id: int
    date: date
    amount: float = Field(gt=0)
    note: str = Field("", max_length=255)


class SalaryUpdate(BaseModel):
    earned: float | None = Field(None, ge=0)
    allowances: float | None = Field(None, ge=0)
    deductions: float | None = Field(None, ge=0)
    status: Literal["generated", "paid"] | None = None


# ---------- Work done reports ----------
class WorkLogIn(BaseModel):
    date: date
    employee_id: int | None = None  # self-service users: always their own
    content: str = Field(min_length=3, max_length=5000)
    station_ids: list[int] = []
    all_stations: bool = False
    _s = field_validator("content", mode="before")(_strip)


class WorkLogOut(BaseModel):
    id: int
    date: date
    employee_id: int | None
    employee_name: str = ""
    designation_name: str = ""
    content: str
    station_ids: list[int]
    all_stations: bool
    stations: list[str] = []
    created_by_name: str = ""
    can_edit: bool = False
