const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const block=source.slice(source.indexOf('  const PASS_PUBLIC_KEY_JWK = null;'),source.indexOf('  function initPaywall()'));
const share=source.slice(source.indexOf('  function grantJambFromExamsApp()'),source.indexOf('  /* ════════ EMAIL MODAL'));
const snap=source.slice(source.indexOf('  function snapToken()'),source.indexOf('  function setSnapPass('));
const direct='a'.repeat(24),shared='b'.repeat(24),email='student@example.test';
const oldExpiry=new Date(Date.now()+86400000).toISOString(),serverExpiry=new Date(Date.now()+4*86400000).toISOString();
function make({fromExamsApp=false,answers=[],localExpiry=oldExpiry,meaExpiry=serverExpiry}={}){
 const storage=new Map([['access',{expires:localExpiry,start:5,...(fromExamsApp?{fromExamsApp:true}:{})}],['snap',direct],['mea-snap',shared],['mea-access-v1',{expires:meaExpiry,start:3}]]);
 const calls=[];
 const cx={Date,AbortSignal,SK_ACCESS:'access',SK_TIER:'tier',SK_SNAP_TOKEN:'snap',MEA_SNAP_TOKEN:'mea-snap',SK_CLASS:'class',JAMB_PENDING_CHECKOUT:'pending',API_BASE:'https://api.test',state:{currentUser:'Sam'},document:{getElementById:()=>null},
  loadPref:(key,d=null)=>storage.get(key)??d,savePref:(key,val)=>storage.set(key,val),refreshUpgradeBar(){},refreshChallengeBtn(){},
  fetch:async(url,opt)=>{calls.push({url,body:JSON.parse(opt.body)});let a=answers.shift();if(typeof a==='function')a=await a();if(!a)throw Error('offline');return {ok:a.ok??true,status:a.status??200,json:async()=>a.data}}};
 vm.createContext(cx);vm.runInContext(block+'\n'+share+'\n'+snap,cx);
 return {cx,storage,calls};
}
test('legacy JAMB user links using existing token, authoritative expiry and payment email without restore or purchase',async()=>{
 const active={data:{active:true,tier:'jamb',expires:serverExpiry,paidAt:new Date().toISOString()}};
 const x=make({answers:[active,active]});
 assert.equal(await x.cx.linkExistingPaidPass(' Student@Example.test ',x.cx.existingPaidPassCandidate(),'Sam'),true);
 assert.equal(x.storage.get('access').expires,serverExpiry);
 assert.equal(x.storage.get('jamb-paid-pass-credentials-v1').app,'jamb');
 assert.equal(x.storage.get('jamb-paid-pass-credentials-v1').email,email);
 assert.ok(x.calls.every(c=>c.url.endsWith('/pass-status')&&c.body.snapToken===direct));
 assert.equal(x.storage.get('snap'),direct);
});
test('shared My Exams App pass uses its own token, not unrelated older JAMB token',async()=>{
 const active={data:{active:true,tier:'student',expires:serverExpiry}};
 const x=make({fromExamsApp:true,answers:[active,active]});
 assert.equal(x.cx.snapToken(),shared);
 assert.equal(await x.cx.linkExistingPaidPass(email,x.cx.existingPaidPassCandidate(),'Sam'),true);
 assert.equal(x.cx.paidPassForApi().app,'mea');
 assert.equal(x.cx.teachPassForApi().snapToken,shared);
 assert.equal(x.storage.get('access').fromExamsApp,true);
 assert.ok(x.calls.every(c=>c.body.app==='mea'));
});
test('longer direct JAMB pass is not overwritten by a shorter shared pass',()=>{
 const x=make({localExpiry:serverExpiry,meaExpiry:oldExpiry});x.cx.grantJambFromExamsApp();
 assert.equal(x.storage.get('access').expires,serverExpiry);assert.equal(x.storage.get('access').fromExamsApp,undefined);assert.equal(x.cx.snapToken(),direct);
});
test('inactive, wrong-tier or expired status leaves existing local access intact',async()=>{
 for(const data of [{active:false},{active:true,tier:'plus',expires:serverExpiry},{active:true,tier:'jamb',expires:'2020-01-01'}]){
  const x=make({answers:[{data}]});
  assert.equal(await x.cx.linkExistingPaidPass(email,x.cx.existingPaidPassCandidate(),'Sam'),false);
  assert.equal(x.storage.get('access').expires,oldExpiry);assert.equal(x.storage.has('jamb-paid-pass-credentials-v1'),false);
 }
});
test('profile change or pending checkout prevents mutation during migration',async()=>{
 let x;x=make({answers:[()=>{x.cx.state.currentUser='Other';return {data:{active:true,tier:'jamb',expires:serverExpiry}}}]});
 assert.equal(await x.cx.linkExistingPaidPass(email,x.cx.existingPaidPassCandidate(),'Sam'),false);assert.equal(x.storage.get('access').expires,oldExpiry);
 const y=make();y.storage.set('pending',{reference:'existing'});assert.equal(await y.cx.linkExistingPaidPass(email,y.cx.existingPaidPassCandidate(),'Sam'),false);assert.equal(y.calls.length,0);
});
test('school authorization carries only seat identity and existing opaque token, never PIN',()=>{
 const x=make();x.storage.set('class',{classCode:'C-TEST',name:'Student',pin:'1234'});
 const ticket=x.cx.teachPassForApi();assert.equal(ticket.app,'school');assert.equal(ticket.classCode,'C-TEST');assert.equal(ticket.snapToken,direct);assert.equal(ticket.pin,undefined);
});
