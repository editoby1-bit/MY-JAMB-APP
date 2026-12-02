/* Non-destructive shared example renderer: only recognised Example (roman numeral) + Solution blocks. */
window.renderSharedColourExamples=function(root,subject){
 const useSolution=new Set(['mathematics','economics','commerce','physics','chemistry','biology']).has(String(subject||'').toLowerCase());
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

// Figure anchors refer to the authored text. After card rendering, the
// anchor text still lives in the question, solution or surrounding paragraph.
function renderLessonFigures(root, specs) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const byNode = new Map();
  for (const spec of specs) {
    const node = nodes.find(item => item.nodeValue.includes(spec.anchor));
    if (!node) continue;
    const end = node.nodeValue.indexOf(spec.anchor) + spec.anchor.length;
    if (!byNode.has(node)) byNode.set(node, []);
    byNode.get(node).push({ end, html: spec.html });
  }
  for (const [node, figures] of byNode) {
    for (const { end, html } of figures.sort((a, b) => b.end - a.end)) {
      const trailing = node.splitText(end);
      const holder = document.createElement('div');
      holder.innerHTML = html;
      trailing.before(holder);
    }
  }
}

function scienceQuickCheckItems(body) {
  const check = body.split('QUICK UNDERSTANDING CHECK')[1]?.split('PRACTICE CONNECTION')[0] || '';
  return [...check.matchAll(/^\d+\.\s+(.+?)\s+Answer:\s+(.+)$/gm)]
    .map(([, question, answer]) => ({ question, answer }));
}

function renderScienceLesson(root, subject, id, body, { hideQuickCheck = false } = {}) {
  const glossary = subject === 'biology'
    ? /\n\nDEFINITION OF TERMS\n([\s\S]+?)(?=\n\nQUICK UNDERSTANDING CHECK\n)/.exec(body)
    : null;
  const end = glossary ? glossary.index + glossary[0].length : 0;
  const tail = hideQuickCheck
    ? body.slice(end).replace(/\n\nQUICK UNDERSTANDING CHECK\n[\s\S]*?(?=\n\nPRACTICE CONNECTION|$)/, '')
    : body.slice(end);
  root.textContent = glossary ? body.slice(0, glossary.index) : tail;
  if (glossary) {
    const section = document.createElement('section');
    section.className = 'kp-definition-of-terms';
    const heading = document.createElement('h3');
    heading.textContent = 'Definition of Terms';
    const list = document.createElement('dl');
    for (const entry of glossary[1].split('\n')) {
      const [term, definition] = entry.split(' — ', 2);
      const label = document.createElement('dt');
      label.textContent = term;
      const meaning = document.createElement('dd');
      meaning.textContent = definition;
      list.append(label, meaning);
    }
    section.append(heading, list);
    root.append(section, document.createTextNode(tail));
  }
  window.renderSharedColourExamples(root, subject);
  const figures = window[subject.toUpperCase() + '_PREVIEW_FIGURES'];
  renderLessonFigures(root, figures?.[id] || []);
}

function renderScienceUnderstandingCheck(panel, subject, items, close) {
  if (!items.length) {
    panel.textContent = 'Understanding checks are being prepared.';
    return;
  }
  const escapeText = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  let index = 0;
  const reviewed = new Set();

  function draw() {
    const item = items[index];
    const answer = reviewed.has(index)
      ? '<div class="kp-inline-feedback"><strong>Answer</strong><p>' + escapeText(item.answer) + '</p></div>'
      : '<button type="button" class="attention-practice" id="physicsReveal">✨ Reveal Answer</button>';
    panel.innerHTML = '<h3>✨ ' + escapeText(subject) + ' · Quick Understanding Check</h3>' +
      '<p>Question ' + (index + 1) + ' of ' + items.length + '</p>' +
      '<p><strong>' + escapeText(item.question) + '</strong></p>' + answer +
      '<div class="kp-inline-nav"><button type="button" id="physicsBack">' + (index ? '← Previous' : 'Close') +
      '</button><button type="button" id="physicsNext">' + (index === items.length - 1 ? 'Finish' : 'Next →') +
      '</button></div>';
    const reveal = panel.querySelector('#physicsReveal');
    if (reveal) reveal.onclick = () => { reviewed.add(index); draw(); panel.querySelector('#physicsNext').focus(); };
    panel.querySelector('#physicsBack').onclick = () => {
      if (index) { index--; draw(); panel.querySelector('#physicsBack').focus(); }
      else close();
    };
    panel.querySelector('#physicsNext').onclick = () => {
      if (++index < items.length) { draw(); panel.querySelector('#physicsReveal, #physicsNext').focus(); return; }
      panel.innerHTML = '<h3>Check complete</h3><p>Reviewed ' + reviewed.size + ' of ' + items.length +
        ' answers. Return to the lesson to revise any difficult ideas.</p>' +
        '<button type="button" id="physicsClose">Return to lesson</button>';
      const button = panel.querySelector('#physicsClose');
      button.onclick = close;
      button.focus();
    };
  }
  draw();
}
