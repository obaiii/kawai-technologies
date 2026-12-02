/* ==========================================================================
   LUCEM — AI supervisor watching the operations board.
   A small digital eye sits above a live board of five lanes (orders, vessels,
   customs, fleet, team). Items drift through the stages; problems appear in
   amber. Lucem's gaze sweeps across the board — every problem it reaches is
   handled (green) and written to the activity log.
   ========================================================================== */
(() => {
  const cv = document.getElementById('lucem-board');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const logEl = document.getElementById('lucem-log');
  const countEl = document.getElementById('lucem-count');

  const RED = '#ff3b3b', AMBER = '#ffcf3d', GREEN = '#3ddc84';
  const L = a => `rgba(170,190,255,${a})`;
  const MONO = '"JetBrains Mono", ui-monospace, monospace';

  const LANES = [
    { k: 'ORDERS', items: ['PO-0418', 'Q-3107', 'RFQ · ABUJA', 'PO-0423'], logs: [
      ['PO-2026-0418 · supplier acknowledgement 24h overdue', 'Chased supplier, procurement lead copied', 'auto'],
      ['New RFQ · 40 inverter control units · Abuja', 'Triaged, quote drafted in LionO for review', 'sign-off'],
      ['PO-2026-0423 · proforma 3.2% above quote', 'Held for a person to approve', 'sign-off']] },
    { k: 'VESSELS', items: ['KWIU 418207', 'MV KAWAI STAR', 'MSCU 771205', 'TGHU 902113'], logs: [
      ['MV KAWAI STAR · ETA slipped 6h at Gibraltar', 'Client and Apapa haulier re-booked', 'auto'],
      ['Container rolled at Ambarlı', 'Moved to next sailing, client told', 'auto']] },
    { k: 'CUSTOMS', items: ['PAAR 2291', 'FORM M 0431', 'HS 8504.40', 'CoC · PO-0421'], logs: [
      ['PAAR approved · Form M matched to invoice', 'Release requested at Apapa', 'auto'],
      ['Certificate of conformity missing · PO-0421', 'Requested from supplier before shipping', 'auto'],
      ['HS code mismatch on PO-0431', 'Flagged before filing', 'sign-off']] },
    { k: 'FLEET', items: ['VAN KW-07', 'TRUCK LAG-21', 'MAWB 083-4471', 'VAN KW-03'], logs: [
      ['Van KW-07 at CBD gate, Abuja', 'POD captured, invoice released', 'auto'],
      ['Truck held on Third Mainland', 'Air cut-off at MMIA moved, airline told', 'auto']] },
    { k: 'TEAM', items: ['EOD 7/7', 'BRIEF 08:00', 'SITE VISIT', 'CARRY-OVER ×2'], logs: [
      ['End-of-day logs · 7 of 7 in', '2 carry-overs assigned for 09:00', 'auto'],
      ['Morning brief sent to Ops', 'Today: 4 deliveries, 2 clearances, 1 site visit', 'auto'],
      ['Client query unanswered for 3h', 'Nudged account owner', 'auto']] },
  ];
  const STAGES = ['BOOKED', 'MOVING', 'CLEARING', 'DELIVERING'];
  LANES.forEach((ln, li) => {
    ln.n = 0;
    ln.cards = ln.items.map((label, i) => ({ label, x: (i / ln.items.length) + li * 0.07 % 0.25, state: 'ok', t: 0 }));
  });

  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
  }
  addEventListener('resize', resize); resize();

  // layout helpers
  const EYE_Y = 34, TOP = 92, LABEL = () => (W < 520 ? 70 : 96);
  const boardX = () => LABEL(), boardW = () => W - LABEL() - 8;
  const rowH = () => (H - TOP - 8) / LANES.length;

  // log feed
  const clock = new Date();
  const stamp = () => { clock.setMinutes(clock.getMinutes() + 1 + Math.floor(Math.random() * 5)); return clock.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }); };
  function pushLog(ln) {
    if (!logEl) return;
    const [what, did, mode] = ln.logs[ln.n++ % ln.logs.length];
    const li = document.createElement('li');
    li.innerHTML = `<time>${stamp()}</time><b>${ln.k}</b><span class="what">${what}</span><span class="did">→ ${did}</span><em class="${mode}">${mode === 'auto' ? 'handled' : 'needs a person'}</em>`;
    logEl.prepend(li);
    requestAnimationFrame(() => li.classList.add('in'));
    while (logEl.children.length > 4) logEl.lastChild.remove();
  }
  [4, 1, 0].forEach(i => pushLog(LANES[i]));

  let t = 0, scan = 0, nextFlag = 0.6, watched = 214, blink = 0, nextBlink = 4;
  let visible = false;
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(cv);

  function step(dt) {
    t += dt;
    // gaze sweeps the board, lingering at the edges like a real look
    scan = 0.5 - 0.5 * Math.cos(t * 0.62);
    LANES.forEach(ln => ln.cards.forEach(c => {
      c.x += dt * (c.state === 'flag' ? 0.002 : 0.016);       // problems stall the flow
      if (c.x > 1.02) { c.x -= 1.06; c.state = 'ok'; }
      c.t += dt;
      if (c.state === 'flag' && Math.abs(c.x - scan) < 0.04) { c.state = 'fix'; c.t = 0; }
      if (c.state === 'fix' && c.t > 0.8) { c.state = 'done'; c.t = 0; pushLog(ln); watched += 1; }
      if (c.state === 'done' && c.t > 2.6) { c.state = 'ok'; }
    }));
    if (t > nextFlag) {
      const ln = LANES[Math.floor(Math.random() * LANES.length)];
      const c = ln.cards[Math.floor(Math.random() * ln.cards.length)];
      if (c.state === 'ok' && Math.abs(c.x - scan) > 0.2 && c.x > 0.05 && c.x < 0.92) { c.state = 'flag'; c.t = 0; }
      nextFlag = t + 1.4 + Math.random() * 1.4;
    }
    if (t > nextBlink) { blink += dt * 7; if (blink >= 2) { blink = 0; nextBlink = t + 3 + Math.random() * 5; } }
    if (countEl) countEl.textContent = watched;
  }

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const bx = boardX(), bw = boardW(), rh = rowH();
    const sx = bx + scan * bw;

    // stage columns
    ctx.font = `600 10px ${MONO}`; ctx.textAlign = 'left';
    STAGES.forEach((s, i) => {
      const x = bx + i * bw / STAGES.length;
      ctx.strokeStyle = L(0.08); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, TOP - 14); ctx.lineTo(x, H - 8); ctx.stroke();
      ctx.fillStyle = L(0.4); ctx.fillText(s, x + 8, TOP - 4);
    });
    // lanes
    LANES.forEach((ln, i) => {
      const y = TOP + 6 + i * rh;
      ctx.strokeStyle = L(0.1); ctx.beginPath(); ctx.moveTo(0, y + rh); ctx.lineTo(W, y + rh); ctx.stroke();
      ctx.fillStyle = L(0.7); ctx.font = `600 ${W < 520 ? 9 : 10}px ${MONO}`; ctx.textAlign = 'left'; ctx.fillText(ln.k, 0, y + rh / 2 + 4);
      // flow line
      ctx.strokeStyle = L(0.12); ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.moveTo(bx, y + rh / 2); ctx.lineTo(bx + bw, y + rh / 2); ctx.stroke(); ctx.setLineDash([]);
      ln.cards.forEach(c => {
        if (c.x < -0.02 || c.x > 1.0) return;
        const cw = Math.min(124, bw / 4.6), ch = Math.min(26, rh * 0.62);
        const x = bx + c.x * bw - cw / 2, cy = y + rh / 2 - ch / 2;
        const col = c.state === 'flag' ? AMBER : c.state === 'fix' ? RED : c.state === 'done' ? GREEN : L(0.45);
        const lit = Math.abs(c.x - scan) < 0.05;
        ctx.fillStyle = 'rgba(8,13,28,0.95)'; rr(x, cy, cw, ch, 5); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = c.state === 'ok' ? 1 : 1.4;
        ctx.shadowColor = col; ctx.shadowBlur = c.state === 'ok' ? (lit ? 8 : 0) : 12; ctx.stroke(); ctx.shadowBlur = 0;
        ctx.fillStyle = c.state === 'ok' ? (lit ? '#fff' : L(0.8)) : col;
        ctx.font = `500 ${W < 520 ? 8.5 : 10}px ${MONO}`; ctx.textAlign = 'left';
        const icon = c.state === 'flag' ? '! ' : c.state === 'done' ? '✓ ' : c.state === 'fix' ? '◉ ' : '';
        ctx.save(); rr(x, cy, cw, ch, 5); ctx.clip(); ctx.fillText(icon + c.label, x + 8, cy + ch / 2 + 3.5); ctx.restore();
        if (c.state === 'fix') { ctx.strokeStyle = `rgba(255,59,59,${1 - c.t})`; ctx.beginPath(); ctx.arc(x + cw / 2, cy + ch / 2, 14 + c.t * 40, 0, 7); ctx.stroke(); }
      });
    });

    // gaze: the scan line + light falling from the eye
    const ex = W / 2 + (scan - 0.5) * 22, ey = EYE_Y;
    const g = ctx.createLinearGradient(0, TOP - 14, 0, H);
    g.addColorStop(0, 'rgba(255,59,59,0.9)'); g.addColorStop(1, 'rgba(255,59,59,0.12)');
    ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(sx, TOP - 14); ctx.lineTo(sx, H - 8); ctx.stroke();
    const band = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0);
    band.addColorStop(0, 'rgba(255,59,59,0)'); band.addColorStop(0.5, 'rgba(255,59,59,0.07)'); band.addColorStop(1, 'rgba(255,59,59,0)');
    ctx.fillStyle = band; ctx.fillRect(sx - 40, TOP - 14, 80, H - TOP + 6);
    const cone = ctx.createLinearGradient(0, ey, 0, TOP - 14);
    cone.addColorStop(0, 'rgba(255,59,59,0.28)'); cone.addColorStop(1, 'rgba(255,59,59,0.04)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(ex - 3, ey + 6); ctx.lineTo(ex + 3, ey + 6); ctx.lineTo(sx + 40, TOP - 14); ctx.lineTo(sx - 40, TOP - 14); ctx.closePath(); ctx.fill();

    // the eye — small, precise
    const open = blink === 0 ? 1 : Math.abs(1 - blink);
    const ew = 46, eh = 15 * open, R = 13;
    const cx = W / 2;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(cx - ew, ey);
    ctx.bezierCurveTo(cx - ew * .4, ey - eh * 1.3, cx + ew * .4, ey - eh * 1.3, cx + ew, ey);
    ctx.bezierCurveTo(cx + ew * .4, ey + eh * 1.3, cx - ew * .4, ey + eh * 1.3, cx - ew, ey); ctx.closePath();
    ctx.fillStyle = '#04070f'; ctx.fill();
    ctx.strokeStyle = L(0.9); ctx.lineWidth = 1.3; ctx.shadowColor = L(0.6); ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.clip();
    for (let i = 0; i < 48; i++) { const a = t * 0.3 + i / 48 * Math.PI * 2; ctx.strokeStyle = i % 8 === 0 ? RED : L(0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * R * .62, ey + Math.sin(a) * R * .62); ctx.lineTo(ex + Math.cos(a) * R, ey + Math.sin(a) * R); ctx.stroke(); }
    const pg = ctx.createRadialGradient(ex, ey, 0, ex, ey, R * .5);
    pg.addColorStop(0, '#ff6a6a'); pg.addColorStop(.45, '#D42B2B'); pg.addColorStop(1, '#2a0406');
    ctx.fillStyle = pg; ctx.shadowColor = RED; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(ex, ey, R * .5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(ex - 2.5, ey - 2.5, 1.3, 0, 7); ctx.fill();
    ctx.restore();
    // eye caption ticks
    ctx.strokeStyle = L(0.35); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - ew - 10, ey); ctx.lineTo(cx - ew - 40, ey); ctx.moveTo(cx + ew + 10, ey); ctx.lineTo(cx + ew + 40, ey); ctx.stroke();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) { step(dt); draw(); }
    requestAnimationFrame(frame);
  }
  step(0); draw();
  requestAnimationFrame(frame);
})();
