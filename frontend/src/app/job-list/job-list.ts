import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { ApplicationStatus, BulkRequest, JobApplication } from '../models/job-application';
import {
  GHOSTED_DAYS, STATUSES, ago, isGhostCandidate, needsFollowUp, readStored, statusLabel, writeStored,
} from '../job-utils';
import { ConfirmService } from '../services/confirm';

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
  bulk = output<BulkRequest>();

  readonly statuses = STATUSES;
  readonly statusLabel = statusLabel;
  readonly ago = ago;
  readonly needsFollowUp = needsFollowUp;
  readonly ghostedDays = GHOSTED_DAYS;

  private confirm = inject(ConfirmService);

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

  // ---- selection --------------------------------------------------------

  /** Ticked job ids. Only rows in the current tab count, so a hidden job is never acted on. */
  private picked = signal<ReadonlySet<number>>(new Set());
  selectedIds = computed(() => this.rows().filter((a) => this.picked().has(a.id)).map((a) => a.id));
  allSelected = computed(() => this.rows().length > 0 && this.selectedIds().length === this.rows().length);
  ghostCandidates = computed(() => this.rows().filter(isGhostCandidate));

  isPicked(id: number) {
    return this.picked().has(id);
  }

  togglePick(id: number) {
    this.picked.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  toggleAll() {
    this.picked.set(this.allSelected() ? new Set() : new Set(this.rows().map((a) => a.id)));
  }

  selectGhostCandidates() {
    this.picked.set(new Set(this.ghostCandidates().map((a) => a.id)));
  }

  clearSelection() {
    this.picked.set(new Set());
  }

  selectTab(t: Tab) {
    this.tab.set(t);
    this.clearSelection();
  }

  /** The parent does the work. Deleting and ghosting ask first; saying no keeps the selection. */
  async runBulk(action: BulkRequest['action'], status?: ApplicationStatus) {
    const ids = this.selectedIds();
    if (!ids.length) return;
    const jobs = ids.length === 1 ? '1 job' : `${ids.length} jobs`;
    if (action === 'DELETE' && !(await this.confirm.ask({
      title: `Delete ${jobs}?`,
      message: 'They and their status history will be removed. This can\'t be undone.',
      confirmLabel: 'Delete',
      danger: true,
    }))) return;
    if (action === 'GHOSTED' && !(await this.confirm.ask({
      title: `Mark ${jobs} as ghosted?`,
      message: 'They move to Rejected. Stats count them as "no reply" rather than as a rejection.',
      confirmLabel: 'Mark ghosted',
    }))) return;
    this.bulk.emit(status ? { ids, action, status } : { ids, action });
    this.clearSelection();
  }

  onBulkMove(event: Event) {
    const select = event.target as HTMLSelectElement;
    const status = select.value as ApplicationStatus;
    select.value = '';
    if (status) this.runBulk('STATUS', status);
  }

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
