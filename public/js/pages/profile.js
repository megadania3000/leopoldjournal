window.Pages = window.Pages || {};
window.Pages.profile = () => {
  const pet = UI.requirePet();
  if (!pet) return;
  const weights = UI.sorted(Store.records('weights'));
  const expenses = Store.records('expenses').filter(x => x.date.startsWith(Store.today().slice(0,7)));
  const next = Store.records('reminders').filter(x => !x.completed).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const history = UI.sorted([
    ...Store.records('events').map(x=>({date:x.date,title:UI.eventTypes[x.type]?.[0]||'Подія',icon:UI.eventTypes[x.type]?.[1]||'other',detail:x.note})),
    ...weights.map(x=>({date:x.date,title:'Зважування · '+UI.number(x.weight)+' кг',icon:'scale'}))
  ]).slice(0,4);
  const details = [pet.species === 'dog' ? 'Пес' : 'Кіт',pet.breed].filter(Boolean).join(' · ');
  UI.main.innerHTML='<div class="profile-hero">'+UI.avatar(pet)+'<div><h1>'+UI.text(pet.name)+'</h1><p class="page-sub">'+UI.text(details)+'</p></div></div><div class="profile-metrics">'+
    UI.metric('Вік',UI.age(pet.birth),'з '+UI.date(pet.birth))+
    UI.metric('З нами',UI.age(pet.adopted),'з '+UI.date(pet.adopted))+
    UI.metric('Остання вага',weights.length?UI.number(weights[0].weight)+' кг':'—',weights.length?UI.date(weights[0].date):'Немає записів')+
    UI.metric('Витрати за місяць',UI.money(expenses.reduce((s,x)=>s+x.amount,0)),new Date().toLocaleDateString('uk-UA',{month:'long'}))+
    UI.metric('Наступна справа',next?UI.date(next.date).replace(/ \d{4}.*$/,''):'—',next?.title||'Немає планів')+
    '</div><div class="detail-layout">'+UI.panel('Останні події','<div class="list">'+(history.length?history.map(x=>UI.row(x.icon,x.title,UI.date(x.date)+(x.detail?' · '+x.detail:''))).join(''):UI.empty('Поки немає подій.'))+'</div>','<a class="link-btn" href="feed.html">Стрічка →</a>')+
    UI.panel('Найближчі справи','<div class="list">'+(next?Store.records('reminders').filter(x=>!x.completed).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3).map(x=>UI.row('calendar',x.title,UI.date(x.date),x.date<Store.today()?'<span class="badge warning">Прострочено</span>':'')).join(''):UI.empty('Немає запланованих справ.'))+'</div>','<a class="link-btn" href="plans.html">Усі плани →</a>')+'</div>';
};
