import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { JobApplication, NewApplication } from '../models/job-application';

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
}