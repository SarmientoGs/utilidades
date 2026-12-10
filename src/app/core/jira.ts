import dayjs from 'dayjs';
import { JIRA_PROXY_PREFIX } from './jira-config';

/** Un registro de trabajo (worklog) ya normalizado. */
export interface WorkLog {
  devId: string;
  devName: string;
  devEmail: string;
  key: string;
  summary: string;
  status: string;
  statusCat: string;
  /** Fecha del registro (YYYY-MM-DD, en la zona horaria del autor) */
  date: string;
  hours: number;
}

export interface Dev {
  id: string;
  name: string;
  sub: string;
  color: string;
}

export interface JiraQuery {
  start: string;
  end: string;
  project: string;
  token: string;
  email: string;
}

export const DEV_COLORS = ['#4355B9', '#00796B', '#C4470A', '#C2185B', '#9A5B00', '#7B3FBF', '#0B6E99', '#5B6B00'];

export const STATUS_COLORS: Record<string, [string, string]> = {
  new: ['#EFEDF4', '#1B1B21'],
  indeterminate: ['#DEE0FF', '#00105C'],
  done: ['#C8EED9', '#00391F'],
};
export const STATUS_OTHER: [string, string] = ['#FFDDB3', '#2A1700'];

const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
export const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const ISO = 'YYYY-MM-DD';

// ---------- Fechas ----------
/** Rango inicial: de hoy a un mes hacia atrás. */
export function initialRange(today = dayjs()): { start: string; end: string } {
  return { start: today.subtract(1, 'month').format(ISO), end: today.format(ISO) };
}

/** Ordena el rango y lo limita a un mes como máximo. */
export function normalizeRange(a: string, b: string): { start: string; end: string } {
  let [start, end] = a <= b ? [a, b] : [b, a];
  const max = dayjs(start).add(1, 'month').format(ISO);
  if (end > max) end = max;
  return { start, end };
}

export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let d = dayjs(start);
  const last = dayjs(end);
  while (!d.isAfter(last, 'day') && out.length < 62) {
    out.push(d.format(ISO));
    d = d.add(1, 'day');
  }
  return out;
}

export function isWeekend(iso: string): boolean {
  const w = dayjs(iso).day();
  return w === 0 || w === 6;
}

/** "01 dic" o "01 dic 2026" */
export function fmtDay(iso: string, withYear = false): string {
  const d = dayjs(iso);
  return `${String(d.date()).padStart(2, '0')} ${MON[d.month()]}${withYear ? ' ' + d.year() : ''}`;
}

export function rangeText(start: string, end: string): string {
  return `${fmtDay(start, start.slice(0, 4) !== end.slice(0, 4))} – ${fmtDay(end, true)}`;
}

// ---------- Formato ----------
export function hrs(h: number): string {
  return `${(Math.round(h * 10) / 10).toLocaleString('es-MX')} h`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/** Aclara un color hacia blanco (t entre 0 y 1). */
export function mix(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Oscurece un color (t entre 0 y 1). */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - t)).toString(16).padStart(2, '0')).join('');
}

export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Resumen del selector: "Todos…", "Ana y Carlos", "Ana, Carlos y 2 más"… */
export function devSummary(selected: Dev[], total: number): string {
  const first = (d: Dev) => d.name.split(' ')[0];
  if (!total) return 'Sin desarrolladores';
  if (!selected.length) return 'Ninguno seleccionado';
  if (selected.length === total) return `Todos los desarrolladores (${total})`;
  if (selected.length === 1) return selected[0].name;
  if (selected.length === 2) return `${first(selected[0])} y ${first(selected[1])}`;
  return `${first(selected[0])}, ${first(selected[1])} y ${selected.length - 2} más`;
}

// ---------- Consulta a Jira ----------
function jqlString(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** JQL: worklogDate >= inicio AND worklogDate <= fin [AND project = X] */
export function buildJql(start: string, end: string, project: string): string {
  let jql = `worklogDate >= "${start}" AND worklogDate <= "${end}"`;
  if (project.trim()) jql += ` AND project = ${jqlString(project.trim())}`;
  return jql;
}

export function authHeader(email: string, token: string): string {
  if (!email.trim()) return `Bearer ${token.trim()}`;
  const bytes = new TextEncoder().encode(`${email.trim()}:${token.trim()}`);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `Basic ${btoa(bin)}`;
}

export class JiraError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

function errorFor(status: number, body: unknown): JiraError {
  const b = body as { errorMessages?: string[]; errors?: Record<string, string>; message?: string } | null;
  const detail = [...(b?.errorMessages ?? []), ...Object.values(b?.errors ?? {}), ...(b?.message ? [b.message] : [])].join(' ');
  if (status === 401) return new JiraError('Jira rechazó el token. Revisa el token y el correo.', status);
  if (status === 403) return new JiraError('El token no tiene permisos para consultar estos registros.', status);
  if (status === 404) return new JiraError('No se encontró el servicio de Jira. Revisa JIRA_SITE_URL.', status);
  if (status === 400) return new JiraError(detail || 'Jira no aceptó la consulta. Revisa el proyecto.', status);
  if (status >= 500) return new JiraError(`Jira o el proxy respondieron con error ${status}. ${detail}`.trim(), status);
  return new JiraError(detail || `Error ${status} al consultar Jira.`, status);
}

type FetchFn = typeof fetch;

async function getJson(url: string, auth: string, signal: AbortSignal | undefined, fetchFn: FetchFn): Promise<any> {
  let res: Response;
  try {
    res = await fetchFn(url, { headers: { Authorization: auth, Accept: 'application/json' }, signal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new JiraError('No se pudo conectar con Jira. Revisa tu red y el proxy de desarrollo.');
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) throw errorFor(res.status, body);
  return body;
}

interface RawWorklog {
  author?: { accountId?: string; displayName?: string; emailAddress?: string; name?: string; key?: string };
  started?: string;
  timeSpentSeconds?: number;
}

/** Convierte los worklogs de una incidencia, quedándose solo con los del rango. */
export function toWorkLogs(issue: any, worklogs: RawWorklog[], start: string, end: string): WorkLog[] {
  const f = issue?.fields ?? {};
  const out: WorkLog[] = [];
  for (const w of worklogs) {
    const date = (w.started ?? '').slice(0, 10);
    if (!date || date < start || date > end) continue;
    const a = w.author ?? {};
    const id = a.accountId ?? a.key ?? a.name ?? a.displayName ?? 'desconocido';
    out.push({
      devId: id,
      devName: a.displayName ?? 'Sin nombre',
      devEmail: a.emailAddress ?? '',
      key: issue.key,
      summary: f.summary ?? '',
      status: f.status?.name ?? '—',
      statusCat: f.status?.statusCategory?.key ?? '',
      date,
      hours: (w.timeSpentSeconds ?? 0) / 3600,
    });
  }
  return out;
}

/**
 * Consulta /rest/api/3/search/jql con los filtros y devuelve los worklogs del rango.
 * Si una incidencia trae sus registros incompletos, pide el resto a /issue/{key}/worklog.
 */
export async function fetchWorkLogs(q: JiraQuery, signal?: AbortSignal, fetchFn: FetchFn = fetch.bind(window)): Promise<WorkLog[]> {
  const auth = authHeader(q.email, q.token);
  const base = `${JIRA_PROXY_PREFIX}/rest/api/3`;
  const jql = buildJql(q.start, q.end, q.project);
  const logs: WorkLog[] = [];
  let next: string | undefined;
  let pages = 0;

  do {
    const params = new URLSearchParams({ jql, fields: 'summary,status,worklog', maxResults: '100' });
    if (next) params.set('nextPageToken', next);
    const page = await getJson(`${base}/search/jql?${params}`, auth, signal, fetchFn);
    for (const issue of page?.issues ?? []) {
      const wl = issue.fields?.worklog;
      let list: RawWorklog[] = wl?.worklogs ?? [];
      if (wl && wl.total > list.length) list = await fetchIssueWorklogs(base, issue.key, q, auth, signal, fetchFn);
      logs.push(...toWorkLogs(issue, list, q.start, q.end));
    }
    next = page?.isLast ? undefined : page?.nextPageToken;
  } while (next && ++pages < 50);

  return logs;
}

async function fetchIssueWorklogs(
  base: string,
  key: string,
  q: JiraQuery,
  auth: string,
  signal: AbortSignal | undefined,
  fetchFn: FetchFn,
): Promise<RawWorklog[]> {
  const after = dayjs(q.start).subtract(1, 'day').valueOf();
  const before = dayjs(q.end).add(2, 'day').valueOf();
  const out: RawWorklog[] = [];
  let startAt = 0;
  for (let i = 0; i < 20; i++) {
    const params = new URLSearchParams({
      startAt: String(startAt),
      maxResults: '1000',
      startedAfter: String(after),
      startedBefore: String(before),
    });
    const page = await getJson(`${base}/issue/${encodeURIComponent(key)}/worklog?${params}`, auth, signal, fetchFn);
    const list: RawWorklog[] = page?.worklogs ?? [];
    out.push(...list);
    startAt += list.length;
    if (!list.length || startAt >= (page?.total ?? 0)) break;
  }
  return out;
}

// ---------- Agregación ----------
/** Desarrolladores encontrados en la consulta, ordenados por nombre y con color asignado. */
export function devsFrom(logs: WorkLog[]): Dev[] {
  const map = new Map<string, { name: string; email: string; keys: Set<string> }>();
  for (const l of logs) {
    const d = map.get(l.devId) ?? { name: l.devName, email: l.devEmail, keys: new Set<string>() };
    d.keys.add(l.key);
    map.set(l.devId, d);
  }
  return [...map.entries()]
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'es'))
    .map(([id, d], i) => ({
      id,
      name: d.name,
      sub: d.email || `${d.keys.size} ${d.keys.size === 1 ? 'tarea' : 'tareas'}`,
      color: DEV_COLORS[i % DEV_COLORS.length],
    }));
}

export interface DayTask {
  key: string;
  summary: string;
  status: string;
  statusCat: string;
  hours: number;
}

/** Agrupa por desarrollador → día → tarea, sumando horas. */
export function groupLogs(logs: WorkLog[]): Map<string, Map<string, DayTask[]>> {
  const out = new Map<string, Map<string, DayTask[]>>();
  for (const l of logs) {
    const byDay = out.get(l.devId) ?? new Map<string, DayTask[]>();
    const tasks = byDay.get(l.date) ?? [];
    const t = tasks.find((x) => x.key === l.key);
    if (t) t.hours += l.hours;
    else tasks.push({ key: l.key, summary: l.summary, status: l.status, statusCat: l.statusCat, hours: l.hours });
    byDay.set(l.date, tasks);
    out.set(l.devId, byDay);
  }
  return out;
}

/** Alto en píxeles del bloque de un registro (alto = horas). */
export function logHeight(hours: number): number {
  return Math.max(14, Math.round(hours * 9));
}
