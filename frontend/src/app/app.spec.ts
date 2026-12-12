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
  beforeEach(() => {
    detected = [];
    localStorage.clear(); // saved view/tab/sort must not leak between tests
  });

  /** Board-view tests: pick the board the way a returning user would have. */
  function useBoard() {
    localStorage.setItem('jt.view', 'board');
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
    useBoard();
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

  it('shows extra info on cards and full details in the drawer', () => {
    useBoard();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const old = new Date(Date.now() - 20 * 86_400_000);
    const appliedOn = `${old.getFullYear()}-${String(old.getMonth() + 1).padStart(2, '0')}-${String(old.getDate()).padStart(2, '0')}`;
    flushStartup([{
      id: 3, company: 'Initech', role: 'SRE', status: 'APPLIED', appliedOn,
      location: 'Pune', salaryRange: '₹20 LPA', jobUrl: 'initech.com/jobs/1',
      notes: 'Referred by Priya', createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z',
    }]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector<HTMLElement>('.job')!;
    expect(card.textContent).toContain('Pune');
    expect(card.textContent).toContain('₹20 LPA');
    expect(card.textContent).toContain('20d ago');
    expect(card.textContent).toContain('Follow up?');
    expect(card.querySelector('.notes-preview')?.textContent).toContain('Referred by Priya');

    card.click();
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/applications/3/history')).flush([]);
    http.expectOne((r) => r.url.endsWith('/applications/3/replies')).flush([]);
    fixture.detectChanges();

    const drawer = el.querySelector('.drawer')!;
    expect(drawer.querySelector('h2')?.textContent).toContain('Initech');
    expect(drawer.querySelector('.notes')?.textContent).toContain('Referred by Priya');
    // A link typed without https:// must not resolve relative to the app.
    expect(drawer.querySelector('.facts a')?.getAttribute('href')).toBe('https://initech.com/jobs/1');

    // Escape closes it.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('.drawer')).toBeNull();
  });

  it('filters the board with the search box', () => {
    useBoard();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([
      { id: 1, company: 'Acme', role: 'Engineer', status: 'APPLIED' },
      { id: 2, company: 'Globex', role: 'Designer', status: 'INTERVIEW', location: 'Remote' },
    ]);
    fixture.componentInstance.query.set('remote');
    fixture.detectChanges();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.job');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Globex');
  });

  describe('tabs view (default)', () => {
    const jobs: Partial<JobApplication>[] = [
      { id: 1, company: 'Acme', role: 'Engineer', status: 'WISHLIST', starred: false, createdAt: '2026-12-01T00:00:00Z' },
      { id: 2, company: 'Globex', role: 'Designer', status: 'APPLIED', starred: true, appliedOn: '2026-12-05' },
      { id: 3, company: 'Hooli', role: 'SRE', status: 'APPLIED', starred: false, appliedOn: '2026-12-08' },
    ];

    function setup() {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup(jobs);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const tab = (label: string) =>
        [...el.querySelectorAll<HTMLButtonElement>('.tab')].find((t) => t.textContent!.includes(label))!;
      const rowNames = () => [...el.querySelectorAll('.row-item .title')].map((t) => t.textContent!.trim());
      return { fixture, el, tab, rowNames };
    }

    it('shows counts per tab and only that status when a tab is clicked', () => {
      const { fixture, el, tab, rowNames } = setup();
      expect(el.querySelector('.board')).toBeNull();
      expect(tab('All').textContent).toContain('3');
      expect(tab('Applied').textContent).toContain('2');
      expect(tab('Starred').textContent).toContain('1');

      tab('Applied').click();
      fixture.detectChanges();
      expect(rowNames()).toEqual(['Hooli', 'Globex']); // newest applied first

      tab('Wishlist').click();
      fixture.detectChanges();
      expect(rowNames()).toEqual(['Acme']);
      expect(localStorage.getItem('jt.tab')).toBe('WISHLIST');

      tab('Offer').click();
      fixture.detectChanges();
      expect(el.querySelector('.empty')?.textContent).toContain('Nothing in Offer');
    });

    it('stars a job without opening the drawer, and the Starred tab follows', () => {
      const { fixture, el, tab, rowNames } = setup();
      const acmeStar = [...el.querySelectorAll<HTMLElement>('.row-item')]
        .find((r) => r.textContent!.includes('Acme'))!.querySelector<HTMLButtonElement>('.star')!;
      acmeStar.click();
      fixture.detectChanges();

      const req = http.expectOne((r) => r.url.endsWith('/applications/1/star'));
      expect(req.request.method).toBe('PATCH');
      expect(req.request.params.get('starred')).toBe('true');
      req.flush({ ...jobs[0], starred: true });
      expect(el.querySelector('.drawer')).toBeNull();

      tab('Starred').click();
      fixture.detectChanges();
      expect(rowNames().sort()).toEqual(['Acme', 'Globex']);
    });

    it('moves a job with the row status picker', () => {
      const { fixture, el } = setup();
      const select = el.querySelector<HTMLSelectElement>('.row-item select.status')!;
      select.value = 'INTERVIEW';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      const req = http.expectOne((r) => r.url.includes('/status'));
      expect(req.request.params.get('status')).toBe('INTERVIEW');
      req.flush({});
      expect(el.querySelector('.drawer')).toBeNull();
    });

    it('switches to the board and remembers it', () => {
      const { fixture, el } = setup();
      [...el.querySelectorAll<HTMLButtonElement>('.view-switch button')]
        .find((b) => b.textContent!.includes('Board'))!.click();
      fixture.detectChanges();
      expect(el.querySelector('.board')).not.toBeNull();
      expect(localStorage.getItem('jt.view')).toBe('board');
    });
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

  it('shows Up next and clears a step when it is marked done', () => {
    const soon = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([
      { id: 1, company: 'Acme', role: 'Engineer', status: 'INTERVIEW', notes: 'prep',
        nextStep: 'Technical interview', nextStepAt: soon },
      { id: 2, company: 'Globex', role: 'Designer', status: 'APPLIED' },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.up-next')?.textContent).toContain('Technical interview · Acme');
    expect(el.querySelector('.up-next')?.textContent).not.toContain('Globex');

    (el.querySelector('.up-next button.ghost') as HTMLButtonElement).click();
    const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/applications/1'));
    expect(req.request.body.notes).toBe('prep');
    expect(req.request.body.nextStep).toBeUndefined();
    expect(req.request.body.nextStepAt).toBeUndefined();
    req.flush({ id: 1, company: 'Acme', role: 'Engineer', status: 'INTERVIEW', notes: 'prep' });
    fixture.detectChanges();
    expect(el.querySelector('.up-next')).toBeNull();
  });
});
