window.Pages = window.Pages || {};
window.Pages.feed = () => {
  const pet=UI.requirePet();if(!pet)return;
  let filter=UI.main.querySelector('select[name=filter]')?.value || 'all';
  let outgoingList;
  function animateChange(update) {
    outgoingList?.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !UI.main.animate) {
      update();
      return;
    }
    const previous = UI.main.querySelector('.list');
    const bounds = previous.getBoundingClientRect();
    const old = previous.cloneNode(true);
    old.inert = true;
    old.setAttribute('aria-hidden', 'true');
    Object.assign(old.style, {
      position: 'fixed', top: bounds.top+'px', left: bounds.left+'px',
      width: bounds.width+'px', pointerEvents: 'none'
    });
    outgoingList = old;
    document.body.append(old);
    update();
    const fade = old.animate([{opacity:1},{opacity:0}], {duration:180, easing:'ease-out'});
    fade.onfinish = fade.oncancel = () => {
      old.remove();
      if (outgoingList === old) outgoingList = null;
    };
    UI.main.querySelector('.list').animate([
      {opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}
    ], {duration:240,easing:'ease-out'});
  }
  function updateList() {
    const list = UI.sorted(Store.records('events')).filter(x => filter === 'all' || x.type === filter);
    animateChange(() => {
      UI.main.querySelector('.list').innerHTML = eventRows(list);
      UI.bindDeletes('events', () => animateChange(render));
    });
  }
  function eventRows(list) {
    return list.length ? list.map(x=>UI.row(UI.eventTypes[x.type]?.[1],UI.eventTypes[x.type]?.[0]||'Подія',UI.date(x.date)+(x.note?' · '+x.note:''),UI.deleteButton(x.id))).join('') : UI.empty('За цим фільтром немає подій.');
  }
  function render(){
    const events=UI.sorted(Store.records('events'));
    const frequent=Object.keys(UI.eventTypes).filter(type=>events.some(x=>x.type===type)).slice(0,3);
    const metrics=frequent.map(type=>{const event=events.find(x=>x.type===type);const days=UI.elapsed(event.date);return UI.metric(UI.eventTypes[type][0],days===0?'Сьогодні':days+' дн.',UI.date(event.date));}).join('');
    const list=events.filter(x=>filter==='all'||x.type===filter);
    UI.main.innerHTML=UI.heading('Стрічка',pet.name+' · історія догляду',UI.button('Подія','add-event'))+(metrics?'<div class="grid grid-3">'+metrics+'</div>':'')+
      '<div class="section-gap">'+UI.panel('Події','<div class="section-gap">'+UI.select('Фільтр','filter',[['all','Усі події'],...UI.eventOptions()],filter,true)+'</div><div class="list">'+eventRows(list)+'</div>')+'</div>';
    ChoicePicker.enhance(UI.main);
    UI.main.querySelector('select[name=filter]').onchange = event => {
      filter = event.target.value;
      updateList();
    };
    document.getElementById('add-event').onclick=()=>UI.openForm('Нова подія',UI.select('Тип','type',UI.eventOptions(),'',true)+UI.field('Дата','date','date',Store.today(),'required max="'+Store.today()+'"')+'<label class="field">Коментар<textarea name="note" placeholder="Необов’язково"></textarea></label>',v=>{Store.put('events',{petId:pet.id,type:v.type,date:v.date+'T12:00:00',note:v.note.trim()});filter='all';animateChange(render);UI.notify('Подію додано');});
    UI.bindDeletes('events',()=>animateChange(render));
  }
  render();
};
