const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const access=source.slice(source.indexOf('  function applyNonpurchaseAccess('),source.indexOf('  /* ════════════════════════════════════════════════════',source.indexOf('  function applyNonpurchaseAccess(')));
const teach=source.slice(source.indexOf('  function teachPassForApi()'),source.indexOf('  let existingPassLinkBusy'));
const cred='a'.repeat(64),token='b'.repeat(24),date=new Date(Date.now()+86400000).toISOString();
const initial={expires:date,issuedAt:new Date().toISOString(),snapToken:token,snapsLeft:5,tier:'jamb'};
function fixture({previous=null,fail='',answers=[]}={}){
 const store=new Map(previous?[['access',previous],['snap','z'.repeat(24)]]:[]),calls=[];
 let input={value:'MOCK_CODE'},btn={disabled:false,textContent:''};
 const cx={Date,AbortSignal,crypto:require('node:crypto').webcrypto,state:{currentUser:'Ada'},checkoutBusy:false,manualRestoreBusy:false,SK_ACCESS:'access',SK_TIER:'tier',SK_SNAP_TOKEN:'snap',SK_SW_CREDITS:'credits',SK_CLASS:'class',JAMB_PENDING_CHECKOUT:'pending',API_BASE:'https://api.test',
 loadPref:(k,d=null)=>store.get(k)??d,savePref:(k,v)=>{if(k!==fail)store.set(k,v)},setSnapPass:(t,n)=>{if(fail!=='snap')store.set('snap',t);store.set('credits',{n})},snapToken:()=>store.get('snap'),paidPassForApi:()=>undefined,
 document:{getElementById:id=>id==='jambCodeInput'?input:id==='jambRedeemBtn'?btn:null},refreshChallengeBtn(){},refreshUpgradeBar(){},refreshPaidPassStatus:async()=>{},showInfoToast(){},alert(){},
 fetch:async(url,o)=>{calls.push({url,body:JSON.parse(o.body)});const a=answers.shift();if(!a)throw Error('offline');return {ok:a.ok??true,json:async()=>a.data}}};
 vm.createContext(cx);vm.runInContext(access+'\n'+teach,cx);return {store,calls,cx};
}
test('demo pass stores exact server expiry and distinct online credential',()=>{
 const x=fixture();assert.equal(x.cx.applyNonpurchaseAccess(initial,'demo',cred),'applied');
 assert.equal(x.store.get('access').expires,date);
 const ticket=x.cx.teachPassForApi();assert.equal(ticket.app,'demo');assert.equal(ticket.demoCredential,cred);assert.equal(ticket.snapToken,token);
 x.store.set('snap','c'.repeat(24));assert.equal(x.cx.teachPassForApi(),undefined);
});
test('school rejoin uses exact expiry and original seat identity even when tracking membership changes',()=>{
 const x=fixture();const seat={classCode:'C-TEST',name:'Ada'};
 assert.equal(x.cx.applyNonpurchaseAccess({...initial,tier:'student',snapsLeft:50},'school',seat),'applied');
 x.store.set('class',{classCode:'C-OTHER',name:'Other',pin:'1234'});const ticket=x.cx.teachPassForApi();
 assert.equal(ticket.classCode,'C-TEST');assert.equal(ticket.name,'Ada');assert.equal(ticket.pin,undefined);assert.equal(x.store.get('access').expires,date);
});
test('shorter promo cannot overwrite existing longer paid access; credential storage failure does not grant',()=>{
 const longer=new Date(Date.now()+10*86400000).toISOString(),x=fixture({previous:{expires:longer}});
 assert.equal(x.cx.applyNonpurchaseAccess(initial,'demo',cred),'preserved');assert.equal(x.store.get('access').expires,longer);assert.equal(x.store.get('snap'),'z'.repeat(24));
 const y=fixture({fail:'jamb-demo-entitlement-v1'});assert.equal(y.cx.applyNonpurchaseAccess(initial,'demo',cred),false);assert.equal(y.store.get('access')??null,null);
});
test('interrupted redemption retries with same credential and never grants from legacy unsigned response',async()=>{
 const success={data:{...initial,ok:true,demoEntitlement:true}};
 const x=fixture({answers:[null,success]});await x.cx.redeemJambCode();const pending=x.store.get('jamb-demo-redemption-pending-v1');assert.match(pending,/^[a-f0-9]{64}$/);assert.equal(x.store.has('access'),false);
 await x.cx.redeemJambCode();assert.equal(x.calls[0].body.demoCredential,x.calls[1].body.demoCredential);assert.equal(x.store.get('access').expires,date);assert.equal(x.store.get('jamb-demo-redemption-pending-v1'),null);
 const y=fixture({answers:[{data:{ok:true,days:7,tier:'jamb'}}]});await y.cx.redeemJambCode();assert.equal(y.store.has('access'),false);
});
