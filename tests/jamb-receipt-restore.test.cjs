const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const fn=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const code=fn('  let manualRestoreBusy=false;','  // Restore a pass on another phone:')+fn('  function snapToken()','  function setSnapPass(')+fn('  function existingPaidPassCandidate()','  let existingPassLinkBusy')+fn('  function grantJambFromExamsApp()','  /* ════════ EMAIL MODAL');
const email='ada@example.test',reference='MEA-test',snapToken='b'.repeat(24),paidAt=new Date(Date.now()-10000).toISOString(),expires=new Date(Date.now()+86400000).toISOString();
const grant={restored:true,app:'mea',tier:'plus',paidAt,expires,snapToken,snapsLeft:50},status={active:true,tier:'plus',expires};
function setup({answers=[],fail='',initial={}}={}){
 const store=new Map(Object.entries(initial)),calls=[];
 const cx={Date,AbortSignal,crypto:webcrypto,API_BASE:'https://api.test',SK_ACCESS:'access',SK_TIER:'tier',SK_SNAP_TOKEN:'snap',SK_SW_CREDITS:'balance',MEA_SNAP_TOKEN:'mea-snap',SK_CLASS:'class',JAMB_PENDING_CHECKOUT:'pending',state:{currentUser:'Ada'},checkoutBusy:false,existingPassLinkBusy:false,verifiedOfflinePass:null,passStatusGeneration:0,
 loadPref:k=>store.get(k)??null,savePref:(k,v)=>{if(k!==fail)store.set(k,v);},refreshChallengeBtn(){},refreshPaidPassStatus:async()=>{},
 fetch:async(url,o)=>{calls.push({url,body:JSON.parse(o.body)});let a=answers.shift();if(typeof a==='function')a=await a();if(!a)throw Error('network');return {ok:a.ok!==false,json:async()=>a.data};}};
 vm.createContext(cx);vm.runInContext(code,cx);
 const run=(app='mea',open=()=>true)=>cx.restoreReceiptPass(app,email,reference,'Ada',open);
 return {cx,store,calls,run};
}
test('Student Pass receipt restores on Better Scores without overwriting MEA local storage or creating a JAMB entitlement',async()=>{
 const x=setup({answers:[{data:grant},{data:status}]});await x.run();
 assert.equal(x.calls[0].body.app,'mea');assert.equal(x.calls[0].body.restore,true);assert.equal(x.calls[1].body.app,'mea');
 assert.equal(x.store.get('access').source,'mea-restored');assert.equal(x.cx.teachPassForApi().app,'mea');assert.equal(x.cx.teachPassForApi().snapToken,snapToken);
 assert.equal(x.store.get('mea-snap'),undefined);assert.equal(x.store.get('balance').n,50);assert.equal(x.store.get('jamb-restore-retry-v1'),null);
});
test('interruption retains restoration id and retry obtains same authoritative proof',async()=>{
 const x=setup({answers:[null,{data:grant},{data:status}]});await assert.rejects(x.run());
 assert.equal(x.store.get('access'),undefined);await x.run();assert.equal(x.calls[0].body.restoreId,x.calls[1].body.restoreId);
});
test('malformed response and wrong app, expired date, balance, token or payer proof never grant',async()=>{
 for(const data of [{...grant,app:'jamb'},{...grant,expires:paidAt},{...grant,snapToken:'bad'},{...grant,snapsLeft:null},{...grant,tier:'jamb'},{...grant,app:undefined}]){
  const x=setup({answers:[{data}]});await assert.rejects(x.run());assert.equal(x.calls.length,1);assert.equal(x.store.has('access'),false);
 }
 const y=setup({answers:[{data:grant},{data:{active:false}}]});await assert.rejects(y.run());assert.equal(y.store.has('access'),false);
});
test('cancelled modal, profile change, pending checkout and changed local pass reject without grant',async()=>{
 const a=setup();await assert.rejects(a.run('mea',()=>false));assert.equal(a.calls.length,0);
 const b=setup({initial:{pending:{reference:'pending'}}});await assert.rejects(b.run());assert.equal(b.calls.length,0);
 let c;c=setup({answers:[()=>{c.cx.state.currentUser='Other';return {data:grant}}]});await assert.rejects(c.run());assert.equal(c.store.has('access'),false);
 let d;d=setup({answers:[{data:grant},()=>{d.store.set('access',{expires:'other'});return {data:status}}]});await assert.rejects(d.run());assert.equal(d.store.get('access').expires,'other');
});
test('storage failures do not issue request if retry id unavailable; do not report success on partial storage',async()=>{
 const a=setup({fail:'jamb-restore-retry-v1'});await assert.rejects(a.run());assert.equal(a.calls.length,0);
 const b=setup({fail:'snap',answers:[{data:grant},{data:status}]});await assert.rejects(b.run());assert.equal(b.store.get('access')??null,null);assert.ok(b.store.get('jamb-restore-retry-v1'));
});
test('active direct pass is not silently replaced by a cross-app pass or auto-shared MEA expiry',async()=>{
 const initial={access:{expires},snap:'a'.repeat(24),'mea-access-v1':{expires:new Date(Date.now()+3*86400000).toISOString(),source:'paid'},'mea-snap':snapToken};
 const x=setup({initial});await assert.rejects(x.run());assert.equal(x.calls.length,0);
 x.cx.grantJambFromExamsApp();assert.equal(x.cx.snapToken(),'a'.repeat(24));assert.equal(x.store.get('access').expires,expires);
});
test('JAMB receipt stays JAMB-scoped and app selection is bound to retry identity',async()=>{
 const x=setup({answers:[null,{data:{...grant,app:'jamb',tier:'jamb'}},{data:{...status,tier:'jamb'}}]});await assert.rejects(x.run());await x.run('jamb');
 assert.notEqual(x.calls[0].body.restoreId,x.calls[1].body.restoreId);assert.equal(x.cx.teachPassForApi().app,'jamb');
});
