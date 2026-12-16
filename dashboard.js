(() => {
  const find = selector => document.querySelector(selector);
  const rail = find('#rail');
  const menu = find('#navigationToggle');
  const account = find('.account-menu');

  function setNavigation(open) {
    rail.classList.toggle('is-open', open);
    menu.setAttribute('aria-expanded', String(open));
  }

  menu.addEventListener('click', () => setNavigation(menu.getAttribute('aria-expanded') !== 'true'));
  account.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => { account.open = false; });
  });

  const icon = path => '<svg aria-hidden="true" width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' + path + '"/></svg>';
  const links = [
    ['Dashboard','#homeScreen','M3 10L12 2L21 10V21H15V14H9V21H3Z'],
    ['Past questions','.setup-card','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21'],
    ['Study Library','#bs-collection-0','M5 3H19V22L12 17L5 22Z'],
    ['Exam Intelligence','.collection-panel','M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17'],
    ['My progress','.progress-panel','M3 3V21H22M8 16V11M13 16V5M18 16V8'],
    ['Session history','.history-card','M3 10A9 9 0 1 1 4 17M2 4V10H8M12 7V12L16 14'],
    ['Games','#jambGamesBanner','M3 9Q4 4 9 6H15Q20 4 21 9L23 18Q22 22 17 16H7Q2 22 1 18ZM6 11H10M8 9V13M16 12H17M18 10H19'],
    ['School & class','#jambDashBanner','M1 9L12 4L23 9L12 14ZM5 11V17Q12 22 19 17V11M22 9V17'],
    ['Community','#jambCommunityBanner','M3 4H21V18H10L5 22V18H3ZM7 11H8M11 11H12M15 11H16']
  ];
  links.forEach(([label,target,path], i) => {
    if(i===0 || i===6) rail.insertAdjacentHTML('beforeend','<small>'+(i?'Explore':'Study')+'</small>');
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = icon(path) + label;
    if (i === 0) button.setAttribute('aria-current', 'page');
    button.onclick = () => {
      setNavigation(false);
      if(target==='#bs-collection-0') find(target).showModal();
      else if(target.endsWith('Banner')) find(target).click();
      else if(!i) window.scrollTo(0,0);
      else find(target).scrollIntoView({block:'start'});
    };
    rail.append(button);
  });
  // Preserve the Study Library's dashboard-return and modal handoff behavior
  // without an inline script, including with the candidate strict CSP.
  const library = find('#bs-collection-0');
  library.querySelector('[data-bs-close]').addEventListener('click', () => library.close());
  library.querySelectorAll('.jamb-dash-banner').forEach(button => button.addEventListener('click', () => library.close(), true));
  const cardIcons = {
    jambRepeatBanner: 'M4 10a8 8 0 0 1 14-3l2 2M20 4v5h-5M20 14a8 8 0 0 1-14 3l-2-2M4 20v-5h5',
    jambTrickyBanner: 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 2.2M12 17v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    jambBookletBanner: 'M6 3h9l4 4v14H6ZM14 3v5h5M9 14l2 2 5-5',
    jambTrapsBanner: 'M12 3L2 20h20ZM12 9v4m0 3v.1',
    jambDashBanner: links[7][2],
    jambGamesBanner: links[6][2],
    jambCommunityBanner: links[8][2],
    jambKeyPointsBanner: links[2][2],
    chemistryPreviewLink: 'M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8',
    lessonPreviewLink: 'M6 3h9l4 4v14H6ZM9 12h7m-7 4h7'
  };
  for (const [id, path] of Object.entries(cardIcons)) {
    const tileIcon = find('#' + id + ' .jdb-icon');
    tileIcon.innerHTML = icon(path);
    tileIcon.setAttribute('aria-hidden', 'true');
  }

  function configure(mock, subject) {
    find('[data-value="'+(mock?'combo':'single')+'"]').click();
    find('[data-value="'+(mock?'exam':'practice')+'"]').click();
    if(subject) {
      const select = find('#subjectSelect');
      select.value = subject;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    find('.setup-card').scrollIntoView();
  }
  find('#quick').onclick = () => configure(false);
  find('#mock').onclick = () => configure(true);
  const books = find('#books');
  find('#expand').onclick = function() {
    const expanded = books.classList.toggle('all');
    this.textContent = expanded ? 'Show fewer ⌃' : 'All subjects ⌄';
    this.setAttribute('aria-expanded',expanded);
  };
  function render() {
    const data = window.JambContent?.manifest?.subjects;
    if(!data) return;
    const order = 'english mathematics physics chemistry biology commerce government literature crs economics accounting geography'.split(' ');
    const colors = ['#e1f0e9','#eee8fa','#e3effb','#feeadb','#eff3d8'];
    books.replaceChildren();
    order.forEach((key,i) => {
      if(!data[key]) return;
      const card = document.createElement('button');
      card.style.backgroundColor = colors[[0,1,2,3,4,2,1,2,3,4,0,0][i]];
      card.innerHTML = (key==='crs'?'CRS':key[0].toUpperCase()+key.slice(1))+
        '<span>'+data[key].count.toLocaleString('en')+' questions</span><b></b>';
      card.lastChild.style.backgroundPosition = (i%4*100/3)+'% '+Math.floor(i/4)*50+'%';
      card.onclick = () => configure(false,key);
      books.append(card);
    });
    find('#bankSize').textContent = Number(find('#statQuestions').textContent).toLocaleString('en')+' past questions across '+books.childElementCount+' subjects.';
  }
  new MutationObserver(render).observe(find('#statQuestions'),{childList:true});
  render();
})();