/* ==========================================================================
   KAWAI: "From our inbox to your site" journey
   A wireframe, single-take sequence: client email in Abuja → wires → factory
   (Istanbul) → pallet → warehouse → truck → port → ocean → Apapa, Lagos →
   truck → MMIA → plane → Abuja → van → client. Then a VHS-style rewind.
   Pure Canvas 2D, no dependencies.
   ========================================================================== */
(() => {
  const canvas = document.getElementById('journey');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const scanCv = document.getElementById('scan'), sctx = scanCv ? scanCv.getContext('2d') : null;

  // ---- palette ----------------------------------------------------------
  const C = {
    bg: '#04070f',
    line: 'rgba(170,190,255,0.85)',
    dim: 'rgba(120,145,220,0.35)',
    faint: 'rgba(110,135,210,0.14)',
    red: '#ff3b3b',
    redGlow: 'rgba(255,59,59,0.55)',
    white: '#e9eeff',
    fill: 'rgba(4,7,15,0.88)',
    water: 'rgba(90,140,255,0.5)',
  };
  const MONO = '500 15px "JetBrains Mono", ui-monospace, monospace';

  // ---- world ------------------------------------------------------------
  const VW = 1600, VH = 900, GROUND = 640, SW = 1600, TR = 0.75;
  let dpr = 1, cw = 0, ch = 0, scale = 1, oyNow = 0, chipsBottom = 0, chipsRight = 0, TS = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = canvas.clientWidth; ch = canvas.clientHeight;
    measureCopy(); measureEye();
    canvas.width = cw * dpr; canvas.height = ch * dpr;
    if (scanCv) { scanCv.width = cw * dpr; scanCv.height = ch * dpr; }
    scale = Math.min(cw / VW * 1.22, ch / VH);
    if (cw < 700) scale = Math.min(cw / VW * 1.9, ch / VH);
    alignRail();
  }
  function alignRail() {
    const r = document.getElementById('hud-rail'), tr = document.querySelector('.hud-track');
    if (!r || !tr) return;
    r.style.marginLeft = ''; r.style.width = '';
    const pr = r.getBoundingClientRect(), t = tr.getBoundingClientRect();
    if (!t.width || !pr.width) return;
    r.style.marginLeft = (t.left - pr.left) + 'px'; r.style.width = t.width + 'px';
    // shrink the stage names just enough that every one shows whole at this width
    const lis = [...r.children]; lis.forEach(li => { li.style.fontSize = ''; li.style.letterSpacing = ''; });
    const over = Math.max(...lis.map(li => li.scrollWidth / Math.max(1, li.clientWidth)));
    if (over > 1) {
      const fs = parseFloat(getComputedStyle(lis[0]).fontSize) / over * 0.97;
      lis.forEach(li => { li.style.letterSpacing = '0.01em'; li.style.fontSize = Math.max(7, fs) + 'px'; });
    }
  }
  document.fonts && document.fonts.ready.then(() => alignRail());
  window.addEventListener('resize', resize);

  // ---- helpers ----------------------------------------------------------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const fract = v => v - Math.floor(v);                        // wrap to [0,1) even for negative clocks (rewind runs backwards)
  const seg = (t, a, b) => clamp((t - a) / (b - a));           // remap
  const P = (x, y, z = 0) => [x + z * 0.55, y - z * 0.36];      // oblique 3D
  // cubic Hermite 0→1 with start/end slopes m0, m1 (matches speeds across a scene cut)
  const herm = (u, m0, m1) => ((m0 + m1 - 2) * u + (3 - 2 * m0 - m1)) * u * u + m0 * u;
  // Scene hand-offs. During a cut the next scene is drawn in its opening pose
  // (role 'next') and the previous one in its closing pose (role 'prev'). Any
  // object carried across a cut is drawn by exactly one of the two scenes, and
  // the outgoing scene leaves it exactly where the incoming one picks it up.
  const HO = { wire: null, mon: {} };

  function stroke(col = C.line, lw = 1.4, glow = 0) {
    ctx.strokeStyle = col; ctx.lineWidth = lw;
    ctx.shadowColor = col; ctx.shadowBlur = glow;
  }
  function poly(pts, close = false) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
  }
  function L(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  // Wireframe cuboid. (x, y) = front-bottom-left, grows up (-y) and back (+z).
  let focus = null, heroLayout = { narrow: false };
  function markFocus(x, y) { const m = ctx.getTransform(); focus = [(m.a * x + m.c * y + m.e) / dpr, (m.b * x + m.d * y + m.f) / dpr]; }
  function box(x, y, z, w, h, d, col = C.line, lw = 1.3, opts = {}) {
    if (col === C.red) { const c = P(x + w / 2, y - h / 2, z + d / 2); markFocus(c[0], c[1]); }
    const f = [P(x, y, z), P(x + w, y, z), P(x + w, y - h, z), P(x, y - h, z)];
    const b = [P(x, y, z + d), P(x + w, y, z + d), P(x + w, y - h, z + d), P(x, y - h, z + d)];
    const glow = opts.glow || 0;
    if (opts.fill !== false) {
      ctx.shadowBlur = 0; ctx.fillStyle = opts.fill || C.fill;
      poly([f[0], f[1], b[1], b[2], b[3], f[3]], true); ctx.fill();
    }
    stroke(col, lw, glow);
    poly(f, true); ctx.stroke();
    poly([f[3], b[3], b[2], f[2]]); ctx.stroke();
    poly([f[2], b[2], b[1], f[1]]); ctx.stroke();
    if (opts.hidden) { stroke(C.faint, 1); poly([b[3], b[0], b[1]]); ctx.stroke(); L(f[0][0], f[0][1], b[0][0], b[0][1]); }
    if (opts.label) {
      ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.font = opts.font || '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.fillText(opts.label, x + w / 2 + z * 0.55, y - h / 2 + 4 - z * 0.36);
    }
  }
  // the hero widget/crate — always red
  function crate(x, y, z = 30, s = 34, a = 1) {
    ctx.globalAlpha = a;
    box(x, y, z, s, s, s, C.red, 1.8, { glow: 14, fill: 'rgba(40,6,8,0.9)' });
    stroke(C.red, 1); const p1 = P(x + 4, y - 4, z), p2 = P(x + s - 4, y - s + 4, z);
    L(p1[0], p1[1], p2[0], p2[1]); L(p1[0], p2[1], p2[0], p1[1]);
    ctx.globalAlpha = 1;
  }
  function text(str, x, y, col = C.dim, font = MONO, align = 'left') {
    ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.font = font; ctx.textAlign = align; ctx.fillText(str, x, y);
  }
  function tag(str, x, y, col = C.line) { // callout with leader line
    stroke(col, 1); L(x, y, x + 22, y - 22); L(x + 22, y - 22, x + 30 + str.length * 8.4, y - 22);
    text(str, x + 26, y - 28, col, '500 13px "JetBrains Mono", monospace');
  }
  function wheel(x, y, r, rot, col = C.line) {
    stroke(col, 1.3); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    for (let i = 0; i < 3; i++) { const a = rot + i * 2.094; L(x, y, x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8); }
  }

  // ---- Kawai livery: outline of the wordmark (wireframe blue, red flick) on vehicle sides
  const logoImg = new Image(); logoImg.src = 'assets/kawai-logo-outline.png';
  const LOGO = { sx: 0, sy: 0, sw: 492, sh: 117 };
  function livery(x, y, w, a = 0.95) { // (x, y) = top-left on a front face; w = painted width
    if (!logoImg.complete || !logoImg.naturalWidth) return;
    const h = w * LOGO.sh / LOGO.sw;
    ctx.save(); ctx.globalAlpha *= a; ctx.shadowColor = 'rgba(170,190,255,0.5)'; ctx.shadowBlur = 4;
    ctx.drawImage(logoImg, LOGO.sx, LOGO.sy, LOGO.sw, LOGO.sh, x, y, w, h);
    ctx.restore();
  }

  // ---- vehicles -----------------------------------------------------------
  function truck(x, y, t, cargo = 'container', doorsOpen = 0) {
    const rot = x / 18;
    // trailer / container
    if (cargo === 'container') {
      box(x, y - 26, 20, 300, 110, 60, C.line, 1.3);
      for (let i = 1; i < 14; i++) { const p = P(x + i * 21.4, y - 26, 20), q = P(x + i * 21.4, y - 136, 20); stroke(C.faint, 1); L(p[0], p[1], q[0], q[1]); }
      livery(x + 94, y - 104, 136);
      text('KWIU 418207 · 40HC', x + 22, y - 44, C.dim, '500 11px "JetBrains Mono", monospace');
      if (doorsOpen > 0) { const p = P(x, y - 26, 20), q = P(x, y - 136, 20); stroke(C.red, 1.4, 8); L(p[0] - 30 * doorsOpen, p[1] + 6, q[0] - 30 * doorsOpen, q[1] + 6); }
    }
    stroke(C.dim, 1); L(x - 6, y - 26, x + 330, y - 26);
    // cab
    const cx = x + 310;
    box(cx, y - 18, 20, 80, 92, 60, C.line, 1.4);
    stroke(C.line, 1.2); poly([P(cx + 40, y - 70, 20), P(cx + 76, y - 70, 20), P(cx + 76, y - 100, 20), P(cx + 48, y - 100, 20)], true); ctx.stroke();
    livery(cx + 22, y - 60, 40);
    [x + 30, x + 70, x + 230, x + 268, cx + 56].forEach(wx => { const p = P(wx, y - 14, 20); wheel(p[0], p[1], 15, rot); });
  }
  function van(x, y, t) {
    { const c = P(x + 100, y - 50, 40); markFocus(c[0], c[1]); }
    const rot = x / 12;
    box(x, y - 16, 16, 150, 76, 48, C.line, 1.4);
    box(x + 150, y - 16, 16, 46, 52, 48, C.line, 1.4);
    stroke(C.line, 1); poly([P(x + 160, y - 44, 16), P(x + 190, y - 44, 16), P(x + 196, y - 62, 16), P(x + 166, y - 62, 16)], true); ctx.stroke();
    livery(x + 42, y - 82, 84);
    text('LAST MILE', x + 30, y - 44, C.dim, '600 10px "JetBrains Mono", monospace');
    [x + 34, x + 168].forEach(wx => { const p = P(wx, y - 12, 16); wheel(p[0], p[1], 13, rot); });
  }
  function ship(x, y, t, containers = true, ours = true) {
    stroke(C.line, 1.5);
    const hull = [P(x, y - 60, 0), P(x + 640, y - 60, 0), P(x + 600, y + 10, 0), P(x + 40, y + 10, 0)];
    ctx.fillStyle = C.fill; poly(hull, true); ctx.fill(); ctx.stroke();
    const hb = [P(x + 640, y - 60, 70), P(x, y - 60, 70)];
    poly([hull[0], hb[1], hb[0], hull[1]]); ctx.stroke();
    livery(x + 150, y - 48, 150);
    text('MV KAWAI STAR · IMO 9412207', x + 380, y - 22, C.dim, '500 12px "JetBrains Mono", monospace');
    // bridge
    box(x + 30, y - 60, 10, 70, 110, 50, C.line, 1.3);
    for (let i = 0; i < 3; i++) { stroke(C.dim, 1); const p = P(x + 38 + i * 20, y - 140, 10); ctx.strokeRect(p[0], p[1], 12, 10); }
    if (containers) {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
        if (ours && r === 2 && c === 4) continue;
        box(x + 130 + c * 52, y - 60 - r * 34, 10, 50, 34, 50, r === 2 ? C.line : C.dim, 1, {});
      }
    }
  }
  function plane(x, y, t, ang = 0, scaleP = 1, doors = {}) { // doors.aft / doors.fwd: 0..1 cargo door opening (omit for none)
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(scaleP, scaleP);
    stroke(C.line, 1.5);
    // fuselage
    ctx.fillStyle = C.fill; ctx.beginPath();
    ctx.moveTo(-260, -20); ctx.lineTo(200, -20); ctx.quadraticCurveTo(270, -16, 280, 4);
    ctx.quadraticCurveTo(270, 24, 200, 26); ctx.lineTo(-230, 26); ctx.lineTo(-280, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    // tail
    poly([[-230, -20], [-280, -95], [-250, -95], [-170, -20]]); ctx.stroke();
    // red flick on the fin, echoing the logo
    ctx.save(); ctx.fillStyle = C.red; ctx.shadowColor = C.redGlow; ctx.shadowBlur = 10;
    poly([[-280, -95], [-250, -95], [-228.7, -75], [-266.7, -75]], true); ctx.fill(); ctx.restore();
    // wing (oblique)
    poly([[-40, 10], [40, 10], [-60, 90], [-110, 90]], true); ctx.fill(); ctx.stroke();
    poly([[-30, -14], [20, -14], [-40, -60], [-70, -60]]); stroke(C.dim, 1.2); ctx.stroke();
    // engine
    stroke(C.line, 1.2); ctx.strokeRect(-40, 40, 50, 18);
    // windows
    for (let i = 0; i < 6; i++) { stroke(C.dim, 1); ctx.strokeRect(10 + i * 22, -8, 8, 9); }
    // cargo doors inside the fuselage outline (top -20, bottom 26): aft just ahead of the fin, forward behind the nose; both open upward
    [['aft', -168, -120], ['fwd', 148, 199]].forEach(([k, dx0, dx1]) => {
      const o = ease(clamp(doors[k] || 0)), dt = -17, db = 22;
      if (o < 0.001) { stroke(C.dim, 1); ctx.strokeRect(dx0, dt, dx1 - dx0, db - dt); return; } // shut: a faint seam on every plane
      ctx.save(); ctx.fillStyle = `rgba(2,4,10,${0.92 * o})`; ctx.fillRect(dx0, dt, dx1 - dx0, db - dt);
      stroke(C.red, 1.4, 10); ctx.strokeRect(dx0, dt, dx1 - dx0, db - dt);
      if (o > 0.02) { ctx.fillStyle = 'rgba(40,6,8,0.9)'; poly([[dx0, dt], [dx1, dt], [dx1 - 8 * o, dt - 36 * o], [dx0 - 8 * o, dt - 36 * o]], true); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    });
    livery(-108, -12, 104); // between the aft cargo door (local x -168..-120) and the windows
    text('CARGO', 12, 18, C.dim, '600 10px "JetBrains Mono", monospace');
    ctx.restore();
  }
  function forklift(x, y, lift, withPallet) {
    box(x, y - 14, 20, 90, 50, 46, C.line, 1.3);
    livery(x + 26, y - 55, 56);
    stroke(C.line, 1.3); poly([P(x + 20, y - 64, 20), P(x + 20, y - 130, 20), P(x + 80, y - 130, 20), P(x + 80, y - 64, 20)]); ctx.stroke();
    const mx = x + 100; stroke(C.line, 1.6); const a = P(mx, y, 30), b = P(mx, y - 170, 30); L(a[0], a[1], b[0], b[1]);
    const fy = y - 6 - lift; stroke(C.line, 1.4); const f1 = P(mx, fy, 30), f2 = P(mx + 70, fy, 30); L(f1[0], f1[1], f2[0], f2[1]);
    [x + 18, x + 72].forEach(wx => { const p = P(wx, y - 10, 20); wheel(p[0], p[1], 12, x / 10); });
    if (withPallet) pallet(mx + 4, fy, 14, true, 1);
  }
  function pallet(x, y, z, wrapped = false, n = 1, ours = true) {
    box(x, y, z, 80, 10, 60, C.dim, 1);
    const s = 34;
    for (let i = 0; i < 8 * n; i++) {
      const cx = i % 2, cz = Math.floor(i / 2) % 2, cy = Math.floor(i / 4);
      if (ours) crate(x + 4 + cx * 38, y - 10 - cy * s, z + 2 + cz * 26, s);
    }
    if (wrapped) {
      stroke('rgba(255,140,140,0.5)', 1);
      for (let k = 0; k < 6; k++) { const yy = y - 12 - k * 11; const a = P(x, yy, z), b = P(x + 80, yy - 8, z); L(a[0], a[1], b[0], b[1]); }
    }
  }

  // ---- backgrounds ------------------------------------------------------
  function ground(X, col = C.dim) {
    stroke(col, 1); L(X - 200, GROUND, X + SW + 200, GROUND);
    stroke(C.faint, 1);
    for (let i = 0; i < 5; i++) { const y = GROUND + 14 + i * i * 9; L(X - 200, y, X + SW + 200, y); }
  }
  function skylineIstanbul(X) {
    stroke(C.faint, 1.2);
    const base = GROUND - 2;
    // domes + minarets
    [[300, 90], [700, 120], [1150, 80]].forEach(([dx, r]) => {
      ctx.beginPath(); ctx.arc(X + dx, base - 40, r, Math.PI, 0); ctx.stroke();
      L(X + dx - r, base - 40, X + dx - r, base); L(X + dx + r, base - 40, X + dx + r, base);
      [-r - 40, r + 40].forEach(o => { L(X + dx + o, base, X + dx + o, base - r * 2.2); poly([[X + dx + o - 5, base - r * 2.2], [X + dx + o, base - r * 2.2 - 24], [X + dx + o + 5, base - r * 2.2]]); ctx.stroke(); });
    });
  }
  function skylineLagos(X) {
    stroke(C.faint, 1.2);
    const b = GROUND - 2;
    [[120, 60, 160], [200, 50, 240], [270, 70, 190], [380, 40, 300], [440, 80, 220], [560, 50, 270], [640, 60, 180], [1000, 70, 210], [1090, 45, 320], [1160, 60, 250], [1260, 80, 200]]
      .forEach(([x, w, h]) => { ctx.strokeRect(X + x, b - h, w, h); for (let k = 20; k < h; k += 26) L(X + x + 6, b - h + k, X + x + w - 6, b - h + k); });
  }
  function abuja(X) {
    stroke(C.faint, 1.4);
    // Aso Rock silhouette
    ctx.beginPath(); ctx.moveTo(X - 100, GROUND); ctx.bezierCurveTo(X + 80, GROUND - 330, X + 520, GROUND - 360, X + 700, GROUND); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X + 300, GROUND - 170); ctx.bezierCurveTo(X + 360, GROUND - 230, X + 440, GROUND - 210, X + 480, GROUND - 160); ctx.stroke();
    text('ASO ROCK', X + 260, GROUND - 300, C.faint, '500 12px "JetBrains Mono", monospace');
  }
  function crane(x, y, spreaderX, spreaderY, holding, col = C.line) {
    stroke(col, 1.4);
    // legs
    [[x, 0], [x + 140, 0]].forEach(([lx]) => { const a = P(lx, y, 0), b = P(lx, y - 330, 0), c = P(lx, y, 60), d = P(lx, y - 330, 60); L(a[0], a[1], b[0], b[1]); L(c[0], c[1], d[0], d[1]); });
    // boom
    const b1 = P(x - 260, y - 330, 30), b2 = P(x + 520, y - 330, 30); stroke(col, 1.6); L(b1[0], b1[1], b2[0], b2[1]);
    const b3 = P(x - 260, y - 350, 30), b4 = P(x + 520, y - 350, 30); stroke(C.dim, 1); L(b3[0], b3[1], b4[0], b4[1]);
    for (let i = 0; i < 26; i++) { const a = P(x - 260 + i * 30, y - 330, 30), b = P(x - 245 + i * 30, y - 350, 30); L(a[0], a[1], b[0], b[1]); }
    const ap = P(x + 70, y - 330, 30), at = P(x + 70, y - 440, 30); stroke(col, 1.3); L(ap[0], ap[1], at[0], at[1]);
    L(at[0], at[1], b1[0], b1[1]); L(at[0], at[1], b2[0], b2[1]);
    // trolley + cable
    const tp = P(spreaderX + 150, y - 330, 30), sp = P(spreaderX + 150, spreaderY, 30);
    stroke(C.red, 1, 6); L(tp[0] - 10, tp[1], sp[0] - 10, sp[1]); L(tp[0] + 10, tp[1], sp[0] + 10, sp[1]);
    stroke(col, 1.4); L(sp[0] - 150, sp[1], sp[0] + 150, sp[1]);
    if (holding) box(spreaderX, spreaderY + 110, 10, 300, 110, 60, C.red, 1.6, { glow: 12, label: 'KWIU 418207', font: '600 12px "JetBrains Mono", monospace' });
  }
  function waves(X, y, t, amp = 7) {
    for (let r = 0; r < 4; r++) {
      stroke(r === 0 ? C.water : C.faint, 1);
      ctx.beginPath();
      for (let x = X - 200; x <= X + SW + 200; x += 16) {
        const yy = y + r * 26 + Math.sin(x * 0.012 + t * 2.2 + r) * amp * (1 - r * 0.2);
        x === X - 200 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  // ---- inset map ---------------------------------------------------------
  function routeMap(X, k, pts, labels, title) {
    const w = 360, h = 196, mx = X + SW / 2 + ((chipsRight || cw - 40) - cw / 2) / scale - w, my = Math.max(150, (chipsBottom + 16 - oyNow) / scale); // tucked under the Lucem/LionO boxes
    stroke(C.dim, 1); ctx.fillStyle = 'rgba(8,14,30,0.8)'; ctx.fillRect(mx, my, w, h); ctx.strokeRect(mx, my, w, h);
    text(title, mx + 14, my + 22, C.line, '600 12px "JetBrains Mono", monospace');
    // dot grid
    ctx.fillStyle = C.faint; for (let i = 0; i < 24; i++) for (let j = 0; j < 10; j++) ctx.fillRect(mx + 14 + i * 14, my + 40 + j * 15, 1.5, 1.5);
    const map = p => [mx + p[0] * w, my + p[1] * h];
    stroke(C.dim, 1.2); ctx.setLineDash([4, 5]); poly(pts.map(map)); ctx.stroke(); ctx.setLineDash([]);
    // progress
    const total = pts.length - 1, f = k * total, i = Math.min(Math.floor(f), total - 1), r = f - i;
    const done = pts.slice(0, i + 1).concat([[lerp(pts[i][0], pts[i + 1][0], r), lerp(pts[i][1], pts[i + 1][1], r)]]);
    stroke(C.red, 2, 10); poly(done.map(map)); ctx.stroke();
    const hp = map(done[done.length - 1]); ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(hp[0], hp[1], 4, 0, 7); ctx.fill();
    labels.forEach(([s, p]) => { const q = map(p); ctx.fillStyle = C.white; ctx.fillRect(q[0] - 2, q[1] - 2, 4, 4); text(s, q[0] + 7, q[1] + 4, C.line, '500 11px "JetBrains Mono", monospace'); });
  }

  // ---- screens (start & end) -------------------------------------------
  // A workstation: monitor with bezel, neck and foot on a desk, keyboard in front.
  // Everything sits on the ground line; total height above GROUND is MON_H.
  const DESK = 96, MON_H = DESK + 44 + 330;
  function monitor(X, lt, mode, role) {
    const w = 580, h = 330, mx = X + 590, sb = GROUND - DESK - 44, my = sb - h; // screen bottom/top
    const cxm = mx + w / 2;
    // desk (front edge in front of the screen), foot and neck behind the screen
    box(cxm - 420, GROUND - DESK, -80, 840, 10, 190, C.line, 1.3, { fill: 'rgba(6,10,22,0.9)' });
    stroke(C.dim, 1.2);
    [[cxm - 405, -72], [cxm + 395, -72], [cxm - 405, 100], [cxm + 395, 100]].forEach(([x, z]) => { const a = P(x, GROUND - DESK, z), b = P(x, GROUND, z); L(a[0], a[1], b[0], b[1]); });
    box(cxm - 80, GROUND - DESK - 10, 14, 160, 6, 52, C.line, 1.2, { fill: 'rgba(6,10,22,0.95)' });
    box(cxm - 16, GROUND - DESK - 16, 24, 32, 44, 10, C.line, 1.2, { fill: 'rgba(6,10,22,0.95)' });
    // bezel (thin box) and the lit screen inside it
    box(mx, sb, 0, w, h, 16, C.line, 1.6, { fill: 'rgba(10,14,28,0.98)' });
    const sx = mx + 12, sy = my + 12, sw = w - 24, sh = h - 30;
    const sg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    sg.addColorStop(0, 'rgba(40,60,140,0.30)'); sg.addColorStop(1, 'rgba(10,16,40,0.55)');
    ctx.fillStyle = sg; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = 'rgba(150,175,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(sx, sy, sw, sh);
    ctx.fillStyle = 'rgba(150,175,255,0.5)'; ctx.beginPath(); ctx.arc(cxm, sb - 9, 2.2, 0, 7); ctx.fill(); // power LED / logo dot
    ctx.fillStyle = 'rgba(160,190,255,0.06)'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + sw * 0.45, sy); ctx.lineTo(sx + sw * 0.2, sy + sh); ctx.lineTo(sx, sy + sh); ctx.fill(); // glass sheen
    // keyboard + mouse in front
    box(cxm - 170, GROUND - DESK - 10, -66, 300, 6, 40, C.dim, 1, { fill: 'rgba(6,10,22,0.95)' });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 14; k++) { const q = P(cxm - 160 + k * 20, GROUND - DESK - 13, -60 + r * 11); ctx.fillStyle = 'rgba(150,170,240,0.35)'; ctx.fillRect(q[0], q[1], 12, 2); }
    box(cxm + 175, GROUND - DESK - 10, -60, 26, 8, 36, C.dim, 1, { fill: 'rgba(6,10,22,0.95)' });
    // window chrome
    const ix = sx + 14, iy = sy + 10;
    stroke(C.dim, 1); L(ix, iy + 22, sx + sw - 14, iy + 22);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(ix + 7 + i * 16, iy + 10, 4.5, 0, 7); ctx.fill(); });
    text('Inbox · Projects · Abuja', ix + 62, iy + 14, C.dim, '500 11px "JetBrains Mono", monospace');
    const lines = mode === 'in'
      ? ['From:    Head of Projects, Abuja site', 'To:      projects@kawaitechnologies.com', 'Subject: Client RFQ: 40 × inverter control units', '', 'Hello Kawai,', 'We need 40 units to our spec, delivered', 'to site in Abuja. Spec sheet attached.', 'Can you own it end to end?']
      : ['From:    Head of Projects, Abuja site', 'To:      projects@kawaitechnologies.com', 'Subject: RE: Client RFQ: 40 × inverter control units', '', 'Received in full, on spec, on site.', 'POD signed 14:32 WAT.', '', 'Thank you, Kawai.'];
    const typed = lines.join(''), typeK = seg(lt, 0.05, mode === 'in' ? 0.62 : 0.5);
    const chars = Math.floor(typeK * typed.length);
    if (mode === 'in') hands(cxm, typed, chars, typeK > 0 && typeK < 1, lt);
    let used = 0;
    lines.forEach((ln, i) => {
      const n = clamp(chars - used, 0, ln.length); used += ln.length;
      const col = i < 3 ? C.dim : C.white;
      text(ln.slice(0, n), ix, iy + 50 + i * 25, i === 2 ? C.white : col, '500 14.5px "JetBrains Mono", monospace');
      if (n > 0 && n < ln.length) { ctx.fillStyle = C.red; ctx.fillRect(ix + 2 + n * 8.75, iy + 38 + i * 25, 8, 15); }
    });
    const qy = iy + 50 + 8 * 25 - 4;
    if (mode === 'in') {
      const k = seg(lt, 0.66, 0.76);
      if (k > 0) {
        ctx.globalAlpha = k; stroke(C.red, 1.4, 12); ctx.strokeRect(ix, qy, 300, 28);
        text('▸ QUOTE Q-3107-26 ISSUED · 2h 10m', ix + 10, qy + 19, C.red, '600 12.5px "JetBrains Mono", monospace');
        ctx.globalAlpha = 1;
      }
      // the quote becomes a pulse that drops off the desk into the cable
      const e = seg(lt, 0.78, 1), dx = cxm + 420, xf = HO.mon.in;
      // the cable ends exactly where scene 02's fibre bundle starts (world coords)
      let ex = X + SW + 200, cy = GROUND + 2;
      if (xf) {
        const wx = Math.max(X + SW - 40, xf.wcx + (dx + 70 - (X + 880)) * xf.k);
        HO.wire = [wx, GROUND + 2]; ex = (wx - xf.wcx) / xf.k + X + 880; cy = GROUND + 2 / xf.k;
      }
      stroke(C.line, 1);
      L(mx + w, sb - 40, dx + 30, sb - 40); L(dx + 30, sb - 40, dx + 30, cy); L(dx + 30, cy, ex, cy);
      if (e > 0 && role !== 'prev') glowDot(...alongPath([[mx + w, sb - 40], [dx + 30, sb - 40], [dx + 30, cy], [ex, cy]], e), 7);
    } else {
      const k = seg(lt, 0.55, 0.7);
      if (k > 0) {
        ctx.globalAlpha = k; stroke('#3ddc84', 1.4, 12); ctx.strokeRect(ix, qy, 300, 28);
        text('✓ DELIVERED · STATUS D · CLOSED', ix + 10, qy + 19, '#3ddc84', '600 12.5px "JetBrains Mono", monospace');
        ctx.globalAlpha = 1;
      }
      // the happy client: a thumbs-up rises beside the screen, with a little pump
      const tu = easeOut(seg(lt, 0.6, 0.76));
      if (tu > 0) thumbsUp(cxm - 360, GROUND - DESK - 56 + (1 - tu) * 90 - Math.sin(seg(lt, 0.78, 0.9) * Math.PI) * 10, tu, seg(lt, 0.74, 0.96));
    }
  }
  function thumbsUp(bx, by, a, spark) { // (bx, by) = wrist, fist above it
    const HC = 'rgba(170,190,255,0.85)', HF = 'rgba(6,10,22,0.97)', S2 = 1.25;
    const rr = (x, y, w, h, r, fill = true) => {
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      if (fill) { ctx.shadowBlur = 0; ctx.fillStyle = HF; ctx.fill(); }
      ctx.stroke();
    };
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(bx, by); ctx.scale(S2, S2);
    // forearm with shirt cuff, fading out downwards
    const g = ctx.createLinearGradient(0, 0, 0, 140);
    g.addColorStop(0, HF); g.addColorStop(0.6, 'rgba(6,10,22,0.8)'); g.addColorStop(1, 'rgba(6,10,22,0)');
    ctx.shadowBlur = 0; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-24, -4); ctx.lineTo(18, -4); ctx.lineTo(24, 140); ctx.lineTo(-30, 140); ctx.closePath(); ctx.fill();
    const gl = ctx.createLinearGradient(0, 0, 0, 140); gl.addColorStop(0, HC); gl.addColorStop(1, 'rgba(170,190,255,0)');
    stroke(gl, 1.3); L(-24, -4, -30, 140); L(18, -4, 24, 140);
    stroke('rgba(170,190,255,0.45)', 1); L(-24.6, 12, 18.6, 12); L(-24.9, 20, 18.9, 20);
    // thumb, back of the fist, four curled fingers
    stroke(HC, 1.4); rr(-28, -108, 23, 52, 11.5);
    stroke(HC, 1.4); rr(-30, -68, 52, 68, 14);
    for (let i = 0; i < 4; i++) { stroke(HC, 1.3); rr(-6, -64 + i * 16, 40, 15, 7.5); }
    stroke('rgba(170,190,255,0.35)', 1); rr(-23.5, -103.5, 14, 13, 5, false); // thumbnail
    ctx.restore();
    // green sparks around the thumb, matching the DELIVERED badge
    if (spark > 0 && spark < 1) {
      const sa = Math.sin(spark * Math.PI) * a, tx = bx - 16.5 * S2, ty = by - 112 * S2, r0 = 16 + spark * 10;
      ctx.save(); ctx.globalAlpha *= sa; stroke('#3ddc84', 1.6, 8);
      [-160, -120, -60, -20].forEach(d => { const q = d * Math.PI / 180; L(tx + Math.cos(q) * r0, ty + Math.sin(q) * r0, tx + Math.cos(q) * (r0 + 12), ty + Math.sin(q) * (r0 + 12)); });
      ctx.restore();
    }
  }
  // Two wireframe hands on the keyboard. While the email is being typed, the
  // finger that would hit each character (touch-typing layout) taps down.
  const FINGER = {};
  [['qaz1`', 0], ['wsx2', 1], ['edc3', 2], ['rfvtgb45', 3], ['yhnujm67', 5], ['ik,8', 6], ['ol.9', 7], ["p;/:0-'", 8]]
    .forEach(([ks, f]) => [...ks].forEach(c => { FINGER[c] = f; }));
  function fingerFor(ch) { if (ch === ' ') return 4; const f = FINGER[ch.toLowerCase()]; return f === undefined ? 8 : f; }
  function hands(cxm, typed, chars, typing, lt) {
    const top = GROUND - DESK - 16;                           // key tops
    const press = new Array(10).fill(0);
    if (typing) [1, 0.55, 0.25].forEach((wt, j) => { const ch = typed[chars - 1 - j]; if (ch) { const f = fingerFor(ch); press[f] = Math.max(press[f], wt); } });
    const HC = 'rgba(170,190,255,0.8)', HF = 'rgba(6,10,22,0.97)';
    const capsule = (a, b, wd) => {                          // outlined finger
      ctx.lineCap = 'round';
      stroke(HC, wd + 2.6); L(a[0], a[1], b[0], b[1]);
      stroke(HF, wd); L(a[0], a[1], b[0], b[1]);
      ctx.lineCap = 'butt';
    };
    [[-1, cxm - 104], [1, cxm + 16]].forEach(([side, hx], hi) => {
      const m = x => side < 0 ? x : -x;                      // mirror the right hand
      const bob = typing ? Math.sin(lt * 70 + hi * 2.1) * 1.2 : 0;
      // Hands are seen more from above than the desk is, so depth is stretched
      // vertically around the fingertip row (z = Z0), where they meet the keys.
      const Z0 = -48;
      const Q = (x, y, z) => { const p = P(hx + m(x) * 1.15, y + bob, Z0), d = (z - Z0) * 1.15; return [p[0] + d * 0.42, p[1] - d * 0.8]; };
      // forearm, fading out towards the viewer, with a shirt cuff
      const w1 = Q(-16, top - 16, -122), w2 = Q(20, top - 16, -122), e1 = Q(-48, top - 4, -205), e2 = Q(-6, top - 4, -205);
      const g = ctx.createLinearGradient((w1[0] + w2[0]) / 2, (w1[1] + w2[1]) / 2, (e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2);
      g.addColorStop(0, HF); g.addColorStop(0.55, 'rgba(6,10,22,0.8)'); g.addColorStop(1, 'rgba(6,10,22,0)');
      ctx.shadowBlur = 0; ctx.fillStyle = g; poly([w1, w2, e2, e1], true); ctx.fill();
      const gl = ctx.createLinearGradient((w1[0] + w2[0]) / 2, (w1[1] + w2[1]) / 2, (e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2);
      gl.addColorStop(0, HC); gl.addColorStop(1, 'rgba(170,190,255,0)');
      stroke(gl, 1.3); L(w1[0], w1[1], e1[0], e1[1]); L(w2[0], w2[1], e2[0], e2[1]);
      stroke('rgba(170,190,255,0.45)', 1);
      [-134, -142].forEach(z => { const k = (z + 122) / -83, a = Q(lerp(-16, -48, k), top - 16 + 12 * k, z), b = Q(lerp(20, -6, k), top - 16 + 12 * k, z); L(a[0], a[1], b[0], b[1]); });
      // fingers: [x offset, length], pinky → index (left hand order)
      const fs = side < 0 ? [0, 1, 2, 3] : [8, 7, 6, 5];
      [[-27, 24], [-12, 29], [3, 32], [18, 29]].forEach(([fx, len], j) => {
        const p = press[fs[j]];
        capsule(Q(fx, top - 15, -80), Q(fx + 1, top - 8 + 9 * p, -80 + len - 4 * p), j === 0 ? 8.5 : 10.5);
      });
      // thumb, resting towards the front edge; taps for spaces
      const tp = hi === 1 ? press[4] : 0;
      capsule(Q(18, top - 13, -108), Q(34, top - 6 + 5 * tp, -74), 11);
      // palm (covers the finger roots)
      const palm = [[-34, -82], [26, -82], [32, -100], [22, -121], [-18, -123], [-33, -104]].map(([x, z], k) => Q(x, top - 16 - (k > 2 ? 1 : 0), z));
      ctx.shadowBlur = 0; ctx.fillStyle = HF; poly(palm, true); ctx.fill();
      stroke(HC, 1.3); poly(palm, true); ctx.stroke();
      stroke('rgba(170,190,255,0.3)', 1);                     // knuckle line
      const k1 = Q(-28, top - 16, -86), k2 = Q(22, top - 16, -86); L(k1[0], k1[1], k2[0], k2[1]);
    });
  }
  function alongPath(path, k) {
    let tot = 0; const ls = [];
    for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); ls.push(l); tot += l; }
    let d = k * tot;
    for (let i = 0; i < ls.length; i++) { if (d <= ls[i]) { const r = d / ls[i]; return [lerp(path[i][0], path[i + 1][0], r), lerp(path[i][1], path[i + 1][1], r)]; } d -= ls[i]; }
    return path[path.length - 1];
  }
  function glowDot(x, y, r = 6, col = C.red) {
    if (col === C.red) markFocus(x, y);
    ctx.shadowColor = col; ctx.shadowBlur = 24; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }

  // Opening email: on wide screens sit beside the headline (scaled to fit);
  // on narrow screens show the headline first, then bring the email in.
  let copyR = { right: 0, on: false };
  function measureCopy() {
    const hc = document.querySelector('.hero-copy');
    if (!hc || getComputedStyle(hc).display === 'none') { copyR = { right: 0, on: false }; return; }
    const cb = canvas.getBoundingClientRect(); let r = 0;
    hc.querySelectorAll('.eyebrow, h1, .lede').forEach(el => {
      if (getComputedStyle(el).display === 'none') return;
      const rg = document.createRange(); rg.selectNodeContents(el); r = Math.max(r, rg.getBoundingClientRect().right - cb.left);
    });
    copyR = { right: r, on: true };
  }
  // Scale a workstation (anchored on the ground under its centre) so it fits
  // between `left` and the right edge, and below the nav/chips.
  function fitMonitor(X, lt, mode, left, role) {
    const rest = X + SW / 2, right = cw - 40;
    const gy = oyNow + GROUND * scale;                       // ground line, screen px
    const topLim = Math.max(110, chipsBottom + 18);
    const kh = (gy - topLim) / (MON_H * scale + 12 * scale);
    const kw = (right - left) / scale / 860;
    const k = clamp(Math.min(kh, kw, 1), 0.4, 1);
    const cxs = (left + right) / 2;                           // centre, screen px
    const wcx = rest + (cxs - cw / 2) / scale;
    ctx.translate(wcx, GROUND); ctx.scale(k, k); ctx.translate(-(X + 880), -GROUND);
    HO.mon[mode] = { wcx, k, X };
    monitor(X, lt, mode, role);
    return k;
  }
  function introScene(X, lt, role) {
    const left = copyR.on ? copyR.right + 30 : 40;
    const kw = (cw - 40 - left) / scale / 860;
    heroLayout.narrow = copyR.on && kw < 0.75;
    ctx.save();
    if (copyR.on && !heroLayout.narrow) fitMonitor(X, lt, 'in', left, role);
    else if (copyR.on) { ctx.globalAlpha = 0.12 + 0.88 * seg(lt, 0.3, 0.42); fitMonitor(X, seg(lt, 0.38, 1), 'in', 40, role); }
    else fitMonitor(X, lt, 'in', 40, role);
    ctx.restore();
  }

  // ======================================================================
  //  SCENES
  // ======================================================================
  const S = [];
  const scene = (o) => S.push(o);

  scene({ id: 'rfq', dur: 4.5, num: '01', title: 'Client RFQ email', place: 'Client site · Abuja', status: 0, doc: 'Client RFQ received 09:14 WAT',
    draw(lt, X, T, role) { ground(X); introScene(X, lt, role); } });

  scene({ id: 'wires', dur: 3, num: '02', title: 'Through the wires', place: 'Lagos → London → Istanbul', status: 0, doc: 'PO-2026-0418 → supplier, TR',
    draw(lt, X, T, role) {
      const istY = Math.max(360, (chipsBottom - oyNow) / scale + 80); // keep the supplier node clear of the Lucem/LionO boxes
      const start = HO.wire && Math.abs(HO.wire[0] - X) < SW ? HO.wire[0] : X - 40;
      const nodes = [[start, GROUND + 2], [X + 300, 460], [X + 700, 300], [X + 1000, 440], [X + 1350, istY], [X + SW + 300, GROUND - 116]];
      const names = ['', 'LOS · VI HQ', 'LDN-IX', 'SUBSEA · MED', 'IST · SUPPLIER', ''];
      // a bundle of fibres
      for (let f = -3; f <= 3; f++) {
        stroke(f === 0 ? C.line : C.faint, f === 0 ? 1.4 : 1);
        ctx.beginPath();
        nodes.forEach((n, i) => { const y = n[1] + f * 9; if (i === 0) ctx.moveTo(n[0], y); else { const p = nodes[i - 1]; ctx.bezierCurveTo((p[0] + n[0]) / 2, p[1] + f * 9, (p[0] + n[0]) / 2, y, n[0], y); } });
        ctx.stroke();
      }
      nodes.forEach((n, i) => { if (!names[i]) return; box(n[0] - 16, n[1] + 16, 0, 32, 32, 20, C.line, 1.2); text(names[i], n[0] - 20, n[1] + 50, C.line, '500 12px "JetBrains Mono", monospace'); });
      // packets
      const path = nodes.map(n => [n[0], n[1]]);
      for (let k = 0; k < 14; k++) { const p = alongPath(path, fract(T * 0.23 + k / 14)); ctx.fillStyle = C.dim; ctx.fillRect(p[0] - 2, p[1] - 2, 4, 4); }
      const p = alongPath(path, easeOut(seg(lt, 0, 0.82))); if (!role) glowDot(p[0], p[1], 8);
      // documents ticker
      const docs = ['RFQ → Q-3107-26 (accepted)', 'PO-2026-0418 → Istanbul supplier', 'Proforma + spec sheet + CoC request', 'Production slot confirmed · wk 06'];
      docs.forEach((d, i) => { const a = seg(lt, 0.1 + i * 0.15, 0.2 + i * 0.15); if (a > 0) { ctx.globalAlpha = a; text('› ' + d, X + 240, 170 + TS + i * 30, i % 2 ? C.dim : C.white, '500 15px "JetBrains Mono", monospace'); ctx.globalAlpha = 1; } });
    } });

  scene({ id: 'make', dur: 3.5, scan: [0.52, 0.8], scanLabel: 'LUCEM · FAT verified vs spec', num: '03', title: 'Production', place: 'Manufacturer · Istanbul, TR', status: 1, doc: 'Factory acceptance test passed',
    draw(lt, X, T, role) {
      ground(X);
      // factory shell, sawtooth roof
      stroke(C.faint, 1.2); const fx = X + 120, fw = 1360, fy = GROUND - 380;
      L(fx, GROUND, fx, fy); L(fx + fw, GROUND, fx + fw, fy);
      ctx.beginPath(); ctx.moveTo(fx, fy); for (let i = 0; i < 8; i++) { ctx.lineTo(fx + i * 170 + 130, fy - 70); ctx.lineTo(fx + i * 170 + 130, fy); ctx.lineTo(fx + (i + 1) * 170, fy); } ctx.stroke();
      text('LINE 2 · CONTROL ELECTRONICS', fx + 20, fy + 30, C.dim, '500 13px "JetBrains Mono", monospace');
      // conveyor
      const cy = GROUND - 90;
      box(X + 80, cy, 10, 1460, 14, 70, C.line, 1.2);
      for (let i = 0; i < 70; i++) { const xx = X + 80 + 1460 * fract((i * 22 + T * 60) / 1460); const a = P(xx, cy - 14, 10), b = P(xx, cy - 14, 80); stroke(C.faint, 1); L(a[0], a[1], b[0], b[1]); }
      for (let i = 0; i < 9; i++) { const a = P(X + 120 + i * 170, cy, 40); stroke(C.dim, 1); L(a[0], a[1], a[0], a[1] + 76); }
      // Our unit: built under the left arm, carried to the right arm for its factory
      // acceptance test, then sent on (right arm raised) towards palletising.
      const built = seg(lt, 0.0, 0.4);
      const X1 = X + 260, X2 = X + 960, X3 = X + 1380;
      const ox = lt < 0.55 ? lerp(X1, X2, ease(seg(lt, 0.42, 0.55))) : lerp(X2, X3, Math.pow(seg(lt, 0.82, 0.98), 2));
      const uh = 34 * Math.max(.15, built);
      // [base x, phase, reach-in weight, tool]
      const reachB = 1 - ease(seg(lt, 0.4, 0.5));                                  // builder: on the unit from the start
      const reachT = ease(seg(lt, 0.5, 0.58)) * (1 - ease(seg(lt, 0.74, 0.82)));   // tester: in while the unit waits
      [[X + 200, 0, reachB, 'weld'], [X + 900, 1.3, reachT, 'probe']].forEach(([rx, ph, w, tool]) => {
        const base = P(rx, cy - 14, 0); box(rx - 30, GROUND, 0, 60, 30, 40, C.line, 1.2);
        const L1 = 170, L2 = 130, j1 = [base[0], GROUND - 30];
        const a1 = -1.9 + Math.sin(T * 2.4 + ph) * 0.35, a2 = 1.2 + Math.sin(T * 2.4 + ph + 1) * 0.5;
        let j2 = [j1[0] + Math.cos(a1) * L1, j1[1] + Math.sin(a1) * L1], j3 = [j2[0] + Math.cos(a1 + a2) * L2, j2[1] + Math.sin(a1 + a2) * L2];
        const raised = tool === 'probe' && lt >= 0.74;                               // tester lifts clear: unit may go
        if (w > 0 || raised) {
          // tool tip on top of the unit (welding jitter or a steady probe), blended with the idle sweep
          const top = P(ox + 17, cy - 14 - uh, 43);
          const work = tool === 'weld' ? [top[0] + Math.sin(T * 9) * 6, top[1] - 12 + Math.sin(T * 13) * 3] : [top[0] + Math.sin(T * 3) * 3, top[1] - 10];
          const rest = raised ? [j1[0] + 50, j1[1] - 280] : j3;
          const tg = [lerp(rest[0], work[0], w), lerp(rest[1], work[1], w)];
          const dx = tg[0] - j1[0], dy = tg[1] - j1[1], d = clamp(Math.hypot(dx, dy), L1 - L2 + 1, L1 + L2 - 1);
          const th = Math.atan2(dy, dx), be = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
          j2 = [j1[0] + Math.cos(th - be) * L1, j1[1] + Math.sin(th - be) * L1];         // elbow up
          const a = Math.atan2(tg[1] - j2[1], tg[0] - j2[0]); j3 = [j2[0] + Math.cos(a) * L2, j2[1] + Math.sin(a) * L2];
          if (w > 0.95 && !role) {
            ctx.save();
            if (tool === 'weld' && built < 1) {                                          // sparks while building
              ctx.globalAlpha = 0.5 + 0.5 * Math.sin(T * 30); stroke('#ffcf3d', 1, 6);
              for (let q = 0; q < 4; q++) { const an = T * 7 + q * 1.7; L(j3[0], j3[1] + 6, j3[0] + Math.cos(an) * 12, j3[1] + 6 + Math.abs(Math.sin(an)) * 10); }
            } else if (tool === 'probe') {                                               // test pulses: scanning rings, green once passed
              const pass = lt > 0.7, col = pass ? '#3ddc84' : '#ffcf3d';
              stroke(col, 1.2, 8);
              for (let q = 0; q < 2; q++) { const rr = fract(T * 1.6 + q * 0.5); ctx.globalAlpha = 1 - rr; ctx.beginPath(); ctx.ellipse(j3[0], j3[1] + 10, 6 + rr * 22, (6 + rr * 22) * 0.35, 0, 0, 7); ctx.stroke(); }
            }
            ctx.restore();
          }
        }
        stroke(C.line, 2.2); poly([j1, j2, j3]); ctx.stroke();
        [j1, j2].forEach(j => { ctx.beginPath(); ctx.arc(j[0], j[1], 8, 0, 7); ctx.stroke(); });
        stroke(C.red, 1.4, 10); L(j3[0] - 8, j3[1], j3[0] + 8, j3[1]); glowDot(j3[0], j3[1] + 6, 2.5);
      });
      // units on belt — ours is red, built progressively
      for (let i = 0; i < 12; i++) {
        const xx = X + 40 + 1500 * fract((i * 140 + T * 60) / 1500);
        box(xx, cy - 14, 26, 34, 34, 34, C.dim, 1);
      }
      if (role) return;                                         // the unit is handed across the cut
      if (built < 1) {
        ctx.globalAlpha = 0.4 + built * 0.6; box(ox, cy - 14, 26, 34, uh, 34, C.red, 1.6, { glow: 10 }); ctx.globalAlpha = 1;
      } else crate(ox, cy - 14, 26);
      if (lt > 0.72) tag('UNIT 01/40 · FAT ✓ · S/N KW-IC-26-0001', P(ox + 34, cy - 48, 26)[0], P(ox + 34, cy - 48, 26)[1] - 4, C.red);
    } });

  scene({ id: 'pallet', dur: 3, scan: [0.3, 0.62], scanLabel: 'LUCEM · packing list matched', num: '04', title: 'Palletised', place: 'Dispatch bay · Istanbul', status: 2, doc: 'Packing list · 40 units · 312 kg',
    draw(lt, X, T, role) {
      ground(X);
      const px = X + 720, py = GROUND;
      // in the last 0.75 s the wrapped pallet glides onto the forks of scene 05's forklift
      const gk = ease(seg(lt, 1 - TR / 3, 1));
      const red = (x, y, z, w, h, d) => box(x, y, z, w, h, d, C.red, 1.5, { glow: 8, fill: 'rgba(40,6,8,0.9)' });
      if (role !== 'prev') {
        ctx.save();
        if (gk > 0) {
          const a = [px - 40, py], b = P(X + SW + 164, GROUND - 6, 14), sc = lerp(1, 0.5, gk);
          ctx.translate(lerp(a[0], b[0], gk), lerp(a[1], b[1], gk)); ctx.scale(sc, sc); ctx.translate(-a[0], -a[1]);
        }
        box(px - 40, py, 0, 160, 10, 110, C.line, 1.2);
        const drop = seg(lt, 0.12, 0.5), n = 1 + Math.floor(drop * 7.999);
        for (let i = 0; i < 8; i++) {
          const cx = i % 2, cz = Math.floor(i / 2) % 2, cy = Math.floor(i / 4);
          const tx = px - 30 + cx * 70, tz = 6 + cz * 50, ty = py - 10 - cy * 64;
          if (i === 0) {                                          // unit 01 arrives from where scene 03's conveyor left it
            const k = easeOut(seg(lt, 0, 0.12));
            if (k >= 1) red(tx, ty, tz, 66, 64, 48);
            else if (!role) red(lerp(X - 220, tx, k), lerp(GROUND - 104, ty, k) - Math.sin(k * Math.PI) * 120, lerp(26, tz, k), lerp(34, 66, k), lerp(34, 64, k), lerp(34, 48, k));
          } else if (i < n) red(tx, ty, tz, 66, 64, 48);
          else if (i === n && drop > 0 && drop < 1) { const k = (drop * 7.999) % 1; red(tx, ty - (1 - easeOut(k)) * 260, tz, 66, 64, 48); }
        }
        const w = seg(lt, 0.5, 0.66);
        if (w > 0) {
          stroke('rgba(255,170,170,0.55)', 1);
          const rows = Math.floor(w * 14);
          for (let k = 0; k < rows; k++) { const yy = py - 14 - k * 9; const a = P(px - 30, yy, 6), b = P(px + 110, yy - 10, 6); L(a[0], a[1], b[0], b[1]); const c = P(px + 110, yy - 10, 106); L(b[0], b[1], c[0], c[1]); }
        }
        ctx.restore();
      }
      if (lt > 0.62 && gk === 0) {
        tag('SSCC 0 8691234 000418 7', P(px + 120, py - 128, 60)[0], P(px + 120, py - 128, 60)[1], C.red);
        text('HS 8504.40 · Gross 312 kg · 1.1 CBM', px - 40, py + 50, C.line, '500 14px "JetBrains Mono", monospace');
      }
      // spec column
      ['SPEC CHECK', '✓ Rating & IP class', '✓ Certificates of conformity', '✓ Export packing ISPM-15', '✓ Marks: KAWAI / ABUJA'].forEach((s, i) => {
        const a = seg(lt, 0.15 + i * 0.12, 0.25 + i * 0.12); ctx.globalAlpha = a; text(s, X + 240, 220 + TS + i * 30, i ? C.white : C.dim, '500 15px "JetBrains Mono", monospace'); ctx.globalAlpha = 1;
      });
    } });

  scene({ id: 'warehouse', dur: 2.5, num: '05', title: 'Consolidated', place: 'Kawai consolidation hub · Istanbul', status: 2, doc: 'Warehouse receipt WR-IST-2291',
    draw(lt, X, T, role) {
      ground(X);
      // racks
      for (let b = 0; b < 4; b++) for (let l = 0; l < 3; l++) {
        const rx = X + 240 + b * 300, ry = GROUND - l * 150;
        stroke(C.dim, 1.1); const a = P(rx, ry, 120), c = P(rx, GROUND - 450, 120); L(a[0], a[1], c[0], c[1]);
        const sh1 = P(rx, ry - 150, 120), sh2 = P(rx + 300, ry - 150, 120); L(sh1[0], sh1[1], sh2[0], sh2[1]);
        if ((b + l) % 3 !== 1) box(rx + 40, ry, 125, 90, 80, 60, C.faint, 1);
        if ((b * 2 + l) % 4 === 0) box(rx + 160, ry, 125, 90, 70, 60, C.faint, 1);
      }
      text('BAY C · LANE 04 · WEST AFRICA OUTBOUND', X + 240, GROUND - 480, C.dim, '500 13px "JetBrains Mono", monospace');
      // forklift path
      const k = seg(lt, 0.0, 0.9);
      const fx = lerp(X + 60, X + 1320, ease(k));
      const lift = Math.sin(seg(lt, 0.3, 0.7) * Math.PI) * 120;
      forklift(fx, GROUND, lift, !role);                        // the pallet belongs to scene 04/06 during a cut
      // dock door
      stroke(C.line, 1.4); const d1 = P(X + 1480, GROUND, 0), d2 = P(X + 1480, GROUND - 230, 0); L(d1[0], d1[1], d2[0], d2[1]);
      text('DOCK 3 → TRUCK', X + 1360, GROUND - 250, C.line, '500 12px "JetBrains Mono", monospace');
      if (lt > 0.35 && lt < 0.75) tag('Consolidating with 6 other Kawai POs', fx + 170, GROUND - 200, C.line);
    } });

  scene({ id: 'road-tr', dur: 2.5, num: '06', title: 'On the road', place: 'Istanbul → Ambarlı Port', status: 3, doc: 'Container KWIU 418207 · seal KW-55102',
    draw(lt, X, T, role) {
      ground(X); skylineIstanbul(X);
      for (let i = 0; i < 30; i++) { const xx = X - 100 + ((i * 70 - T * 0) % 1800); stroke(C.dim, 2); L(xx, GROUND + 30, xx + 30, GROUND + 30); }
      const load = seg(lt, 0, 0.3);
      const tx = lerp(X + 380, X + 1500, Math.pow(seg(lt, 0.36, 1), 1.6)); // ends where scene 07's truck starts
      if (role !== 'prev') truck(tx, GROUND, T, 'container', 1 - seg(lt, 0.25, 0.34));
      if (load < 1 && role !== 'next') {                        // picked up from scene 05's forks
        const e = ease(load);
        pallet(lerp(X - 176, tx + 20, e), lerp(GROUND - 6, GROUND - 32, e), lerp(14, 24, e), true, 1);
      }
      if (lt > 0.32 && lt < 0.7) tag('SEALED · KW-55102 · GPS ON', P(tx + 40, GROUND - 140, 20)[0], P(tx + 40, GROUND - 140, 20)[1], C.red);
    } });

  scene({ id: 'port-tr', dur: 2.5, scan: [0.3, 0.68], scanLabel: 'LUCEM · B/L checked, client notified', num: '07', title: 'Port of loading', place: 'Ambarlı · Istanbul, TR', status: 4, doc: 'B/L MEDU-IST-055102 issued',
    draw(lt, X, T, role) {
      ground(X);
      // quay edge + water
      stroke(C.line, 1.2); L(X + 820, GROUND, X + 820, GROUND + 40); waves(X + 820, GROUND + 40, T, 4);
      // once loaded, the ship pulls away to where scene 08 picks it up, at matching speed
      const sdx = 440 * herm(seg(lt, 0.86, 1), 0, 0.29);
      if (role !== 'prev') ship(X + 860 + sdx, GROUND + 30, T, true, false);
      // truck arrives (from where scene 06 left it)
      const tk = seg(lt, 0, 0.25);
      const tx = lerp(X - 100, X + 140, easeOut(tk));
      const lift = seg(lt, 0.28, 0.85);
      if (role !== 'next') truck(tx, GROUND, T, lift > 0 ? 'none' : 'container');
      // crane motion: down → up → across → down
      let sx, sy, holding = lift > 0;
      const yTruck = GROUND - 26 - 110 - 20, yHigh = GROUND - 320, yShip = GROUND + 30 - 60 - 2 * 34 - 110 - 20;
      if (lift <= 0) { sx = X + 140; sy = yHigh; }
      else if (lift < .25) { sx = X + 140; sy = lerp(yTruck, yHigh, ease(lift / .25)); }
      else if (lift < .7) { sx = lerp(X + 140, X + 860 + 130 + 4 * 52 - 125, ease((lift - .25) / .45)); sy = yHigh; }
      else { sx = X + 860 + 130 + 4 * 52 - 125; sy = lerp(yHigh, yShip, ease((lift - .7) / .3)); }
      if (lt > 0.85) { holding = false; if (role !== 'prev') box(sx + sdx, yShip + 110, 10, 300, 110, 60, C.red, 1.6, { glow: 12, label: 'KWIU 418207', font: '600 12px "JetBrains Mono", monospace' }); }
      crane(X + 300, GROUND, sx, sy - 0, holding);
      if (lt > 0.88 && role !== 'prev') tag('LOADED · BAY 14 · VOY 2606W', P(sx + sdx + 300, yShip, 10)[0], P(sx + sdx + 300, yShip, 10)[1], C.red);
    } });

  scene({ id: 'ocean', dur: 3.5, scan: [0.15, 0.74], scanLabel: 'LUCEM · ETA drift caught, haulier re-booked', num: '08', title: 'At sea', place: 'Mediterranean → Gibraltar → Gulf of Guinea', status: 5, doc: 'LionO live tracking · ETA Apapa D+14',
    draw(lt, X, T, role) {
      // sky: day/night cycles
      const day = lt * 14;
      const ang = (day % 1) * Math.PI * 2;
      const sx = X + 800 + Math.cos(ang - Math.PI / 2) * 620, sy = 420 + Math.sin(ang - Math.PI / 2) * 300;
      stroke(C.dim, 1); ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.stroke();
      waves(X, GROUND + 20, T * 1.4, 10);
      // picked up from Ambarlı's berth, delivered to Apapa's berth (scene 09), same container
      const a8 = 1 - TR / 3.5, calm = Math.min(seg(lt, 0, 0.15), 1 - seg(lt, a8, 1)); // no swell at either berth
      const shx = X - 300 + (lt < a8 ? 1000 * lt / a8 : 1000 + 1000 * herm((lt - a8) / (1 - a8), 0.272, 0)) + Math.sin(T * 2) * 4 * calm;
      if (!role) {
        ctx.save(); ctx.translate(0, Math.sin(T * 1.8) * 5 * calm);
        ship(shx, GROUND + 30, T, true, false);
        box(shx + 213, GROUND + 30 - 148, 10, 300, 110, 60, C.red, 1.6, { glow: 12, label: 'KWIU 418207', font: '600 12px "JetBrains Mono", monospace' });
        ctx.restore();
      }
      text(`DAY ${String(Math.min(14, Math.floor(day) + 1)).padStart(2, '0')} / 14`, X + 240, 190 + TS, C.white, '600 34px "JetBrains Mono", monospace');
      text('MV KAWAI STAR · 13.6 kn · Reefer-free · Insured CIF', X + 240, 226 + TS, C.dim, '500 14px "JetBrains Mono", monospace');
      routeMap(X, lt,
        [[0.62, 0.18], [0.5, 0.3], [0.32, 0.32], [0.1, 0.33], [0.06, 0.5], [0.16, 0.78], [0.42, 0.86]],
        [['IST', [0.62, 0.18]], ['GIB', [0.1, 0.33]], ['LAGOS', [0.42, 0.86]]], 'ROUTE · IST → APAPA');
    } });

  scene({ id: 'apapa', dur: 2.5, scan: [0.08, 0.6], scanLabel: 'LUCEM · PAAR matched to invoice', num: '09', title: 'Discharged', place: 'Apapa Port · Lagos', status: 6, status2: [7, 0.6], doc: 'PAAR issued · duties paid · released',
    draw(lt, X, T, role) {
      ground(X); skylineLagos(X);
      stroke(C.line, 1.2); L(X + 780, GROUND, X + 780, GROUND + 40); waves(X - 300, GROUND + 40, T, 4);
      // ship on left (bow to right), truck on right
      if (role !== 'next') { ctx.save(); ctx.beginPath(); ctx.rect(X - 400, 0, 1180, VH); ctx.clip(); ship(X + 100, GROUND + 30, T, true, false); ctx.restore(); }
      const lift = seg(lt, 0.05, 0.6);
      const xShip = X + 100 + 130 + 4 * 52 - 125, xTruck = X + 980;
      const yShip = GROUND + 30 - 60 - 2 * 34 - 110 - 20, yHigh = GROUND - 320, yTruck = GROUND - 26 - 110 - 20;
      let sx, sy, hold = lift < 1 && role !== 'next';
      if (lift < .25) { sx = xShip; sy = lerp(yShip, yHigh, ease(lift / .25)); }
      else if (lift < .7) { sx = lerp(xShip, xTruck, ease((lift - .25) / .45)); sy = yHigh; }
      else { sx = xTruck; sy = lerp(yHigh, yTruck, ease((lift - .7) / .3)); }
      const tx = lerp(xTruck, X + 1480, Math.pow(seg(lt, 0.78, 1), 1.6)); // ends where scene 10's truck starts
      if (role !== 'prev') truck(lift >= 1 ? tx : xTruck, GROUND, T, lift >= 1 ? 'container' : 'none');
      crane(X + 600, GROUND, sx, sy, hold);
      text('LAGOS · NIGERIA', X + 240, 160 + TS, C.white, '600 34px "JetBrains Mono", monospace');
      // customs stamp
      const s = seg(lt, 0.6, 0.7);
      if (s > 0) {
        ctx.save(); ctx.translate(X + 800, Math.max(250, 210 + TS)); ctx.rotate(-0.12); ctx.scale(2 - s, 2 - s); ctx.globalAlpha = s;
        stroke(C.red, 3, 18); ctx.strokeRect(-150, -46, 300, 92);
        text('CUSTOMS CLEARED', 0, -6, C.red, '700 26px "JetBrains Mono", monospace', 'center');
        text('NCS · PAAR · CRFFN AGENT', 0, 26, C.red, '600 13px "JetBrains Mono", monospace', 'center');
        ctx.restore(); ctx.globalAlpha = 1;
      }
    } });

  scene({ id: 'bridge', dur: 2.2, num: '10', title: 'Across the lagoon', place: 'Apapa → Third Mainland → MMIA', status: 8, doc: 'Escort + tracker · ETA 1h 40m',
    draw(lt, X, T, role) {
      // bridge deck + piers over lagoon
      const deck = GROUND;
      stroke(C.line, 1.4); L(X - 200, deck, X + SW + 200, deck); L(X - 200, deck + 16, X + SW + 200, deck + 16);
      for (let i = 0; i < 14; i++) { const px = X - 100 + i * 140; stroke(C.dim, 1.2); L(px, deck + 16, px, deck + 120); L(px + 20, deck + 16, px + 20, deck + 120); }
      stroke(C.faint, 1); for (let i = 0; i < 90; i++) { const px = X - 200 + i * 22; L(px, deck - 26, px, deck); } L(X - 200, deck - 26, X + SW + 200, deck - 26);
      waves(X, deck + 120, T, 5);
      skylineLagos(X + 200);
      // danfo bus (yellow is the Lagos signature)
      const dx = lerp(X + 1500, X - 200, lt);
      box(dx, deck - 10, 20, 150, 60, 50, '#ffcf3d', 1.3);
      text('DANFO', dx + 40, deck - 34, '#ffcf3d', '600 11px "JetBrains Mono", monospace');
      [dx + 30, dx + 120].forEach(wx => { const p = P(wx, deck - 8, 20); wheel(p[0], p[1], 10, -T * 6, '#ffcf3d'); });
      const tx = X - 120 + 1300 * herm(lt, 2.46, 0);            // enters at scene 09's exit speed, parks at MMIA
      if (!role) truck(tx, deck, T, 'container');
      text('THIRD MAINLAND BRIDGE · 11.8 km', X + 240, 200 + TS, C.white, '600 28px "JetBrains Mono", monospace');
    } });

  scene({ id: 'mmia', dur: 2.5, scan: [0.15, 0.68], scanLabel: 'LUCEM · air cut-off confirmed', num: '11', title: 'Airside', place: 'MMIA Cargo Terminal · Ikeja', status: 8, doc: 'MAWB 083-4471 2290 · NAHCO',
    draw(lt, X, T, role) {
      ground(X);
      if (role !== 'next') truck(X - 420, GROUND, T, 'container'); // parked where scene 10 left it
      // control tower
      stroke(C.faint, 1.3); L(X + 220, GROUND, X + 240, GROUND - 330); L(X + 300, GROUND, X + 280, GROUND - 330);
      poly([[X + 200, GROUND - 330], [X + 320, GROUND - 330], [X + 340, GROUND - 390], [X + 180, GROUND - 390]], true); ctx.stroke();
      text('LOS', X + 238, GROUND - 350, C.dim, '600 13px "JetBrains Mono", monospace');
      const pdx = 620 * herm(seg(lt, 0.86, 1), 0, 0.27);       // taxis out to where scene 12 takes off
      if (role !== 'prev') plane(X + 1180 + pdx, GROUND - 120, T, 0, 1.25, { aft: seg(lt, 0, 0.08) * (1 - seg(lt, 0.8, 0.86)) }); // aft door: world X+970..X+1030
      // belt loader up to cargo door
      const b0 = [X + 720, GROUND - 40], b1 = [X + 985, GROUND - 96];
      stroke(C.line, 1.6); L(b0[0], b0[1], b1[0], b1[1]); L(b0[0], b0[1] + 12, b1[0], b1[1] + 12);
      for (let i = 0; i < 16; i++) { const k = fract(i / 16 + T * 0.4); stroke(C.faint, 1); L(lerp(b0[0], b1[0], k), lerp(b0[1], b1[1], k), lerp(b0[0], b1[0], k), lerp(b0[1], b1[1], k) + 12); }
      box(X + 700, GROUND, 10, 270, 40, 50, C.line, 1.2);
      // crate path: dolly → belt → door
      const k1 = seg(lt, 0, 0.3), k2 = seg(lt, 0.3, 0.8);
      let cx, cy;
      if (k2 <= 0) { cx = lerp(X + 120, b0[0] - 30, ease(k1)); cy = GROUND; box(cx - 30, GROUND, 20, 110, 16, 60, C.dim, 1); }
      else { cx = lerp(b0[0], b1[0], k2) - 10; cy = lerp(b0[1], b1[1], k2); }
      if (lt < 0.86) crate(cx, cy - (k2 > 0 ? 0 : 16), 20, 40);
      if (lt > 0.4 && lt < 0.85) tag('ULD-ready · 312 kg · DG: none', cx + 50, cy - 60, C.red);
    } });

  scene({ id: 'flight', dur: 2.5, num: '12', title: 'Wheels up', place: 'LOS → ABV · 1h 05m', status: 8, doc: 'Flight KW 418 · Lagos → Abuja',
    draw(lt, X, T, role) {
      // clouds parallax
      for (let i = 0; i < 9; i++) {
        const cx = X + ((i * 260 - T * 160 * (1 + (i % 3) * .5)) % 2000 + 2000) % 2000 - 200, cy = 180 + (i * 97) % 380;
        stroke(C.faint, 1.2); ctx.beginPath(); ctx.arc(cx, cy, 34, Math.PI, 0); ctx.arc(cx + 50, cy - 10, 44, Math.PI, 0); ctx.arc(cx + 104, cy, 30, Math.PI, 0); ctx.lineTo(cx - 34, cy); ctx.stroke();
      }
      const climb = seg(lt, 0, 0.35), desc = seg(lt, 0.7, 1);
      const alt = clamp(GROUND - 120 - (200 + TS), 120, 280); // stay below the nav
      const px = X + 200 + 1760 * herm(lt, 0.68, 0), py = GROUND - 120 - easeOut(climb) * alt + ease(desc) * alt; // rolls to a stop at ABV's stand
      const sc = 0.9 + 0.35 * (1 - ease(climb)) + 0.35 * ease(desc); // full size on the ground, smaller in the air
      const ang = -0.22 * Math.sin(climb * Math.PI) + 0.16 * Math.sin(desc * Math.PI);
      stroke(C.dim, 1); L(X - 200, GROUND, X + SW + 200, GROUND);
      if (!role) plane(px, py, T, ang, sc);
      routeMap(X, lt, [[0.18, 0.78], [0.35, 0.55], [0.58, 0.3]], [['LAGOS', [0.18, 0.78]], ['ABUJA', [0.58, 0.3]]], 'NIGERIA · DOMESTIC AIR');
      text(`FL${String(Math.round(Math.sin(lt * Math.PI) * 280)).padStart(3, '0')}`, X + 240, 190 + TS, C.white, '600 34px "JetBrains Mono", monospace');
    } });

  scene({ id: 'abv', dur: 2, num: '13', title: 'Touchdown', place: 'Nnamdi Azikiwe Intl · Abuja', status: 8, doc: 'Collected ABV cargo · 11:52 WAT',
    draw(lt, X, T, role) {
      ground(X);
      // forward cargo door (world X+545..X+609) swings open on stand; the belt loader's top sits at its sill
      if (role !== 'next') plane(X + 360, GROUND - 120, T, 0, 1.25, { fwd: seg(lt, 0, 0.06) * (1 - seg(lt, 0.5, 0.6)) });
      const b0 = [X + 594, GROUND - 96], b1 = [X + 866, GROUND - 40], CO = 40; // crate sits CO left of the belt line
      stroke(C.line, 1.6); L(b0[0], b0[1], b1[0], b1[1]); L(b0[0], b0[1] + 12, b1[0], b1[1] + 12);
      for (let i = 0; i < 14; i++) { const kk = fract(i / 14 - T * 0.4); stroke(C.faint, 1); L(lerp(b0[0], b1[0], kk), lerp(b0[1], b1[1], kk), lerp(b0[0], b1[0], kk), lerp(b0[1], b1[1], kk) + 12); }
      box(X + 606, GROUND, 10, 260, 40, 50, C.line, 1.2);  // belt loader base, as at MMIA
      const k = seg(lt, 0.05, 0.38), k2 = seg(lt, 0.38, 0.58);
      // loaded, the van pulls away during the cut and is already driving when scene 14 opens
      const vx = X + 1000 + 1000 * herm(seg(lt, 0.62, 1), 0, 0.684);
      if (role !== 'prev') van(vx, GROUND, T);
      if (k2 <= 0) { if (role !== 'next') { const cx = lerp(b0[0], b1[0], k) - CO, cy = lerp(b0[1], b1[1], k); crate(cx, cy, 20, 40); } } // unloaded once the plane is on stand
      else if (k2 < 1) { const cx = lerp(b1[0] - CO, vx + 40, ease(k2)), cy = lerp(b1[1], GROUND - 40, ease(k2)) - Math.sin(k2 * Math.PI) * 60; crate(cx, cy, 20, 40); }
      text('ABUJA · FCT', X + 1050, 200, C.white, '600 34px "JetBrains Mono", monospace');
    } });

  scene({ id: 'lastmile', dur: 2.8, scan: [0.3, 0.72], scanLabel: 'LUCEM · live ETA shared with client', num: '14', title: 'Last mile', place: 'Airport Road → Central Business District', status: 9, doc: 'Driver ETA 38 min · live link sent',
    draw(lt, X, T, role) {
      ground(X); abuja(X + 100);
      // office tower at right
      const ox = X + 1240;
      box(ox, GROUND, 40, 200, 420, 120, C.line, 1.3);
      for (let r = 0; r < 12; r++) for (let c = 0; c < 4; c++) { const p = P(ox + 18 + c * 46, GROUND - 30 - r * 32, 40); stroke(C.faint, 1); ctx.strokeRect(p[0], p[1] - 18, 30, 18); }
      text('CLIENT SITE', ox + 30, GROUND - 440, C.line, '600 13px "JetBrains Mono", monospace');
      const vx = X + 400 + 610 * herm(seg(lt, 0, 0.58), 2.39, 0);  // carries on from scene 13 at the same speed
      if (role !== 'next') van(vx, GROUND, T);
      // handed over, then the crate stays put on screen while the camera moves on to scene 15
      const k = seg(lt, 0.6, 0.72), g = ease(seg(lt, 1 - TR / 2.8, 1)), xo = HO.mon.out;
      if (k > 0 && role !== 'prev') {
        let cx = lerp(vx + 120, ox + 70, ease(k)), z = 40, sz = 40;
        if (g > 0 && xo) { cx = lerp(ox + 70, xo.wcx + 450 * xo.k, g); z = lerp(40, 30 * xo.k, g); sz = lerp(40, 46 * xo.k, g); }
        crate(cx, GROUND, z, sz);
      }
      if (lt > 0.72) tag('HANDED OVER · Head of Projects', P(ox + 110, GROUND - 40, 40)[0], P(ox + 110, GROUND - 40, 40)[1], '#3ddc84');
    } });

  scene({ id: 'done', dur: 2.8, num: '15', title: 'Delivered', place: 'Client site · Abuja', status: 10, doc: 'POD signed · Invoice INV 3107 INVERTER closed',
    draw(lt, X, T, role) { ground(X); ctx.save(); fitMonitor(X, lt, 'out', 40, role); if (role !== 'next') { crate(X + 1330, GROUND, 30, 46); text('40/40 ✓', X + 1326, GROUND + 40, '#3ddc84', '600 16px "JetBrains Mono", monospace'); } ctx.restore(); } });

  // timeline
  let acc = 0; S.forEach((s, i) => { s.start = acc; acc += s.dur; s.X = i * SW; });
  const FWD = acc, HOLD = 0.4, REW = 2.8, REST = 0.3, TOTAL = FWD + HOLD + REW + REST;
  // Rewind runs at an even speed (short ramp in, short brake) so it travels all the way
  // back to the opening frame, rests there a beat, then the hero plays forward again.
  const RA = 0.12, RD = 0.1, RV = 1 / (1 - RA / 2 - RD / 2);
  const rewPos = k => (k < RA ? RV * k * k / (2 * RA) : k < 1 - RD ? RV * (RA / 2 + k - RA) : 1 - RV * (1 - k) * (1 - k) / (2 * RD));
  // The progress bar sits under the stage labels and crosses each label's column
  // while that stage's scenes play (time is mapped piecewise, stage by stage).
  const statusAt = (s, lt) => (s.status2 && lt >= s.status2[1] ? s.status2[0] : s.status);
  const NST = 11, segA = new Array(NST).fill(Infinity), segB = new Array(NST).fill(-Infinity);
  S.forEach(s => {
    const cut = s.status2 ? s.start + s.dur * s.status2[1] : s.start + s.dur;
    [[s.status, s.start, cut], s.status2 ? [s.status2[0], cut, s.start + s.dur] : null].forEach(p => {
      if (!p) return; segA[p[0]] = Math.min(segA[p[0]], p[1]); segB[p[0]] = Math.max(segB[p[0]], p[2]);
    });
  });
  function barPos(t) {
    for (let k = 0; k < NST; k++) if (segB[k] > -Infinity && (t < segB[k] || k === NST - 1)) return (k + clamp((t - segA[k]) / (segB[k] - segA[k]))) / NST;
    return 1;
  }

  // ---- starfield / grid --------------------------------------------------
  const stars = Array.from({ length: 220 }, () => [Math.random() * 1, Math.random() * 1, Math.random() * 1.4 + .3, Math.random()]);

  // ---- render ------------------------------------------------------------
  function sceneAt(t) { for (let i = S.length - 1; i >= 0; i--) if (t >= S[i].start) return i; return 0; }

  function render(T, wall, rewinding, rk) {
    focus = null;
    const t = clamp(T, 0, FWD - 0.0001);
    const i = sceneAt(t), s = S[i], lt = (t - s.start) / s.dur;
    // camera
    let camX = s.X + SW / 2;
    const inTr = i < S.length - 1 && t > s.start + s.dur - TR;
    let trK = 0;
    if (inTr) { trK = ease((t - (s.start + s.dur - TR)) / TR); camX = lerp(s.X + SW / 2, S[i + 1].X + SW / 2, trK); }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, cw, ch);

    // stars (screen space, parallax)
    for (const st of stars) {
      const x = ((st[0] * cw * 1.5 - camX * 0.04 * st[2] * scale) % (cw * 1.5) + cw * 1.5) % (cw * 1.5) - cw * .25;
      ctx.fillStyle = `rgba(160,180,255,${0.15 + 0.35 * st[3]})`; ctx.fillRect(x, st[1] * ch * 0.75, st[2], st[2]);
    }

    const oy = ch / 2 - (VH / 2) * scale + (cw < 700 ? -60 : -80); oyNow = oy; TS = Math.max(0, (112 - oy) / scale - 126); // push top-left captions below the nav
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (cw / 2 - camX * scale), dpr * oy);

    // perspective floor grid
    ctx.shadowBlur = 0;
    const left = camX - cw / scale / 2 - 100, right = camX + cw / scale / 2 + 100;
    stroke('rgba(90,120,220,0.07)', 1);
    for (let gx = Math.floor(left / 80) * 80; gx < right; gx += 80) L(gx, GROUND, camX + (gx - camX) * 1.8, VH + 400);
    for (let k = 1; k < 8; k++) { const y = GROUND + k * k * 6; L(left, y, right, y); }

    const draw = (idx, l, role) => { ctx.save(); S[idx].draw(l, S[idx].X, wall, role); ctx.restore(); };
    if (inTr) draw(i + 1, 0, 'next');
    if (i > 0 && t - s.start < 0.05) draw(i - 1, 1, 'prev');
    draw(i, lt);

    // motion streaks during transitions
    if (inTr) {
      const v = Math.sin(trK * Math.PI);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = `rgba(170,190,255,${0.25 * v})`; ctx.lineWidth = 1; ctx.shadowBlur = 0;
      for (let k = 0; k < 40; k++) { const y = (k * 137.5) % ch, x = (k * 311) % cw; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 220 * v, y); ctx.stroke(); }
    }

    // vignette
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.3, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);

    if (rewinding) rewindFX(rk, wall);
    return { i, lt, s };
  }

  function scanCone(ex, ey, fx, fy, a, label, w) {
    const ctx = sctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ang = Math.atan2(fy - ey, fx - ex), d = Math.hypot(fx - ex, fy - ey), sp = 0.07;
    const g = ctx.createLinearGradient(ex, ey, fx, fy);
    g.addColorStop(0, `rgba(255,59,59,${0.32 * a})`); g.addColorStop(1, `rgba(255,59,59,${0.06 * a})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey);
    ctx.lineTo(ex + Math.cos(ang - sp) * d, ey + Math.sin(ang - sp) * d);
    ctx.lineTo(ex + Math.cos(ang + sp) * d, ey + Math.sin(ang + sp) * d); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(255,59,59,${0.55 * a})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(ang - sp) * d, ey + Math.sin(ang - sp) * d);
    ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(ang + sp) * d, ey + Math.sin(ang + sp) * d); ctx.stroke();
    // target reticle
    const r = Math.max(22, d * sp * 1.05), spin = w * 1.5;
    ctx.strokeStyle = `rgba(255,59,59,${0.9 * a})`; ctx.lineWidth = 1.4; ctx.shadowColor = '#ff3b3b'; ctx.shadowBlur = 10;
    for (let q = 0; q < 4; q++) { const s0 = spin + q * Math.PI / 2; ctx.beginPath(); ctx.arc(fx, fy, r, s0, s0 + 0.9); ctx.stroke(); }
    ctx.shadowBlur = 0;
    // sweep line inside the cone
    const sw = (w * 1.2) % 1;
    ctx.strokeStyle = `rgba(255,140,140,${0.5 * a})`; ctx.beginPath();
    const px = ex + Math.cos(ang) * d * sw, py = ey + Math.sin(ang) * d * sw, hw = d * sw * Math.tan(sp);
    ctx.moveTo(px - Math.sin(ang) * hw, py + Math.cos(ang) * hw); ctx.lineTo(px + Math.sin(ang) * hw, py - Math.cos(ang) * hw); ctx.stroke();
    if (label) {
      ctx.font = '600 12px "JetBrains Mono", monospace'; const tw = ctx.measureText(label).width;
      const lx = Math.min(cw - tw - 24, Math.max(12, fx - tw / 2)), ly = fy + r + 26;
      ctx.globalAlpha = a; ctx.fillStyle = 'rgba(4,7,15,0.85)'; ctx.fillRect(lx - 8, ly - 15, tw + 16, 22);
      ctx.strokeStyle = 'rgba(255,59,59,0.7)'; ctx.strokeRect(lx - 8, ly - 15, tw + 16, 22);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(label, lx, ly); ctx.globalAlpha = 1;
    }
  }

  function rewindFX(k, wall) {
    // scanlines, tracking bar, chroma tint, jitter
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < ch; y += 3) ctx.fillRect(0, y, cw, 1);
    const by = ((wall * 900) % (ch + 120)) - 60;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, by, cw, 40);
    ctx.fillStyle = 'rgba(255,40,40,0.06)'; ctx.fillRect(0, 0, cw, ch);
    for (let n = 0; n < 6; n++) { const y = Math.random() * ch; ctx.drawImage(canvas, 0, y * dpr, cw * dpr, 6 * dpr, (Math.random() - .5) * 40, y, cw, 6); }
  }

  // ---- HUD wiring ----------------------------------------------------------
  const hud = {
    num: document.getElementById('hud-num'), title: document.getElementById('hud-title'),
    place: document.getElementById('hud-place'), doc: document.getElementById('hud-doc'),
    tc: document.getElementById('hud-tc'), bar: document.getElementById('hud-bar'),
    rew: document.getElementById('hud-rew'), rail: document.querySelectorAll('#hud-rail li'),
    play: document.getElementById('hud-play'), chapters: document.getElementById('hud-chapters'),
  };
  if (hud.chapters) {
    S.forEach((s, idx) => {
      const b = document.createElement('button'); b.style.left = (barPos(s.start) * 100) + '%';
      b.title = `${s.num} ${s.title}`; b.setAttribute('aria-label', `Jump to ${s.num} ${s.title}`);
      b.addEventListener('click', () => { clock = s.start + 0.01; if (!playing) togglePlay(); });
      hud.chapters.appendChild(b);
    });
  }
  let lastI = -1, lastSt = -1;
  function updateHUD(i, T, rewinding) {
    const s = S[i], st = statusAt(s, (clamp(T, 0, FWD - 0.0001) - s.start) / s.dur);
    if (st !== lastSt) { lastSt = st; hud.rail.forEach((li, k) => { li.classList.toggle('on', k <= st); li.classList.toggle('now', k === st); }); }
    if (i !== lastI) {
      lastI = i;
      hud.num && (hud.num.textContent = `${s.num} / ${S.length}`);
      hud.title && (hud.title.textContent = s.title);
      hud.place && (hud.place.textContent = s.place);
      hud.doc && (hud.doc.textContent = s.doc);
      [hud.title, hud.place, hud.doc].forEach(el => { if (!el) return; el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); });
    }
    const tt = clamp(T, 0, FWD), m = Math.floor(tt / 60), sec = Math.floor(tt % 60), fr = Math.floor((tt % 1) * 24);
    hud.tc && (hud.tc.textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}:${String(fr).padStart(2, '0')}`);
    hud.bar && (hud.bar.style.transform = `scaleX(${barPos(tt)})`);
    hud.rew && hud.rew.classList.toggle('show', rewinding);
    document.body.classList.toggle('rewinding', rewinding);
    document.body.classList.toggle('copy-off', rewinding || T > (heroLayout.narrow ? S[0].dur * 0.34 : S[0].dur - 0.4));
  }

  // ---- hero Lucem eye: the same eye as the Lucem section, drawn on the overlay.
  // It follows whatever is red on screen, and scan cones leave from its pupil.
  let eyeC = null; const eyeEl = document.querySelector('.hero-eye'), chipsEl = document.querySelector('.hud-chips');
  function measureEye() {
    chipsBottom = 0;
    if (chipsEl) { const cb = canvas.getBoundingClientRect(), r = chipsEl.getBoundingClientRect(); if (r.height) { chipsBottom = r.bottom - cb.top; chipsRight = r.right - cb.left; } }
    if (!eyeEl || getComputedStyle(eyeEl.closest('.hud-lucem')).display === 'none') { eyeC = null; return; }
    const cb = canvas.getBoundingClientRect(), e = eyeEl.getBoundingClientRect();
    eyeC = [e.left + e.width / 2 - cb.left, e.top + e.height / 2 - cb.top];
  }
  let gx = 0, gy = 0, blink = 0, nextBlink = 3;
  const RED = '#ff3b3b', LN = a => `rgba(207,216,255,${a})`;
  function drawEye(w, dt, cone) {
    if (!sctx) return;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0); sctx.clearRect(0, 0, cw, ch);
    if (!eyeC) return null;
    let tx, ty;
    if (focus) { tx = clamp((focus[0] - eyeC[0]) / (cw * 0.45), -1, 1); ty = clamp((focus[1] - eyeC[1]) / (ch * 0.6), -1, 1); }
    else { tx = Math.sin(w * 0.8) * 0.9; ty = Math.sin(w * 0.37) * 0.3; }
    gx += (tx - gx) * 0.14; gy += (ty - gy) * 0.14;
    nextBlink -= dt; if (nextBlink <= 0) { blink += dt * 7; if (blink >= 2) { blink = 0; nextBlink = 3 + Math.random() * 4; } }
    const op = parseFloat(getComputedStyle(chipsEl).opacity) || 0;
    if (op < 0.02) return null;
    const ctx = sctx, cx = eyeC[0], cy = eyeC[1], ew = 30, open = blink === 0 ? 1 : Math.abs(1 - blink), eh = 10 * open, R = 8.5;
    const ex = cx + gx * 15, ey = cy + gy * 3;
    if (cone) cone(ex, ey, op);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = op; ctx.save();
    ctx.beginPath(); ctx.moveTo(cx - ew, cy);
    ctx.bezierCurveTo(cx - ew * .4, cy - eh * 1.3, cx + ew * .4, cy - eh * 1.3, cx + ew, cy);
    ctx.bezierCurveTo(cx + ew * .4, cy + eh * 1.3, cx - ew * .4, cy + eh * 1.3, cx - ew, cy); ctx.closePath();
    ctx.fillStyle = '#04070f'; ctx.fill();
    ctx.strokeStyle = LN(0.9); ctx.lineWidth = 1.2; ctx.shadowColor = LN(0.6); ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.clip();
    for (let i = 0; i < 40; i++) { const a = w * 0.3 + i / 40 * Math.PI * 2; ctx.strokeStyle = i % 8 === 0 ? RED : LN(0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * R * .62, ey + Math.sin(a) * R * .62); ctx.lineTo(ex + Math.cos(a) * R, ey + Math.sin(a) * R); ctx.stroke(); }
    const pg = ctx.createRadialGradient(ex, ey, 0, ex, ey, R * .5);
    pg.addColorStop(0, '#ff6a6a'); pg.addColorStop(.45, '#D42B2B'); pg.addColorStop(1, '#2a0406');
    ctx.fillStyle = pg; ctx.shadowColor = RED; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(ex, ey, R * .5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(ex - 1.6, ey - 1.6, 1, 0, 7); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
    return [ex, ey, op];
  }
  if (document.fonts) document.fonts.ready.then(() => { measureCopy(); measureEye(); });

  // ---- clock -------------------------------------------------------------
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let clock = 0, playing = true, last = performance.now(), wall = 0, visible = true;
  function togglePlay() {
    playing = !playing;
    if (hud.play) { hud.play.setAttribute('aria-pressed', String(!playing)); hud.play.textContent = playing ? 'Pause' : 'Play'; }
  }
  hud.play && hud.play.addEventListener('click', togglePlay);
  const replay = document.getElementById('hud-replay');
  replay && replay.addEventListener('click', () => { clock = 0; if (!playing) togglePlay(); });
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(canvas);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (playing && visible) { clock += dt; wall += dt; }
    if (clock >= TOTAL) clock = 0;
    let T, rewinding = false, rk = 0;
    if (clock < FWD) T = clock;
    else if (clock < FWD + HOLD) T = FWD - 0.001;
    else if (clock < FWD + HOLD + REW) { rewinding = true; rk = (clock - FWD - HOLD) / REW; T = (FWD - 0.001) * (1 - rewPos(rk)); }
    else T = 0;
    if (visible) {
      const { i, lt, s } = render(T, rewinding ? wall * -3 : wall, rewinding, rk);
      updateHUD(i, T, rewinding);
      drawEye(wall, dt, (ex, ey, op) => {
        if (!s.scan || !focus || rewinding) return;
        const a = Math.min(seg(lt, s.scan[0], s.scan[0] + 0.12), 1 - seg(lt, s.scan[1] - 0.1, s.scan[1])) * op;
        if (a > 0) scanCone(ex, ey, focus[0], focus[1], a, s.scanLabel, wall);
      });
    }
  }
  resize();
  requestAnimationFrame(frame);
  window.__journey = { S, FWD, TOTAL, seek: v => { clock = v; } };
})();
