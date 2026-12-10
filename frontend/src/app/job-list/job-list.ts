import { DatePipe } from '@angular/common';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { ApplicationStatus, JobApplication } from '../models/job-application';
import {
  STATUSES, ago, needsFollowUp, readStored, statusLabel, writeStored,
} from '../job-utils';

export type Tab = 'ALL' | 'STARRED' | ApplicationStatus;
export type SortKey = 'applied' | 'updated' | 'company';

const TABS: readonly Tab[] = ['ALL', 'STARRED', ...STATUSES];
const SORTS: readonly SortKey[] = ['applied', 'updated', 'company'];

/** Tabbed list of applications: one status (or All / Starred) at a time. */
@Component({
  selector: 'app-job-list',
  imports: [DatePipe],
  templateUrl: './job-list.html',
  styleUrl: './job-list.scss',
})
export class JobList {
  /** Already narrowed by the search box. */
  applications = input.required<JobApplication[]>();
  unread = input<Record<string, number>>({});
  selectedId = input<number | null>(null);
  /** True while a search is active, for the empty-state text. */
  filtered = input(false);

  open = output<JobApplication>();
  star = output<JobApplication>();
  statusChange = output<{ app: JobApplication; status: ApplicationStatus }>();

  readonly statuses = STATUSES;
  readonly statusLabel = statusLabel;
  readonly ago = ago;
  readonly needsFollowUp = needsFollowUp;

  tab = signal<Tab>(readStored('jt.tab', TABS, 'ALL'));
  sort = signal<SortKey>(readStored('jt.sort', SORTS, 'applied'));

  constructor() {
    effect(() => writeStored('jt.tab', this.tab()));
    effect(() => writeStored('jt.sort', this.sort()));
  }

  tabs = computed(() => {
    const apps = this.applications();
    return [
      { id: 'ALL' as Tab, label: 'All', count: apps.length },
      { id: 'STARRED' as Tab, label: '★ Starred', count: apps.filter((a) => a.starred).length },
      ...STATUSES.map((s) => ({
        id: s as Tab, label: statusLabel(s), count: apps.filter((a) => a.status === s).length,
      })),
    ];
  });

  rows = computed(() => {
    const t = this.tab();
    const list = this.applications().filter((a) =>
      t === 'ALL' ? true : t === 'STARRED' ? a.starred : a.status === t,
    );
    return [...list].sort(this.comparator(this.sort()));
  });

  emptyText = computed(() => {
    if (this.filtered()) return 'No matches in this tab.';
    const t = this.tab();
    if (t === 'ALL') return 'No applications yet. Click “+ Add application” to start.';
    if (t === 'STARRED') return 'Nothing starred yet. Click ☆ on a job to bookmark it.';
    return `Nothing in ${statusLabel(t)}.`;
  });

  isStatus(t: Tab): t is ApplicationStatus {
    return t !== 'ALL' && t !== 'STARRED';
  }

  setSort(value: string) {
    if ((SORTS as readonly string[]).includes(value)) this.sort.set(value as SortKey);
  }

  onStar(event: Event, a: JobApplication) {
    event.stopPropagation(); // the row itself opens the drawer
    this.star.emit(a);
  }

  onStatus(event: Event, a: JobApplication) {
    const status = (event.target as HTMLSelectElement).value as ApplicationStatus;
    this.statusChange.emit({ app: a, status });
  }

  private comparator(key: SortKey): (a: JobApplication, b: JobApplication) => number {
    switch (key) {
      case 'company':
        return (a, b) => a.company.localeCompare(b.company, undefined, { sensitivity: 'base' });
      case 'updated':
        return (a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
      case 'applied':
      default: {
        // Newest first; jobs without an applied date fall back to when they were added.
        const day = (x: JobApplication) => x.appliedOn ?? x.createdAt?.slice(0, 10) ?? '';
        return (a, b) => day(b).localeCompare(day(a)) || b.id - a.id;
      }
    }
  }
}
