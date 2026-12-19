import os
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from .database import Base, engine, upgrade_schema
from sqlalchemy import inspect
from .routers import users, masters, employees, attendance, salary, reports, worklog, me, extra, backup, pages

_existed = set(inspect(engine).get_table_names())
Base.metadata.create_all(bind=engine)
upgrade_schema(_existed)

# API docs are hidden on the live server (set ENABLE_DOCS=1 to see /docs locally).
_docs = os.getenv("ENABLE_DOCS", "1" if not os.getenv("SECRET_KEY") else "0") == "1"
app = FastAPI(title="KSAMJG TECHNOLOGIES PRIVATE LIMITED – Employee Management API", version="2.5.0",
              docs_url="/docs" if _docs else None, redoc_url=None, openapi_url="/openapi.json" if _docs else None)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("Cache-Control", "no-store")
    return resp

origins = os.getenv("CORS_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200,https://ksamjg.vidhainilam.com").split(",")
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

for r in (users.router, masters.router, employees.router, attendance.router, salary.router, reports.router, worklog.router, me.router, extra.router, backup.router, pages.router):
    app.include_router(r)


@app.exception_handler(Exception)
async def unexpected(request: Request, exc: Exception):
    """Any unexpected crash: log it, answer with a clean 500 (no stack trace to the browser)."""
    logging.getLogger("ksamjg").exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong. Please try again."})


@app.get("/api/health")
def health():
    return {"status": "ok"}
