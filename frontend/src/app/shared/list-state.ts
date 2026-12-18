import { signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { ListQuery, Page } from '../core/api';

/** Holds query + result signals for a server-paginated, server-sorted list. */
export class ListState<T> {
  query = signal<ListQuery>({ page: 1, page_size: 10, sort: '', order: 'asc' });
  rows = signal<T[]>([]);
  total = signal(0);
  loading = signal(false);
  private sub?: Subscription;

  constructor(
    private fetch: (q: ListQuery) => Observable<Page<T>>,
    initial: Partial<ListQuery>,
  ) {
    this.query.update((q) => ({ ...q, ...initial }));
  }

  load() {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.sub = this.fetch(this.query()).subscribe({
      next: (r) => {
        this.rows.set(r.items);
        this.total.set(r.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  setPage(page: number) {
    this.query.update((q) => ({ ...q, page }));
    this.load();
  }
  setPageSize(page_size: number) {
    this.query.update((q) => ({ ...q, page_size, page: 1 }));
    this.load();
  }
  setSort(s: { sort: string; order: 'asc' | 'desc' }) {
    this.query.update((q) => ({ ...q, ...s, page: 1 }));
    this.load();
  }
  setFilter(f: Record<string, any>) {
    this.query.update((q) => ({ ...q, ...f, page: 1 }));
    this.load();
  }
}
