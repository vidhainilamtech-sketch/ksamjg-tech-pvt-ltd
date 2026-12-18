"""Create roles, the initial login accounts and default shifts. Run from backend/:  py -m app.seed
Stations and employees are added later from the Details screens."""
from datetime import time
from .database import Base, engine, SessionLocal
from .models import Role, User, Shift, Station, Designation, PERMISSIONS
from .auth import hash_password

ROLES = [
    # name, description, permissions, is_super
    ("Super Admin", "Full access to everything. Cannot be edited.", [], True),
    ("Administrator", "Full operational access (same as Super Admin, except Super Admin accounts).", list(PERMISSIONS), False),
    ("Manager", "No access yet. Super Admin can tick permissions in Roles.", [], False),
    ("Assistant Manager", "No access yet. Super Admin can tick permissions in Roles.", [], False),
]

USERS = [
    # username, full name, role, password
    ("superadmin", "Super Admin", "Super Admin", "Admin@123"),
    ("manager", "Manager", "Manager", "Manager@123"),
    ("asstmgr1", "Assistant Manager 1", "Administrator", "Asst@123"),
    ("asstmgr2", "Assistant Manager 2", "Assistant Manager", "Asst@123"),
]

SHIFTS = [
    # type, details, start, end, asks for extra amount when marking
    ("A", "Morning", time(6, 0), time(14, 0), False),
    ("B", "Afternoon", time(14, 0), time(22, 0), False),
    ("C", "Night", time(22, 0), time(6, 0), False),
    ("G", "General", time(9, 0), time(18, 0), False),
    ("DS", "Double Shift", None, None, True),
]

# Sample stations for testing; the full list of ~60 is uploaded later from Details → Stations.
STATIONS = [("Airport", "SAP"), ("Thirumangalam", "STM"), ("Koyambedu", "SKO")]

# Starting designations (employee job roles); more are added from Details → Designations.
DESIGNATIONS = [("HR", "HR"), ("IT", "IT"), ("Technician", "TECH"), ("Painter", "PNT"), ("Electrician", "ELEC")]


def run():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    if db.query(User).count():
        print("Database already seeded.")
        return
    roles = {}
    for name, desc, perms, sup in ROLES:
        roles[name] = Role(name=name, description=desc, permissions=perms, is_super=sup)
        db.add(roles[name])
    db.flush()
    for username, full_name, role, pw in USERS:
        db.add(User(username=username, full_name=full_name, role_id=roles[role].id, password_hash=hash_password(pw)))
    for t, d, s, e, m in SHIFTS:
        db.add(Shift(shift_type=t, details=d, start_time=s, end_time=e, extra_pay=m))
    for name, code in STATIONS:
        db.add(Station(name=name, code=code))
    for name, code in DESIGNATIONS:
        db.add(Designation(name=name, code=code))
    db.commit()
    print(f"Seeded {len(ROLES)} roles, {len(USERS)} users, {len(SHIFTS)} shifts, {len(STATIONS)} sample stations.")


if __name__ == "__main__":
    run()
