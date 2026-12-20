import { MySummary } from './my-attendance';
import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { EnquiryAlerts } from '../core/alerts';
import { Backups } from '../core/backup';

const PALETTE = [
  '#6366f1',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#8b5cf6',
  '#ef4444',
  '#84cc16',
];

interface Dash {
  month_label: string;
  month_marks: number;
  month_people: number;
  month_days: number;
  month_work: number;
  month_by_station: { name: string; count: number }[];
  active_employees: number;
  present_today: number;
  not_marked: number;
  stations: number;
  shifts: number;
  by_station: { name: string; count: number }[];
  by_shift: { type: string; details: string; count: number }[];
}

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DecimalPipe, DatePipe, FormsModule],
  styles: [
    `
      .hero {
        border-radius: 16px;
        padding: 1.6rem 1.8rem;
        color: #fff;
        margin-bottom: 1.2rem;
        background: linear-gradient(120deg, #4f46e5 0%, #7c3aed 45%, #db2777 100%);
        position: relative;
        overflow: hidden;
        box-shadow: 0 10px 30px -12px #7c3aed99;
      }
      .hero::after {
        content: '';
        position: absolute;
        right: -60px;
        top: -60px;
        width: 240px;
        height: 240px;
        border-radius: 50%;
        background: #ffffff1f;
      }
      .hero::before {
        content: '';
        position: absolute;
        right: 120px;
        bottom: -90px;
        width: 180px;
        height: 180px;
        border-radius: 50%;
        background: #ffffff14;
      }
      .hero {
        display: flex;
        align-items: center;
        gap: 1rem;
      }
      .hero-tx {
        flex: 1;
        min-width: 0;
        position: relative;
        z-index: 1;
      }
      .hero h2 {
        margin: 0;
        font-size: 1.6rem;
      }
      .hero p {
        margin: 0.3rem 0 0;
        opacity: 0.9;
      }
      .wave {
        display: inline-block;
        transform-origin: 70% 70%;
        animation: wave 2.4s ease-in-out 1s infinite;
      }
      @keyframes wave {
        0%,
        60%,
        100% {
          transform: rotate(0);
        }
        10%,
        30% {
          transform: rotate(16deg);
        }
        20% {
          transform: rotate(-8deg);
        }
        40% {
          transform: rotate(-4deg);
        }
        50% {
          transform: rotate(10deg);
        }
      }
      .orb {
        position: relative;
        width: 74px;
        height: 74px;
        flex-shrink: 0;
        z-index: 1;
        animation: float 4s ease-in-out infinite;
      }
      .orb .ring {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        background: conic-gradient(#fde68a, #f9a8d4, #a5b4fc, #6ee7b7, #fde68a);
        animation: spin 6s linear infinite;
      }
      .orb img {
        position: absolute;
        inset: 5px;
        width: calc(100% - 10px);
        height: calc(100% - 10px);
        border-radius: 50%;
        background: #fff;
        object-fit: contain;
        padding: 8px;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      @keyframes float {
        50% {
          transform: translateY(-6px);
        }
      }
      .rise {
        animation: rise 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
      }
      .kpis .rise:nth-child(2) {
        animation-delay: 0.07s;
      }
      .kpis .rise:nth-child(3) {
        animation-delay: 0.14s;
      }
      .kpis .rise:nth-child(4) {
        animation-delay: 0.21s;
      }
      @keyframes rise {
        from {
          opacity: 0;
          transform: translateY(14px) scale(0.97);
        }
      }
      .sec-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem 0.8rem;
        margin-bottom: 0.6rem;
      }
      .sec-row .sec {
        margin: 0;
      }
      .mr {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        overflow-x: auto;
        scrollbar-width: none;
        max-width: 100%;
      }
      .mr > * {
        flex: 0 0 auto;
      }
      @media (max-width: 640px) {
        .sec-row .sec {
          flex-basis: 100%;
        }
        .sec-row .mr {
          flex: 1;
          min-width: 0;
        }
      }
      .mr input {
        width: 140px;
        min-height: 34px;
        padding: 0.25rem 0.5rem;
        font-size: 0.82rem;
      }
      .mchip {
        border: 1px solid var(--line);
        background: var(--card);
        color: var(--text2);
        border-radius: 999px;
        padding: 0.3rem 0.75rem;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
      }
      .mchip.on {
        background: linear-gradient(135deg, #6366f1, #8b5cf6);
        color: #fff;
        border-color: transparent;
      }
      .sec {
        margin: 0.2rem 0 0.6rem;
        font-size: 0.85rem;
        color: var(--text2);
        font-weight: 700;
        letter-spacing: 0.02em;
      }
      .kpi b em {
        font-style: normal;
        font-size: 1rem;
        opacity: 0.8;
      }
      .kpis.today .kpi {
        padding: 0.8rem 1rem;
      }
      .kpis.today .kpi b {
        font-size: 1.6rem;
      }
      .kpis.today .ico {
        width: 42px;
        height: 42px;
        font-size: 1.3rem;
      }
      .quote {
        position: relative;
        background: var(--card);
        border: 1px solid var(--line);
        border-left: 4px solid #8b5cf6;
        border-radius: 14px;
        padding: 0.9rem 1.1rem 0.9rem 2.6rem;
        margin-bottom: 1.1rem;
        box-shadow: var(--shadow);
        animation: rise 0.6s ease both;
      }
      .quote .qm {
        position: absolute;
        left: 0.7rem;
        top: -0.1rem;
        font-size: 2.6rem;
        color: #c4b5fd;
        font-family: Georgia, serif;
      }
      .quote p {
        margin: 0;
        font-weight: 600;
        font-size: 0.98rem;
      }
      .quote small {
        color: var(--muted);
      }
      @media (max-width: 640px) {
        .orb {
          width: 54px;
          height: 54px;
        }
        .hero h2 {
          font-size: 1.25rem;
        }
      }
      .kpis {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1rem;
        margin-bottom: 1.2rem;
      }
      .kpi {
        border-radius: 14px;
        padding: 1.1rem 1.2rem;
        color: #fff;
        display: flex;
        justify-content: space-between;
        align-items: center;
        box-shadow: 0 8px 20px -10px var(--sh);
        transition: transform 0.15s;
      }
      .kpi:hover {
        transform: translateY(-3px);
      }
      .kpi small {
        opacity: 0.9;
        font-size: 0.82rem;
      }
      .kpi b {
        display: block;
        font-size: 2rem;
        line-height: 1.1;
      }
      .kpi .ico {
        font-size: 1.6rem;
        width: 52px;
        height: 52px;
        border-radius: 12px;
        background: #ffffff2e;
        display: grid;
        place-items: center;
      }
      .k1 {
        background: linear-gradient(135deg, #6366f1, #8b5cf6);
        --sh: #6366f1;
      }
      .k2 {
        background: linear-gradient(135deg, #10b981, #06b6d4);
        --sh: #10b981;
      }
      .k3 {
        background: linear-gradient(135deg, #f59e0b, #f97316);
        --sh: #f59e0b;
      }
      .k4 {
        background: linear-gradient(135deg, #ef4444, #ec4899);
        --sh: #ef4444;
      }
      .panels {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(330px, 1fr));
        gap: 1rem;
      }
      .panel {
        background: var(--card);
        border-radius: 14px;
        padding: 1.2rem 1.3rem;
        box-shadow: 0 4px 18px -8px #1e293b26;
        border: 1px solid #eef0f5;
      }
      .panel h3 {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        display: inline-block;
      }
      .sub {
        margin: -0.3rem 0 0.4rem;
        font-size: 0.75rem;
      }
      .donut-wrap {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        flex-wrap: wrap;
      }
      .donut {
        width: 170px;
        height: 170px;
      }
      .donut text {
        font-weight: 700;
      }
      .legend {
        list-style: none;
        padding: 0;
        margin: 0;
        display: grid;
        gap: 0.45rem;
        flex: 1;
        min-width: 140px;
      }
      .legend li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
      .legend b {
        margin-left: auto;
      }
      .panels > * {
        min-width: 0;
      }
      .chart {
        position: relative;
        height: 170px;
        margin-top: 0.4rem;
      }
      .chart svg {
        width: 100%;
        height: 100%;
        display: block;
        overflow: visible;
      }
      .chart .grid {
        stroke: var(--line);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .pts {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      .pt {
        position: absolute;
        width: 9px;
        height: 9px;
        margin: -4.5px 0 0 -4.5px;
        border-radius: 50%;
        background: var(--card);
        border: 2.5px solid #6366f1;
        pointer-events: auto;
        cursor: default;
      }
      .ymax {
        position: absolute;
        top: -2px;
        left: 0;
        font-size: 0.7rem;
        color: var(--muted);
      }
      .xl {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        color: var(--muted);
        margin-top: 0.35rem;
      }
      .stat-row {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        margin-top: 0.6rem;
        font-size: 0.82rem;
        color: var(--muted);
      }
      .stat-row b {
        color: var(--text);
      }
      .trend {
        display: flex;
        align-items: flex-end;
        gap: 0.7rem;
        height: 190px;
      }
      .col {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        height: 100%;
        gap: 4px;
      }
      .col span {
        width: 100%;
        max-width: 40px;
        border-radius: 8px 8px 3px 3px;
        min-height: 4px;
        transition: height 0.4s;
      }
      .col small {
        font-weight: 600;
        font-size: 0.78rem;
      }
      .col em {
        font-style: normal;
        font-size: 0.72rem;
        color: var(--text2);
      }
      .quick {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 0.6rem;
        margin-bottom: 1.1rem;
      }
      .qa small {
        display: block;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .qa > span:last-child {
        min-width: 0;
        line-height: 1.25;
      }
      .qa {
        display: flex;
        gap: 0.6rem;
        align-items: center;
        padding: 0.55rem 0.7rem;
        border-radius: 14px;
        background: var(--card);
        border: 1px solid var(--line);
        text-decoration: none;
        color: inherit;
        transition:
          transform 0.15s,
          box-shadow 0.15s,
          border-color 0.15s;
      }
      .qa:hover {
        transform: translateY(-2px);
        border-color: #6366f1;
        box-shadow: 0 10px 22px -14px #4f46e5;
      }
      .qa.todo {
        border: 2px dashed #f59e0b;
        background: #fffbeb;
      }
      .qa b {
        display: block;
      }
      .qa small {
        color: var(--text2);
        font-size: 0.78rem;
      }
      .qi,
      .step {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        display: grid;
        place-items: center;
        flex-shrink: 0;
        font-size: 1.2rem;
        background: #eef2ff;
      }
      .step {
        background: linear-gradient(135deg, #6366f1, #db2777);
        color: #fff;
        font-weight: 800;
        font-size: 1rem;
      }
      .ranges {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-bottom: 0.8rem;
      }
      .ranges button {
        font: inherit;
        font-size: 0.78rem;
        padding: 0.3rem 0.7rem;
        border-radius: 99px;
        border: 1px solid var(--line);
        background: var(--card);
        cursor: pointer;
        color: var(--text2);
      }
      .ranges button.on {
        background: #6366f1;
        border-color: #6366f1;
        color: #fff;
      }
      .custom {
        display: flex;
        gap: 0.4rem;
        align-items: center;
        margin-bottom: 0.8rem;
        font-size: 0.85rem;
        flex-wrap: wrap;
      }
      .custom input {
        padding: 0.3rem 0.4rem;
      }
      .trend.dense {
        gap: 3px;
      }
      .trend.dense small {
        font-size: 0.6rem;
      }
      .trend.dense em {
        font-size: 0.58rem;
        writing-mode: vertical-rl;
        transform: rotate(180deg);
      }
      .tsum {
        font-size: 0.8rem;
        margin: 0.6rem 0 0;
      }
      .mark-cta {
        display: inline-block;
        margin-bottom: 1.2rem;
        text-decoration: none;
      }
      .hbar {
        display: grid;
        grid-template-columns: 130px 1fr 32px;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.6rem;
        font-size: 0.85rem;
      }
      .track {
        background: var(--soft);
        border-radius: 99px;
        height: 12px;
        overflow: hidden;
      }
      .track span {
        display: block;
        height: 100%;
        border-radius: 99px;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.4rem;
      }
      .chip {
        padding: 0.45rem 0.8rem;
        border-radius: 99px;
        color: #fff;
        font-size: 0.82rem;
        font-weight: 600;
      }
    `,
  ],
  template: ` <div class="hero">
      <div class="hero-tx">
        <h2>{{ greeting }}, {{ auth.user()?.full_name }} <span class="wave">👋</span></h2>
        <p>{{ todayText }} · KSAMJG TECHNOLOGIES PRIVATE LIMITED</p>
      </div>
      <div class="orb" aria-hidden="true">
        <span class="ring"></span><img src="/logo-192.png" alt="" />
      </div>
    </div>

    @if (staff()) {
      <div class="quote">
        <span class="qm">“</span>
        <p>{{ quote.text }}</p>
        <small>— {{ quote.by }}</small>
      </div>
      @if (me(); as m) {
        <div class="kpis">
          <div class="kpi k2 rise">
            <div>
              <small>Days worked · this month</small><b>{{ m.days_present }}</b>
            </div>
            <div class="ico">✔</div>
          </div>
          <div class="kpi k1 rise">
            <div>
              <small>Total working days</small><b>{{ total() }}</b>
            </div>
            <div class="ico">🏆</div>
          </div>
          <div class="kpi k3 rise">
            <div>
              <small>Days so far this month</small><b>{{ m.days_elapsed }}</b>
            </div>
            <div class="ico">📅</div>
          </div>
        </div>
        <div class="quick">
          <a class="qa" routerLink="/my-attendance"
            ><span class="qi">📅</span
            ><span><b>My attendance</b><small>Dates, stations & shifts</small></span></a
          >
          <a class="qa" routerLink="/profile"
            ><span class="qi">🪪</span
            ><span><b>My profile</b><small>My details & ID card</small></span></a
          >
        </div>
        <div class="panels">
          <div class="panel">
            <h3><span class="dot" style="background:#ec4899"></span>Where I worked · this month</h3>
            @for (r of m.by_station; track r.name; let i = $index) {
              <div class="hbar">
                <span>{{ r.name }}</span>
                <div class="track">
                  <span
                    [style.width.%]="(r.count / meMax()) * 100"
                    [style.background]="palette[i % palette.length]"
                  ></span>
                </div>
                <b>{{ r.count }}</b>
              </div>
            } @empty {
              <p class="muted">
                {{
                  m.days_present
                    ? 'Station not recorded for these days.'
                    : 'No attendance yet this month.'
                }}
              </p>
            }
          </div>
          <div class="panel">
            <h3><span class="dot" style="background:#f59e0b"></span>My shifts · this month</h3>
            <div class="chips">
              @for (x of m.by_shift; track x.shift_type; let i = $index) {
                <span class="chip" [style.background]="palette[(i + 2) % palette.length]"
                  >{{ x.shift_type }} · {{ x.details }} · {{ x.count }}</span
                >
              } @empty {
                <p class="muted">—</p>
              }
            </div>
          </div>
        </div>
      }
    } @else if (d(); as d) {
      @if (alerts.count()) {
        <div class="enq-bar" role="alert">
          <span class="bell" aria-hidden="true">🔔</span>
          <div class="eb-tx">
            <b
              >{{ alerts.count() }} new enquir{{ alerts.count() === 1 ? 'y' : 'ies' }} from the
              website</b
            >
            <ul>
              @for (e of alerts.latest(); track e.id) {
                <li>
                  <b>{{ e.name }}</b>{{ e.company ? ' · ' + e.company : '' }} – {{ e.message }}
                  <small>{{ e.created_at + 'Z' | date: 'dd/MM/yyyy, h:mm a' }}</small>
                </li>
              }
            </ul>
          </div>
          <a class="btn sm eb-go" routerLink="/details/enquiries">View all →</a>
        </div>
      }
      @if (bk.due()) {
        <div class="bk-bar" role="status">
          <span class="bk-b-ic" aria-hidden="true">💾</span>
          <div class="eb-tx">
            <b>Today’s backup is not taken yet</b>
            <small>{{
              bk.needsAllow() ? 'Tap once to save it to your backup folder.' : 'One tap saves it.'
            }}</small>
          </div>
          <button type="button" class="btn sm" (click)="bk.saveToday()" [disabled]="bk.busy()">
            {{ bk.busy() ? '⏳' : '⬇️ Save now' }}
          </button>
        </div>
      }
      @if (actions().length) {
        <div class="quick">
          @for (a of actions(); track a.link; let i = $index) {
            <a class="qa" [routerLink]="a.link" [class.todo]="a.todo">
              @if (a.step) {
                <span class="step">{{ a.step }}</span>
              } @else {
                <span class="qi">{{ a.icon }}</span>
              }
              <span
                ><b>{{ a.title }}</b
                ><small>{{ a.sub }}</small></span
              >
            </a>
          }
        </div>
      }
      <div class="sec-row">
        <h4 class="sec">📆 {{ d.month_label }} · overall</h4>
        <div class="mr">
          <button type="button" class="mchip" [class.on]="!mCustom()" (click)="thisMonth()">
            This month
          </button>
          <button type="button" class="mchip" [class.on]="mCustom()" (click)="mCustom.set(true)">
            📅 Custom
          </button>
          @if (mCustom()) {
            <input type="date" [(ngModel)]="mFrom" [max]="mTo" aria-label="From date" />
            <span class="muted">–</span>
            <input type="date" [(ngModel)]="mTo" [min]="mFrom" aria-label="To date" />
            <button
              type="button"
              class="btn primary sm"
              (click)="loadDash()"
              [disabled]="!mFrom || !mTo"
            >
              🚀 Go
            </button>
          }
        </div>
        @if (mCustom()) {
          <span class="swipe-hint" aria-hidden="true">→</span>
        }
      </div>
      <div class="kpis">
        <div class="kpi k1 rise">
          <div>
            <small>Attendance marked</small><b>{{ d.month_marks }}</b>
          </div>
          <div class="ico">🗓</div>
        </div>
        <div class="kpi k2 rise">
          <div>
            <small>Staff who worked</small
            ><b
              >{{ d.month_people }}<em> / {{ d.active_employees }}</em></b
            >
          </div>
          <div class="ico">👷</div>
        </div>
        <div class="kpi k3 rise">
          <div>
            <small>Work done reports</small><b>{{ d.month_work }}</b>
          </div>
          <div class="ico">📝</div>
        </div>
        <div class="kpi k4 rise">
          <div>
            <small>Stations worked</small
            ><b
              >{{ d.month_by_station.length }}<em> / {{ d.stations }}</em></b
            >
          </div>
          <div class="ico">🚉</div>
        </div>
      </div>
      <h4 class="sec">☀️ Today</h4>
      <div class="kpis today">
        <div class="kpi k1">
          <div>
            <small>Active Employees</small><b>{{ d.active_employees }}</b>
          </div>
          <div class="ico">👥</div>
        </div>
        <div class="kpi k2">
          <div>
            <small>Present Today</small><b>{{ d.present_today }}</b>
          </div>
          <div class="ico">✔</div>
        </div>
        <div class="kpi k4">
          <div>
            <small>Not Marked Today</small><b>{{ d.not_marked }}</b>
          </div>
          <div class="ico">⏳</div>
        </div>
        <div class="kpi k3">
          <div>
            <small>Stations · Shifts</small><b>{{ d.stations }} · {{ d.shifts }}</b>
          </div>
          <div class="ico">🚉</div>
        </div>
      </div>
      <div class="panels">
        <div class="panel">
          <h3>
            <span class="dot" style="background:#10b981"></span>Attendance · {{ d.month_label }}
          </h3>
          <div class="custom">
            <input type="date" [(ngModel)]="mFrom" [max]="mTo" aria-label="Attendance from date" />
            <span>to</span>
            <input
              type="date"
              [(ngModel)]="mTo"
              [min]="mFrom"
              [max]="today"
              aria-label="Attendance to date"
            />
            <button
              type="button"
              class="btn primary sm"
              (click)="mCustom.set(true); loadDash()"
              [disabled]="!mFrom || !mTo"
            >
              Go
            </button>
          </div>
          <div class="donut-wrap">
            <svg
              class="donut"
              viewBox="0 0 42 42"
              role="img"
              [attr.aria-label]="d.month_marks + ' days present of ' + expected()"
            >
              <circle cx="21" cy="21" r="15.915" fill="none" stroke="#e2e8f0" stroke-width="6" />
              <circle
                cx="21"
                cy="21"
                r="15.915"
                fill="none"
                stroke="#10b981"
                stroke-width="6"
                stroke-linecap="round"
                [attr.stroke-dasharray]="presentPct() + ' ' + (100 - presentPct())"
                stroke-dashoffset="25"
              />
              <text x="21" y="21" text-anchor="middle" font-size="7" fill="#1e293b">
                {{ presentPct() | number: '1.0-0' }}%
              </text>
              <text x="21" y="27" text-anchor="middle" font-size="3" fill="#64748b">PRESENT</text>
            </svg>
            <ul class="legend">
              <li>
                <span class="dot" style="background:#10b981"></span>Present days<b>{{
                  d.month_marks
                }}</b>
              </li>
              <li>
                <span class="dot" style="background:#cbd5e1"></span>Not present<b>{{
                  notPresent()
                }}</b>
              </li>
            </ul>
          </div>
          @if (d.by_shift.length) {
            <h3 style="margin-top:1rem">
              <span class="dot" style="background:#f59e0b"></span>By Shift (today)
            </h3>
            <div class="chips">
              @for (s of d.by_shift; track s.type; let i = $index) {
                <span class="chip" [style.background]="palette[(i + 2) % palette.length]"
                  >{{ s.type }} · {{ s.details }} · {{ s.count }}</span
                >
              }
            </div>
          }
        </div>
        <div class="panel">
          <h3><span class="dot" style="background:#6366f1"></span>Present – {{ rangeLabel() }}</h3>
          <div class="ranges" role="group" aria-label="Date range">
            @for (r of ranges; track r.key) {
              <button type="button" [class.on]="range() === r.key" (click)="setRange(r.key)">
                {{ r.label }}
              </button>
            }
          </div>
          @if (range() === 'custom') {
            <div class="custom">
              <input
                type="date"
                [ngModel]="from()"
                (ngModelChange)="from.set($event); loadTrend()"
                [max]="to()"
              />
              <span>to</span>
              <input
                type="date"
                [ngModel]="to()"
                (ngModelChange)="to.set($event); loadTrend()"
                [min]="from()"
                [max]="today"
              />
            </div>
          }
          <div class="chart">
            <svg
              viewBox="0 0 320 150"
              preserveAspectRatio="none"
              role="img"
              [attr.aria-label]="'Present per day, ' + rangeLabel()"
            >
              <defs>
                <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="#6366f1" stop-opacity=".35" />
                  <stop offset="1" stop-color="#6366f1" stop-opacity="0" />
                </linearGradient>
              </defs>
              @for (g of [0, 1, 2, 3]; track g) {
                <line
                  x1="0"
                  x2="320"
                  [attr.y1]="10 + g * 40"
                  [attr.y2]="10 + g * 40"
                  class="grid"
                />
              }
              <path [attr.d]="area()" fill="url(#area)" />
              <path
                [attr.d]="line()"
                fill="none"
                stroke="#6366f1"
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <div class="pts">
              @for (p of points(); track p.key) {
                <span
                  class="pt"
                  [style.left.%]="p.x / 3.2"
                  [style.top.%]="p.y / 1.5"
                  [title]="p.title + ': ' + p.present + ' present'"
                ></span>
              }
            </div>
            <div class="ymax">{{ max() }}</div>
          </div>
          <div class="xl">
            @for (l of xLabels(); track $index) {
              <span>{{ l }}</span>
            }
          </div>
          <p class="muted tsum">
            {{ trendTotal() }} attendance marks{{
              bars().length && grouped() ? ' · grouped by week' : ''
            }}
          </p>
        </div>
        <div class="panel">
          <h3>
            <span class="dot" style="background:#8b5cf6"></span>Station work · {{ d.month_label }}
          </h3>
          @for (r of d.month_by_station; track r.name; let i = $index) {
            <div class="hbar">
              <span>{{ r.name }}</span>
              <div class="track">
                <span
                  [style.width.%]="(r.count / monthStMax()) * 100"
                  [style.background]="palette[(i + 3) % palette.length]"
                ></span>
              </div>
              <b>{{ r.count }}</b>
            </div>
          } @empty {
            <p class="muted">No station recorded this month yet.</p>
          }
        </div>
        <div class="panel">
          <h3><span class="dot" style="background:#ec4899"></span>Today by Station</h3>
          @for (r of d.by_station; track r.name; let i = $index) {
            <div class="hbar">
              <span>{{ r.name }}</span>
              <div class="track">
                <span
                  [style.width.%]="(r.count / stationMax()) * 100"
                  [style.background]="palette[i % palette.length]"
                ></span>
              </div>
              <b>{{ r.count }}</b>
            </div>
          } @empty {
            <p class="muted">No attendance marked yet today.</p>
          }
        </div>
      </div>
    }`,
})
export class Dashboard {
  private api = inject(Api);
  alerts = inject(EnquiryAlerts);
  auth = inject(Auth);
  bk = inject(Backups);
  d = signal<Dash | null>(null);
  palette = PALETTE;
  greeting = ((h) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'))(
    new Date().getHours(),
  );
  todayText = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  // Trend range: 7 days, 30 days, this month, 3 months or custom dates.
  today = iso(new Date());
  ranges = [
    { key: '1m', label: 'This month' },
    { key: '7d', label: '7 days' },
    { key: '3m', label: '3 months' },
    { key: 'custom', label: 'Custom' },
  ] as const;
  range = signal<'7d' | '30d' | '1m' | '3m' | 'custom'>('1m');
  from = signal(iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  to = signal(this.today);
  trend = signal<{ date: string; present: number }[]>([]);
  grouped = computed(() => this.trend().length > 31);
  bars = computed(() => {
    const t = this.trend();
    if (!this.grouped())
      return t.map((x) => ({
        key: x.date,
        present: x.present,
        title: dayLong(x.date),
        label: dayShort(x.date, t.length > 14),
      }));
    const weeks: { key: string; present: number; title: string; label: string }[] = [];
    for (let i = 0; i < t.length; i += 7) {
      const chunk = t.slice(i, i + 7);
      weeks.push({
        key: chunk[0].date,
        present: chunk.reduce((s, x) => s + x.present, 0),
        title: `${dayLong(chunk[0].date)} – ${dayLong(chunk[chunk.length - 1].date)}`,
        label: dayShort(chunk[0].date, true),
      });
    }
    return weeks;
  });
  trendTotal = computed(() => this.trend().reduce((s, x) => s + x.present, 0));
  rangeLabel = computed(() =>
    this.range() === 'custom'
      ? `${dayLong(this.from())} to ${dayLong(this.to())}`
      : this.ranges.find((r) => r.key === this.range())!.label,
  );
  max = computed(() => Math.max(1, ...this.bars().map((t) => t.present)));
  stationMax = computed(() => Math.max(1, ...(this.d()?.by_station ?? []).map((s) => s.count)));
  /** Possible attendance in the period = active staff × days in the period. */
  expected = computed(() => {
    const d = this.d();
    return d ? d.active_employees * d.month_days : 0;
  });
  notPresent = computed(() => Math.max(0, this.expected() - (this.d()?.month_marks ?? 0)));
  presentPct = computed(() => {
    const e = this.expected();
    return e ? Math.min(100, ((this.d()?.month_marks ?? 0) / e) * 100) : 0;
  });

  /** Shortcuts to where things are added; numbered setup steps while stations/employees are still empty. */
  actions = computed(() => {
    const d = this.d();
    this.auth.user();
    if (!d) return [];
    const setup = d.stations === 0 || d.active_employees === 0;
    const list = [
      {
        perm: 'stations',
        link: '/details/stations',
        icon: '🚉',
        title: 'Add Stations',
        sub: `${d.stations} station(s)`,
        todo: d.stations === 0,
      },
      {
        perm: 'shifts',
        link: '/details/shifts',
        icon: '⏱',
        title: 'Shifts',
        sub: `${d.shifts} shift(s)`,
        todo: d.shifts === 0,
      },
      {
        perm: 'employees',
        link: '/details/employees',
        icon: '👤',
        title: 'Add Employees',
        sub: `${d.active_employees} active · Aadhaar, ID card`,
        todo: d.active_employees === 0,
      },
      {
        perm: 'attendance',
        link: '/attendance',
        icon: '✓',
        title: 'Mark Attendance',
        sub: 'Register · tick present',
        todo: false,
      },
      {
        perm: 'roles',
        link: '/details/roles',
        icon: '🔑',
        title: 'Users & Roles',
        sub: 'Logins and access',
        todo: false,
      },
    ] as const;
    return list
      .filter((a) => this.auth.can(a.perm))
      .map((a, i) => ({ ...a, step: setup ? i + 1 : 0 }));
  });

  /** Field-staff login (linked to an employee, no office permissions): personal dashboard only. */
  staff = computed(
    () =>
      !!this.auth.user()?.employee_id &&
      !this.auth.can('attendance', 'reports', 'employees', 'salary'),
  );
  me = signal<MySummary | null>(null);
  total = signal(0);
  monthStMax = computed(() =>
    Math.max(1, ...(this.d()?.month_by_station ?? []).map((s) => s.count)),
  );
  /** A different motivating line each day. */
  quote = QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length];
  meMax = computed(() => Math.max(1, ...(this.me()?.by_station ?? []).map((s) => s.count)));

  constructor() {
    if (this.staff()) {
      const n = new Date();
      this.api
        .get<MySummary>('/me/summary', {
          date_from: iso(new Date(n.getFullYear(), n.getMonth(), 1)),
          date_to: iso(new Date(n.getFullYear(), n.getMonth() + 1, 0)),
        })
        .subscribe((r) => this.me.set(r));
      this.api
        .get<MySummary>('/me/summary', { date_from: '2000-01-01', date_to: iso(n) })
        .subscribe((r) => this.total.set(r.days_present));
      return;
    }
    this.loadDash();
    this.loadTrend();
  }

  // Overview period: this month by default, or a custom From–To.
  mCustom = signal(false);
  mFrom = iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  mTo = iso(new Date());
  loadDash() {
    const p = this.mCustom() ? { date_from: this.mFrom, date_to: this.mTo } : {};
    this.api.get<Dash>('/reports/dashboard', p).subscribe((r) => this.d.set(r));
  }
  thisMonth() {
    this.mCustom.set(false);
    this.loadDash();
  }

  setRange(k: '7d' | '30d' | '1m' | '3m' | 'custom') {
    this.range.set(k);
    const now = new Date();
    if (k === '7d') this.from.set(iso(addDays(now, -6)));
    if (k === '30d') this.from.set(iso(addDays(now, -29)));
    if (k === '1m') this.from.set(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
    if (k === '3m')
      this.from.set(iso(new Date(now.getFullYear(), now.getMonth() - 3, now.getDate() + 1)));
    if (k !== 'custom') this.to.set(this.today);
    this.loadTrend();
  }
  loadTrend() {
    if (!this.from() || !this.to()) return;
    this.api
      .get<{ date: string; present: number }[]>('/reports/trend', {
        date_from: this.from(),
        date_to: this.to(),
      })
      .subscribe((t) => this.trend.set(t));
  }
  /** Line chart geometry in a 320×150 box (10px padding top/bottom). */
  points = computed(() => {
    const b = this.bars(),
      n = b.length,
      m = this.max();
    return b.map((t, i) => ({
      ...t,
      x: n === 1 ? 160 : (i / (n - 1)) * 320,
      y: 140 - (t.present / m) * 130,
    }));
  });
  line = computed(() =>
    this.points()
      .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' '),
  );
  area = computed(() => {
    const p = this.points();
    return p.length ? `${this.line()} L${p[p.length - 1].x},150 L${p[0].x},150 Z` : '';
  });
  xLabels = computed(() => {
    const b = this.bars();
    if (!b.length) return [];
    const idx =
      b.length < 3 ? b.map((_, i) => i) : [0, Math.floor((b.length - 1) / 2), b.length - 1];
    return idx.map((i) => dayLong(b[i].key));
  });
  pct(n: number) {
    return Math.max(3, (n / this.max()) * 100);
  }
  grad(i: number) {
    const c = PALETTE[i % PALETTE.length];
    return `linear-gradient(180deg, ${c}, ${c}99)`;
  }
}

const QUOTES = [
  { text: 'Quality is not an act, it is a habit.', by: 'Aristotle' },
  { text: 'Safety first – a careful worker goes home every day.', by: 'Site wisdom' },
  {
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    by: 'Robert Collier',
  },
  {
    text: 'Great things are done by a series of small things brought together.',
    by: 'Vincent van Gogh',
  },
  { text: 'The expert in anything was once a beginner.', by: 'Helen Hayes' },
  { text: 'Do your work with your whole heart and you will succeed.', by: 'Elbert Hubbard' },
  { text: 'Hard work beats talent when talent does not work hard.', by: 'Tim Notke' },
  { text: 'Every cable you fix keeps a city moving. Be proud of your work!', by: 'KSAMJG' },
  { text: 'Discipline is the bridge between goals and accomplishment.', by: 'Jim Rohn' },
  { text: 'Teamwork makes the dream work.', by: 'John C. Maxwell' },
  { text: 'Small daily improvements lead to stunning results.', by: 'Robin Sharma' },
  { text: 'Believe you can and you are halfway there.', by: 'Theodore Roosevelt' },
];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function dayLong(s: string) {
  return new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}
function dayShort(s: string, dense: boolean) {
  const d = new Date(s + 'T00:00');
  return dense
    ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit' });
}
