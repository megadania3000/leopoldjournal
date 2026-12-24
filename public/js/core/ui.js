window.UI = (() => {
  const icons = {
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    scale:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 10a5 5 0 0 1 10 0M12 9l2-3"/>',
    feed:'<path d="M7 5h14M7 12h14M7 19h14"/><circle cx="3" cy="5" r=".7"/><circle cx="3" cy="12" r=".7"/><circle cx="3" cy="19" r=".7"/>',
    wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M16 11h5v5h-5a2.5 2.5 0 0 1 0-5zM4 5l12-2"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m5 5h6"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m9.5 3.2-.5 2-1.6.9-2-.6-1.8 3.1 1.5 1.5v3.8l-1.5 1.5 1.8 3.1 2-.6 1.6.9.5 2h5l.5-2 1.6-.9 2 .6 1.8-3.1-1.5-1.5v-3.8l1.5-1.5-1.8-3.1-2 .6-1.6-.9-.5-2z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
    moon:'<path d="M20.9 13.4A9.1 9.1 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4z"/>',
    plus:'<path d="M12 5v14M5 12h14"/>', chevron:'<path d="m8 10 4 4 4-4"/>', check:'<path d="m5 12 4 4 10-10"/>',
    trash:'<path d="M3 6h18m-2 0-1 15H6L5 6m4 0V3h6v3M9 10v7m6-7v7"/>',
    edit:'<path d="m16 3 5 5-12 12-6 1 1-6zM14 5l5 5"/>',
    food:'<path d="M5 14h14l2 6H3zM6 4v5m6-5v5m6-5v5"/>',
    litter:'<path d="M3 7h18l-2 14H5zM8 7V3h8v4"/>',
    vet:'<path d="M12 21S3 16 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 7-9 12-9 12z"/><path d="M12 8v6m-3-3h6"/>',
    walk:'<circle cx="12" cy="4" r="2"/><path d="m10 9 3 3 4 1m-4-1-2 5-4 4m4-4 4 2 1 3M5 13l4-1 1-3"/>',
    trip:'<path d="m4 10 2-5h12l2 5M3 10h18v8H3zM6 18v2m12-2v2"/><circle cx="7" cy="14" r="1"/><circle cx="17" cy="14" r="1"/>',
    note:'<path d="M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5"/>', download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
    other:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    pill:'<path d="M9 4a5 5 0 0 1 7 0l4 4a5 5 0 0 1 0 7l-6 6a5 5 0 0 1-7 0l-4-4a5 5 0 0 1 0-7zM8 8l8 8"/>'
  };
  const icon = name => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (icons[name] || icons.other) + '</svg>';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text = escape;
  const date = value => value ? new Date(String(value).length === 10 ? value + 'T12:00:00' : value).toLocaleDateString('uk-UA',{day:'numeric',month:'long',year:'numeric'}) : '—';
  const time = value => new Date(value).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'});
  const money = n => new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2}).format(n) + ' Kč';
  const number = n => Number(n).toLocaleString('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2});
  const elapsed = value => Math.max(0, Math.round((new Date(Store.today()+'T12:00:00')-new Date(String(value).slice(0,10)+'T12:00:00'))/86400000));
  function age(value) {
    if (!value) return '—';
    const start = new Date(value+'T12:00:00'), end = new Date();
    let months = (end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()-(end.getDate()<start.getDate()?1:0);
    if (months < 1) return 'менше місяця';
    return [Math.floor(months/12)?Math.floor(months/12)+' р.':'',months%12?months%12+' міс.':''].filter(Boolean).join(' ');
  }
  const avatar = pet => '<span class="avatar">' + (pet?.avatar ? '<img alt="" src="'+escape(pet.avatar)+'">' : pet?.species === 'dog' ? '🐕' : '🐈') + '</span>';
  const nav = [['profile','index.html','home','Профіль'],['weight','weight.html','scale','Вага'],['feed','feed.html','feed','Стрічка'],['expenses','expenses.html','wallet','Витрати'],['plans','plans.html','calendar','Плани']];
  const categories = { food:{name:'Корм',icon:'food',color:'#7189c4'},litter:{name:'Наповнювач',icon:'litter',color:'#a9a1ca'},vet:{name:'Клініка / ліки',icon:'vet',color:'#78afa5'},other:{name:'Інше',icon:'other',color:'#d5a77d'} };
  const eventTypes = { litter:['Заміна наповнювача','litter'],food:['Поповнення корму','food'],vet:['Ветеринар','vet'],pill:['Приймання ліків','pill'],walk:['Прогулянка','walk'],trip:['Поїздка','trip'],other:['Інша подія','other'] };
  const main = document.getElementById('main');
  const modal = document.getElementById('modal');
  function header() {
    const pet = Store.active();
    document.getElementById('app-header').innerHTML = '<a class="brand" href="index.html"><img src="icon.svg" alt="">Paws</a><div class="header-actions"><div class="pet-menu-wrap"><button class="pet-switch surface" id="pet-switch" aria-controls="pet-menu" aria-expanded="false">'+(pet?avatar(pet)+'<span>'+text(pet.name)+'</span>':'<span>Улюбленці</span>')+icon('chevron')+'</button><div class="pet-menu" id="pet-menu" inert><div class="pet-menu-label">Мої улюбленці</div>'+Store.pets().map(p=>'<button data-pet="'+text(p.id)+'" aria-pressed="'+(p.id===pet?.id)+'">'+avatar(p)+'<span>'+text(p.name)+'</span>'+(p.id===pet?.id?'<span class="right">'+icon('check')+'</span>':'')+'</button>').join('')+'<div class="pet-menu-divider"></div><a href="pets.html#new">'+icon('plus')+' Додати улюбленця</a><a href="pets.html">'+icon('feed')+' Керувати профілями</a></div></div><a class="square surface" href="settings.html" aria-label="Налаштування">'+icon('settings')+'</a></div>';
    const menu = document.getElementById('pet-menu'), button = document.getElementById('pet-switch');
    const settingsLink = document.querySelector('.header-actions a[aria-label="Налаштування"]');
    const themeButton = document.createElement('button');
    themeButton.type = 'button';
    themeButton.className = 'square surface theme-toggle';
    settingsLink.before(themeButton);
    themeButton.innerHTML = icon('sun') + icon('moon');
    themeButton.firstElementChild.classList.add('sun-icon');
    themeButton.lastElementChild.classList.add('moon-icon');
    themeButton.onclick = Appearance.toggle;
    syncAppearance();
    button.addEventListener('click', () => setPetMenu(menu.inert));
    menu.querySelectorAll('[data-pet]').forEach(item => {
      item.onclick = () => {
        setPetMenu(false);
        Store.select(item.dataset.pet);
        window.Router.go('profile');
      };
    });
     document.getElementById('app-nav').className='app-nav surface';
    document.getElementById('app-nav').innerHTML = nav.map(([page,url,ico,label]) => {
      const active = document.body.dataset.page === page;
      const href = location.protocol === 'file:' ? url : page === 'profile' ? '/' : '/'+page;
      return '<a class="nav-link" href="'+href+'" '+(active?'aria-current="page"':'')+'>'+
        (active?'<span class="nav-indicator" aria-hidden="true"></span>':'')+
        icon(ico)+'<span>'+label+'</span></a>';
    }).join('');
  }
  function syncAppearance() {
    const appearance = Appearance.get();
    const themeButton = document.querySelector('.theme-toggle');
    const dark = document.documentElement.dataset.theme === 'dark';
    if(themeButton) {
      const label = dark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему';
      themeButton.setAttribute('aria-label',label);
      themeButton.title=label;

    }
    main.querySelectorAll('button[data-style]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.style===appearance.style)));
    main.querySelectorAll('button[data-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.theme===appearance.theme)));
  }
  document.addEventListener('paws:appearancechange',syncAppearance);
  function heading(title,subtitle,action='') { return '<div class="page-head"><div><h1>'+text(title)+'</h1><p class="page-sub">'+text(subtitle)+'</p></div>'+action+'</div>'; }
  function button(label,id,ico='plus') { return '<button class="btn primary" id="'+id+'">'+icon(ico)+text(label)+'</button>'; }
  function panel(title,body,action='') { return '<section class="surface panel"><div class="row-between"><h2>'+text(title)+'</h2>'+action+'</div>'+body+'</section>'; }
  function metric(label,value,detail='') { return '<div class="surface metric"><div class="metric-label">'+text(label)+'</div><div class="value num">'+text(value)+'</div><small>'+text(detail)+'</small></div>'; }
  function row(ico,title,detail='',right='') { return '<div class="list-row"><span class="icon-box">'+icon(ico)+'</span><div class="row-text"><h3>'+text(title)+'</h3><div class="muted">'+text(detail)+'</div></div>'+right+'</div>'; }
  function empty(label) { return '<div class="empty">'+icon('other')+'<p>'+text(label)+'</p></div>'; }
  function requirePet() {
    const pet=Store.active();
    if(!pet) main.innerHTML=heading('Мої улюбленці','Створи перший профіль')+panel('Почнемо?',empty('Поки немає жодного улюбленця.')+'<a class="btn primary wide" href="pets.html">'+icon('plus')+' Додати улюбленця</a>');
    return pet;
  }
  function notify(message) { const toast=document.getElementById('toast');toast.textContent=message;toast.hidden=false;clearTimeout(notify.timeout);notify.timeout=setTimeout(()=>toast.hidden=true,3200); }
  function field(label,name,type='text',value='',extra='') { return '<label class="field">'+text(label)+'<input name="'+name+'" type="'+type+'" value="'+text(value)+'" '+extra+'></label>'; }
  function select(label,name,options,selected='',custom=false) { return '<label class="field">'+text(label)+'<select name="'+name+'" '+(custom?'data-custom-choice':'')+'>'+options.map(([id,label])=>'<option value="'+text(id)+'" '+(id===selected?'selected':'')+'>'+text(label)+'</option>').join('')+'</select></label>'; }
  function showPetDialog(dialog) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hidden = {opacity: 0, transform: 'translateY(18px) scale(.98)'};
    const visible = {opacity: 1, transform: 'none'};
    let closing = false;
    function close() {
      if (closing) return;
      closing = true;
      dialog.oncancel = null;
      if (reduced || !dialog.animate) {
        dialog.close();
        return;
      }
      dialog.classList.add('closing');
      dialog.animate([visible, hidden], {duration: 180, easing: 'ease-in'}).onfinish = () => {
        dialog.close();
        dialog.classList.remove('closing');
      };
    }
    dialog.oncancel = event => {
      event.preventDefault();
      close();
    };
    dialog.classList.add('pet-dialog');
    dialog.showModal();
    if (!reduced && dialog.animate) {
      dialog.animate([hidden, visible], {duration: 240, easing: 'ease-out'});
    }
    return close;
  }
  function openForm(title,fields,onSave,saveLabel='Зберегти') {
    modal.innerHTML='<form><h2 id="modal-title">'+text(title)+'</h2>'+fields+'<div class="form-error" role="alert" hidden></div><div class="dialog-actions"><button class="btn" type="button" data-cancel>Скасувати</button><button class="btn primary" type="submit">'+text(saveLabel)+'</button></div></form>';
    const petForm = modal.querySelector('[name=species]') || ['feed', 'weight', 'expenses', 'plans'].includes(document.body.dataset.page);
    modal.classList.toggle('pet-dialog', Boolean(petForm));
    const form=modal.querySelector('form');
    DatePicker.enhance(form);
    ChoicePicker.enhance(form);
    form.onsubmit=e=>{e.preventDefault();const error=modal.querySelector('.form-error');try{DatePicker.validate(form);onSave(Object.fromEntries(new FormData(form)));close();}catch(err){error.textContent=err.message;error.hidden=false;}};
    const close = petForm ? showPetDialog(modal) : () => modal.close();
    modal.querySelector('[data-cancel]').onclick = close;
    if (!petForm) modal.showModal();
  }
  function confirm(title,message,onYes,label='Видалити') {
    modal.innerHTML='<form method="dialog"><h2 id="modal-title">'+text(title)+'</h2><p class="muted">'+text(message)+'</p><div class="dialog-actions"><button class="btn" value="cancel">Скасувати</button><button class="btn danger" type="button" data-yes>'+text(label)+'</button></div></form>';
    modal.classList.remove('pet-dialog');
    const yes = modal.querySelector('[data-yes]');
    if (!['settings', 'pets', 'feed', 'weight', 'expenses', 'plans'].includes(document.body.dataset.page) || !modal.animate ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) {
      yes.onclick = () => { modal.close(); onYes(); };
      modal.showModal();
      return;
    }
    const form = modal.querySelector('form');
    const hidden = { opacity: 0, transform: 'translateY(24px) scale(.98)' };
    const visible = { opacity: 1, transform: 'none' };
    let closing = false;
    function close(accepted) {
      if (closing) return;
      closing = true;
      modal.classList.add('closing');
      modal.animate([visible, hidden], { duration: 200, easing: 'ease-in' }).onfinish = () => {
        modal.oncancel = null;
        modal.close();
        modal.classList.remove('closing');
        if (accepted) onYes();
      };
    }
    form.onsubmit = event => {
      event.preventDefault();
      close(false);
    };
    modal.oncancel = event => {
      event.preventDefault();
      close(false);
    };

    yes.onclick = () => close(true);
    modal.showModal();
    modal.animate([hidden, visible], { duration: 240, easing: 'ease-out' });
  }
  const sorted = items => [...items].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const eventOptions = () => Object.entries(eventTypes).map(([id,[label]])=>[id,label]);
  function deleteButton(id,label='Видалити') { return '<button class="square danger" data-delete="'+text(id)+'" aria-label="'+text(label)+'">'+icon('trash')+'</button>'; }
  function bindDeletes(collection,render) { main.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>confirm('Видалити запис?','Ця дія видалить запис із локальної історії.',()=>{Store.remove(collection,b.dataset.delete);render();notify('Запис видалено');})); }
  function setPetMenu(open) {
    const menu = document.getElementById('pet-menu');
    const button = document.getElementById('pet-switch');
    if (!menu || !button) return;
    menu.inert = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('.pet-menu-wrap')) setPetMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.getElementById('pet-switch')?.getAttribute('aria-expanded') === 'true') {
      setPetMenu(false);
      document.getElementById('pet-switch').focus();
    }
  });
   return {showPetDialog,main,icon,text,date,time,money,number,elapsed,age,avatar,heading,button,panel,metric,row,empty,requirePet,notify,field,select,openForm,confirm,sorted,eventOptions,eventTypes,categories,deleteButton,bindDeletes,header};
})();

