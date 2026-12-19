import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { SiteInfo, SocialIcon } from '../../shared/social';

/** Contact details & social links shown on the public website (footer, robot button). */
@Component({
  selector: 'app-website',
  imports: [FormsModule, SocialIcon],
  template: `
    <p class="muted hint">
      🌐 These appear on the public website – footer, contact section and the “Hi!” robot button.
      Leave a box empty to hide it.
    </p>
    @if (f(); as v) {
      <form class="card site-form" (ngSubmit)="save()">
        <h3>📇 Contact</h3>
        <div class="g2">
          <label
            ><span><app-soc k="website" [size]="16" /> Website</span
            ><input
              name="website"
              [(ngModel)]="v.website"
              placeholder="https://ksamjg.vidhainilam.com"
              [disabled]="ro"
          /></label>
          <label
            ><span><app-soc k="phone" [size]="16" /> Mobile number</span
            ><input
              name="phone"
              [(ngModel)]="v.phone"
              inputmode="tel"
              placeholder="+91 98765 43210"
              [disabled]="ro"
          /></label>
          <label
            ><span><app-soc k="email" [size]="16" /> Email (sales)</span
            ><input name="email" [(ngModel)]="v.email" type="email" [disabled]="ro"
          /></label>
          <label
            ><span><app-soc k="email" [size]="16" /> Gmail</span
            ><input name="email2" [(ngModel)]="v.email2" type="email" [disabled]="ro"
          /></label>
        </div>
        <label
          >Address<textarea
            name="address"
            rows="2"
            [(ngModel)]="v.address"
            [disabled]="ro"
          ></textarea>
        </label>
        <h3>💬 Social media</h3>
        <div class="g2">
          @for (s of socials; track s.k) {
            <label
              ><span><app-soc [k]="s.k" [size]="16" /> {{ s.l }}</span
              ><input
                [name]="s.k"
                [attr.name]="s.k"
                [(ngModel)]="$any(v)[s.k]"
                [placeholder]="s.ph"
                [inputMode]="s.k === 'whatsapp' ? 'tel' : 'url'"
                [disabled]="ro"
            /></label>
          }
        </div>
        @if (err()) {
          <div class="alert err">{{ err() }}</div>
        }
        @if (!ro) {
          <div class="row end">
            <button class="btn primary" [disabled]="busy()">💾 Save</button>
          </div>
        }
      </form>
    }
  `,
  styles: [
    `
      .hint {
        margin: 0 0 0.7rem;
      }
      .site-form {
        display: grid;
        gap: 0.7rem;
        max-width: 860px;
      }
      .site-form h3 {
        margin: 0.3rem 0 0;
        font-size: 0.95rem;
      }
      .g2 {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.6rem 0.9rem;
      }
      label span {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
      }
      @media (max-width: 640px) {
        .g2 {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class Website {
  private api = inject(Api);
  ro = inject(Auth).readOnly();
  f = signal<SiteInfo | null>(null);
  busy = signal(false);
  err = signal('');
  socials = [
    { k: 'whatsapp', l: 'WhatsApp number', ph: '+91 98765 43210' },
    { k: 'facebook', l: 'Facebook', ph: 'https://facebook.com/…' },
    { k: 'instagram', l: 'Instagram', ph: 'https://instagram.com/…' },
    { k: 'linkedin', l: 'LinkedIn', ph: 'https://linkedin.com/company/…' },
    { k: 'youtube', l: 'YouTube', ph: 'https://youtube.com/@…' },
    { k: 'x', l: 'X (Twitter)', ph: 'https://x.com/…' },
  ];
  constructor() {
    this.api.get<SiteInfo>('/site').subscribe((r) => this.f.set(r));
  }
  save() {
    this.busy.set(true);
    this.err.set('');
    this.api.put<SiteInfo>('/site', this.f()).subscribe({
      next: (r) => {
        this.f.set(r);
        this.busy.set(false);
      },
      error: (e) => {
        this.err.set(errMsg(e));
        this.busy.set(false);
      },
    });
  }
}
