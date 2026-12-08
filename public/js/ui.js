// Small shared UI helpers for the admin pages. Load after auth.js.

/** Escape text before putting it into innerHTML. Use for every value that comes from the API. */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const dateFmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'short', year: 'numeric' });
function formatDate(iso) {
  return dateFmt.format(new Date(iso));
}

/** Class label as shown everywhere: "Γ΄ Λυκείου · Ομάδα Θετικών Σπουδών". */
function classLabel(c) {
  return c.subtitle ? `${c.title} · ${c.subtitle}` : c.title;
}

/** Short message in a live region at the bottom right. kind: 'success' | 'error'. */
function toast(message, kind = 'success') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.className = `fixed bottom-5 right-5 z-[70] max-w-sm rounded-md px-5 py-3 font-medium text-white shadow-lg ${kind === 'error' ? 'bg-danger' : 'bg-ink'}`;
  el.textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 4000);
}

/** Read an API error body as { error, fields }. */
async function readError(res) {
  const body = await res.json().catch(() => ({}));
  return { error: body.error || `Η ενέργεια απέτυχε (σφάλμα ${res.status}).`, fields: body.fields || {} };
}

/** Per-field errors in a form: the input named X gets the message in [data-field-error="X"]. */
function showFieldErrors(form, fields) {
  form.querySelectorAll('[data-field-error]').forEach((el) => {
    el.textContent = '';
    el.classList.add('hidden');
  });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  let first = null;
  for (const [name, messages] of Object.entries(fields || {})) {
    const input = form.elements[name];
    const error = form.querySelector(`[data-field-error="${name}"]`);
    if (!input || !error || !messages?.length) continue;
    input.setAttribute('aria-invalid', 'true');
    error.textContent = messages[0];
    error.classList.remove('hidden');
    first = first || input;
  }
  first?.focus();
  return Boolean(first);
}

/** Form-level error box ([data-form-error]) inside a form; empty message hides it. */
function showFormError(form, message) {
  const box = form.querySelector('[data-form-error]');
  if (!box) return;
  box.textContent = message || '';
  box.classList.toggle('hidden', !message);
}

/** Accessible confirm dialog. Resolves true if the user confirms. */
function confirmDialog({ title, message, confirmLabel = 'Διαγραφή' }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'm-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border-2 border-ink p-0';
    dialog.setAttribute('aria-labelledby', 'confirmTitle');
    dialog.innerHTML = `
      <form method="dialog" class="p-6 sm:p-8">
        <h2 id="confirmTitle" class="text-2xl font-black">${esc(title)}</h2>
        <p class="mt-3 text-graphite">${esc(message)}</p>
        <div class="mt-8 flex flex-wrap justify-end gap-2">
          <button value="cancel" class="btn btn-line">Ακύρωση</button>
          <button value="confirm" class="btn btn-danger">${esc(confirmLabel)}</button>
        </div>
      </form>`;
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'confirm');
      dialog.remove();
    });
    dialog.showModal();
  });
}

/** Debounce for search-as-you-type. */
function debounce(fn, ms = 250) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** JSON request through apiFetch (session renewal + CSRF header). */
function apiJson(url, method, body) {
  return apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

/** Closes a dialog from any [data-close] button inside it. */
function wireClose(dialog) {
  dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
}

/** A table row spanning all columns with a message (loading, empty, error). */
function messageRow(cols, text, kind = 'muted') {
  return `<tr><td colspan="${cols}" class="px-4 py-12 text-center ${kind === 'error' ? 'text-danger' : 'text-graphite'}">${esc(text)}</td></tr>`;
}

// Filter forms filter live; pressing Enter must not reload the page (no inline handlers: the CSP blocks them).
document.getElementById('filters')?.addEventListener('submit', (e) => e.preventDefault());
