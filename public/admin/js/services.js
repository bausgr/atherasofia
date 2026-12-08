const rows = document.getElementById('rows');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
const MAX_BYTES = 4 * 1024 * 1024;
let items = [];
let editing = null;

const fileName = (url) => decodeURIComponent(url.split('/').pop());

async function load() {
  rows.innerHTML = messageRow(4, 'Φόρτωση…');
  const res = await apiFetch('/api/services');
  if (!res.ok) {
    rows.innerHTML = messageRow(4, (await readError(res)).error, 'error');
    return;
  }
  items = (await res.json()).items;
  rows.innerHTML = items.length
    ? items.map((s) => `<tr class="hover:bg-paper">
        <td class="td font-bold">${esc(s.title)}</td>
        <td class="td">${s.fileUrl
          ? `<a class="inline-flex items-center gap-2 underline underline-offset-4" href="${esc(s.fileUrl)}" target="_blank" rel="noopener"><i aria-hidden="true" class="fas fa-file-pdf text-graphite"></i>${esc(fileName(s.fileUrl))}<span class="sr-only"> (νέα καρτέλα)</span></a>`
          : '<span class="inline-flex items-center gap-2 font-medium text-danger"><i aria-hidden="true" class="fas fa-circle-exclamation"></i>Χωρίς PDF</span>'}</td>
        <td class="td text-right tabular-nums">${s.order}</td>
        <td class="px-2 py-1"><div class="flex justify-end">
          <button type="button" class="icon-btn" data-edit="${s.id}" aria-label="Επεξεργασία: ${esc(s.title)}"><i aria-hidden="true" class="fas fa-pen"></i></button>
          <button type="button" class="icon-btn hover:!text-danger" data-del="${s.id}" aria-label="Διαγραφή: ${esc(s.title)}"><i aria-hidden="true" class="fas fa-trash"></i></button>
        </div></td></tr>`).join('')
    : messageRow(4, 'Δεν υπάρχουν υπηρεσίες. Προσθέστε την πρώτη με το κουμπί «Νέα υπηρεσία».');
}

function openEdit(s) {
  editing = s || null;
  form.reset();
  showFieldErrors(form, {});
  showFormError(form, '');
  document.getElementById('editTitle').textContent = s ? 'Επεξεργασία υπηρεσίας' : 'Νέα υπηρεσία';
  form.elements.title.value = s ? s.title : '';
  form.elements.order.value = s ? s.order : Math.max(0, ...items.map((x) => x.order)) + 1;
  document.getElementById('f-current').textContent = s?.fileUrl ? `Τρέχον αρχείο: ${fileName(s.fileUrl)}` : 'Δεν υπάρχει αρχείο.';
  document.getElementById('f-remove-wrap').classList.toggle('hidden', !s?.fileUrl);
  document.getElementById('f-remove-wrap').classList.toggle('flex', Boolean(s?.fileUrl));
  dlg.showModal();
  form.elements.title.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = form.elements.file.files[0];
  if (file && (file.type !== 'application/pdf' || file.size > MAX_BYTES)) {
    showFormError(form, 'Το αρχείο πρέπει να είναι PDF έως 4 MB.');
    form.elements.file.focus();
    return;
  }
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const body = { title: form.elements.title.value, order: form.elements.order.value };
    const res = await apiJson(editing ? `/api/services/${editing.id}` : '/api/services', editing ? 'PATCH' : 'POST', body);
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    const saved = await res.json();
    if (file) {
      const data = new FormData();
      data.append('file', file);
      const up = await apiFetch(`/api/services/${saved.id}/file`, { method: 'PUT', body: data });
      if (!up.ok) {
        // The text was saved; keep the dialog open on this service so only the file needs fixing.
        editing = saved;
        showFormError(form, `Τα στοιχεία αποθηκεύτηκαν, αλλά το PDF δεν ανέβηκε: ${(await readError(up)).error}`);
        load();
        return;
      }
    } else if (editing?.fileUrl && document.getElementById('f-remove').checked) {
      const rm = await apiFetch(`/api/services/${saved.id}/file`, { method: 'DELETE' });
      if (!rm.ok) toast((await readError(rm)).error, 'error');
    }
    dlg.close();
    toast(editing ? 'Η υπηρεσία αποθηκεύτηκε.' : 'Η υπηρεσία προστέθηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

rows.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(items.find((s) => s.id === Number(ed.dataset.edit)));
  if (dl) {
    const s = items.find((x) => x.id === Number(dl.dataset.del));
    const ok = await confirmDialog({ title: 'Διαγραφή υπηρεσίας;', message: `Η υπηρεσία «${s.title}» θα αφαιρεθεί από την ιστοσελίδα μαζί με το PDF της.` });
    if (!ok) return;
    const res = await apiFetch(`/api/services/${s.id}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Η υπηρεσία διαγράφηκε.');
    load();
  }
});

document.getElementById('newBtn').addEventListener('click', () => openEdit());
wireClose(dlg);
requireSession().then(load);
