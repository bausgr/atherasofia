// Unit tests for the content helpers: HTML sanitising, upload checks, the public page view model,
// dashboard hints and the mail settings. None of them touch the database.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { sanitizeNewsHtml } from '../src/lib/sanitize.js';
import { isBlobUrl, sniffType, uploadsConfigured } from '../src/lib/upload.js';
import { mailConfig } from '../src/lib/mail.js';
import { contactSchema } from '../src/contact/routes.js';
import { attentionItems } from '../src/stats/attention.js';
import { contactInfo, hoursLabel, newsCards, programmes } from '../src/site/view-model.js';

describe('sanitizeNewsHtml', () => {
  it('keeps the editor formatting', () => {
    const html = '<h2>Τίτλος</h2><p><strong>Έντονα</strong> και <em>πλάγια</em></p><ol><li>ένα</li></ol><ul><li>δύο</li></ul><blockquote>παράθεση</blockquote>';
    expect(sanitizeNewsHtml(html)).toBe(html);
  });

  it('removes scripts, event handlers, styles and images', () => {
    const out = sanitizeNewsHtml('<p onclick="x()" style="color:red">Γεια<script>alert(1)</script><img src=x onerror=alert(1)></p>');
    expect(out).toBe('<p>Γεια</p>');
  });

  it('drops javascript: links and marks the rest rel=noopener', () => {
    expect(sanitizeNewsHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a rel="noopener noreferrer nofollow">x</a>');
    expect(sanitizeNewsHtml('<a href="https://example.com" target="_blank">x</a>')).toBe(
      '<a href="https://example.com" rel="noopener noreferrer nofollow">x</a>',
    );
  });
});

describe('sanitize-html on Vercel', () => {
  // Vercel's Node cannot require() ES modules, and sanitize-html is CommonJS. Its newest htmlparser2 is
  // ESM-only, which crashed every request. package.json pins a CommonJS-compatible htmlparser2 (overrides).
  it('loads without require(esm), as on Vercel', () => {
    const out = execFileSync(
      process.execPath,
      ['--no-experimental-require-module', '-e', "console.log(require('sanitize-html')('<p>a</p>'))"],
      { encoding: 'utf8' },
    );
    expect(out.trim()).toBe('<p>a</p>');
  });
});

describe('sniffType', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);
  const pdf = Buffer.from('%PDF-1.7\n');

  it('recognises images and PDFs by their first bytes', () => {
    expect(sniffType(jpeg, 'image')).toBe('image/jpeg');
    expect(sniffType(png, 'image')).toBe('image/png');
    expect(sniffType(webp, 'image')).toBe('image/webp');
    expect(sniffType(pdf, 'pdf')).toBe('application/pdf');
  });

  it('rejects other content, whatever the file claims to be', () => {
    expect(sniffType(pdf, 'image')).toBeNull();
    expect(sniffType(jpeg, 'pdf')).toBeNull();
    expect(sniffType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image')).toBeNull();
    expect(sniffType(Buffer.alloc(0), 'image')).toBeNull();
  });
});

describe('uploadsConfigured', () => {
  it('needs a Blob token or a Blob store id', () => {
    expect(uploadsConfigured({})).toBe(false);
    expect(uploadsConfigured({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_test' })).toBe(true);
    expect(uploadsConfigured({ BLOB_STORE_ID: 'store_test' })).toBe(true);
  });
});

describe('isBlobUrl', () => {
  it('only matches files stored in Vercel Blob', () => {
    expect(isBlobUrl('https://abc123.public.blob.vercel-storage.com/gallery/x.jpg')).toBe(true);
    expect(isBlobUrl('/legacy/pdf/protypa.pdf')).toBe(false);
    expect(isBlobUrl('http://abc123.public.blob.vercel-storage.com/x.jpg')).toBe(false);
    expect(isBlobUrl('https://public.blob.vercel-storage.com.evil.example/x.jpg')).toBe(false);
    expect(isBlobUrl(null)).toBe(false);
  });
});

describe('public page view model', () => {
  it('lists only classes with courses, with their weekly total', () => {
    const result = programmes([
      { id: 1, title: 'Α΄ Λυκείου', subtitle: null, courses: [{ title: 'Άλγεβρα', hours: 2 }, { title: 'Χημεία', hours: 1 }] },
      { id: 2, title: 'Κενή', subtitle: null, courses: [] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'prog-1', total: 3 });
    expect(result[0]!.courses.map((c) => c.label)).toEqual(['2 ώρες', '1 ώρα']);
  });

  it('labels hours in Greek singular and plural', () => {
    expect(hoursLabel(1)).toBe('1 ώρα');
    expect(hoursLabel(4)).toBe('4 ώρες');
  });

  it('cleans news HTML again on output and formats the date', () => {
    const [card] = newsCards([{ id: 1, title: 'Τ', html: '<p>ok</p><script>x</script>', publishedAt: new Date('2026-11-28T12:00:00Z') }]);
    expect(card!.html).toBe('<p>ok</p>');
    expect(card!.iso).toBe('2026-11-28');
    expect(card!.date).toContain('2026');
  });

  it('hides empty contact details and builds tel: links', () => {
    const empty = contactInfo({ phone: '', email: '', hours: '', facebook: '', instagram: '' });
    expect(empty).toEqual({ phone: null, email: null, hours: null, social: [] });
    const full = contactInfo({ phone: '210 680 0000', email: 'info@example.gr', hours: 'Δευ–Παρ', facebook: 'https://facebook.com/x', instagram: '' });
    expect(full.phone).toEqual({ text: '210 680 0000', href: 'tel:+302106800000' });
    expect(full.social).toEqual([{ label: 'Facebook', href: 'https://facebook.com/x' }]);
  });
});

describe('attentionItems', () => {
  it('flags services without a PDF, empty classes and shared PDFs', () => {
    const items = attentionItems(
      [
        { title: 'Α', fileUrl: '/legacy/pdf/protypa.pdf' },
        { title: 'Β', fileUrl: '/legacy/pdf/protypa.pdf' },
        { title: 'Γ', fileUrl: null },
      ],
      [{ label: 'Κενή τάξη', courses: 0 }, { label: 'Γεμάτη', courses: 3 }],
    );
    expect(items.map((i) => i.level)).toEqual(['warning', 'warning', 'info']);
    expect(items[0]!.text).toContain('«Γ»');
    expect(items[1]!.text).toContain('Κενή τάξη');
    expect(items[2]!.text).toContain('2 υπηρεσίες');
  });

  it('is empty when everything is in order', () => {
    expect(attentionItems([{ title: 'Α', fileUrl: '/a.pdf' }], [{ label: 'Τ', courses: 1 }])).toEqual([]);
  });
});

describe('contact settings and validation', () => {
  it('needs host, recipient and sender before the form can send', () => {
    expect(mailConfig({})).toBeNull();
    expect(mailConfig({ SMTP_HOST: 'smtp.example.com', CONTACT_TO: 'a@example.com' })).toBeNull();
    expect(mailConfig({ SMTP_HOST: 'smtp.example.com', CONTACT_TO: 'a@example.com', CONTACT_FROM: 'b@example.com' })).toMatchObject({ port: 587 });
    expect(mailConfig({ SMTP_HOST: 'h', SMTP_PORT: 'abc', CONTACT_TO: 'a@example.com', CONTACT_FROM: 'b@example.com' })).toBeNull();
  });

  it('accepts a normal message and treats a blank phone as missing', () => {
    const parsed = contactSchema.parse({ name: 'Νίκος', email: 'NIKOS@Example.com ', phone: '', message: 'Θέλω πληροφορίες για το δημοτικό.' });
    expect(parsed.email).toBe('nikos@example.com');
    expect(parsed.phone).toBeUndefined();
  });

  it('rejects letters in the phone number', () => {
    expect(contactSchema.safeParse({ name: 'Νίκος', email: 'n@example.com', phone: 'call me', message: 'Θέλω πληροφορίες.' }).success).toBe(false);
  });
});
