const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const fn=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const code=fn('  function snapToken()','  function setSnapPass(')+fn('  function existingPaidPassCandidate()','  let existingPassLinkBusy')+fn('  function grantJambFromExamsApp()','  /* ════════ EMAIL MODAL');
const expires=new Date(Date.now()+86400000).toISOString(),token='a'.repeat(24),email='ada@example.test';
function setup(access,extra={}){
 const store=new Map(Object.entries({'mea-access-v1':access,'mea-snap':token,...extra}));
 const cx={SK_ACCESS:'jamb-access',SK_SNAP_TOKEN:'jamb-snap',MEA_SNAP_TOKEN:'mea-snap',SK_CLASS:'jamb-class',loadPref:k=>store.get(k),savePref:(k,v)=>store.set(k,v),refreshChallengeBtn(){}};
 vm.createContext(cx);vm.runInContext(code,cx);cx.grantJambFromExamsApp();return {store,cx};
}
test('MEA direct payment is automatically shared without a second purchase or token',()=>{
 const x=setup({expires,source:'paid'},{'mea-paid-pass-credentials-v1':{app:'mea',email,snapToken:token}});
 const pass=x.cx.teachPassForApi();assert.equal(pass.app,'mea');assert.equal(pass.email,email);assert.equal(pass.snapToken,token);
 x.store.set('mea-snap','b'.repeat(24));assert.equal(x.cx.teachPassForApi(),undefined);
});
test('MEA school seat shares only canonical seat and token, not membership PIN',()=>{
 const seat={classCode:'C-TEST',name:'Ada'};
 const x=setup({expires,source:'school',schoolSeat:seat},{'mea-class-v1':{...seat,pin:'1234'}});
 assert.equal(x.cx.teachPassForApi().app,'school');assert.equal(x.cx.teachPassForApi().pin,undefined);
 x.store.delete('mea-class-v1');assert.equal(x.cx.teachPassForApi(),undefined);
});
test('MEA demo never creates shared access or exposes its token to JAMB',()=>{
 const x=setup({expires,source:'demo'});assert.equal(x.store.get('jamb-access'),undefined);
 x.store.set('jamb-access',{expires,fromExamsApp:true});assert.equal(x.cx.snapToken(),null);assert.equal(x.cx.teachPassForApi(),undefined);
});
test('a longer direct JAMB pass survives sharing',()=>{
 const x=setup({expires,source:'paid'},{'jamb-access':{expires:new Date(Date.now()+86400000*2).toISOString()},'jamb-snap':'c'.repeat(24)});
 assert.equal(x.store.get('jamb-access').fromExamsApp,undefined);assert.equal(x.cx.snapToken(),'c'.repeat(24));
});
