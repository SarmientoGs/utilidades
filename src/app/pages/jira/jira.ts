import { Component, computed, HostListener, OnDestroy, OnInit, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import dayjs from 'dayjs';
import { JIRA_SITE_URL } from '../../core/jira-config';
import {
  DayTask,
  daysBetween,
  Dev,
  devsFrom,
  devSummary,
  fetchWorkLogs,
  fmtDay,
  groupLogs,
  hrs,
  initialRange,
  initials,
  ISO,
  isWeekend,
  JiraError,
  logHeight,
  mix,
  MONTHS,
  normalizeRange,
  normalizeText,
  rangeText,
  shade,
  STATUS_COLORS,
  STATUS_OTHER,
  WEEKDAYS,
  WorkLog,
} from '../../core/jira';

const TOKEN_KEY = 'jira.token';
const EMAIL_KEY = 'jira.email';

interface HoverInfo {
  key: string;
  summary: string;
  status: string;
  stBg: string;
  stFg: string;
  dev: string;
  color: string;
  dark: string;
  date: string;
  hours: string;
  left: number;
  top: number;
  above: boolean;
}

interface LogView {
  id: string;
  px: number;
  label: string;
  bg: string;
  aria: string;
  task: DayTask;
  date: string;
}

interface RowView {
  dev: Dev;
  ini: string;
  dark: string;
  tint: string;
  total: number;
  totalText: string;
  rangeLabel: string;
  span: { start: number; end: number; text: string } | null;
  cells: { col: number; iso: string; bg: string; logs: LogView[]; hours: number }[];
}

function readSession(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

@Component({
  selector: 'app-jira',
  imports: [MatIconModule, MatProgressBarModule, MatTooltipModule],
  templateUrl: './jira.html',
  styleUrl: './jira.scss',
})
export class Jira implements OnInit, OnDestroy {
  readonly siteShort = JIRA_SITE_URL.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.atlassian\.net$/, '');
  readonly siteUrl = JIRA_SITE_URL;
  readonly weekHead = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  private abort?: AbortController;
  private destroyed = false;

  // ---------- Conexión ----------
  readonly token = signal(readSession(TOKEN_KEY));
  readonly email = signal(readSession(EMAIL_KEY));
  readonly connected = computed(() => !!this.token());
  readonly tokenOpen = signal(false);
  readonly draftToken = signal('');
  readonly draftEmail = signal('');
  readonly showToken = signal(false);
  readonly tokenErr = signal(false);

  // ---------- Filtros ----------
  readonly start = signal(initialRange().start);
  readonly end = signal(initialRange().end);
  readonly project = signal('');
  private queriedProject = '';
  readonly devOpen = signal(false);
  readonly q = signal('');
  readonly sel = signal<string[]>([]);
  /** Desarrolladores que el usuario desmarcó */
  private excluded = new Set<string>();
  readonly rangeOpen = signal(false);
  readonly pickStart = signal<string | null>(null);
  readonly pickMonth = signal(this.start().slice(0, 7));

  // ---------- Datos ----------
  readonly logs = signal<WorkLog[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly updatedAt = signal('');
  readonly hover = signal<HoverInfo | null>(null);
  readonly shotUrl = signal('');
  readonly shotOpen = signal(false);

  readonly devs = computed(() => devsFrom(this.logs()));
  readonly selDevs = computed(() => this.devs().filter((d) => this.sel().includes(d.id)));
  readonly allSel = computed(() => this.devs().length > 0 && this.selDevs().length === this.devs().length);
  readonly devSummary = computed(() => devSummary(this.selDevs(), this.devs().length));
  readonly avatars = computed(() => this.selDevs().slice(0, 4));
  private readonly grouped = computed(() => groupLogs(this.logs()));
  readonly devOpts = computed(() => {
    const q = normalizeText(this.q().trim());
    const g = this.grouped();
    return this.devs()
      .filter((d) => !q || normalizeText(`${d.name} ${d.sub}`).includes(q))
      .map((d) => {
        let total = 0;
        g.get(d.id)?.forEach((tasks) => tasks.forEach((t) => (total += t.hours)));
        return { dev: d, on: this.sel().includes(d.id), hours: hrs(total) };
      });
  });

  readonly days = computed(() => daysBetween(this.start(), this.end()));
  readonly rangeText = computed(() => rangeText(this.start(), this.end()));
  readonly today = signal(dayjs().format(ISO));
  readonly cols = computed(() => `var(--dev-col) repeat(${this.days().length}, minmax(60px, 1fr))`);
  readonly calMinW = computed(() => `calc(var(--dev-col) + ${this.days().length * 60}px)`);

  readonly dayHeads = computed(() =>
    this.days().map((iso) => {
      const d = dayjs(iso);
      return { iso, wd: WEEKDAYS[d.day()], n: d.date(), today: iso === this.today(), weekend: isWeekend(iso) };
    }),
  );

  readonly rows = computed<RowView[]>(() => {
    const days = this.days();
    const g = this.grouped();
    const today = this.today();
    return this.selDevs().map((dev) => {
      const byDay = g.get(dev.id);
      const dark = shade(dev.color, 0.25);
      let total = 0;
      let first = -1;
      let last = -1;
      const keys = new Set<string>();
      const cells = days.map((iso, i) => {
        const tasks = byDay?.get(iso) ?? [];
        let hours = 0;
        if (tasks.length) {
          if (first < 0) first = i;
          last = i;
        }
        const date = `${WEEKDAYS[dayjs(iso).day()]} ${fmtDay(iso, true)}`;
        const logs = tasks.map((t, li) => {
          hours += t.hours;
          keys.add(t.key);
          const px = logHeight(t.hours);
          return {
            id: `${dev.id}|${iso}|${t.key}`,
            px,
            label: px >= 18 ? t.key : '',
            bg: li % 2 ? shade(dev.color, 0.18) : dev.color,
            aria: `${t.key} ${t.summary}, ${hrs(t.hours)}, ${dev.name}, ${date}`,
            task: t,
            date,
          };
        });
        total += hours;
        return {
          col: i + 2,
          iso,
          bg: iso === today ? '#F3F4FF' : isWeekend(iso) ? '#F7F5FB' : 'transparent',
          logs,
          hours,
        };
      });
      const spanText = first >= 0 ? `${fmtDay(days[first])} → ${fmtDay(days[last])} · ${last - first + 1} días` : '';
      return {
        dev,
        ini: initials(dev.name),
        dark,
        tint: mix(dev.color, 0.86),
        total,
        totalText: `${hrs(total)} · ${keys.size} ${keys.size === 1 ? 'tarea' : 'tareas'}`,
        rangeLabel: first >= 0 ? `Rango: ${fmtDay(days[first])} – ${fmtDay(days[last])}` : 'Sin registros en el rango',
        span: first >= 0 ? { start: first + 2, end: last + 3, text: spanText } : null,
        cells,
      };
    });
  });

  readonly dayTotals = computed(() =>
    this.days().map((_, i) => {
      const t = this.rows().reduce((a, r) => a + r.cells[i].hours, 0);
      return { text: t ? hrs(t) : '—', empty: !t };
    }),
  );

  readonly kpis = computed(() => {
    const rows = this.rows();
    const all = rows.reduce((a, r) => a + r.total, 0);
    const tasks = new Set<string>();
    rows.forEach((r) => r.cells.forEach((c) => c.logs.forEach((l) => tasks.add(l.task.key))));
    const active = rows.filter((r) => r.total > 0).length;
    const workDays = this.days().filter((d) => !isWeekend(d)).length;
    return [
      { label: 'Horas registradas', value: hrs(all) },
      { label: 'Tareas distintas', value: String(tasks.size) },
      { label: 'Desarrolladores con actividad', value: `${active} de ${rows.length}` },
      { label: 'Promedio por día hábil', value: workDays && active ? hrs(all / workDays / active) : '—' },
    ];
  });

  // ---------- Selector de rango ----------
  readonly presets = computed(() => {
    const t = dayjs(this.today());
    const mon = t.subtract((t.day() + 6) % 7, 'day');
    const defs: [string, dayjs.Dayjs, dayjs.Dayjs][] = [
      ['Último mes', t.subtract(1, 'month'), t],
      ['Esta semana', mon, mon.add(6, 'day')],
      ['Semana pasada', mon.subtract(7, 'day'), mon.subtract(1, 'day')],
      ['Últimos 14 días', t.subtract(13, 'day'), t],
      ['Este mes', t.startOf('month'), t.endOf('month')],
      ['Mes pasado', t.subtract(1, 'month').startOf('month'), t.subtract(1, 'month').endOf('month')],
    ];
    return defs.map(([label, a, b]) => {
      const s = a.format(ISO);
      const e = b.format(ISO);
      return { label, start: s, end: e, on: s === this.start() && e === this.end() };
    });
  });

  readonly monthTitle = computed(() => {
    const [y, m] = this.pickMonth().split('-').map(Number);
    const name = MONTHS[m - 1];
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
  });

  readonly monthCells = computed(() => {
    const first = dayjs(`${this.pickMonth()}-01`);
    const lead = (first.day() + 6) % 7;
    const dim = first.daysInMonth();
    const ps = this.pickStart();
    const a = ps ?? this.start();
    const b = ps ?? this.end();
    const cells: {
      iso: string;
      n: number;
      band: boolean;
      bandL: boolean;
      bandR: boolean;
      on: boolean;
      inRange: boolean;
      today: boolean;
      aria: string;
    }[] = [];
    for (let i = 0; i < lead; i++) {
      cells.push({ iso: '', n: 0, band: false, bandL: false, bandR: false, on: false, inRange: false, today: false, aria: '' });
    }
    for (let d = 1; d <= dim; d++) {
      const iso = first.date(d).format(ISO);
      const isA = iso === a;
      const isB = iso === b;
      const inRange = iso > a && iso < b;
      cells.push({
        iso,
        n: d,
        band: inRange || ((isA || isB) && a !== b),
        bandL: isA && a !== b,
        bandR: isB && a !== b,
        on: isA || isB,
        inRange,
        today: iso === this.today(),
        aria: `${d} de ${MONTHS[first.month()]} de ${first.year()}`,
      });
    }
    return cells;
  });

  ngOnInit(): void {
    if (this.connected()) void this.load();
    else this.openToken();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.abort?.abort();
  }

  // ---------- Consulta ----------
  async load(): Promise<void> {
    if (!this.connected()) return;
    this.abort?.abort();
    const ctrl = new AbortController();
    this.abort = ctrl;
    this.loading.set(true);
    this.error.set('');
    this.hover.set(null);
    this.queriedProject = this.project().trim();
    try {
      const logs = await fetchWorkLogs(
        { start: this.start(), end: this.end(), project: this.queriedProject, token: this.token(), email: this.email() },
        ctrl.signal,
      );
      if (this.destroyed || ctrl.signal.aborted) return;
      this.applyLogs(logs);
      this.today.set(dayjs().format(ISO));
      this.updatedAt.set(dayjs().format('HH:mm'));
    } catch (e) {
      if (ctrl.signal.aborted || (e as Error)?.name === 'AbortError') return;
      this.error.set(e instanceof JiraError ? e.message : 'Ocurrió un error inesperado al consultar Jira.');
      this.logs.set([]);
    } finally {
      if (this.abort === ctrl) this.loading.set(false);
    }
  }

  /**
   * Carga el selector con los desarrolladores de la consulta. Quedan marcados todos,
   * salvo los que el usuario desmarcó antes (aunque no hayan salido en alguna consulta).
   */
  private applyLogs(logs: WorkLog[]): void {
    const current = new Set(this.sel());
    for (const d of this.devs()) {
      if (current.has(d.id)) this.excluded.delete(d.id);
      else this.excluded.add(d.id);
    }
    this.logs.set(logs);
    this.sel.set(this.devs().filter((d) => !this.excluded.has(d.id)).map((d) => d.id));
  }

  reload(): void {
    void this.load();
  }

  onProjectInput(e: Event): void {
    this.project.set((e.target as HTMLInputElement).value);
  }

  /** Al confirmar el proyecto (Enter o al salir del campo) se consulta si cambió. */
  commitProject(): void {
    if (this.project().trim() !== this.queriedProject) void this.load();
  }

  // ---------- Token ----------
  openToken(): void {
    this.draftToken.set('');
    this.draftEmail.set(this.email());
    this.tokenErr.set(false);
    this.showToken.set(false);
    this.devOpen.set(false);
    this.rangeOpen.set(false);
    this.tokenOpen.set(true);
  }

  closeToken(): void {
    this.tokenOpen.set(false);
  }

  onDraftToken(e: Event): void {
    this.draftToken.set((e.target as HTMLInputElement).value);
    this.tokenErr.set(false);
  }

  onDraftEmail(e: Event): void {
    this.draftEmail.set((e.target as HTMLInputElement).value);
  }

  saveToken(): void {
    const token = this.draftToken().trim();
    const email = this.draftEmail().trim();
    if (!token) {
      if (this.connected()) {
        // Sin token nuevo: solo se actualiza el correo
        if (email !== this.email()) {
          this.setSession(EMAIL_KEY, email);
          this.email.set(email);
          void this.load();
        }
        this.tokenOpen.set(false);
        return;
      }
      this.tokenErr.set(true);
      return;
    }
    this.setSession(TOKEN_KEY, token);
    this.setSession(EMAIL_KEY, email);
    this.token.set(token);
    this.email.set(email);
    this.tokenOpen.set(false);
    this.draftToken.set('');
    void this.load();
  }

  disconnect(): void {
    this.abort?.abort();
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(EMAIL_KEY);
    } catch {
      /* sin almacenamiento */
    }
    this.token.set('');
    this.email.set('');
    this.logs.set([]);
    this.sel.set([]);
    this.excluded.clear();
    this.error.set('');
    this.updatedAt.set('');
    this.loading.set(false);
    this.tokenOpen.set(false);
  }

  private setSession(key: string, value: string): void {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      /* sin almacenamiento: el token vive solo en memoria */
    }
  }

  // ---------- Desarrolladores ----------
  toggleDev(): void {
    this.rangeOpen.set(false);
    this.devOpen.update((v) => !v);
  }

  closeDev(): void {
    this.devOpen.set(false);
    this.q.set('');
  }

  onQ(e: Event): void {
    this.q.set((e.target as HTMLInputElement).value);
  }

  toggleAll(): void {
    this.sel.set(this.allSel() ? [] : this.devs().map((d) => d.id));
  }

  toggleOne(id: string): void {
    const cur = this.sel();
    this.sel.set(cur.includes(id) ? cur.filter((x) => x !== id) : this.devs().map((d) => d.id).filter((x) => x === id || cur.includes(x)));
  }

  clearSel(): void {
    this.sel.set([]);
  }

  initials = initials;

  // ---------- Rango ----------
  toggleRange(): void {
    this.devOpen.set(false);
    this.pickStart.set(null);
    this.pickMonth.set(this.start().slice(0, 7));
    this.rangeOpen.update((v) => !v);
  }

  closeRange(): void {
    this.rangeOpen.set(false);
    this.pickStart.set(null);
  }

  setRange(a: string, b: string): void {
    const r = normalizeRange(a, b);
    this.pickStart.set(null);
    this.rangeOpen.set(false);
    this.pickMonth.set(r.start.slice(0, 7));
    if (r.start === this.start() && r.end === this.end()) return;
    this.start.set(r.start);
    this.end.set(r.end);
    void this.load();
  }

  pickDay(iso: string): void {
    const ps = this.pickStart();
    if (!ps) this.pickStart.set(iso);
    else this.setRange(ps, iso);
  }

  shiftRange(dir: 1 | -1): void {
    const n = this.days().length * dir;
    this.start.set(dayjs(this.start()).add(n, 'day').format(ISO));
    this.end.set(dayjs(this.end()).add(n, 'day').format(ISO));
    void this.load();
  }

  shiftMonth(dir: 1 | -1): void {
    this.pickMonth.set(dayjs(`${this.pickMonth()}-01`).add(dir, 'month').format('YYYY-MM'));
  }

  // ---------- Hover de los registros ----------
  showHover(e: Event, row: RowView, log: LogView): void {
    const rc = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const above = rc.top > 240;
    const [stBg, stFg] = STATUS_COLORS[log.task.statusCat] ?? STATUS_OTHER;
    this.hover.set({
      key: log.task.key,
      summary: log.task.summary,
      status: log.task.status,
      stBg,
      stFg,
      dev: row.dev.name,
      color: row.dev.color,
      dark: row.dark,
      date: log.date,
      hours: hrs(log.task.hours),
      left: Math.round(Math.min(Math.max(12, rc.left + rc.width / 2 - 150), vw - 312)),
      top: Math.round(above ? rc.top - 10 : rc.bottom + 10),
      above,
    });
  }

  hideHover(): void {
    if (this.hover()) this.hover.set(null);
  }

  @HostListener('window:scroll')
  @HostListener('window:resize')
  onViewportChange(): void {
    this.hideHover();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.shotOpen()) this.shotOpen.set(false);
    else if (this.tokenOpen()) this.closeToken();
    else if (this.rangeOpen()) this.closeRange();
    else if (this.devOpen()) this.closeDev();
    else this.hideHover();
  }

  // ---------- Captura PNG ----------
  readonly shotName = computed(() => `registro-jira_${this.start()}_${this.end()}.png`);

  capture(): void {
    const rows = this.rows();
    const days = this.days();
    if (!rows.length) return;
    const L = 210;
    const cw = 64;
    const top = 80;
    const headH = 56;
    const pad = 24;
    const rowHeights = rows.map((r) =>
      Math.max(122, 44 + Math.max(0, ...r.cells.map((c) => c.logs.reduce((a, l) => a + l.px + 2, 0)))),
    );
    const bodyH = headH + rowHeights.reduce((a, b) => a + b, 0);
    const w = L + days.length * cw + pad * 2;
    const h = top + bodyH + 40 + pad;
    const c = document.createElement('canvas');
    const dpr = 2;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d');
    if (!g) return;
    g.scale(dpr, dpr);
    const rr = (x: number, y: number, ww: number, hh: number, r: number) => {
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, ww, hh, r);
      else g.rect(x, y, ww, hh);
      g.fill();
    };
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1B1B21';
    g.font = '500 22px Roboto, sans-serif';
    g.fillText('Registro Jira', pad, 40);
    g.fillStyle = '#46464F';
    g.font = '400 14px Roboto, sans-serif';
    const proj = this.queriedProject ? ` · Proyecto ${this.queriedProject}` : '';
    g.fillText(`${rangeText(this.start(), this.end())} · ${rows.length} desarrolladores${proj}`, pad, 62);
    const x0 = pad + L;
    days.forEach((iso, i) => {
      const x = x0 + i * cw;
      const d = dayjs(iso);
      if (iso === this.today()) {
        g.fillStyle = '#F3F4FF';
        g.fillRect(x, top, cw, bodyH);
      } else if (isWeekend(iso)) {
        g.fillStyle = '#F5F2FA';
        g.fillRect(x, top, cw, bodyH);
      }
      g.fillStyle = '#F0EEF5';
      g.fillRect(x, top, 1, bodyH);
      g.textAlign = 'center';
      g.fillStyle = '#46464F';
      g.font = '500 11px Roboto, sans-serif';
      g.fillText(WEEKDAYS[d.day()].toUpperCase(), x + cw / 2, top + 20);
      g.fillStyle = '#1B1B21';
      g.font = '500 15px Roboto, sans-serif';
      g.fillText(String(d.date()), x + cw / 2, top + 42);
    });
    g.textAlign = 'left';
    let y = top + headH;
    rows.forEach((r, ri) => {
      const rowH = rowHeights[ri];
      g.fillStyle = '#E4E1EC';
      g.fillRect(pad, y, L + days.length * cw, 1);
      g.fillStyle = r.dev.color;
      g.beginPath();
      g.arc(pad + 30, y + 32, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#FFFFFF';
      g.font = '700 13px Roboto, sans-serif';
      g.textAlign = 'center';
      g.fillText(r.ini, pad + 30, y + 37);
      g.textAlign = 'left';
      g.fillStyle = '#1B1B21';
      g.font = '500 14px Roboto, sans-serif';
      g.fillText(this.ellipsis(g, r.dev.name, L - 66), pad + 58, y + 28);
      g.fillStyle = '#46464F';
      g.font = '400 12px Roboto, sans-serif';
      g.fillText(this.ellipsis(g, r.totalText, L - 66), pad + 58, y + 46);
      g.fillStyle = r.dark;
      g.font = '500 12px Roboto, sans-serif';
      g.fillText(this.ellipsis(g, r.rangeLabel, L - 66), pad + 58, y + 64);
      if (r.span) {
        const sx = x0 + (r.span.start - 2) * cw + 4;
        const ex = x0 + (r.span.end - 2) * cw - 4;
        g.fillStyle = r.tint;
        rr(sx, y + 8, ex - sx, 20, 10);
        g.fillStyle = r.dark;
        g.font = '500 11px Roboto, sans-serif';
        g.save();
        g.beginPath();
        g.rect(sx, y + 8, ex - sx, 20);
        g.clip();
        g.fillText(r.span.text, sx + 10, y + 22);
        g.restore();
      }
      r.cells.forEach((cell, ci) => {
        let by = y + rowH - 8;
        cell.logs.forEach((l) => {
          by -= l.px + 2;
          g.fillStyle = l.bg;
          rr(x0 + ci * cw + 6, by, cw - 12, l.px, 4);
          if (l.px >= 16) {
            g.fillStyle = '#FFFFFF';
            g.font = '700 10px Roboto, sans-serif';
            g.textAlign = 'center';
            g.fillText(this.ellipsis(g, l.task.key, cw - 16), x0 + ci * cw + cw / 2, by + l.px / 2 + 3);
            g.textAlign = 'left';
          }
        });
      });
      y += rowH;
    });
    g.fillStyle = '#F5F2FA';
    g.fillRect(pad, y, L + days.length * cw, 40);
    g.fillStyle = '#46464F';
    g.font = '500 12px Roboto, sans-serif';
    g.fillText('Total por día', pad + 16, y + 25);
    g.textAlign = 'center';
    g.font = '500 12px "Roboto Mono", monospace';
    this.dayTotals().forEach((t, i) => g.fillText(t.text, x0 + i * cw + cw / 2, y + 25));

    let url = '';
    try {
      url = c.toDataURL('image/png');
    } catch {
      url = '';
    }
    this.hover.set(null);
    this.shotUrl.set(url);
    this.shotOpen.set(!!url);
  }

  private ellipsis(g: CanvasRenderingContext2D, text: string, max: number): string {
    if (g.measureText(text).width <= max) return text;
    let t = text;
    while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
    return `${t}…`;
  }

  closeShot(): void {
    this.shotOpen.set(false);
  }
}
