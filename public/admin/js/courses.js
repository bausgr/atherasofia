const rows = document.getElementById('rows');
const q = document.getElementById('q');
const filter = document.getElementById('filter');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
let classes = [];
let items = [];
let editing = null;

const labelOf = (id) => {
  const c = classes.find((x) => x.id === id);
  return c ? classLabel(c) : '—';
};

async function loadClasses() {
  const res = await apiFetch('/api/curricula');
  classes = res.ok ? (await res.json()).items : [];
  const opts = classes.map((c) => `<option value="${c.id}">${esc(classLabel(c))}</option>`).join('');
  filter.insertAdjacentHTML('beforeend', opts);
  form.elements.curriculumId.innerHTML = opts;
  const fromUrl = new URLSearchParams(location.search).get('curriculumId');
  if (fromUrl && classes.some((c) => String(c.id) === fromUrl)) filter.value = fromUrl;
}

async function load() {
  rows.innerHTML = messageRow(5, 'Φόρτωση…');
  const params = new URLSearchParams();
  if (filter.value) params.set('curriculumId', filter.value);
  if (q.value.trim()) params.set('search', q.value.trim());
  const res = await apiFetch(`/api/courses?${params}`);
  if (!res.ok) {
    rows.innerHTML = messageRow(5, (await readError(res)).error, 'error');
    return;
  }
  items = (await res.json()).items;
  document.getElementById('count').textContent = items.length === 1 ? '1 μάθημα' : `${items.length} μαθήματα`;
  rows.innerHTML = items.length
    ? items.map((r) => `<tr class="hover:bg-paper">
        <td class="td font-bold">${esc(r.title)}</td>
        <td class="td text-graphite">${esc(labelOf(r.curriculumId))}</td>
        <td class="td text-right tabular-nums">${r.hours}</td>
        <td class="td text-right tabular-nums">${r.order}</td>
        <td class="px-2 py-1"><div class="flex justify-end">
          <button type="button" class="icon-btn" data-edit="${r.id}" aria-label="Επεξεργασία: ${esc(r.title)}, ${esc(labelOf(r.curriculumId))}"><i aria-hidden="true" class="fas fa-pen"></i></button>
          <button type="button" class="icon-btn hover:!text-danger" data-del="${r.id}" aria-label="Διαγραφή: ${esc(r.title)}, ${esc(labelOf(r.curriculumId))}"><i aria-hidden="true" class="fas fa-trash"></i></button>
        </div></td></tr>`).join('')
    : messageRow(5, q.value || filter.value
        ? 'Κανένα μάθημα δεν ταιριάζει στην αναζήτηση. Δοκιμάστε άλλη λέξη ή επιλέξτε «Όλες οι τάξεις».'
        : 'Δεν υπάρχουν μαθήματα. Προσθέστε το πρώτο με το κουμπί «Νέο μάθημα».');
}

function openEdit(r) {
  if (!classes.length) {
    toast('Προσθέστε πρώτα μια τάξη στη σελίδα «Τάξεις».', 'error');
    return;
  }
  editing = r || null;
  form.reset();
  showFieldErrors(form, {});
  showFormError(form, '');
  document.getElementById('editTitle').textContent = r ? 'Επεξεργασία μαθήματος' : 'Νέο μάθημα';
  const cur = r ? r.curriculumId : Number(filter.value) || classes[0].id;
  form.elements.title.value = r ? r.title : '';
  form.elements.curriculumId.value = cur;
  form.elements.hours.value = r ? r.hours : 1;
  form.elements.order.value = r ? r.order : Math.max(0, ...items.filter((x) => x.curriculumId === cur).map((x) => x.order)) + 1;
  dlg.showModal();
  form.elements.title.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const res = await apiJson(editing ? `/api/courses/${editing.id}` : '/api/courses', editing ? 'PATCH' : 'POST', body);
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    dlg.close();
    toast(editing ? 'Το μάθημα αποθηκεύτηκε.' : 'Το μάθημα προστέθηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

rows.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(items.find((r) => r.id === Number(ed.dataset.edit)));
  if (dl) {
    const r = items.find((x) => x.id === Number(dl.dataset.del));
    const ok = await confirmDialog({ title: 'Διαγραφή μαθήματος;', message: `Το μάθημα «${r.title}» θα αφαιρεθεί από το πρόγραμμα της τάξης «${labelOf(r.curriculumId)}».` });
    if (!ok) return;
    const res = await apiFetch(`/api/courses/${r.id}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Το μάθημα διαγράφηκε.');
    load();
  }
});

q.addEventListener('input', debounce(load));
filter.addEventListener('change', load);
document.getElementById('newBtn').addEventListener('click', () => openEdit());
wireClose(dlg);
requireSession()
  .then(loadClasses)
  .then(load)
  .then(() => {
    if (location.hash === '#new') openEdit();
  });
