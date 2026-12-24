window.Pages = window.Pages || {};
window.Pages.weight = () => {
  const pet = UI.requirePet();
  if (!pet) return;
  const periodKey = 'paws-weight-period:' + pet.id;
  let period = 'all';
  const filters = [['30','Місяць'],['90','3 міс.'],['180','6 міс.'],['365','Рік'],['all','Увесь час']];
  try {
    const saved = sessionStorage.getItem(periodKey);
    if (filters.some(([id]) => id === saved)) period = saved;
  } catch {}
  function chart(items,currentPet) {
    if(items.length<2)return UI.empty('Додай щонайменше два зважування, щоб побачити графік.');
    const values=[...items].reverse();
    const normal=Number.isFinite(currentPet.minWeight)&&Number.isFinite(currentPet.maxWeight);
    const low=Math.min(...values.map(x=>x.weight),normal?currentPet.minWeight:Infinity);
    const high=Math.max(...values.map(x=>x.weight),normal?currentPet.maxWeight:-Infinity);
    const pad=Math.max((high-low)*.14,.08), min=low-pad,max=high+pad;
    const left=52,right=426,top=13,bottom=153;
    const x=i=>left+(right-left)*i/(values.length-1);
    const y=n=>bottom-(n-min)/(max-min)*(bottom-top);
    let markup='<svg class="chart" viewBox="0 0 442 185" role="img" aria-label="Графік зміни ваги">';
    if(normal)markup+='<rect class="weight-zone" x="'+left+'" y="'+y(currentPet.maxWeight)+'" width="'+(right-left)+'" height="'+(y(currentPet.minWeight)-y(currentPet.maxWeight))+'" rx="5"/>';
    for(let i=0;i<4;i++){const value=min+(max-min)*i/3;markup+='<path class="chart-grid" d="M'+left+' '+y(value)+'H'+right+'"/><text x="0" y="'+(y(value)+4)+'">'+UI.number(value)+'</text>';}
    markup+='<path class="chart-line" d="'+values.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v.weight)).join(' ')+'"/>';
    markup+=values.map((v,i)=>'<circle class="chart-dot chart-point" data-record="'+UI.text(v.id)+'" cx="'+x(i)+'" cy="'+y(v.weight)+'" r="4"><title>'+UI.date(v.date)+' · '+UI.number(v.weight)+' кг</title></circle>').join('');
    markup+='<text x="'+left+'" y="176">'+new Date(values[0].date).toLocaleDateString('uk-UA',{day:'numeric',month:'short'})+'</text><text x="'+right+'" y="176" text-anchor="end">'+new Date(values.at(-1).date).toLocaleDateString('uk-UA',{day:'numeric',month:'short'})+'</text></svg>';
    return markup;
  }
  function summaryText(items) {
    if (!items.length) return '';
    const values = items.map(item => item.weight);
    return '<p class="muted section-gap">Мін. '+UI.number(Math.min(...values))+
      ' · макс. '+UI.number(Math.max(...values))+' кг</p>';
  }
  let frame;
  let periodObserver;
  function alignPeriod(controls) {
    const active = controls.querySelector('[aria-pressed=true]');
    if (!active) return;
    const first = controls.firstElementChild;
    controls.style.setProperty('--period-width', active.offsetWidth+'px');
    controls.style.setProperty('--period-offset', (active.offsetLeft-first.offsetLeft)+'px');
  }
  function changePeriod(next) {
    if (period === next) return;
    period = next;
    try { sessionStorage.setItem(periodKey, period); } catch {}
    const controls = UI.main.querySelector('.weight-periods');

    controls.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.period === period));
    });
    controls.classList.add('period-changed');
    alignPeriod(controls);
    const items = UI.sorted(Store.records('weights')).filter(item =>
      period === 'all' || UI.elapsed(item.date) <= Number(period));
    const target = UI.main.querySelector('.weight-chart');
    const previous = target.querySelector('svg');
    const summary = UI.main.querySelector('.weight-summary');
    cancelAnimationFrame(frame);
    target.innerHTML = chart(items, Store.active());
    const nextSummary = summaryText(items);
    if (summary.innerHTML !== nextSummary) summary.innerHTML = nextSummary;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !target.animate) return;

    const svg = target.querySelector('svg');
    if (!previous || !svg) {
      target.animate([{opacity: .85},{opacity: 1}], 160);
      return;
    }
    const prior = new Map(Array.from(previous.querySelectorAll('circle'), dot =>
      [dot.dataset.record, [dot.cx.baseVal.value, dot.cy.baseVal.value]]));
    const points = Array.from(svg.querySelectorAll('circle'), dot => {
      const end = [dot.cx.baseVal.value, dot.cy.baseVal.value];
      return {dot, end, start: prior.get(dot.dataset.record) || [52, end[1]]};
    });
    const line = svg.querySelector('.chart-line');
    const oldZone = previous.querySelector('.weight-zone');
    const zone = svg.querySelector('.weight-zone');
    const zoneBounds = oldZone && zone ? ['y', 'height'].map(name => ({
      name, start: Number(oldZone.getAttribute(name)), end: Number(zone.getAttribute(name))
    })) : [];
    const startTime = performance.now();
    function draw(now) {
      const progress = Math.max(0, Math.min(1, (now-startTime)/320));
      const t = 1-Math.pow(1-progress, 3);
      for (const {name, start, end} of zoneBounds) {
        zone.setAttribute(name, start + (end-start)*t);
      }
      line.setAttribute('d', points.map(({dot,start,end},i) => {
        const x = start[0]+(end[0]-start[0])*t;
        const y = start[1]+(end[1]-start[1])*t;
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
        return (i?'L':'M')+x+' '+y;
      }).join(' '));
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    draw(startTime);

  }
  function refreshWeight() {
    render();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !UI.main.animate) return;
    for (const element of UI.main.querySelectorAll('.weight-chart, .weight-summary, .list, #range')) {
      element.animate([{opacity: .3, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}],
        {duration: 240, easing: 'ease-out'});
    }
  }
  function render() {
    cancelAnimationFrame(frame);
    const p=Store.active(), all=UI.sorted(Store.records('weights'));
    const scoped=period==='all'?all:all.filter(x=>UI.elapsed(x.date)<=Number(period));
    const latest=all[0], normal=Number.isFinite(p.minWeight)&&Number.isFinite(p.maxWeight);
    const inRange=latest&&normal&&latest.weight>=p.minWeight&&latest.weight<=p.maxWeight;
    const summary=latest?'<div class="row-between"><div><p class="muted">Останнє зважування</p><div class="num">'+UI.number(latest.weight)+' кг</div><small>'+UI.date(latest.date)+'</small></div>'+(normal?'<span class="badge '+(inRange?'good':'warning')+'">'+(inRange?'У заданій зоні':'Поза заданою зоною')+'</span>':'')+'</div>':UI.empty('Ще немає зважувань.');
    const controls='<div class="segmented section-gap weight-periods" >'+filters.map(([id,label])=>'<button data-period="'+id+'" aria-pressed="'+(period===id)+'">'+label+'</button>').join('')+'</div>';
    const range=normal?'Заданий діапазон '+UI.number(p.minWeight)+'–'+UI.number(p.maxWeight)+' кг':'Діапазон не задано';
    const history=all.length?all.map((x,i)=>{const prev=all[i+1];const diff=prev?x.weight-prev.weight:null;return UI.row('scale',UI.number(x.weight)+' кг',UI.date(x.date)+' · '+UI.time(x.date),(diff!==null?'<span class="badge">'+(diff>0?'+':'')+UI.number(diff)+' кг</span>':'')+UI.deleteButton(x.id));}).join(''):UI.empty('Додай перше зважування.');
    UI.main.innerHTML=UI.heading('Вага',p.name,UI.button('Зважування','add-weight'))+'<div class="detail-layout">'+UI.panel('Динаміка','<div class="section-gap">'+summary+'</div>'+controls+'<div class="weight-chart">'+chart(scoped,p)+'</div>'+'<div class="row-between"><small>'+range+'</small><button class="link-btn" id="range">Змінити</button></div>'+'<div class="weight-summary">'+summaryText(scoped)+'</div>')+UI.panel('Історія зважувань','<div class="list">'+history+'</div>','<small>'+all.length+' записів</small>')+'</div>';
    const periodBar = UI.main.querySelector('.weight-periods');
    alignPeriod(periodBar);
    periodObserver?.disconnect();
    periodObserver = new ResizeObserver(() => alignPeriod(periodBar));
    periodObserver.observe(periodBar);
    UI.main.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{changePeriod(b.dataset.period)});
    document.getElementById('add-weight').onclick=()=>UI.openForm('Нове зважування',UI.field('Вага, кг','weight','number','','required min="0.01" max="200" step="0.01" inputmode="decimal"')+UI.field('Дата','date','date',Store.today(),'required max="'+Store.today()+'"'),values=>{const weight=Number(values.weight);if(!(weight>0))throw Error('Введи коректну вагу.');Store.put('weights',{petId:p.id,weight:Math.round(weight*100)/100,date:values.date===Store.today()?new Date().toISOString():values.date+'T12:00:00'});refreshWeight();UI.notify('Зважування збережено');});
    document.getElementById('range').onclick=()=>UI.openForm('Індивідуальний діапазон', '<p class="muted">Вкажи межі, погоджені з ветеринаром. Порожні поля прибирають заданий діапазон.</p>'+UI.field('Мінімум, кг','min','number',p.minWeight??'','min="0.01" step="0.01"')+UI.field('Максимум, кг','max','number',p.maxWeight??'','min="0.01" step="0.01"'),v=>{const min=v.min?Number(v.min):null,max=v.max?Number(v.max):null;if((min===null)!==(max===null)||min!==null&&min>=max)throw Error('Вкажи обидві межі. Мінімум має бути меншим за максимум.');Store.put('pets',{...p,minWeight:min,maxWeight:max});refreshWeight();UI.notify('Діапазон збережено');});
    UI.bindDeletes('weights',refreshWeight);
  }
  render();
};
