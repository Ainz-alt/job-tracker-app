import { ApplicationStatus, JobApplication } from './models/job-application';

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

export function needsFollowUp(a: JobApplication) {
  return a.status === 'APPLIED' && !!a.appliedOn && daysSince(a.appliedOn) >= FOLLOW_UP_DAYS;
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
