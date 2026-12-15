import {readFile,writeFile,mkdir} from 'node:fs/promises';
const url=new URL(process.env.SNAP_STAGING_URL||'');
if(url.protocol!=='https:'||url.hostname==='editoby-api.vercel.app'||url.pathname!=='/api/mark'||url.username||url.password||url.search||url.hash) throw Error('Dedicated staging HTTPS endpoint required');
const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
const old="const SNAP_API_URL = 'https://editoby-api.vercel.app/api/mark';";
if(!source.includes(old)) throw Error('Endpoint marker missing');
await mkdir('snap-staging-output',{recursive:true});
await writeFile('snap-staging-output/app.js',source.replace(old,'const SNAP_API_URL = '+JSON.stringify(url.href)+';'));
console.log('Staging JS generated; deploy only on isolated test origin. Other app APIs are unchanged; do not use real payment or login flows.');
