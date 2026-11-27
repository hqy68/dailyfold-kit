// Fold engine: turns a fold program (from the model manifest) into flat states + animation frames.
const FoldEngine = (() => {
  const LZ = 0.014;
  const side = (p, a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const area = ps => { let s = 0; for (let i = 0; i < ps.length; i++) { const p = ps[i], q = ps[(i + 1) % ps.length]; s += p.x * q.y - q.x * p.y; } return s / 2; };
  const lerpP = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, u: p.u + (q.u - p.u) * t, v: p.v + (q.v - p.v) * t });
  function clip(ps, a, b, sg) {
    const out = [];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], q = ps[(i + 1) % ps.length];
      const sp = side(p, a, b) * sg, sq = side(q, a, b) * sg;
      if (sp >= -1e-9) out.push(p);
      if ((sp > 1e-9 && sq < -1e-9) || (sp < -1e-9 && sq > 1e-9)) out.push(lerpP(p, q, sp / (sp - sq)));
    }
    return out.length >= 3 && Math.abs(area(out)) > 1e-7 ? out : null;
  }
  function normalize(faces) {
    const ls = [...new Set(faces.map(f => f.L))].sort((x, y) => x - y);
    faces.forEach(f => (f.L = ls.indexOf(f.L)));
    return faces;
  }
  const P = a => ({ x: a[0], y: a[1] });
  function split(state, st) {
    const a = P(st.line[0]), b = P(st.line[1]), m = P(st.move);
    const sg = Math.sign(side(m, a, b));
    const parts = [];
    for (const f of state.faces) {
      const s = f.p.map(p => side(p, a, b) * sg);
      if (s.every(v => v >= -1e-9)) parts.push({ p: f.p, L: f.L, mv: true });
      else if (s.every(v => v <= 1e-9)) parts.push({ p: f.p, L: f.L, mv: false });
      else {
        const A = clip(f.p, a, b, sg), B = clip(f.p, a, b, -sg);
        if (A) parts.push({ p: A, L: f.L, mv: true });
        if (B) parts.push({ p: B, L: f.L, mv: false });
      }
    }
    return { parts, a, b, m };
  }
  function reflect(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
    const fx = a.x + t * dx, fy = a.y + t * dy;
    return { x: 2 * fx - p.x, y: 2 * fy - p.y, u: p.u, v: p.v };
  }
  function bbox(faces) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    faces.forEach(f => f.p.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }));
    return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function build(model) {
    const start = { faces: [{ p: model.paper.shape.map(c => ({ x: c[0], y: c[1], u: c[0], v: c[1] })), L: 0 }], decals: false };
    const states = [start], plans = [];
    let s = start;
    for (const st of model.steps) {
      let plan = { st }, next;
      if (st.type === 'fold' || st.type === 'crease') {
        const sp = split(s, st);
        const mv = sp.parts.filter(p => p.mv), stt = sp.parts.filter(p => !p.mv);
        const la = Math.min(...mv.map(p => p.L)), lb = Math.max(...mv.map(p => p.L));
        const maxS = stt.length ? Math.max(...stt.map(p => p.L)) : la - 1;
        const minS = stt.length ? Math.min(...stt.map(p => p.L)) : lb + 1;
        const valley = st.dir !== 'mountain';
        Object.assign(plan, sp, { valley, axisZ: valley ? Math.max(maxS, lb) + 0.5 : Math.min(minS, la) - 0.5 });
        if (st.type === 'crease') next = { faces: sp.parts.map(p => ({ p: p.p, L: p.L })), decals: s.decals };
        else next = {
          faces: normalize(sp.parts.map(p => p.mv
            ? { p: p.p.map(q => reflect(q, sp.a, sp.b)), L: valley ? maxS + 1 + (lb - p.L) : minS - 1 - (p.L - la) }
            : { p: p.p, L: p.L })), decals: s.decals
        };
      } else if (st.type === 'turn') {
        const bb = bbox(s.faces);
        const maxL = Math.max(...s.faces.map(f => f.L));
        Object.assign(plan, { cx: bb.cx, axisZ: maxL / 2 });
        next = { faces: normalize(s.faces.map(f => ({ p: f.p.map(q => ({ x: 2 * bb.cx - q.x, y: q.y, u: q.u, v: q.v })), L: -f.L }))), decals: s.decals };
      } else {
        next = { faces: s.faces, decals: true };
      }
      plans.push(plan); states.push(next); s = next;
    }
    return { states, plans, final: s };
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function rot(P3, A, d, th) {
    const v = [P3[0] - A[0], P3[1] - A[1], P3[2] - A[2]];
    const c = Math.cos(th), s = Math.sin(th), dv = d[0] * v[0] + d[1] * v[1];
    const cr = [d[1] * v[2], -d[0] * v[2], d[0] * v[1] - d[1] * v[0]];
    return [A[0] + v[0] * c + cr[0] * s + d[0] * dv * (1 - c), A[1] + v[1] * c + cr[1] * s + d[1] * dv * (1 - c), A[2] + v[2] * c + cr[2] * s];
  }
  // Returns {polys:[[x,y,z]...], decal: 0..1, lift}
  function frame(B, i, t) {
    if (i >= B.plans.length || t <= 0) {
      const s = B.states[Math.min(i, B.states.length - 1)];
      return { polys: s.faces.map(f => f.p.map(p => [p.x, p.y, f.L * LZ])), decal: s.decals ? 1 : 0 };
    }
    const pl = B.plans[i], st = pl.st, e = ease(Math.min(1, t));
    const prev = B.states[i];
    if (st.type === 'fold' || st.type === 'crease') {
      const dx = pl.b.x - pl.a.x, dy = pl.b.y - pl.a.y, l = Math.hypot(dx, dy);
      let d = [dx / l, dy / l];
      const rx = pl.m.x - pl.a.x, ry = pl.m.y - pl.a.y, dot = rx * d[0] + ry * d[1];
      const px = rx - dot * d[0], py = ry - dot * d[1];
      const cz = d[0] * py - d[1] * px;
      if ((pl.valley && cz < 0) || (!pl.valley && cz > 0)) d = [-d[0], -d[1]];
      const th = st.type === 'crease' ? Math.PI * 0.93 * (t < .5 ? ease(t * 2) : ease(2 - t * 2)) : Math.PI * e;
      const A = [pl.a.x, pl.a.y, pl.axisZ * LZ];
      if (st.type === 'fold' && t >= 1) return frame(B, i + 1, 0);
      return { polys: pl.parts.map(p => p.p.map(q => { const P3 = [q.x, q.y, p.L * LZ]; return p.mv ? rot(P3, A, d, th) : P3; })), decal: prev.decals ? 1 : 0 };
    }
    if (st.type === 'turn') {
      if (t >= 1) return frame(B, i + 1, 0);
      const A = [pl.cx, 0, pl.axisZ * LZ], lift = Math.sin(Math.PI * e) * 0.55;
      return { polys: prev.faces.map(f => f.p.map(q => { const r = rot([q.x, q.y, f.L * LZ], A, [0, 1], Math.PI * e); r[2] += lift; return r; })), decal: prev.decals ? 1 : 0 };
    }
    return { polys: prev.faces.map(f => f.p.map(p => [p.x, p.y, f.L * LZ])), decal: e };
  }
  return { build, frame, area, bbox, reflect, LZ };
})();
module.exports = FoldEngine;
