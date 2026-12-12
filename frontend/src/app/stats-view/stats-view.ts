import { DatePipe, PercentPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApplicationApi } from '../services/application-api';
import { Stats } from '../models/job-application';
import { statusLabel } from '../job-utils';

/** Round a maximum up to a clean axis top with 2-5 ticks. */
export function niceTicks(max: number): number[] {
  if (max <= 5) return Array.from({ length: Math.max(max, 1) + 1 }, (_, i) => i);
  const rough = max / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= rough)!;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

/** Dashboard: headline numbers, how far jobs got, and applications per week. */
@Component({
  selector: 'app-stats-view',
  imports: [DatePipe, PercentPipe],
  templateUrl: './stats-view.html',
  styleUrl: './stats-view.scss',
})
export class StatsView implements OnInit {
  private api = inject(ApplicationApi);

  stats = signal<Stats | null>(null);
  error = signal('');
  readonly statusLabel = statusLabel;

  /** Index of the hovered/focused mark, for the tooltip. */
  hoverStage = signal<number | null>(null);
  hoverWeek = signal<number | null>(null);

  funnelMax = computed(() => Math.max(1, ...(this.stats()?.funnel.map((s) => s.count) ?? [1])));

  weekTicks = computed(() => niceTicks(Math.max(0, ...(this.stats()?.weekly.map((w) => w.count) ?? [0]))));
  weekTop = computed(() => this.weekTicks()[this.weekTicks().length - 1]);

  /** Direct labels only on the latest week and the busiest week (selective, not every bar). */
  labelledWeeks = computed(() => {
    const w = this.stats()?.weekly ?? [];
    if (!w.length) return new Set<number>();
    const peak = w.reduce((best, x, i) => (x.count > w[best].count ? i : best), 0);
    return new Set([w.length - 1, peak]);
  });

  ngOnInit() {
    this.api.stats().subscribe({
      next: (s) => this.stats.set(s),
      error: () => this.error.set('Could not load stats.'),
    });
  }

  /** Share of applied jobs that reached a stage, for tooltips and the table. */
  shareOfApplied(count: number) {
    const applied = this.stats()?.applied ?? 0;
    return applied ? count / applied : 0;
  }

  /** Show every third week label (plus the last) so dates never collide. */
  showWeekLabel(i: number, total: number) {
    return i === total - 1 || (total - 1 - i) % 3 === 0;
  }
}
