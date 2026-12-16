const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function extract(name){
 const start=source.indexOf('  function '+name+'(');
 const end=source.indexOf('\n  }',start);
 assert.ok(start>=0&&end>start,name);
 return source.slice(start,end+4);
}
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']});
 try{
 const page=await browser.newPage();
 await page.setContent('<div id="teacherDashBody"></div><div id="parentDashBody"></div><div id="jambLeaderboardList"></div><div id="communityPracticeBody"></div>');
 await page.addScriptTag({content:[
 'const state={currentUser:"Ada"}; const SK_CLASS_ADMIN="test"; const loadPref=()=>null; const wireBundleSection=()=>{}; const showJQCPanel=()=>{}; let CP;',
 ...['escHtml','renderTeacherDash','renderBundleSection','renderSubjectBreakdown','renderParentDash','renderJambLeaderboard','renderCommunityPracticeQ'].map(extract),
 ].join('\n')});
 const result=await page.evaluate(()=>{
 const bad='<img src=x onerror="window.injected=1">';
 const bySubject={ [bad]:{avgPct:bad,sessions:bad,weakQuestions:[]} };
 renderTeacherDash({schoolName:bad,students:[{name:bad,avgPct:bad,sessionCount:bad,practiceCount:bad,challengeCount:bad,bySubject}],bundle:{active:true,tier:bad,seatsUsed:bad,expiresAt:Date.now()+86400000}});
 renderParentDash({name:bad,schoolName:bad,avgPct:bad,bySubject,sessions:[{subject:bad,score:bad,total:bad,at:Date.now()}]});
 renderJambLeaderboard('TEST',{[bad]:{score:1,total:2,pct:50},invalid:{score:bad,total:2,pct:50}});
 CP={idx:0,score:0,items:[{payload:{question:bad,options:[bad,'B','C','D'],answer:0}}]};
 renderCommunityPracticeQ();
 return {images:document.querySelectorAll('img').length,handlers:document.querySelectorAll('[onerror]').length,invalid:document.getElementById('jambLeaderboardList').textContent.includes('invalid'),literal:['teacherDashBody','parentDashBody','jambLeaderboardList','communityPracticeBody'].every(id=>document.getElementById(id).textContent.includes(bad))};
 });
 assert.deepEqual(result,{images:0,handlers:0,invalid:false,literal:true});
 console.log('PASS untrusted renderer text stays literal; invalid leaderboard score excluded');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
