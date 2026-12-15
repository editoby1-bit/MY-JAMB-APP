(() => {
  'use strict';
  const zone = 'Africa/Lagos';
  const fmt = new Intl.DateTimeFormat('en-GB',{timeZone:zone,weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
  const day = (y,m,d) => Date.UTC(y,m-1,d)/86400000;
  const exam = day(2027,3,15);
  const notices = [
    [day(2026,12,20),'Mock exam selection closes 20 December 2026.'],
    [day(2027,1,15),'UTME ePIN sales close 15 January 2027.'],
    [day(2027,1,17),'UTME registration closes 17 January 2027.'],
    [day(2027,2,20),'The optional mock UTME is scheduled for 20 February 2027.'],
    [exam,'UTME is scheduled to begin 15 March 2027.']
  ];
  function refresh() {
    const now = new Date();
    const p = Object.fromEntries(parts.formatToParts(now).map(x=>[x.type,x.value]));
    const today = day(+p.year,+p.month,+p.day);
    const date = document.getElementById('bsToday');
    if(date){date.textContent=fmt.format(now);date.dateTime=p.year+'-'+p.month+'-'+p.day;}
    const countdown=document.getElementById('bsCountdown');
    if(countdown)countdown.textContent=today<exam?(exam-today)+' days to UTME 2027':today===exam?'UTME 2027 begins today':'UTME 2027 • Check official schedule';
  }
  const news=document.getElementById('bsNewsText'), strip=news?.closest('.bs-news');
  const key='bs-news-v2';let paused=false, animation, items=notices.filter(n=>n[0]>=Math.floor(Date.now()/86400000)).map(n=>({title:n[1],source:'JAMB schedule',url:'https://jamb.gov.ng/news'}));
  if(news&&strip){
    const viewport=document.createElement('div');viewport.className='bs-crawl-window';news.before(viewport);viewport.append(news);news.className='bs-crawl-track';
    const button=document.createElement('button');button.type='button';button.className='bs-news-pause';button.textContent='Pause';strip.append(button);
    function render(){
      animation?.cancel();news.replaceChildren();
      if(!items.length)items=[{title:'Check the official JAMB portal for examination updates.',source:'JAMB',url:'https://jamb.gov.ng/news'}];
      function group(copy){const g=document.createElement('span');g.style.cssText='display:inline-flex;flex:none;align-items:center;gap:24px;padding-right:24px';if(copy)g.setAttribute('aria-hidden','true');for(const item of items){const a=document.createElement('a');a.textContent=(item.source||'JAMB')+' • '+item.title;try{const u=new URL(item.url);if(u.protocol==='https:'&&['jamb.gov.ng','www.jamb.gov.ng','myschool.ng'].includes(u.hostname))a.href=u.href;}catch{}a.target='_blank';a.rel='noopener noreferrer';if(copy)a.tabIndex=-1;g.append(a);}return g;}
      news.style.gap='0';const first=group(false);news.append(first);const width=first.getBoundingClientRect().width;if(!width||!viewport.clientWidth)return;
      for(let i=0;i<Math.ceil(viewport.clientWidth/width)+1;i++)news.append(group(true));
      animation=news.animate([{transform:'translateX(0px)'},{transform:'translateX(-'+width+'px)'}],{duration:width/25*1000,iterations:Infinity,easing:'linear'});
      if(paused||matchMedia('(prefers-reduced-motion: reduce)').matches)animation.pause();
    }
    button.onclick=()=>{paused=!paused;button.textContent=paused?'Play':'Pause';if(paused)animation?.pause();else animation?.play();};
    function accept(data){if(Array.isArray(data?.items)&&data.items.length){const next=data.items.filter(x=>typeof x.title==='string'&&x.title.length<=350).slice(0,12);if(next.length&&JSON.stringify(next)!==JSON.stringify(items)){items=next;render();}}}
    try{accept(JSON.parse(localStorage.getItem(key)||'null'));}catch{}
    async function load(){try{const r=await fetch('https://editoby-api.vercel.app/api/jamb-news',{signal:AbortSignal.timeout(12000)});if(!r.ok)return;const data=await r.json();accept(data);try{localStorage.setItem(key,JSON.stringify(data));}catch{}}catch{}}
    render();load();setInterval(load,900000);new ResizeObserver(()=>render()).observe(viewport);
  }
  refresh();setInterval(refresh,60000);
  const photo=document.querySelector('.cover-photo');
  if(photo){
    const cards=[['YOUR FUTURE STARTS TODAY','Small steps today. Big results tomorrow.','Start practising','target'],['100 QUESTIONS. ONE DAY.','Build your confidence, one question at a time.','Start the challenge','trophy'],['STOP PUTTING IT OFF','Make time to study today, with regular breaks.','Start studying','clock'],['YOUR DREAM SCORE IS POSSIBLE','Every practice session takes you closer.','Take a mock exam','chart']];
    const art={target:'<circle cx="60" cy="60" r="46"/><circle cx="60" cy="60" r="30"/><circle cx="60" cy="60" r="13"/><path d="M60 60L108 12M90 12h18v18"/>',trophy:'<path d="M36 20h48v35a24 24 0 0 1-48 0zM36 30H15v12q0 25 24 25M84 30h21v12q0 25-24 25M60 79v24M38 104h44"/>',clock:'<circle cx="60" cy="60" r="45"/><path d="M60 30v32l22 13"/>',chart:'<path d="M15 15v90h95M25 85l30-30 20 10 35-45M88 20h22v22"/>'};
    const img=photo.querySelector('img');const panel=document.createElement('div');panel.className='bs-motivation';panel.hidden=true;photo.append(panel);let index=0,showing=false,busy=false,round=0;
    function flip(){if(busy||document.hidden||photo.contains(document.activeElement))return;busy=true;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const swap=()=>{if(!showing){showing=true;round=1;}else if(round<3){round++;}else{showing=false;round=0;}img.style.visibility=showing?'hidden':'';panel.hidden=!showing;if(showing){const [title,copy,cta,icon]=cards[index++%cards.length];panel.innerHTML='<div><small>BETTER SCORES • DAILY BOOST</small><h2>'+title+'</h2><p>'+copy+'</p><button type="button">'+cta+'</button></div><svg viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">'+art[icon]+'</svg>';panel.querySelector('button').onclick=()=>document.getElementById(icon==='chart'?'mock':'quick')?.click();}if(reduced){busy=false;return;}photo.animate([{transform:'rotateY(90deg)'},{transform:'rotateY(0deg)'}],{duration:550,easing:'ease-out'}).finished.then(()=>busy=false,()=>busy=false);};if(reduced)swap();else photo.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(90deg)'}],{duration:550,easing:'ease-in'}).finished.then(swap,()=>busy=false);}
    const control=document.createElement('button');control.type='button';control.className='bs-banner-control';control.textContent='Pause';photo.append(control);let stopped=false;control.onclick=()=>{stopped=!stopped;control.textContent=stopped?'Play':'Pause';};function schedule(){setTimeout(()=>{if(!stopped)flip();setTimeout(schedule,1200);},showing?12000:13000);}schedule();
  }
})();