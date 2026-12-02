import { Component, OnInit, inject, signal } from '@angular/core';
import { ApplicationApi } from './services/application-api';
import { JobApplication } from './models/job-application';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private api = inject(ApplicationApi);

  applications = signal<JobApplication[]>([]);
  error = signal('');

  ngOnInit() {
    this.api.list().subscribe({
      next: (data) => this.applications.set(data),
      error: () => this.error.set('Could not load applications. Is the backend running?'),
    });
  }
}