// Shell of the signed-in admin pages: sidebar, top bar, profile menu, mobile drawer.
// Usage: <body data-page="courses"> with <div id="sidebar-slot"></div> and <div id="header-slot"></div>,
// then load this script before auth.js. data-page marks the active menu item.

const NAV = [
  { section: 'Επισκόπηση' },
  { page: 'dashboard', href: '/admin/dashboard.html', icon: 'fa-gauge-high', label: 'Πίνακας ελέγχου' },
  { section: 'Περιεχόμενο ιστοσελίδας' },
  { page: 'curricula', href: '/admin/curricula.html', icon: 'fa-layer-group', label: 'Τάξεις' },
  { page: 'courses', href: '/admin/courses.html', icon: 'fa-book-open', label: 'Μαθήματα' },
  { page: 'services', href: '/admin/services.html', icon: 'fa-file-pdf', label: 'Υπηρεσίες' },
  { page: 'gallery', href: '/admin/gallery.html', icon: 'fa-images', label: 'Φωτογραφίες' },
  { page: 'news', href: '/admin/news.html', icon: 'fa-newspaper', label: 'Νέα' },
  { section: 'Διαχείριση' },
  { page: 'users', href: '/admin/users.html', icon: 'fa-user-shield', label: 'Χρήστες' },
];

function navHtml(active) {
  let html = '';
  let open = false;
  for (const item of NAV) {
    if (item.section) {
      if (open) html += '</ul>';
      html += `<p class="px-3 pb-2 ${html ? 'pt-6' : ''} text-sm font-bold text-white/60">${item.section}</p><ul class="space-y-0.5">`;
      open = true;
      continue;
    }
    const current = item.page === active ? ' aria-current="page"' : '';
    html += `<li><a href="${item.href}"${current} class="nav-link flex items-center gap-3 rounded-md px-3 py-2.5 min-h-11 hover:bg-white/5 hover:text-white">
      <i aria-hidden="true" class="fas ${item.icon} w-4 text-center"></i>${item.label}</a></li>`;
  }
  return html + '</ul>';
}

const SIDEBAR_HTML = (active) => `
<div id="backdrop" class="fixed inset-0 z-30 hidden bg-ink/60 lg:hidden" aria-hidden="true"></div>
<aside id="sidebar" class="invisible fixed inset-y-0 left-0 z-40 flex w-64 -translate-x-full flex-col bg-ink text-white/80 transition-transform duration-200 lg:visible lg:static lg:translate-x-0" aria-label="Πλαϊνό μενού">
  <div class="flex h-16 items-center justify-between border-b border-white/10 px-5">
    <a href="/admin/dashboard.html" class="flex items-center gap-3 text-white">
      <img src="/images/logo.png" alt="" width="709" height="302" class="h-11 w-auto rounded bg-white p-1">
      <span class="text-lg font-black leading-none">Διαχείριση</span>
    </a>
    <button type="button" id="sidebarClose" class="grid size-11 place-items-center rounded-md text-white/70 hover:text-white lg:hidden" aria-label="Κλείσιμο μενού"><i aria-hidden="true" class="fas fa-xmark"></i></button>
  </div>
  <nav class="flex-1 overflow-y-auto px-3 py-5" aria-label="Κύριο μενού">${navHtml(active)}</nav>
  <div class="border-t border-white/10 p-4">
    <a href="/" target="_blank" rel="noopener" class="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 hover:bg-white/5 hover:text-white"><i aria-hidden="true" class="fas fa-arrow-up-right-from-square w-4 text-center"></i>Προβολή ιστοσελίδας<span class="sr-only"> (νέα καρτέλα)</span></a>
  </div>
</aside>`;

const HEADER_HTML = `
<header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink/10 bg-white/90 px-4 backdrop-blur sm:px-6">
  <button type="button" id="sidebarToggle" class="-ml-1 grid size-11 place-items-center rounded-md text-graphite hover:bg-leaf lg:hidden" aria-label="Άνοιγμα μενού" aria-controls="sidebar" aria-expanded="false"><i aria-hidden="true" class="fas fa-bars text-lg"></i></button>
  <div class="relative ml-auto" id="profileWrap">
    <button type="button" id="profileBtn" class="flex min-h-11 items-center gap-2 rounded-md p-1.5 hover:bg-leaf" aria-expanded="false" aria-controls="profileMenu">
      <span class="grid size-8 place-items-center rounded-full bg-green text-sm font-bold text-ink" aria-hidden="true" data-user-initials></span>
      <span class="hidden font-medium md:inline" data-user-name></span>
      <span class="sr-only md:hidden"><span data-user-name></span>, μενού λογαριασμού</span>
      <i aria-hidden="true" class="fas fa-chevron-down hidden text-[10px] text-graphite md:inline"></i>
    </button>
    <div id="profileMenu" class="absolute right-0 z-30 mt-2 hidden w-56 rounded-lg border border-ink/10 bg-white py-1.5 shadow-lg">
      <p class="truncate px-4 py-2 text-sm text-graphite" data-user-email></p>
      <form id="logoutForm" action="/admin/" method="get">
        <button type="submit" class="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-danger hover:bg-danger/5 focus:bg-danger/5"><i aria-hidden="true" class="fas fa-arrow-right-from-bracket w-4"></i>Αποσύνδεση</button>
      </form>
    </div>
  </div>
</header>`;

(function renderShell() {
  const active = document.body.dataset.page;
  document.getElementById('sidebar-slot').outerHTML = SIDEBAR_HTML(active);
  document.getElementById('header-slot').outerHTML = HEADER_HTML;

  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('backdrop');
  const sidebarToggle = document.getElementById('sidebarToggle');
  const desktop = window.matchMedia('(min-width: 1024px)');
  function setSidebar(open) {
    sidebar.classList.toggle('-translate-x-full', !open);
    sidebar.classList.toggle('invisible', !open); // keeps the hidden drawer out of the tab order
    backdrop.classList.toggle('hidden', !open);
    sidebarToggle.setAttribute('aria-expanded', String(open));
  }
  function closeSidebar() {
    const hadFocus = sidebar.contains(document.activeElement);
    setSidebar(false);
    if (hadFocus && !desktop.matches) sidebarToggle.focus();
  }
  sidebarToggle.addEventListener('click', () => {
    setSidebar(true);
    document.getElementById('sidebarClose').focus();
  });
  document.getElementById('sidebarClose').addEventListener('click', closeSidebar);
  backdrop.addEventListener('click', closeSidebar);
  desktop.addEventListener('change', (e) => {
    if (e.matches) setSidebar(false);
  });

  const profileWrap = document.getElementById('profileWrap');
  const profileBtn = document.getElementById('profileBtn');
  const profileMenu = document.getElementById('profileMenu');
  function setMenu(open) {
    profileMenu.classList.toggle('hidden', !open);
    profileBtn.setAttribute('aria-expanded', String(open));
  }
  profileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setMenu(profileMenu.classList.contains('hidden'));
  });
  document.addEventListener('click', (e) => {
    if (!profileWrap.contains(e.target)) setMenu(false);
  });
  profileWrap.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !profileWrap.contains(e.relatedTarget)) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!profileMenu.classList.contains('hidden')) {
      setMenu(false);
      profileBtn.focus();
    } else if (sidebarToggle.getAttribute('aria-expanded') === 'true') {
      closeSidebar();
    }
  });
})();
