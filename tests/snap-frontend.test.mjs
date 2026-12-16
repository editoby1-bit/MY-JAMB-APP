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

test('camera and gallery buttons call distinct capture routes and proceed is wired',()=>{
 assert.match(js,/getElementById\('swSnapBtn'\)\?\.addEventListener\('click', \(\) => triggerSWSnap\(false\)\)/);
 assert.match(js,/getElementById\('swGalleryBtn'\)\?\.addEventListener\('click', \(\) => triggerSWSnap\(true\)\)/);
 assert.match(js,/getElementById\('swProceedBtn'\)\?\.addEventListener\('click', swProceed\)/);
});
test('per-question assessment lock handles mixed subjects, revisits, answer selection and review',()=>{
 const q1={sourceSubject:'mathematics'}, q2={sourceSubject:'physics'}, q3={sourceSubject:'english'};
 const state={mode:'showworking',reviewMode:false,currentQuestions:[q1,q2,q3],subjects:['english','mathematics','physics'],answers:[null,null,null],currentIndex:0,swAssessments:new Map()};
 const context={state,SW_SUBJECTS:['mathematics','physics','chemistry','economics','accounting']};
 vm.createContext(context);
 const code=js.slice(js.indexOf('  function swSubjectKey('),js.indexOf('  function renderSWPanel('));
 vm.runInContext(code,context);
 assert.equal(context.swNeedsAssessment(q1),true);
 state.swAssessments.set(q1,{working:{}});
 assert.equal(context.swNeedsAssessment(q1),false);
 state.currentIndex=1;
 assert.equal(context.swNeedsAssessment(q2),true);
 state.currentIndex=2;
 assert.equal(context.swNeedsAssessment(q3),false);
 state.currentIndex=0;
 assert.equal(context.swNeedsAssessment(q1),false);
 state.swAssessments.clear();
 state.answers[0]=1;
 assert.equal(context.swNeedsAssessment(q1),false);
 state.currentIndex=1;state.reviewMode=true;
 assert.equal(context.swNeedsAssessment(q2),false);
});
test('camera and gallery select the intended file input synchronously',async()=>{
 const calls=[];
 const q={sourceSubject:'mathematics'};
 const context={state:{currentQuestions:[q],currentIndex:0},swBusy:false,swNeedsAssessment:()=>true,checkAccess:()=>true,snapToken:()=> 'mock',getSWCredits:()=>10,syncSWCredits:async()=>10,document:{getElementById:id=>({click:()=>calls.push(id)})}};
 vm.createContext(context);
 vm.runInContext(js.slice(js.indexOf('  async function triggerSWSnap('),js.indexOf('  // Out of snaps: offer')),context);
 await context.triggerSWSnap(false);await context.triggerSWSnap(true);
 assert.deepEqual(calls,['swFileInput','swGalleryInput']);
});
test('completion indexes persist but images and feedback do not',()=>{
 const code=js.slice(js.indexOf('  function saveActivePaper('),js.indexOf('  function restoreActivePaper('));
 assert.match(code,/swCompleted: state\.currentQuestions\.flatMap/);
 assert.doesNotMatch(code,/base64|image|working:|raw:/);
 const restore=js.slice(js.indexOf('  function restoreActivePaper('),js.indexOf('    state.answers = saved.answers;'));
 assert.match(restore,/state\.swAssessments\.set\(saved\.questions\[idx\], \{dismissed:true\}\)/);
});
