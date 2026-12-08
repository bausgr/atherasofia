// Renders the public page template from sample rows, without a database: a broken template or a missing
// variable fails here instead of as a 500 on the live site.
import path from 'node:path';
import ejs from 'ejs';
import { describe, expect, it } from 'vitest';
import { pageData } from '../src/site/view-model.js';

const template = path.resolve('views/index.ejs');

const rows = {
  curricula: [
    { id: 1, title: 'Α΄ Γυμνασίου', subtitle: null, courses: [{ title: 'Μαθηματικά', hours: 2 }, { title: 'Φυσική', hours: 1 }] },
    { id: 2, title: 'Γ΄ Λυκείου', subtitle: 'Ομάδα Θετικών Σπουδών', courses: [{ title: 'Χημεία', hours: 3 }] },
    { id: 3, title: 'Κενή τάξη', subtitle: null, courses: [] },
  ],
  services: [
    { id: 1, title: 'Συμπλήρωση μηχανογραφικού', fileUrl: '/legacy/pdf/protypa.pdf' },
    { id: 2, title: 'Μαθησιακές δυσκολίες', fileUrl: null },
  ],
  gallery: [{ id: 1, alt: 'Αίθουσα διδασκαλίας', imageUrl: '/legacy/gallery/img5.jpg' }],
  news: [] as { id: number; title: string; html: string; publishedAt: Date }[],
};

const render = (data: ReturnType<typeof pageData>) => ejs.renderFile(template, data);

describe('public page template', () => {
  it('renders the programmes, services and photos from the rows', async () => {
    const html = await render(pageData(rows, new Date('2026-12-08T10:00:00Z')));
    expect(html).toContain('<html lang="el"');
    expect(html).toContain('Ομάδα Θετικών Σπουδών');
    expect(html).toContain('Μαθηματικά');
    expect(html).not.toContain('Κενή τάξη'); // a class without courses gets no tab
    expect(html).toContain('/legacy/pdf/protypa.pdf');
    expect(html).toContain('Πληροφορίες στη γραμματεία'); // service without a PDF
    expect(html).toContain('alt="Αίθουσα διδασκαλίας"');
    expect(html).toContain('2026');
  });

  it('hides the news section when there is no news', async () => {
    const html = await render(pageData(rows));
    expect(html).not.toContain('id="news"');
  });

  it('shows news cleaned of unsafe HTML', async () => {
    const news = [{ id: 7, title: 'Έναρξη μαθημάτων', html: '<p>Ξεκινάμε <strong>Δευτέρα</strong>.</p><script>alert(1)</script>', publishedAt: new Date('2026-09-07T00:00:00Z') }];
    const html = await render(pageData({ ...rows, news }));
    expect(html).toContain('id="news"');
    expect(html).toContain('Έναρξη μαθημάτων');
    expect(html).toContain('<strong>Δευτέρα</strong>');
    expect(html).not.toContain('alert(1)');
  });
});
