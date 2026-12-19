"""Server safety copy: save the whole database as .sql every night and keep the last 30 days.

Run from backend/:   python -m app.nightly_backup
On the live server a systemd timer runs it at 02:00 (see deploy/ksamjg-backup.timer).
Folder: BACKUP_DIR env, default <project>/backups  (live: /var/www/ksamjg/backups).
"""
import os
from datetime import timedelta
from pathlib import Path
from .backup_dump import sql_dump, now_ist

KEEP_DAYS = 30


def main() -> Path:
    folder = Path(os.getenv("BACKUP_DIR", Path(__file__).resolve().parents[2] / "backups"))
    folder.mkdir(parents=True, exist_ok=True)
    today = now_ist()
    out = folder / f"ksamjg-nightly-{today:%Y-%m-%d}.sql"
    tmp = out.with_suffix(".sql.part")
    tmp.write_text(sql_dump("nightly server backup"), encoding="utf-8")
    tmp.replace(out)
    cutoff = f"ksamjg-nightly-{today - timedelta(days=KEEP_DAYS):%Y-%m-%d}.sql"
    for old in folder.glob("ksamjg-nightly-*.sql"):
        if old.name < cutoff:
            old.unlink(missing_ok=True)
    print(f"saved {out} ({out.stat().st_size // 1024} KB)")
    return out


if __name__ == "__main__":
    main()
