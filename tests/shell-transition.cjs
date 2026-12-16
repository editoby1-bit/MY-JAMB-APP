// Real Chromium service-worker transition against a synthetic same-origin
// shell fixture. The existing full app browser checks cover actual controls.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const boot=app.slice(app.indexOf("  // Offline support (see sw.js)"),app.lastIndexOf('})();'));
assert.ok(boot.includes('navigator.serviceWorker.register'));
const marker='security-159',future='security-160-fixture';
let release=marker,mismatch=false,failAsset=false;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const send=(body,type)=>{res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);};
 if(url.pathname==='/'||url.pathname==='/index.html')return send('<!doctype html><meta name="jamb-shell-release" content="'+release+'"><script src="app.js?v='+release+'"></script><script src="startup-recovery.js?v=2"></script><body>'+release+'</body>','text/html');
 if(url.pathname==='/sw.js')return send(('// fixture revision '+release+' '+mismatch+' '+failAsset+'\n')+sw.replaceAll(marker,release).replaceAll('jamb-app-v13-security',release===marker?'jamb-app-v13-security':'jamb-app-v14-fixture').replaceAll('jamb-app-v12-security',release===marker?'jamb-app-v12-security':'jamb-app-v13-security'),'application/javascript');
 if(url.pathname==='/app.js')return send("const JAMB_SHELL_RELEASE = '"+(mismatch?'wrong-release':url.searchParams.get('v'))+"';\nwindow.bootRelease=JAMB_SHELL_RELEASE;window.showInfoToast=m=>window.updateNotice=m;\n"+boot,'application/javascript');
 if(url.pathname==='/startup-recovery.js'){if(failAsset){res.writeHead(503);return res.end('unavailable');}return send('// fixture','application/javascript');}
 if(url.pathname==='/content-manifest.json')return send('{}','application/json');
 res.writeHead(404);res.end();
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();await page.goto(base);
  await page.waitForFunction(()=>navigator.serviceWorker.controller && window.bootRelease==='security-159');
  await page.evaluate(async()=>{localStorage.setItem('jamb-pending-checkout-v1',JSON.stringify({reference:'SYNTHETIC'}));localStorage.setItem('jamb-access-v1','synthetic-pass');const c=await caches.open('jamb-content-v1');await c.put('./saved-content',new Response('saved'));window.unsavedExam='still-present';});
  // A changed index with incomplete/incorrect app must not replace the offline generation.
  release=future;mismatch=true;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.installing&&!r.waiting;});
  assert.equal(await page.evaluate(()=>window.unsavedExam),'still-present');
  await page.reload();assert.equal(await page.evaluate(()=>window.bootRelease),marker);
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.installing&&!r.waiting;});
  await page.evaluate(()=>{window.unsavedExam='still-present';});
  // Different failure: correct marker but one required asset missing.
  mismatch=false;failAsset=true;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.installing&&!r.waiting;});
  assert.equal(await page.evaluate(()=>window.unsavedExam),'still-present');
  // Complete release is installed but must wait while the session remains open.
  failAsset=false;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.equal(await page.evaluate(()=>window.unsavedExam),'still-present');
  assert.equal(await page.evaluate(()=>window.bootRelease),marker);
  assert.equal(await page.evaluate(()=>localStorage.getItem('jamb-access-v1')),'synthetic-pass');
  // Close old client. New generation activates naturally; no storage or content deletion.
  await page.close();const next=await context.newPage();await next.goto(base);
  await next.waitForFunction(()=>window.bootRelease==='security-160-fixture' && navigator.serviceWorker.controller);
  await next.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.waiting&&!r.installing;});
  assert.equal(await next.evaluate(()=>localStorage.getItem('jamb-access-v1')),'synthetic-pass');
  assert.equal(await next.evaluate(()=>JSON.parse(localStorage.getItem('jamb-pending-checkout-v1')).reference),'SYNTHETIC');
  assert.equal(await next.evaluate(async()=>await (await (await caches.open('jamb-content-v1')).match('./saved-content')).text()),'saved');
  await context.setOffline(true);await next.reload();assert.equal(await next.evaluate(()=>window.bootRelease),future);
  assert.equal(await next.evaluate(()=>localStorage.getItem('jamb-access-v1')),'synthetic-pass');
  console.log('PASS coherent shell failure, waiting activation, local pass/pending receipt and saved content survive offline reopen');
  await context.close();
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
