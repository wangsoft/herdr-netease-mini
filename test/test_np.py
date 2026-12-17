"""python3 -m unittest discover test: np.py with subprocess mocked, so NetEase never runs."""
import importlib.util, json, os, pathlib, tempfile, unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("np", pathlib.Path(__file__).parent.parent / "mods/netease-mini/np.py")
np = importlib.util.module_from_spec(spec)
spec.loader.exec_module(np)


def proc(code=0, out=""):
    return mock.Mock(returncode=code, stdout=out, stderr="")


class Runner:
    """Stands in for subprocess.run: pgrep, media-control and osascript answers, and a log of menu clicks."""

    def __init__(self, running=True, now=None, playing=True):
        self.running, self.now, self.playing, self.clicks = running, now, playing, []

    def __call__(self, args, **_):
        if args[0] == "pgrep":
            return proc(0 if self.running else 1)
        if args[0] == np.TOOL:
            return proc(0, json.dumps(self.now))
        script = args[2]
        if " to get name of " in script:
            return proc(0, "暂停" if self.playing else "播放")
        self.clicks.append(script.split(" to click ", 1)[1])
        return proc(0)


def run(runner, fn, *args):
    with mock.patch.object(np.subprocess, "run", runner), mock.patch.object(np.os.path, "exists", lambda p: True):
        return fn(*args)


class NowPlaying(unittest.TestCase):
    def test_not_running(self):
        self.assertEqual(run(Runner(running=False), np.state, None)["running"], False)

    def test_netease_track(self):
        now = {"bundleIdentifier": np.BUNDLE, "title": "Song", "artist": "Singer", "album": "LP",
               "duration": 200, "elapsedTime": 12, "playing": True, "contentItemIdentifier": "42"}
        s = run(Runner(now=now), np.state, None)
        self.assertTrue(s["playing"])
        self.assertEqual(s["track"]["id"], "42")
        self.assertEqual((s["track"]["title"], s["track"]["position"]), ("Song", 12))

    def test_other_app_falls_back_to_menu(self):
        s = run(Runner(now={"bundleIdentifier": "com.spotify.client", "title": "x"}, playing=False), np.state, None)
        self.assertEqual((s["running"], s["track"], s["playing"]), (True, None, False))

    def test_cover_written_once(self):
        with tempfile.TemporaryDirectory() as d:
            info = {"artworkData": "aGVsbG8="}  # "hello"
            name = np.cover(info, d)
            self.assertEqual(np.cover(info, d), name)
            self.assertEqual(os.listdir(d), [name])


class Controls(unittest.TestCase):
    def test_play_when_paused_clicks_first_item(self):
        r = Runner(playing=False)
        run(r, np.control, "play")
        self.assertEqual(r.clicks, [np.FIRST])

    def test_play_when_playing_does_nothing(self):
        r = Runner(playing=True)
        run(r, np.control, "play")
        self.assertEqual(r.clicks, [])

    def test_next(self):
        r = Runner()
        run(r, np.control, "next")
        self.assertIn("下一个", r.clicks[0])

    def test_modes(self):
        self.assertEqual(set(np.MODES), {"order", "list", "one", "shuffle"})
        # 随机播放 is a toggle: shuffle first resets to 列表循环 so it always ends up on.
        self.assertIn("全部", np.MODES["shuffle"][0])
        self.assertIn("随机播放", np.MODES["shuffle"][1])


if __name__ == "__main__":
    unittest.main()
