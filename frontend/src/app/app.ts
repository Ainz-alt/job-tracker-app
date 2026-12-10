import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval } from 'rxjs';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { ApplicationApi } from './services/application-api';
import {
  ApplicationStatus, DetectedApplication, EmailReply, EmailStatus, JobApplication,
  StatusHistoryEntry,
} from './models/job-application';

@Component({
  selector: 'app-root',
  imports: [FormsModule, DragDropModule, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private api = inject(ApplicationApi);

  statuses: ApplicationStatus[] = [
    'WISHLIST', 'APPLIED', 'ASSESSMENT', 'INTERVIEW', 'OFFER', 'REJECTED',
  ];

  applications = signal<JobApplication[]>([]);
  error = signal('');
  editingId = signal<number | null>(null);

  historyFor = signal<JobApplication | null>(null);
  history = signal<StatusHistoryEntry[]>([]);
  replies = signal<EmailReply[]>([]);

  emailStatus = signal<EmailStatus | null>(null);
  unread = signal<Record<string, number>>({});
  checkingEmail = signal(false);
  notice = signal('');
  readonly gmailConnectUrl = this.api.gmailConnectUrl;

  /** Found in "you applied" emails; fields are edited in place before Add. */
  detected = signal<DetectedApplication[]>([]);

  constructor() {
    // The backend checks Gmail on its own schedule; keep badges fresh without reloading.
    interval(60_000).pipe(takeUntilDestroyed()).subscribe(() => this.loadEmailState());
  }

  columns = computed(() =>
    this.statuses.map((s) => ({
      status: s,
      items: this.applications().filter((a) => a.status === s),
    })),
  );

  form = this.emptyForm();

  ngOnInit() {
    this.api.list().subscribe({
      next: (data) => this.applications.set(data),
      error: () => this.error.set('Could not load applications. Is the backend running?'),
    });
    this.loadEmailState();
    this.showOAuthResult();
  }

  unreadFor(a: JobApplication) {
    return this.unread()[a.id] ?? 0;
  }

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
        this.notice.set(parts.length ? `Found ${parts.join(' and ')}.` : 'Nothing new in your email.');
        this.loadEmailState();
        const open = this.historyFor();
        if (open) this.loadReplies(open.id);
      },
      error: (e) => {
        this.checkingEmail.set(false);
        this.error.set(e?.error?.message ?? 'Could not check email.');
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
      this.error.set('Fill in company and role before adding.');
      return;
    }
    this.error.set('');
    this.api.addDetected(d.id, { company, role, appliedOn: d.appliedOn || undefined }).subscribe({
      next: (created) => {
        this.applications.update((list) => [...list, created]);
        this.detected.update((list) => list.filter((x) => x.id !== d.id));
      },
      error: () => this.error.set('Could not add the application.'),
    });
  }

  dismissDetected(d: DetectedApplication) {
    this.api.dismissDetected(d.id).subscribe({
      next: () => this.detected.update((list) => list.filter((x) => x.id !== d.id)),
      error: () => this.error.set('Could not dismiss the suggestion.'),
    });
  }

  save() {
    const f = this.form;
    if (!f.company.trim() || !f.role.trim()) {
      this.error.set('Company and role are required.');
      return;
    }
    this.error.set('');

    const body = {
      company: f.company.trim(),
      role: f.role.trim(),
      status: f.status,
      jobUrl: f.jobUrl || undefined,
      location: f.location || undefined,
      appliedOn: f.appliedOn || undefined,
      notes: f.notes || undefined,
    };

    const id = this.editingId();
    const request$ = id ? this.api.update(id, body) : this.api.create(body);

    request$.subscribe({
      next: (saved) => {
        if (id) {
          this.applications.update((list) => list.map((a) => (a.id === id ? saved : a)));
        } else {
          this.applications.update((list) => [...list, saved]);
        }
        this.refreshHistoryIfOpen(saved.id);
        this.cancelEdit();
      },
      error: () => this.error.set('Could not save the application.'),
    });
  }

  startEdit(a: JobApplication) {
    this.editingId.set(a.id);
    this.form = {
      company: a.company,
      role: a.role,
      status: a.status,
      jobUrl: a.jobUrl ?? '',
      location: a.location ?? '',
      appliedOn: a.appliedOn ?? '',
      notes: a.notes ?? '',
    };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit() {
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  remove(a: JobApplication) {
    if (!confirm(`Delete ${a.company} - ${a.role}?`)) return;
    this.api.delete(a.id).subscribe({
      next: () => {
        this.applications.update((list) => list.filter((x) => x.id !== a.id));
        if (this.editingId() === a.id) this.cancelEdit();
        if (this.historyFor()?.id === a.id) this.closeHistory();
      },
      error: () => this.error.set('Could not delete the application.'),
    });
  }

  openHistory(a: JobApplication) {
    this.historyFor.set(a);
    this.history.set([]);
    this.replies.set([]);
    this.loadHistory(a.id);
    this.loadReplies(a.id);
  }

  closeHistory() {
    this.historyFor.set(null);
    this.history.set([]);
    this.replies.set([]);
  }

  drop(event: CdkDragDrop<ApplicationStatus>) {
    const app = event.item.data as JobApplication;
    const newStatus = event.container.data;
    if (app.status === newStatus) return;

    const previous = app.status;
    this.setStatus(app.id, newStatus);
    this.api.updateStatus(app.id, newStatus).subscribe({
      next: () => this.refreshHistoryIfOpen(app.id),
      error: () => {
        this.setStatus(app.id, previous);
        this.error.set('Could not update status.');
      },
    });
  }

  private loadHistory(id: number) {
    this.api.history(id).subscribe({
      next: (entries) => this.history.set(entries),
      error: () => this.error.set('Could not load history.'),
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
      error: () => this.error.set('Could not load email replies.'),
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

  /** Google sends the browser back to /?gmail=connected|denied|error after consent. */
  private showOAuthResult() {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('gmail');
    if (!result) return;
    if (result === 'connected') {
      this.notice.set('Gmail connected. Click "Check now" to scan for replies.');
    } else {
      this.error.set('Gmail was not connected.');
    }
    url.searchParams.delete('gmail');
    window.history.replaceState(null, '', url.pathname + url.search); // not this.history
  }

  private refreshHistoryIfOpen(id: number) {
    if (this.historyFor()?.id === id) this.loadHistory(id);
  }

  private setStatus(id: number, status: ApplicationStatus) {
    this.applications.update((list) =>
      list.map((a) => (a.id === id ? { ...a, status } : a)),
    );
  }

  private emptyForm() {
    return {
      company: '',
      role: '',
      status: 'APPLIED' as ApplicationStatus,
      jobUrl: '',
      location: '',
      appliedOn: '',
      notes: '',
    };
  }
}