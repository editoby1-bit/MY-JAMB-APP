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
    const news=document.getElementById('bsNewsText');
    if(news && !items.length)news.textContent=(notices.find(([until])=>today<=until)||[0,'Check JAMB for the latest examination and admission updates.'])[1];
  }
  let items=[{title:'Check JAMB for official UTME registration and examination updates.'},{title:'Prepare with topic lessons and timed practice on Better Scores.'},{title:'Visit the official JAMB website for examination and admission notices.'}], index=0, paused=false, sliding=false;
  const news=document.getElementById('bsNewsText');
  const strip=news?.closest('.bs-news');
  if(news){const viewport=document.createElement('div');viewport.className='bs-news-viewport';news.before(viewport);viewport.append(news);}
  const key='bs-official-news-v1';
  function accept(data){if(!Array.isArray(data?.items))return;const next=data.items.filter(x=>typeof x.title==='string'&&x.title.length<=350).slice(0,8);if(next.length){items=[...next,...(next.length<2?[{title:'Visit the official JAMB website for examination and admission notices.'}]:[])];index=0;show();}}
  function show(){if(!news||!items.length)return;news.textContent=items[index].title;news.classList.remove('bs-news-flip');if(news.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)news.animate([{transform:'translateX(100%)',opacity:0},{transform:'translateX(0)',opacity:1}],{duration:1800,easing:'ease-out'});}
  function advance(){if(items.length<2||sliding)return;const next=()=>{index=(index+1)%items.length;news?.classList.remove('bs-news-exit');show();sliding=false;};if(!news||matchMedia('(prefers-reduced-motion: reduce)').matches){next();return;}sliding=true;news.classList.remove('bs-news-flip');if(news.animate)news.animate([{transform:'translateX(0)',opacity:1},{transform:'translateX(-100%)',opacity:0}],{duration:1400,easing:'ease-in'});setTimeout(next,1400);}
  try{accept(JSON.parse(localStorage.getItem(key)||'null'));}catch{}
  async function load(){try{const r=await fetch('https://editoby-api.vercel.app/api/jamb-news',{signal:AbortSignal.timeout(12000)});if(!r.ok)return;const data=await r.json();accept(data);try{localStorage.setItem(key,JSON.stringify(data));}catch{}}catch{}}
  if(strip){const btn=document.createElement('button');btn.type='button';btn.className='bs-news-pause';btn.textContent='Pause';btn.onclick=()=>{paused=!paused;btn.textContent=paused?'Play':'Pause';};strip.append(btn);const next=document.createElement('button');next.type='button';next.className='bs-news-pause';next.textContent='›';next.setAttribute('aria-label','Next headline');next.onclick=advance;strip.append(next);}
  show();load();setInterval(load,1800000);
  setInterval(()=>{if(!paused&&!document.hidden)advance();},12000);
  refresh();
  setInterval(refresh,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();