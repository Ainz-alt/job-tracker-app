import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { JobApplication } from './models/job-application';
import { ToastService } from './services/toast';
import { authInterceptor } from './services/auth';

describe('App', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  /** Answer the requests the component makes on start-up. */
  function flushStartup(apps: Partial<JobApplication>[] = []) {
    http.expectOne('/api/me').flush(ME);
    http.expectOne((r) => r.url.endsWith('/api/applications')).flush(apps);
    http.expectOne((r) => r.url.endsWith('/api/email/status')).flush({
      configured: true, connected: false, lastCheckedAt: null, lastError: null,
    });
    http.expectOne((r) => r.url.endsWith('/api/email/unread')).flush({ '1': 2 });
    http.expectOne((r) => r.url.endsWith('/api/email/detected')).flush(detected);
  }

  const ME = { id: 7, email: 'sam@example.com', name: 'Sam Lee', pictureUrl: null };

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

  /** Lets an awaited confirm pop-up answer reach the code that asked. */
  const settle = () => new Promise((r) => setTimeout(r));
  const toastTexts = () => TestBed.inject(ToastService).toasts().map((t) => t.text);

  /** Answer the confirm pop-up the way a user would, by clicking its button. */
  function answerDialog(fixture: { detectChanges(): void; nativeElement: HTMLElement }, ok: boolean) {
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog.confirm') as HTMLDialogElement;
    expect(dialog.hasAttribute('open') || dialog.open).toBe(true);
    const buttons = dialog.querySelectorAll<HTMLButtonElement>('.actions button');
    (ok ? buttons[1] : buttons[0]).click();
    return dialog;
  }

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
    fixture.detectChanges();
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

    it('moves selected jobs together and clears the selection', () => {
      const { fixture, el, tab } = setup();
      tab('Applied').click();
      fixture.detectChanges();
      const bar = () => el.querySelector<HTMLElement>('.bulk-bar')!;

      // Select all in the tab, then untick one.
      bar().querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
      fixture.detectChanges();
      expect(bar().textContent).toContain('2 selected');
      el.querySelector<HTMLInputElement>('.row-item .pick')!.click(); // Hooli, newest first
      fixture.detectChanges();
      expect(bar().textContent).toContain('1 selected');
      expect(el.querySelector('.drawer')).toBeNull(); // ticking does not open the job

      const move = bar().querySelector<HTMLSelectElement>('select.move')!;
      move.value = 'INTERVIEW';
      move.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      const req = http.expectOne((r) => r.url.endsWith('/applications/bulk'));
      expect(req.request.body).toEqual({ ids: [2], action: 'STATUS', status: 'INTERVIEW' });
      req.flush([{ ...jobs[1], status: 'INTERVIEW' }]);
      fixture.detectChanges();
      expect(bar().textContent).not.toContain('selected');
      expect(tab('Interview').textContent).toContain('1');
    });

    it('asks in a pop-up before deleting selected jobs', async () => {
      const { fixture, el } = setup();
      const picks = el.querySelectorAll<HTMLInputElement>('.row-item .pick');
      picks[0].click();
      picks[1].click();
      fixture.detectChanges();

      const del = () => el.querySelector<HTMLButtonElement>('.bulk-bar button.danger')!;
      del().click();
      const dialog = answerDialog(fixture, false); // declined: nothing sent
      expect(dialog.textContent).toContain('Delete 2 jobs?');
      await settle();
      fixture.detectChanges();
      http.expectNone((r) => r.url.endsWith('/applications/bulk'));
      expect(el.querySelector('.bulk-bar')!.textContent).toContain('2 selected'); // kept

      del().click();
      answerDialog(fixture, true);
      await settle();
      const req = http.expectOne((r) => r.url.endsWith('/applications/bulk'));
      expect(req.request.body.action).toBe('DELETE');
      req.flush([]);
      expect(fixture.componentInstance.applications().length).toBe(1);
      expect(toastTexts()).toContain('Deleted 2 jobs.');
    });

    it('offers to select jobs with no reply for 30+ days and marks them ghosted', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup([
        { id: 1, company: 'Old', role: 'Dev', status: 'APPLIED', appliedOn: '2020-01-01' },
        { id: 2, company: 'New', role: 'Dev', status: 'APPLIED', appliedOn: new Date().toISOString().slice(0, 10) },
      ]);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const bar = el.querySelector<HTMLElement>('.bulk-bar')!;
      expect(bar.textContent).toContain('1 job has been in Applied 30+ days');

      bar.querySelector<HTMLButtonElement>('button.link')!.click();
      fixture.detectChanges();
      const ghost = [...bar.querySelectorAll('button')].find((b) => b.textContent!.includes('Mark ghosted'))!;
      ghost.click();
      answerDialog(fixture, true);
      await settle();
      const req = http.expectOne((r) => r.url.endsWith('/applications/bulk'));
      expect(req.request.body).toEqual({ ids: [1], action: 'GHOSTED' });
      req.flush([{ id: 1, company: 'Old', role: 'Dev', status: 'REJECTED', appliedOn: '2020-01-01' }]);
      expect(toastTexts()).toContain('Moved 1 job to Rejected as ghosted.');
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
    expect(toastTexts().join()).toContain('company and role');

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

  describe('Save job bookmark', () => {
    afterEach(() => window.history.replaceState(null, '', '/'));

    function openWith(params: Record<string, string>, apps: Partial<JobApplication>[] = []) {
      window.history.replaceState(null, '', '/?' + new URLSearchParams({ save: '1', ...params }));
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup(apps);
      fixture.detectChanges();
      return fixture;
    }

    it('opens a pre-filled Wishlist form and tidies the URL', () => {
      const fixture = openWith({
        url: 'https://jobs.test/42', title: 'Acme hiring Java Developer in Pune | LinkedIn', site: 'LinkedIn',
      });
      const app = fixture.componentInstance;
      expect(app.drawer()).toBe('form');
      expect(app.form).toEqual(expect.objectContaining({
        status: 'WISHLIST', company: 'Acme', role: 'Java Developer', location: 'Pune',
        jobUrl: 'https://jobs.test/42', notes: 'Saved from LinkedIn.',
      }));
      expect(window.location.search).toBe('');
      expect((fixture.nativeElement as HTMLElement).querySelector('a.bookmarklet')?.getAttribute('href'))
        .toMatch(/^javascript:/);
    });

    it('shows the existing job instead of adding it twice', () => {
      const fixture = openWith({ url: 'https://jobs.test/42', title: 'x' }, [
        { id: 5, company: 'Acme', role: 'Dev', status: 'WISHLIST', jobUrl: 'https://jobs.test/42' },
      ]);
      http.expectOne((r) => r.url.endsWith('/applications/5/history')).flush([]);
      http.expectOne((r) => r.url.endsWith('/applications/5/replies')).flush([]);
      const app = fixture.componentInstance;
      expect(app.drawer()).toBe('details');
      expect(toastTexts().join()).toContain('already saved');
    });
  });

  it('saves contact and resume, suggests used versions, and checks the email', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([
      { id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED', resumeVersion: 'Backend v3' },
      { id: 2, company: 'Globex', role: 'Dev', status: 'APPLIED', resumeVersion: 'Backend v3' },
      { id: 3, company: 'Hooli', role: 'Dev', status: 'APPLIED', resumeVersion: 'Data v1' },
    ]);
    const app = fixture.componentInstance;
    expect(app.resumeVersions()).toEqual(['Backend v3', 'Data v1']);

    app.openAdd();
    Object.assign(app.form, {
      company: 'Initech', role: 'SRE', resumeVersion: ' Backend v3 ',
      contactName: 'Priya', contactEmail: 'priya@', contactPhone: '+91 98765 43210',
    });
    app.save();
    expect(app.error()).toContain('contact email');

    app.form.contactEmail = 'priya@initech.com';
    app.save();
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api/applications'));
    expect(req.request.body).toEqual(expect.objectContaining({
      resumeVersion: 'Backend v3', contactName: 'Priya', contactEmail: 'priya@initech.com',
      contactPhone: '+91 98765 43210', contactUrl: undefined,
    }));
    req.flush({ id: 4, company: 'Initech', role: 'SRE', status: 'APPLIED', contactName: 'Priya',
      contactEmail: 'priya@initech.com' });

    // Search finds jobs by contact name too.
    app.query.set('priya');
    expect(app.visible().map((a) => a.id)).toEqual([4]);
  });

  it('asks before deleting one job, and confirms actions with a toast', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    flushStartup([{ id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED', starred: false }]);
    fixture.detectChanges();
    const app = fixture.componentInstance;
    const acme = app.applications()[0];

    // Status change: toast says where it went.
    app.changeStatus(acme, 'INTERVIEW');
    http.expectOne((r) => r.url.includes('/status')).flush({});
    expect(toastTexts()).toContain('Moved Acme to Interview.');

    // Delete: Escape-equivalent cancel keeps the job; confirm removes it.
    app.remove(acme);
    const dialog = answerDialog(fixture, false);
    expect(dialog.textContent).toContain('Delete Acme?');
    await settle();
    http.expectNone((r) => r.method === 'DELETE');

    app.remove(acme);
    answerDialog(fixture, true);
    await settle();
    http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/applications/1')).flush(null);
    expect(app.applications()).toEqual([]);
    expect(toastTexts()).toContain('Deleted Acme.');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.toast')?.textContent).toContain('Moved Acme');
  });

  it('shows errors as toasts that stay until closed', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne('/api/me').flush(ME);
    http.expectOne((r) => r.url.endsWith('/api/applications')).flush('down', { status: 500, statusText: 'Error' });
    http.expectOne((r) => r.url.endsWith('/api/email/status')).flush({ configured: false, connected: false, lastCheckedAt: null, lastError: null });
    http.expectOne((r) => r.url.endsWith('/api/email/unread')).flush({});
    http.expectOne((r) => r.url.endsWith('/api/email/detected')).flush([]);
    fixture.detectChanges();

    const toast = (fixture.nativeElement as HTMLElement).querySelector('.toast.error')!;
    expect(toast.getAttribute('role')).toBe('alert');
    expect(toast.textContent).toContain('Is the backend running?');
    (toast.querySelector('button.close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.toast')).toBeNull();
  });

  describe('keyboard shortcuts', () => {
    const press = (k: string) =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

    it('opens Add, focuses search, switches views, stars and edits the open job, and shows help', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup([{ id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED', starred: false }]);
      fixture.detectChanges();
      const app = fixture.componentInstance;
      const el = fixture.nativeElement as HTMLElement;

      press('2');
      expect(app.view()).toBe('board');
      press('1');
      expect(app.view()).toBe('tabs');

      press('/');
      expect(document.activeElement).toBe(el.querySelector('input.search'));
      (document.activeElement as HTMLElement).blur();

      press('n');
      expect(app.drawer()).toBe('form');
      press('3'); // ignored while the form is open: no lost typing
      expect(app.view()).toBe('tabs');
      app.cancelForm();

      app.openDetails(app.applications()[0]);
      http.expectOne((r) => r.url.endsWith('/applications/1/history')).flush([]);
      http.expectOne((r) => r.url.endsWith('/applications/1/replies')).flush([]);
      press('s');
      http.expectOne((r) => r.url.endsWith('/applications/1/star')).flush({});
      expect(app.applications()[0].starred).toBe(true);
      press('e');
      expect(app.drawer()).toBe('form');
      expect(app.form.company).toBe('Acme');
      app.cancelForm();

      press('?');
      fixture.detectChanges();
      expect(app.shortcutsOpen()).toBe(true);
      expect(el.querySelector('dialog.shortcuts')?.textContent).toContain('Add a new application');
      press('n'); // help is open: ignored
      expect(app.drawer()).toBe('details');
    });
  });

  describe('CSV', () => {
    it('previews a file, skips duplicates unless asked, and imports in one request', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup([{ id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED' }]);
      const app = fixture.componentInstance;

      const csv = 'Company,Role,Status,Starred\nAcme,Dev,Applied,\nGlobex,SRE,Interview,yes\n';
      const file = new File([csv], 'jobs.csv', { type: 'text/csv' });
      await app.onImportFile({ target: { files: [file], value: 'jobs.csv' } } as unknown as Event);
      fixture.detectChanges();

      const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog.import')!;
      expect(dialog.textContent).toContain('2 jobs found');
      expect(dialog.textContent).toContain('1 already in your tracker');
      const importButton = dialog.querySelector<HTMLButtonElement>('.actions button.primary')!;
      expect(importButton.textContent).toContain('Import 1 job');

      importButton.click();
      const req = http.expectOne((r) => r.url.endsWith('/applications/import'));
      expect(req.request.body.items).toEqual([
        { job: expect.objectContaining({ company: 'Globex', role: 'SRE', status: 'INTERVIEW' }), starred: true },
      ]);
      req.flush([{ id: 2, company: 'Globex', role: 'SRE', status: 'INTERVIEW', starred: true }]);
      expect(app.applications().map((a) => a.id)).toEqual([1, 2]);
      expect(app.importPreview()).toBeNull();
      expect(toastTexts()).toContain('Imported 1 job.');
    });

    it('downloads all jobs as a dated CSV file', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup([{ id: 1, company: 'Acme', role: 'Dev', status: 'APPLIED', starred: false }]);
      const created: Blob[] = [];
      const urlApi = URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
      const saved = { create: urlApi.createObjectURL, revoke: urlApi.revokeObjectURL };
      urlApi.createObjectURL = (b: Blob) => { created.push(b); return 'blob:test'; };
      urlApi.revokeObjectURL = () => {};
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toMatch(/^job-tracker-\d{4}-\d{2}-\d{2}\.csv$/);
      });

      fixture.componentInstance.exportCsv();
      expect(click).toHaveBeenCalled();
      expect(created[0].type).toContain('text/csv');
      expect(toastTexts()).toContain('Exported 1 job.');

      click.mockRestore();
      urlApi.createObjectURL = saved.create;
      urlApi.revokeObjectURL = saved.revoke;
    });
  });

  describe('sign-in', () => {
    afterEach(() => sessionStorage.clear());

    it('shows the sign-in page and loads nothing else when signed out', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      http.expectOne('/api/me').flush(null, { status: 401, statusText: 'Unauthorized' });
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const link = el.querySelector<HTMLAnchorElement>('app-sign-in a.google');
      expect(link?.getAttribute('href')).toBe('/oauth2/authorization/google');
      expect(el.querySelector('header.topbar')).toBeNull();
      // http.verify() in afterEach: no job or email requests were made
    });

    it('offers a retry when the server cannot be reached', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      http.expectOne('/api/me').flush(null, { status: 502, statusText: 'Bad Gateway' });
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.booting')?.textContent).toContain('Could not reach the server');

      el.querySelector<HTMLButtonElement>('.booting button')!.click();
      flushStartup();
      fixture.detectChanges();
      expect(el.querySelector('header.topbar')).not.toBeNull();
    });

    it('drops back to the sign-in page when the session expires', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup([{ id: 1, company: 'Acme', role: 'Engineer', status: 'APPLIED' }]);
      fixture.detectChanges();

      fixture.componentInstance.toggleStar(fixture.componentInstance.applications()[0]);
      http.expectOne('/api/applications/1/star?starred=true').flush(null, { status: 401, statusText: 'Unauthorized' });
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('app-sign-in')).not.toBeNull();
    });

    it('signs out from the account menu', () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      el.querySelector<HTMLButtonElement>('app-account-menu .avatar')!.click();
      fixture.detectChanges();
      expect(el.querySelector('app-account-menu .who')?.textContent).toContain('sam@example.com');

      const signOut = [...el.querySelectorAll<HTMLButtonElement>('app-account-menu .menu button')]
        .find((b) => b.textContent!.includes('Sign out'))!;
      signOut.click();
      const req = http.expectOne('/api/logout');
      expect(req.request.method).toBe('POST');
      req.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(el.querySelector('app-sign-in')).not.toBeNull();
    });

    it('deletes the account only after the user confirms', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup();
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const openDelete = () => {
        el.querySelector<HTMLButtonElement>('app-account-menu .avatar')!.click();
        fixture.detectChanges();
        el.querySelector<HTMLButtonElement>('app-account-menu .menu .danger')!.click();
      };

      openDelete();
      answerDialog(fixture, false);
      await settle();
      http.expectNone('/api/me'); // cancelled: nothing sent

      openDelete();
      answerDialog(fixture, true);
      await settle();
      const req = http.expectOne('/api/me');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(el.querySelector('app-sign-in')).not.toBeNull();
    });

    it('keeps a "Save job" link through sign-in', () => {
      const search = '?save=1&url=https%3A%2F%2Fjobs.example.com%2F1&title=Engineer&company=Acme';
      window.history.replaceState(null, '', '/' + search);
      let fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      http.expectOne('/api/me').flush(null, { status: 401, statusText: 'Unauthorized' });
      fixture.destroy();
      expect(sessionStorage.getItem('jt.pendingSave')).toBe(search);

      // Back from Google on a plain "/".
      window.history.replaceState(null, '', '/');
      fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      flushStartup();
      expect(fixture.componentInstance.drawer()).toBe('form');
      expect(fixture.componentInstance.form.company).toBe('Acme');
      expect(sessionStorage.getItem('jt.pendingSave')).toBeNull();
    });
  });
});
