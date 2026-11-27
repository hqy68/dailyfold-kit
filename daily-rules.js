// Medium-difficulty and no-repeat rules for the daily Drive task.
// library.json = { "models": [ { "id", "title", "subject", "category", "date" }, ... ] } (newest first)
function mediumCheck(m) {
  const e = [], st = m.steps || [];
  if (m.difficulty !== "Intermediate") e.push('difficulty must be "Intermediate"');
  if (st.length < 7 || st.length > 12) e.push(`needs 7-12 steps (has ${st.length})`);
  if (st.filter(s => s.type === "fold" || s.type === "crease").length < 5) e.push("needs at least 5 fold/crease steps");
  if (!st.some(s => s.type === "fold" && s.dir === "mountain")) e.push("needs at least one mountain fold");
  if (!st.some(s => s.type === "turn")) e.push('needs at least one "turn" step');
  if (!(m.minutes >= 8 && m.minutes <= 25)) e.push("minutes must be 8-25 for an intermediate model");
  if (typeof m.subject !== "string" || !m.subject.trim()) e.push('add "subject": one or two lowercase words naming what it depicts');
  return e;
}
const norm = s => String(s || "").toLowerCase().replace(/[^a-z ]/g, " ")
  .replace(/\b(the|a|an|paper|origami|little|tiny|small|big|face|head)\b/g, " ").replace(/(\w{3,})s\b/g, "$1").trim().split(/\s+/).filter(Boolean);
function overlapCheck(m, lib) {
  const e = [], subj = norm(m.subject), title = norm(m.title).join(" ");
  for (const old of (lib && lib.models) || []) {
    const os = norm(old.subject);
    if (subj.length && os.length && (subj.join(" ") === os.join(" ") || subj.some(w => w.length > 3 && os.includes(w)))) {
      e.push(`subject "${m.subject}" repeats an earlier idea: "${old.title}" (${old.subject}, ${old.date}). Pick a clearly different subject.`); break; }
    if (title && title === norm(old.title).join(" ")) { e.push(`title "${m.title}" was already used on ${old.date}`); break; }
    if (old.id === m.id) { e.push(`id "${m.id}" was already used`); break; }
  }
  return e;
}
module.exports = { mediumCheck, overlapCheck };
