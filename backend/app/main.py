import os
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from .database import Base, engine, upgrade_schema
from .routers import users, masters, employees, attendance, salary, reports, worklog, me, extra

Base.metadata.create_all(bind=engine)
upgrade_schema()

app = FastAPI(title="KSAMJG TECHNOLOGIES PRIVATE LIMITED – Employee Management API", version="2.4.0")

origins = os.getenv("CORS_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200,https://ksamjg.vidhainilam.com").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

for r in (users.router, masters.router, employees.router, attendance.router, salary.router, reports.router, worklog.router, me.router, extra.router):
    app.include_router(r)


@app.exception_handler(Exception)
async def unexpected(request: Request, exc: Exception):
    """Any unexpected crash: log it, answer with a clean 500 (no stack trace to the browser)."""
    logging.getLogger("ksamjg").exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong. Please try again."})


@app.get("/api/health")
def health():
    return {"status": "ok"}
