window.Pages = window.Pages || {};
window.Pages.plans = () => {
  const pet=UI.requirePet();if(!pet)return;
  let mode=UI.main.querySelector('[data-mode=notes][aria-pressed=true]')?'notes':'reminders';
  const tabs='<div class="segmented plan-tabs">'+[['reminders','Нагадування'],['notes','Нотатки']].map(([key,label])=>'<button data-mode="'+key+'" aria-pressed="'+(mode===key)+'">'+label+'</button>').join('')+'</div>';
  UI.main.innerHTML = UI.heading('Плани й нотатки',pet.name,UI.button('Нагадування','add-plan'))+
    tabs+'<div class="plan-content"></div>';
  const content = UI.main.querySelector('.plan-content');
  const controls = UI.main.querySelector('.plan-tabs');
  const add = document.getElementById('add-plan');
  let previousMode;
  function rows() {
    return Array.from(content.querySelectorAll('[data-delete]'), button => [
      button.dataset.delete, button.closest('.plan-row, .panel')
    ]);
  }
  function render(){
    const animate = previousMode && content.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const switching = previousMode !== mode;
    const old = new Map();
    if (animate && !switching) {
      for (const [id, row] of rows()) old.set(id, row.getBoundingClientRect());
    }
    const oldHeight = content.getBoundingClientRect().height;

    content.getAnimations().forEach(animation => animation.cancel());
    const records=mode==='reminders'?Store.records('reminders').sort((a,b)=>a.date.localeCompare(b.date)):UI.sorted(Store.records('notes'));
    const removed = animate && !switching ? rows().filter(([id]) => !records.some(item => item.id === id)) : [];
    let body;
    if(mode==='reminders'){
      const current=records.filter(x=>!x.completed);
      const done=records.filter(x=>x.completed).sort((a,b)=>Number(Boolean(b.completedAt))-Number(Boolean(a.completedAt)) || (b.completedAt||b.date).localeCompare(a.completedAt||a.date));
      const item=x=>'<div class="list-row plan-row '+(x.completed?'completed':'')+'"><div class="row-text"><h3>'+UI.text(x.title)+'</h3><span class="muted">'+(x.completed&&x.completedAt?'Виконано '+UI.date(x.completedAt)+' · '+UI.time(x.completedAt):UI.date(x.date)+(x.repeat?' · кожні '+x.repeat+' дн.':''))+'</span>'+(x.date<Store.today()&&!x.completed?'<span class="plan-overdue warning">Прострочено</span>':'')+'</div><div class="plan-actions"><button class="btn plan-complete" data-complete="'+UI.text(x.id)+'">'+(x.completed?'Повернути':'Виконано')+'</button><button class="link-btn danger" data-delete="'+UI.text(x.id)+'">Видалити</button></div></div>';
      body='<div class="flow section-gap">'+UI.panel('Найближчі справи','<div class="list">'+(current.length?current.map(item).join(''):UI.empty('Немає запланованих справ.'))+'</div>')+(done.length?UI.panel('Виконані','<div class="list">'+done.map(item).join('')+'</div>'):'')+'</div>';
    }else{
      body='<div class="grid grid-2 section-gap">'+(records.length?records.map(x=>UI.panel(x.title,'<p class="note-card section-gap">'+UI.text(x.text)+'</p><p class="muted section-gap">'+UI.date(x.date)+'</p>','<div class="row"><button class="square" data-edit="'+UI.text(x.id)+'" aria-label="Редагувати">'+UI.icon('edit')+'</button>'+UI.deleteButton(x.id)+'</div>')).join(''):UI.panel('Нотатки',UI.empty('Додай першу нотатку.')))+'</div>';
    }
    if (switching) {
      controls.style.setProperty('--selected', mode === 'notes' ? 1 : 0);
      controls.querySelectorAll('button').forEach(button =>
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
      add.innerHTML = UI.icon('plus') + (mode === 'reminders' ? 'Нагадування' : 'Нотатка');
    }
    content.innerHTML = body;
    if (animate) {
      for (const [id, row] of removed) {
        const bounds = old.get(id);
        row.inert = true;
        Object.assign(row.style, {position:'fixed',top:bounds.top+'px',left:bounds.left+'px',
          width:bounds.width+'px',pointerEvents:'none'});
        document.body.append(row);
        const fade = row.animate([{opacity:1},{opacity:0,transform:'scale(.96)'}], {duration:180,easing:'ease-in'});
        fade.onfinish = fade.oncancel = () => row.remove();
      }
      const height = content.getBoundingClientRect().height;
      content.animate([{height:oldHeight+'px'}, {height:height+'px'}], {duration:260,easing:'ease-in-out'});
      if (switching) {
        content.firstElementChild.animate([
          {opacity:0,transform:'translateX('+(mode==='notes'?14:-14)+'px)'},
          {opacity:1,transform:'none'}
        ], {duration:260,easing:'ease-out'});
      } else {
        for (const [id, row] of rows()) {
          const before = old.get(id);
          const after = row.getBoundingClientRect();
          const start = before ? {transform:'translate('+(before.left-after.left)+'px,'+(before.top-after.top)+'px)'}
            : {opacity:0,transform:'translateY(8px)'};
          row.animate([start,{opacity:1,transform:'none'}], {duration:260,easing:'ease-out'});
        }
      }
    }
    previousMode = mode;
    UI.main.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>noteForm(records.find(x=>x.id===b.dataset.edit)));
    UI.main.querySelectorAll('[data-complete]').forEach(b=>b.onclick=()=>{
      const item=records.find(x=>x.id===b.dataset.complete);
      const successor = records.find(x => x.id === item.nextId);
      if (item.completed) {
        if (successor && !successor.completed) Store.remove('reminders', successor.id);
        if (item.eventId) Store.remove('events', item.eventId);
        Store.put('reminders', {...item, completed:false, completedAt:null, eventId:null,
          nextId:successor?.completed ? successor.id : null});
      } else {
        const completedAt = new Date().toISOString();
        const completed = {...item, completed:true, completedAt};
        if (item.eventType) {
          completed.eventId = Store.put('events', {id:'done-'+item.id,petId:pet.id, type:item.eventType,
            date:completedAt, note:item.title+' · виконано нагадування'}).id;
        }
        if (item.repeat && !successor) {
          const next = new Date(Math.max(Date.now(), new Date(item.date+'T12:00:00').getTime()));
          next.setDate(next.getDate()+Number(item.repeat));
          // Two devices completing the same occurrence must generate the same successor.
          const series = item.series || item.id;
          const occurrence = (item.occurrence || 0) + 1;
          completed.nextId = Store.put('reminders', {id:series+'_'+occurrence,series,occurrence,petId:pet.id, title:item.title,
            repeat:item.repeat, eventType:item.eventType, date:Store.today(next), completed:false}).id;
        }
        Store.put('reminders', completed);
      }
      render();UI.notify('Стан справи оновлено');
    });
    UI.bindDeletes(mode,render);
  }
  controls.querySelectorAll('button').forEach(button => button.onclick = () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    render();
  });
  add.onclick = () => mode === 'reminders' ? reminderForm() : noteForm();
  function noteForm(item={}){
    UI.openForm(item.id?'Редагувати нотатку':'Нова нотатка',UI.field('Назва','title','text',item.title||'','required maxlength="100"')+'<label class="field">Текст<textarea name="text" required>'+UI.text(item.text||'')+'</textarea></label>',v=>{Store.put('notes',{...item,petId:pet.id,title:v.title.trim(),text:v.text.trim(),date:Store.today()});render();UI.notify('Нотатку збережено');});
  }
  function reminderForm(){
    UI.openForm('Нове нагадування',UI.field('Назва','title','text','','required')+UI.field('Дата','date','date',Store.today(),'required')+UI.field('Повторювати кожні N днів (0 — один раз)','repeat','number','0','min="0" max="3650" step="1"')+UI.select('Подія у стрічці','eventType',[['','Не додавати'],...UI.eventOptions()],'',true)+'<small id="event-help">Запис з’явиться, коли позначиш нагадування виконаним.</small>',v=>{Store.put('reminders',{petId:pet.id,title:v.title.trim(),date:v.date,repeat:Number(v.repeat)||0,eventType:v.eventType,completed:false});render();UI.notify('Нагадування створено');});
  }
  render();
};
