import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  ApplicationStatus, BulkRequest, DetectedApplication, EmailCheckResult, EmailReply, EmailStatus,
  JobApplication, NewApplication, Stats, StatusHistoryEntry,
} from '../models/job-application';

/** Same origin as the page: the dev server proxies it (proxy.conf.json), Caddy in production. */
export const API_ROOT = '/api';

@Injectable({ providedIn: 'root' })
export class ApplicationApi {
  private http = inject(HttpClient);
  private base = `${API_ROOT}/applications`;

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

  setStarred(id: number, starred: boolean) {
    return this.http.patch<JobApplication>(`${this.base}/${id}/star`, null, {
      params: { starred },
    });
  }

  update(id: number, body: NewApplication) {
    return this.http.put<JobApplication>(`${this.base}/${id}`, body);
  }

  /** Same action on many jobs; returns the updated ones (none for DELETE). */
  bulk(body: BulkRequest) {
    return this.http.post<JobApplication[]>(`${this.base}/bulk`, body);
  }

  /** CSV import: all rows are saved, or none. */
  importJobs(items: { job: NewApplication; starred: boolean }[]) {
    return this.http.post<JobApplication[]>(`${this.base}/import`, { items });
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  history(id: number) {
    return this.http.get<StatusHistoryEntry[]>(`${this.base}/${id}/history`);
  }

  replies(id: number) {
    return this.http.get<EmailReply[]>(`${this.base}/${id}/replies`);
  }

  markRepliesSeen(id: number) {
    return this.http.post<void>(`${this.base}/${id}/replies/seen`, null);
  }

  emailStatus() {
    return this.http.get<EmailStatus>(`${API_ROOT}/email/status`);
  }

  /** Full-page navigation target, not an XHR: it redirects to Google. */
  readonly gmailConnectUrl = `${API_ROOT}/email/connect`;

  checkEmail() {
    return this.http.post<EmailCheckResult>(`${API_ROOT}/email/check`, null);
  }

  detected() {
    return this.http.get<DetectedApplication[]>(`${API_ROOT}/email/detected`);
  }

  addDetected(id: number, body: { company: string; role: string; appliedOn?: string }) {
    return this.http.post<JobApplication>(`${API_ROOT}/email/detected/${id}/add`, body);
  }

  dismissDetected(id: number) {
    return this.http.post<void>(`${API_ROOT}/email/detected/${id}/dismiss`, null);
  }

  /** applicationId -> unseen reply count (JSON keys arrive as strings). */
  unreadReplies() {
    return this.http.get<Record<string, number>>(`${API_ROOT}/email/unread`);
  }

  stats() {
    return this.http.get<Stats>(`${API_ROOT}/stats`);
  }
}
