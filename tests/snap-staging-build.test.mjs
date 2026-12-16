import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./build-snap-staging.mjs',import.meta.url));
test('staging builder rejects production and malformed endpoints',async()=>{
 const cwd=await mkdtemp(join(tmpdir(),'snap-build-'));
 try{
 for(const url of ['https://editoby-api.vercel.app/api/mark','http://staging.example/api/mark','https://editoby-snap-staging.vercel.app/api/mark?x=1','https://staging.example/other','https://staging.example/api/mark']){
 const r=spawnSync(process.execPath,[script],{cwd,env:{...process.env,SNAP_STAGING_URL:url}});
 assert.notEqual(r.status,0,url);
 }
 }finally{await rm(cwd,{recursive:true,force:true})}
});
test('staging builder changes only the configured endpoint',async()=>{
 const cwd=await mkdtemp(join(tmpdir(),'snap-build-'));
 try{
 const url='https://editoby-snap-staging.vercel.app/api/mark';
 const r=spawnSync(process.execPath,[script],{cwd,env:{...process.env,SNAP_STAGING_URL:url}});
 assert.equal(r.status,0,String(r.stderr));
 const original=await readFile(new URL('../app.js',import.meta.url),'utf8');
 const built=await readFile(join(cwd,'snap-staging-output/app.js'),'utf8');
 assert.equal(built,original.replace(/(\bconst SNAP_API_URL[ \t]*=[ \t]*)'https:\/\/editoby-api\.vercel\.app\/api\/mark';/,(_,prefix)=>prefix+JSON.stringify(url)+';'));
 }finally{await rm(cwd,{recursive:true,force:true})}
});
