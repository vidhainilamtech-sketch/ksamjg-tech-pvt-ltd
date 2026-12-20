# KSAMJG – Deployment record (live: https://ksamjg.vidhainilam.com)

What was done on the live server, in order, with the commands used, plus the standard procedure for
the next release. Server: Hostinger VPS (Ubuntu), user `root`, SSH key login.

> **Rules:** no server access, deploy or push without the owner's OK for that specific action.
> The VPS also hosts other clients' sites — touch only `/var/www/ksamjg`, the `ksamjg-*` systemd units,
> the `ksamjg` PostgreSQL role/database and the `ksamjg.vidhainilam.com` block in Caddy.
> Passwords are never written here: `<password>` = ask the owner. The DB password is kept on the
> server in a root-only file (`/root/.ksamjg-pg-pw`) and in `backend/.env`.

---

## 1. Final layout (same pattern as /var/www/microwood)

```
/var/www/ksamjg/
├── repo/       git clone of GitHub main (source only)
├── backend/    running API: app/, tools/, requirements.txt, .venv/, .env
├── frontend/   built Angular site (contents of frontend/dist/frontend/browser)
├── uploads/    employee ID / Aadhaar photos
├── backups/    .sql dumps (nightly + before each deploy), old tarballs
└── releases/   copy of backend + frontend taken before each deploy (rollback)
```

| Service | Detail |
|---|---|
| `ksamjg-api.service` | uvicorn `app.main:app` on 127.0.0.1:8130, WorkingDirectory `/var/www/ksamjg/backend`, user www-data |
| PostgreSQL | 127.0.0.1:5432, role `ksamjg`, database `ksamjg` |
| Caddy | `ksamjg.vidhainilam.com` → `/api/*` → 127.0.0.1:8130; rest = files in `/var/www/ksamjg/frontend`, SPA fallback `index.html`; automatic HTTPS |
| `ksamjg-backup.timer` | 02:00 daily → `python -m app.nightly_backup` → `/var/www/ksamjg/backups` (30 days kept) |

## 2. History

### 2.1 First hosting (2026-12-18/19)
- DNS: `ksamjg.vidhainilam.com` A record → the VPS IP.
- Created the app folder, Python venv, installed requirements, `backend/.env` (SECRET_KEY, CORS_ORIGINS,
  UPLOAD_DIR), systemd unit `ksamjg-api`, Caddy site block, `systemctl reload caddy`.
- Database at that time: SQLite. Imported the 22 employees, roles (Administrator, Viewer (All), staff),
  temporary logins and December attendance from the owner's Excel sheet.
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
systemctl daemon-reload && systemctl enable --now ksamjg-api
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
curl -s 127.0.0.1:8130/api/health
```

### 2.2 Blank page fix – "MIME type text/html" (2026-12-19)
- Cause: a new `index.html` pointed to `main-….js` / `styles-….css` files that were not uploaded, so Caddy
  returned `index.html` (SPA fallback) for them.
- Fix: rebuilt the approved GitHub `main` and uploaded the **whole** `dist/frontend/browser` folder.
```bash
# on the PC
cd frontend && npx ng build
tar -czf site.tgz -C dist/frontend/browser . && scp site.tgz root@<server>:/tmp/
# on the server
tar -xzf /tmp/site.tgz -C /var/www/ksamjg/frontend
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://ksamjg.vidhainilam.com/main-<hash>.js
```

### 2.3 Excel attendance import + recalculation (2026-12-19)
- July / August / September sheets imported at ₹800/day (dry run first, then `--apply`);
  December re-priced at each employee's current per-day rate.
```bash
.venv/bin/python -m tools.import_attendance marks.json          # dry run
.venv/bin/python -m tools.import_attendance marks.json --apply
.venv/bin/python -m tools.recalc_month 2026-12-01 2026-12-31 --apply
```

### 2.4 SQLite → PostgreSQL (2026-12-19)
```bash
cp ksamjg.db /var/www/ksamjg/backups/ksamjg-before-postgres-<date>.db     # + .env and code tarball
sudo -u postgres psql -c "CREATE ROLE ksamjg LOGIN PASSWORD '<password>'"
sudo -u postgres psql -c "CREATE DATABASE ksamjg OWNER ksamjg"
.venv/bin/pip install pg8000
.venv/bin/python -m tools.sqlite_to_pg --sqlite ../backups/ksamjg-before-postgres-<date>.db \
    --pg "postgresql+pg8000://ksamjg:<password>@127.0.0.1:5432/ksamjg"     # prints "OK - all tables match"
# add DATABASE_URL=... to backend/.env
systemctl restart ksamjg-api && curl -s 127.0.0.1:8130/api/health
journalctl -u ksamjg-api --since "-1 min" --no-pager | grep -iE "error|traceback"
```
- Issue met: the first copy failed because the venv did not yet have `pg8000`; installed it and re-ran.

### 2.5 Folder restructure to /var/www/ksamjg (2026-12-19)
- Moved from `/opt/ksamjg` to the microwood-style layout of §1 (repo / backend / frontend / uploads /
  backups / releases); updated `WorkingDirectory`, `UPLOAD_DIR`, `BACKUP_DIR` and the Caddy `root`.
```bash
git clone https://github.com/vidhainilamtech-sketch/ksamjg-tech-pvt-ltd.git /var/www/ksamjg/repo
chown -R www-data:www-data /var/www/ksamjg/backend /var/www/ksamjg/uploads /var/www/ksamjg/backups
systemctl daemon-reload && systemctl restart ksamjg-api && systemctl reload caddy
```

### 2.6 Backup page, install-as-app, logos (2026-12-19 15:12)
- Before: `backups/ksamjg-before-backup-page-2026-12-19-1512.sql`, `releases/2026-12-19-1512-before/`.
- Backend + frontend updated from `main`; `backup` permission added to Administrator and Viewer (All);
  nightly timer installed.
```bash
cp repo/deploy/ksamjg-backup.service repo/deploy/ksamjg-backup.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now ksamjg-backup.timer
systemctl start ksamjg-backup.service && ls -l /var/www/ksamjg/backups     # first file created
```

### 2.7 Frontend release – commit 7ca4483 (2026-12-20 08:34)
- Attendance one-line bar and 1→31 order, fixed tops on Masters / Payroll, payroll opens on the current
  month, table scrollbars, iPhone install help, dashboard date range. Frontend only.
- Before: `backups/ksamjg-before-release-2026-12-20-0834.sql`, `releases/2026-12-20-0834-before/`.
- Checked: home 200, `/api/health` ok, main / polyfills / styles 200 with correct MIME types.

## 3. Standard release procedure (only after the owner's OK)

```bash
# 0. on the PC: checks + build
cd frontend && npx prettier --check "src/**/*.{ts,html,scss,json}" && npm test && npx ng build
tar -czf ../site.tgz -C dist/frontend/browser . && scp ../site.tgz root@<server>:/tmp/

# 1. on the server: backup
T=$(date +%F-%H%M); cd /var/www/ksamjg
PGPASSWORD=$(cat /root/.ksamjg-pg-pw) pg_dump -h 127.0.0.1 -U ksamjg ksamjg > backups/ksamjg-before-release-$T.sql
mkdir -p releases/$T-before && cp -a backend/app backend/tools frontend releases/$T-before/

# 2. code
cd repo && git pull origin main && cd ..
cp -a repo/backend/app repo/backend/tools repo/backend/requirements.txt backend/
backend/.venv/bin/pip install -r backend/requirements.txt
chown -R www-data:www-data backend && systemctl restart ksamjg-api

# 3. site (whole folder)
rm -rf frontend/* && tar -xzf /tmp/site.tgz -C frontend && rm /tmp/site.tgz

# 4. checks
curl -s 127.0.0.1:8130/api/health
curl -s -o /dev/null -w "%{http_code}\n" https://ksamjg.vidhainilam.com/
journalctl -u ksamjg-api -n 50 --no-pager
```
Then open the site, log in, check the changed pages.

## 4. Rollback

```bash
cd /var/www/ksamjg; R=releases/<date>-before
cp -a $R/app $R/tools backend/ && rm -rf frontend/* && cp -a $R/frontend/. frontend/
chown -R www-data:www-data backend && systemctl restart ksamjg-api
```

## 5. Restore the database from a backup

```bash
systemctl stop ksamjg-api
sudo -u postgres psql -c "DROP DATABASE ksamjg" -c "CREATE DATABASE ksamjg OWNER ksamjg"
PGPASSWORD=$(cat /root/.ksamjg-pg-pw) psql -h 127.0.0.1 -U ksamjg -d ksamjg -f backups/<file>.sql
systemctl start ksamjg-api
```
Take a fresh `pg_dump` first, even of a broken database.

## 6. Useful checks

```bash
systemctl status ksamjg-api ksamjg-backup.timer
journalctl -u ksamjg-api -f
systemctl list-timers ksamjg-backup.timer
ls -lt /var/www/ksamjg/backups | head
df -h /
```

## 7. Backups and release copies on the server (so far)

| File / folder | Made |
|---|---|
| `backups/ksamjg-before-postgres-<date>.db`, `env-before-postgres-…`, `code-before-postgres-….tgz` | before the PostgreSQL switch |
| `backups/ksamjg-before-backup-page-2026-12-19-1512.sql`, `releases/2026-12-19-1512-before/` | before the Backup page release |
| `backups/ksamjg-before-release-2026-12-20-0834.sql`, `releases/2026-12-20-0834-before/` | before the 7ca4483 release |
| `backups/ksamjg-backup-<date>.sql` | nightly, 02:00, 30 days kept |
