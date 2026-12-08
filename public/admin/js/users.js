const ROLES = { ADMIN: 'Διαχειριστής', STAFF: 'Προσωπικό', CUSTOMER: 'Πελάτης' };
const rows = document.getElementById('rows');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
let items = [];
let me = null;
let editing = null;

async function load() {
  rows.innerHTML = messageRow(5, 'Φόρτωση…');
  const res = await apiFetch('/api/users?pageSize=100');
  if (!res.ok) {
    rows.innerHTML = messageRow(5, (await readError(res)).error, 'error');
    return;
  }
  items = (await res.json()).items;
  rows.innerHTML = items.map((u) => {
    const isMe = u.id === me?.id;
    return `<tr class="hover:bg-paper">
      <td class="td"><p class="font-bold">${esc(u.name)}${isMe ? ' <span class="font-normal text-graphite">(εσείς)</span>' : ''}</p><p class="text-sm text-graphite">${esc(u.email)}</p></td>
      <td class="td">${esc(ROLES[u.role] || u.role)}</td>
      <td class="td">${u.status === 'ACTIVE' ? '<span class="rounded-full bg-moss px-2.5 py-0.5 text-sm font-bold">Ενεργός</span>' : '<span class="rounded-full bg-ink/10 px-2.5 py-0.5 text-sm font-bold text-graphite">Ανενεργός</span>'}</td>
      <td class="td whitespace-nowrap text-graphite">${formatDate(u.createdAt)}</td>
      <td class="px-2 py-1"><div class="flex justify-end">
        <button type="button" class="icon-btn" data-edit="${u.id}" aria-label="Επεξεργασία: ${esc(u.name)}"><i aria-hidden="true" class="fas fa-pen"></i></button>
        ${isMe ? '' : `<button type="button" class="icon-btn hover:!text-danger" data-del="${u.id}" aria-label="Διαγραφή: ${esc(u.name)}"><i aria-hidden="true" class="fas fa-trash"></i></button>`}
      </div></td></tr>`;
  }).join('');
}

function openEdit(u) {
  editing = u || null;
  form.reset();
  showFieldErrors(form, {});
  showFormError(form, '');
  document.getElementById('editTitle').textContent = u ? 'Επεξεργασία χρήστη' : 'Νέος χρήστης';
  document.getElementById('f-password-hint').textContent = u
    ? 'Αφήστε το κενό για να μείνει ο τρέχων κωδικός. Τουλάχιστον 12 χαρακτήρες.'
    : 'Τουλάχιστον 12 χαρακτήρες. Χωρίς κωδικό ο χρήστης δεν μπορεί να συνδεθεί.';
  if (u) {
    form.elements.name.value = u.name;
    form.elements.email.value = u.email;
    form.elements.role.value = u.role === 'CUSTOMER' ? 'STAFF' : u.role;
    form.elements.status.value = u.status;
  }
  dlg.showModal();
  form.elements.name.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  if (!body.password) delete body.password;
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const res = await apiJson(editing ? `/api/users/${editing.id}` : '/api/users', editing ? 'PATCH' : 'POST', body);
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    dlg.close();
    toast(editing ? 'Ο χρήστης αποθηκεύτηκε.' : 'Ο χρήστης προστέθηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

rows.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(items.find((u) => u.id === Number(ed.dataset.edit)));
  if (dl) {
    const u = items.find((x) => x.id === Number(dl.dataset.del));
    const ok = await confirmDialog({ title: 'Διαγραφή χρήστη;', message: `Ο λογαριασμός ${u.name} (${u.email}) θα διαγραφεί οριστικά.` });
    if (!ok) return;
    const res = await apiFetch(`/api/users/${u.id}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Ο χρήστης διαγράφηκε.');
    load();
  }
});

document.getElementById('newBtn').addEventListener('click', () => openEdit());
wireClose(dlg);
requireSession().then((user) => {
  me = user;
  load();
});
