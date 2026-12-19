import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DOCUMENT } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { Api } from '../core/api';

export interface FaqItem {
  q: string;
  a: string;
}
export interface SitePageData {
  slug: 'terms' | 'faq';
  content?: string;
  items?: FaqItem[];
  updated_at: string | null;
  updated_by: string;
}

const SITE = 'https://ksamjg.vidhainilam.com';

/** Plain text → blocks: "## " lines are headings, blank lines start a new paragraph. */
export function textBlocks(text: string): { h: boolean; t: string }[] {
  const out: { h: boolean; t: string }[] = [];
  for (const chunk of (text || '').replace(/\r/g, '').split(/\n\s*\n/)) {
    for (const [i, line] of chunk.split('\n').entries()) {
      const l = line.trim();
      if (!l) continue;
      if (l.startsWith('## ')) out.push({ h: true, t: l.slice(3).trim() });
      else if (i > 0 && out.length && !out[out.length - 1].h) out[out.length - 1].t += ' ' + l;
      else out.push({ h: false, t: l });
    }
  }
  return out;
}

/** Public Terms & Conditions and FAQ pages (text edited by admins in Masters → Terms & FAQ). */
@Component({
  selector: 'app-legal',
  imports: [RouterLink, DatePipe],
  template: `
    <header class="lg-top">
      <a routerLink="/" class="lg-brand"
        ><img src="logo-192.png" alt="KSAMJG Technologies logo" width="40" height="40" /><span
          >KSAMJG <small>TECHNOLOGIES PRIVATE LIMITED</small></span
        ></a
      >
      <nav class="lg-nav">
        <a routerLink="/terms" [class.on]="kind() === 'terms'">Terms</a>
        <a routerLink="/faq" [class.on]="kind() === 'faq'">FAQ</a>
        <a routerLink="/" class="lg-home">← Home</a>
      </nav>
    </header>

    <main class="lg-main">
      <h1>{{ kind() === 'faq' ? 'Frequently Asked Questions' : 'Terms & Conditions' }}</h1>
      @if (page()?.updated_at) {
        <p class="lg-upd">Last updated: {{ page()!.updated_at + 'Z' | date: 'dd/MM/yyyy' }}</p>
      }
      @if (!page()) {
        <p class="lg-muted">Loading…</p>
      } @else if (kind() === 'terms') {
        <article class="lg-card">
          @for (b of blocks(); track $index) {
            @if (b.h) {
              <h2>{{ b.t }}</h2>
            } @else {
              <p>{{ b.t }}</p>
            }
          }
        </article>
      } @else {
        <div class="lg-faq">
          @for (f of page()!.items || []; track $index; let i = $index) {
            <details class="lg-q" [open]="i === 0">
              <summary>{{ f.q }}</summary>
              <p>{{ f.a }}</p>
            </details>
          } @empty {
            <p class="lg-muted">No questions yet.</p>
          }
        </div>
        <p class="lg-more">
          Still have a question? <a routerLink="/" fragment="enquiry">Send us an enquiry →</a>
        </p>
      }
    </main>

    <footer class="lg-foot">
      <p>
        <b>KSAMJG TECHNOLOGIES PRIVATE LIMITED</b> is an independent private limited company (CIN:
        U62010TZ2026PTC038429), Dindigul, Tamil Nadu.
      </p>
      <p class="lg-muted">
        Website, staff management system and web address provided by
        <a href="https://vidhainilam.com" target="_blank" rel="noopener">VidhaiNilam</a>, a separate
        technology service provider.
      </p>
      <p class="lg-links">
        <a routerLink="/">Home</a> · <a routerLink="/terms">Terms &amp; Conditions</a> ·
        <a routerLink="/faq">FAQ</a>
      </p>
    </footer>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: #f5f7fb;
      color: #0f172a;
    }
    .lg-top {
      position: sticky;
      top: 0;
      z-index: 5;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      padding: 0.6rem clamp(0.9rem, 4vw, 2.5rem);
      background: #ffffffe6;
      backdrop-filter: blur(10px);
      border-bottom: 1px solid #e6eaf1;
    }
    .lg-brand {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      color: #0b1e3f;
      text-decoration: none;
      font-weight: 800;
      letter-spacing: 0.04em;
      line-height: 1.1;
    }
    .lg-brand small {
      display: block;
      font-size: 0.62rem;
      font-weight: 600;
      color: #64748b;
    }
    .lg-nav {
      display: flex;
      align-items: center;
      gap: 0.3rem;
    }
    .lg-nav a {
      padding: 0.4rem 0.7rem;
      border-radius: 99px;
      color: #334155;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
    }
    .lg-nav a.on {
      background: #e0e7ff;
      color: #3730a3;
    }
    .lg-main {
      max-width: 860px;
      margin: 0 auto;
      padding: 1.6rem clamp(0.9rem, 4vw, 1.5rem) 2rem;
    }
    h1 {
      margin: 0 0 0.3rem;
      font-size: clamp(1.5rem, 4vw, 2.1rem);
      color: #0b1e3f;
    }
    .lg-upd,
    .lg-muted {
      color: #64748b;
      font-size: 0.85rem;
      margin: 0 0 1rem;
    }
    .lg-card {
      background: #fff;
      border-radius: 18px;
      padding: clamp(1rem, 3vw, 1.6rem);
      box-shadow:
        0 1px 2px #0f172a0a,
        0 10px 30px -16px #0f172a33;
    }
    .lg-card h2 {
      margin: 1.2rem 0 0.35rem;
      font-size: 1.05rem;
      color: #1e3a8a;
    }
    .lg-card h2:first-child {
      margin-top: 0;
    }
    .lg-card p {
      margin: 0 0 0.6rem;
      line-height: 1.65;
      color: #334155;
    }
    .lg-faq {
      display: grid;
      gap: 0.6rem;
    }
    .lg-q {
      background: #fff;
      border-radius: 14px;
      box-shadow:
        0 1px 2px #0f172a0a,
        0 8px 22px -16px #0f172a33;
      overflow: hidden;
    }
    .lg-q summary {
      cursor: pointer;
      list-style: none;
      padding: 0.85rem 2.6rem 0.85rem 1rem;
      font-weight: 700;
      color: #0b1e3f;
      position: relative;
    }
    .lg-q summary::-webkit-details-marker {
      display: none;
    }
    .lg-q summary::after {
      content: '+';
      position: absolute;
      right: 1rem;
      top: 50%;
      transform: translateY(-50%);
      font-size: 1.3rem;
      color: #4f46e5;
      transition: transform 0.2s;
    }
    .lg-q[open] summary::after {
      transform: translateY(-50%) rotate(45deg);
    }
    .lg-q p {
      margin: 0;
      padding: 0 1rem 0.95rem;
      line-height: 1.6;
      color: #334155;
    }
    .lg-more {
      margin-top: 1.2rem;
      color: #475569;
    }
    .lg-more a,
    .lg-foot a {
      color: #4f46e5;
      font-weight: 600;
    }
    .lg-foot {
      padding: 1.4rem clamp(0.9rem, 4vw, 2.5rem) 2rem;
      text-align: center;
      font-size: 0.85rem;
      color: #334155;
      border-top: 1px solid #e6eaf1;
      background: #fff;
    }
    .lg-foot p {
      margin: 0 0 0.4rem;
    }
    @media (max-width: 560px) {
      .lg-brand small {
        display: none;
      }
      .lg-home {
        display: none;
      }
    }
  `,
})
export class LegalPage implements OnInit, OnDestroy {
  private api = inject(Api);
  private title = inject(Title);
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);
  private route = inject(ActivatedRoute);
  kind = signal<'terms' | 'faq'>('terms');
  page = signal<SitePageData | null>(null);
  blocks = computed(() => textBlocks(this.page()?.content ?? ''));
  private ld?: HTMLScriptElement;

  ngOnInit() {
    this.route.data.subscribe((d) => {
      const k = d['kind'] === 'faq' ? 'faq' : 'terms';
      this.kind.set(k);
      this.page.set(null);
      window.scrollTo(0, 0);
      this.seo(k);
      this.api.get<SitePageData>(`/pages/${k}`).subscribe({
        next: (p) => {
          this.page.set(p);
          if (k === 'faq') this.faqSchema(p.items ?? []);
        },
        error: () =>
          this.page.set({ slug: k, content: '', items: [], updated_at: null, updated_by: '' }),
      });
    });
  }

  private seo(k: 'terms' | 'faq') {
    const faq = k === 'faq';
    this.title.setTitle(
      faq
        ? 'FAQ | KSAMJG TECHNOLOGIES PRIVATE LIMITED – CCTV, AFC, PIDS, Dindigul'
        : 'Terms & Conditions | KSAMJG TECHNOLOGIES PRIVATE LIMITED',
    );
    this.meta.updateTag({
      name: 'description',
      content: faq
        ? 'Answers about KSAMJG TECHNOLOGIES PRIVATE LIMITED, an independent Dindigul company for CCTV, AFC, PIDS and telecom systems, and about its website and staff system provider VidhaiNilam.'
        : 'Terms & Conditions for the KSAMJG TECHNOLOGIES PRIVATE LIMITED website. Website, staff management system and web address provided by VidhaiNilam, a separate technology service provider.',
    });
    this.canonical(`${SITE}/${k}`);
    this.ld?.remove();
    this.ld = undefined;
  }

  private canonical(href: string) {
    const l = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (l) l.href = href;
  }

  /** FAQPage structured data so search engines can show the questions directly. */
  private faqSchema(items: FaqItem[]) {
    this.ld?.remove();
    const s = this.doc.createElement('script');
    s.type = 'application/ld+json';
    s.text = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
    this.doc.head.appendChild(s);
    this.ld = s;
  }

  ngOnDestroy() {
    this.ld?.remove();
    this.canonical(`${SITE}/`);
  }
}
