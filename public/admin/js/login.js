// Sign-in page. Uses plain fetch (not apiFetch): a 401 here means "wrong password", not "session expired".
const notice = document.getElementById('notice');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const submitBtn = document.getElementById('submitBtn');

function showNotice(msg, kind) {
  notice.className = kind === 'error' ? 'form-error' : 'rounded-md bg-leaf px-4 py-3 font-medium';
  notice.textContent = msg;
}

document.getElementById('togglePw').addEventListener('click', function () {
  const show = passwordInput.type === 'password';
  passwordInput.type = show ? 'text' : 'password';
  this.setAttribute('aria-label', show ? 'Απόκρυψη κωδικού' : 'Εμφάνιση κωδικού');
  this.setAttribute('aria-pressed', String(show));
  this.firstElementChild.className = `fas ${show ? 'fa-eye-slash' : 'fa-eye'}`;
});

function setFieldError(input, message) {
  const error = document.getElementById(input.id + 'Error');
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  error.textContent = message || '';
  error.classList.toggle('hidden', !message);
}

function validate() {
  let firstInvalid = null;
  if (!emailInput.value.trim()) {
    setFieldError(emailInput, 'Γράψτε το email σας.');
    firstInvalid = emailInput;
  } else if (!emailInput.checkValidity()) {
    setFieldError(emailInput, 'Γράψτε ένα έγκυρο email, π.χ. onoma@example.gr.');
    firstInvalid = emailInput;
  } else setFieldError(emailInput, '');
  if (!passwordInput.value) {
    setFieldError(passwordInput, 'Γράψτε τον κωδικό σας.');
    firstInvalid = firstInvalid || passwordInput;
  } else setFieldError(passwordInput, '');
  return firstInvalid;
}

function csrfHeaders() {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match ? { 'X-CSRF-Token': decodeURIComponent(match[1]) } : {};
}

async function signIn() {
  submitBtn.disabled = true;
  showNotice('Σύνδεση…');
  try {
    // On Vercel the CDN serves this page without the csrf_token cookie; any API response sets it.
    if (!csrfHeaders()['X-CSRF-Token']) await fetch('/api/auth/me');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
      body: JSON.stringify({
        email: emailInput.value.trim(),
        password: passwordInput.value,
        remember: document.getElementById('remember').checked,
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      showNotice(body.error || 'Η σύνδεση απέτυχε. Δοκιμάστε ξανά.', 'error');
      passwordInput.focus();
      return;
    }
    showNotice('Συνδεθήκατε. Μετάβαση στον πίνακα ελέγχου…');
    window.location.replace('/admin/dashboard.html');
  } catch {
    showNotice('Δεν υπάρχει σύνδεση με τον διακομιστή. Δοκιμάστε ξανά.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// Already signed in? Skip the form.
fetch('/api/auth/me').then((res) => {
  if (res.ok) window.location.replace('/admin/dashboard.html');
});

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const firstInvalid = validate();
  if (firstInvalid) {
    showNotice('Διορθώστε τα πεδία που σημειώνονται.', 'error');
    firstInvalid.focus();
    return;
  }
  signIn();
});

[emailInput, passwordInput].forEach((input) =>
  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid')) setFieldError(input, '');
  }),
);
