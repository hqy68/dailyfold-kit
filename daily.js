#!/usr/bin/env node
// One command for the daily Drive task.
//   node daily.js check  <model.json> <library.json>          -> validate + medium + no-repeat (exit 1 on errors)
//   node daily.js build  <model.json> <library.json> <stamp>  -> check, then write upload/<stamp>_<id>_* files
// build writes: _model.json, _step-NN.svg, _final.svg, _cover.png, _thumb.webp, _3d-instructions.html, _video.mp4
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const validate = require("./validate.js"), { mediumCheck, overlapCheck } = require("./daily-rules.js");
const { render } = require("./render.js"), buildPlayer = require("./build-player.js");
const [cmd, modelPath, libPath, stamp] = process.argv.slice(2);

const model = JSON.parse(fs.readFileSync(modelPath, "utf8"));
const lib = libPath && fs.existsSync(libPath) ? JSON.parse(fs.readFileSync(libPath, "utf8")) : { models: [] };
const v = validate(model, null);
const errs = v.err.length ? v.err : [...mediumCheck(model), ...overlapCheck(model, lib)];
v.warn.forEach(w => console.log("WARN  " + w));
errs.forEach(e => console.log("ERROR " + e));
if (v.stats) console.log("stats", JSON.stringify(v.stats));
if (errs.length) { console.log("INVALID"); process.exit(1); }
console.log("VALID");
if (cmd !== "build") process.exit(0);

(async () => {
  if (!/^\d{8}-\d{6}$/.test(stamp || "")) throw new Error("stamp must be YYYYMMDD-HHMMSS");
  const pre = `${stamp}_${model.id}_`, up = path.resolve("upload"), work = path.resolve("out", model.id);
  fs.rmSync(up, { recursive: true, force: true }); fs.mkdirSync(up, { recursive: true }); fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(up, pre + "model.json"), JSON.stringify(model, null, 1));
  await render(model, work);
  for (const f of fs.readdirSync(path.join(work, "steps"))) fs.copyFileSync(path.join(work, "steps", f), path.join(up, pre + f));
  for (const f of ["final.svg", "cover.png", "thumb.webp"]) if (fs.existsSync(path.join(work, f))) fs.copyFileSync(path.join(work, f), path.join(up, pre + f));
  buildPlayer(path.join(up, pre + "model.json"), path.join(up, pre + "3d-instructions.html"), false);
  const local = buildPlayer(path.join(up, pre + "model.json"), path.join(work, "player-local.html"), true);
  try { execFileSync("python3", [path.join(__dirname, "record.py"), local, path.join(up, pre + "video.mp4")], { stdio: "inherit", timeout: 15 * 60 * 1000 }); }
  catch (e) { console.log("WARN  video not recorded: " + (e.message || e).toString().split("\n")[0]); }
  console.log("\nFILES TO UPLOAD (folder: upload/)");
  for (const f of fs.readdirSync(up).sort()) console.log(`${f}\t${fs.statSync(path.join(up, f)).size}`);
})().catch(e => { console.error("BUILD FAILED: " + e.message); process.exit(1); });
