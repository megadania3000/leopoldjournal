// iPhone and iPad retain their native date picker. The desktop and other
// touch platforms share the calendar styled alongside the rest of Paws.
window.DatePicker = (() => {
  const native = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const months = ['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
  const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];
  const formatter = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
  const format = key => formatter.format(new Date(key + 'T12:00:00'));

  function makeDate(year, month, day) {
    const result = new Date();
    result.setFullYear(year, month, day);
    result.setHours(12, 0, 0, 0);
    return result;
  }
  function keyOf(date) {
    return [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  function isAllowed(input, key) {
    return (!input.min || key >= input.min) && (!input.max || key <= input.max);
  }
  function updateButton(input, button) {
    button.querySelector('span').textContent = input.value ? format(input.value) : 'Вибрати дату';
    button.classList.toggle('empty-date', !input.value);
    button.setAttribute('aria-label', input.dataset.dateLabel + ': ' + (input.value ? format(input.value) : 'Вибрати дату'));
  }
  function open(input, trigger) {
    const picked = input.value || keyOf(new Date());
    const initial = new Date(picked+'T12:00:00');
    let year = initial.getFullYear();
    let month = initial.getMonth();
    let selectingMonth = false;
    const today = keyOf(new Date());
    const calendar = document.createElement('dialog');
    calendar.className = 'date-calendar surface';
    calendar.setAttribute('aria-labelledby', 'date-calendar-title');
    calendar.innerHTML = '<div class="row-between"><h2 id="date-calendar-title">Вибрати дату</h2><button class="square calendar-close" type="button" aria-label="Закрити календар"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+
      '<div class="calendar-toolbar"><button class="square calendar-prev" type="button" aria-label="Попередній місяць">‹</button><button class="calendar-month" type="button" aria-label="Вибрати місяць"></button><input class="calendar-year" type="number" min="1" max="9999" step="1" inputmode="numeric" aria-label="Рік"><button class="square calendar-next" type="button" aria-label="Наступний місяць">›</button></div>'+
      '<div class="calendar-weekdays" aria-hidden="true">'+weekdays.map(d=>'<span>'+d+'</span>').join('')+'</div><div class="calendar-grid" role="group" aria-label="Дні місяця"></div>'+
      '<div class="calendar-footer"><button type="button" class="btn calendar-today">Сьогодні</button><button type="button" class="btn calendar-cancel">Скасувати</button></div>';
    const grid = calendar.querySelector('.calendar-grid');
    const monthButton = calendar.querySelector('.calendar-month');
    const yearInput = calendar.querySelector('.calendar-year');
    const previous = calendar.querySelector('.calendar-prev');
    const next = calendar.querySelector('.calendar-next');
    const petDate = Boolean(trigger.closest('.pet-dialog'));
    let close = () => calendar.close();
    function choose(key) {
      if (!isAllowed(input,key)) return;
      input.value = key;
      updateButton(input,trigger);
      input.dispatchEvent(new Event('change',{bubbles:true}));
      close();
    }
    function monthAllowed(y,m) {
      const start = keyOf(makeDate(y,m,1));
      const end = keyOf(makeDate(y,m+1,0));
      return (!input.max || start <= input.max) && (!input.min || end >= input.min);
    }
    function move(delta) {
      const target = makeDate(year,month+delta,1);
      if (target.getFullYear()<1 || target.getFullYear()>9999 || !monthAllowed(target.getFullYear(),target.getMonth())) return;
      year=target.getFullYear();
      month=target.getMonth();
      selectingMonth=false;
      render(delta);
    }
    function render(direction = 0) {
      if (petDate && calendar.open && grid.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const element of [grid, monthButton]) {
          element.getAnimations().forEach(animation => animation.cancel());
          element.animate([
            {opacity: .3, transform: 'translateX('+(direction*14)+'px)'},
            {opacity: 1, transform: 'none'}
          ], {duration: 210, easing: 'ease-out'});
        }
      }
      monthButton.textContent=months[month] + ' ▾';
      monthButton.setAttribute('aria-expanded',String(selectingMonth));
      yearInput.value=year;
      const before=makeDate(year,month-1,1), after=makeDate(year,month+1,1);
      previous.disabled=before.getFullYear()<1 || !monthAllowed(before.getFullYear(),before.getMonth());
      next.disabled=after.getFullYear()>9999 || !monthAllowed(after.getFullYear(),after.getMonth());
      calendar.querySelector('.calendar-weekdays').hidden=selectingMonth;
      grid.classList.toggle('month-grid',selectingMonth);
      grid.setAttribute('aria-label',selectingMonth?'Місяці року':'Дні місяця');
      grid.replaceChildren();
      if(selectingMonth){
        months.forEach((name,index)=>{
          const button=document.createElement('button');
          button.type='button';button.textContent=name;button.disabled=!monthAllowed(year,index);
          button.className=index===month?'selected':'';
          button.onclick=()=>{month=index;selectingMonth=false;render()};
          grid.append(button);
        });
        return;
      }
      const offset=(makeDate(year,month,1).getDay()+6)%7;
      const last=makeDate(year,month+1,0).getDate();
      for(let index=0;index<42;index++){
        const day=index-offset+1;
        if(day<1||day>last){grid.append(document.createElement('span'));continue;}
        const key=keyOf(makeDate(year,month,day));
        const button=document.createElement('button');
        button.type='button';button.textContent=day;
        button.setAttribute('aria-label',format(key));
        button.setAttribute('aria-pressed',String(key===input.value));
        button.disabled=!isAllowed(input,key);
        if(key===today){button.classList.add('today');button.setAttribute('aria-current','date');}
        if(key===input.value)button.classList.add('selected');
        button.onclick=()=>choose(key);
        grid.append(button);
      }
    }
    function changeYear() {
      const candidate=Number(yearInput.value);
      const minimum=input.min?Number(input.min.slice(0,4)):1;
      const maximum=input.max?Number(input.max.slice(0,4)):9999;
      if(Number.isInteger(candidate)&&candidate>=minimum&&candidate<=maximum){
        year=candidate;
        if(!monthAllowed(year,month)){
          const valid=months.findIndex((_,index)=>monthAllowed(year,index));
          if(valid!==-1)month=valid;
        }
      }
      render();
    }
    previous.onclick=()=>move(-1);
    next.onclick=()=>move(1);
    monthButton.onclick=()=>{selectingMonth=!selectingMonth;render()};
    yearInput.onchange=changeYear;
    yearInput.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();changeYear();}};
    calendar.querySelector('.calendar-close').onclick=()=>close();
    calendar.querySelector('.calendar-cancel').onclick=()=>close();
    const todayButton=calendar.querySelector('.calendar-today');
    todayButton.disabled=!isAllowed(input,today);
    todayButton.onclick=()=>choose(today);
    calendar.addEventListener('close',()=>{calendar.remove();trigger.focus();},{once:true});
    document.body.append(calendar);
    render();
    if (petDate) close = UI.showPetDialog(calendar);
    else calendar.showModal();
  }
  function enhance(form) {
    if(native)return;
    form.querySelectorAll('input[type=date]').forEach(input=>{
      input.dataset.dateLabel=input.closest('label')?.textContent.trim()||'Дата';
      input.dataset.dateRequired=String(input.required);
      input.dataset.customDate='true';
      input.required=false;
      input.type='hidden';
      const button=document.createElement('button');
      button.type='button';
      button.className='date-trigger';
      button.setAttribute('aria-haspopup','dialog');
      button.innerHTML='<span></span>'+UI.icon('calendar');
      updateButton(input,button);
      input.after(button);
      button.onclick=()=>open(input,button);
    });
  }
  function validate(form) {
    for(const input of form.querySelectorAll('[data-custom-date]')){
      if((!input.value&&input.dataset.dateRequired==='true') || (input.value&&!isAllowed(input,input.value))){
        input.nextElementSibling.focus();
        throw Error('Вкажи коректну дату: '+input.dataset.dateLabel+'.');
      }
    }
  }
  return { enhance, validate, usesNative: native };
})();
