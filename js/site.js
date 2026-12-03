/* Kawai site interactions: reveal-on-scroll, rolling digits, tabs, nav, map, form */
(() => {
  // reveal
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // Stat counters replay every time a card comes back into view: they start when
  // half visible and reset once fully out of view.
  const watchReplay = (el, play, reset) => {
    let played = false;
    new IntersectionObserver(es => es.forEach(e => {
      if (e.intersectionRatio >= 0.5 && !played) { played = true; play(); }
      else if (!e.isIntersecting && played) { played = false; reset(); }
    }), { threshold: [0, 0.5] }).observe(el);
  };

  // rolling digit counters (Terminal-style odometer)
  document.querySelectorAll('.roll[data-to]').forEach(el => {
    const to = String(el.dataset.to), suffix = el.dataset.suffix || '';
    el.innerHTML = '';
    to.split('').forEach(d => {
      const w = document.createElement('span'); w.className = 'digit';
      const inner = document.createElement('span');
      inner.innerHTML = Array.from({ length: 10 }, (_, i) => `<span style="display:block;height:1em">${i}</span>`).join('');
      inner.dataset.d = d; w.appendChild(inner); el.appendChild(w);
    });
    if (suffix) { const s = document.createElement('span'); s.textContent = suffix; s.style.color = 'var(--red-hot)'; el.appendChild(s); }
    const reels = el.querySelectorAll('.digit > span');
    let timers = [];
    watchReplay(el, () => {
      reels.forEach((s, i) => timers.push(setTimeout(() => { s.style.transform = `translateY(-${s.dataset.d}em)`; }, i * 120)));
      timers.push(setTimeout(() => el.classList.add('landed'), reels.length * 120 + 1600));
    }, () => {
      timers.forEach(clearTimeout); timers = []; el.classList.remove('landed');
      reels.forEach(s => { s.style.transition = 'none'; s.style.transform = 'translateY(0)'; void s.offsetWidth; s.style.transition = ''; });
    });
  });

  // "Global": count up through the world's countries, then land on the word (about 2 s)
  // (a number changing in place, not movement, so it also runs with Reduce Motion on, as many iPads have)
  document.querySelectorAll('.roll-word[data-count]').forEach(el => {
    const word = el.textContent.trim(), N = +el.dataset.count;
    el.setAttribute('aria-label', word); el.textContent = '0';
    let raf = 0, tmo = 0;
    watchReplay(el, () => {
      const t0 = performance.now(), RUN = 1700;
      const step = now => {
        const k = Math.min(1, (now - t0) / RUN);
        el.textContent = String(Math.max(1, Math.round(N * (1 - Math.pow(1 - k, 1.6)))));
        if (k < 1) raf = requestAnimationFrame(step);
        else tmo = setTimeout(() => { el.textContent = word; el.classList.add('landed'); }, 250);
      };
      raf = requestAnimationFrame(step);
    }, () => { cancelAnimationFrame(raf); clearTimeout(tmo); el.classList.remove('landed'); el.textContent = '0'; });
  });

  // tabs: cycle automatically while in view; pause on hover or focus, restart the timer after a click
  const tabs = [...document.querySelectorAll('.tabs button')], panes = document.querySelectorAll('.tabpane');
  const tabBar = document.querySelector('.tabs'), tabWrap = document.querySelector('.platform');
  const TAB_MS = 6000; let tabCur = 0, tabTimer = null, tabSeen = false, tabHold = false;
  const showTab = i => {
    tabCur = (i + tabs.length) % tabs.length;
    tabs.forEach((x, k) => x.setAttribute('aria-selected', String(k === tabCur)));
    panes.forEach((p, k) => p.classList.toggle('active', k === tabCur));
    const t = tabs[tabCur], l = t.offsetLeft - tabBar.offsetLeft;
    if (l < tabBar.scrollLeft || l + t.offsetWidth > tabBar.scrollLeft + tabBar.clientWidth) tabBar.scrollTo({ left: l - 12, behavior: 'smooth' });
  };
  const tabRun = () => {
    clearTimeout(tabTimer); tabBar.classList.remove('cycling');
    if (!tabSeen || tabHold) return;
    void tabBar.offsetWidth; tabBar.classList.add('cycling');
    tabTimer = setTimeout(() => { showTab(tabCur + 1); tabRun(); }, TAB_MS);
  };
  tabBar.style.setProperty('--tab-ms', TAB_MS + 'ms');
  tabs.forEach((t, i) => t.addEventListener('click', () => { showTab(i); tabRun(); }));
  tabWrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { tabHold = true; tabRun(); } }); // touch never pauses
  tabWrap.addEventListener('pointerleave', () => { if (tabHold) { tabHold = false; tabRun(); } });
  new IntersectionObserver(es => es.forEach(e => { tabSeen = e.isIntersecting; tabRun(); }), { threshold: 0.35 }).observe(document.querySelector('.tabpanes'));

  // nav
  const nav = document.getElementById('nav'), toggle = document.querySelector('.nav-toggle');
  toggle.addEventListener('click', () => { const o = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(o)); });
  nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
  const hero = document.querySelector('.hero');
  const onNav = () => { nav.classList.toggle('on-light', scrollY > hero.offsetHeight - 80); document.body.classList.toggle('past-hero', scrollY > hero.offsetHeight * 0.6); };
  addEventListener('scroll', onNav, { passive: true }); onNav();

  // network map (equirectangular, lon -25..130, lat -42..62)
  const svg = document.getElementById('netmap');
  if (svg) {
    const W = 1000, H = 560, prj = (lon, lat) => [((lon + 25) / 155) * W, ((62 - lat) / 104) * H];
    const NS = 'http://www.w3.org/2000/svg', el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
    // dot-matrix land: simplified coastlines as [lon, lat] polygons, sampled on a grid
    const LAND = [
      // Africa
      [[-17,21],[-16,24],[-13,28],[-10,30],[-9.6,33],[-6,35.8],[-2,35.2],[3,36.8],[10,37.3],[11,33.5],[15,32],[20,31],[25,32],[29,31],[32,31.3],[34,28],[35,24],[37,21],[38,18],[39.5,15],[43,12.3],[44,11],[51,12],[51,10],[48,5],[44,1],[41,-2],[40,-5],[39,-8],[40,-11],[40.5,-15],[36,-19],[35.5,-24],[32.8,-26],[32,-29],[28,-33],[25,-34],[20,-34.8],[18,-34],[18,-31],[15,-27],[12,-18],[12,-12],[13,-6],[12,-5],[9,-1],[9.5,4],[6,4.3],[3,6.3],[-2,4.8],[-5,5],[-8,4.4],[-11,7],[-13,9],[-15,11],[-17,14.5],[-16.5,18]],
      // Madagascar
      [[44,-25],[47,-25.2],[50.4,-15.5],[49.3,-12],[44.2,-16],[43.3,-22]],
      // Europe mainland (joins Asia in the east)
      [[-9.5,43],[-8.9,37],[-6,36.2],[-2,36.7],[0,38.8],[3.2,41.9],[3,43.3],[6,43.1],[8.5,44.4],[10.5,43],[12.5,41.8],[15.6,40],[16,38],[17,39],[18.5,40.2],[16,41.5],[13.5,43.6],[12.3,45.3],[13.7,45.7],[15,44.5],[19,42],[20,39.5],[22,37],[23.5,38],[23,40.5],[26,40.8],[28,41.5],[28,43],[28.6,44.5],[30,45.8],[33.5,44.5],[36,45.3],[38,47],[40,47.2],[42,45],[48,42],[49,46.5],[53,47],[55,51],[60,55],[60,62],[30,62],[30,60],[28,59.5],[23.5,59.3],[23.5,58],[24,57.3],[21,56.8],[21,55],[19.5,54.4],[14.2,53.9],[11,54],[8.9,54],[8,53.5],[5,53.4],[4,52],[2,51],[1.5,50],[-1,49.6],[-1.5,48.6],[-4.6,48.4],[-2.5,47.3],[-1.2,46],[-1.5,43.4]],
      // Scandinavia, Denmark, Britain, Ireland
      [[5,62],[5,59],[6,58],[8,58],[10.5,59.3],[11.5,58.9],[12.5,56.3],[13,55.4],[14.3,55.5],[16.5,56.2],[16.6,57.5],[18.5,59.3],[17.3,61],[17.4,62]],
      [[8.1,55.5],[8.6,57.1],[10.6,57.7],[10.4,56.1],[10,55],[9.5,54.8]],
      [[-5.7,50],[1.4,51.2],[1.7,52.7],[0,53.5],[-1.5,55],[-2,57.5],[-3,58.6],[-5,58.6],[-6.2,56.5],[-4.8,54.8],[-3,54],[-4.5,53.3],[-4.2,52.3],[-5.2,51.7],[-3,51.4]],
      [[-10,51.5],[-6,52],[-6,54],[-7.5,55.3],[-10,54.2]],
      // Asia mainland with Anatolia, Arabia, India, Indochina, China, Korea
      [[26,40],[26.5,38.5],[27.5,37],[29,36.5],[32.5,36.1],[36,36.5],[36,35],[35,33],[34.3,31.3],[34.9,29.5],[35,28],[37,26],[39,22],[40,20],[42.7,16.5],[43.3,12.7],[45,12.8],[48,14],[52,15.5],[55,17.2],[57,18.8],[58.5,20.5],[59.8,22.5],[58.5,23.7],[56.4,24.9],[56.3,26.2],[54,24.2],[51.6,24.5],[51.5,26],[50,26.5],[48.5,28.5],[48,30],[50,30],[51,28],[54,26.7],[57,25.8],[61.5,25.2],[66.5,25.4],[67.5,24],[68.7,23.3],[70,21],[72.8,21],[72.8,19],[73.5,16],[74.5,13],[75.5,11],[76.5,8.5],[77.5,8],[78.2,9],[79.8,10.3],[80.2,13],[80.2,15.5],[82,16.6],[84.5,19],[86.5,20.2],[87,21.5],[89,21.8],[91,22.5],[92.3,21],[94,18],[94.3,16],[97.5,16.5],[98.5,13],[98.3,9],[99.5,7],[100.3,6],[101,3],[103.5,1.4],[104,2.5],[103,5.5],[102,6.2],[100.5,7.5],[100,9.5],[99.2,10.5],[100,13.4],[101,12.7],[102.5,12],[103,11],[104.5,10.5],[105,8.7],[106.7,10.4],[109,11.5],[109,13.5],[108,16],[106.5,17.5],[105.7,18.8],[106.8,20],[108,21.6],[111,21.5],[113.5,22.2],[117,23.5],[119,25.5],[120,27],[121.9,30],[121,31.8],[120,33.5],[119.2,35],[121,37],[122.5,37.3],[119,37.3],[118,38.8],[121,40.7],[122,40],[121.2,39],[122.7,39.6],[124.3,39.9],[125.4,37.6],[126.8,34.5],[128.6,35],[129.4,36],[129.5,37.7],[128,39],[129.5,41],[130,42.3],[130,62],[40,62],[40,47],[42,45],[41.5,41.5],[38,41],[35,42],[33,42],[29,41.2]],
      // islands of the east
      [[79.8,6],[81.8,7],[80.2,9.8],[79.7,8]],
      [[108.6,18.2],[111,19.5],[110.5,20.1],[109,20]],
      [[120,22],[122,25],[121.5,25.3],[120,23.5]],
      [[95.3,5.6],[98,4],[100,2],[104,-1.5],[106,-3],[106,-6],[102.3,-4],[100,-1.5],[97,2],[95,4.5]],
      [[105.5,-6.8],[106,-6],[110,-6.8],[114.5,-7.7],[114.5,-8.7],[108,-7.8]],
      [[109,1.5],[109.6,-1],[110.5,-3],[114,-4],[116.5,-3],[117.5,0],[119,1],[117.5,4],[118.5,5],[117,7],[116,6],[114,4.5],[111,2]],
      [[119,-5.5],[120.5,-5.5],[121,-2],[123,-1],[125,1.5],[120,0.5],[119,-3]],
      [[120,14],[121.5,13.8],[124,13],[122,16],[122.3,18.5],[120.6,18.5],[120,16]],
      [[122,7],[126,6.5],[126.5,9],[125.5,9.8],[123,8.5]],
      // Australia (western part, to the map edge)
      [[113.5,-22],[114,-26],[115,-34],[118,-35],[123,-34],[126,-32.2],[131,-31.5],[131,-12],[129.5,-15],[127,-14],[125,-15],[122.5,-17],[121,-19.5],[117,-20.7],[114,-21.8]],
    ];
    const WATER = [[[47,44.5],[50,46.8],[53,46.8],[53,44.5],[51,43],[53,41.5],[54,37.5],[50,37],[49,38.5],[49.5,40.5],[47.5,42]]]; // Caspian
    const inPoly = (x, y, pg) => { let c = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const [xi, yi] = pg[i], [xj, yj] = pg[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const land = (lon, lat) => LAND.some(p => inPoly(lon, lat, p)) && !WATER.some(p => inPoly(lon, lat, p));
    for (let lon = -24; lon < 130; lon += 2) for (let lat = -41; lat < 61.5; lat += 2) {
      if (!land(lon, lat)) continue;
      const [x, y] = prj(lon, lat); svg.appendChild(el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 1.5, fill: 'rgba(130,160,255,.5)' }));
    }
    const lagos = prj(3.4, 6.5);
    const cities = [['LONDON', -0.1, 51.5], ['HAMBURG', 10, 53.5], ['GENOA', 8.9, 44.4], ['ISTANBUL', 29, 41], ['DURBAN', 31, -29.9], ['SHANGHAI', 121.5, 31.2]];
    cities.forEach(([n, lon, lat], i) => {
      const [x, y] = prj(lon, lat);
      const mx = (x + lagos[0]) / 2, my = Math.min(y, lagos[1]) - 60 - Math.abs(x - lagos[0]) * 0.12;
      const d = `M${x},${y} Q${mx},${my} ${lagos[0]},${lagos[1]}`;
      svg.appendChild(el('path', { d, class: 'route' }));
      const live = el('path', { d, class: 'route-live' });
      svg.appendChild(live);
      const len = live.getTotalLength();
      live.style.strokeDasharray = `40 ${len}`;
      live.animate([{ strokeDashoffset: len + 40 }, { strokeDashoffset: 0 }], { duration: 3200 + i * 400, iterations: Infinity, delay: i * 500 });
      svg.appendChild(el('rect', { x: x - 3, y: y - 3, width: 6, height: 6, fill: '#cfd8ff' }));
      const right = x > W - 120; const t = el('text', right ? { x: x - 9, y: y + 4, 'text-anchor': 'end' } : { x: x + 9, y: y + 4 }); t.textContent = n; svg.appendChild(t);
    });
    svg.appendChild(el('circle', { cx: lagos[0], cy: lagos[1], r: 16, fill: 'none', stroke: '#ff3b3b', 'stroke-width': 1.5 }));
    svg.appendChild(el('circle', { cx: lagos[0], cy: lagos[1], r: 5, fill: '#ff3b3b' }));
    const lt = el('text', { x: lagos[0] + 22, y: lagos[1] + 6, class: 'lagos' }); lt.textContent = 'LAGOS'; svg.appendChild(lt);
    const ab = prj(7.5, 9.1); svg.appendChild(el('circle', { cx: ab[0], cy: ab[1], r: 3, fill: '#fff' }));
    const at = el('text', { x: ab[0] + 8, y: ab[1] - 6 }); at.textContent = 'ABUJA'; svg.appendChild(at);
  }


  // manifesto: split into words, light them up with scroll progress
  const man = document.getElementById('manifesto');
  if (man) {
    // words wrapped in <em> in the HTML are lit red; read in order they form a hidden sentence
    const parts = [];
    man.childNodes.forEach(n => n.nodeName === 'BR' ? parts.push(n.outerHTML) : (n.textContent.trim().split(/\s+/).filter(Boolean)).forEach(w => parts.push(`<span class="w${n.nodeName === 'EM' ? ' hl' : ''}">${w}</span>`))); // a <br> in the HTML is kept
    man.innerHTML = parts.join(' ');
    const words = man.querySelectorAll('.w');
    // The last word lights while the whole paragraph is still on screen below the
    // nav bar, so the red words can be read together as one sentence.
    const nav = document.querySelector('.nav');
    const onScroll = () => {
      const r = man.getBoundingClientRect(), vh = innerHeight;
      const navB = nav ? nav.getBoundingClientRect().bottom : 0;
      let endTop = navB + vh * 0.2;                              // a little scroll to spare with it all lit
      if (endTop + r.height > vh) endTop = Math.max(navB + 8, vh - r.height);
      const startTop = Math.max(vh * 0.85, endTop + vh * 0.3);
      const k = Math.min(1, Math.max(0, (startTop - r.top) / (startTop - endTop)));
      const n = Math.round(k * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', i < n));
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  // WhatsApp tab: peeks from the edge; first tap opens it, a tap on the open tab goes to WhatsApp
  const wa = document.querySelector('.wa-float');
  if (wa) {
    let shut;
    const open = () => { wa.classList.add('open'); clearTimeout(shut); shut = setTimeout(() => wa.classList.remove('open'), 6000); };
    wa.addEventListener('click', e => { if (!wa.classList.contains('open')) { e.preventDefault(); open(); } });
    // hover opens it only for a real mouse; on touch the first tap opens, the second goes
    wa.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(); });
    wa.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clearTimeout(shut); shut = setTimeout(() => wa.classList.remove('open'), 1200); });
    document.addEventListener('click', e => { if (!wa.contains(e.target)) wa.classList.remove('open'); });
  }

  // form → mailto (no backend in dev)
  const form = document.getElementById('enquiry');
  form && form.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(form);
    const body = `Name: ${f.get('name')}\nCompany: ${f.get('company')}\nEmail: ${f.get('email')}\nPhone: ${f.get('phone')}\nNeed: ${f.get('need')}\n\n${f.get('msg')}`;
    location.href = `mailto:info@kawaitechnologies.com?subject=${encodeURIComponent('Enquiry: ' + f.get('need'))}&body=${encodeURIComponent(body)}`;
  });
})();
