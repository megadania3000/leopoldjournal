window.Pages = window.Pages || {};
window.Pages.expenses = () => {
  const pet=UI.requirePet();if(!pet)return;
  let scope='month',month=Store.today().slice(0,7),year=Store.today().slice(0,4),category=null;
  const view = UI.main.querySelector('[data-scope]') && UI.main.expenseView;
  if (view?.id === pet.id) ({scope,month,year,category} = view);
  const cats=Object.entries(UI.categories);
  const monthDate=key=>new Date(key+'-01T12:00:00');
  const monthLabel=key=>monthDate(key).toLocaleDateString('uk-UA',{month:'long',year:'numeric'});
  const shiftMonth=(key,n)=>{const d=monthDate(key);d.setMonth(d.getMonth()+n);return Store.today(d).slice(0,7)};
  const main = UI.main;
  const scopes = [['month','Місяць'],['year','Рік'],['all','За весь час']];
  const find = selector => main.querySelector(selector);
  function render(direction = 0) {
    main.expenseView = {id:pet.id,scope,month,year,category};
    const animate = Boolean(find(".expenses-ready")) && !matchMedia('(prefers-reduced-motion: reduce)').matches && Boolean(main.animate);
    const all=UI.sorted(Store.records('expenses'));
    const items=all.filter(x=>scope==='all'||x.date.startsWith(scope==='month'?month:year));
    const total=items.reduce((s,x)=>s+x.amount,0);
    const selectedTotal=category?items.filter(x=>x.category===category).reduce((s,x)=>s+x.amount,0):total;
    const previousKey=scope==='month'?shiftMonth(month,-1):String(Number(year)-1);
    const previous=all.filter(x=>x.date.startsWith(previousKey)).reduce((s,x)=>s+x.amount,0);
    const periodLabel=scope==='month'?monthLabel(month):scope==='year'?year+' рік':'За весь час';
    const delta=scope==='all'?items.length+' покупок':previous?(total-previous>0?'+':'')+UI.money(total-previous)+' до попереднього':'Без бази порівняння';
    let offset=0;
    const sums=cats.map(([key,meta])=>({key,meta,sum:items.filter(x=>x.category===key).reduce((s,x)=>s+x.amount,0)}));
    const visible=items.filter(x=>!category||x.category===category);
    const list=visible.map(x=>UI.row(UI.categories[x.category]?.icon,x.note||UI.categories[x.category]?.name,UI.date(x.date)+' · '+(UI.categories[x.category]?.name||'Інше'),'<strong class="money">'+UI.money(x.amount)+'</strong>'+UI.deleteButton(x.id))).join('');
    function updateText(selector, value) {
      const element = find(selector);
      if (element.textContent === value) return;
      element.textContent = value;
      if (animate) {
        const shift = selector === '.expense-label' ? direction*10 : 0;
        element.animate([{opacity:.55, transform:'translateX('+shift+'px)'},{opacity:1,transform:'none'}],
          {duration:220,easing:'ease-out'});
      }
    }
    const tabs = find('.expense-periods');
    tabs.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.scope === scope));
    });
    const selected = tabs.querySelector('[aria-pressed=true]');
    tabs.style.setProperty('--period-offset', (selected.offsetLeft-tabs.firstElementChild.offsetLeft)+'px');
    tabs.style.setProperty('--period-width', selected.offsetWidth+'px');
    const nav = find('.expense-nav');
    nav.classList.toggle('collapsed', scope === 'all');
    nav.inert = scope === 'all';
    updateText('.expense-label', periodLabel);
    updateText('.num.money', UI.money(total));
    updateText('.expense-delta', delta);
    updateText('.donut-center small', category ? UI.categories[category].name : 'Усього');
    updateText('.donut-center strong', UI.money(selectedTotal));
    find('#clear-filter').inert = !category;
    find('#clear-filter').classList.toggle('inactive', !category);
    for (const {key,meta,sum} of sums) {
      const length = total ? sum/total*100 : 0;
      const ring = find('circle[data-cat="'+key+'"]');
      const button = find('button[data-cat="'+key+'"]');
      ring.setAttribute('stroke-dasharray', length+' '+(100-length));
      ring.setAttribute('stroke-dashoffset', -offset);
      ring.setAttribute('opacity', category && category!==key ? '.35' : '1');
      ring.setAttribute('aria-label', meta.name+' '+Math.round(length)+'%');
      ring.setAttribute('aria-pressed', String(category===key));
      ring.setAttribute('tabindex', sum ? '0' : '-1');
      ring.style.pointerEvents = sum ? 'stroke' : 'none';
      ring.querySelector('title').textContent = meta.name+' · '+UI.money(sum);
      button.setAttribute('aria-pressed', String(category===key));
      updateText('button[data-cat="'+key+'"] strong', UI.money(sum));
      updateText('button[data-cat="'+key+'"] small', Math.round(length)+'%');
      offset += length;
    }
    updateText('.expense-count', visible.length+' записів');
    const operations = find('.list');
    const content = visible.length ? list : UI.empty('Немає витрат за цей період.');
    if (operations.dataset.content !== content) {
      const height = operations.getBoundingClientRect().height;
      operations.getAnimations().forEach(animation => animation.cancel());
      operations.innerHTML = content;
      operations.dataset.content = content;
      UI.bindDeletes('expenses',render);
      if (animate) {
        const end = operations.getBoundingClientRect().height;
        operations.animate([{height:height+'px',opacity:.65},{height:end+'px',opacity:1}],
          {duration:260,easing:'ease-in-out'});
      }
    }
  }
  const scopeTabs = '<div class="segmented expense-periods">'+scopes.map(([key,label]) =>
    '<button data-scope="'+key+'">'+label+'</button>').join('')+'</div>';
  const periodNav = '<div class="expense-nav"><div class="row-between"><button class="square" id="prev" aria-label="Попередній період">‹</button><strong class="expense-label"></strong><button class="square" id="next" aria-label="Наступний період">›</button></div></div>';
  const rings = cats.map(([key,meta]) => '<circle data-cat="'+key+'" role="button" cx="60" cy="60" r="43" pathLength="100" stroke="'+meta.color+'"><title></title></circle>').join('');
  const legend = cats.map(([key,meta]) => '<button data-cat="'+key+'"><i class="swatch" style="background:'+meta.color+'"></i><span>'+UI.text(meta.name)+'</span><span class="category-value"><strong></strong><br><small></small></span></button>').join('');
  main.innerHTML = UI.heading('Витрати', pet.name+' · чеські крони', UI.button('Витрата','add-expense'))+
    '<div class="detail-layout"><div class="flow">'+UI.panel('Підсумок','<div class="section-gap">'+scopeTabs+periodNav+
    '<div class="section-gap row-between"><div><small>Разом за період</small><div class="num money"></div></div><span class="badge expense-delta"></span></div></div>')+
    UI.panel('За категоріями','<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 120 120" aria-label="Витрати за категоріями"><circle cx="60" cy="60" r="43" stroke="var(--line)"/>'+rings+
    '</svg><div class="donut-center"><small></small><strong></strong></div></div><div class="legend">'+legend+'</div></div>',
    '<button class="link-btn inactive" id="clear-filter" inert>Показати всі</button>')+'</div>'+
    UI.panel('Операції','<div class="list"></div>','<small class="expense-count"></small>')+'</div>';
  render();
  main.querySelectorAll('[data-scope]').forEach(button => button.onclick = () => {
    if (scope === button.dataset.scope) return;
    scope = button.dataset.scope;
    category = null;
    render();
  });
  const move = n => {
    if (scope === 'month') month = shiftMonth(month,n);
    else year = String(Number(year)+n);
    render(n);
  };
  find('#prev').onclick = () => move(-1);
  find('#next').onclick = () => move(1);
  main.querySelectorAll('[data-cat]').forEach(button => {
    const change = () => {
      category = category === button.dataset.cat ? null : button.dataset.cat;
      render();
    };
    button.onclick = change;
    if (button.matches('circle')) button.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        change();
      }
    };
  });
  find('#clear-filter').onclick = () => { category = null; render(); };
  new ResizeObserver(() => {
    const tabs = main.querySelector('.expense-periods');
    if (!tabs) return;
    const active = tabs.querySelector('[aria-pressed=true]');
    tabs.style.setProperty('--period-offset', (active.offsetLeft-tabs.firstElementChild.offsetLeft)+'px');
    tabs.style.setProperty('--period-width', active.offsetWidth+'px');
  }).observe(find('.expense-periods'));
  find('.expense-periods').classList.add('ready');
  find('.detail-layout').classList.add('expenses-ready');
    document.getElementById('add-expense').onclick=()=>UI.openForm('Нова витрата',UI.field('Сума, Kč','amount','number','','required min="0.01" step="0.01"')+UI.select('Категорія','category',cats.map(([id,m])=>[id,m.name]),'food',true)+UI.field('Дата покупки','date','date',Store.today(),'required')+UI.field('Коментар','note','text','','placeholder="Наприклад, корм"'),v=>{const amount=Number(v.amount);if(!(amount>0))throw Error('Введи коректну суму.');Store.put('expenses',{petId:pet.id,amount:Math.round(amount*100)/100,currency:'CZK',category:v.category,date:v.date,note:v.note.trim()});month=v.date.slice(0,7);year=v.date.slice(0,4);category=null;render();UI.notify('Витрату збережено');});
};
