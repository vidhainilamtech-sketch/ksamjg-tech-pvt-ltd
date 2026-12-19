"""Database backups: download the whole database as one .sql file (manual or the daily automatic save)."""
from datetime import timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..auth import require
from ..backup_dump import sql_dump, now_ist
from ..database import get_db
from ..models import BackupLog, User

router = APIRouter(prefix="/api/backup")


@router.get("/sql")
def download_sql(kind: str = "manual", user: User = Depends(require("backup")), db: Session = Depends(get_db)):
    """The whole database as SQL. Every download is recorded (who / when) because it holds all salaries."""
    try:
        body = sql_dump(user.username)
    except RuntimeError as e:
        raise HTTPException(501, str(e))
    db.add(BackupLog(user_id=user.id, kind="daily" if kind == "daily" else "manual"))
    db.commit()
    name = f"ksamjg-backup-{now_ist():%Y-%m-%d-%H%M}.sql"
    return Response(body, media_type="application/sql",
                    headers={"Content-Disposition": f'attachment; filename="{name}"',
                             "Access-Control-Expose-Headers": "Content-Disposition"})


@router.get("/status")
def status(user: User = Depends(require("backup")), db: Session = Depends(get_db)):
    """Has this user taken today's backup (India date)? + the last 10 downloads by anyone."""
    start = now_ist().replace(hour=0, minute=0, second=0, microsecond=0)
    start_utc = start.astimezone(timezone.utc).replace(tzinfo=None)  # stored times are UTC
    mine = db.scalar(select(BackupLog.id).where(BackupLog.user_id == user.id, BackupLog.created_at >= start_utc).limit(1))
    rows = db.scalars(select(BackupLog).order_by(BackupLog.created_at.desc()).limit(10)).all()
    return {
        "mine_today": mine is not None,
        "history": [{"id": b.id, "username": b.user.username if b.user else "",
                     "full_name": b.user.full_name if b.user else "", "kind": b.kind,
                     "created_at": b.created_at} for b in rows],
    }
