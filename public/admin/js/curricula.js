const rows = document.getElementById('rows');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
let items = [];
let editing = null;

async function load() {
  rows.innerHTML = messageRow(6, 'Φόρτωση…');
  const res = await apiFetch('/api/curricula');
  if (!res.ok) {
    rows.innerHTML = messageRow(6, (await readError(res)).error, 'error');
    return;
  }
  items = (await res.json()).items;
  rows.innerHTML = items.length
    ? items.map((c) => `<tr class="hover:bg-paper">
        <td class="td font-bold">${esc(c.title)}</td>
        <td class="td text-graphite">${esc(c.subtitle || '—')}</td>
        <td class="td text-right tabular-nums"><a class="underline underline-offset-4" href="/admin/courses.html?curriculumId=${c.id}">${c._count.courses}<span class="sr-only"> μαθήματα: δείτε τα</span></a></td>
        <td class="td text-right tabular-nums">${c.hours}</td>
        <td class="td text-right tabular-nums">${c.order}</td>
        <td class="px-2 py-1"><div class="flex justify-end">
          <button type="button" class="icon-btn" data-edit="${c.id}" aria-label="Επεξεργασία: ${esc(classLabel(c))}"><i aria-hidden="true" class="fas fa-pen"></i></button>
          <button type="button" class="icon-btn hover:!text-danger" data-del="${c.id}" aria-label="Διαγραφή: ${esc(classLabel(c))}"><i aria-hidden="true" class="fas fa-trash"></i></button>
        </div></td></tr>`).join('')
    : messageRow(6, 'Δεν υπάρχουν τάξεις. Προσθέστε την πρώτη με το κουμπί «Νέα τάξη».');
}

function openEdit(c) {
  editing = c || null;
  form.reset();
  showFieldErrors(form, {});
  showFormError(form, '');
  document.getElementById('editTitle').textContent = c ? 'Επεξεργασία τάξης' : 'Νέα τάξη';
  form.elements.title.value = c ? c.title : '';
  form.elements.subtitle.value = c ? c.subtitle || '' : '';
  form.elements.order.value = c ? c.order : Math.max(0, ...items.map((x) => x.order)) + 1;
  dlg.showModal();
  form.elements.title.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { title: form.elements.title.value, subtitle: form.elements.subtitle.value, order: form.elements.order.value };
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const res = await apiJson(editing ? `/api/curricula/${editing.id}` : '/api/curricula', editing ? 'PATCH' : 'POST', body);
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    dlg.close();
    toast(editing ? 'Η τάξη αποθηκεύτηκε.' : 'Η τάξη προστέθηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

rows.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(items.find((c) => c.id === Number(ed.dataset.edit)));
  if (dl) {
    const c = items.find((x) => x.id === Number(dl.dataset.del));
    const ok = await confirmDialog({ title: 'Διαγραφή τάξης;', message: `Η τάξη «${classLabel(c)}» θα αφαιρεθεί από τα προγράμματα σπουδών.` });
    if (!ok) return;
    const res = await apiFetch(`/api/curricula/${c.id}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Η τάξη διαγράφηκε.');
    load();
  }
});

document.getElementById('newBtn').addEventListener('click', () => openEdit());
wireClose(dlg);
requireSession().then(load);
