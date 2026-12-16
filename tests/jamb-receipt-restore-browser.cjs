const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const block=source.slice(source.indexOf('  let manualRestoreBusy=false;'),source.indexOf('  // Explicit opt-in on a test device'));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*',route=>route.abort());
  await page.goto('about:blank');
  await page.evaluate(code=>{
   const storage=new Map(),calls=[],messages=[];
   const expires=new Date(Date.now()+86400000).toISOString(),paidAt=new Date(Date.now()-10000).toISOString();
   Object.assign(window,{SK_ACCESS:'access',SK_TIER:'tier',SK_SNAP_TOKEN:'snap',SK_SW_CREDITS:'balance',JAMB_PENDING_CHECKOUT:'pending',API_BASE:'https://api.invalid',state:{currentUser:'Ada'},checkoutBusy:false,existingPassLinkBusy:false,verifiedOfflinePass:null,passStatusGeneration:0,
    loadPref:k=>storage.get(k)??null,savePref:(k,v)=>storage.set(k,v),existingPaidPassCandidate:()=>null,refreshPaidPassStatus:async()=>{},refreshUpgradeBar(){},refreshChallengeBtn(){},showInfoToast(){},alert:m=>messages.push(m),withJambCheckoutLock:fn=>fn(),
    fetch:async(url,o)=>{const body=JSON.parse(o.body);calls.push(body);return {ok:true,json:async()=>url.endsWith('pass-status')?{active:true,tier:'plus',expires}:{restored:true,app:body.app,tier:'plus',paidAt,expires,snapToken:'a'.repeat(24),snapsLeft:50}};},
    result:()=>({calls,messages,access:storage.get('access'),creds:storage.get('jamb-paid-pass-credentials-v1')})});
   // No application or external script is loaded; only the actual modal and mocked receipt flow.
   (0,eval)(code+'\nwindow.openRestoreModal=openRestoreModal;');window.openRestoreModal();
  },block);
  await page.selectOption('#restoreApp','mea');
  await page.fill('#restoreEmail','ada@example.test');await page.fill('#restoreRef','MEA-receipt');
  await page.click('#restoreGo');
  await page.waitForFunction(()=>!document.getElementById('restoreModalOverlay'));
  const r=await page.evaluate(()=>window.result());
  assert.equal(r.calls[0].app,'mea');assert.equal(r.calls[1].app,'mea');assert.equal(r.access.source,'mea-restored');assert.equal(r.creds.app,'mea');
  assert.match(r.messages[0],/Pass restored/);
  console.log('PASS Better Scores Student Pass receipt modal (mobile viewport; mocked network only)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
