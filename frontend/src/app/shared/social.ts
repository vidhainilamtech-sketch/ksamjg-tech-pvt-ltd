import { Component, computed, input } from '@angular/core';

/** Brand icons (simple single-path SVGs) for contact / social links. */
export const SOCIAL: Record<string, { label: string; color: string; path: string }> = {
  whatsapp: {
    label: 'WhatsApp',
    color: '#25D366',
    path: 'M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.2 5.2 0 001.1 2.8 11.9 11.9 0 004.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 001.8-1.3 2.3 2.3 0 00.2-1.3c-.1-.1-.3-.2-.5-.3z',
  },
  facebook: {
    label: 'Facebook',
    color: '#1877F2',
    path: 'M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0022 12z',
  },
  instagram: {
    label: 'Instagram',
    color: '#E4405F',
    path: 'M12 7a5 5 0 100 10 5 5 0 000-10zm0 8.2a3.2 3.2 0 110-6.4 3.2 3.2 0 010 6.4zM17.3 5.5a1.2 1.2 0 100 2.4 1.2 1.2 0 000-2.4zM21.9 7.1a5.8 5.8 0 00-1.6-4.1A5.8 5.8 0 0016.2 1.4C14.6 1.3 9.4 1.3 7.8 1.4A5.8 5.8 0 003.7 3a5.8 5.8 0 00-1.6 4.1c-.1 1.6-.1 6.8 0 8.4a5.8 5.8 0 001.6 4.1 5.8 5.8 0 004.1 1.6c1.6.1 6.8.1 8.4 0a5.8 5.8 0 004.1-1.6 5.8 5.8 0 001.6-4.1c.1-1.6.1-6.8 0-8.4zm-2.1 10.2a3.3 3.3 0 01-1.9 1.9c-1.3.5-4.4.4-5.9.4s-4.6.1-5.9-.4a3.3 3.3 0 01-1.9-1.9c-.5-1.3-.4-4.4-.4-5.9s-.1-4.6.4-5.9a3.3 3.3 0 011.9-1.9c1.3-.5 4.4-.4 5.9-.4s4.6-.1 5.9.4a3.3 3.3 0 011.9 1.9c.5 1.3.4 4.4.4 5.9s.1 4.6-.4 5.9z',
  },
  linkedin: {
    label: 'LinkedIn',
    color: '#0A66C2',
    path: 'M20.4 20.5h-3.6v-5.6c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9v5.7H9.3V9h3.4v1.6h.1a3.8 3.8 0 013.4-1.9c3.6 0 4.3 2.4 4.3 5.5zM5.3 7.4a2.1 2.1 0 110-4.2 2.1 2.1 0 010 4.2zM7.1 20.5H3.5V9h3.6zM22.2 0H1.8A1.8 1.8 0 000 1.7v20.6A1.8 1.8 0 001.8 24h20.4a1.8 1.8 0 001.8-1.7V1.7A1.8 1.8 0 0022.2 0z',
  },
  youtube: {
    label: 'YouTube',
    color: '#FF0000',
    path: 'M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2 31 31 0 000 12a31 31 0 00.5 5.8 3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1A31 31 0 0024 12a31 31 0 00-.5-5.8zM9.6 15.6V8.4l6.2 3.6z',
  },
  x: {
    label: 'X',
    color: '#000000',
    path: 'M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.8 2.3h7l4.8 6.4zm-1.2 17.9h1.9L7 4.2H5z',
  },
  website: {
    label: 'Website',
    color: '#4F46E5',
    path: 'M12 2a10 10 0 100 20 10 10 0 000-20zm6.9 6h-3a15.7 15.7 0 00-1.4-3.6A8 8 0 0118.9 8zM12 4a14 14 0 011.9 4h-3.8A14 14 0 0112 4zM4.3 14a8.2 8.2 0 010-4h3.4a16.5 16.5 0 000 4zm.8 2h3a15.7 15.7 0 001.4 3.6A8 8 0 015.1 16zm3-8h-3a8 8 0 014.4-3.6A15.7 15.7 0 008.1 8zM12 20a14 14 0 01-1.9-4h3.8A14 14 0 0112 20zm2.3-6H9.7a14.7 14.7 0 010-4h4.6a14.7 14.7 0 010 4zm.2 5.6a15.7 15.7 0 001.4-3.6h3a8 8 0 01-4.4 3.6zm1.8-5.6a16.5 16.5 0 000-4h3.4a8.2 8.2 0 010 4z',
  },
  phone: {
    label: 'Call',
    color: '#2563EB',
    path: 'M20 15.5c-1.2 0-2.4-.2-3.6-.6a1 1 0 00-1 .2l-2.2 2.2a15 15 0 01-6.6-6.6l2.2-2.2a1 1 0 00.3-1A11.4 11.4 0 018.5 4a1 1 0 00-1-1H4a1 1 0 00-1 1 17 17 0 0017 17 1 1 0 001-1v-3.5a1 1 0 00-1-1z',
  },
  email: {
    label: 'Email',
    color: '#EA4335',
    path: 'M20 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2zm0 4l-8 5-8-5V6l8 5 8-5z',
  },
};

/** <app-soc k="facebook" /> – a round brand-coloured icon. */
@Component({
  selector: 'app-soc',
  template: `<svg
    viewBox="0 0 24 24"
    [attr.width]="size()"
    [attr.height]="size()"
    aria-hidden="true"
  >
    <path [attr.d]="def().path" [attr.fill]="mono() ? 'currentColor' : def().color" />
  </svg>`,
  styles: [':host{display:inline-grid;place-items:center;line-height:0}'],
})
export class SocialIcon {
  k = input.required<string>();
  size = input(20);
  mono = input(false);
  def = computed(() => SOCIAL[this.k()] ?? SOCIAL['website']);
}

export interface SiteInfo {
  website: string;
  phone: string;
  email: string;
  email2: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
  linkedin: string;
  youtube: string;
  x: string;
  address: string;
}
export const SOCIAL_KEYS = [
  'whatsapp',
  'facebook',
  'instagram',
  'linkedin',
  'youtube',
  'x',
] as const;
/** Link for a social key (WhatsApp numbers become wa.me links). */
export const socialHref = (k: string, v: string) =>
  k === 'whatsapp' ? `https://wa.me/${v.replace(/[^0-9]/g, '')}` : v;
