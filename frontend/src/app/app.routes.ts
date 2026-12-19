import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Auth, authGuard, permGuard, pwGuard } from './core/auth';

/** Already signed in → skip the login page and go to the dashboard. */
const guestGuard = () =>
  inject(Auth).loggedIn() ? inject(Router).createUrlTree(['/dashboard']) : true;

export const routes: Routes = [
  // Public company website
  { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home').then((m) => m.Home) },
  // One common login; the user's role permissions decide the menus and pages.
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Login | KSAMJG Technologies',
    loadComponent: () => import('./pages/login').then((m) => m.Login),
  },
  // Public pages, text edited in Masters → Terms & FAQ
  {
    path: 'terms',
    data: { kind: 'terms' },
    title: 'Terms & Conditions | KSAMJG TECHNOLOGIES PRIVATE LIMITED',
    loadComponent: () => import('./pages/legal').then((m) => m.LegalPage),
  },
  {
    path: 'faq',
    data: { kind: 'faq' },
    title: 'FAQ | KSAMJG TECHNOLOGIES PRIVATE LIMITED',
    loadComponent: () => import('./pages/legal').then((m) => m.LegalPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [pwGuard],
    loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      {
        path: 'dashboard',
        title: 'Dashboard | KSAMJG',
        loadComponent: () => import('./pages/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'attendance',
        title: 'Attendance | KSAMJG',
        canActivate: [permGuard('attendance')],
        loadComponent: () => import('./pages/attendance').then((m) => m.AttendancePage),
      },
      {
        path: 'details',
        loadComponent: () => import('./pages/details/details').then((m) => m.Details),
        canActivate: [permGuard('stations', 'shifts', 'employees', 'users', 'roles')],
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () => import('./pages/details/details').then((m) => m.DetailsHome),
          },
          {
            path: 'stations',
            title: 'Stations | KSAMJG',
            canActivate: [permGuard('stations')],
            loadComponent: () => import('./pages/details/stations').then((m) => m.Stations),
          },
          {
            path: 'shifts',
            title: 'Shifts | KSAMJG',
            canActivate: [permGuard('shifts')],
            loadComponent: () => import('./pages/details/shifts').then((m) => m.Shifts),
          },
          {
            path: 'designations',
            title: 'Designations | KSAMJG',
            canActivate: [permGuard('employees')],
            loadComponent: () => import('./pages/details/designations').then((m) => m.Designations),
          },
          {
            path: 'employees',
            title: 'Employees | KSAMJG',
            canActivate: [permGuard('employees')],
            loadComponent: () => import('./pages/details/employees').then((m) => m.Employees),
          },
          {
            path: 'users',
            title: 'Users | KSAMJG',
            canActivate: [permGuard('users')],
            loadComponent: () => import('./pages/details/users').then((m) => m.Users),
          },
          {
            path: 'roles',
            title: 'Roles | KSAMJG',
            canActivate: [permGuard('roles')],
            loadComponent: () => import('./pages/details/roles').then((m) => m.Roles),
          },
          {
            path: 'enquiries',
            title: 'Enquiries | KSAMJG',
            canActivate: [permGuard('users')],
            loadComponent: () => import('./pages/details/enquiries').then((m) => m.Enquiries),
          },
          {
            path: 'website',
            title: 'Website | KSAMJG',
            canActivate: [permGuard('users')],
            // Contact & social (unchanged form) + Terms + FAQ as sub-tabs
            loadComponent: () => import('./pages/details/site-pages').then((m) => m.SitePages),
          },
        ],
      },
      {
        path: 'my-attendance',
        title: 'My Attendance | KSAMJG',
        loadComponent: () => import('./pages/my-attendance').then((m) => m.MyAttendance),
      },
      {
        path: 'work-done',
        title: 'Work Done | KSAMJG',
        canActivate: [permGuard('worklog')],
        loadComponent: () => import('./pages/work-done').then((m) => m.WorkDone),
      },
      {
        path: 'salary',
        title: 'Payroll | KSAMJG',
        canActivate: [permGuard('salary')],
        loadComponent: () => import('./pages/salary').then((m) => m.SalaryPage),
      },
      {
        path: 'reports',
        title: 'Reports | KSAMJG',
        canActivate: [permGuard('reports', 'worklog')],
        loadComponent: () => import('./pages/reports').then((m) => m.Reports),
      },
      {
        path: 'backup',
        title: 'Backup | KSAMJG',
        canActivate: [permGuard('backup')],
        loadComponent: () => import('./pages/backup').then((m) => m.BackupPage),
      },
      {
        path: 'profile',
        title: 'My Account | KSAMJG',
        loadComponent: () => import('./pages/profile').then((m) => m.Profile),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
