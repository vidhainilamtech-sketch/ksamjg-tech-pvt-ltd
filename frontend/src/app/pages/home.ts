import { Component, DOCUMENT, HostListener, OnInit, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Auth, errMsg } from '../core/auth';
import { Api } from '../core/api';
import { SOCIAL, SOCIAL_KEYS, SiteInfo, SocialIcon, socialHref } from '../shared/social';
import { Reveal } from '../shared/reveal';
import { setCanonical } from '../shared/canonical';

const ICON: Record<string, string> = {
  cctv: 'M3 7l13-3 2 6-13 3zM6 12l1 4h4M11 16v4M5 20h8',
  afc: 'M4 4h16v6H4zM7 10v10M17 10v10M4 20h16M8 7h3',
  pids: 'M3 5h18v11H3zM8 20h8M12 16v4M6 9h8M6 12h5',
  net: 'M12 3v6M5 21v-4h14v4M12 9a3 3 0 100 6 3 3 0 000-6zM12 15v2M5 17l-2 4M19 17l2 4',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14',
  deploy: 'M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7zM9 12l2 2 4-4',
  chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  support: 'M4 13a8 8 0 0116 0v4a2 2 0 01-2 2h-2v-6h4M4 13v4a2 2 0 002 2h2v-6H4',
  train:
    'M6 3h12a2 2 0 012 2v10a3 3 0 01-3 3H7a3 3 0 01-3-3V5a2 2 0 012-2zM4 11h16M8 21l2-3M16 21l-2-3M8 15h.01M16 15h.01',
  tower: 'M12 10v11M8 21l4-11 4 11M8 6a6 6 0 018 0M5 3a10 10 0 0114 0M12 8a1 1 0 100 2 1 1 0 000-2',
  biz: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
  shield: 'M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7zM12 8v5M12 16h.01',
  scale: 'M4 20h16M6 20V10M10 20V6M14 20v-8M18 20V4',
  rel: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 3',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
};

@Component({
  selector: 'app-home',
  imports: [RouterLink, Reveal, SocialIcon],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home implements OnInit {
  auth = inject(Auth);
  private api = inject(Api);
  private title = inject(Title);
  /** Contact options for the "Hi!" robot button. Fill whatsapp/phone (with country code, digits only). */
  site = signal<SiteInfo | null>(null);
  /** Filled social links, in display order. */
  socials = () =>
    SOCIAL_KEYS.filter((k) => this.site()?.[k]).map((k) => ({
      k,
      label: SOCIAL[k].label,
      href: socialHref(k, this.site()![k]),
    }));
  get contact() {
    const s = this.site();
    return {
      whatsapp: (s?.whatsapp || '').replace(/[^0-9]/g, ''),
      phone: s?.phone || '',
      email: s?.email2 || s?.email || 'ksamjg91@gmail.com',
    };
  }
  waText = encodeURIComponent('Hello KSAMJG, I would like to know more about your services.');
  bot = signal(false);
  enqBusy = signal(false);
  enqMsg = signal('');
  enqErr = signal(false);
  services = [
    { k: 'CCTV', i: '📹' },
    { k: 'AFC', i: '🎫' },
    { k: 'PIDS', i: '🖥️' },
    { k: 'Networking', i: '🌐' },
    { k: 'Software', i: '💻' },
    { k: 'Maintenance', i: '🛠️' },
    { k: 'Other', i: '💬' },
  ];
  picked = signal<string[]>([]);
  enqDone = signal('');
  enqMail = signal('');
  toggleSvc(k: string) {
    this.picked.update((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  }
  sendEnquiry(ev: Event) {
    ev.preventDefault();
    const f = ev.target as HTMLFormElement;
    const d = Object.fromEntries(new FormData(f)) as Record<string, string>;
    const name = (d['name'] || '').trim();
    const phone = (d['phone'] || '').trim();
    const email = (d['email'] || '').trim();
    const details = (d['details'] || '').trim();
    const svc = this.picked();
    this.enqMail.set('');
    const fail = (m: string) => {
      this.enqErr.set(true);
      this.enqMsg.set(m);
    };
    if (!svc.length && details.length < 5)
      return fail('Please pick a service or tell us what you need.');
    if (name.length < 2) return fail('Please enter your name.');
    if (!phone && !email) return fail('Please give a phone number or an email so we can reply.');
    if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) return fail('Please check the phone number.');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Please check the email.');
    const message = [svc.length ? 'Services: ' + svc.join(', ') : '', details]
      .filter(Boolean)
      .join('\n');
    this.enqBusy.set(true);
    this.enqMsg.set('');
    this.api
      .post('/enquiries', {
        name,
        phone,
        email,
        company: (d['company'] || '').trim(),
        message,
        website: d['website'] || '',
      })
      .subscribe({
        next: () => {
          this.enqBusy.set(false);
          this.enqErr.set(false);
          this.picked.set([]);
          this.enqDone.set(name.split(' ')[0]);
        },
        error: (e) => {
          this.enqBusy.set(false);
          // Our server could not take it: offer a ready-made email with the same details.
          const body = encodeURIComponent(
            `${message}\n\nName: ${name}\nPhone: ${phone}\nEmail: ${email}\nCompany: ${d['company'] || ''}`,
          );
          if (e?.status === 0 || e?.status === 404 || e?.status >= 500) {
            fail("Sorry, we couldn't send your enquiry right now.");
            this.enqMail.set(`mailto:sales@ksamjg.com?subject=Project%20enquiry&body=${body}`);
          } else fail(errMsg(e));
        },
      });
  }

  private meta = inject(Meta);
  private doc = inject(DOCUMENT);
  private route = inject(ActivatedRoute);
  scrolled = signal(false);
  menu = signal(false);
  icon = ICON;
  year = 2026;

  expertise = [
    { k: 'cctv', t: 'CCTV & Security' },
    { k: 'afc', t: 'AFC Systems' },
    { k: 'pids', t: 'PIDS Solutions' },
    { k: 'net', t: 'Telecom & IT' },
  ];
  pillars = [
    {
      k: 'cctv',
      img: 'images/cctv.jpg',
      t: 'CCTV & Security Systems',
      d: 'State-of-the-art surveillance and integrated security solutions designed for critical infrastructure and enterprise environments.',
    },
    {
      k: 'afc',
      img: 'images/afc-gates.jpg',
      t: 'AFC & Transit Tech',
      d: 'Specialized Automated Fare Collection and Passenger Information Display Systems for modern urban transit networks.',
    },
    {
      k: 'code',
      img: 'images/server-racks.jpg',
      t: 'Systems Engineering',
      d: 'End-to-end software development and networking solutions that unify your digital infrastructure for optimal performance.',
    },
  ];
  capabilities = [
    {
      k: 'code',
      t: 'Custom Software & System Integration',
      d: 'We design and develop high-availability software ecosystems, specializing in PIDS, CCTV management, and mission-critical digital systems for urban infrastructure. Our solutions bridge the gap between complex hardware and user-centric operations.',
      wide: true,
    },
    {
      k: 'deploy',
      t: 'End-to-End Implementation',
      d: 'From initial site survey to final commissioning. We handle technical deployment of specialized systems like turnstiles, PIDS, and enterprise CCTV hubs with unmatched precision.',
    },
    {
      k: 'net',
      t: 'Advanced Networking',
      d: 'Strategic design of high-capacity telecom networks and secure fiber backbones optimized for real-time data flow.',
    },
    {
      k: 'chip',
      t: 'Hardware Engineering',
      d: 'Proprietary hardware design for AFC (Automated Fare Collection) and integrated digital displays for smart cities.',
    },
  ];
  industries = [
    {
      k: 'train',
      t: 'Transit & Transport',
      d: 'Specialized AFC systems and station CCTV networks for high-volume urban transit infrastructure.',
    },
    {
      k: 'tower',
      t: 'Telecom Systems',
      d: 'Robust networking and PIDS solutions for seamless communication across large-scale enterprises.',
    },
    {
      k: 'biz',
      t: 'Digital Enterprise',
      d: 'Advanced IT solutions and software services tailored for modern business environments.',
    },
    {
      k: 'shield',
      t: 'Public Safety',
      d: 'Comprehensive surveillance and monitoring systems ensuring safety across large public projects.',
    },
  ];
  why = [
    {
      k: 'scale',
      t: 'Scalability',
      d: 'Our solutions grow with your ambition. We design modular IT architectures that adapt to increasing demand, ensuring your infrastructure expands seamlessly as your business evolves.',
    },
    {
      k: 'rel',
      t: 'Reliability',
      d: 'Uptime is our priority. We implement robust, failsafe systems for CCTV, AFC, and networking that operate consistently in the most demanding environments, 24/7.',
    },
    {
      k: 'star',
      t: 'Expertise',
      d: 'With deep specialization in digital systems engineering, our team brings decades of technical knowledge to every project, ensuring precision and innovation at every turn.',
    },
  ];

  ngOnInit() {
    setCanonical(this.doc, '/');
    const frag = this.route.snapshot.fragment;
    if (frag) setTimeout(() => this.go(frag), 400);
    this.api.get<SiteInfo>('/site').subscribe({ next: (r) => this.site.set(r), error: () => {} });
    this.title.setTitle(
      'KSAMJG Technologies | CCTV, AFC, PIDS & Digital Systems Engineering – Dindigul, Tamil Nadu',
    );
    this.meta.updateTag({
      name: 'description',
      content:
        'KSAMJG Technologies Private Limited delivers integrated IT and digital systems engineering: CCTV & security, Automated Fare Collection (AFC), PIDS, telecom networking and custom software for transit and urban infrastructure.',
    });
  }

  @HostListener('window:scroll')
  onScroll() {
    this.scrolled.set(window.scrollY > 30);
  }

  go(id: string) {
    this.menu.set(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }
}
