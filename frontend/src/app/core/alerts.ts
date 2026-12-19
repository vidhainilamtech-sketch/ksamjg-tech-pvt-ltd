import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';

export interface EnquiryAlert {
  id: number;
  name: string;
  company: string;
  message: string;
  created_at: string;
}

/** New-enquiry alerts for admins and viewers: polls the server, rings and vibrates when a new one arrives. */
@Injectable({ providedIn: 'root' })
export class EnquiryAlerts {
  private api = inject(Api);
  private auth = inject(Auth);
  readonly count = signal(0);
  readonly latest = signal<EnquiryAlert[]>([]);
  private timer: ReturnType<typeof setInterval> | undefined;
  private last = -1;

  start() {
    if (this.timer || !this.auth.can('users')) return;
    this.check();
    this.timer = setInterval(() => this.check(), 60_000);
  }
  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.last = -1;
    this.count.set(0);
    this.latest.set([]);
  }
  check() {
    if (!this.auth.loggedIn() || !this.auth.can('users')) return this.stop();
    this.api.get<{ count: number; latest: EnquiryAlert[] }>('/enquiries/alerts').subscribe({
      next: (r) => {
        if (r.count > 0 && r.count > this.last) this.ring();
        this.last = r.count;
        this.count.set(r.count);
        this.latest.set(r.latest);
      },
      error: () => {},
    });
  }
  /** User opened the enquiries list: clear their personal alert. */
  seen() {
    this.api.post('/enquiries/seen', {}).subscribe({ next: () => {}, error: () => {} });
    this.last = 0;
    this.count.set(0);
    this.latest.set([]);
  }
  /** Two-tone chime (Web Audio, no file) + phone vibration. Browsers may block sound until the page is tapped once. */
  ring() {
    try {
      navigator.vibrate?.([180, 80, 180]);
    } catch {}
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [880, 1320].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = f;
        o.type = 'sine';
        const t = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.32);
      });
      setTimeout(() => ctx.close?.(), 1000);
    } catch {}
  }
}
