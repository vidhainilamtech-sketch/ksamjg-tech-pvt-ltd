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
}[] = [
  {
    path: 'stations',
    label: 'Stations',
    perm: 'stations',
    desc: 'Names & codes',
    icon: '📍',
    bg: '#dbeafe',
  },
  {
    path: 'shifts',
    label: 'Shifts',
    perm: 'shifts',
    desc: 'A, B, C, G, DS',
    icon: '🕒',
    bg: '#fef3c7',
  },
  {
    path: 'designations',
    label: 'Designations',
    perm: 'employees',
    desc: 'HR, IT, Technician…',
    icon: '🏷️',
    bg: '#fce7f3',
  },
  {
    path: 'employees',
    label: 'Employees',
    perm: 'employees',
    desc: 'Staff & documents',
    icon: '👷',
    bg: '#dcfce7',
  },
  {
    path: 'users',
    label: 'Users',
    perm: 'users',
    desc: 'Login accounts',
    icon: '🔑',
    bg: '#ede9fe',
  },
  {
    path: 'roles',
    label: 'Roles',
    perm: 'roles',
    desc: 'Access rights',
    icon: '🛡️',
    bg: '#e0f2fe',
  },
];

@Component({
  selector: 'app-details',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: ` <nav class="chips-nav" aria-label="Masters">
      @for (t of tabs(); track t.path) {
        <a [routerLink]="t.path" routerLinkActive="on"
          ><span class="ci" [style.background]="t.bg">{{ t.icon }}</span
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
