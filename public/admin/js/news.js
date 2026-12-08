const rows = document.getElementById('rows');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
let items = [];
let editing = null;

// Only the formatting the server keeps (see src/lib/sanitize.ts); no images or colours.
const quill = new Quill('#editor', {
  theme: 'snow',
  formats: ['header', 'bold', 'italic', 'underline', 'strike', 'list', 'blockquote', 'link'],
  modules: {
    toolbar: [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['blockquote', 'link'], ['clean']],
  },
});
// Quill's toolbar buttons have no text: name them for screen readers.
const LABELS = {
  'ql-bold': 'Έντονα', 'ql-italic': 'Πλάγια', 'ql-underline': 'Υπογράμμιση', 'ql-blockquote': 'Παράθεση',
  'ql-link': 'Σύνδεσμος', 'ql-clean': 'Καθαρισμός μορφοποίησης',
};
document.querySelectorAll('.ql-toolbar button').forEach((b) => {
  const cls = [...b.classList].find((c) => LABELS[c]);
  if (cls) b.setAttribute('aria-label', LABELS[cls]);
  if (b.classList.contains('ql-list')) b.setAttribute('aria-label', b.value === 'ordered' ? 'Αριθμημένη λίστα' : 'Λίστα με κουκκίδες');
});
document.querySelector('.ql-header .ql-picker-label')?.setAttribute('aria-label', 'Μέγεθος επικεφαλίδας');
// The link box's placeholder comes from data-link (Quill's default points at quilljs.com).
document.querySelector('.ql-tooltip input[data-link]')?.setAttribute('data-link', 'https://www.example.gr');
quill.root.setAttribute('aria-labelledby', 'f-html-label');
quill.root.setAttribute('role', 'textbox');
quill.root.setAttribute('aria-multiline', 'true');

const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD in local time

async function load() {
  rows.innerHTML = messageRow(4, 'Φόρτωση…');
  const res = await apiFetch('/api/news');
  if (!res.ok) {
    rows.innerHTML = messageRow(4, (await readError(res)).error, 'error');
    return;
  }
  items = (await res.json()).items;
  // Same rule as the public page: the latest three dated up to now; later dates wait.
  const now = Date.now();
  let shown = 0;
  const status = (n) => {
    if (new Date(n.publishedAt).getTime() > now) return `<span class="rounded-full bg-leaf px-2.5 py-0.5 text-sm font-bold">Από ${formatDate(n.publishedAt)}</span>`;
    shown += 1;
    return shown <= 3 ? '<span class="rounded-full bg-moss px-2.5 py-0.5 text-sm font-bold">Εμφανίζεται</span>' : '<span class="text-graphite">Όχι (παλαιότερη)</span>';
  };
  rows.innerHTML = items.length
    ? items.map((n) => `<tr class="hover:bg-paper">
        <td class="td font-bold">${esc(n.title)}</td>
        <td class="td whitespace-nowrap text-graphite"><time datetime="${esc(n.publishedAt)}">${formatDate(n.publishedAt)}</time></td>
        <td class="td">${status(n)}</td>
        <td class="px-2 py-1"><div class="flex justify-end">
          <button type="button" class="icon-btn" data-edit="${n.id}" aria-label="Επεξεργασία: ${esc(n.title)}"><i aria-hidden="true" class="fas fa-pen"></i></button>
          <button type="button" class="icon-btn hover:!text-danger" data-del="${n.id}" aria-label="Διαγραφή: ${esc(n.title)}"><i aria-hidden="true" class="fas fa-trash"></i></button>
        </div></td></tr>`).join('')
    : messageRow(4, 'Δεν υπάρχουν ανακοινώσεις. Γράψτε την πρώτη με το κουμπί «Νέα ανακοίνωση».');
}

async function openEdit(id) {
  editing = null;
  form.reset();
  showFieldErrors(form, {});
  showFormError(form, '');
  quill.setText('');
  if (id) {
    const res = await apiFetch(`/api/news/${id}`);
    if (!res.ok) return toast((await readError(res)).error, 'error');
    editing = await res.json();
    form.elements.title.value = editing.title;
    form.elements.publishedAt.value = new Date(editing.publishedAt).toLocaleDateString('sv-SE');
    // Stored HTML was sanitised by the server when it was saved.
    quill.clipboard.dangerouslyPasteHTML(editing.html);
  } else {
    form.elements.publishedAt.value = today();
  }
  document.getElementById('editTitle').textContent = editing ? 'Επεξεργασία ανακοίνωσης' : 'Νέα ανακοίνωση';
  dlg.showModal();
  form.elements.title.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    title: form.elements.title.value,
    // Noon local time, so the date stays the same in every time zone.
    publishedAt: form.elements.publishedAt.value ? `${form.elements.publishedAt.value}T12:00:00` : '',
    html: quill.getText().trim() ? quill.getSemanticHTML() : '',
  };
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const res = await apiJson(editing ? `/api/news/${editing.id}` : '/api/news', editing ? 'PATCH' : 'POST', body);
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (fields.html) quill.focus();
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    dlg.close();
    toast(editing ? 'Η ανακοίνωση αποθηκεύτηκε.' : 'Η ανακοίνωση δημοσιεύτηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

rows.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(Number(ed.dataset.edit));
  if (dl) {
    const n = items.find((x) => x.id === Number(dl.dataset.del));
    const ok = await confirmDialog({ title: 'Διαγραφή ανακοίνωσης;', message: `Η ανακοίνωση «${n.title}» θα αφαιρεθεί από την ιστοσελίδα.` });
    if (!ok) return;
    const res = await apiFetch(`/api/news/${n.id}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Η ανακοίνωση διαγράφηκε.');
    load();
  }
});

document.getElementById('newBtn').addEventListener('click', () => openEdit());
wireClose(dlg);
requireSession()
  .then(load)
  .then(() => {
    const m = location.hash.match(/^#edit-(\d+)$/);
    if (m) openEdit(Number(m[1]));
    else if (location.hash === '#new') openEdit();
  });
