"""Record a ~34 s captioned video of the three group views (Staff, Organizer, Visitor) side by side.
Follows the slide 5 speaking script: Maya records open as usual, reveals Flood Desk (19%, Watch), changes to samples only,
the other two phones follow, then she calls STOP.
Needs no server: the app folder is served to the browser from disk under a made-up address.
Run from the repo root: python model/nowcast/record_groups.py"""
import mimetypes, os, re, shutil, subprocess, time
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..", "app")
OUT = os.path.join(HERE, "..", "..", "docs", "demo")
BASE = "http://app.test/"
Q = "index.html?scenario=watch-dry&reset&"
STAGE = """<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Nunito;src:url(fonts/nunito-latin.woff2) format("woff2");font-weight:200 1000}
html,body{margin:0;height:100%;overflow:hidden;font-family:Nunito,system-ui,sans-serif;background:linear-gradient(180deg,#8fd8ff,#dff3ff 55%,#cdeeb8)}
.row{display:flex;justify-content:center;gap:86px;padding-top:26px}
.col{width:449px}.col h2{margin:0 0 10px;text-align:center;font-size:30px;font-weight:900;color:#0b3552}
.phone{width:449px;height:874px;border-radius:44px;overflow:hidden;box-shadow:0 0 0 9px #0b3552,0 24px 50px -12px rgba(11,53,82,.55);background:#fff}
iframe{width:390px;height:760px;border:0;transform:scale(1.151);transform-origin:0 0}
#cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:rgba(6,26,40,.93);color:#fff;font-weight:800;font-size:34px;line-height:1.25;padding:14px 34px;border-radius:22px;max-width:1700px;text-align:center;transition:opacity .25s;white-space:nowrap}
</style><div class="row">
<div class="col"><h2>Staff</h2><div class="phone"><iframe id="staff" src="{Q}group=staff"></iframe></div></div>
<div class="col"><h2>Organizer</h2><div class="phone"><iframe id="organizer" src="{Q}group=organizer&role=aisha"></iframe></div></div>
<div class="col"><h2>Visitor</h2><div class="phone"><iframe id="visitor" src="{Q}group=visitor&role=daniel"></iframe></div></div>
</div><div id="cap" style="opacity:0"></div>
<script>window.cap=(t)=>{const c=document.getElementById('cap');c.style.opacity=0;setTimeout(()=>{c.innerHTML=t;c.style.opacity=1},220)}</script>""".replace("{Q}", Q)


def serve(route):
    path = route.request.url.split("://app.test/", 1)[1].split("?")[0].split("#")[0]
    if path == "__stage":
        return route.fulfill(status=200, body=STAGE, content_type="text/html")
    f = os.path.join(APP, path or "index.html")
    if os.path.isfile(f):
        route.fulfill(status=200, body=open(f, "rb").read(), content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
    else:
        route.fulfill(status=404, body="")


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    ctx = b.new_context(viewport={"width": 1920, "height": 1080}, record_video_dir=OUT, record_video_size={"width": 1920, "height": 1080})
    ctx.route(BASE + "**", serve)
    ctx.route(lambda u: not u.startswith(BASE), lambda r: r.abort())  # simulated morning: no network needed
    pg = ctx.new_page(); t_start = time.monotonic()
    pg.goto(BASE + "__stage")
    staff, org, vis = (pg.frame_locator("#" + n) for n in ("staff", "organizer", "visitor"))
    cap = lambda t: pg.evaluate("t => cap(t)", t)
    # Smoothness: run everything at half speed (waits doubled, CSS animations at 0.5x, slow eased scrolls), then
    # speed the capture up 2x. The recorder drops frames with three live phones, so this doubles the frames per second.
    wait = lambda ms: pg.wait_for_timeout(int(ms * 1.1))
    cdp = ctx.new_cdp_session(pg); cdp.send("Animation.enable"); cdp.send("Animation.setPlaybackRate", {"playbackRate": 0.5})
    scroll = lambda fr, sel, block="center": fr.locator(sel).first.evaluate("(e, b) => e.scrollIntoView({behavior:'smooth', block:b})", block)
    top = lambda fr: fr.locator("body").evaluate("() => scrollTo({top:0, behavior:'smooth'})")
    for fr in (staff, org, vis):  # blur behind cards and floating bubbles cost frames and add nothing at this size
        fr.locator("body").evaluate("() => document.head.insertAdjacentHTML('beforeend', '<style>*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}.bubble{display:none}.rail,.aud{background:#f3fbff!important}</style>')")
    staff.locator(".hero-title").wait_for(); org.locator(".hero-title").wait_for(); vis.locator(".hero-title").wait_for()
    wait(1200)

    lead = time.monotonic() - t_start  # seconds of loading before the first caption, cut from the video
    cap("<b>Flood Desk</b>: the real app on a rehearsal morning, one screen per group"); wait(2600)
    cap("Maya checks the official alert, the river gauge and the site"); wait(500)
    staff.locator("[data-go=forecast]").evaluate("e => e.click()"); wait(1300)
    scroll(staff, ".sitecheck"); wait(700)
    for i in range(4):
        staff.locator(".sc").nth(i).evaluate("e => e.click()"); wait(250)
    cap("Then she records her own choice: <b>open as usual</b>"); wait(400)
    scroll(staff, ".decide"); wait(600)
    staff.locator("button.choice[data-step='1'][data-choice=usual]").evaluate("e => e.click()"); wait(1500)
    cap("She reveals Flood Desk: <b>19%</b> chance of high flow. Watch starts at 15%."); wait(400)
    scroll(staff, ".open-grid", "start"); wait(1000)
    staff.locator("#reveal").evaluate("e => e.click()"); wait(1200)
    scroll(staff, ".open-grid", "start"); wait(2300)
    cap("She changes her choice to <b>samples only</b>"); wait(300)
    scroll(staff, "#reason"); wait(500)
    staff.locator("#reason").type("Watch: samples only", delay=6); wait(300)
    staff.locator("button.choice[data-step='2'][data-choice=samples]").evaluate("e => e.click()"); wait(600)
    staff.locator("#tab-home").evaluate("e => e.click()"); top(staff); wait(1500)

    cap("Vendors see it at once: one sample of each kind out, the rest stays dry"); wait(500)
    scroll(org, ".tiles"); wait(1500); scroll(org, ".sitemap"); wait(1500)
    cap("Visitors see the risk and the ways in and out"); wait(500)
    scroll(vis, ".sitemap"); wait(2000)

    top(org); top(vis)
    cap("If it gets worse, Maya calls <b>STOP</b>"); wait(700)
    staff.locator("#tab-counter").evaluate("e => e.click()"); wait(700)
    staff.locator("#setup").evaluate("e => e.click()"); wait(700)
    staff.locator("#stopBtn").evaluate("e => e.click()"); wait(900)
    staff.locator("#tab-home").evaluate("e => e.click()"); top(staff); wait(1300)
    cap("A named guide walks visitors to the exit staff checked that morning"); wait(700)
    vis.locator("[data-role=sam]").evaluate("e => e.click()"); wait(700)
    scroll(vis, ".sitemap"); scroll(staff, ".contacts", "start"); wait(3200)
    vid = pg.video.path(); ctx.close(); b.close()

webm = os.path.join(OUT, "group-views.webm"); shutil.move(vid, webm)
mp4 = os.path.join(OUT, "flood-desk-group-views.mp4")
ff = imageio_ffmpeg.get_ffmpeg_exe()
# Three live phones render slower than real time, so the capture runs long. Speed it up to the target length.
TARGET, TRIM = 34.0, max(0.0, lead - 0.5)
h, m, sec = re.search(r"Duration: (\d+):(\d+):([\d.]+)", subprocess.run([ff, "-i", webm], capture_output=True, text=True).stderr).groups()
k = max(1.0, (int(h) * 3600 + int(m) * 60 + float(sec) - TRIM) / TARGET)
subprocess.run([ff, "-y", "-loglevel", "error", "-ss", str(TRIM), "-i", webm, "-vf", f"setpts=PTS/{k:.3f}", "-r", "30", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-crf", "20", "-preset", "slow", "-movflags", "+faststart", mp4], check=True)
os.remove(webm); print(mp4, os.path.getsize(mp4) // 1024, "KB", f"sped up {k:.2f}x")
