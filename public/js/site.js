// Public site behaviour: programme tabs, photo carousel, mobile menu, map, contact form.
(function () {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Programme tabs (WAI-ARIA tabs: arrow keys, Home and End move between classes).
  const tabs = document.querySelector('[data-programmes] [role="tablist"]');
  if (tabs) {
    const all = () => [...tabs.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      all().forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      tab.focus();
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    };
    tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (tab) select(tab);
    });
    tabs.addEventListener('keydown', (e) => {
      const list = all();
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(list[(next + list.length) % list.length]);
    });
  }

  // Photo carousel: scroll-snap track with previous/next buttons.
  const gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    const track = gallery.querySelector('[data-track]');
    const step = () => (track.querySelector('.gal-item')?.getBoundingClientRect().width ?? 300) + 24;
    const behavior = reduceMotion ? 'auto' : 'smooth';
    gallery.querySelector('[data-prev]').addEventListener('click', () => track.scrollBy({ left: -step(), behavior }));
    gallery.querySelector('[data-next]').addEventListener('click', () => track.scrollBy({ left: step(), behavior }));
  }

  // Mobile menu.
  const toggle = document.querySelector('[data-nav-toggle]');
  const menu = document.getElementById('site-menu');
  if (toggle && menu) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      menu.dataset.open = String(open);
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.dataset.open === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  // Map of the two branches (Leaflet + OpenStreetMap). Without Leaflet the addresses above still say it all.
  const mapEl = document.querySelector('[data-map]');
  if (mapEl && window.L) {
    const points = JSON.parse(mapEl.dataset.map);
    const map = L.map(mapEl, { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      // OpenStreetMap refuses tiles without a Referer; the site's Referrer-Policy is no-referrer, so allow the origin here.
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const markers = points.map((p) => L.marker([p.lat, p.lng], { title: p.name, alt: p.name }).addTo(map).bindPopup(Object.assign(document.createElement('span'), { textContent: p.name })));
    map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [40, 40], maxZoom: 16 });
  }

  // Contact form: JSON to /api/contact with the CSRF header; errors appear under their fields.
  const form = document.querySelector('[data-contact]');
  if (form) {
    const status = form.querySelector('[data-status]');
    const button = form.querySelector('button[type="submit"]');
    const csrf = () => {
      const m = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    };
    const showErrors = (fields) => {
      let first = null;
      for (const name of ['name', 'email', 'phone', 'message']) {
        const input = form.elements[name];
        const err = document.getElementById(`c-${name}-err`);
        const msg = fields?.[name]?.[0];
        err.hidden = !msg;
        err.textContent = msg || '';
        if (msg) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        if (msg && !first) first = input;
      }
      first?.focus();
      return Boolean(first);
    };
    const localErrors = () => {
      const f = {};
      const v = (n) => form.elements[n].value.trim();
      if (v('name').length < 2) f.name = ['Γράψτε το ονοματεπώνυμό σας.'];
      if (!form.elements.email.checkValidity() || !v('email')) f.email = ['Γράψτε ένα έγκυρο email.'];
      if (v('message').length < 10) f.message = ['Γράψτε το μήνυμά σας (τουλάχιστον 10 χαρακτήρες).'];
      return f;
    };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.textContent = '';
      if (showErrors(localErrors())) return;
      button.disabled = true;
      button.textContent = 'Αποστολή…';
      try {
        const data = Object.fromEntries(['name', 'email', 'phone', 'message', 'website'].map((n) => [n, form.elements[n].value]));
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() },
          body: JSON.stringify(data),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          form.reset();
          showErrors({});
          status.textContent = 'Το μήνυμά σας στάλθηκε. Θα επικοινωνήσουμε μαζί σας σύντομα.';
        } else if (!showErrors(body.fields)) {
          status.textContent = body.error || 'Το μήνυμα δεν στάλθηκε. Δοκιμάστε ξανά σε λίγο.';
        }
      } catch {
        status.textContent = 'Δεν υπάρχει σύνδεση. Ελέγξτε το διαδίκτυο και δοκιμάστε ξανά.';
      } finally {
        button.disabled = false;
        button.textContent = 'Αποστολή μηνύματος';
      }
    });
  }
})();
