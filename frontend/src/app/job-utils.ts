import { ApplicationStatus, JobApplication, NewApplication } from './models/job-application';

export const STATUSES: ApplicationStatus[] = [
  'WISHLIST', 'APPLIED', 'ASSESSMENT', 'INTERVIEW', 'OFFER', 'REJECTED',
];

/** Days in APPLIED after which a job suggests following up. */
export const FOLLOW_UP_DAYS = 14;

/** "WISHLIST" -> "Wishlist" */
export function statusLabel(s: ApplicationStatus) {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

/** Whole days since a yyyy-MM-dd date, in local time. */
export function daysSince(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const then = new Date(y, m - 1, d).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - then) / 86_400_000));
}

export function ago(date: string) {
  const n = daysSince(date);
  return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n}d ago`;
}

/** Days in APPLIED with no answer after which a job counts as ghosted. */
export const GHOSTED_DAYS = 30;

/** Still in Applied a month after applying (or adding, without a date). */
export function isGhostCandidate(a: JobApplication) {
  const since = a.appliedOn ?? a.createdAt?.slice(0, 10);
  return a.status === 'APPLIED' && !!since && daysSince(since) >= GHOSTED_DAYS;
}

export function needsFollowUp(a: JobApplication) {
  // A follow-up date set by hand replaces the automatic nudge.
  return !a.followUpOn && a.status === 'APPLIED' && !!a.appliedOn && daysSince(a.appliedOn) >= FOLLOW_UP_DAYS;
}

/** Links typed without a scheme would otherwise open relative to this app. */
export function jobHref(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

/** localStorage read that falls back when missing, invalid, or unavailable. */
export function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode / storage disabled: preference just isn't remembered
  }
}

// ---- next steps & follow-ups ----------------------------------------------

/** How far ahead "Up next" looks. */
export const AGENDA_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');

/** yyyy-MM-dd of a Date in local time. */
export function localDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** ISO instant -> value for <input type="datetime-local">, in local time. */
export function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value (local time) -> ISO instant. */
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : undefined;
}

export interface AgendaItem {
  app: JobApplication;
  kind: 'step' | 'followup';
  /** Step time, or local midnight of the follow-up date. */
  at: Date;
  group: 'overdue' | 'today' | 'soon';
}

/**
 * Next steps and follow-ups that are past, today, or within AGENDA_DAYS.
 * A step whose time has passed stays "overdue" until it is marked done or
 * rescheduled, so nothing slips by unnoticed. Rejected jobs are left out.
 */
export function agenda(apps: JobApplication[], now = new Date()): AgendaItem[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const horizon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + AGENDA_DAYS + 1);

  const group = (at: Date): AgendaItem['group'] | null =>
    at < today ? 'overdue' : at < tomorrow ? 'today' : at < horizon ? 'soon' : null;

  const items: AgendaItem[] = [];
  for (const app of apps) {
    if (app.status === 'REJECTED') continue;
    if (app.nextStepAt) {
      const at = new Date(app.nextStepAt);
      const g = group(at);
      if (g) items.push({ app, kind: 'step', at, group: g });
    }
    if (app.followUpOn) {
      const [y, m, d] = app.followUpOn.split('-').map(Number);
      const at = new Date(y, m - 1, d);
      const g = group(at);
      if (g) items.push({ app, kind: 'followup', at, group: g });
    }
  }
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Body for PUT /applications/{id}: the job as it is, with some fields changed. */
export function toRequest(a: JobApplication, changes: Partial<NewApplication> = {}): NewApplication {
  const opt = (v: string | null | undefined) => v ?? undefined;
  return {
    company: a.company,
    role: a.role,
    status: a.status,
    jobUrl: opt(a.jobUrl),
    location: opt(a.location),
    salaryRange: opt(a.salaryRange),
    appliedOn: opt(a.appliedOn),
    notes: opt(a.notes),
    nextStep: opt(a.nextStep),
    nextStepAt: opt(a.nextStepAt),
    followUpOn: opt(a.followUpOn),
    contactName: opt(a.contactName),
    contactEmail: opt(a.contactEmail),
    contactPhone: opt(a.contactPhone),
    contactUrl: opt(a.contactUrl),
    resumeVersion: opt(a.resumeVersion),
    ...changes,
  };
}
