#!/usr/bin/env node
// Usage: node validate.js <model.json> [index.json]
// Exits 0 when the model is valid; prints every problem otherwise.
const fs = require("fs");
const E = require("./engine.js");

function validate(m, index) {
  const err = [], warn = [];
  const need = (c, msg) => { if (!c) err.push(msg); };
  need(m && typeof m === "object", "model is not an object");
  if (!m || typeof m !== "object") return { err, warn };
  need(m.schema === "dailyfold/model@1", 'schema must be "dailyfold/model@1"');
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id || ""), "id must be a lowercase-hyphen slug");
  need(/^\d{4}-\d{2}-\d{2}$/.test(m.date || ""), "date must be YYYY-MM-DD");
  need(typeof m.title === "string" && m.title.length >= 3 && m.title.length <= 40, "title 3-40 chars");
  need(typeof m.summary === "string" && m.summary.length >= 30 && m.summary.length <= 220, "summary 30-220 chars");
  need(["Animals", "Flowers", "Boxes", "Vehicles", "Shapes", "Decor"].includes(m.category), "category not in the allowed list");
  need(["Easy", "Intermediate", "Advanced"].includes(m.difficulty), "difficulty must be Easy | Intermediate | Advanced");
  need(Number.isInteger(m.minutes) && m.minutes >= 1 && m.minutes <= 90, "minutes must be an integer 1-90");
  const p = m.paper || {};
  need(/^#[0-9a-fA-F]{6}$/.test(p.front || "") && /^#[0-9a-fA-F]{6}$/.test(p.back || ""), "paper.front/back must be #rrggbb");
  need(typeof p.frontName === "string" && typeof p.backName === "string", "paper.frontName/backName required");
  need(Array.isArray(p.shape) && p.shape.length >= 3, "paper.shape needs 3+ points");
  if (Array.isArray(p.shape) && E.area(p.shape.map(c => ({ x: c[0], y: c[1] }))) <= 0) err.push("paper.shape must be counter-clockwise");
  need(Array.isArray(m.steps) && m.steps.length >= 3 && m.steps.length <= 24, "steps: 3-24 required");
  if (m.decals !== undefined) need(Array.isArray(m.decals) && m.decals.every(d => Array.isArray(d) && d.length === 4 && d.every(Number.isFinite)), "decals: [[x,y,rx,ry],...]");
  if (err.length) return { err, warn };

  const types = ["fold", "crease", "turn", "decal"];
  m.steps.forEach((s, i) => {
    const at = `steps[${i}]`;
    if (!types.includes(s.type)) err.push(`${at}.type must be one of ${types.join(", ")}`);
    if (!s.title || s.title.length > 40) err.push(`${at}.title required (<= 40 chars)`);
    if (!s.text || s.text.length < 20 || s.text.length > 260) err.push(`${at}.text 20-260 chars`);
    if (s.type === "fold" || s.type === "crease") {
      const ok = Array.isArray(s.line) && s.line.length === 2 && s.line.flat().every(Number.isFinite) && Array.isArray(s.move) && s.move.every(Number.isFinite);
      if (!ok) { err.push(`${at} needs line [[x,y],[x,y]] and move [x,y]`); return; }
      if (Math.hypot(s.line[1][0] - s.line[0][0], s.line[1][1] - s.line[0][1]) < 1e-3) err.push(`${at}.line points are identical`);
      if (s.dir && !["valley", "mountain"].includes(s.dir)) err.push(`${at}.dir must be valley | mountain`);
    }
  });
  if (m.steps.filter(s => s.type === "decal").length > 1) err.push("at most one decal step");
  if (err.length) return { err, warn };

  let B;
  try { B = E.build(m); } catch (e) { err.push("fold engine failed: " + e.message); return { err, warn }; }
  B.plans.forEach((pl, i) => {
    const st = pl.st, at = `steps[${i}] "${st.title}"`;
    if (st.type === "fold" || st.type === "crease") {
      const s = (st.move[0] - pl.a.x) * 0 + ((pl.b.x - pl.a.x) * (st.move[1] - pl.a.y) - (pl.b.y - pl.a.y) * (st.move[0] - pl.a.x));
      if (Math.abs(s) < 1e-6) err.push(`${at}: move point lies on the fold line`);
      const mv = pl.parts.filter(q => q.mv), sv = pl.parts.filter(q => !q.mv);
      if (!mv.length) err.push(`${at}: nothing moves; the fold line misses the paper or move is on the wrong side`);
      if (!sv.length) err.push(`${at}: the whole model moves; use a "turn" step instead`);
      const mvA = mv.reduce((a, q) => a + Math.abs(E.area(q.p)), 0);
      if (mv.length && mvA < 0.004) warn.push(`${at}: moving flap is tiny (${mvA.toFixed(4)})`);
    }
  });
  const initA = Math.abs(E.area(m.paper.shape.map(c => ({ x: c[0], y: c[1] }))));
  const fin = B.final;
  const finA = fin.faces.reduce((a, f) => a + Math.abs(E.area(f.p)), 0);
  if (Math.abs(finA - initA) > 1e-4) err.push(`paper area not conserved (${initA.toFixed(4)} -> ${finA.toFixed(4)})`);
  const layers = Math.max(...fin.faces.map(f => f.L)) + 1;
  if (layers > 40) err.push(`too many layers (${layers}); simplify`);
  for (let i = 0; i < m.steps.length; i++) for (const t of [0.25, 0.5, 0.75, 1]) {
    const fr = E.frame(B, i, t);
    if (fr.polys.some(pp => pp.some(q => q.some(v => !Number.isFinite(v))))) { err.push(`steps[${i}]: animation produced invalid numbers`); break; }
  }
  const bb = E.bbox(fin.faces);
  const ib = E.bbox([{ p: m.paper.shape.map(c => ({ x: c[0], y: c[1] })) }]);
  if ((bb.x1 - bb.x0) * (bb.y1 - bb.y0) > (ib.x1 - ib.x0) * (ib.y1 - ib.y0) * 1.0001) warn.push("final model is not smaller than the sheet; check the folds");
  if (m.decals && !m.steps.some(s => s.type === "decal")) warn.push("decals given but no decal step");
  if (index && Array.isArray(index.models)) {
    if (index.models.some(x => x.id === m.id)) err.push(`id "${m.id}" already exists in index.json`);
    if (index.models.some(x => (x.title || "").toLowerCase() === m.title.toLowerCase())) err.push(`title "${m.title}" already used`);
  }
  return { err, warn, stats: { steps: m.steps.length, faces: fin.faces.length, layers, finalSize: [+(bb.x1 - bb.x0).toFixed(3), +(bb.y1 - bb.y0).toFixed(3)] } };
}

if (require.main === module) {
  const m = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const idx = process.argv[3] && fs.existsSync(process.argv[3]) ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : null;
  const r = validate(m, idx);
  r.warn.forEach(w => console.log("WARN  " + w));
  r.err.forEach(e => console.log("ERROR " + e));
  if (r.stats) console.log("stats", JSON.stringify(r.stats));
  console.log(r.err.length ? "INVALID" : "VALID");
  process.exit(r.err.length ? 1 : 0);
}
module.exports = validate;
