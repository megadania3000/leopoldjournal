// Only explicitly marked selects receive the custom picker.
// iPhone and iPad continue to use their native controls.
window.ChoicePicker = (() => {
  function sync(select, trigger, label) {
    const selected = select.selectedOptions[0];
    const value = selected?.textContent || 'Вибрати';
    trigger.querySelector('span').textContent = value;
    trigger.setAttribute('aria-label', label + ': ' + value);
  }
  function open(select, trigger, label) {
    const dialog = document.createElement('dialog');
    let close = () => dialog.close();
    dialog.className = 'choice-dialog surface';
    dialog.setAttribute('aria-labelledby','choice-title');
    dialog.innerHTML = '<div class="row-between"><h2 id="choice-title"></h2><button class="square choice-close" type="button" aria-label="Закрити">×</button></div><div class="choice-options" role="group"></div><button class="btn wide choice-cancel" type="button">Скасувати</button>';
    dialog.querySelector('#choice-title').textContent=label;
    const options=dialog.querySelector('.choice-options');
    for (const option of select.options) {
      const button=document.createElement('button');
      button.type='button';
      button.className='choice-option';
      button.disabled=option.disabled;
      button.setAttribute('aria-pressed',String(option.selected));
      const title=document.createElement('span');
      title.textContent=option.textContent;
      button.append(title);
      if(option.selected)button.insertAdjacentHTML('beforeend',UI.icon('check'));
      button.onclick=()=>{
        select.value=option.value;
        sync(select,trigger,label);
        select.dispatchEvent(new Event('change',{bubbles:true}));
        close();
      };
      options.append(button);
    }
    dialog.querySelector('.choice-close').onclick=()=>close();
    dialog.querySelector('.choice-cancel').onclick=()=>close();
    dialog.addEventListener('close',()=>{dialog.remove();trigger.focus()},{once:true});
    document.body.append(dialog);
    if (document.body.dataset.page === 'expenses') close = UI.showPetDialog(dialog);
    else dialog.showModal();
  }
  function inlinePicker(select) {
    const field = select.closest('label');
    const label = field.firstChild.textContent.trim();
    const id = select.name + '-options';
    const wrapper = document.createElement('div');
    wrapper.className = 'field species-picker';
    wrapper.innerHTML = '<span></span><button type="button" class="date-trigger" aria-expanded="false" aria-controls="'+id+'"><span></span>'+UI.icon('chevron')+'</button><div id="'+id+'" role="group" inert></div>';
    const trigger = wrapper.querySelector('button');
    const list = wrapper.querySelector('[role=group]');
    if (select.name === 'eventType') trigger.setAttribute('aria-describedby', 'event-help');
    list.setAttribute('aria-label', label);
    wrapper.firstElementChild.textContent = label;
    field.replaceWith(wrapper);
    select.hidden = true;
    wrapper.append(select);
    function toggle(open) {
      list.inert = !open;
      trigger.setAttribute('aria-expanded', String(open));
    }
    function refresh() {
      sync(select, trigger, label);
      for (const item of list.children) {
        item.setAttribute('aria-pressed', String(item.value === select.value));
      }
    }
    for (const option of select.options) {
      const item = document.createElement('button');
      item.type = 'button';
      item.value = option.value;
      item.className = 'choice-option';
      item.textContent = option.textContent;
      item.insertAdjacentHTML('beforeend', UI.icon('check'));
      item.onclick = () => {
        select.value = item.value;
        refresh();
        toggle(false);
        trigger.focus();
        select.dispatchEvent(new Event('change', {bubbles:true}));
      };
      list.append(item);
    }
    refresh();
    trigger.onclick = () => toggle(list.inert);
    wrapper.onfocusout = event => {
      if (!wrapper.contains(event.relatedTarget)) toggle(false);
    };
    wrapper.onkeydown = event => {
      if (event.key === 'Escape' && !list.inert) {
        event.preventDefault();
        event.stopPropagation();
        toggle(false);
        trigger.focus();
      }
    };
    (wrapper.closest('form') || wrapper.parentElement).addEventListener('pointerdown', event => {
      if (!wrapper.contains(event.target)) toggle(false);
    });
  }
  function enhance(form) {
    const species = form.querySelector('select[name=species][data-custom-choice]');
    if (['feed', 'plans'].includes(document.body.dataset.page)) {
      form.querySelectorAll('select[data-custom-choice]').forEach(inlinePicker);
      return;
    }
    if (species) inlinePicker(species);
    if(DatePicker.usesNative)return;
    for(const select of form.querySelectorAll('select[data-custom-choice]')){
      if (select === species) continue;
      const label=select.closest('label')?.firstChild?.textContent.trim()||'Вибір';
      const trigger=document.createElement('button');
      trigger.type='button';
      trigger.className='date-trigger choice-trigger';
      trigger.setAttribute('aria-haspopup','dialog');
      trigger.innerHTML='<span></span>'+UI.icon('chevron');
      select.hidden=true;
      select.after(trigger);
      sync(select,trigger,label);
      trigger.onclick=()=>open(select,trigger,label);
    }
  }
  return { enhance };
})();
