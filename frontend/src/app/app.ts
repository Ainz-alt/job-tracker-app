import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { ApplicationApi } from './services/application-api';
import {
  ApplicationStatus, JobApplication, StatusHistoryEntry,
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
    this.loadHistory(a.id);
  }

  closeHistory() {
    this.historyFor.set(null);
    this.history.set([]);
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