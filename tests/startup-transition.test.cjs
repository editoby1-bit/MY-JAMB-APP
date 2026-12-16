const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),startup=fs.readFileSync(path.join(root,'startup-recovery.js'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
test('shell release version, HTML, main bundle and worker agree; no forced update activation',()=>{
 const release=sw.match(/const SHELL_RELEASE = '([^']+)'/)[1];
 assert.ok(html.includes('<meta name="jamb-shell-release" content="'+release+'"'));
 assert.ok(html.includes('app.js?v='+release));
 assert.ok(app.includes("const JAMB_SHELL_RELEASE = '"+release+"';"));
 assert.doesNotMatch(sw,/self\.skipWaiting\s*\(/);
 const boot=app.slice(app.indexOf('  // Offline support (see sw.js)'));
 assert.doesNotMatch(boot,/location\.reload\s*\(/);
});
test('startup recovery preserves exact payment return query, duplicates and deep link',async()=>{
 let onLoad,callback,destination,unregistered=0;
 const original=new URL('https://example.test/MY-JAMB-APP/?jambCheckoutReturn=1&reference=JAMB-S-candidate&reference=wrong&trxref=other&session=abc#study');
 const location={href:original.href,search:original.search,hash:original.hash,replace:url=>destination=url};
 const cx={URL,location,window:{addEventListener:(name,fn)=>onLoad=fn},setTimeout:fn=>callback=fn,sessionStorage:{getItem:()=>null,setItem(){}},navigator:{onLine:true,serviceWorker:{controller:{},getRegistrations:async()=>[{scope:'https://example.test/MY-JAMB-APP/',unregister:async()=>{unregistered++}},{scope:'https://example.test/other/',unregister:async()=>{throw Error('wrong scope')}}]}},console};
 vm.runInNewContext(startup,cx);onLoad();await callback();
 const out=new URL(destination);assert.equal(unregistered,1);
 assert.deepEqual(out.searchParams.getAll('reference'),original.searchParams.getAll('reference'));assert.equal(out.searchParams.get('trxref'),'other');assert.equal(out.searchParams.get('session'),'abc');assert.equal(out.hash,'#study');
 assert.equal(out.searchParams.get('jambCheckoutReturn'),'1');assert.equal(out.pathname,'/MY-JAMB-APP/index.html');
});
