const grid = document.getElementById('grid');
const dlg = document.getElementById('editDlg');
const form = document.getElementById('editForm');
const input = document.getElementById('file');
const drop = input.closest('label');
const upErr = document.getElementById('upErr');
const upStatus = document.getElementById('upStatus');
const MAX_BYTES = 4 * 1024 * 1024;
let items = [];
let editing = null;

async function load() {
  const res = await apiFetch('/api/gallery');
  if (!res.ok) {
    grid.innerHTML = `<li class="col-span-full form-error">${esc((await readError(res)).error)}</li>`;
    return;
  }
  items = (await res.json()).items;
  grid.innerHTML = items.length
    ? items.map((it, i) => `<li class="card overflow-hidden">
        <div class="relative"><img src="${esc(it.imageUrl)}" alt="${esc(it.alt)}" loading="lazy" class="aspect-[3/4] w-full bg-leaf object-cover">
          <span class="absolute left-2 top-2 rounded bg-ink px-2 py-0.5 text-sm font-bold text-white"><span class="sr-only">Σειρά </span>#${it.order}</span>
          <div class="absolute right-2 top-2 flex gap-1.5">
            <button type="button" class="icon-btn-float" data-edit="${it.id}" aria-label="Επεξεργασία φωτογραφίας ${i + 1}"><i aria-hidden="true" class="fas fa-pen"></i></button>
            <button type="button" class="icon-btn-float hover:!text-danger" data-del="${it.id}" aria-label="Διαγραφή φωτογραφίας ${i + 1}"><i aria-hidden="true" class="fas fa-trash"></i></button>
          </div></div>
        <p class="line-clamp-2 p-3 text-sm text-graphite">${esc(it.alt)}</p></li>`).join('')
    : '<li class="col-span-full card p-8 text-center text-graphite">Δεν υπάρχουν φωτογραφίες. Η ενότητα «Οι χώροι μας» δεν εμφανίζεται μέχρι να ανεβάσετε μία.</li>';
}

async function addFiles(files) {
  const list = [...files];
  const bad = list.filter((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_BYTES);
  const good = list.filter((f) => !bad.includes(f));
  const errors = bad.map((f) => `${f.name}: επιτρέπονται μόνο JPG, PNG ή WebP έως 4 MB.`);
  let done = 0;
  for (const f of good) {
    upStatus.textContent = `Ανέβασμα ${done + 1} από ${good.length}…`;
    const data = new FormData();
    data.append('file', f);
    // A readable default description from the file name; edit it afterwards for screen readers.
    const alt = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (alt && !/^(img|image|dsc|photo)?\s*[0-9a-f\s]+(v)?$/i.test(alt)) data.append('alt', alt.slice(0, 200));
    const res = await apiFetch('/api/gallery', { method: 'POST', body: data });
    if (res.ok) done++;
    else errors.push(`${f.name}: ${(await readError(res)).error}`);
  }
  upStatus.textContent = done ? (done === 1 ? 'Η φωτογραφία ανέβηκε. Ελέγξτε την περιγραφή της.' : `Ανέβηκαν ${done} φωτογραφίες. Ελέγξτε τις περιγραφές τους.`) : '';
  upErr.classList.toggle('hidden', !errors.length);
  upErr.textContent = errors.length ? `Δεν ανέβηκαν ${errors.length} αρχεία. ${errors.join(' ')}` : '';
  input.value = '';
  if (done) load();
}

input.addEventListener('change', () => addFiles(input.files));
['dragover', 'dragenter'].forEach((t) => drop.addEventListener(t, (e) => {
  e.preventDefault();
  drop.classList.add('is-over');
}));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  addFiles(e.dataTransfer.files);
});

function openEdit(it) {
  editing = it;
  showFieldErrors(form, {});
  showFormError(form, '');
  document.getElementById('e-img').src = it.imageUrl;
  form.elements.alt.value = it.alt;
  form.elements.order.value = it.order;
  dlg.showModal();
  form.elements.alt.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  try {
    const res = await apiJson(`/api/gallery/${editing.id}`, 'PATCH', { alt: form.elements.alt.value, order: form.elements.order.value });
    if (!res.ok) {
      const { error, fields } = await readError(res);
      if (!showFieldErrors(form, fields)) showFormError(form, error);
      return;
    }
    dlg.close();
    toast('Η φωτογραφία αποθηκεύτηκε.');
    load();
  } finally {
    saveBtn.disabled = false;
  }
});

grid.addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]');
  const dl = e.target.closest('[data-del]');
  if (ed) openEdit(items.find((x) => x.id === Number(ed.dataset.edit)));
  if (dl) {
    const ok = await confirmDialog({ title: 'Διαγραφή φωτογραφίας;', message: 'Η φωτογραφία θα αφαιρεθεί από την ιστοσελίδα και θα διαγραφεί το αρχείο της.' });
    if (!ok) return;
    const res = await apiFetch(`/api/gallery/${dl.dataset.del}`, { method: 'DELETE' });
    if (!res.ok) return toast((await readError(res)).error, 'error');
    toast('Η φωτογραφία διαγράφηκε.');
    load();
  }
});

wireClose(dlg);
requireSession().then(load);
