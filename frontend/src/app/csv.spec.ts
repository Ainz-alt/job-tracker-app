import { JobApplication } from './models/job-application';
import { parseCsv, parseDate, previewImport, toCsv } from './csv';

const job = (extra: Partial<JobApplication>): JobApplication => ({
  id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED', starred: false,
  createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', ...extra,
});

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, line breaks in fields, CRLF and a BOM', () => {
    const text = '﻿Company,Notes\r\n"Acme, Inc","Said ""hi""\nthen left"\r\nGlobex,\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ['Company', 'Notes'],
      ['Acme, Inc', 'Said "hi"\nthen left'],
      ['Globex', ''],
    ]);
  });

  it('reads semicolon-separated files (Excel in some locales)', () => {
    expect(parseCsv('Company;Role\nAcme;Dev, Backend\n')).toEqual([['Company', 'Role'], ['Acme', 'Dev, Backend']]);
  });
});

describe('toCsv', () => {
  it('round-trips through import, keeping every field and the star', () => {
    const original = job({
      company: 'Acme, "Labs"', role: 'Dev', status: 'INTERVIEW', appliedOn: '2026-12-01',
      location: 'Pune', salaryRange: '₹12–15 LPA', jobUrl: 'https://acme.test/1',
      notes: 'line one\nline two', nextStep: 'Panel', nextStepAt: '2026-12-15T09:30:00.000Z',
      followUpOn: '2026-12-20', contactName: 'Priya', contactEmail: 'priya@acme.test',
      contactPhone: '+91 98765 43210', contactUrl: 'linkedin.com/in/priya', resumeVersion: 'Backend v3',
      starred: true,
    });
    const csv = toCsv([original]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain("'+91 98765 43210"); // formula guard

    const { rows, skipped, ignoredColumns } = previewImport(parseCsv(csv), []);
    expect(skipped).toEqual([]);
    expect(ignoredColumns).toEqual(['Added']);
    expect(rows[0].starred).toBe(true);
    expect(rows[0].warnings).toEqual([]);
    expect(rows[0].job).toEqual({
      company: 'Acme, "Labs"', role: 'Dev', status: 'INTERVIEW', appliedOn: '2026-12-01',
      location: 'Pune', salaryRange: '₹12–15 LPA', jobUrl: 'https://acme.test/1',
      notes: 'line one\nline two', nextStep: 'Panel', nextStepAt: '2026-12-15T09:30:00.000Z',
      followUpOn: '2026-12-20', contactName: 'Priya', contactEmail: 'priya@acme.test',
      contactPhone: '+91 98765 43210', contactUrl: 'linkedin.com/in/priya', resumeVersion: 'Backend v3',
    });
  });

  it('keeps a cell starting with = from running as a formula', () => {
    expect(toCsv([job({ notes: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('previewImport', () => {
  it('maps other trackers\' column names, statuses and date formats', () => {
    const table = parseCsv([
      'Company Name,Position,Stage,Date Applied,Link,Recruiter,Favourite,Extra',
      'Acme,Backend Dev,Interviewing,05/12/2026,https://a.test,Priya,yes,x',
      'Globex,SRE,Rejected after interview,12/25/2026,,,,',
      'Hooli,Data Eng,,5 Dec 2026,,,,',
      'Initech,QA,Maybe later,,,,,',
    ].join('\n'));
    const { rows, ignoredColumns } = previewImport(table, []);

    expect(ignoredColumns).toEqual(['Extra']);
    expect(rows.map((r) => [r.job.company, r.job.status, r.job.appliedOn])).toEqual([
      ['Acme', 'INTERVIEW', '2026-12-05'],   // day first
      ['Globex', 'REJECTED', '2026-12-25'],  // 25 can't be a month: month first
      ['Hooli', 'APPLIED', '2026-12-05'],    // no status but applied
      ['Initech', 'WISHLIST', undefined],    // unknown status, not applied
    ]);
    expect(rows[0].job.contactName).toBe('Priya');
    expect(rows[0].starred).toBe(true);
    expect(rows[3].warnings).toEqual(['status "Maybe later" not recognised, used WISHLIST']);
  });

  it('skips rows without company or role, flags duplicates, and warns about bad values', () => {
    const table = parseCsv([
      'Company,Role,Job link,Applied on,Contact email',
      'Acme,Dev,https://acme.test/1,,',         // same link as an existing job
      ',Dev,,,',                                 // no company
      'Globex,SRE,,31/02/2026,not-an-email',    // bad date and email
      'globex,sre,,,',                           // same as the line above
    ].join('\n'));
    const existing = [job({ company: 'Other', role: 'X', jobUrl: 'https://ACME.test/1' })];
    const { rows, skipped } = previewImport(table, existing);

    expect(skipped).toEqual([{ line: 3, reason: 'no company' }]);
    expect(rows.map((r) => r.duplicate)).toEqual([true, false, true]);
    expect(rows[1].job.appliedOn).toBeUndefined();
    expect(rows[1].job.contactEmail).toBeUndefined();
    expect(rows[1].warnings).toEqual([
      'applied date "31/02/2026" not understood, left empty',
      'contact email "not-an-email" left out',
    ]);
  });

  it('explains when the file has no company/role columns', () => {
    const { rows, skipped } = previewImport(parseCsv('Name,Value\na,b'), []);
    expect(rows).toEqual([]);
    expect(skipped[0].reason).toContain('"Company" and "Role"');
  });

  it('cuts values longer than the database allows', () => {
    const { rows } = previewImport(parseCsv(`Company,Role\n${'A'.repeat(200)},Dev`), []);
    expect(rows[0].job.company.length).toBe(150);
    expect(rows[0].warnings).toEqual(['company cut to 150 characters']);
  });
});

describe('parseDate', () => {
  it.each([
    ['2026-12-05', '2026-12-05'],
    ['2026-12-05T10:00:00Z', '2026-12-05'],
    ['5/12/26', '2026-12-05'],
    ['05.12.2026', '2026-12-05'],
    ['Dec 5, 2026', '2026-12-05'],
    ['5-Dec-2026', '2026-12-05'],
    ['31/02/2026', undefined],
    ['soon', undefined],
  ])('%s', (input, expected) => expect(parseDate(input)).toBe(expected));
});
