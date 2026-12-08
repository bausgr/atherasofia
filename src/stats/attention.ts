// Dashboard hints, kept apart from the routes so they can be tested without a database.
export type Attention = { level: 'warning' | 'info'; text: string; href: string };

/** Things on the site an editor should look at: services without a PDF, empty classes, shared PDFs. */
export function attentionItems(
  services: { title: string; fileUrl: string | null }[],
  curricula: { label: string; courses: number }[],
): Attention[] {
  const items: Attention[] = [];
  for (const s of services.filter((s) => !s.fileUrl)) {
    items.push({ level: 'warning', text: `Η υπηρεσία «${s.title}» δεν έχει ενημερωτικό PDF.`, href: '/admin/services.html' });
  }
  for (const c of curricula.filter((c) => c.courses === 0)) {
    items.push({ level: 'warning', text: `Η τάξη «${c.label}» δεν έχει μαθήματα και δεν εμφανίζεται στην ιστοσελίδα.`, href: '/admin/courses.html' });
  }
  const byFile = new Map<string, number>();
  for (const s of services) if (s.fileUrl) byFile.set(s.fileUrl, (byFile.get(s.fileUrl) ?? 0) + 1);
  for (const [url, count] of byFile) {
    if (count > 1) {
      const name = decodeURIComponent(url.split('/').pop() ?? url);
      items.push({ level: 'info', text: `${count} υπηρεσίες χρησιμοποιούν το ίδιο αρχείο (${name}).`, href: '/admin/services.html' });
    }
  }
  return items;
}
