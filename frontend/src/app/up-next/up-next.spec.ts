import { TestBed } from '@angular/core/testing';
import { JobApplication } from '../models/job-application';
import { agenda, fromLocalInput, toLocalInput, toRequest } from '../job-utils';
import { UpNext } from './up-next';

const NOW = new Date(2026, 11, 12, 10, 0); // Sat 12 Dec 2026, 10:00 local

function job(id: number, extra: Partial<JobApplication>): JobApplication {
  return {
    id, company: `Co${id}`, role: 'Dev', status: 'INTERVIEW', starred: false,
    createdAt: '', updatedAt: '', ...extra,
  };
}

const at = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe('agenda', () => {
  it('groups steps and follow-ups into overdue, today and the next 7 days', () => {
    const items = agenda([
      job(1, { nextStep: 'Interview', nextStepAt: at(12, 15) }), // today, later
      job(2, { nextStepAt: at(11, 9) }),                          // yesterday
      job(3, { followUpOn: '2026-12-19' }),                       // day 7
      job(4, { followUpOn: '2026-12-20' }),                       // day 8: too far
      job(5, { followUpOn: '2026-12-12', nextStepAt: at(14, 11) }),
      job(6, { status: 'REJECTED', nextStepAt: at(12, 16) }),     // rejected: skipped
    ], NOW);

    expect(items.map((i) => `${i.app.id}${i.kind[0]}:${i.group}`)).toEqual([
      '2s:overdue', '5f:today', '1s:today', '5s:soon', '3f:soon',
    ]);
  });

  it('round-trips datetime-local values through ISO', () => {
    const iso = fromLocalInput('2026-12-14T15:30')!;
    expect(toLocalInput(iso)).toBe('2026-12-14T15:30');
    expect(fromLocalInput('')).toBeUndefined();
    expect(toLocalInput(null)).toBe('');
  });

  it('builds a full update body with only the changed fields different', () => {
    const body = toRequest(job(1, { notes: 'n', nextStep: 'Call', nextStepAt: at(14) }), {
      nextStep: undefined, nextStepAt: undefined,
    });
    expect(body.notes).toBe('n');
    expect(body.nextStep).toBeUndefined();
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('nextStepAt');
  });
});

describe('UpNext', () => {
  it('lists items under their group and emits open and done', () => {
    const fixture = TestBed.createComponent(UpNext);
    const items = agenda([
      job(1, { nextStep: 'Interview', nextStepAt: at(12, 15) }),
      job(2, { followUpOn: '2026-12-10' }),
    ], NOW);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect([...el.querySelectorAll('h3')].map((h) => h.textContent?.trim())).toEqual(['Overdue', 'Today']);
    expect(el.textContent).toContain('Follow up · Co2');
    expect(el.textContent).toContain('Interview · Co1');

    const opened: number[] = [];
    const done: string[] = [];
    fixture.componentInstance.open.subscribe((a) => opened.push(a.id));
    fixture.componentInstance.done.subscribe((i) => done.push(i.kind));
    (el.querySelector('.what') as HTMLButtonElement).click();
    (el.querySelectorAll('button.ghost')[1] as HTMLButtonElement).click();
    expect(opened).toEqual([2]);
    expect(done).toEqual(['step']);
  });
});
