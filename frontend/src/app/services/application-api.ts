import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApplicationStatus, JobApplication, NewApplication, StatusHistoryEntry } from '../models/job-application';

@Injectable({ providedIn: 'root' })
export class ApplicationApi {
  private http = inject(HttpClient);
  private base = 'http://localhost:8080/api/applications';

  list() {
    return this.http.get<JobApplication[]>(this.base);
  }

  create(body: NewApplication) {
    return this.http.post<JobApplication>(this.base, body);
  }

  updateStatus(id: number, status: ApplicationStatus) {
    return this.http.patch<JobApplication>(`${this.base}/${id}/status`, null, {
      params: { status },
    });
  }

  update(id: number, body: NewApplication) {
    return this.http.put<JobApplication>(`${this.base}/${id}`, body);
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  history(id: number) {
    return this.http.get<StatusHistoryEntry[]>(`${this.base}/${id}/history`);
  }
}