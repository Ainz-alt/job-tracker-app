import { DatePipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { interval } from 'rxjs';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { ApplicationApi } from './services/application-api';
import {
  ApplicationStatus, BulkRequest, DetectedApplication, EmailReply, EmailStatus, JobApplication,
  StatusHistoryEntry,
} from './models/job-application';
import { JobList } from './job-list/job-list';
import { StatsView } from './stats-view/stats-view';
import { UpNext } from './up-next/up-next';
import { Overlays } from './overlays/overlays';
import { ShortcutsHelp } from './shortcuts-help/shortcuts-help';
import { shortcutFor } from './shortcuts';
import { ImportDialog } from './import-dialog/import-dialog';
import { SignIn } from './sign-in/sign-in';
import { AccountMenu } from './account-menu/account-menu';
import { AuthService } from './services/auth';
import { ImportPreview, ImportRow, parseCsv, previewImport, toCsv } from './csv';
import { ConfirmService } from './services/confirm';
import { ToastService } from './services/toast';
import { SAVE_PARAMS, bookmarkletHref, readSavedJob } from './save-job';
import {
  AgendaItem, STATUSES, agenda, ago, daysSince, fromLocalInput, jobHref, needsFollowUp,
  localDate, readStored, statusLabel, toLocalInput, toRequest, writeStored,
} from './job-utils';

type View = 'tabs' | 'board' | 'stats';
const VIEWS: readonly View[] = ['tabs', 'board', 'stats'];

@Component({
  selector: 'app-root',
  imports: [FormsModule, DragDropModule, DatePipe, JobList, StatsView, UpNext, Overlays, ShortcutsHelp, ImportDialog, SignIn, AccountMenu],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown)': 'onKey($event)',
  },
})
export class App implements OnInit {
  private api = inject(ApplicationApi);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  readonly auth = inject(AuthService);

  /** /api/me failed for a reason other than "not signed in" (server down). */
  bootFailed = signal(false);

  readonly statuses = STATUSES;
  readonly statusLabel = statusLabel;
  readonly daysSince = daysSince;
  readonly ago = ago;
  readonly needsFollowUp = needsFollowUp;
  readonly jobHref = jobHref;

  applications = signal<JobApplication[]>([]);
  error = signal('');
  query = signal('');

  /** Tabbed list (default), drag-and-drop board, or stats; remembered between visits. */
  view = signal<View>(readStored('jt.view', VIEWS, 'tabs'));

  /** CSV import: the parsed file waiting for the user's go-ahead. */
  importPreview = signal<ImportPreview | null>(null);
  importFileName = signal('');
  importing = signal(false);
  private fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  /** "?" pop-up listing the keyboard shortcuts. */
  shortcutsOpen = signal(false);
  private searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  /** Side drawer: job details, or the add/edit form. */
  drawer = signal<'closed' | 'details' | 'form'>('closed');
  selectedId = signal<number | null>(null);
  selected = computed(() => this.applications().find((a) => a.id === this.selectedId()) ?? null);
  editingId = signal<number | null>(null);
  history = signal<StatusHistoryEntry[]>([]);
  replies = signal<EmailReply[]>([]);

  emailStatus = signal<EmailStatus | null>(null);
  unread = signal<Record<string, number>>({});
  checkingEmail = signal(false);
  readonly gmailConnectUrl = this.api.gmailConnectUrl;

  /** Drag-to-bookmarks "Save job" link; Angular would otherwise block a javascript: URL. */
  readonly bookmarklet = inject(DomSanitizer).bypassSecurityTrustUrl(
    bookmarkletHref(window.location.origin),
  );

  /** Found in "you applied" emails; fields are edited in place before Add. */
  detected = signal<DetectedApplication[]>([]);

  /** Set while a card is being dragged, so the drop does not also count as a click. */
  private dragging = false;

  constructor() {
    // The backend checks Gmail on its own schedule; keep badges fresh without reloading.
    interval(60_000).pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.auth.state() !== 'in') return;
      this.loadEmailState();
      this.now.set(new Date());
    });
    effect(() => writeStored('jt.view', this.view()));
  }

  visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.applications();
    return this.applications().filter((a) =>
      [a.company, a.role, a.location, a.notes, a.contactName, a.resumeVersion].some((f) => f?.toLowerCase().includes(q)),
    );
  });

  shownCount = computed(() => this.visible().length);

  columns = computed(() =>
    this.statuses.map((s) => ({
      status: s,
      items: this.visible().filter((a) => a.status === s),
    })),
  );

  /** Recomputed with the list; the clock tick keeps "Today" right past midnight. */
  private now = signal(new Date());
  upNext = computed(() => agenda(this.applications(), this.now()));

  /** Resume versions used so far, offered as suggestions in the form. */
  resumeVersions = computed(() =>
    [...new Set(this.applications().map((a) => a.resumeVersion?.trim()).filter((v): v is string => !!v))]
      .sort((a, b) => a.localeCompare(b)),
  );

  form = this.emptyForm();

  ngOnInit() {
    this.start();
  }

  /** Who is signed in? Then load their data; signed out shows the sign-in page. */
  start() {
    this.bootFailed.set(false);
    this.auth.load().subscribe({
      next: (signedIn) => {
        if (signedIn) this.loadAll();
      },
      error: () => this.bootFailed.set(true),
    });
  }

  private loadAll() {
    this.api.list().subscribe({
      next: (data) => {
        this.applications.set(data);
        this.openSavedJob();
      },
      error: () => {
        this.toast.error('Could not load applications. Is the backend running?');
        this.openSavedJob();
      },
    });
    this.loadEmailState();
    this.showOAuthResult();
  }

  // ---- card helpers -------------------------------------------------------

  unreadFor(a: JobApplication) {
    return this.unread()[a.id] ?? 0;
  }

  /** Optimistic: flip the star now, put it back if the server says no. */
  toggleStar(a: JobApplication) {
    const starred = !a.starred;
    this.patch(a.id, { starred });
    this.api.setStarred(a.id, starred).subscribe({
      next: () => this.toast.show(starred ? `Starred ${a.company}.` : `Removed the star from ${a.company}.`),
      error: () => {
        this.patch(a.id, { starred: !starred });
        this.toast.error('Could not update the star.');
      },
    });
  }

  // ---- drawer -------------------------------------------------------------

  openAdd() {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.error.set('');
    this.drawer.set('form');
  }

  openDetails(a: JobApplication) {
    if (this.dragging) return;
    this.selectedId.set(a.id);
    this.history.set([]);
    this.replies.set([]);
    this.error.set('');
    this.drawer.set('details');
    this.loadHistory(a.id);
    this.loadReplies(a.id);
  }

  startEdit(a: JobApplication) {
    this.editingId.set(a.id);
    this.form = {
      company: a.company,
      role: a.role,
      status: a.status,
      jobUrl: a.jobUrl ?? '',
      location: a.location ?? '',
      salaryRange: a.salaryRange ?? '',
      appliedOn: a.appliedOn ?? '',
      notes: a.notes ?? '',
      nextStep: a.nextStep ?? '',
      nextStepAt: toLocalInput(a.nextStepAt),
      followUpOn: a.followUpOn ?? '',
      contactName: a.contactName ?? '',
      contactEmail: a.contactEmail ?? '',
      contactPhone: a.contactPhone ?? '',
      contactUrl: a.contactUrl ?? '',
      resumeVersion: a.resumeVersion ?? '',
    };
    this.error.set('');
    this.drawer.set('form');
  }

  /** Cancel an edit back to its details; cancel an add closes the drawer. */
  cancelForm() {
    const id = this.editingId();
    this.editingId.set(null);
    this.form = this.emptyForm();
    if (id) this.drawer.set('details');
    else this.closeDrawer();
  }

  onEscape() {
    if (this.confirm.pending() || this.shortcutsOpen() || this.importPreview()) return; // Escape closes the pop-up only
    if (this.drawer() === 'form') this.cancelForm();
    else this.closeDrawer();
  }

  closeDrawer() {
    this.drawer.set('closed');
    this.selectedId.set(null);
    this.editingId.set(null);
    this.history.set([]);
    this.replies.set([]);
  }

  /** Single-key shortcuts; see shortcuts.ts. Off in the form so a stray key can't lose typing. */
  onKey(e: KeyboardEvent) {
    if (this.auth.state() !== 'in') return;
    if (this.confirm.pending() || this.shortcutsOpen() || this.importPreview() || this.drawer() === 'form') return;
    const action = shortcutFor(e);
    if (!action) return;
    const open = this.drawer() === 'details' ? this.selected() : null;
    switch (action) {
      case 'new': this.openAdd(); break;
      case 'search': {
        this.closeDrawer();
        const box = this.searchBox()?.nativeElement;
        box?.focus();
        box?.select();
        break;
      }
      case 'star': if (!open) return; this.toggleStar(open); break;
      case 'edit': if (!open) return; this.startEdit(open); break;
      case 'view-tabs': this.view.set('tabs'); break;
      case 'view-board': this.view.set('board'); break;
      case 'view-stats': this.view.set('stats'); break;
      case 'help': this.shortcutsOpen.set(true); break;
    }
    e.preventDefault(); // e.g. keep "/" out of the search box it just focused
  }

  // ---- create / update / delete -------------------------------------------

  save() {
    const f = this.form;
    if (!f.company.trim() || !f.role.trim()) {
      this.error.set('Company and role are required.');
      return;
    }
    const email = f.contactEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.error.set('The contact email does not look right.');
      return;
    }
    this.error.set('');

    const body = {
      company: f.company.trim(),
      role: f.role.trim(),
      status: f.status,
      jobUrl: f.jobUrl.trim() || undefined,
      location: f.location.trim() || undefined,
      salaryRange: f.salaryRange.trim() || undefined,
      appliedOn: f.appliedOn || undefined,
      notes: f.notes.trim() || undefined,
      nextStep: f.nextStep.trim() || undefined,
      nextStepAt: fromLocalInput(f.nextStepAt),
      followUpOn: f.followUpOn || undefined,
      contactName: f.contactName.trim() || undefined,
      contactEmail: f.contactEmail.trim() || undefined,
      contactPhone: f.contactPhone.trim() || undefined,
      contactUrl: f.contactUrl.trim() || undefined,
      resumeVersion: f.resumeVersion.trim() || undefined,
    };

    const id = this.editingId();
    const request$ = id ? this.api.update(id, body) : this.api.create(body);

    request$.subscribe({
      next: (saved) => {
        if (id) {
          this.applications.update((list) => list.map((a) => (a.id === id ? saved : a)));
          this.editingId.set(null);
          this.drawer.set('details');
          this.loadHistory(id);
          this.toast.show(`Saved changes to ${saved.company}.`);
        } else {
          this.applications.update((list) => [...list, saved]);
          this.closeDrawer();
          this.toast.show(`Added ${saved.company}.`);
        }
        this.form = this.emptyForm();
      },
      error: () => this.error.set('Could not save the application.'),
    });
  }

  async remove(a: JobApplication) {
    const ok = await this.confirm.ask({
      title: `Delete ${a.company}?`,
      message: `${a.role} and its status history will be removed. This can't be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    this.api.delete(a.id).subscribe({
      next: () => {
        this.toast.show(`Deleted ${a.company}.`);
        this.applications.update((list) => list.filter((x) => x.id !== a.id));
        if (this.selectedId() === a.id || this.editingId() === a.id) this.closeDrawer();
      },
      error: () => this.toast.error('Could not delete the application.'),
    });
  }

  /** From the drawer's status picker or a drag between columns. */
  changeStatus(app: JobApplication, status: ApplicationStatus) {
    if (app.status === status) return;
    const previous = app.status;
    this.setStatus(app.id, status);
    this.api.updateStatus(app.id, status).subscribe({
      next: () => {
        this.toast.show(`Moved ${app.company} to ${statusLabel(status)}.`);
        if (this.selectedId() === app.id) this.loadHistory(app.id);
      },
      error: () => {
        this.setStatus(app.id, previous);
        this.toast.error('Could not update status.');
      },
    });
  }

  dragStarted() {
    this.dragging = true;
  }

  dragEnded() {
    // The click that ends a drag fires after this; ignore it, then re-enable clicks.
    setTimeout(() => (this.dragging = false));
  }

  drop(event: CdkDragDrop<ApplicationStatus>) {
    this.changeStatus(event.item.data as JobApplication, event.container.data);
  }

  /** From the list's selection toolbar (which has already asked before deleting or ghosting). */
  runBulk(req: BulkRequest) {
    const n = req.ids.length;
    const jobs = n === 1 ? '1 job' : `${n} jobs`;
    this.api.bulk(req).subscribe({
      next: (updated) => {
        if (req.action === 'DELETE') {
          const gone = new Set(req.ids);
          this.applications.update((list) => list.filter((a) => !gone.has(a.id)));
          if (gone.has(this.selectedId() ?? -1)) this.closeDrawer();
          this.toast.show(`Deleted ${jobs}.`);
          return;
        }
        const byId = new Map(updated.map((a) => [a.id, a]));
        this.applications.update((list) => list.map((a) => byId.get(a.id) ?? a));
        const open = this.selectedId();
        if (open && byId.has(open)) this.loadHistory(open);
        this.toast.show(
          req.action === 'STATUS' ? `Moved ${jobs} to ${statusLabel(req.status!)}.`
            : req.action === 'GHOSTED' ? `Moved ${jobs} to Rejected as ghosted.`
              : req.action === 'STAR' ? `Starred ${jobs}.`
                : `Removed the star from ${jobs}.`,
        );
      },
      error: () => this.toast.error('Could not update the selected jobs.'),
    });
  }

  /** "Done" in Up next: clear that step or reminder, keep everything else. */
  markDone(item: AgendaItem) {
    const a = item.app;
    const changes = item.kind === 'step'
      ? { nextStep: undefined, nextStepAt: undefined }
      : { followUpOn: undefined };
    this.api.update(a.id, toRequest(a, changes)).subscribe({
      next: (saved) => {
        this.applications.update((list) => list.map((x) => (x.id === a.id ? saved : x)));
        const what = item.kind === 'step' ? a.nextStep || 'Next step' : 'Follow-up';
        this.toast.show(`${what} for ${a.company} marked done.`);
      },
      error: () => this.toast.error('Could not update the application.'),
    });
  }

  // ---- CSV -----------------------------------------------------------------

  exportCsv() {
    const apps = this.applications();
    if (!apps.length) {
      this.toast.show('Nothing to export yet.', 'info');
      return;
    }
    const url = URL.createObjectURL(new Blob([toCsv(apps)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `job-tracker-${localDate(new Date())}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
    this.toast.show(`Exported ${apps.length} ${apps.length === 1 ? 'job' : 'jobs'}.`);
  }

  pickImportFile() {
    this.fileInput()?.nativeElement.click();
  }

  async onImportFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // picking the same file again should still fire
    if (!file) return;
    if (file.size > 5_000_000) {
      this.toast.error('That file is over 5 MB, too big for a job list.');
      return;
    }
    try {
      this.importFileName.set(file.name);
      this.importPreview.set(previewImport(parseCsv(await file.text()), this.applications()));
    } catch {
      this.toast.error('Could not read that file.');
    }
  }

  runImport(rows: ImportRow[]) {
    this.importing.set(true);
    this.api.importJobs(rows.map((r) => ({ job: r.job, starred: r.starred }))).subscribe({
      next: (created) => {
        this.applications.update((list) => [...list, ...created]);
        this.importing.set(false);
        this.importPreview.set(null);
        this.toast.show(`Imported ${created.length} ${created.length === 1 ? 'job' : 'jobs'}.`);
      },
      error: () => {
        this.importing.set(false);
        this.toast.error('Import failed. Nothing was saved.');
      },
    });
  }

  // ---- email --------------------------------------------------------------

  checkEmail() {
    this.checkingEmail.set(true);
    this.api.checkEmail().subscribe({
      next: ({ replies, applications }) => {
        this.checkingEmail.set(false);
        const parts = [];
        if (replies) parts.push(`${replies} new ${replies === 1 ? 'reply' : 'replies'}`);
        if (applications) {
          parts.push(`${applications} new ${applications === 1 ? 'application' : 'applications'} to review`);
        }
        this.toast.show(parts.length ? `Found ${parts.join(' and ')}.` : 'Nothing new in your email.', 'info');
        this.loadEmailState();
        const open = this.selectedId();
        if (open) this.loadReplies(open);
      },
      error: (e) => {
        this.checkingEmail.set(false);
        this.toast.error(e?.error?.message ?? 'Could not check email.');
        this.loadEmailState();
      },
    });
  }

  /** Company already on the board: the user may have added it by hand. */
  isDuplicate(d: DetectedApplication) {
    const c = d.company?.trim().toLowerCase();
    return !!c && this.applications().some((a) => a.company.trim().toLowerCase() === c);
  }

  addDetected(d: DetectedApplication) {
    const company = d.company?.trim() ?? '';
    const role = d.role?.trim() ?? '';
    if (!company || !role) {
      this.toast.error('Fill in company and role before adding.');
      return;
    }
    this.api.addDetected(d.id, { company, role, appliedOn: d.appliedOn || undefined }).subscribe({
      next: (created) => {
        this.applications.update((list) => [...list, created]);
        this.detected.update((list) => list.filter((x) => x.id !== d.id));
        this.toast.show(`Added ${created.company} from your email.`);
      },
      error: () => this.toast.error('Could not add the application.'),
    });
  }

  dismissDetected(d: DetectedApplication) {
    this.api.dismissDetected(d.id).subscribe({
      next: () => {
        this.detected.update((list) => list.filter((x) => x.id !== d.id));
        this.toast.show('Suggestion dismissed.', 'info');
      },
      error: () => this.toast.error('Could not dismiss the suggestion.'),
    });
  }

  // ---- loading ------------------------------------------------------------

  private loadHistory(id: number) {
    this.api.history(id).subscribe({
      next: (entries) => this.history.set(entries),
      error: () => this.toast.error('Could not load history.'),
    });
  }

  private loadReplies(id: number) {
    this.api.replies(id).subscribe({
      next: (list) => {
        this.replies.set(list);
        if (list.some((r) => !r.seen)) {
          this.api.markRepliesSeen(id).subscribe(() =>
            this.unread.update(({ [id]: _, ...rest }) => rest),
          );
        }
      },
      error: () => this.toast.error('Could not load email replies.'),
    });
  }

  private loadEmailState() {
    this.api.emailStatus().subscribe({
      next: (s) => this.emailStatus.set(s),
      error: () => this.emailStatus.set(null),
    });
    this.api.unreadReplies().subscribe({
      next: (u) => this.unread.set(u),
      error: () => {},
    });
    this.api.detected().subscribe({
      // Keep existing objects so edits in progress survive the 60s refresh.
      next: (list) => this.detected.update((cur) => {
        const byId = new Map(cur.map((d) => [d.id, d]));
        return list.map((d) => byId.get(d.id) ?? d);
      }),
      error: () => {},
    });
  }

  /** Opened by the "Save job" bookmark: pre-fill Add, or show the job if it is already here. */
  private openSavedJob() {
    const url = new URL(window.location.href);
    // Opened while signed out: the link was kept through the trip to Google.
    const pending = this.auth.takePendingSave();
    const saved = readSavedJob(url.searchParams) ?? (pending && readSavedJob(pending));
    if (!saved) return;
    SAVE_PARAMS.forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, '', url.pathname + url.search);

    const existing = saved.jobUrl ? this.applications().find((a) => a.jobUrl === saved.jobUrl) : undefined;
    if (existing) {
      this.openDetails(existing);
      this.toast.show(`You already saved this job (${existing.company}).`, 'info');
      return;
    }
    this.openAdd();
    this.form = {
      ...this.form,
      status: 'WISHLIST',
      company: saved.company,
      role: saved.role,
      jobUrl: saved.jobUrl,
      location: saved.location,
      notes: saved.notes,
    };
  }

  /** Google sends the browser back to /?gmail=connected|denied|error after consent. */
  private showOAuthResult() {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('gmail');
    if (!result) return;
    if (result === 'connected') {
      this.toast.show('Gmail connected. Click "Check now" to scan for replies.');
    } else {
      this.toast.error('Gmail was not connected.');
    }
    url.searchParams.delete('gmail');
    window.history.replaceState(null, '', url.pathname + url.search);
  }

  private setStatus(id: number, status: ApplicationStatus) {
    this.patch(id, { status });
  }

  private patch(id: number, changes: Partial<JobApplication>) {
    this.applications.update((list) =>
      list.map((a) => (a.id === id ? { ...a, ...changes } : a)),
    );
  }

  private emptyForm() {
    return {
      company: '',
      role: '',
      status: 'APPLIED' as ApplicationStatus,
      jobUrl: '',
      location: '',
      salaryRange: '',
      appliedOn: '',
      notes: '',
      nextStep: '',
      nextStepAt: '',
      followUpOn: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      contactUrl: '',
      resumeVersion: '',
    };
  }
}
