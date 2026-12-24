// Direct file preview and hosted journal use separate stores.
window.Store = (() => {
  const key = 'paws-data-v1';
  const uid = () => globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2);
  const localDate = (date = new Date()) => {
    const pad = n => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  };
  function daysAgo(n) {
    const date = new Date();
    date.setDate(date.getDate() - n);
    return localDate(date);
  }
  function later(n) { return daysAgo(-n); }
  const empty = () => ({ version: 1, activePet: null, pets: [], weights: [], expenses: [], events: [], notes: [], reminders: [] });
  function demo() {
    const data = empty();
    data.activePet = 'leopold';
    data.pets = [
      { id: 'leopold', name: 'Леопольд', species: 'cat', breed: 'Домашній кіт', birth: '2022-05-14', adopted: '2022-08-03', avatar: 'assets/leopold.png', minWeight: 4.55, maxWeight: 5.05, demo: true },
      { id: 'bruno', name: 'Бруно', species: 'dog', breed: 'Дворняжка-компаньйон', birth: '2023-10-02', adopted: '2024-01-20', avatar: '', minWeight: null, maxWeight: null, demo: true }
    ];
    data.weights = [[85,4.62],[68,4.73],[50,4.68],[36,4.79],[17,4.80],[3,4.85]].map(([days, weight]) => ({ id: uid(), petId: 'leopold', weight, date: daysAgo(days) + 'T09:15:00' }));
    data.weights.push({ id: uid(), petId: 'bruno', weight: 12.4, date: daysAgo(2) + 'T10:00:00' });
    data.expenses = [[3,'food',850,'Сухий корм'],[6,'food',450,'Паучі'],[11,'litter',540,'Наповнювач'],[18,'vet',820,'Огляд у клініці'],[20,'other',180,'Іграшка'],[35,'food',1100,'Корм']].map(([days, category, amount, note]) => ({ id: uid(), petId: 'leopold', category, amount, currency: 'CZK', note, date: daysAgo(days) }));
    data.events = [[3,'food','Нова пачка'],[11,'litter','Повна заміна'],[18,'vet','Плановий огляд'],[24,'trip','']].map(([days,type,note]) => ({ id: uid(), petId: 'leopold', type, note, date: daysAgo(days) + 'T12:00:00' }));
    data.events.push({ id: uid(), petId: 'bruno', type: 'walk', note: 'Парк', date: daysAgo(0) + 'T08:30:00' });
    data.notes = [{ id: uid(), petId: 'leopold', title: 'Режим годування', text: '60 г сухого корму на день. Розділити на два прийоми.', date: daysAgo(3) },{ id: uid(), petId: 'leopold', title: 'Ветеринар', text: 'На наступний прийом взяти попередні результати аналізів та історію ваги.', date: daysAgo(18) }];
    data.reminders = [{ id: uid(), petId: 'leopold', title: 'Замінити наповнювач', date: later(3), repeat: 14, eventType: 'litter', completed: false },{ id: uid(), petId: 'leopold', title: 'Візит до ветеринара', date: later(23), repeat: 0, eventType: 'vet', completed: false },{ id: uid(), petId: 'leopold', title: 'Зважити Леопольда', date: later(11), repeat: 14, eventType: '', completed: false }];
    data.expenses.push({ id: uid(), petId: 'bruno', category: 'food', amount: 490, currency: 'CZK', note: 'Корм для собак', date: localDate() });
    data.notes.push({ id: uid(), petId: 'bruno', title: 'Прогулянки', text: 'Уранці та ввечері.', date: localDate() });
    data.reminders.push({ id: uid(), petId: 'bruno', title: 'Купити корм', date: later(5), repeat: 0, eventType: '', completed: false });
    return data;
  }
  const cloud = window.PawsSync;
  const names = ['pets','weights','expenses','events','notes','reminders'];
  let data;
  if (cloud) {
    data = cloud.materialize(empty());
    try { data.activePet = localStorage.getItem('paws-active'); } catch {}
    data.activePet = active()?.id || null;
  } else {
    try { data = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
    if (!data || !Array.isArray(data.pets)) { data = demo(); persist(); }
  }
  const collections = ['weights','expenses','events','notes','reminders'];
  for (const name of collections) if (!Array.isArray(data[name])) data[name] = [];
  function persist() {
    try {
      if (cloud) localStorage.setItem('paws-active',data.activePet || '');
      else localStorage.setItem(key, JSON.stringify(data));
    }
    catch { /* The open page remains usable if local storage is unavailable. */ }
  }
  function active() { return data.pets.find(p => p.id === data.activePet) || data.pets[0] || null; }
  function select(id) { if (data.pets.some(p => p.id === id)) { data.activePet = id; persist(); } }
  function records(name, id = active()?.id) { return data[name].filter(item => item.petId === id); }
  function put(name, record) {
    const item = { ...record, id: record.id || uid() };
    const index = data[name].findIndex(x => x.id === item.id);
    if (index >= 0) data[name][index] = item;
    else data[name].push(item);
    cloud?.enqueue(name+':'+item.id,item);
    persist();
    return item;
  }
  function remove(name, id) { data[name] = data[name].filter(x => x.id !== id); cloud?.enqueue(name+':'+id,null); persist(); }
  function addPet(pet) { const result = put('pets', pet); select(result.id); return result; }
  function removePet(id) {
    if (cloud) {
      cloud.enqueue('pets:'+id,null);
      for (const name of collections)
        for (const item of records(name,id)) cloud.enqueue(name+':'+item.id,null);
    }
    data.pets = data.pets.filter(p => p.id !== id);
    for (const name of collections) data[name] = data[name].filter(item => item.petId !== id);
    if (data.activePet === id) data.activePet = data.pets[0]?.id || null;
    persist();
  }
  function clear() {
    if (cloud) {
      cloud.enqueue('reset',null);
      for (const name of names)
        for (const item of data[name]) cloud.enqueue(name+':'+item.id,null);
    }
    data = empty();
    persist();
  }
  function reload() {
    const next = cloud.materialize(empty());
    next.activePet = next.pets.some(p => p.id === data.activePet) ? data.activePet : next.pets[0]?.id || null;
    if (JSON.stringify(data) === JSON.stringify(next)) return;
    data = next;
    Router.refresh();
  }
  function snapshot() { return JSON.parse(JSON.stringify(data)); }
  return { reload, active, select, records, put, remove, addPet, removePet, clear, snapshot, today: localDate, later, uid, pets: () => [...data.pets] };
})();

