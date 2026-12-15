import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('application parses',()=>new vm.Script(js));
test('camera and gallery controls have unique IDs and correct capture modes',()=>{
 for(const id of ['swSnapBtn','swGalleryBtn','swFileInput','swGalleryInput','swProcessing']) assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.match(html,/<input[^>]*id="swFileInput"[^>]*capture="environment"/);
 assert.doesNotMatch(html.match(/<input[^>]*id="swGalleryInput"[^>]*>/)[0],/capture=/);
});
test('both inputs route to photo review',()=>{
 for(const id of ['swFileInput','swGalleryInput']) assert.ok(js.includes("getElementById('"+id+"')?.addEventListener('change', handleSWFile)"));
 assert.match(js,/await confirmSWPhoto\(photo\)/);
});
test('retry reuses payload and clears processing indicator',()=>{
 const code=js.slice(js.indexOf('async function sendWorkingToMark'),js.indexOf('function showSWResult'));
 assert.ok(code.indexOf('const payload = JSON.stringify')<code.indexOf('while ('));
 assert.match(code,/body:payload/);
 assert.match(code,/finally \{ if \(proc\) proc.classList.add\('hidden'\)/);
});

test('assessment exit warning is scoped to request lifecycle',()=>{
 const code=js.slice(js.indexOf('async function sendWorkingToMark'),js.indexOf('function showSWResult'));
 assert.ok(code.includes("window.addEventListener('beforeunload', warnBeforeUnload)"));
 assert.ok(code.includes("window.removeEventListener('beforeunload', warnBeforeUnload)"));
 assert.match(code,/finally\s*\{\s*window.removeEventListener/);
 assert.ok(code.includes('void syncSWCredits()'));
});
