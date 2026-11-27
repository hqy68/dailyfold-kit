// node build-player.js <model.json> <out.html> [--local]
// Fills player-template.html with the model. --local swaps the three.js CDN for node_modules (offline recording).
const fs = require("fs"), path = require("path");
function buildPlayer(modelPath, outPath, local) {
  const m = fs.readFileSync(modelPath, "utf8");
  JSON.parse(m); // must be valid JSON
  let t = fs.readFileSync(path.join(__dirname, "player-template.html"), "utf8");
  if (t.split("__MODEL_JSON__").length !== 2) throw new Error("template must contain __MODEL_JSON__ exactly once");
  t = t.replace("__MODEL_JSON__", () => m.trim().replace(/<\/script/gi, "<\\/script"));
  if (local) t = t.replace("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
    "file://" + path.join(__dirname, "node_modules/three/build/three.min.js"));
  fs.writeFileSync(outPath, t);
  return outPath;
}
if (require.main === module) { buildPlayer(process.argv[2], process.argv[3], process.argv.includes("--local")); console.log("wrote", process.argv[3]); }
module.exports = buildPlayer;
