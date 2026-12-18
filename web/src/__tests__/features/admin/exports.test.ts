import {describe, expect, it} from 'vitest';
import i18n from '@/lib/i18n';
import {analyticsTable, logsTable, pdfLang, reportTable, usersTable} from '@/features/admin/exports';
import {analyticsFor, mockActivityLogs, mockReports, mockUsers} from '@/__tests__/fixtures/admin/data';

// the same formatters the admin pages use
const format = {
  number: (n: number) => `n${n}`,
  compact: (n: number) => `c${n}`,
  percent: (n: number) => `p${n}`,
  currency: (n: number) => `d${n}`,
  date: (iso: string) => `date ${iso.slice(0, 10)}`,
  dateTime: (iso: string) => `datetime ${iso.slice(0, 16)}`,
  day: (iso: string) => `day ${iso.slice(5, 10)}`,
  month: (iso: string) => iso,
  relative: (iso: string) => iso,
};
const t = i18n.t.bind(i18n);

describe('pdfLang', () => {
  it('is Vietnamese for Vietnamese and English for everything else', () => {
    expect(pdfLang('en')).toBe('en');
    expect(pdfLang('en-US')).toBe('en');
    expect(pdfLang('vi')).toBe('vi');
    expect(pdfLang('fr')).toBe('en');
  });
});

describe('usersTable', () => {
  it('has a translated heading per column and one formatted row per user', () => {
    const table = usersTable(mockUsers.slice(0, 2), t, format as never, 'vi');

    expect(table.title).toBe(t('admin.export.users.title'));
    expect(table.subtitle).toBe(t('admin.export.count', {count: 2}));
    expect(table.lang).toBe('vi');
    expect(table.columns).toHaveLength(12);
    expect(table.columns[0]).toBe(t('admin.export.users.columns.fullname'));
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]).toHaveLength(12);
    expect(table.rows[0][0]).toBe(mockUsers[0].fullname);
    expect(table.rows[0][4]).toBe(t(mockUsers[0].role === 'admin' ? 'admin.roles.admin' : 'admin.roles.user'));
    expect(table.rows[0][6]).toMatch(/^date /);
  });

  it('leaves the last activity empty when there is none', () => {
    const table = usersTable([{...mockUsers[0], lastActiveAt: null}], t, format as never, 'vi');

    expect(table.rows[0][7]).toBe('');
  });
});

describe('logsTable', () => {
  it('translates the action and the level', () => {
    const logs = mockActivityLogs.slice(0, 3);
    const table = logsTable(logs, t, format as never, 'en');

    expect(table.lang).toBe('en');
    expect(table.columns).toHaveLength(6);
    expect(table.rows).toHaveLength(3);
    expect(table.rows[0][0]).toMatch(/^datetime /);
    expect(table.rows[0][2]).toBe(t(`admin.activityLogs.actions.${logs[0].action}`));
    expect(table.rows[0][3]).toBe(logs[0].target);
  });
});

describe('reportTable', () => {
  it('lists the key figures, the plans per day and the destinations', () => {
    const report = mockReports['30d'];
    const table = reportTable(report, '30d', t, format as never, 'vi');

    expect(table.title).toBe(t('admin.export.report.title'));
    expect(table.subtitle).toBe(t('admin.reports.periods.30d'));
    expect(table.columns).toHaveLength(4);
    expect(table.rows).toHaveLength(6 + report.tripsCreated.length + report.provinces.length);
    expect(table.rows[0]).toEqual([t('admin.export.report.sections.stats'), t('admin.reports.stats.newUsers'), `n${report.stats.newUsers.value}`, '']);
    expect(table.rows[2][2]).toBe(`p${report.stats.completionRate.value}`);
    const province = table.rows[table.rows.length - 1];
    expect(province[0]).toBe(t('admin.export.report.sections.provinces'));
    expect(province[1]).toBe(report.provinces.at(-1)!.name);
  });
});

describe('analyticsTable', () => {
  const data = analyticsFor({from: '2026-12-01', to: '2026-12-07'});

  it('lists the summary with the previous period, then every series point of the range', () => {
    const table = analyticsTable(data, t, format as never, 'en');

    expect(table.title).toBe(t('admin.export.analytics.title'));
    expect(table.lang).toBe('en');
    expect(table.columns).toEqual(['section', 'name', 'value', 'previous', 'change'].map(key => t(`admin.export.analytics.columns.${key}`)));
    // every row has one cell per column
    expect(table.rows.every(row => row.length === 5)).toBe(true);
    const summary = table.rows.filter(row => row[0] === t('admin.export.analytics.sections.summary'));
    expect(summary.map(row => row[1])).toEqual(
      ['totalUsers', 'newUsers', 'activeUsers', 'trips', 'posts', 'reports'].map(key => t(`admin.analytics.stats.${key}`)),
    );
    expect(summary[1]).toEqual([summary[1][0], t('admin.analytics.stats.newUsers'), `n${data.summary.newUsers.value}`, `n${data.summary.newUsers.previous}`, `p${data.summary.newUsers.delta}`]);
    for (const key of ['users', 'trips', 'posts', 'reports'] as const) {
      expect(table.rows.filter(row => row[0] === t(`admin.export.analytics.sections.${key}`))).toHaveLength(7);
    }
  });

  it('names the range, the previous period and the grouping in the heading, so the file matches the filter', () => {
    const {subtitle} = analyticsTable(data, t, format as never, 'vi');

    expect(subtitle).toContain('date 2026-12-01');
    expect(subtitle).toContain('date 2026-12-07');
    expect(subtitle).toContain('date 2026-11-24');
    expect(subtitle).toContain(t('admin.analytics.granularity.day'));
  });

  it('says "no comparison" when there is no previous value, and "not available" for the active users of a past range', () => {
    const table = analyticsTable(data, t, format as never, 'vi');
    const posts = table.rows.find(row => row[1] === t('admin.analytics.stats.posts'))!;
    const active = table.rows.find(row => row[1] === t('admin.analytics.stats.activeUsers'))!;

    expect(posts[4]).toBe(t('admin.analytics.noComparison'));
    expect(active[2]).toBe(t('admin.analytics.unavailable'));
  });

  it('includes the moderation numbers by status, reason and type', () => {
    const rows = analyticsTable(data, t, format as never, 'vi').rows;

    expect(rows.filter(row => row[0] === t('admin.export.analytics.sections.status'))).toHaveLength(3);
    expect(rows.filter(row => row[0] === t('admin.export.analytics.sections.reason'))).toHaveLength(6);
    expect(rows.filter(row => row[0] === t('admin.export.analytics.sections.type'))).toHaveLength(6);
    expect(rows.find(row => row[1] === t('admin.status.pending'))![2]).toBe('n4');
  });
});
