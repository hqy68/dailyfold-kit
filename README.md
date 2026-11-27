# dailyfold-kit

Public toolkit used by the Daily Fold scheduled task. No secrets live here.

| File | Purpose |
|---|---|
| `AGENT.md` | Design rules for the fold program (`dailyfold/model@1`) and the daily medium/no-repeat rules |
| `engine.js` | Fold engine: turns a fold program into flat states and animation frames |
| `validate.js`, `daily-rules.js` | Geometry/format validation; Intermediate difficulty and no-repeat checks |
| `render.js` | Step diagrams (SVG), finished model, cover.png, thumb.webp |
| `player-template.html`, `build-player.js` | Self-contained 3D instruction page (three.js) with a Record video button |
| `record.py` | Headless 30 fps 1280×720 MP4 of the fold sequence with captions |
| `daily.js` | `check` and `build` commands used by the task |

```bash
npm install
node daily.js check model.json library.json
node daily.js build model.json library.json 20261128-054012   # writes upload/20261128-054012_<id>_*
```
