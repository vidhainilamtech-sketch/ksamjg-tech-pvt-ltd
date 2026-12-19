import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { Auth, errMsg } from '../../core/auth';
import { FaqItem, SitePageData } from '../legal';
import { Website } from './website';

/** Edit the public Terms & Conditions and FAQ pages. */
@Component({
  selector: 'app-site-pages',
  imports: [FormsModule, DatePipe, RouterLink, Website],
  template: `
    <div class="sp-tabs" role="tablist">
      <button type="button" [class.on]="tab() === 'site'" (click)="tab.set('site')">
        🌐 Contact &amp; social
      </button>
      <button type="button" [class.on]="tab() === 'terms'" (click)="tab.set('terms')">
        📜 Terms &amp; Conditions
      </button>
      <button type="button" [class.on]="tab() === 'faq'" (click)="tab.set('faq')">❓ FAQ</button>
    </div>
    @if (tab() !== 'site') {
      <p class="muted hint">
        📄 Public pages (<a routerLink="/terms" target="_blank">/terms</a>,
        <a routerLink="/faq" target="_blank">/faq</a>) – they also help Google understand the
        company.
      </p>
    }

    @if (tab() === 'site') {
      <app-website />
    } @else if (tab() === 'terms') {
      <form class="card sp-form" (ngSubmit)="saveTerms()">
        <p class="muted sp-tip">
          Tip: start a line with <code>## </code> for a heading. Leave an empty line between
          paragraphs.
        </p>
        <textarea
          name="terms"
          rows="18"
          [(ngModel)]="terms"
          [disabled]="ro"
          aria-label="Terms and conditions text"
        ></textarea>
        <p class="muted sp-upd">{{ updated(termsPage()) }}</p>
        @if (err()) {
          <div class="alert err">{{ err() }}</div>
        }
        @if (!ro) {
          <div class="row end">
            <button class="btn primary" [disabled]="busy()">💾 Save terms</button>
          </div>
        }
      </form>
    } @else {
      <form class="card sp-form" (ngSubmit)="saveFaq()">
        @for (f of faq(); track $index; let i = $index) {
          <div class="sp-q">
            <div class="sp-qh">
              <b>Q{{ i + 1 }}</b>
              @if (!ro) {
                <span class="sp-act">
                  <button
                    type="button"
                    class="sp-b"
                    (click)="move(i, -1)"
                    [disabled]="i === 0"
                    title="Move up"
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="sp-b"
                    (click)="move(i, 1)"
                    [disabled]="i === faq().length - 1"
                    title="Move down"
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="sp-b sp-del"
                    (click)="remove(i)"
                    title="Remove"
                    aria-label="Remove question"
                  >
                    ✕
                  </button>
                </span>
              }
            </div>
            <input
              [name]="'q' + i"
              [(ngModel)]="f.q"
              placeholder="Question"
              maxlength="200"
              [disabled]="ro"
            />
            <textarea
              [name]="'a' + i"
              rows="3"
              [(ngModel)]="f.a"
              placeholder="Answer"
              maxlength="2000"
              [disabled]="ro"
            ></textarea>
          </div>
        } @empty {
          <p class="empty-state">❓ No questions yet.</p>
        }
        @if (!ro) {
          <button type="button" class="btn sm sp-add" (click)="add()">➕ Add question</button>
        }
        <p class="muted sp-upd">{{ updated(faqPage()) }}</p>
        @if (err()) {
          <div class="alert err">{{ err() }}</div>
        }
        @if (!ro) {
          <div class="row end">
            <button class="btn primary" [disabled]="busy()">💾 Save FAQ</button>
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
      .sp-tabs {
        display: flex;
        gap: 0.4rem;
        margin-bottom: 0.7rem;
        overflow-x: auto;
      }
      .sp-tabs button {
        flex: none;
        border: 1px solid var(--line);
        background: var(--card);
        color: var(--text);
        border-radius: 99px;
        padding: 0.4rem 0.9rem;
        font-weight: 600;
        cursor: pointer;
      }
      .sp-tabs button.on {
        background: var(--brand);
        border-color: var(--brand);
        color: #fff;
      }
      .sp-form {
        display: grid;
        gap: 0.7rem;
        max-width: 900px;
      }
      .sp-form textarea[name='terms'] {
        min-height: 320px;
        line-height: 1.5;
      }
      .sp-tip,
      .sp-upd {
        margin: 0;
        font-size: 0.8rem;
      }
      .sp-q {
        display: grid;
        gap: 0.4rem;
        padding: 0.7rem;
        border-radius: 12px;
        background: var(--soft);
      }
      .sp-qh {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .sp-act {
        display: flex;
        gap: 0.25rem;
      }
      .sp-b {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1px solid var(--line);
        background: var(--card);
        color: var(--text);
        cursor: pointer;
        font-weight: 700;
      }
      .sp-b:disabled {
        opacity: 0.35;
        cursor: default;
      }
      .sp-del {
        color: var(--bad);
      }
      .sp-add {
        justify-self: start;
      }
    `,
  ],
})
export class SitePages {
  private api = inject(Api);
  ro = inject(Auth).readOnly();
  tab = signal<'site' | 'terms' | 'faq'>('site');
  termsPage = signal<SitePageData | null>(null);
  faqPage = signal<SitePageData | null>(null);
  terms = '';
  faq = signal<FaqItem[]>([]);
  busy = signal(false);
  err = signal('');
  private date = new DatePipe('en-US');

  constructor() {
    this.api.get<SitePageData>('/pages/terms').subscribe((p) => {
      this.termsPage.set(p);
      this.terms = p.content ?? '';
    });
    this.api.get<SitePageData>('/pages/faq').subscribe((p) => {
      this.faqPage.set(p);
      this.faq.set((p.items ?? []).map((f) => ({ ...f })));
    });
  }

  updated(p: SitePageData | null) {
    if (!p) return '';
    if (!p.updated_at) return 'Starting draft – not saved yet. Review and edit, then Save.';
    return `Last saved ${this.date.transform(p.updated_at + 'Z', 'dd/MM/yyyy, h:mm a')}${p.updated_by ? ' by ' + p.updated_by : ''}`;
  }

  add() {
    this.faq.update((l) => [...l, { q: '', a: '' }]);
  }
  remove(i: number) {
    this.faq.update((l) => l.filter((_, j) => j !== i));
  }
  move(i: number, d: number) {
    this.faq.update((l) => {
      const c = [...l];
      [c[i], c[i + d]] = [c[i + d], c[i]];
      return c;
    });
  }

  private done = (key: 'terms' | 'faq') => ({
    next: (p: SitePageData) => {
      if (key === 'terms') this.termsPage.set(p);
      else {
        this.faqPage.set(p);
        this.faq.set((p.items ?? []).map((f) => ({ ...f })));
      }
      this.busy.set(false);
    },
    error: (e: unknown) => {
      this.err.set(errMsg(e));
      this.busy.set(false);
    },
  });

  saveTerms() {
    this.busy.set(true);
    this.err.set('');
    this.api
      .put<SitePageData>('/pages/terms', { content: this.terms })
      .subscribe(this.done('terms'));
  }
  saveFaq() {
    this.busy.set(true);
    this.err.set('');
    this.api.put<SitePageData>('/pages/faq', { items: this.faq() }).subscribe(this.done('faq'));
  }
}
