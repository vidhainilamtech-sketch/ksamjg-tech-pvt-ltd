import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import { EnquiryAlerts } from '../../core/alerts';

interface Enquiry {
  id: number;
  name: string;
  phone: string;
  email: string;
  company: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

/** Enquiries sent from the public home page form. */
@Component({
  selector: 'app-enquiries',
  imports: [DatePipe],
  template: `
    <p class="muted hint">📨 Enquiry history from the website form – newest first.</p>
    @for (e of items(); track e.id) {
      <div class="card enq" [class.new]="!e.is_read">
        <div class="eh">
          <b>{{ e.name }}</b>
          @if (e.company) {
            <span class="muted">· {{ e.company }}</span>
          }
          @if (!e.is_read) {
            <span class="badge b-new">New</span>
          }
          <span class="grow"></span>
          <small class="muted">{{ e.created_at + 'Z' | date: 'dd/MM/yyyy, h:mm a' }}</small>
        </div>
        <p class="msg">{{ e.message }}</p>
        <div class="ea">
          @if (e.phone) {
            <a class="btn sm" [href]="'tel:' + e.phone">📞 {{ e.phone }}</a>
          }
          @if (e.email) {
            <a class="btn sm" [href]="'mailto:' + e.email">✉️ {{ e.email }}</a>
          }
          <span class="grow"></span>
          @if (!ro) {
            @if (!e.is_read) {
              <button class="btn sm" (click)="read(e)">✓ Mark read</button>
            }
            <button
              class="btn ico i-del sm"
              (click)="del(e)"
              title="Delete"
              aria-label="Delete"
            ></button>
          }
        </div>
      </div>
    } @empty {
      <div class="empty-state">
        <span class="es-emo">📭</span><b>No enquiries yet</b
        ><small>They appear here when someone uses the website form.</small>
      </div>
    }
    @if (total() > items().length) {
      <div class="center"><button class="btn" (click)="more()">Load more</button></div>
    }
  `,
  styles: [
    `
      .hint {
        margin: 0 0 0.7rem;
      }
      .enq {
        margin-bottom: 0.6rem;
        padding: 0.8rem 1rem;
      }
      .enq.new {
        border-left: 4px solid var(--brand);
      }
      .eh,
      .ea {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem;
      }
      .grow {
        flex: 1;
      }
      .msg {
        white-space: pre-wrap;
        margin: 0.5rem 0;
      }
      .b-new {
        background: var(--brand-50);
        color: var(--brand);
      }
      .center {
        text-align: center;
      }
    `,
  ],
})
export class Enquiries {
  private api = inject(Api);
  ro = inject(Auth).readOnly();
  items = signal<Enquiry[]>([]);
  total = signal(0);
  private page = 1;
  constructor() {
    this.load();
    inject(EnquiryAlerts).seen(); // opening the list clears this user's alert
  }
  load() {
    this.api
      .get<{ items: Enquiry[]; total: number }>('/enquiries', { page: this.page, page_size: 20 })
      .subscribe((r) => {
        this.items.set(this.page === 1 ? r.items : [...this.items(), ...r.items]);
        this.total.set(r.total);
      });
  }
  more() {
    this.page++;
    this.load();
  }
  read(e: Enquiry) {
    this.api.post(`/enquiries/${e.id}/read`, {}).subscribe(() => {
      this.items.update((l) => l.map((x) => (x.id === e.id ? { ...x, is_read: true } : x)));
    });
  }
  del(e: Enquiry) {
    if (!confirm(`Delete the enquiry from ${e.name}?`)) return;
    this.api.delete(`/enquiries/${e.id}`).subscribe(() => {
      this.page = 1;
      this.load();
    });
  }
}
