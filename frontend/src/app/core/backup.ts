import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from './api';
import { Auth } from './auth';
import { Toast } from '../shared/toast';

export interface BackupRow {
  id: number;
  username: string;
  full_name: string;
  kind: 'manual' | 'daily';
  created_at: string;
}

/* ---- tiny IndexedDB store: the chosen folder handle survives page reloads (per browser) ---- */
const DB = 'ksamjg-backup';
function idb(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}
async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await idb();
  return new Promise((ok) => {
    const q = db.transaction('kv').objectStore('kv').get(key);
    q.onsuccess = () => ok(q.result as T);
    q.onerror = () => ok(undefined);
  });
}
async function idbSet(key: string, v: unknown) {
  const db = await idb();
  return new Promise<void>((ok) => {
    const t = db.transaction('kv', 'readwrite');
    v === undefined ? t.objectStore('kv').delete(key) : t.objectStore('kv').put(v, key);
    t.oncomplete = () => ok();
    t.onerror = () => ok();
  });
}

/** Local calendar day, e.g. 2026-12-19. */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Database backups (.sql).
 * - Download now: any time, phone or PC.
 * - Daily: on a PC with Chrome / Edge the user picks a folder once; the first time the app is
 *   opened each day, that day's file is written there automatically. Browsers that cannot write
 *   to a folder (phones, Firefox, Safari) get a one-tap reminder on the dashboard instead.
 * Settings are per user AND per device (each person's own computer / phone).
 */
@Injectable({ providedIn: 'root' })
export class Backups {
  private http = inject(HttpClient);
  private api = inject(Api);
  private auth = inject(Auth);
  private toast = inject(Toast);

  /** This browser can save into a chosen folder (Chrome / Edge on a computer). */
  readonly canUseFolder =
    typeof (window as any).showDirectoryPicker === 'function' &&
    !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  readonly daily = signal(false);
  readonly folder = signal('');
  /** Last daily backup taken on this device (yyyy-mm-dd). */
  readonly last = signal('');
  /** Daily backup is on and today's is not taken yet on this device. */
  readonly due = signal(false);
  /** Folder chosen, but the browser wants one tap to allow saving again. */
  readonly needsAllow = signal(false);
  readonly busy = signal(false);

  private started = '';
  private key(k: string) {
    return `ksamjg_bk_${k}_${this.auth.user()?.username ?? ''}`;
  }

  /** Called once when the app opens: runs today's automatic backup if it is due. */
  async start() {
    const u = this.auth.user()?.username ?? '';
    if (!u || !this.auth.can('backup') || this.started === u) return;
    this.started = u;
    this.daily.set(localStorage.getItem(this.key('daily')) === '1');
    this.last.set(localStorage.getItem(this.key('last')) ?? '');
    const h = await this.handle();
    this.folder.set(h ? h.name || 'Backup folder' : '');
    await this.checkDue(false);
  }

  private async handle(): Promise<any | undefined> {
    if (!this.canUseFolder) return undefined;
    return idbGet<any>(this.key('dir')).catch(() => undefined);
  }

  /** Daily on + not done today → try to save silently (only if the browser already allows it). */
  private async checkDue(userTap: boolean) {
    if (!this.daily() || this.last() === today()) {
      this.due.set(false);
      this.needsAllow.set(false);
      return;
    }
    const h = await this.handle();
    if (h) {
      let perm = await h.queryPermission?.({ mode: 'readwrite' });
      if (perm !== 'granted' && userTap) perm = await h.requestPermission?.({ mode: 'readwrite' });
      if (perm === 'granted') {
        await this.saveToFolder(h);
        return;
      }
      this.needsAllow.set(true);
    }
    this.due.set(true);
  }

  private async fetchSql(kind: 'manual' | 'daily') {
    const r = await firstValueFrom(
      this.http.get(this.api.base + '/backup/sql', {
        params: { kind },
        responseType: 'blob',
        observe: 'response',
      }),
    );
    const cd = r.headers.get('Content-Disposition') ?? '';
    const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `ksamjg-backup-${today()}.sql`;
    return { blob: r.body as Blob, name };
  }

  private markDone() {
    this.last.set(today());
    localStorage.setItem(this.key('last'), today());
    this.due.set(false);
    this.needsAllow.set(false);
  }

  private async saveToFolder(h: any) {
    this.busy.set(true);
    try {
      const { blob, name } = await this.fetchSql('daily');
      const f = await h.getFileHandle(name, { create: true });
      const w = await f.createWritable();
      await w.write(blob);
      await w.close();
      this.markDone();
      this.toast.show(
        '💾 Today’s backup saved',
        `${name} → ${h.name ? '“' + h.name + '”' : 'your backup folder'}`,
        'ok',
        4000,
      );
    } catch {
      this.needsAllow.set(true);
      this.due.set(true);
      this.toast.show('Backup not saved', 'Open Backup and tap “Save today’s backup”.', 'warn');
    } finally {
      this.busy.set(false);
    }
  }

  /** Download now → the browser's Downloads folder (works on every phone / PC). */
  async downloadNow() {
    this.busy.set(true);
    try {
      const { blob, name } = await this.fetchSql(this.due() ? 'daily' : 'manual');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      if (this.daily()) this.markDone();
      this.toast.show('💾 Backup downloaded', name, 'ok', 3500);
    } catch {
      /* the error interceptor already showed a message */
    } finally {
      this.busy.set(false);
    }
  }

  /** "Save today's backup" button (dashboard / Backup page): uses the folder if any, else downloads. */
  async saveToday() {
    const h = await this.handle();
    if (h) await this.checkDue(true);
    else await this.downloadNow();
  }

  /** PC (Chrome / Edge): pick the folder once; today's backup is saved there straight away. */
  async chooseFolder() {
    let h: any;
    try {
      h = await (window as any).showDirectoryPicker({ id: 'ksamjg-backup', mode: 'readwrite' });
    } catch {
      return; // cancelled
    }
    await idbSet(this.key('dir'), h);
    this.folder.set(h.name || 'Backup folder');
    this.setDaily(true, false);
    await this.saveToFolder(h);
  }

  async setDaily(on: boolean, check = true) {
    this.daily.set(on);
    localStorage.setItem(this.key('daily'), on ? '1' : '0');
    if (check) await this.checkDue(true);
    if (!on) {
      this.due.set(false);
      this.needsAllow.set(false);
    }
  }

  async forgetFolder() {
    await idbSet(this.key('dir'), undefined);
    this.folder.set('');
    this.needsAllow.set(false);
    await this.checkDue(false);
  }

  history() {
    return this.api.get<{ mine_today: boolean; history: BackupRow[] }>('/backup/status');
  }
}
