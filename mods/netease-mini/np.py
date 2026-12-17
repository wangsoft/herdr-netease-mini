#!/usr/bin/python3
# Reads and controls NetEase Cloud Music (NeteaseMusic.app) for the netease-mini mod.
#   np.py state <cover-folder>              -> one JSON line
#   np.py toggle|play|pause|next|previous
#   np.py mode order|list|one|shuffle
# Song details come from macOS Now Playing via media-control (brew install ungive/media-control/media-control).
# Controls go through NetEase's own 控制 menu (needs Accessibility): it always reaches NetEase, even when
# Now Playing has gone stale or belongs to another app, and works without bringing NetEase forward.
import base64, hashlib, json, os, shutil, subprocess, sys, time

BUNDLE = "com.netease.163music"
TOOL = shutil.which("media-control") or "/opt/homebrew/bin/media-control"
CONTROL = 'menu 1 of menu bar item "控制" of menu bar 1'
# 控制's first item reads 暂停 while playing and 播放 while paused.
FIRST = f"menu item 1 of {CONTROL}"
STEPS = {"next": f'menu item "下一个" of {CONTROL}', "previous": f'menu item "上一个" of {CONTROL}'}
# NetEase exposes no checkmarks, so a mode can be set but not read.
# 随机播放 is a toggle; choosing 循环播放 ▸ 全部 first always leaves shuffle off.
LOOP = 'menu item "{}" of menu 1 of menu item "循环播放" of ' + CONTROL
SHUFFLE = f'menu item "随机播放" of {CONTROL}'
MODES = {"order": [LOOP.format("关")], "list": [LOOP.format("全部")], "one": [LOOP.format("单曲")],
         "shuffle": [LOOP.format("全部"), SHUFFLE]}


def running():
    r = subprocess.run(["pgrep", "-x", "NeteaseMusic"], capture_output=True)
    return r.returncode == 0


def system_events(command):
    script = f'tell application "System Events" to tell process "NeteaseMusic" to {command}'
    r = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=10)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or "NetEase's menu did not answer")
    return r.stdout.strip()


def menu_playing():
    return system_events(f"get name of {FIRST}") == "暂停"


def now_playing():
    if not os.path.exists(TOOL):
        raise RuntimeError("media-control is not installed: brew install ungive/media-control/media-control")
    r = subprocess.run([TOOL, "get", "--now"], capture_output=True, text=True, timeout=10)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or "media-control failed")
    out = r.stdout.strip()
    info = json.loads(out) if out and out != "null" else None
    return info if info and info.get("bundleIdentifier") == BUNDLE else None


def cover(info, folder):
    data = info.get("artworkData")
    if not data or not folder:
        return None
    raw = base64.b64decode(data)
    name = hashlib.sha1(raw).hexdigest() + ".jpg"
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name)
    if not os.path.exists(path):
        with open(path + ".tmp", "wb") as f:
            f.write(raw)
        os.replace(path + ".tmp", path)
        # Keep the eight newest covers.
        jpgs = [os.path.join(folder, n) for n in os.listdir(folder) if n.endswith(".jpg")]
        for old in sorted(jpgs, key=os.path.getmtime, reverse=True)[8:]:
            os.remove(old)
    return name


def state(folder):
    observed = int(time.time() * 1000)
    if not running():
        return {"ok": True, "running": False, "observed": observed}
    info = now_playing()
    if not info:
        # Now Playing drops NetEase now and then (it comes back on the next song); the menu still knows.
        return {"ok": True, "running": True, "playing": menu_playing(), "track": None, "observed": observed}
    track = {"id": info.get("contentItemIdentifier") or info.get("title"),
             "title": info.get("title"), "artist": info.get("artist"), "album": info.get("album"),
             "duration": info.get("duration") or 0, "position": info.get("elapsedTime") or 0,
             "art": cover(info, folder)}
    return {"ok": True, "running": True, "playing": bool(info.get("playing")),
            "track": track, "observed": observed}


def control(cmd):
    if cmd in STEPS:
        system_events(f"click {STEPS[cmd]}")
    elif cmd == "toggle" or (cmd == "play") != menu_playing():
        system_events(f"click {FIRST}")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "state"
    try:
        if cmd == "state":
            result = state(sys.argv[2] if len(sys.argv) > 2 else None)
        elif cmd == "mode" and len(sys.argv) > 2 and sys.argv[2] in MODES:
            for item in MODES[sys.argv[2]]:
                system_events(f"click {item}")
            result = {"ok": True}
        elif cmd in ("toggle", "play", "pause", "next", "previous"):
            control(cmd)
            result = {"ok": True}
        else:
            result = {"ok": False, "error": "Unknown command: " + " ".join(sys.argv[1:])}
    except Exception as e:  # every failure goes back to the mod as JSON
        result = {"ok": False, "error": str(e)}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
