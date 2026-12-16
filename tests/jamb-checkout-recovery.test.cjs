const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'),'utf8');
const block=source.slice(source.indexOf('  // Explicit opt-in on a test device'),source.indexOf('  // Access codes for testers'));
const ref='JAMB-S-'+'a'.repeat(48), email='student@example.test', token='test-token', secret='b'.repeat(64);
function make({pending=true,protectedCheckout=true,search='',profile='Sam',preview=false,answers=[],failKey='',emailPromise,confirm=false}={}){
 const store=new Map(), calls=[], alerts=[], navigations=[];
 if(pending)store.set('pending',{email,profile:'Sam',reference:ref,...(protectedCheckout?{recoverySecret:secret}:{}),authorizationUrl:'https://checkout.paystack.com/test',createdAt:1});
 if(preview)store.set('preview',true);
 const loc=new URL('https://example.test/'+search);loc.assign=u=>navigations.push(u);
 let locked=false, legacy=0;
 const cx={URL,URLSearchParams,Date,AbortSignal,crypto:require('node:crypto').webcrypto,console,
   state:{currentUser:profile},window:{location:loc,history:{replaceState(){}}},navigator:{locks:{async request(n,o,fn){if(locked)return fn(null);locked=true;try{return await fn({})}finally{locked=false}}}},
   document:{getElementById:()=>null},JAMB_PENDING_CHECKOUT:'pending',JAMB_CHECKOUT_PREVIEW:'preview',API_BASE:'https://api.test',
   SK_ACCESS:'access',SK_TIER:'tier',SK_SNAP_TOKEN:'token',JAMB_EA_PRICE:200000,JAMB_PRICE:249900,PAYSTACK_KEY:'test',
   bootCheckoutParams:new URLSearchParams(search),checkoutBusy:false,manualRestoreBusy:false,existingPassLinkBusy:false,recoveryInFlight:null,checkoutReconciliation:null,JAMB_CHECKOUT_HISTORY:'history',
   savePref:(k,v)=>{if(k!==failKey)store.set(k,structuredClone(v))},loadPref:(k,d=null)=>store.get(k)??d,
   fetch:async(url,o)=>{calls.push({url,body:JSON.parse(o.body)});let a=answers.shift();if(typeof a==='function')a=await a();if(!a)throw Error('offline');return {ok:a.ok??true,json:async()=>a.data}},
   hasLocalJambAccess:()=>Date.parse(store.get('access')?.expires)>Date.now(),setSnapPass:t=>{if(failKey!=='token')store.set('token',t)},
   rememberPaidPass:(e,t)=>{if(failKey!=='credentials')store.set('jamb-paid-pass-credentials-v1',{email:e,snapToken:t})},
   refreshPaidPassStatus:async()=>{},refreshChallengeBtn(){},refreshUpgradeBar(){},updateJambPriceUi:async()=>{},showInfoToast(){},alert:m=>alerts.push(m),confirm:()=>confirm,
   getEmailViaModal:()=>emailPromise||Promise.resolve(email),fetchJambEarlyStatus:async()=>({sold:100,cap:100}),passUntilLabel:()=>'',grantAccess(){}
 };
 cx.window.PaystackPop={setup(config){legacy++;return {openIframe(){config.onClose()}}}};
 vm.createContext(cx);vm.runInContext(block,cx);
 return {cx,store,calls,alerts,navigations,legacy:()=>legacy};
}
const good={data:{verified:true,tier:'jamb',days:90,expires:'2099-01-01T00:00:00.000Z',paidAt:'2026-01-01T00:00:00.000Z',snapToken:token,snapsLeft:20}};
const used={data:{verified:false,error:'This payment reference has already been used. Restore your pass using your receipt.'}};
const restored={data:{restored:true,tier:'jamb',expires:new Date(Date.now()+86400000).toISOString(),paidAt:new Date().toISOString(),snapToken:token}};
const unpaid={data:{verified:false,error:'Payment not successful',paymentState:'unpaid',providerState:'failed'}};
(async()=>{
 let n=0;async function test(name,fn){await fn();console.log('PASS',name);n++}
 await test('default flag off and legacy checkout available',async()=>{const x=make({pending:false});assert.equal(x.cx.serverJambCheckoutEnabled(),false);await x.cx.handleJambPayment();assert.equal(x.legacy(),1);assert.equal(x.calls.length,0)});
 await test('preview initializes and persists before redirect',async()=>{const x=make({pending:false,preview:true,answers:[{data:{reference:ref,recoverySecret:secret,authorizationUrl:'https://checkout.paystack.com/test'}}]});await x.cx.handleJambPayment();assert.equal(x.store.get('pending').reference,ref);assert.equal(x.store.get('pending').profile,'Sam');assert.equal(x.navigations.length,1);assert.equal(x.legacy(),0)});
 await test('initialization failure does not fall back to legacy',async()=>{const x=make({pending:false,preview:true});await x.cx.handleJambPayment();assert.equal(x.calls.length,1);assert.equal(x.legacy(),0);assert.equal(x.navigations.length,0)});
 await test('success recovers even with preview off',async()=>{const x=make({search:'?reference='+ref+'&trxref='+ref,answers:[good]});assert.equal(await x.cx.recoverServerJambCheckout(),true);assert.equal(x.store.get('pending'),null);assert.equal(x.store.get('token'),token);assert.equal(x.store.get('access').expires,good.data.expires);assert.equal(x.calls[0].body.recoverySecret,secret)});
 await test('lost response restores existing grant with retry id',async()=>{const x=make({protectedCheckout:false,answers:[used,restored]});assert.equal(await x.cx.recoverServerJambCheckout(),true);assert.match(x.calls[1].body.restoreId,/^[a-f0-9]{64}$/);assert.equal(x.store.get('pending'),null)});
 await test('unpaid remains pending with no grant or restore',async()=>{const x=make({answers:[unpaid]});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.equal(x.calls.length,1);assert.ok(x.store.get('pending'));assert.equal(x.store.has('access'),false)});
 await test('unpaid resume only same reference',async()=>{const x=make({preview:true,answers:[unpaid],confirm:true});await x.cx.handleJambPayment();assert.equal(x.calls.length,1);assert.equal(x.navigations[0],'https://checkout.paystack.com/test');assert.equal(x.store.get('pending').reference,ref)});
 await test('offline retains pending, no new checkout',async()=>{const x=make({preview:true});await x.cx.handleJambPayment();assert.equal(x.calls.length,1);assert.ok(x.store.get('pending'));assert.equal(x.navigations.length,0)});
 await test('mismatched return parameters block recovery',async()=>{const x=make({search:'?reference='+ref+'&trxref=wrong',answers:[good]});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.equal(x.calls.length,0)});
 await test('wrong profile cannot recover',async()=>{const x=make({profile:'Other',answers:[good]});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.equal(x.calls.length,0)});
 await test('profile change during verification blocks grant',async()=>{let x;x=make({answers:[()=>{x.cx.state.currentUser='Other';return good}]});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.equal(x.store.has('access'),false)});
 await test('failed storage retains pending',async()=>{const x=make({answers:[good],failKey:'token'});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.ok(x.store.get('pending'))});
 await test('parallel recovery shares a single request',async()=>{const x=make({answers:[good]});const p=x.cx.recoverServerJambCheckout(),q=x.cx.recoverServerJambCheckout();assert.equal(p,q);assert.equal(await p,true);assert.equal(x.calls.length,1)});
 await test('double click does not start two checkouts',async()=>{const x=make({pending:false,preview:true,answers:[{data:{reference:ref,recoverySecret:secret,authorizationUrl:'https://checkout.paystack.com/test'}}]});await Promise.all([x.cx.handleJambPayment(),x.cx.handleJambPayment()]);assert.equal(x.calls.length,1);assert.equal(x.navigations.length,1)});
 await test('protected replay succeeds without restore slot',async()=>{const x=make({answers:[{data:{...good.data,recovered:true,days:undefined}}]});assert.equal(await x.cx.recoverServerJambCheckout(),true);assert.equal(x.calls.length,1);assert.equal(x.calls[0].body.recoverySecret,secret)});
 await test('missing server expiry retains pending',async()=>{const x=make({answers:[{data:{...good.data,expires:undefined}}]});assert.equal(await x.cx.recoverServerJambCheckout(),false);assert.ok(x.store.get('pending'));assert.equal(x.store.has('access'),false)});
 await test('ambiguous verify response never resumes checkout',async()=>{const x=make({preview:true,confirm:true,answers:[{data:{verified:false,error:'Payment not successful'}}]});await x.cx.handleJambPayment();assert.equal(x.navigations.length,0);assert.equal(x.calls.length,1)});
 await test('processing payment cannot be resumed or closed',async()=>{const x=make({preview:true,confirm:true,answers:[{data:{verified:false,paymentState:'pending',providerState:'pending'}}]});await x.cx.handleJambPayment();assert.equal(x.navigations.length,0);assert.ok(x.store.get('pending'));assert.match(x.alerts[0],/still processing/)});
 await test('failed checkout explicitly closed only after confirmation and keeps reference without secrets',async()=>{const x=make({preview:false,confirm:true,answers:[unpaid]});await x.cx.handleJambPayment();assert.equal(x.store.get('pending'),null);assert.equal(x.store.get('history')[0].reference,ref);assert.equal(x.store.get('history')[0].recoverySecret,undefined);assert.equal(x.calls.length,1);assert.equal(x.navigations.length,0)});
 await test('reversed checkout remains pending for support',async()=>{const x=make({preview:true,confirm:true,answers:[{ok:false,data:{verified:false,paymentState:'review',providerState:'reversed'}}]});await x.cx.handleJambPayment();assert.ok(x.store.get('pending'));assert.match(x.alerts[0],/needs review/);assert.equal(x.navigations.length,0)});
 await test('failed closure storage failure leaves checkout pending',async()=>{const x=make({confirm:true,answers:[unpaid],failKey:'history'});await x.cx.handleJambPayment();assert.ok(x.store.get('pending'));assert.equal(x.navigations.length,0)});
 console.log(n+' tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
