import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import Base, engine, upgrade_schema
from .routers import users, masters, employees, attendance, salary, reports, worklog, me

Base.metadata.create_all(bind=engine)
upgrade_schema()

app = FastAPI(title="KSAMJG TECHNOLOGIES PRIVATE LIMITED – Employee Management API", version="2.4.0")

origins = os.getenv("CORS_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200,https://ksamjg.vidhainilam.com").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

for r in (users.router, masters.router, employees.router, attendance.router, salary.router, reports.router, worklog.router, me.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"status": "ok"}
