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
    http.expectOne((r) => r.url.endsWith('/api/email/detected')).flush(detected);
  }

  let detected: object[] = [];
  beforeEach(() => (detected = []));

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

  it('lists detected applications, flags duplicates, and adds on approval', () => {
    detected = [
      { id: 7, company: 'Acme', role: 'Engineer', site: 'LinkedIn', appliedOn: '2026-12-09',
        subject: 'Your application was sent to Acme', fromAddress: null, gmailUrl: '#' },
      { id: 8, company: 'Hooli', role: null, site: 'Naukri', appliedOn: '2026-12-08',
        subject: 'Application submitted', fromAddress: null, gmailUrl: '#' },
    ];
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([{ id: 1, company: 'acme', role: 'Engineer', status: 'APPLIED' }]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const rows = el.querySelectorAll('.detected li');
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('.dup')).not.toBeNull(); // case-insensitive match
    expect(rows[1].querySelector('.dup')).toBeNull();

    // Missing role: refused locally, no request sent.
    const app = fixture.componentInstance;
    app.addDetected(app.detected()[1]);
    expect(app.error()).toContain('company and role');

    // Complete suggestion: posted, then moved from the panel onto the board.
    app.addDetected(app.detected()[0]);
    const req = http.expectOne((r) => r.url.endsWith('/api/email/detected/7/add'));
    expect(req.request.body).toEqual({ company: 'Acme', role: 'Engineer', appliedOn: '2026-12-09' });
    req.flush({ id: 9, company: 'Acme', role: 'Engineer', status: 'APPLIED' });
    expect(app.detected().map((d) => d.id)).toEqual([8]);
    expect(app.applications().some((a) => a.id === 9)).toBe(true);
  });
});
