import {readFile,writeFile,mkdir} from 'node:fs/promises';
const url=new URL(process.env.SNAP_STAGING_URL||'');
const target='https://editoby-snap-staging.vercel.app/api/mark';
if(url.href!==target || url.username || url.password) throw Error('Exact isolated staging HTTPS endpoint required');
const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
const marker=/(\bconst SNAP_API_URL[ \t]*=[ \t]*)'https:\/\/editoby-api\.vercel\.app\/api\/mark';/g;
if([...source.matchAll(marker)].length!==1) throw Error('Expected exactly one production SNAP endpoint marker');
// Endpoint substitution alone does NOT isolate other student app services.
// This artifact is for offline/mock regression verification only. The separate
// same-origin staging harness is the only approved live test interface.
const built=source.replace(marker,(_,prefix)=>prefix+JSON.stringify(url.href)+';');
await mkdir('snap-staging-output',{recursive:true});
await writeFile('snap-staging-output/app.js',built);
console.log('Endpoint-only offline regression artifact generated. Do not deploy the full app: login/payment and other APIs are not isolated.');
