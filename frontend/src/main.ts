import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));

// Installable app: keep the browser's install prompt for the "Install app" button, and register the
// service worker (not on localhost – development uses an old kill-switch worker there).
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as any).__ksamjgInstall = e;
});
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('/ksamjg-sw.js').catch(() => {}),
  );
}
