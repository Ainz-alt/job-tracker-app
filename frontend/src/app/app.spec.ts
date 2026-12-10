import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { JobApplication } from './models/job-application';

describe('App', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  /** Answer the requests the component makes on start-up. */
  function flushStartup(apps: Partial<JobApplication>[] = []) {
    http.expectOne((r) => r.url.endsWith('/api/applications')).flush(apps);
    http.expectOne((r) => r.url.endsWith('/api/email/status')).flush({
      configured: true, connected: false, lastCheckedAt: null, lastError: null,
    });
    http.expectOne((r) => r.url.endsWith('/api/email/unread')).flush({ '1': 2 });
  }


  afterEach(() => http.verify());

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render title', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Job Tracker');
  });

  it('places applications in their status column with an unread badge', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([
      { id: 1, company: 'Acme', role: 'Engineer', status: 'INTERVIEW' },
      { id: 2, company: 'Globex', role: 'Designer', status: 'APPLIED' },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const interview = el.querySelector('.column[data-status="INTERVIEW"]')!;
    expect(interview.textContent).toContain('Acme');
    expect(interview.querySelector('.reply-badge')?.textContent).toContain('2 new');
    expect(el.querySelector('.column[data-status="APPLIED"] .reply-badge')).toBeNull();
    expect(el.querySelector('a.button')?.textContent).toContain('Connect Gmail');
  });
});
