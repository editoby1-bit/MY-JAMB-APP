const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {generateKeyPairSync,sign,createHash,webcrypto}=require('node:crypto');
const source=fs.readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8');
const start=source.indexOf('  const PASS_PUBLIC_KEY_JWK = null;');
const end=source.indexOf('  function initPaywall()',start);
const block=source.slice(start,end);
const policy=source.slice(source.indexOf('  function hasLocalJambAccess()'),source.indexOf('  function getFreeUsed()'));
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const publicJwk=publicKey.export({format:'jwk'});
const email='student@example.test',snapToken='a'.repeat(24),otherToken='b'.repeat(24);
const now=Math.floor(Date.now()/1000);
const identity={app:'jamb',email,snapToken};
const sub=createHash('sha256').update(JSON.stringify(['jamb',email,snapToken])).digest('hex');
function token(patch={}){
 const claims={iss:'editoby-api',aud:'jamb',tier:'jamb',iat:now-10,exp:now+86400*30,offlineUntil:now+86400*6,sub,...patch};
 const h=Buffer.from(JSON.stringify({alg:'ES256',typ:'JWT',kid:'pass-v1'})).toString('base64url');
 const p=Buffer.from(JSON.stringify(claims)).toString('base64url');
 return h+'.'+p+'.'+sign('sha256',Buffer.from(h+'.'+p),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
function make({strict=true,pinned=true,credential=token(),stored=identity,answers=[]}={}){
 const store=new Map([['jamb-paid-pass-credentials-v1',stored],['jamb-offline-pass-v1',credential],['access',{expires:new Date(Date.now()+86400*1000).toISOString()}],['snap',snapToken],['mea-snap',snapToken]]);
 const cx={Date,TextEncoder,TextDecoder,Uint8Array,atob,crypto:webcrypto,AbortSignal,API_BASE:'https://api.test',SK_ACCESS:'access',SK_SNAP_TOKEN:'snap',MEA_SNAP_TOKEN:'mea-snap',SK_CLASS:'class',snapToken:()=>store.get(store.get('access')?.fromExamsApp?'mea-snap':'snap'),document:{getElementById:()=>null},
   loadPref:(k,d=null)=>store.get(k)??d,savePref:(k,v)=>store.set(k,v),refreshUpgradeBar(){},
   fetch:async()=>{let a=answers.shift();if(!a)throw Error('offline');if(typeof a==='function')a=await a();return {ok:a.ok??true,status:a.status??200,json:async()=>a.data};}};
 vm.createContext(cx);
 vm.runInContext(block.replace('const PASS_PUBLIC_KEY_JWK = null;', 'const PASS_PUBLIC_KEY_JWK = '+(pinned?JSON.stringify(publicJwk):'null')+';').replace('const SIGNED_JAMB_ACCESS_REQUIRED = false;','const SIGNED_JAMB_ACCESS_REQUIRED = '+strict+';')+'\n'+policy,cx);
 return {cx,store};
}
test('production source keeps strict enforcement off and signing key unprovisioned',()=>{
 assert.match(block,/const PASS_PUBLIC_KEY_JWK = null;/);assert.match(block,/const SIGNED_JAMB_ACCESS_REQUIRED = false;/);
 const x=make({strict:false,pinned:false,credential:null});assert.equal(x.cx.checkAccess(),true);
});
test('strict test policy rejects locally fabricated access until a cached credential is verified',async()=>{
 const x=make();assert.equal(x.cx.checkAccess(),false);await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);
});
test('altered credentials, other app, wrong tier, expired lease, unsigned binding and tampering fail closed',async()=>{
 for(const credential of [token({sub:'f'.repeat(64)}),token({aud:'mea'}),token({tier:'plus'}),token({offlineUntil:now-1}),token({offlineUntil:now+86400*10}),token({sub:undefined}),token().replace(/.$/,'!'),token({iat:now+120}),token({exp:now-1})]){
  const x=make({credential});await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),false);
 }
 const x=make({pinned:false});await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),false);
});
test('binding rejects a different email or SNAP credential and invalidates the verified in-memory grant on change',async()=>{
 for(const stored of [{...identity,email:'other@example.test'},{...identity,snapToken:otherToken}]){
  const x=make({stored});await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),false);
 }
 const x=make();await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);
 x.store.set('jamb-paid-pass-credentials-v1',{...identity,snapToken:otherToken});assert.equal(x.cx.checkAccess(),false);
});
test('network failure preserves verified offline lease; explicit inactive status invalidates it',async()=>{
 const x=make({answers:[null,{ok:false,status:401,data:{active:false}}]});await x.cx.restoreCachedPaidPass();
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),true);await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),false);
});
test('online response must carry valid signature and matching expiry',async()=>{
 const credential=token(),expires=new Date((now+86400*30)*1000).toISOString();
 const x=make({credential:null,answers:[{data:{active:true,expires:new Date().toISOString(),credential}},{data:{active:true,expires,credential}}]});
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),false);
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),true);
});
test('stale server response cannot reactivate pass after more recent inactive response',async()=>{
 let release;const first=new Promise(r=>release=r),credential=token(),expires=new Date((now+86400*30)*1000).toISOString();
 const x=make({answers:[()=>first,{ok:false,status:401,data:{active:false}}]});
 const pending=x.cx.refreshPaidPassStatus();await x.cx.refreshPaidPassStatus();release({data:{active:true,expires,credential}});await pending;
 assert.equal(x.cx.checkAccess(),false);
});

test('authenticated My Exams App student pass can authorize JAMB offline pilot',async()=>{const shared={app:'mea',email,snapToken};const binding=createHash('sha256').update(JSON.stringify(['mea',email,snapToken])).digest('hex');const x=make({stored:shared,credential:token({aud:'mea',tier:'student',sub:binding})});x.store.set('access',{fromExamsApp:true,expires:new Date(Date.now()+86400000).toISOString()});await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);x.store.set('mea-snap',otherToken);assert.equal(x.cx.checkAccess(),false);});
test('signed school lease is bound to exact class seat and allocated token',async()=>{
 const school={classCode:'C-TEST',name:'Ada'};
 const binding=createHash('sha256').update(JSON.stringify(['school',school.classCode,school.name,snapToken])).digest('hex');
 const x=make({stored:null,credential:token({aud:'school',tier:'student',sub:binding})});
 x.store.set('access',{source:'school',schoolSeat:school,expires:new Date(Date.now()+86400000).toISOString()});
 await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);
 x.store.set('access',{source:'school',schoolSeat:{...school,name:'Other'},expires:new Date(Date.now()+86400000).toISOString()});
 assert.equal(x.cx.checkAccess(),false);await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),false);
});
test('demo lease is bound to original application and redemption credential',async()=>{
 const secret='c'.repeat(64),binding=createHash('sha256').update(JSON.stringify(['demo','jamb',secret,snapToken])).digest('hex');
 const x=make({stored:null,credential:token({aud:'demo',tier:'jamb',scope:'jamb',sub:binding})});
 x.store.set('access',{source:'demo',expires:new Date(Date.now()+86400000).toISOString()});
 x.store.set('jamb-demo-entitlement-v1',{credential:secret,snapToken,expires:new Date(Date.now()+86400000).toISOString()});
 await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);
 x.store.set('jamb-demo-entitlement-v1',{credential:'d'.repeat(64),snapToken,expires:new Date(Date.now()+86400000).toISOString()});
 assert.equal(x.cx.checkAccess(),false);
 x.store.set('jamb-demo-entitlement-v1',{credential:secret,snapToken,expires:new Date(Date.now()+86400000).toISOString()});
 x.store.set('jamb-offline-pass-v1',token({aud:'demo',tier:'plus',scope:'mea',sub:binding}));
 await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),false);
});
test('school signed lease stays valid on outage but explicit inactive invalidates; unsigned renewal cannot extend',async()=>{
 const school={classCode:'C-TEST',name:'Ada'};
 const binding=createHash('sha256').update(JSON.stringify(['school',school.classCode,school.name,snapToken])).digest('hex');
 const x=make({stored:null,credential:token({aud:'school',tier:'plus',sub:binding}),answers:[null,{data:{active:true,expires:new Date(Date.now()+86400000*30).toISOString()}},{ok:false,status:401,data:{active:false}}]});
 x.store.set('access',{source:'school',schoolSeat:school,expires:new Date(Date.now()+86400000).toISOString()});
 await x.cx.restoreCachedPaidPass();assert.equal(x.cx.checkAccess(),true);
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),true);
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),false);
 await x.cx.refreshPaidPassStatus();assert.equal(x.cx.checkAccess(),false);
});
