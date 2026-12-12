import { bookmarkletHref, guessFromTitle, readSavedJob } from './save-job';

describe('guessFromTitle', () => {
  it.each([
    ['Acme hiring Java Developer in Pune, Maharashtra, India | LinkedIn', 'linkedin.com',
      { company: 'Acme', role: 'Java Developer', location: 'Pune, Maharashtra, India' }],
    ['Job Application for Backend Engineer at Globex', 'boards.greenhouse.io',
      { company: 'Globex', role: 'Backend Engineer', location: '' }],
    ['Java Developer - Hooli - Bengaluru, Karnataka - Indeed.com', 'in.indeed.com',
      { company: 'Hooli', role: 'Java Developer', location: 'Bengaluru, Karnataka' }],
    ['Platform Engineer', '', { company: '', role: 'Platform Engineer', location: '' }],
  ])('%s', (title, site, expected) => {
    expect(guessFromTitle(title, site)).toEqual(expected);
  });

  it('uses a known company to pick the role out of the title', () => {
    expect(guessFromTitle('Initech - Senior SRE', 'jobs.lever.co', 'Initech'))
      .toEqual({ company: 'Initech', role: 'Senior SRE', location: '' });
  });
});

describe('readSavedJob', () => {
  it('ignores pages not opened by the bookmark', () => {
    expect(readSavedJob(new URLSearchParams('gmail=connected'))).toBeNull();
  });

  it('prefers job data from the page over the title', () => {
    const saved = readSavedJob(new URLSearchParams({
      save: '1', url: 'https://x.test/job/1', title: 'Java Developer', company: 'Acme',
      location: 'Pune', site: 'LinkedIn', note: 'Must know Spring',
    }));
    expect(saved).toEqual({
      company: 'Acme', role: 'Java Developer', jobUrl: 'https://x.test/job/1', location: 'Pune',
      notes: 'Saved from LinkedIn.\n\nMust know Spring',
    });
  });
});

describe('bookmarklet', () => {
  afterEach(() => {
    document.head.querySelectorAll('[data-test]').forEach((n) => n.remove());
    vi.restoreAllMocks();
  });

  it('reads JobPosting data from the page and opens the app with it', () => {
    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.dataset['test'] = '';
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [{
        '@type': 'JobPosting',
        title: 'Java Developer',
        hiringOrganization: { '@type': 'Organization', name: 'Acme' },
        jobLocation: [{ address: { addressLocality: 'Pune', addressRegion: 'MH' } }],
      }],
    });
    document.head.append(ld);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    const href = bookmarkletHref('http://localhost:4200');
    expect(href.startsWith('javascript:')).toBe(true);
    new Function(decodeURIComponent(href.slice('javascript:'.length)))();

    const [target, name] = open.mock.calls[0];
    expect(name).toBe('_blank');
    const url = new URL(String(target));
    expect(url.origin).toBe('http://localhost:4200');
    const saved = readSavedJob(url.searchParams)!;
    expect(saved.company).toBe('Acme');
    expect(saved.role).toBe('Java Developer');
    expect(saved.location).toBe('Pune, MH');
    expect(saved.jobUrl).toBe(window.location.href);
  });
});
