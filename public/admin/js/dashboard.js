const KPIS = [
  ['curricula', 'Τάξεις', 'fa-layer-group', '/admin/curricula.html'],
  ['courses', 'Μαθήματα', 'fa-book-open', '/admin/courses.html'],
  ['services', 'Υπηρεσίες', 'fa-file-pdf', '/admin/services.html'],
  ['gallery', 'Φωτογραφίες', 'fa-images', '/admin/gallery.html'],
  ['news', 'Ανακοινώσεις', 'fa-newspaper', '/admin/news.html'],
];

async function load() {
  const res = await apiFetch('/api/stats/dashboard');
  const kpis = document.getElementById('kpis');
  if (!res.ok) {
    kpis.outerHTML = `<p class="mt-8 form-error">${esc((await readError(res)).error)}</p>`;
    return;
  }
  const data = await res.json();

  kpis.innerHTML = KPIS.map(([key, label, icon, href]) => `<li><a href="${href}" class="card block p-5 hover:border-ink">
    <span class="flex items-center justify-between"><span class="font-bold text-graphite">${label}</span><i aria-hidden="true" class="fas ${icon} text-graphite/70"></i></span>
    <span class="mt-2 block text-4xl font-black tabular-nums">${data.counts[key]}</span></a></li>`).join('');
  kpis.removeAttribute('aria-busy');

  const max = Math.max(1, ...data.hoursPerClass.map((h) => h.hours));
  document.getElementById('hours').innerHTML = data.hoursPerClass.length
    ? data.hoursPerClass.map((h) => `<li class="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[16rem_minmax(0,1fr)_2.5rem]">
        <span class="truncate font-medium" title="${esc(h.label)}">${esc(h.label)}</span>
        <span class="order-3 col-span-2 h-3 rounded-sm bg-leaf sm:order-none sm:col-span-1" aria-hidden="true"><span class="block h-full rounded-sm bg-green" style="width:${(h.hours / max) * 100}%"></span></span>
        <span class="text-right font-bold tabular-nums">${h.hours}<span class="sr-only"> ώρες</span></span></li>`).join('')
    : '<li class="text-graphite">Δεν υπάρχουν ακόμη τάξεις. <a class="font-bold underline" href="/admin/curricula.html">Προσθήκη τάξης</a></li>';

  document.getElementById('news').innerHTML = data.latestNews.length
    ? data.latestNews.map((n) => `<li class="flex items-start justify-between gap-4 py-3">
        <div class="min-w-0"><p class="font-bold leading-snug">${esc(n.title)}</p><time class="text-sm text-graphite" datetime="${esc(n.publishedAt)}">${formatDate(n.publishedAt)}</time></div>
        <a href="/admin/news.html#edit-${n.id}" class="btn btn-line shrink-0 !px-3" aria-label="Επεξεργασία: ${esc(n.title)}"><i aria-hidden="true" class="fas fa-pen"></i></a></li>`).join('')
    : '<li class="py-3 text-graphite">Δεν υπάρχουν ανακοινώσεις. Η ενότητα «Νέα» δεν εμφανίζεται στην ιστοσελίδα μέχρι να προσθέσετε μία. <a class="font-bold underline" href="/admin/news.html#new">Νέα ανακοίνωση</a></li>';

  document.getElementById('attention').innerHTML = data.attention.length
    ? data.attention.map((a) => `<li class="flex items-start gap-3">
        <i aria-hidden="true" class="fas ${a.level === 'warning' ? 'fa-circle-exclamation text-danger' : 'fa-circle-info text-graphite'} mt-1"></i>
        <span>${esc(a.text)} <a href="${esc(a.href)}" class="font-bold underline underline-offset-4">Άνοιγμα</a></span></li>`).join('')
    : '<li class="flex items-start gap-3"><i aria-hidden="true" class="fas fa-circle-check mt-1 text-green"></i><span>Όλα είναι εντάξει.</span></li>';
}

requireSession().then(load);
