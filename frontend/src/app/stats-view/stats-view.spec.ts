import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StatsView, niceTicks } from './stats-view';
import { Stats } from '../models/job-application';

describe('niceTicks', () => {
  it('uses whole steps for small counts', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
  });

  it('rounds larger maxima up to a clean top', () => {
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(23)).toEqual([0, 10, 20, 30]);
  });
});

describe('StatsView', () => {
  const weekly = Array.from({ length: 12 }, (_, i) => ({
    weekStart: `2026-${String(9 + Math.floor(i / 4)).padStart(2, '0')}-0${1 + (i % 4)}`,
    count: i === 10 ? 6 : i === 11 ? 2 : 0,
  }));
  const sample: Stats = {
    total: 12, wishlist: 2, applied: 10, inProgress: 5, responded: 4, responseRate: 0.4,
    avgDaysToResponse: 6.5, interviews: 3, offers: 1, ghosted: 2,
    funnel: [
      { status: 'APPLIED', count: 10 }, { status: 'ASSESSMENT', count: 0 },
      { status: 'INTERVIEW', count: 3 }, { status: 'OFFER', count: 1 },
    ],
    weekly,
    byResume: [],
  };

  function render(data: Stats) {
    TestBed.configureTestingModule({
      imports: [StatsView],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(StatsView);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/api/stats')).flush(data);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows tiles, a funnel with tip values and selective week labels', () => {
    const { el } = render(sample);
    const tiles = el.querySelector('.kpis')!.textContent!;
    expect(tiles).toContain('40%');
    expect(tiles).toContain('4 of 10 heard back');
    expect(tiles).toContain('6.5');

    const values = [...el.querySelectorAll('.bar-value')].map((v) => v.textContent!.trim());
    expect(values).toEqual(['10', '0', '3', '1']);
    expect(el.querySelectorAll('.bar.zero').length).toBe(1); // zero draws no bar

    // Only the busiest (6) and latest (2) weeks carry a direct label.
    const labels = [...el.querySelectorAll('.col-value')].map((v) => v.textContent!.trim());
    expect(labels.sort()).toEqual(['2', '6']);

    // Every value is reachable without hovering: data tables.
    expect(el.querySelectorAll('details table').length).toBe(2);
  });

  it('shows the same tooltip on keyboard focus as on hover', () => {
    const { fixture, el } = render(sample);
    const row = el.querySelectorAll<HTMLElement>('.bar-row')[2]; // Interview
    expect(row.getAttribute('tabindex')).toBe('0');

    row.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const tip = row.querySelector('.tooltip')!;
    expect(tip.querySelector('strong')!.textContent).toBe('3'); // value leads
    expect(tip.textContent).toContain('30% of applied');

    row.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(row.querySelector('.tooltip')).toBeNull();
  });

  it('lists replies per resume version only when versions were noted', () => {
    expect(render(sample).el.querySelector('.resume-table')).toBeNull();
    TestBed.resetTestingModule();

    const { el } = render({ ...sample, byResume: [
      { version: 'Backend v3', applied: 4, responded: 3 },
      { version: 'Fullstack', applied: 2, responded: 0 },
    ] });
    const rows = [...el.querySelectorAll('.resume-table tbody tr')]
      .map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent!.trim()));
    expect(rows).toEqual([['Backend v3', '4', '3', '75%'], ['Fullstack', '2', '0', '0%']]);
  });

  it('has an empty state with no data', () => {
    const { el } = render({ ...sample, total: 0, applied: 0 });
    expect(el.textContent).toContain('No applications yet');
  });
});
