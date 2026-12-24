// Each entry has its own persistent outbox slot, shared between tabs.
window.PawsSync = (() => {
  if (location.protocol === 'file:') return null;
  const prefix = 'paws-sync-v1:';
  const entries = new Map();
  let clock = 0, busy = false, again = false, dirty = false, failed = false;
  let status = 'Очікуємо на синхронізацію';
  function report(message) {
    status = failed ? 'Бракує доступу до локального сховища. Не закривай сторінку.' : message;
    const label = document.getElementById('sync-status');
    if (label) label.textContent = status;
  }
  function accept(entry, persist = true) {
    const {key,rev} = entry;
    const old = entries.get(key);
    if (old && (old.rev > rev || (old.rev === rev && (!old.pending || entry.pending)))) return;
    clock = Math.max(clock, Number(rev.split('-')[0]));
    entries.set(key,entry);
    if (old?.rev !== rev) dirty = true;
    if (persist) {
      try {
        const saved = JSON.parse(localStorage.getItem(prefix+key));
        if (saved && saved.rev > rev) return accept(saved,false);
        localStorage.setItem(prefix+key,JSON.stringify(entry));
      } catch { failed = true; }
    }
  }
  function load() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix)) accept(JSON.parse(localStorage.getItem(key)),false);
      }
    } catch { failed = true; }
  }
  load();
  function materialize(data) {
    const reset = entries.get('reset')?.rev || '';
    const prefs = {};
    for (const {key,value,rev} of entries.values()) {
      if (key === 'theme' || key === 'style') prefs[key] = value;
      else if (value && rev > reset) data[key.split(':')[0]].push(value);
    }
    const ids = new Set(data.pets.map(p => p.id));
    for (const name of ['events','weights','expenses','notes','reminders'])
      data[name] = data[name].filter(item => ids.has(item.petId));
    data.pets.sort((a,b) => a.id.localeCompare(b.id));
    const appearance = Appearance.get();
    if (Object.keys(prefs).some(k => prefs[k] !== appearance[k])) Appearance.set(prefs,true);
    dirty = false;
    return data;
  }
  function refresh() {
    if (!dirty || !window.Router || document.querySelector('dialog[open]')) return;
    Store.reload();
  }
  function enqueue(key,value) {
    clock = Math.max(clock+1,Date.now());
    const refreshPending = dirty;
    accept({key,value,rev:clock+'-'+Store.uid(),pending:true});
    dirty = refreshPending;
    report('Зберігаємо зміни…');
    schedule();
  }
  let timer, lastCheck = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(sync, 40);
  }
  async function sync() {
    clearTimeout(timer);
    if (busy) { again = true; return; }
    lastCheck = Date.now();
    busy = true;
    const all = [...entries.values()];
    const changes = all.filter(x => x.pending).slice(0,50).map(({key,value,rev}) => ({key,value,rev}));
    const known = Object.fromEntries(all.map(x => [x.key,x.rev]));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),15000);
    try {
      const res = await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({known,changes}),signal:controller.signal,cache:'no-store'});
      if (!res.ok) throw Error(String(res.status));
      const {confirmed,remote} = await res.json();
      for (const entry of [...confirmed,...remote]) accept(entry);
      if (confirmed.some((x,i) => x.rev > changes[i].rev)) UI.notify('Застосовано новішу зміну з іншого пристрою');
      refresh();
      if ([...entries.values()].some(x => x.pending)) again = true;
      report(again ? 'Зберігаємо зміни…' : 'Синхронізовано');
    } catch (error) {
      report(error.message === '400' ? 'Перевір дані. Сервер відхилив зміни.' :
        changes.length ? 'Зміни чекають на надсилання' : 'Немає зв’язку із сервером');
      if (changes.length && !document.hidden) UI.notify(status);
    } finally {
      clearTimeout(timeout);
      busy = false;
      if (again) { again = false; schedule(); }
    }
  }
  addEventListener('storage', e => {
    if (e.key?.startsWith(prefix) && e.newValue) {
      accept(JSON.parse(e.newValue),false);
      refresh();
    }
  });
  document.addEventListener('close', () => setTimeout(refresh,0),true);
  // Opening another internal HTML section should only use the shared cache.
  // An explicit reload, a new visit or a return from background checks KV.
  let shown = false;
  function onReturn() {
    if (shown && !document.hidden && !busy && Date.now()-lastCheck > 1000) schedule();
  }
  addEventListener('pageshow', event => {
    shown = true;
    load();
    refresh();
    const navigation = performance.getEntriesByType('navigation')[0];
    const internal = navigation?.type === 'navigate' &&
      document.referrer.startsWith(location.origin+'/');
    if (!internal || event.persisted || [...entries.values()].some(x => x.pending)) schedule();
    else lastCheck = Date.now();
  });
  addEventListener('focus',onReturn);
  addEventListener('online',schedule);
  document.addEventListener('visibilitychange',onReturn);
  async function backup() {
    const response = await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({known:{},changes:[]}),cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Backup unavailable');
    const {remote} = await response.json();
    for (const entry of remote) accept(entry);
    refresh();
    return {kv:Object.fromEntries(remote.map(entry => ['paws:'+entry.key,entry])),
      pending:[...entries.values()].filter(entry => entry.pending)};
  }
  return { materialize, enqueue, sync, backup, status: () => status };
})();
