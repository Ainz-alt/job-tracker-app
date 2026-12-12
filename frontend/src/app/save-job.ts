/**
 * "Save job" bookmarklet: run on a job posting, it opens this app with the
 * job's details in the URL, and the app opens a pre-filled Add form.
 * Navigation instead of a cross-site request, so job sites' CORS/CSP rules
 * don't get in the way and nothing is saved without the user clicking Add.
 */

/** Runs on the job site. ORIGIN is replaced with this app's origin. */
const SCRIPT = `(() => {
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .flatMap((s) => {
      try {
        const all = [].concat(JSON.parse(s.textContent));
        return all.concat(...all.map((x) => (x && x['@graph']) || []));
      } catch (e) { return []; }
    })
    .find((x) => x && x['@type'] === 'JobPosting') || {};
  const meta = (n) => (document.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]') || {}).content || '';
  const org = ld.hiringOrganization;
  const addr = ([].concat(ld.jobLocation || [])[0] || {}).address || {};
  const p = new URLSearchParams({
    save: '1',
    url: location.href,
    title: ld.title || meta('og:title') || document.title,
    company: (typeof org === 'string' ? org : org && org.name) || '',
    location: [addr.addressLocality, addr.addressRegion].filter(Boolean).join(', '),
    site: meta('og:site_name') || location.hostname.replace(/^www\\./, ''),
    note: String(getSelection()).trim().slice(0, 1500),
  });
  window.open(ORIGIN + '/?' + p, '_blank');
})()`;

/** The bookmark's URL. Encoded whole, so it survives being dragged to the bookmarks bar. */
export function bookmarkletHref(origin: string) {
  const code = SCRIPT.replace('ORIGIN', JSON.stringify(origin)).replace(/\n\s*/g, ' ');
  return 'javascript:' + encodeURIComponent(code);
}

export interface SavedJob {
  company: string;
  role: string;
  jobUrl: string;
  location: string;
  notes: string;
}

/** Words that mark a title segment as the site's name rather than the job. */
const SITE_WORDS = /linkedin|indeed|naukri|glassdoor|monster|wellfound|instahyre|foundit|careers|jobs|\.com|\.in\b/i;

/**
 * Company / role / location from a page title, for sites without job data, e.g.
 *   "Acme hiring Java Developer in Pune, India | LinkedIn"
 *   "Job Application for Java Developer at Acme"
 *   "Java Developer - Acme - Pune - Indeed.com"
 */
export function guessFromTitle(title: string, site = '', knownCompany = '') {
  let parts = title.split(/\s+[|–—-]\s+/).map((s) => s.trim()).filter(Boolean);
  const isSite = (s: string) =>
    SITE_WORDS.test(s) || (!!site && s.toLowerCase().includes(site.toLowerCase()));
  while (parts.length > 1 && isSite(parts[parts.length - 1])) parts = parts.slice(0, -1);

  const head = parts.join(' - ');
  const hiring = head.match(/^(.+?) hiring (.+?)(?: in (.+))?$/i);
  if (hiring) return { company: hiring[1], role: hiring[2], location: hiring[3] ?? '' };
  const at = head.match(/^(?:job application for\s+)?(.+?) at (.+)$/i);
  if (at && !at[2].includes(' - ')) return { company: at[2], role: at[1], location: '' };

  if (knownCompany) {
    const rest = parts.filter((p) => p.toLowerCase() !== knownCompany.toLowerCase());
    return { company: knownCompany, role: rest[0] ?? '', location: '' };
  }
  if (parts.length >= 2) return { company: parts[1], role: parts[0], location: parts[2] ?? '' };
  return { company: '', role: head, location: '' };
}

/** The job passed in this page's URL by the bookmarklet, or null. */
export function readSavedJob(params: URLSearchParams): SavedJob | null {
  if (params.get('save') !== '1') return null;
  const get = (k: string) => (params.get(k) ?? '').trim();
  const site = get('site');
  const guess = guessFromTitle(get('title'), site, get('company'));
  const note = get('note');
  return {
    company: get('company') || guess.company,
    role: guess.role || get('title'),
    jobUrl: get('url'),
    location: get('location') || guess.location,
    notes: [site && `Saved from ${site}.`, note].filter(Boolean).join('\n\n'),
  };
}

/** Query keys the bookmarklet adds, removed once read. */
export const SAVE_PARAMS = ['save', 'url', 'title', 'company', 'location', 'site', 'note'];
