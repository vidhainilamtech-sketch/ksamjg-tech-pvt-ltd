import { HeightVar } from '../../shared/height-var';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../../core/auth';
import { Perm } from '../../core/api';

export const DETAIL_TABS: {
  path: string;
  label: string;
  perm: Perm;
  desc: string;
  icon: string;
  bg: string;
  c1: string;
  c2: string;
}[] = [
  {
    path: 'stations',
    c1: '#3b82f6',
    c2: '#2563eb',
    label: 'Stations',
    perm: 'stations',
    desc: 'Names & codes',
    icon: '📍',
    bg: '#dbeafe',
  },
  {
    path: 'shifts',
    c1: '#f59e0b',
    c2: '#d97706',
    label: 'Shifts',
    perm: 'shifts',
    desc: 'A, B, C, G, DS',
    icon: '🕒',
    bg: '#fef3c7',
  },
  {
    path: 'designations',
    c1: '#ec4899',
    c2: '#db2777',
    label: 'Designations',
    perm: 'employees',
    desc: 'HR, IT, Technician…',
    icon: '🏷️',
    bg: '#fce7f3',
  },
  {
    path: 'employees',
    c1: '#10b981',
    c2: '#059669',
    label: 'Employees',
    perm: 'employees',
    desc: 'Staff & documents',
    icon: '👷',
    bg: '#dcfce7',
  },
  {
    path: 'users',
    c1: '#8b5cf6',
    c2: '#7c3aed',
    label: 'Users',
    perm: 'users',
    desc: 'Login accounts',
    icon: '🔑',
    bg: '#ede9fe',
  },
  {
    path: 'roles',
    c1: '#0ea5e9',
    c2: '#0284c7',
    label: 'Roles',
    perm: 'roles',
    desc: 'Access rights',
    icon: '🛡️',
    bg: '#e0f2fe',
  },
  {
    path: 'enquiries',
    c1: '#f43f5e',
    c2: '#e11d48',
    label: 'Enquiries',
    perm: 'users',
    desc: 'Website messages',
    icon: '📨',
    bg: '#ffe4e6',
  },
  {
    path: 'website',
    c1: '#14b8a6',
    c2: '#0d9488',
    label: 'Website',
    perm: 'users',
    desc: 'Contact, Terms & FAQ',
    icon: '🌐',
    bg: '#ccfbf1',
  },
];

@Component({
  selector: 'app-details',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HeightVar],
  template: ` <nav class="chips-nav" heightVar="--chips-h" aria-label="Masters">
      @for (t of tabs(); track t.path) {
        <a [routerLink]="t.path" routerLinkActive="on" [style.--c1]="t.c1" [style.--c2]="t.c2"
          ><span class="ci">{{ t.icon }}</span
          ><span
            >{{ t.label }}<small>{{ t.desc }}</small></span
          ></a
        >
      }
    </nav>
    <router-outlet />`,
})
export class Details {
  private auth = inject(Auth);
  tabs = computed(() => {
    this.auth.user();
    return DETAIL_TABS.filter((t) => this.auth.can(t.perm));
  });
}

/** /details → open the first tab the user may see. */
@Component({ selector: 'app-details-home', template: '' })
export class DetailsHome {
  constructor() {
    const auth = inject(Auth);
    const first = DETAIL_TABS.find((t) => auth.can(t.perm));
    inject(Router).navigate(['/details', first?.path ?? '']);
  }
}
