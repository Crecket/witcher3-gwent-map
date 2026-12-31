// A gwent card opened large with what it does, and an opponent's deck in a window. Used by My collection, the stats page and the opponents page (light DOM) and by the map (in a shadow root, so the styles of the two can't mix).
const GwentDeck = (() => {
  const FAC = ['Monsters', 'Nilfgaard', 'Northern Realms', "Scoia'tael", 'Skellige'], COL = ['#e8604c', '#e6bf4d', '#6db1f5', '#8ed06f', '#bb96f2'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt() + ';');
  const tag = (d) => d ? `<span class="tag ${d === 'Hearts of Stone' ? 'hos' : 'bw'}">${d}</span>` : '';

  // every .zoom button in root opens its card; textOf(name) gives { k, a } from tools/card-abilities.mjs
  function zoom(root, textOf) {
    const d = document.createElement('dialog'), add = (n, s, c) => { const e = document.createElement(n); e.textContent = s; if (c) e.className = c; return e; };
    d.setAttribute('aria-label', 'Card'); root.append(d); d.onclick = () => d.close();
    root.addEventListener('click', (e) => {
      const z = e.target.closest?.('.zoom'); if (!z) return;
      const b = add('div', '', 'big'), i = new Image, t = add('div', ''), name = z.dataset.name || z.getAttribute('aria-label'), x = textOf(name), g = z.querySelector('.tag');
      i.src = z.querySelector('img').src; i.alt = ''; t.append(add('h2', name)); if (g) t.append(g.cloneNode(true));
      if (x) { t.append(add('p', x.k, 'kind')); for (const [n, s] of x.a) { const p = add('p', '', 'does'); p.append(add('b', n), s); t.append(p); } }
      for (const l of (z.dataset.info || '').split('\n').filter(Boolean)) t.append(add('p', l, 'info'));
      b.append(i, t); d.replaceChildren(b); d.showModal();
    });
  }

  const EXTRA = 'The game is meant to add these cards one by one as your own deck gets stronger. In version 5.02 a bug adds almost all of them in every game, so expect them. The strength shown here does not count them.';
  // o: { root, cards, decks, has(card number): true, false or null without a save, my: strength of your own deck, link: show "Show on the map", level() , setLevel(n) }
  function popup(o) {
    const C = o.cards, d = document.createElement('dialog'), at = (k) => o.decks[k].lv[o.level()] ?? o.decks[k].lv[2], fac = (k) => FAC.indexOf(C[at(k).l].f), sum = (l) => l.reduce((a, i) => a + C[i].p, 0);
    d.id = 'one'; d.setAttribute('aria-label', 'Deck'); o.root.append(d);
    let cur, part = 0;
    const pics = (l) => {
      const m = new Map(); for (const k of l) m.set(k, (m.get(k) || 0) + 1);
      return [...m].sort(([a], [b]) => (C[b].h - C[a].h) || (C[b].p - C[a].p) || C[a].n.localeCompare(C[b].n)).map(([k, n]) => { const has = o.has(k); return `<button class="zoom" aria-label="${esc(C[k].n)}" title="${esc(C[k].n)}" data-info="${has == null ? '' : has ? 'You have it too' : "You don't have it yet"}"><img src="/${C[k].a}" alt="" loading="lazy">${tag(C[k].d)}${n > 1 ? `<span class="x">×${n}</span>` : ''}</button>`; }).join('');
    };
    function show() {
      const k = cur.d[part], x = at(k), f = fac(k), s = sum(x.c), rest = o.decks[k].more, my = o.my(), m = Math.max(s, my), heroes = x.c.filter((i) => C[i].h).length;
      const bar = (n, v, c) => `<div><span>${n}</span><u><i style="--b:${c};width:${v / m * 100}%"></i></u><b>${v}</b></div>`;
      d.style.setProperty('--c', COL[f]);
      d.innerHTML = `<div class="in"><div class="top"><div><h2>${esc(cur.n)}</h2><p>${tag(cur.x)} ${esc(cur.w)}${o.link && cur.id ? ` · <a href="/?place=${cur.id}">Show on the map</a>` : ''}</p></div><button class="close" aria-label="Close">×</button></div>
 <div class="ctl">${cur.d.length > 1 ? `<div class="seg" id="part">${cur.d.map((y, i) => `<button aria-pressed="${i === part}" data-i="${i}">${cur.id === 'v-highstakes' ? i + 1 + '. ' : ''}${FAC[fac(y)]}</button>`).join('')}</div>` : ''}<div class="seg" id="lev" role="group" aria-label="Gwent difficulty">${['Easy', 'Normal', 'Hard'].map((n, i) => `<button aria-pressed="${o.level() === i + 1}" data-i="${i + 1}">${n}</button>`).join('')}</div></div>
 <div class="body"><div class="lead"><div><p class="leadname">Deck leader</p><button class="zoom" aria-label="${esc(C[x.l].n)}"><img src="/${C[x.l].a}" loading="lazy" alt="">${tag(C[x.l].d)}</button></div><div><div class="num"><div><b>${s}</b><span>strength</span></div><div><b>${x.c.length}</b><span>cards</span></div><div><b>${heroes}</b><span>hero${heroes === 1 ? '' : 'es'}</span></div></div>${my ? `<div class="vs">${bar('Them', s, COL[f])}${bar('You', my, '#ece3d3')}</div>` : ''}</div></div><div><div class="cards">${pics(x.c)}</div>${rest.length ? `<div class="extra"><h3>Extra cards against strong decks</h3><button class="why" aria-expanded="false" aria-controls="why" aria-label="What are extra cards?">i</button></div><p id="why" hidden>${EXTRA}</p><div class="cards">${pics(rest)}</div>` : ''}</div></div></div>`;
      const q = (y) => d.querySelector(y), seg = (y, f2) => { if (q(y)) q(y).onclick = (e) => { if (e.target.dataset.i) { f2(+e.target.dataset.i); show(); q(`${y} [aria-pressed=true]`)?.focus({ preventScroll: true }); } }; };
      q('.close').onclick = () => d.close(); seg('#lev', o.setLevel); seg('#part', (i) => { part = i; });
      if (q('.why')) q('.why').onclick = (e) => { const p = q('#why'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', !p.hidden); };
      if (!d.open) d.showModal();
    }
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    return (p) => { cur = p; part = 0; show(); d.scrollTop = 0; };  // p: { n name, w place, x expansion, d deck names, id spot }
  }
  return { FAC, COL, tag, zoom, popup };
})();
