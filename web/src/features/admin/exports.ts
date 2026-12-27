import type {TFunction} from 'i18next';
import type {AdminFormat} from './hooks/useAdminFormat';
import {logActionLabel, roleBadge, userStatusBadge} from './status';
import type {DisruptionOverview} from './disruptions/types';
import type {FoodOverview} from './food/types';
import type {AccessibilityOverview} from './accessibility/types';
import type {CulturalOverview} from './cultural/types';
import type {LandmarkOverview} from './landmarks/types';
import type {CoachOverview} from './language/types';
import type {TravelAssistantOverview} from './travelAssistant/types';
import type {AdminActivityLog, AdminAnalytics, AdminReport, AdminReportedComment, AdminUser, ReportPeriod} from './types';

// The tables the admin pages export as PDF (the backend lays them out: POST /admin/export/pdf). Every
// builder returns what is on screen: translated headings and formatted values, so the PDF reads like the page.

export type PdfCell = string | number | null | undefined;

export interface PdfTable {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: PdfCell[][];
  lang: 'vi' | 'en';
}

export const pdfLang = (language: string): 'vi' | 'en' => (language.startsWith('vi') ? 'vi' : 'en');

export const usersTable = (users: AdminUser[], t: TFunction, format: AdminFormat, language: string): PdfTable => ({
  title: t('admin.export.users.title'),
  subtitle: t('admin.export.count', {count: users.length}),
  lang: pdfLang(language),
  columns: [
    'fullname',
    'username',
    'email',
    'phone',
    'role',
    'status',
    'createdAt',
    'lastActiveAt',
    'totalTrips',
    'completedTrips',
    'challengesJoined',
    'points',
  ].map(key => t(`admin.export.users.columns.${key}`)),
  rows: users.map(user => [
    user.fullname,
    user.username,
    user.email,
    user.phone,
    t(roleBadge[user.role].labelKey),
    t(userStatusBadge[user.status].labelKey),
    format.date(user.createdAt),
    user.lastActiveAt ? format.dateTime(user.lastActiveAt) : '',
    user.totalTrips,
    user.completedTrips,
    user.challengesJoined,
    user.experience,
  ]),
});

export const logsTable = (logs: AdminActivityLog[], t: TFunction, format: AdminFormat, language: string): PdfTable => ({
  title: t('admin.export.logs.title'),
  subtitle: t('admin.export.count', {count: logs.length}),
  lang: pdfLang(language),
  columns: ['time', 'actor', 'action', 'target', 'ip', 'level'].map(key => t(`admin.export.logs.columns.${key}`)),
  rows: logs.map(log => [
    format.dateTime(log.at),
    log.actor,
    t(logActionLabel[log.action] ?? log.action),
    log.target,
    log.ip,
    t(`admin.status.${log.level}`, {defaultValue: log.level}),
  ]),
});

export const reportTable = (
  report: AdminReport,
  period: ReportPeriod,
  t: TFunction,
  format: AdminFormat,
  language: string,
): PdfTable => {
  const stats = report.stats;
  const stat = (key: keyof AdminReport['stats'], value: string): PdfCell[] => [
    t('admin.export.report.sections.stats'),
    t(`admin.reports.stats.${key}`),
    value,
    '',
  ];
  return {
    title: t('admin.export.report.title'),
    subtitle: t(`admin.reports.periods.${period}`),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value', 'extra'].map(key => t(`admin.export.report.columns.${key}`)),
    rows: [
      stat('newUsers', format.number(stats.newUsers.value)),
      stat('tripsCreated', format.number(stats.tripsCreated.value)),
      stat('completionRate', format.percent(stats.completionRate.value)),
      stat('avgTripCost', format.currency(stats.avgTripCost.value)),
      stat('postsShared', format.number(stats.postsShared.value)),
      stat('newReviews', format.number(stats.newReviews.value)),
      ...report.tripsCreated.map(point => [
        t('admin.export.report.sections.trips'),
        format.day(point.date),
        format.number(point.value),
        '',
      ]),
      ...report.provinces.map(row => [
        t('admin.export.report.sections.provinces'),
        row.name,
        format.number(row.trips),
        format.currency(row.avgCost),
      ]),
    ],
  };
};

// Reported comments (COMMUNITY-009): one row per comment with its reports and the last moderation entry.
export const commentsTable = (
  comments: AdminReportedComment[],
  t: TFunction,
  format: AdminFormat,
  language: string,
): PdfTable => ({
  title: t('admin.export.comments.title'),
  subtitle: t('admin.export.count', {count: comments.length}),
  lang: pdfLang(language),
  columns: ['reportedAt', 'post', 'author', 'comment', 'reports', 'reasons', 'status', 'lastAction'].map(key =>
    t(`admin.export.comments.columns.${key}`),
  ),
  rows: comments.map(comment => [
    format.dateTime(comment.lastReportedAt),
    comment.postTitle,
    comment.author,
    comment.content,
    comment.reportsCount,
    Object.entries(comment.reasons)
      .map(([reason, count]) => `${t(`admin.moderation.reasons.${reason}`)} (${count})`)
      .join(', '),
    t(comment.hidden ? 'admin.commentModeration.hidden' : 'admin.commentModeration.visible'),
    comment.history[0]
      ? `${t(`admin.commentModeration.actions.${comment.history[0].action}`)} - ${comment.history[0].by} - ${format.dateTime(comment.history[0].at)}`
      : '',
  ]),
});

// Analytics dashboard (ADMIN-005): what the admin sees for the chosen date range (summary with the previous
// period, the four series, the moderation numbers), so the PDF always matches the filter on screen.
export const analyticsTable = (
  data: AdminAnalytics,
  t: TFunction,
  format: AdminFormat,
  language: string,
): PdfTable => {
  const {summary, series, reports, range, previousRange} = data;
  const section = (key: string) => t(`admin.export.analytics.sections.${key}`);
  const change = (delta: number | null) => (delta === null ? t('admin.analytics.noComparison') : format.percent(delta));
  const summaryRow = (key: 'newUsers' | 'trips' | 'posts' | 'reports'): PdfCell[] => [
    section('summary'),
    t(`admin.analytics.stats.${key}`),
    format.number(summary[key].value),
    format.number(summary[key].previous),
    change(summary[key].delta),
  ];
  const points = (key: keyof AdminAnalytics['series']): PdfCell[][] =>
    series[key].map(point => [section(key), format.date(point.date), format.number(point.value), '', '']);
  const counts = (key: string, values: Record<string, number>, label: (value: string) => string): PdfCell[][] =>
    Object.entries(values).map(([value, count]) => [section(key), label(value), format.number(count), '', '']);

  return {
    title: t('admin.export.analytics.title'),
    subtitle: [
      t('admin.analytics.rangeLabel', {from: format.date(range.from), to: format.date(range.to), days: range.days}),
      t('admin.analytics.previousLabel', {from: format.date(previousRange.from), to: format.date(previousRange.to)}),
      t(`admin.analytics.granularity.${range.granularity}`),
    ].join(' · '),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value', 'previous', 'change'].map(key => t(`admin.export.analytics.columns.${key}`)),
    rows: [
      [section('summary'), t('admin.analytics.stats.totalUsers'), format.number(data.totals.users), '', ''],
      summaryRow('newUsers'),
      [
        section('summary'),
        t('admin.analytics.stats.activeUsers'),
        summary.activeUsers.available && summary.activeUsers.value !== null
          ? format.number(summary.activeUsers.value)
          : t('admin.analytics.unavailable'),
        '',
        '',
      ],
      summaryRow('trips'),
      summaryRow('posts'),
      summaryRow('reports'),
      ...points('users'),
      ...points('trips'),
      ...points('posts'),
      ...points('reports'),
      ...counts('status', reports.byStatus, value => t(`admin.status.${value}`)),
      ...counts('reason', reports.byReason, value => t(`admin.moderation.reasons.${value}`)),
      ...counts('type', reports.byType, value => t(`admin.moderation.types.${value}`)),
    ],
  };
};

// Live Travel Copilot (AI-008): the numbers of the page (usage, failures by code, the people who use it most) and
// the rules in force. Counts only, like the page: no conversation content exists here.
export const travelAssistantTable = (
  data: TravelAssistantOverview,
  t: TFunction,
  format: AdminFormat,
  language: string,
): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.travelAssistant.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [
    section('stats'),
    t(`admin.travelAssistant.stats.${key}`),
    value,
  ];
  return {
    title: t('admin.export.travelAssistant.title'),
    subtitle: t('admin.travelAssistant.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.travelAssistant.columns.${key}`)),
    rows: [
      stat('conversations', format.number(stats.conversations)),
      stat('messages', format.number(stats.messages)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('requests', format.number(stats.requests.total)),
      stat('failed', format.number(stats.requests.failed)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [
        section('failures'),
        t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}),
        format.number(row.count),
      ]),
      ...data.topUsers.map(row => [section('topUsers'), row.name, format.number(row.requests)]),
      [section('settings'), t('admin.travelAssistant.settings.enabled'), t(settings.enabled ? 'admin.export.travelAssistant.on' : 'admin.export.travelAssistant.off')],
      [section('settings'), t('admin.travelAssistant.settings.hourlyLimit'), format.number(settings.hourlyLimit)],
      [section('settings'), t('admin.travelAssistant.settings.dailyLimit'), format.number(settings.dailyLimit)],
      [section('settings'), t('admin.travelAssistant.settings.timeoutSeconds'), format.number(settings.timeoutSeconds)],
    ],
  };
};

// AI-009: counts of the disruption assistant (never a description or a trip)
export const disruptionTable = (data: DisruptionOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.disruptions.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.disruptions.stats.${key}`), value];
  return {
    title: t('admin.export.disruptions.title'),
    subtitle: t('admin.disruptions.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.disruptions.columns.${key}`)),
    rows: [
      stat('disruptions', format.number(stats.disruptions)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('requests', format.number(stats.requests.total)),
      stat('analysis', format.number(stats.requests.analysis)),
      stat('options', format.number(stats.requests.options)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.categories.map(row => [section('categories'), t(`disruption.categories.${row.category}`), format.number(row.count)]),
      ...data.statuses.map(row => [section('statuses'), t(`disruption.status.${row.status}`), format.number(row.count)]),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      [section('settings'), t('admin.disruptions.settings.enabled'), t(settings.enabled ? 'admin.export.disruptions.on' : 'admin.export.disruptions.off')],
      [section('settings'), t('admin.disruptions.settings.hourlyLimit'), format.number(settings.hourlyLimit)],
      [section('settings'), t('admin.disruptions.settings.dailyLimit'), format.number(settings.dailyLimit)],
      [section('settings'), t('admin.disruptions.settings.timeoutSeconds'), format.number(settings.timeoutSeconds)],
    ],
  };
};

// AI-010: counts of the food & menu intelligence (never a photo, a dish or a preference)
export const foodTable = (data: FoodOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.food.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.food.stats.${key}`), value];
  const setting = (key: string, value: string): PdfCell[] => [section('settings'), t(`admin.food.settings.${key}`), value];
  return {
    title: t('admin.export.food.title'),
    subtitle: t('admin.food.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.food.columns.${key}`)),
    rows: [
      stat('analyses', format.number(stats.requests.analyses)),
      stat('questions', format.number(stats.requests.questions)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('storedImages', format.number(stats.storedImages)),
      stat('unreadable', format.number(stats.requests.unreadable)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      setting('enabled', t(settings.enabled ? 'admin.export.food.on' : 'admin.export.food.off')),
      setting('preferredModel', settings.preferredModel || t('admin.food.settings.defaultModel')),
      ...(['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'maxImageMb', 'retentionDays'] as const).map(key => setting(key, format.number(settings[key]))),
    ],
  };
};

export const accessibilityTable = (data: AccessibilityOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.accessibility.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.accessibility.stats.${key}`), value];
  const setting = (key: string, value: string): PdfCell[] => [section('settings'), t(`admin.accessibility.settings.${key}`), value];
  const onOff = (on: boolean) => t(on ? 'admin.export.accessibility.on' : 'admin.export.accessibility.off');
  return {
    title: t('admin.export.accessibility.title'),
    subtitle: t('admin.accessibility.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.accessibility.columns.${key}`)),
    rows: [
      stat('requests', format.number(stats.requests.total)),
      stat('destinations', format.number(stats.destinations)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('openDataFailures', format.number(stats.requests.openDataFailures)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      setting('enabled', onOff(settings.enabled)),
      setting('openDataEnabled', onOff(settings.openDataEnabled)),
      setting('preferredModel', settings.preferredModel || t('admin.accessibility.settings.defaultModel')),
      ...(['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'cacheDays'] as const).map(key => setting(key, format.number(settings[key]))),
    ],
  };
};

// AI-012: counts and settings of the cultural guide (never a question or who asked)
export const culturalTable = (data: CulturalOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.cultural.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.cultural.stats.${key}`), value];
  const setting = (key: string, value: string): PdfCell[] => [section('settings'), t(`admin.cultural.settings.${key}`), value];
  const onOff = (on: boolean) => t(on ? 'admin.export.cultural.on' : 'admin.export.cultural.off');
  return {
    title: t('admin.export.cultural.title'),
    subtitle: t('admin.cultural.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.cultural.columns.${key}`)),
    rows: [
      stat('requests', format.number(stats.requests.total)),
      stat('guides', format.number(stats.guides)),
      stat('savedGuides', format.number(stats.savedGuides)),
      stat('questions', format.number(stats.questions)),
      stat('flagged', format.number(stats.flaggedGuides + stats.flaggedAnswers)),
      stat('hidden', format.number(stats.hiddenGuides)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      setting('enabled', onOff(settings.enabled)),
      setting('showUnsourced', onOff(settings.showUnsourced)),
      setting('blockedTerms', settings.blockedTerms.join(', ')),
      setting('preferredModel', settings.preferredModel || t('admin.cultural.settings.defaultModel')),
      ...(['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'cacheDays'] as const).map(key => setting(key, format.number(settings[key]))),
    ],
  };
};

// AI-013: counts and settings of the language coach (never a conversation or who practised)
export const languageCoachTable = (data: CoachOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.languageCoach.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.languageCoach.stats.${key}`), value];
  const setting = (key: string, value: string): PdfCell[] => [section('settings'), t(`admin.languageCoach.settings.${key}`), value];
  return {
    title: t('admin.export.languageCoach.title'),
    subtitle: t('admin.languageCoach.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.languageCoach.columns.${key}`)),
    rows: [
      stat('requests', format.number(stats.requests.total)),
      stat('sessions', format.number(stats.sessions)),
      stat('completedSessions', format.number(stats.completedSessions)),
      stat('answers', format.number(stats.answers)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      setting('enabled', t(settings.enabled ? 'admin.export.languageCoach.on' : 'admin.export.languageCoach.off')),
      setting('targetLanguages', settings.targetLanguages.join(', ')),
      setting('levels', settings.levels.filter(level => level.enabled).map(level => t(`languageCoach.levels.${level.key}`)).join(', ')),
      setting('preferredModel', settings.preferredModel || t('admin.languageCoach.settings.defaultModel')),
      ...(['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'maxTurns'] as const).map(key => setting(key, format.number(settings[key]))),
    ],
  };
};

// AI-014: counts, settings and error codes of landmark recognition (never a photo or who asked)
export const landmarkTable = (data: LandmarkOverview, t: TFunction, format: AdminFormat, language: string): PdfTable => {
  const {stats, settings} = data;
  const section = (key: string) => t(`admin.export.landmarks.sections.${key}`);
  const stat = (key: string, value: string): PdfCell[] => [section('stats'), t(`admin.landmarks.stats.${key}`), value];
  const setting = (key: string, value: string): PdfCell[] => [section('settings'), t(`admin.landmarks.settings.${key}`), value];
  const onOff = (on: boolean) => t(on ? 'admin.export.landmarks.on' : 'admin.export.landmarks.off');
  return {
    title: t('admin.export.landmarks.title'),
    subtitle: t('admin.landmarks.periodDays', {count: data.period.days}),
    lang: pdfLang(language),
    columns: ['section', 'name', 'value'].map(key => t(`admin.export.landmarks.columns.${key}`)),
    rows: [
      stat('analyses', format.number(stats.requests.analyses)),
      stat('questions', format.number(stats.requests.questions)),
      stat('activeUsers', format.number(stats.activeUsers)),
      stat('storedImages', format.number(stats.storedImages)),
      stat('unknown', format.number(stats.requests.unknown)),
      stat('rateLimited', format.number(stats.requests.rateLimited)),
      stat('failureRate', stats.failureRate === null ? '' : format.percent(stats.failureRate)),
      stat('latency', stats.avgLatencyMs === null ? '' : `${(stats.avgLatencyMs / 1000).toFixed(1)} s`),
      ...data.daily.map(point => [section('daily'), format.day(point.date), format.number(point.total)]),
      ...data.failures.map(row => [section('failures'), t(`admin.travelAssistant.codes.${row.code}`, {defaultValue: row.code}), format.number(row.count)]),
      setting('enabled', onOff(settings.enabled)),
      setting('wikipediaEnabled', onOff(settings.wikipediaEnabled)),
      setting('preferredModel', settings.preferredModel || t('admin.landmarks.settings.defaultModel')),
      ...(['hourlyLimit', 'dailyLimit', 'timeoutSeconds', 'maxImageMb', 'retentionDays', 'maxCandidates'] as const).map(key =>
        setting(key, format.number(settings[key])),
      ),
    ],
  };
};
