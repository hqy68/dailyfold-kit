#!/usr/bin/env python3
"""Record a smooth 30 fps 1280x720 MP4 of the 3D fold sequence, frame by frame.
Usage: python3 record.py <player-local.html> <out.mp4>
Needs: Chrome/Chromium (system or Playwright's), python playwright, and ffmpeg (system or imageio-ffmpeg)."""
import asyncio, base64, os, shutil, subprocess, sys, tempfile, math

FPS, STEP_S, PAUSE_S, END_S = 30, 1.6, 0.5, 3.5

def ffmpeg_bin():
    f = shutil.which("ffmpeg")
    if f: return f
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

def chrome_bin():
    for c in ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]:
        p = shutil.which(c)
        if p: return p
    return None  # fall back to Playwright's own browser

async def main(html, out):
    from playwright.async_api import async_playwright
    tmp = tempfile.mkdtemp()
    async with async_playwright() as p:
        kw = {"args": ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--allow-file-access-from-files"]}
        exe = chrome_bin()
        if exe: kw["executable_path"] = exe
        b = await p.chromium.launch(**kw)
        pg = await b.new_page(viewport={"width": 1280, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("file://" + os.path.abspath(html))
        await pg.wait_for_function("window.DF && window.DF.N > 0", timeout=30000)
        n = await pg.evaluate("DF.N")
        ease = lambda t: 4*t*t*t if t < .5 else 1 - pow(-2*t + 2, 3) / 2
        timeline = []
        for i in range(n):  # each step: fold animation, then a short pause on the result
            for k in range(int(STEP_S * FPS)): timeline.append((i + (k + 1) / (STEP_S * FPS), 0, 0))
            timeline += [(i + 1, 0, 0)] * int(PAUSE_S * FPS)
        end = int(END_S * FPS)
        for k in range(end):  # finish: stand the model up and turn it gently
            t = ease(min(1, k / (FPS * 1.2)))
            timeline.append((n, 0.8 * t, 0.35 * math.sin(k / FPS * 1.4) * t))
        for idx, (pos, pose, spin) in enumerate(timeline):
            url = await pg.evaluate(f"DF.frame({pos}, {pose}, {spin})")
            with open(os.path.join(tmp, f"f{idx:05d}.jpg"), "wb") as fh: fh.write(base64.b64decode(url.split(",", 1)[1]))
        await b.close()
    if errs: print("page errors:", errs)
    subprocess.run([ffmpeg_bin(), "-v", "error", "-y", "-framerate", str(FPS), "-i", os.path.join(tmp, "f%05d.jpg"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "21", "-movflags", "+faststart", out], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"wrote {out}: {len(timeline)} frames, {len(timeline)/FPS:.1f} s")

if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
