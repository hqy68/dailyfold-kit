#!/usr/bin/env node
// Usage: node render.js <model.json> <outdir>
// Writes steps/step-NN.svg, final.svg, thumb.svg and (if sharp is installed) cover.png + thumb.webp
const fs = require("fs"), path = require("path");
const E = require("./engine.js");

function stepSVG(m, B, i, final) {
  const s = B.states[i], pl = B.plans[i], ink = "#10221e", red = "#b8361a";
  const nxt = B.states[Math.min(i + 1, B.states.length - 1)];
  const bb = E.bbox(final ? s.faces : s.faces.concat(nxt.faces));
  const mg = 0.18, x0 = bb.x0 - mg, y0 = -bb.y1 - mg, w = bb.x1 - bb.x0 + 2 * mg, h = bb.y1 - bb.y0 + 2 * mg;
  const pts = p => p.map(q => `${q.x.toFixed(4)},${(-q.y).toFixed(4)}`).join(" ");
  let g = [...s.faces].sort((a, b) => a.L - b.L).map(f =>
    `<polygon points="${pts(f.p)}" fill="${E.area(f.p) > 0 ? m.paper.front : m.paper.back}" stroke="${ink}" stroke-width="0.012" stroke-linejoin="round"/>`).join("");
  if ((s.decals || final) && m.decals) g += m.decals.map(e => `<ellipse cx="${e[0]}" cy="${-e[1]}" rx="${e[2]}" ry="${e[3]}" fill="${ink}"/>`).join("");
  if (!final && pl) {
    const st = pl.st;
    if (st.type === "fold" || st.type === "crease") {
      const a = pl.a, b = pl.b, L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, k = 4;
      g += `<clipPath id="c"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath>`;
      g += `<line x1="${a.x - ux * k}" y1="${-(a.y - uy * k)}" x2="${b.x + ux * k}" y2="${-(b.y + uy * k)}" clip-path="url(#c)" stroke="${ink}" stroke-width="0.02" stroke-dasharray="${st.dir === "mountain" ? "0.07 0.03 0.02 0.03" : "0.07 0.04"}"/>`;
      let cx = 0, cy = 0, n = 0; pl.parts.filter(p => p.mv).forEach(p => p.p.forEach(q => { cx += q.x; cy += q.y; n++; })); cx /= n; cy /= n;
      const r = E.reflect({ x: cx, y: cy }, a, b), mx = (cx + r.x) / 2, my = (cy + r.y) / 2, ox = -(r.y - cy) * 0.35, oy = (r.x - cx) * 0.35;
      g += `<path d="M${cx},${-cy} Q${mx + ox},${-(my + oy)} ${r.x},${-r.y}" fill="none" stroke="${red}" stroke-width="0.03" stroke-linecap="round" marker-end="url(#ar)"/>`;
      if (st.type === "crease") g += `<path d="M${r.x},${-r.y} Q${mx - ox},${-(my - oy)} ${cx},${-cy}" fill="none" stroke="${red}" stroke-width="0.02" stroke-dasharray="0.04 0.03"/>`;
    } else if (st.type === "turn") {
      const c = bb.cx, y = -bb.y1 - 0.02;
      g += `<path d="M${c - 0.5},${y} A0.5 0.22 0 0 1 ${c + 0.5},${y}" fill="none" stroke="${red}" stroke-width="0.03" marker-end="url(#ar)"/>`;
    }
  }
  const label = final ? `${m.title}, finished` : `${m.title}, step ${i + 1}: ${m.steps[i].title}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="800" height="${Math.round(800 * h / w)}" role="img" aria-label="${label.replace(/[<&"]/g, "")}"><defs><marker id="ar" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="${red}"/></marker></defs><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e7dcc6"/>${g}</svg>`;
}

async function render(m, out) {
  const B = E.build(m);
  fs.mkdirSync(path.join(out, "steps"), { recursive: true });
  const files = [];
  m.steps.forEach((s, i) => {
    const f = `steps/step-${String(i + 1).padStart(2, "0")}.svg`;
    fs.writeFileSync(path.join(out, f), stepSVG(m, B, i, false)); files.push(f);
  });
  const fin = stepSVG(m, B, m.steps.length, true);
  fs.writeFileSync(path.join(out, "final.svg"), fin); files.push("final.svg");
  try {
    const sharp = require("sharp");
    const fb = E.bbox(B.final.faces), cw = 1200, ch = 630;
    const inner = fin.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "").replace(/<rect[^>]*fill="#e7dcc6"\/>/, "");
    const mg = 0.35, w = fb.x1 - fb.x0 + 2 * mg, h = fb.y1 - fb.y0 + 2 * mg, sc = Math.min(cw * 0.55 / w, ch / h);
    const cover = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}"><rect width="${cw}" height="${ch}" fill="#0d3a32"/>` +
      Array.from({ length: 76 }, (_, k) => `<path d="M${k * 16} 0V${ch}M0 ${k * 16}H${cw}" stroke="${k % 8 ? "#174c41" : "#2b6a5b"}" stroke-width="${k % 8 ? 1 : 2}"/>`).join("") +
      `<g transform="translate(${cw * 0.68 - (fb.cx) * sc},${ch / 2 + fb.cy * sc}) scale(${sc})">${inner}</g>` +
      `<text x="64" y="${ch / 2 - 10}" font-family="sans-serif" font-weight="700" font-size="64" fill="#f3e9d6">${m.title.replace(/[<&]/g, "")}</text>` +
      `<text x="64" y="${ch / 2 + 44}" font-family="sans-serif" font-size="28" fill="#b9d3c9">${m.difficulty} · ${m.minutes} min · ${m.steps.length} steps</text></svg>`;
    await sharp(Buffer.from(cover)).png().toFile(path.join(out, "cover.png")); files.push("cover.png");
    await sharp(Buffer.from(fin)).resize(480).webp({ quality: 85 }).toFile(path.join(out, "thumb.webp")); files.push("thumb.webp");
  } catch (e) { console.log("note: PNG/WebP skipped (" + e.message.split("\n")[0] + "); SVGs written"); }
  return files;
}

if (require.main === module) {
  const m = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  render(m, process.argv[3] || ".").then(f => console.log("wrote", f.join(", ")));
}
module.exports = { render, stepSVG };
