/* Non-destructive shared example renderer: only recognised Example (roman numeral) + Solution blocks. */
window.renderSharedColourExamples=function(root,subject){
 const useSolution=new Set(['mathematics','economics','commerce','physics','chemistry']).has(String(subject||'').toLowerCase());
 const answerLabel=useSolution?'Solution':'Answer';
 if(!root)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
 const exampleStart=/(?:^|\n)(Example\s*\([ivxlcdm]+\)[^\n]*)(?:\n)/gi;
 for(const node of nodes){
  const text=node.nodeValue;if(!text||!exampleStart.test(text)){exampleStart.lastIndex=0;continue}
  exampleStart.lastIndex=0;
  const fragment=document.createDocumentFragment();let cursor=0,match;
  while((match=exampleStart.exec(text))){
   const start=match.index+(text[match.index]==='\n'?1:0);
   const bodyStart=match.index+match[0].length;
   const rest=text.slice(bodyStart);
   const solutionMatch=/(?:^|\n)(?:Solution|Answer)\s*:?\s*(?=\n|$)/i.exec(rest);
   if(!solutionMatch)continue;
   const solutionStart=bodyStart+solutionMatch.index+(rest[solutionMatch.index]==='\n'?1:0);
   const solutionBodyStart=solutionStart+solutionMatch[0].replace(/^\n/,'').length;
   const next=/(?:\n\s*\n|\n(?=\d+\.\s+[A-Z][A-Z\s/–-]{4,}\n)|\n(?=Example\s*\([ivxlcdm]+\)))/i.exec(text.slice(solutionBodyStart));
   const end=next?solutionBodyStart+next.index:text.length;
   if(start<cursor)continue;
   if(start>cursor)fragment.appendChild(document.createTextNode(text.slice(cursor,start)));
   const card=document.createElement('section');card.className='kp-worked-example';
   const question=document.createElement('div');question.className='kp-example-question';
   const heading=document.createElement('strong');heading.textContent=match[1].trim();
   question.appendChild(heading);question.appendChild(document.createTextNode(text.slice(bodyStart,solutionStart).trim()));
   const answer=document.createElement('div');answer.className='kp-example-solution';
   const label=document.createElement('strong');label.textContent=answerLabel;
   answer.appendChild(label);answer.appendChild(document.createTextNode(text.slice(solutionBodyStart,end).trim()));
   card.appendChild(question);card.appendChild(answer);fragment.appendChild(card);
   cursor=end;exampleStart.lastIndex=end;
  }
  if(cursor){fragment.appendChild(document.createTextNode(text.slice(cursor)));node.replaceWith(fragment)}
 }
};

const chemistryBatchSize = 4;
function populateChemistryBatchLinks() {
  const nav = document.getElementById('chemistryBatchLinks');
  nav.hidden = currentSubject !== 'chemistry';
  nav.replaceChildren();
  if (nav.hidden) return;
  const batchCount = Math.ceil(lessons.length / chemistryBatchSize);
  for (let batch = 1; batch <= batchCount; batch++) {
    const link = document.createElement('a');
    const target = new URL(location.href);
    target.searchParams.delete('lesson');
    target.searchParams.set('batch', batch);
    link.href = target;
    link.dataset.batch = batch;
    link.textContent = 'Batch ' + batch;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.href !== link.href) history.pushState(null, '', link.href);
      sel.value = String((batch - 1) * chemistryBatchSize);
      sel.dispatchEvent(new Event('change'));
    });
    nav.appendChild(link);
  }
}
function populateLessonOptions() {
  sel.replaceChildren();
  const isChemistry = currentSubject === 'chemistry';
  const usesLessonNumbers = ['mathematics', 'crs', 'english', 'literature', 'physics', 'chemistry'].includes(currentSubject);
  let group = sel;
  lessons.forEach((lesson, index) => {
    if (isChemistry && index % chemistryBatchSize === 0) {
      const batch = index / chemistryBatchSize + 1;
      const last = Math.min(index + chemistryBatchSize, lessons.length);
      group = document.createElement('optgroup');
      group.label = 'Batch ' + batch + ' · Lessons ' + (index + 1) + '–' + last;
      sel.appendChild(group);
    }
    const option = document.createElement('option');
    option.value = index;
    const number = usesLessonNumbers ? (index + 1) + '. ' : '';
    option.textContent = number + lesson.new.title + (currentSubject === 'mathematics' ? ' · ✓ Revised' : '');
    group.appendChild(option);
  });
}
function selectRequestedLesson() {
  const params = new URLSearchParams(location.search);
  const requested = params.get('lesson');
  const requestedIndex = requested ? lessons.findIndex((lesson, index) => lesson.id === requested || String(index + 1) === requested) : -1;
  if (requestedIndex >= 0) {
    sel.value = String(requestedIndex);
    return;
  }
  if (currentSubject === 'chemistry') {
    const lastBatch = Math.ceil(lessons.length / chemistryBatchSize);
    const batch = params.get('batch') || String(lastBatch);
    if (!/^[1-9]\d*$/.test(batch) || Number(batch) > lastBatch || (requested && (requested.startsWith('chemistry-') || /^\d+$/.test(requested)))) {
      document.getElementById('newText').textContent = 'The requested Chemistry lesson or batch could not load. Reconnect and reload the preview.';
      sel.selectedIndex = -1;
      return;
    }
    sel.value = String((Number(batch) - 1) * chemistryBatchSize);
    return;
  }
  sel.value = '0';
}
function markCurrentChemistryBatch() {
  const currentBatch = sel.value === '' ? 0 : Math.floor(Number(sel.value) / chemistryBatchSize) + 1;
  for (const link of document.querySelectorAll('#chemistryBatchLinks a')) {
    if (Number(link.dataset.batch) === currentBatch) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('popstate', () => {
  if (currentSubject !== 'chemistry') return;
  selectRequestedLesson();
  sel.dispatchEvent(new Event('change'));
});

function renderLessonFigures(root, specs) {
 if(!specs.length)return;
 const original=root.textContent;
 const matches=specs.map(spec=>({...spec,pos:original.indexOf(spec.anchor)})).filter(spec=>spec.pos>=0).sort((a,b)=>a.pos-b.pos);
 if(!matches.length)return;
 root.textContent='';
 let cursor=0;
 for(const spec of matches){
  const end=spec.pos+spec.anchor.length;
  root.appendChild(document.createTextNode(original.slice(cursor,end)+'\n'));
  const holder=document.createElement('div');holder.innerHTML=spec.html;
  root.appendChild(holder);
  cursor=end;
 }
 root.appendChild(document.createTextNode(original.slice(cursor)));
}

function escapePractice(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function physicsPreviewUnderstandingCheck(lesson){
 const panel=document.getElementById('practicePanel');
 const text=lesson.new.body.split('QUICK UNDERSTANDING CHECK')[1]||'';
 const items=[...text.matchAll(/^\d+\.\s+(.+?)\s+Answer:\s+(.+)$/gm)].slice(0,5).map(m=>({question:m[1],answer:m[2]}));
 if(!items.length){panel.innerHTML='<p>Understanding checks are being prepared.</p>';return}
 let index=0;const seen=new Set();
 function show(){const item=items[index];panel.innerHTML='<h2>✨ '+(currentSubject==='chemistry'?'Chemistry':'Physics')+' · Quick Understanding Check</h2><p>Question '+(index+1)+' of '+items.length+'</p><p><strong>'+escapePractice(item.question)+'</strong></p>'+(seen.has(index)?'<div class="kp-inline-feedback"><strong>Answer</strong><p>'+escapePractice(item.answer)+'</p></div>':'<button type="button" class="attention-practice" id="physicsReveal">✨ Reveal Answer</button>')+'<div class="kp-inline-nav"><button type="button" id="physicsBack">'+(index?'← Previous':'Close')+'</button><button type="button" id="physicsNext">'+(index===items.length-1?'Finish':'Next →')+'</button></div>';const reveal=document.getElementById('physicsReveal');if(reveal)reveal.onclick=()=>{seen.add(index);show()};document.getElementById('physicsBack').onclick=()=>{if(index){index--;show()}else panel.classList.add('hidden')};document.getElementById('physicsNext').onclick=()=>{if(index<items.length-1){index++;show()}else{panel.innerHTML='<h2>Check complete</h2><p>Reviewed '+seen.size+' of '+items.length+' answers. Return to the lesson to revise any difficult ideas.</p>'}}}
 show();
}
