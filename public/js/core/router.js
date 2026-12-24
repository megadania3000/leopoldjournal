// Hosted pages use ordinary links. Opening index.html directly uses a single
// file origin so every section can share the same local data and preferences.
window.Router = (() => {
  const routes = {
    profile: { file: 'index.html', title: 'Профіль' },
    weight: { file: 'weight.html', title: 'Вага' },
    feed: { file: 'feed.html', title: 'Стрічка' },
    expenses: { file: 'expenses.html', title: 'Витрати' },
    plans: { file: 'plans.html', title: 'Плани й нотатки' },
    pets: { file: 'pets.html', title: 'Мої улюбленці' },
    settings: { file: 'settings.html', title: 'Налаштування' }
  };
  const fromFile = location.protocol === 'file:';
  let current = document.body.dataset.page || 'profile';
  let pendingAdd = false;
  function scrollToTop() {
    window.scrollTo(0, 0);
    const scroll = document.querySelector('.app-scroll');
    if (scroll) scroll.scrollTop = 0;
  }
  function render(page = current) {
    current = routes[page] ? page : 'profile';
    document.body.dataset.page = current;
    document.title = routes[current].title + ' — Paws';
    renderedPet = Store.active()?.id;
    UI.header();
    window.Pages[current]();
    updateMobileFade?.();
  }
  let outgoing, profileTransition;
  let renderedPet = Store.active()?.id;
  function switchSection(page) {
    if (page === current && renderedPet === Store.active()?.id) {
      render(page);
      return;
    }
    profileTransition?.skipTransition();
    profileTransition = null;
    const managingPets = page === 'pets' || current === 'pets';
    const indicator = document.querySelector('.nav-indicator');
    const animate = UI.main.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const before = animate && indicator?.getBoundingClientRect();
    outgoing?.remove();
    UI.main.getAnimations?.().forEach(animation => animation.cancel());
    if (managingPets && animate && document.startViewTransition && !pendingAdd) {
      const transition = document.startViewTransition(() => {
        render(page);
        scrollToTop();
      });
      profileTransition = transition;
      transition.finished.then(() => {
        if (profileTransition === transition) profileTransition = null;
      });
      return;
    }
    if (animate && !managingPets) {
      const bounds = UI.main.getBoundingClientRect();
      const old = document.createElement('div');
      outgoing = old;
      old.className = 'main';
      old.inert = true;
      old.setAttribute('aria-hidden', 'true');
      Object.assign(old.style, {
        position: 'fixed', top: bounds.top+'px', left: bounds.left+'px',
        width: bounds.width+'px', pointerEvents: 'none', viewTransitionName: 'none'
      });
      old.append(...UI.main.childNodes);
      old.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
      if (matchMedia('(max-width: 699px)').matches) {
        const viewport = document.querySelector('.app-scroll').getBoundingClientRect();
        old.style.clipPath = 'inset(0 0 '+Math.max(0, bounds.bottom-viewport.bottom)+'px 0)';
      }
      document.body.append(old);
      old.animate([{opacity: 1}, {opacity: 0}], {duration: 260, easing: 'ease-in-out'})
        .onfinish = () => {
          old.remove();
          if (outgoing === old) outgoing = null;
        };
    }
    const changedPet = renderedPet !== Store.active()?.id;
    render(page);
    scrollToTop();
    if (animate && changedPet) {
      document.querySelector('.pet-switch')?.animate(
        [{opacity: 0, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}],
        {duration: 260, easing: 'ease-out'}
      );
    }
    if (!animate) return;
    const next = document.querySelector('.nav-indicator');
    if (before && next) {
      const after = next.getBoundingClientRect();
      next.animate([
        { transform: 'translate('+(before.left-after.left)+'px,'+(before.top-after.top)+'px)' },
        { transform: 'none' }
      ], { duration: 200, easing: 'ease-out' });
    }
    UI.main.animate([
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: 260, easing: 'ease-in-out' });
  }
  function fromHash() {
    const [page, action] = location.hash.slice(1).split('/');
    pendingAdd = page === 'pets' && action === 'new';
    switchSection(routes[page] ? page : 'profile');
  }
  function go(page, add = false) {
    if (!routes[page]) return;
    if (page === 'profile' && current === page) {
      switchSection(page);
      return;
    }
    if (!fromFile) {
      location.href = routes[page].file + (add ? '#new' : '');
      return;
    }
    const hash = '#' + page + (add ? '/new' : '');
    if (location.hash === hash) {
      pendingAdd = add;
      switchSection(page);
    } else {
      location.hash = hash;
    }
  }
  function consumeAdd() {
    const add = pendingAdd;
    pendingAdd = false;
    if (add) {
      try { history.replaceState(null, '', fromFile ? '#pets' : location.pathname + location.search); }
      catch { /* Optional URL cleanup. */ }
    }
    return add;
  }
  let updateMobileFade;
  function setupMobileFade() {
    const scroll = document.querySelector('.app-scroll');
    const mobile = matchMedia('(max-width: 699px)');
    function update() {
      const remaining = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight;
      const visible = mobile.matches && remaining > 2;
      scroll.classList.toggle('has-bottom-fade', visible);
      if (visible) scroll.style.setProperty('--fade-length', Math.min(44, remaining + 8)+'px');
    }
    updateMobileFade = update;
    scroll.addEventListener('scroll', update, {passive: true});
    mobile.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    window.addEventListener('pagereveal', update);
    const observer = new ResizeObserver(update);
    observer.observe(scroll);
    observer.observe(UI.main);
    update();
  }
  function setupHostedNavigation() {
    const desktop = matchMedia('(min-width: 700px) and (prefers-reduced-motion: no-preference)');
    const fromSite = document.referrer.startsWith(location.origin+'/');
    const root = document.documentElement;
    const marker = 'paws:desktop-navigation';
    let target, previous;
    try {
      [target, previous] = (sessionStorage.getItem(marker) || '').split(':');
      sessionStorage.removeItem(marker);
    } catch { /* Referrer still works without storage. */ }

    // Keep the first frame hidden until the new document can actually paint.
    let leaving = false;
    if (desktop.matches && (target === current || fromSite)) {
      root.classList.add('desktop-pending');
    }
    window.addEventListener('pageshow', event => {
      leaving = false;
      root.classList.remove('desktop-leaving');
      if (event.persisted && desktop.matches) root.classList.add('desktop-pending');
      if (!root.classList.contains('desktop-pending')) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (leaving) return;
        root.classList.remove('desktop-pending');
        if (!desktop.matches || target !== current || !previous || event.persisted) return;
        const links = [...document.querySelectorAll('.app-nav a.nav-link')];
        const old = links.find(link => link.pathname === (previous === 'profile' ? '/' : '/' + previous));
        const active = document.querySelector('.nav-link[aria-current="page"]');
        if (old && active) {
          const dy = old.getBoundingClientRect().top - active.getBoundingClientRect().top;
          active.querySelector('.nav-indicator')?.animate?.(
            [{transform: 'translateY(' + dy + 'px)'}, {transform: 'none'}],
            {duration: 300, easing: 'ease-out'}
          );
        }
      }));
    });

    document.addEventListener('click', async event => {
      if (!desktop.matches || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('.app-nav a.nav-link');
      if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin) return;
      const page = link.pathname.replace(/^\/|\/$/g, '') || 'profile';
      if (!Object.hasOwn(routes, page) || page === current) return;
      event.preventDefault();
      if (leaving) return;
      leaving = true;
      root.classList.add('desktop-leaving');
      root.classList.remove('desktop-pending');
      const fade = UI.main.getAnimations?.().find(a => a.transitionProperty === 'opacity');
      if (fade) await fade.finished.catch(() => {});
      try { sessionStorage.setItem(marker, page + ':' + current); } catch { /* Optional. */ }
      location.assign(link.href);
      // Restore the old page if navigation fails or the user stops loading.
      setTimeout(() => {
        leaving = false;
        root.classList.remove('desktop-leaving');
      }, 4000);
    });

    window.addEventListener('pagereveal', event => {
      if (!event.viewTransition && fromSite &&
          matchMedia('(max-width: 699px) and (prefers-reduced-motion: no-preference)').matches) {
        document.querySelector('.app-scroll').animate?.([{opacity: 0}, {opacity: 1}], {duration: 260, easing: 'ease-out'});
      }
    });
  }
  function start() {
    setupMobileFade();
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (fromFile && current !== 'profile') {
      location.replace('index.html#' + current + (location.hash === '#new' ? '/new' : ''));
      return;
    }
    if (fromFile) {
      window.addEventListener('hashchange', fromHash);
      document.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
        const href = link.getAttribute('href');
        const [file, fragment] = href.split('#');
        const page = Object.keys(routes).find(key => routes[key].file === file);
        if (!page) return;
        event.preventDefault();
        go(page, fragment === 'new');
      });
      fromHash();
    } else {
      window.addEventListener('pageshow', scrollToTop);
      setupHostedNavigation();
      pendingAdd = current === 'pets' && location.hash === '#new';
      render();
    }
  }
  return { start, go, refresh: () => render(), consumeAdd };
})();
window.Router.start();
