// Ink drawings for the subject shelves. Only local, predefined artwork is used.
const SubjectArt = (() => {
  const lines = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('');
  const page = `<path fill="var(--ink-color)" d="M56 25Q37 10 7 12L4 54Q29 52 56 66Z"/>
    <path fill="#fffdf0" d="M56 23Q36 8 10 9L8 51Q35 51 56 63Z"/>
    <path fill="#fff8e5" d="M56 22Q36 5 14 6L12 47Q34 47 56 61Z"/>
    <path stroke-width="1" d="${lines(8, i => 'M18 '+(12+i*4.35)+'q15 .4 31 11')}" opacity=".75"/>
    <path d="M16 48q20 1 37 12M14 51q21 1 40 11" stroke-width=".8"/>`;
  const leaf = `<path fill="var(--wash)" d="M0 0Q-33-16-2-55Q25-15 0 0Z"/>
    <path fill="currentColor" d="M0 0Q23-17-2-55Z"/>
    <path stroke="#fffcec" stroke-width="1" d="${lines(5,i=>'M0 '+(-5-i*8)+'l'+(12-i)+' -12')}"/>
    <path stroke-width="1" d="M0 4-2-54${lines(5,i=>'M0 '+(-5-i*8)+'l-'+(12-i)+' -12')}"/>`;
  const verticals = (n,x,y,w,h) => lines(n,i => 'M'+(x+i*w)+' '+y+'v'+h);
  const drawings = {
    english: `<g transform="rotate(-9 56 40)">${page}<g transform="translate(112 0) scale(-1 1)">${page}</g>
      <path fill="#e79038" d="M64 50l2 17 4-5 6 2-3-19Z"/></g>`,
    mathematics: `<g transform="translate(4 1) scale(.92) rotate(-10 55 42)">
      <path fill="var(--wash)" fill-rule="evenodd" d="M10 1v61h90ZM22 24v26h39Z"/>
      <path stroke-width="1.2" d="${verticals(20,14,62,4,-5)} ${verticals(5,14,62,16,-9)} M11 10l75 51"/>
      <path fill="#fff9e5" d="M4 69 80 13l11 11-77 46Z"/>
      <path fill="currentColor" d="M3 69l12-9 3 8Z M74 17l8-6 10 11-8 6Z"/>
      <path stroke-width="1" d="M14 61 75 17M17 65l61-45M20 68l61-45M14 60l7 8"/></g>`,
    physics: `<g transform="translate(56 37) scale(.77) rotate(-18) translate(-56 -36)">
      ${[0,60,120].map(a=>`<g transform="rotate(${a} 56 36)"><ellipse cx="56" cy="36" rx="45" ry="15"/>
        <ellipse cx="56" cy="36" rx="41" ry="12" opacity=".4" stroke-width=".8"/>
        <circle cx="92" cy="27" r="4.2" fill="currentColor"/></g>`).join('')}
      <circle cx="56" cy="36" r="9" fill="var(--wash)"/><circle cx="54" cy="35" r="5" fill="currentColor"/></g>`,
    chemistry: `<g transform="rotate(13 82 33)">
      <path fill="#fffdf3" d="M72 5h21v5h-3v45a8 8 0 0 1-16 0V10h-2Z"/>
      <path fill="var(--wash)" d="M74 28h16v27a8 8 0 0 1-16 0Z"/>
      <path d="M75 10h14m-13 8h6m-6 6h4m-4 10h5m-5 10h4m-4 10h6"/></g>
      <g transform="rotate(-9 45 45)"><path fill="#fffdf3" d="M31 2h26v5h-4v19l21 33q4 8-5 8H18q-9 0-5-8l22-33V7h-4Z"/>
      <path fill="var(--wash)" d="M27 39q8-4 17 0t18 0l12 20q4 8-5 8H18q-9 0-5-8Z"/>
      <path d="M35 7h18M39 11v15L19 59q-2 5 6 4M53 29h-5m9 5h-6m13 10h-9m13 6h-5m9 6h-9"/>
      <circle cx="33" cy="53" r="3"/><circle cx="41" cy="45" r="2"/><circle cx="43" cy="31" r="2.5"/></g>`,
    biology: `<g transform="translate(50 52) rotate(49) scale(1.14)">${leaf}</g>
      <g transform="translate(39 51) rotate(-26) scale(.85)">${leaf}</g>
      <g transform="translate(54 59) rotate(83) scale(.78)">${leaf}</g>
      <path stroke-width="2.6" d="M23 74Q50 50 74 31M42 57l-8-18M39 60q18-2 34-2"/>`,
    economics: `<path fill="var(--wash)" d="M15 65V47h13v18m6 0V34h13v31m6 0V41h13v24m6 0V21h13v44"/>
      <path d="M9 65h84M16 38l24-18 20 9L88 6m-13 0h13v13"/>`,
    government: `<path fill="var(--wash)" d="M10 22 54 1l44 21v5H10Z M13 59h82v6H13Z"/>
      <path d="M10 22h88M8 67h92M17 55h75 M18 30h73${verticals(5,22,30,16,25)}${verticals(5,29,30,16,25)}"/>
      <circle cx="54" cy="14" r="4"/>`,
    geography: `<g transform="rotate(24 56 32)"><circle cx="56" cy="32" r="27" fill="var(--wash)"/>
      <ellipse cx="56" cy="32" rx="14" ry="27"/><path d="M56 5v54M29 32h54M33 19q23 7 46 0M33 45q23-7 46 0M56 0a32 32 0 0 0 0 64"/></g>
      <path d="M56 61v7H36h40"/>`,
    literature: `<path fill="var(--wash)" d="M23 64Q25 7 98 2L76 28l-15 4 8 2-12 12-13 3 5 3Z"/>
      <path d="M17 72Q44 35 88 9M24 64h69"/>`,
    crs: `<g transform="rotate(-12 56 35)"><path fill="var(--wash)" d="M27 6h55v60H27q-6 0-6-6V12q0-6 6-6Z"/>
      <path fill="#fffdf3" d="M81 56H27a5 5 0 0 0 0 10h54Z"/><path d="M30 6v50M26 61h54M55 15v32M44 25h22"/></g>`,
    accounting: `<g transform="rotate(-13 55 36)"><rect x="29" y="4" width="48" height="63" rx="6" fill="var(--wash)"/>
      <path fill="#fffdf3" d="M36 11h34v13H36Z"/><path stroke-width="5" d="${lines(3,i=>'M38 '+(34+i*11)+'h1m8 0h1m9 0h1m9 0h1')}"/></g>`,
    commerce: `<path fill="#fffdf3" d="M19 20h69v44H19z"/><path fill="var(--wash)" d="M12 25 23 5h62l11 20q-6 14-14 0-7 14-14 0-7 14-14 0-7 14-14 0-7 14-14 0-7 14-14 0Z"/>
      <path d="M26 25l7-20m7 20 4-20m10 20V5m14 20L64 5m18 20L75 5M28 64V39h17v25M55 39h25v15H55Z"/>`
  };
  return key => `<svg viewBox="-1 -3 114 80" aria-hidden="true" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" fill="none">${drawings[key] || drawings.english}</svg>`;
})();
