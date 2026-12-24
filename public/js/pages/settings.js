window.Pages = window.Pages || {};
window.Pages.settings = () => {
  function render(){
    const appearance=Appearance.get();
    const choice=(key,title,desc)=>'<button class="choice" data-style="'+key+'" aria-pressed="'+(appearance.style===key)+'"><span class="preview preview-'+key+'"><i></i><i></i><i></i><i></i></span><strong>'+title+'</strong><span class="muted">'+desc+'</span></button>';
    const theme='<div class="segmented section-gap">'+[['light','Світла'],['dark','Темна'],['system','Системна']].map(([key,label])=>'<button data-theme="'+key+'" aria-pressed="'+(appearance.theme===key)+'">'+label+'</button>').join('')+'</div><p class="muted section-gap">Системна тема автоматично відповідає пристрою. Кнопка сонця або місяця вгорі перемикає на протилежну тему вручну.</p>';
    UI.main.innerHTML=UI.heading('Налаштування','Оформлення та дані')+'<div class="grid grid-2">'+UI.panel('Оформлення','<div class="settings-choice">'+choice('glass','Liquid Glass','Прозорі картки')+choice('minimal','Спокійний мінімалізм','Чисті поверхні')+'</div><h3 class="section-gap">Колірна тема</h3>'+theme)+UI.panel('Дані','<p class="muted section-gap">Усі записи поки зберігаються локально в браузері. Основна валюта — чеські крони (Kč).</p><div class="stack section-gap"><button class="btn wide" id="export">'+UI.icon('download')+' Експорт усіх даних</button><button class="btn danger wide" id="reset">'+UI.icon('trash')+' Очистити всі дані</button></div><p class="muted section-gap">Після повного очищення профілі та їхні записи буде видалено із цього браузера.</p>')+'</div>'+UI.panel('Про додаток','<div class="list">'+UI.row('home','Paws','Локальна версія · 0.1')+UI.row('note','Демонстраційні дані','При першому запуску показано два приклади профілів. За потреби їх можна видалити.')+'</div>');
    UI.main.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>Appearance.set({style:b.dataset.style}));
    UI.main.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>Appearance.set({theme:b.dataset.theme}));
    document.getElementById('export').onclick=()=>{
      const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),...Store.snapshot(),appearance:Appearance.get()},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='paws-backup-'+Store.today()+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);UI.notify('Резервний файл створено');
    };
    document.getElementById('reset').onclick=()=>UI.confirm('Очистити всі дані?','Усі профілі, вага, витрати, події, нотатки й нагадування будуть видалені.',()=>UI.confirm('Підтвердити остаточно?','Після цієї дії локальні дані неможливо повернути з додатка.',()=>{Store.clear();Router.go('pets');},'Очистити все'),'Продовжити');
  }
  render();
};
