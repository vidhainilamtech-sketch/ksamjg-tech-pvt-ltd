// Starts a throwaway backend for E2E tests: a COPY of the local database (never the real one) on port 8011.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const backend = resolve(import.meta.dirname, '../../backend');
const db = join(tmpdir(), 'ksamjg-e2e.db');
rmSync(db, { force: true });
if (existsSync(join(backend, 'ksamjg.db'))) copyFileSync(join(backend, 'ksamjg.db'), db);
const py = join(
  backend,
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
let env = { ...process.env, DATABASE_URL: `sqlite:///${db.replace(/\\/g, '/')}` };

// E2E_PG_URL=postgresql+pg8000://… → copy the SQLite copy into that (throwaway) PostgreSQL database
// and run the tests against PostgreSQL instead.
if (process.env.E2E_PG_URL) {
  const c = spawnSync(
    py,
    ['-m', 'tools.sqlite_to_pg', '--sqlite', db, '--pg', process.env.E2E_PG_URL, '--force'],
    { cwd: backend, env, stdio: 'inherit' },
  );
  if (c.status !== 0) process.exit(c.status ?? 1);
  env = { ...process.env, DATABASE_URL: process.env.E2E_PG_URL };
}

// Known test logins on the copy only.
const setup = `
from app.database import Base, engine, upgrade_schema, SessionLocal
Base.metadata.create_all(bind=engine); upgrade_schema()
from app import seed
try: seed.run()
except Exception: pass
from app.models import User
from app.auth import hash_password
db = SessionLocal()
for u in db.query(User).all():
    pw = {"superadmin": "Admin@123", "vijayakumar": "E2e@admin1", "arjun": "E2e@viewer1"}.get(u.username)
    if pw: u.password_hash, u.must_change_password = hash_password(pw), False
db.commit()
`;
const r = spawnSync(py, ['-c', setup], { cwd: backend, env, stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
const api = spawn(py, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8011'], {
  cwd: backend,
  env,
  stdio: 'inherit',
});
const stop = () => api.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);
api.on('exit', (c) => process.exit(c ?? 0));
