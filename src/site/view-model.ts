import { sanitizeNewsHtml } from '../lib/sanitize.js';
import { branches, contact, seasonal } from './content.js';

type CurriculumRow = { id: number; title: string; subtitle: string | null; courses: { title: string; hours: number }[] };

export const hoursLabel = (n: number) => (n === 1 ? '1 ώρα' : `${n} ώρες`);

/** Classes for the programme tabs: only classes with courses, with their weekly total. */
export function programmes(curricula: CurriculumRow[]) {
  return curricula
    .filter((c) => c.courses.length > 0)
    .map((c) => ({
      id: `prog-${c.id}`,
      title: c.title,
      subtitle: c.subtitle,
      total: c.courses.reduce((sum, x) => sum + x.hours, 0),
      courses: c.courses.map((x) => ({ title: x.title, hours: x.hours, label: hoursLabel(x.hours) })),
    }));
}

const dateFormat = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Athens' });

export function newsCards(news: { id: number; title: string; html: string; publishedAt: Date }[]) {
  return news.map((n) => ({
    id: n.id,
    title: n.title,
    // Stored HTML is already clean; cleaning again on output costs little and protects older rows.
    html: sanitizeNewsHtml(n.html),
    iso: n.publishedAt.toISOString().slice(0, 10),
    date: dateFormat.format(n.publishedAt),
  }));
}

/** Contact details with links, leaving out the empty ones. */
export function contactInfo(c: typeof contact = contact) {
  const digits = c.phone.replace(/[^0-9+]/g, '');
  return {
    phone: c.phone ? { text: c.phone, href: `tel:${digits.startsWith('+') ? digits : `+30${digits}`}` } : null,
    email: c.email ? { text: c.email, href: `mailto:${c.email}` } : null,
    hours: c.hours || null,
    social: [
      c.facebook ? { label: 'Facebook', href: c.facebook } : null,
      c.instagram ? { label: 'Instagram', href: c.instagram } : null,
    ].filter((x) => x !== null),
  };
}

type PageRows = {
  curricula: CurriculumRow[];
  services: { id: number; title: string; fileUrl: string | null }[];
  gallery: { id: number; alt: string; imageUrl: string }[];
  news: { id: number; title: string; html: string; publishedAt: Date }[];
};

/** Everything views/index.ejs needs, built from the database rows (kept free of Prisma so tests can render it). */
export function pageData(rows: PageRows, now: Date = new Date()) {
  return {
    programmes: programmes(rows.curricula),
    services: rows.services,
    gallery: rows.gallery,
    news: newsCards(rows.news),
    contact: contactInfo(),
    branches,
    mapData: JSON.stringify(branches.map(({ name, lat, lng }) => ({ name, lat, lng }))),
    year: now.getFullYear(),
    snow: seasonal.snow,
  };
}
