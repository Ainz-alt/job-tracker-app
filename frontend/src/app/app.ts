import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApplicationApi } from './services/application-api';
import { ApplicationStatus, JobApplication } from './models/job-application';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';

@Component({
  selector: 'app-root',
  imports: [FormsModule, DragDropModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private api = inject(ApplicationApi);

  statuses: ApplicationStatus[] = [
    'WISHLIST', 'APPLIED', 'ASSESSMENT', 'INTERVIEW', 'OFFER', 'REJECTED',
  ];

  applications = signal<JobApplication[]>([]);

    columns = computed(() =>
    this.statuses.map((s) => ({
      status: s,
      items: this.applications().filter((a) => a.status === s),
    })),
  );

   drop(event: CdkDragDrop<ApplicationStatus>) {
    const app = event.item.data as JobApplication;
    const newStatus = event.container.data;
    if (app.status === newStatus) return;

    const previous = app.status;
    this.setStatus(app.id, newStatus); // update the screen right away
    this.api.updateStatus(app.id, newStatus).subscribe({
      error: () => {
        this.setStatus(app.id, previous); // undo if the backend call fails
        this.error.set('Could not update status.');
      },
    });
  }

  private setStatus(id: number, status: ApplicationStatus) {
    this.applications.update((list) =>
      list.map((a) => (a.id === id ? { ...a, status } : a)),
    );
  }

  error = signal('');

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

    // empty strings become undefined, because the backend can't parse '' as a date
    this.api.create({
      company: f.company.trim(),
      role: f.role.trim(),
      status: f.status,
      jobUrl: f.jobUrl || undefined,
      location: f.location || undefined,
      appliedOn: f.appliedOn || undefined,
      notes: f.notes || undefined,
    }).subscribe({
      next: (created) => {
        this.applications.update((list) => [...list, created]);
        this.form = this.emptyForm();
      },
      error: () => this.error.set('Could not save the application.'),
    });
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