# KSAMJG – server layout and deployment (Hostinger VPS)

Tech stack: **Angular** (frontend) · **Python FastAPI** (backend) · **PostgreSQL** (database).
Nothing is deployed or pushed without the owner's written OK for that release.

## Folder layout on the server (same pattern as /var/www/microwood)

```
/var/www/ksamjg/
├── repo/        git clone of github.com/vidhainilamtech-sketch/ksamjg-tech-pvt-ltd (main) – source only
├── backend/     the running API: app/, tools/, requirements.txt, .venv/, .env (root:www-data 640)
├── frontend/    the built Angular site (contents of frontend/dist/frontend/browser) – Caddy serves this
├── uploads/     employee ID-card / Aadhaar photos (UPLOAD_DIR) – never overwritten by a deploy
├── backups/     database .sql dumps (nightly + before every deploy), old site/code tarballs
└── releases/    one folder per deploy, e.g. 2026-12-21-1030/ (backend + frontend copy) for quick rollback
```

Owner: `www-data:www-data` for backend/, uploads/, backups/ (the API service runs as www-data).

## Services

| What | Where |
|---|---|
| API | systemd `ksamjg-api` → `uvicorn app.main:app --host 127.0.0.1 --port 8130`, WorkingDirectory `/var/www/ksamjg/backend` |
| Database | PostgreSQL on 127.0.0.1:5432, role `ksamjg`, database `ksamjg` |
| Web | Caddy: `ksamjg.vidhainilam.com` → `/api/*` to 127.0.0.1:8130, everything else from `/var/www/ksamjg/frontend` (SPA fallback to index.html) |
| Nightly backup | systemd timer `ksamjg-backup.timer` 02:00 → `python -m app.nightly_backup` (BACKUP_DIR=/var/www/ksamjg/backups, keeps 30 days) – files in this folder |

`backend/.env`:
```
DATABASE_URL=postgresql+pg8000://ksamjg:<password>@127.0.0.1:5432/ksamjg
SECRET_KEY=<long random>
CORS_ORIGINS=https://ksamjg.vidhainilam.com
UPLOAD_DIR=/var/www/ksamjg/uploads/employees
BACKUP_DIR=/var/www/ksamjg/backups
```

## First move to PostgreSQL (one time)

1. Backup: copy the live SQLite file to `backups/ksamjg-before-postgres-<date>.db`.
2. Create role + database `ksamjg` (owner ksamjg).
3. `cd /var/www/ksamjg/backend && .venv/bin/python -m tools.sqlite_to_pg --sqlite ../backups/ksamjg-before-postgres-<date>.db --pg "postgresql+pg8000://ksamjg:<pw>@127.0.0.1:5432/ksamjg"`
   → prints row counts for both databases, "OK - all tables match", exit code 0.
4. Put `DATABASE_URL` in `.env`, restart `ksamjg-api`, check `/api/health` and log in.

## Normal update (after the owner approves a release)

1. `pg_dump` → `backups/ksamjg-<date>.sql`; copy current backend/app + frontend into `releases/<date>/`.
2. `cd repo && git pull origin main`.
3. Backend: copy `repo/backend/app`, `repo/backend/tools` → `backend/`; `pip install -r requirements.txt`;
   `chown -R www-data:www-data backend`; `systemctl restart ksamjg-api`.
4. Frontend: build on a computer (`cd frontend && npm ci && npx ng build`) and upload the **whole**
   `dist/frontend/browser` folder into `frontend/` – never only index.html (it points to that build's own js/css files).
5. Check: `curl -s 127.0.0.1:8130/api/health`, open the site, log in.

Rollback: copy `releases/<date>/` back and restart `ksamjg-api`; restore the database from the `.sql` in backups if needed.
