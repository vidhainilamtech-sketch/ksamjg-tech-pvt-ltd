import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Backups, BackupRow } from '../core/backup';

/** Database backup: download now, daily automatic backup, and who took the recent ones. */
@Component({
  selector: 'app-backup',
  imports: [DatePipe],
  template: `
    <div class="bk-hero card">
      <span class="bk-ic" aria-hidden="true">💾</span>
      <div>
        <h2>Database backup</h2>
        <p class="muted">
          One <b>.sql</b> file with all data: employees, attendance, payroll, advances, work done
          and logins. 🔒 It includes salaries, so keep it private.
        </p>
      </div>
    </div>

    <div class="bk-grid">
      <section class="card bk-card">
        <h3>⬇️ Download now</h3>
        <p class="muted">
          Saves the file to this device’s Downloads folder. Works on phone and PC.
        </p>
        <button
          type="button"
          class="btn primary bk-go"
          (click)="bk.downloadNow().then(load)"
          [disabled]="bk.busy()"
        >
          {{ bk.busy() ? '⏳ Preparing…' : '💾 Download backup' }}
        </button>
      </section>

      <section class="card bk-card">
        <div class="bk-row">
          <h3>📅 Daily automatic backup</h3>
          <label class="bk-sw" [class.on]="bk.daily()">
            <input
              type="checkbox"
              [checked]="bk.daily()"
              (change)="bk.setDaily($any($event.target).checked).then(load)"
              aria-label="Daily automatic backup"
            />
            <span></span>
          </label>
        </div>
        @if (bk.canUseFolder) {
          <p class="muted">
            Pick a folder on this computer once. Every day, the first time you open the app, that
            day’s file is saved there by itself.
          </p>
          <div class="bk-folder">
            @if (bk.folder()) {
              <span class="chip">📁 {{ bk.folder() }}</span>
              <button type="button" class="btn sm" (click)="bk.chooseFolder().then(load)">
                Change
              </button>
              <button type="button" class="btn sm ghost" (click)="bk.forgetFolder()">Remove</button>
            } @else {
              <button type="button" class="btn sm primary" (click)="bk.chooseFolder().then(load)">
                📁 Choose folder
              </button>
            }
          </div>
        } @else {
          <p class="muted">
            📱 On phones the browser can’t save files by itself. When this is on, the dashboard
            reminds you each day – one tap saves the file to Downloads.
          </p>
        }
        @if (bk.daily()) {
          <p class="bk-state" [class.due]="bk.due()">
            @if (bk.due()) {
              ⏰ Today’s backup is not taken yet.
              <button
                type="button"
                class="btn sm primary"
                (click)="bk.saveToday().then(load)"
                [disabled]="bk.busy()"
              >
                Save today’s backup
              </button>
            } @else {
              ✅ Today’s backup is done on this device.
            }
          </p>
        }
      </section>
    </div>

    <section class="card bk-hist">
      <h3>🕘 Recent backups</h3>
      @if (rows().length) {
        <ul>
          @for (r of rows(); track r.id) {
            <li>
              <span class="bk-k" [class.d]="r.kind === 'daily'">{{
                r.kind === 'daily' ? '📅 Daily' : '⬇️ Manual'
              }}</span>
              <b>{{ r.full_name || r.username }}</b>
              <small class="muted">{{ r.created_at + 'Z' | date: 'dd/MM/yyyy, h:mm a' }}</small>
            </li>
          }
        </ul>
      } @else {
        <p class="empty-state">🗂️ No backups taken yet.</p>
      }
    </section>
  `,
  styles: `
    .bk-hero {
      display: flex;
      gap: 0.9rem;
      align-items: center;
      padding: 1rem 1.1rem;
      margin-bottom: 0.9rem;
    }
    .bk-hero h2 {
      margin: 0 0 0.2rem;
      font-size: 1.15rem;
    }
    .bk-hero p {
      margin: 0;
      font-size: 0.85rem;
    }
    .bk-ic {
      font-size: 2.2rem;
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      flex: none;
      border-radius: 16px;
      background: linear-gradient(135deg, #e0e7ff, #fce7f3);
      animation: bk-float 3s ease-in-out infinite;
    }
    @keyframes bk-float {
      50% {
        transform: translateY(-4px);
      }
    }
    .bk-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 0.9rem;
      margin-bottom: 0.9rem;
    }
    .bk-card,
    .bk-hist,
    .bk-hero {
      margin: 0;
    }
    .bk-hero {
      margin-bottom: 0.9rem;
    }
    .bk-card,
    .bk-hist {
      padding: 1rem 1.1rem;
    }
    h3 {
      margin: 0 0 0.35rem;
      font-size: 1rem;
    }
    .bk-card p {
      margin: 0 0 0.7rem;
      font-size: 0.85rem;
    }
    .bk-go {
      width: 100%;
    }
    .bk-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.6rem;
    }
    .bk-sw {
      position: relative;
      width: 46px;
      height: 26px;
      flex: none;
      cursor: pointer;
    }
    .bk-sw input {
      position: absolute;
      opacity: 0;
      inset: 0;
      margin: 0;
      cursor: pointer;
    }
    .bk-sw span {
      position: absolute;
      inset: 0;
      border-radius: 99px;
      background: #cbd5e1;
      transition: background 0.2s;
      pointer-events: none;
    }
    .bk-sw span::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px #0003;
      transition: transform 0.2s;
    }
    .bk-sw.on span {
      background: #22c55e;
    }
    .bk-sw.on span::after {
      transform: translateX(20px);
    }
    .bk-folder {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
    }
    .chip {
      padding: 0.3rem 0.7rem;
      border-radius: 99px;
      background: var(--soft, #eef2ff);
      font-size: 0.85rem;
      font-weight: 600;
    }
    .bk-state {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin: 0.8rem 0 0 !important;
      padding: 0.55rem 0.75rem;
      border-radius: 12px;
      background: #dcfce7;
      color: #166534;
      font-weight: 600;
    }
    .bk-state.due {
      background: #fef3c7;
      color: #92400e;
    }
    .bk-hist ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.35rem;
    }
    .bk-hist li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 0.65rem;
      border-radius: 12px;
      background: var(--soft, #f8fafc);
      font-size: 0.88rem;
    }
    .bk-hist li small {
      margin-left: auto;
    }
    .bk-k {
      padding: 0.1rem 0.5rem;
      border-radius: 99px;
      font-size: 0.75rem;
      font-weight: 700;
      background: #e0e7ff;
      color: #3730a3;
    }
    .bk-k.d {
      background: #dcfce7;
      color: #166534;
    }
    @media (max-width: 640px) {
      .bk-hero {
        padding: 0.8rem;
      }
      .bk-ic {
        width: 46px;
        height: 46px;
        font-size: 1.8rem;
      }
      .bk-card,
      .bk-hist {
        padding: 0.85rem;
      }
    }
  `,
})
export class BackupPage {
  bk = inject(Backups);
  rows = signal<BackupRow[]>([]);
  load = () => {
    this.bk.history().subscribe((r) => this.rows.set(r.history));
  };
  constructor() {
    this.bk.start().then(this.load);
  }
}
