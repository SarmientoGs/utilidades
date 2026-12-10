import dayjs from 'dayjs';
import {
  authHeader,
  buildJql,
  daysBetween,
  devsFrom,
  devSummary,
  fetchWorkLogs,
  groupLogs,
  initialRange,
  JiraError,
  normalizeRange,
  toWorkLogs,
  WorkLog,
} from './jira';

const log = (o: Partial<WorkLog>): WorkLog => ({
  devId: 'a',
  devName: 'Ana López',
  devEmail: '',
  key: 'APP-1',
  summary: 'Tarea',
  status: 'En curso',
  statusCat: 'indeterminate',
  date: '2026-12-01',
  hours: 1,
  ...o,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('jira', () => {
  it('el rango inicial va de hoy a un mes atrás', () => {
    expect(initialRange(dayjs('2026-12-10'))).toEqual({ start: '2026-11-10', end: '2026-12-10' });
  });

  it('ordena el rango y lo limita a un mes', () => {
    expect(normalizeRange('2026-12-10', '2026-12-01')).toEqual({ start: '2026-12-01', end: '2026-12-10' });
    expect(normalizeRange('2026-01-01', '2026-06-01')).toEqual({ start: '2026-01-01', end: '2026-02-01' });
    expect(daysBetween('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('arma el JQL con fechas y proyecto', () => {
    expect(buildJql('2026-11-10', '2026-12-10', '')).toBe('worklogDate >= "2026-11-10" AND worklogDate <= "2026-12-10"');
    expect(buildJql('2026-11-10', '2026-12-10', ' Mi "App" ')).toContain('AND project = "Mi \\"App\\""');
  });

  it('usa Basic con correo y Bearer sin correo', () => {
    expect(authHeader('yo@x.com', 'tk')).toBe(`Basic ${btoa('yo@x.com:tk')}`);
    expect(authHeader('', 'tk')).toBe('Bearer tk');
  });

  it('solo toma los worklogs dentro del rango', () => {
    const issue = { key: 'APP-1', fields: { summary: 'S', status: { name: 'Hecho', statusCategory: { key: 'done' } } } };
    const out = toWorkLogs(
      issue,
      [
        { author: { accountId: 'a', displayName: 'Ana' }, started: '2026-12-02T09:00:00.000-0600', timeSpentSeconds: 5400 },
        { author: { accountId: 'a', displayName: 'Ana' }, started: '2026-10-02T09:00:00.000-0600', timeSpentSeconds: 3600 },
      ],
      '2026-12-01',
      '2026-12-10',
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ devId: 'a', key: 'APP-1', date: '2026-12-02', hours: 1.5, statusCat: 'done' });
  });

  it('agrupa por desarrollador, día y tarea', () => {
    const logs = [log({}), log({ hours: 2 }), log({ key: 'APP-2' }), log({ devId: 'c', devName: 'Carlos Ruiz' })];
    const g = groupLogs(logs);
    expect(g.get('a')?.get('2026-12-01')).toEqual([
      expect.objectContaining({ key: 'APP-1', hours: 3 }),
      expect.objectContaining({ key: 'APP-2', hours: 1 }),
    ]);
    const devs = devsFrom(logs);
    expect(devs.map((d) => d.name)).toEqual(['Ana López', 'Carlos Ruiz']);
    expect(devSummary(devs, 2)).toBe('Todos los desarrolladores (2)');
    expect(devSummary([devs[0]], 2)).toBe('Ana López');
    expect(devSummary([], 2)).toBe('Ninguno seleccionado');
  });

  it('consulta search/jql con paginación y completa los worklogs truncados', async () => {
    const urls: string[] = [];
    const wl = (d: string) => ({ author: { accountId: 'a', displayName: 'Ana' }, started: `${d}T09:00:00.000-0600`, timeSpentSeconds: 3600 });
    const fetchFn = (async (url: string) => {
      urls.push(url);
      if (url.includes('/issue/APP-2/worklog')) return json({ total: 2, worklogs: [wl('2026-12-03'), wl('2026-12-04')] });
      if (url.includes('nextPageToken=p2')) {
        return json({ isLast: true, issues: [{ key: 'APP-2', fields: { summary: 'B', worklog: { total: 30, worklogs: [] } } }] });
      }
      return json({ nextPageToken: 'p2', issues: [{ key: 'APP-1', fields: { summary: 'A', worklog: { total: 1, worklogs: [wl('2026-12-02')] } } }] });
    }) as typeof fetch;

    const logs = await fetchWorkLogs({ start: '2026-12-01', end: '2026-12-10', project: 'APP', token: 't', email: '' }, undefined, fetchFn);
    expect(logs.map((l) => `${l.key}@${l.date}`)).toEqual(['APP-1@2026-12-02', 'APP-2@2026-12-03', 'APP-2@2026-12-04']);
    expect(urls[0]).toContain('/jira-api/rest/api/3/search/jql?');
    expect(decodeURIComponent(urls[0])).toContain('fields=summary,status,worklog');
    expect(urls).toHaveLength(3);
  });

  it('traduce los errores de Jira', async () => {
    const fetchFn = (async () => json({ errorMessages: ['x'] }, 401)) as unknown as typeof fetch;
    const p = fetchWorkLogs({ start: '2026-12-01', end: '2026-12-10', project: '', token: 't', email: '' }, undefined, fetchFn);
    await expect(p).rejects.toBeInstanceOf(JiraError);
    await expect(p).rejects.toThrow('rechazó el token');
  });
});
