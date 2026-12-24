window.Pages = window.Pages || {};
window.Pages.pets = () => {
  function render(){
    const active=Store.active();
    const cards=Store.pets().map(p=>{
      const weight=UI.sorted(Store.records('weights',p.id))[0];
      return '<article class="surface panel pet-card"><div class="row">'+UI.avatar(p)+'<div class="row-text"><h2>'+UI.text(p.name)+'</h2><p class="muted">'+UI.text(p.breed|| (p.species==='dog'?'Пес':'Кіт'))+'</p></div>'+(p.id===active?.id?'<span class="badge selected-marker">Обрано</span>':'')+'</div><div class="mini-dates"><div><small>Вік</small><b>'+UI.age(p.birth)+'</b><small>'+UI.date(p.birth)+'</small></div><div><small>З нами</small><b>'+UI.age(p.adopted)+'</b><small>'+UI.date(p.adopted)+'</small></div></div><div class="row-between"><small>Вага: '+(weight?UI.number(weight.weight)+' кг':'—')+'</small><div class="row"><button class="square" data-edit="'+UI.text(p.id)+'" aria-label="Редагувати профіль">'+UI.icon('edit')+'</button>'+UI.deleteButton(p.id,'Видалити профіль')+'</div></div><button class="btn primary wide section-gap" data-open="'+UI.text(p.id)+'">Відкрити профіль</button></article>';
    }).join('');
    UI.main.innerHTML=UI.heading('Мої улюбленці','Керування профілями',UI.button('Улюбленець','add-pet'))+'<div class="grid grid-2">'+(cards||UI.panel('Новий профіль',UI.empty('Додай свого першого улюбленця.')))+'</div>';
    document.getElementById('add-pet').onclick=()=>petForm();
    UI.main.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{Store.select(b.dataset.open);Router.go('profile');});
    UI.main.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>petForm(Store.pets().find(p=>p.id===b.dataset.edit)));
    UI.main.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{const p=Store.pets().find(x=>x.id===b.dataset.delete);UI.confirm('Видалити '+p.name+'?','Буде видалено профіль та всі його записи: вагу, витрати, події, нотатки й нагадування.',()=>removeProfile(p.id,b.closest('.pet-card')));});
  }
  function removeProfile(id, card) {
    const animate = card?.isConnected && card.animate &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const positions = new Map();
    if (animate) {
      for (const item of UI.main.querySelectorAll('.pet-card')) {
        positions.set(item.querySelector('[data-open]').dataset.open, item.getBoundingClientRect());
      }
    }
    Store.removePet(id);
    Router.refresh();
    if (!animate) return;

    const bounds = positions.get(id);
    card.inert = true;
    card.setAttribute('aria-hidden', 'true');
    Object.assign(card.style, {
      position: 'fixed', top: bounds.top+'px', left: bounds.left+'px',
      width: bounds.width+'px', pointerEvents: 'none'
    });
    document.body.append(card);
    const fade = card.animate([
      {opacity: 1, transform: 'none'},
      {opacity: 0, transform: 'translateY(-8px) scale(.96)'}
    ], {duration: 200, easing: 'ease-in'});
    fade.onfinish = fade.oncancel = () => card.remove();

    for (const item of UI.main.querySelectorAll('.grid-2 > .panel')) {
      const previous = positions.get(item.querySelector('[data-open]')?.dataset.open);
      const current = item.getBoundingClientRect();
      const start = previous
        ? {transform: 'translate('+(previous.left-current.left)+'px,'+(previous.top-current.top)+'px)'}
        : {opacity: 0};
      item.animate([start, {opacity: 1, transform: 'none'}], {
        duration: 260, easing: 'ease-out', delay: 100, fill: 'backwards'
      });
    }
  }
  function petForm(p={}){
    UI.openForm(p.id?'Редагувати профіль':'Новий улюбленець',UI.field('Ім’я','name','text',p.name||'','required maxlength="60"')+UI.select('Вид','species',[['cat','Кіт'],['dog','Пес']],p.species||'cat',true)+UI.field('Порода','breed','text',p.breed||'')+UI.field('Дата народження','birth','date',p.birth||'','required max="'+Store.today()+'"')+UI.field('Дата появи вдома','adopted','date',p.adopted||'','required max="'+Store.today()+'"'),v=>{if(v.birth>v.adopted)throw Error('Дата появи вдома не може передувати даті народження.');const name=v.name.trim();if(!name)throw Error('Введи ім’я.');const record={...p,...v,name,breed:v.breed.trim(),avatar:p.avatar||'',minWeight:p.minWeight??null,maxWeight:p.maxWeight??null};if(p.id)Store.put('pets',record);else Store.addPet(record);Router.refresh();UI.notify('Профіль збережено');});
  }
  render();
  if (Router.consumeAdd()) petForm();
};
