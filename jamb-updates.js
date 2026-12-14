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
    if(news)news.textContent=(notices.find(([until])=>today<=until)||[0,'Check JAMB for the latest examination and admission updates.'])[1];
  }
  refresh();
  setInterval(refresh,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
})();