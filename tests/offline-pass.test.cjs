const test = require('node:test');
const assert = require('node:assert/strict');
const {webcrypto,generateKeyPairSync,sign,createHash} = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const start = source.indexOf('  async function verifyOfflinePass(');
const end = source.indexOf('  function paidPassForApi(',start);
assert.ok(start>=0 && end>start);
const identity={app:"jamb",email:"student@example.test",snapToken:"a".repeat(24)};
const sub=createHash("sha256").update(JSON.stringify(["jamb",identity.email,identity.snapToken])).digest("hex");
const verify = vm.runInNewContext(source.slice(start,end)+'\nverifyOfflinePass',{crypto:webcrypto,atob,TextDecoder,TextEncoder,PASS_PUBLIC_KEY_JWK:null,teachPassForApi:()=>identity});
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const jwk=publicKey.export({format:'jwk'});
const now=Math.floor(Date.now()/1000);
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(overrides={},header={alg:'ES256',typ:'JWT',kid:'pass-v1'},key=privateKey){
  const input=encode(header)+'.'+encode({iss:'editoby-api',aud:'jamb',tier:'jamb',iat:now-10,exp:now+3600,offlineUntil:now+1800,sub,...overrides});
  return input+'.'+sign('sha256',Buffer.from(input),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
test('valid signed JAMB credential accepted',async()=>assert.equal((await verify(token(),jwk)).aud,'jamb'));
test('wrong app, tier, issuer, expiry and future issue time rejected',async()=>{
  for(const claims of [{aud:'mea'},{tier:'plus'},{iss:'other'},{exp:now-1},{iat:now+3600},{exp:'9999999999'},{iat:now-10,exp:now-20}])assert.equal(await verify(token(claims),jwk),null);
});
test('altered payload and unrelated signing key rejected',async()=>{
  const [h,p,s]=token().split('.');
  assert.equal(await verify(h+'.'+encode({aud:'jamb',exp:now+99999})+'.'+s,jwk),null);
  const other=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  assert.equal(await verify(token({},undefined,other.privateKey),jwk),null);
});
test('missing key, malformed token and wrong header rejected',async()=>{
  assert.equal(await verify(token()),null);
  for(const bad of ['', 'a.b.c','x'.repeat(4097),token({}, {alg:'none',typ:'JWT',kid:'pass-v1'}),token({}, {alg:'ES256',typ:'JWT',kid:'other'})])assert.equal(await verify(bad,jwk),null);
});
