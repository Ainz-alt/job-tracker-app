import { ApplicationStatus, JobApplication, NewApplication } from './models/job-application';
import { localDate } from './job-utils';

// ---- export -----------------------------------------------------------------

/** Column order of the exported file; import reads these names (and common aliases) back. */
const EXPORT_COLUMNS: { header: string; value: (a: JobApplication) => string | boolean | null | undefined }[] = [
  { header: 'Company', value: (a) => a.company },
  { header: 'Role', value: (a) => a.role },
  { header: 'Status', value: (a) => a.status },
  { header: 'Applied on', value: (a) => a.appliedOn },
  { header: 'Location', value: (a) => a.location },
  { header: 'Salary', value: (a) => a.salaryRange },
  { header: 'Job link', value: (a) => a.jobUrl },
  { header: 'Next step', value: (a) => a.nextStep },
  { header: 'Next step at', value: (a) => a.nextStepAt },
  { header: 'Follow up on', value: (a) => a.followUpOn },
  { header: 'Contact name', value: (a) => a.contactName },
  { header: 'Contact email', value: (a) => a.contactEmail },
  { header: 'Contact phone', value: (a) => a.contactPhone },
  { header: 'Contact profile', value: (a) => a.contactUrl },
  { header: 'Resume', value: (a) => a.resumeVersion },
  { header: 'Starred', value: (a) => (a.starred ? 'yes' : '') },
  { header: 'Notes', value: (a) => a.notes },
  { header: 'Added', value: (a) => a.createdAt },
];

/**
 * A spreadsheet program runs a cell starting with = + - @ as a formula; a quote
 * in front keeps it text. Import strips that quote again.
 */
function cell(v: string | boolean | null | undefined) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV text with a byte-order mark, so Excel reads ₹ and other non-ASCII text correctly. */
export function toCsv(apps: JobApplication[]) {
  const lines = [
    EXPORT_COLUMNS.map((c) => c.header).join(','),
    ...apps.map((a) => EXPORT_COLUMNS.map((c) => cell(c.value(a))).join(',')),
  ];
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// ---- parsing ----------------------------------------------------------------

/** RFC 4180 CSV: quoted fields, "" escapes, line breaks inside quotes. Comma or semicolon separated. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === sep) {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

// ---- rows -> jobs -------------------------------------------------------------

type Field = keyof NewApplication | 'starred';

/** Header names (lower case, letters and digits only) for each field, including other trackers' names. */
const ALIASES: Record<Field, string[]> = {
  company: ['company', 'companyname', 'employer', 'organization', 'organisation'],
  role: ['role', 'position', 'title', 'jobtitle', 'job', 'designation'],
  status: ['status', 'stage'],
  appliedOn: ['appliedon', 'applied', 'dateapplied', 'applieddate', 'applicationdate', 'date'],
  location: ['location', 'city', 'place'],
  salaryRange: ['salary', 'salaryrange', 'ctc', 'pay', 'compensation'],
  jobUrl: ['joblink', 'joburl', 'url', 'link', 'posting', 'postingurl'],
  notes: ['notes', 'note', 'comments', 'comment'],
  nextStep: ['nextstep'],
  nextStepAt: ['nextstepat', 'nextstepdate', 'interviewdate', 'interviewat'],
  followUpOn: ['followupon', 'followup', 'followupdate'],
  contactName: ['contactname', 'contact', 'recruiter', 'recruitername', 'hiringmanager'],
  contactEmail: ['contactemail', 'email', 'recruiteremail'],
  contactPhone: ['contactphone', 'phone', 'recruiterphone', 'mobile'],
  contactUrl: ['contactprofile', 'contacturl', 'profile', 'linkedin', 'recruiterlinkedin'],
  resumeVersion: ['resume', 'resumeversion', 'cv', 'cvversion'],
  starred: ['starred', 'star', 'favorite', 'favourite', 'bookmarked'],
};

/** Longest value each field can hold (database column sizes). */
const MAX: Partial<Record<Field, number>> = {
  company: 150, role: 150, jobUrl: 500, location: 100, salaryRange: 50, nextStep: 200,
  contactName: 200, contactEmail: 320, contactPhone: 50, contactUrl: 500, resumeVersion: 100,
};

/** Checked in order: an outcome ("rejected after interview") wins over the stage it reached. */
const STATUS_WORDS: [ApplicationStatus, RegExp][] = [
  ['REJECTED', /reject|declin|ghost|closed|not selected|no response/],
  ['OFFER', /offer|accepted|hired/],
  ['INTERVIEW', /interview|screen|onsite|round/],
  ['ASSESSMENT', /assess|\btest|assignment|take ?home|\boa\b|coding/],
  ['WISHLIST', /wish|saved|bookmark|interested|to ?apply/],
  ['APPLIED', /appl|submit|sent/],
];

export interface ImportRow {
  /** Line in the file, 1 = header. */
  line: number;
  job: NewApplication;
  starred: boolean;
  /** Same link, or same company and role, as a job already saved or earlier in the file. */
  duplicate: boolean;
  warnings: string[];
}

export interface ImportPreview {
  rows: ImportRow[];
  skipped: { line: number; reason: string }[];
  /** Columns that matched nothing, so the user knows what was ignored. */
  ignoredColumns: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Turn parsed CSV rows into jobs to import, with what was skipped and why. */
export function previewImport(table: string[][], existing: JobApplication[]): ImportPreview {
  const [header = [], ...body] = table;
  const column = new Map<Field, number>();
  const ignoredColumns: string[] = [];
  header.forEach((h, i) => {
    const key = norm(h);
    const field = (Object.keys(ALIASES) as Field[]).find((f) => ALIASES[f].includes(key));
    if (field && !column.has(field)) column.set(field, i);
    else if (h.trim()) ignoredColumns.push(h.trim());
  });

  const result: ImportPreview = { rows: [], skipped: [], ignoredColumns };
  if (!column.has('company') || !column.has('role')) {
    result.skipped.push({ line: 1, reason: 'The first row needs "Company" and "Role" (or "Position") columns.' });
    return result;
  }

  const seenLinks = new Set(existing.map((a) => a.jobUrl?.trim().toLowerCase()).filter(Boolean));
  const seenNames = new Set(existing.map((a) => `${norm(a.company)}|${norm(a.role)}`));

  body.forEach((cells, i) => {
    const line = i + 2;
    const warnings: string[] = [];
    const get = (f: Field) => {
      const idx = column.get(f);
      let v = idx === undefined ? '' : (cells[idx] ?? '').trim();
      if (/^'[=+\-@]/.test(v)) v = v.slice(1); // our own export's formula guard
      const max = MAX[f];
      if (max && v.length > max) {
        warnings.push(`${f} cut to ${max} characters`);
        v = v.slice(0, max);
      }
      return v;
    };

    const company = get('company');
    const role = get('role');
    if (!company || !role) {
      result.skipped.push({ line, reason: !company ? 'no company' : 'no role' });
      return;
    }

    const appliedOn = date(get('appliedOn'), 'applied date', warnings);
    const statusText = get('status');
    let status = statusFrom(statusText);
    if (!status) {
      status = appliedOn ? 'APPLIED' : 'WISHLIST';
      if (statusText) warnings.push(`status "${statusText}" not recognised, used ${status}`);
    }

    let contactEmail = get('contactEmail');
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      warnings.push(`contact email "${contactEmail}" left out`);
      contactEmail = '';
    }

    const job: NewApplication = {
      company,
      role,
      status,
      appliedOn,
      location: get('location') || undefined,
      salaryRange: get('salaryRange') || undefined,
      jobUrl: get('jobUrl') || undefined,
      notes: get('notes') || undefined,
      nextStep: get('nextStep') || undefined,
      nextStepAt: instant(get('nextStepAt'), warnings),
      followUpOn: date(get('followUpOn'), 'follow-up date', warnings),
      contactName: get('contactName') || undefined,
      contactEmail: contactEmail || undefined,
      contactPhone: get('contactPhone') || undefined,
      contactUrl: get('contactUrl') || undefined,
      resumeVersion: get('resumeVersion') || undefined,
    };

    const link = job.jobUrl?.toLowerCase();
    const name = `${norm(company)}|${norm(role)}`;
    const duplicate = (!!link && seenLinks.has(link)) || seenNames.has(name);
    if (link) seenLinks.add(link);
    seenNames.add(name);

    result.rows.push({
      line, job, duplicate, warnings,
      starred: /^(y|yes|true|1|x|★|\*)$/i.test(get('starred')),
    });
  });
  return result;
}

function statusFrom(text: string): ApplicationStatus | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const exact = STATUS_WORDS.find(([s]) => s.toLowerCase() === t);
  return exact?.[0] ?? STATUS_WORDS.find(([, re]) => re.test(t))?.[0];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * yyyy-MM-dd from the formats people type: 2026-12-05, 05/12/2026 (day first, as
 * in India; month first only when the day can't be a month), 5 Dec 2026, Dec 5, 2026.
 */
export function parseDate(v: string): string | undefined {
  v = v.trim();
  if (!v) return undefined;
  let y: number, m: number, d: number;
  let match = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) [y, m, d] = [+match[1], +match[2], +match[3]];
  else if ((match = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) {
    [d, m, y] = [+match[1], +match[2], +match[3]];
    if (m > 12 && d <= 12) [d, m] = [m, d];
    if (y < 100) y += 2000;
  } else if ((match = v.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{4})$/i))) {
    [d, m, y] = [+match[1], MONTHS.indexOf(match[2].toLowerCase()) + 1, +match[3]];
  } else if ((match = v.match(/^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})$/i))) {
    [m, d, y] = [MONTHS.indexOf(match[1].toLowerCase()) + 1, +match[2], +match[3]];
  } else return undefined;
  const dt = new Date(y, m - 1, d);
  if (m < 1 || dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return undefined;
  return localDate(dt);
}

function date(v: string, what: string, warnings: string[]) {
  if (!v) return undefined;
  const parsed = parseDate(v);
  if (!parsed) warnings.push(`${what} "${v}" not understood, left empty`);
  return parsed;
}

/** ISO date-time (as exported), or a plain date taken as 9:00 local time. */
function instant(v: string, warnings: string[]) {
  if (!v) return undefined;
  if (/^\d{4}-\d{2}-\d{2}T/.test(v) && !isNaN(Date.parse(v))) return new Date(v).toISOString();
  const day = parseDate(v);
  if (day) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 9, 0).toISOString();
  }
  warnings.push(`next step time "${v}" not understood, left empty`);
  return undefined;
}
