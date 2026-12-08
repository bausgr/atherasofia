// Shared session helpers for the signed-in admin pages. Load with <script src="/js/auth.js"></script>.
// Tokens live in httpOnly cookies; this script never sees them.

let refreshing = null;

/** CSRF double-submit: the server sets a readable csrf_token cookie; echo it in a header on every API call. */
function csrfHeaders() {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? { 'X-CSRF-Token': decodeURIComponent(match[1]) } : {};
}

/** Adds the CSRF header to fetch options (used for every request, including GETs, for simplicity). */
function withCsrf(options = {}) {
  return { ...options, headers: { ...csrfHeaders(), ...options.headers } };
}

/**
 * POST /api/auth/refresh once, even if several requests hit 401 at the same time.
 * Across tabs a Web Lock makes refreshes take turns: the server treats a second use of a rotated token as theft
 * and signs out everywhere, so a tab that waited sends the new cookie the first tab received instead.
 */
function refreshSession() {
  if (!refreshing) {
    const send = () => fetch('/api/auth/refresh', withCsrf({ method: 'POST' })).then((res) => res.ok);
    refreshing = (navigator.locks ? navigator.locks.request('admin-session-refresh', send) : send())
      .catch(() => false)
      .finally(() => (refreshing = null));
  }
  return refreshing;
}

/** fetch() for the API: on 401 it renews the session once and retries; if that fails it goes to sign-in. */
async function apiFetch(url, options = {}) {
  let res = await fetch(url, withCsrf(options));
  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(url, withCsrf(options));
  }
  if (res.status === 401) {
    window.location.replace('/admin/');
    throw new Error('Δεν έχετε συνδεθεί');
  }
  return res;
}

const ROLE_LABELS = { ADMIN: 'Διαχειριστής', STAFF: 'Προσωπικό', CUSTOMER: 'Πελάτης' };

function fillUser(user) {
  const initials = user.name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toLocaleUpperCase('el');
  document.querySelectorAll('[data-user-name]').forEach((el) => (el.textContent = user.name));
  document.querySelectorAll('[data-user-first-name]').forEach((el) => (el.textContent = user.name.split(' ')[0]));
  document.querySelectorAll('[data-user-initials]').forEach((el) => (el.textContent = initials));
  document.querySelectorAll('[data-user-email]').forEach((el) => (el.textContent = user.email));
  document.querySelectorAll('[data-user-role]').forEach((el) => (el.textContent = ROLE_LABELS[user.role] || user.role));
}

/** Shows the page with a message in place of the content, when the session check cannot finish. */
function showSessionError(message) {
  const main = document.querySelector('main');
  if (main) {
    main.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'form-error';
    p.setAttribute('role', 'alert');
    p.textContent = message;
    main.append(p);
  }
  document.body.classList.remove('invisible');
}

/** Call on page load: shows the page once the session is confirmed, else redirects to sign-in. */
async function requireSession() {
  let res;
  try {
    res = await apiFetch('/api/auth/me');
  } catch (err) {
    // apiFetch already redirects to sign-in on 401; anything else is a network failure.
    if (err.message !== 'Δεν έχετε συνδεθεί') showSessionError('Δεν υπάρχει σύνδεση με τον διακομιστή. Ελέγξτε το διαδίκτυο και ανανεώστε τη σελίδα.');
    throw err;
  }
  if (!res.ok) {
    showSessionError('Η σελίδα δεν φορτώθηκε (σφάλμα διακομιστή). Ανανεώστε τη σελίδα σε λίγο.');
    throw new Error(`Session check failed (${res.status})`);
  }
  const { user } = await res.json();
  fillUser(user);
  document.body.classList.remove('invisible');

  const logoutForm = document.getElementById('logoutForm');
  if (logoutForm) {
    logoutForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await fetch('/api/auth/logout', withCsrf({ method: 'POST' })).catch(() => {});
      window.location.replace('/admin/');
    });
  }
  return user;
}
