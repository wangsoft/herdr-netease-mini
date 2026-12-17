// A NetEase Cloud Music mini player: the status-bar strip and the dialog.
// Reads and controls the desktop app through macOS Now Playing (np.py, media-control).
// Structure adapted from spotify-mini (github.com/jeffarese/herdr-spotify, MIT, Jeff Arese).
import { View } from "gpui-kit";
import { appHome, checking, closeOverlay, exec, layout, nextCommand, notify, props, run, shared, theme, window } from "herdr";
import { platform } from "os";
import { panel, statusBar } from "./views.js";

const MOD = "netease-mini";
const BUNDLE = "com.netease.163music";
const transportKeys = ["toggle", "previous", "next"];
const message = e => String(e?.message ?? e);
// Click paths in NetEase 3.1.15's window, in points from its top-left corner (nclick.swift).
// Experimental: fixed positions break if NetEase moves these controls. A layout block can override
// them with props `"clicks": { "daily": [x, y, ...], "liked": [x, y, ...] }`.
const PLAYLISTS = {
  daily: { title: "每日推荐", clicks: [100, 108, 320, 200, 290, 189] }, // 推荐 → 每日推荐 card → 播放全部
  liked: { title: "我喜欢的音乐", clicks: [100, 371, 482, 240] },       // 我喜欢的音乐 → 播放全部
};

// The `clicks` prop of a netease-mini block in the shown layout, if any.
function clickProps(node) {
  if (!node) return null;
  if (node.content?.mod === MOD && node.content.props?.clicks) return node.content.props.clicks;
  for (const child of node.children ?? []) {
    const found = clickProps(child);
    if (found) return found;
  }
  return null;
}

function hasStatus(node) {
  if (!node || node.hidden) return false;
  if (node.type === "stack") return hasStatus(node.children?.find(child => child.id === node.active));
  return node?.content?.mod === MOD && Boolean(node.content.props?.statusBlock) ||
    Boolean(node?.children?.some(hasStatus));
}

async function helper(...args) {
  const r = await exec("/usr/bin/python3", ["-I", appHome() + "/mods/" + MOD + "/np.py", ...args], { timeout: 15000 });
  if (r.code !== 0) throw new Error(r.stderr?.trim() || "The Now Playing helper did not answer.");
  const result = JSON.parse(r.stdout.trim());
  if (!result.ok) throw new Error(result.error || "Now Playing did not answer.");
  return result;
}

export default class NeteaseMini extends View {
  init(_p, cx) {
    const p = props() ?? {};
    this.block = p.statusBlock;
    this.overlay = p.overlay;
    const os = platform();
    this.mac = os === "darwin" || os === "macos";
    this.player = {};
    this.marquees = new Map();
    this.revision = 0;
    if (!this.block) this.focus = cx.focus_handle();
    if (checking() || !this.mac) return;
    if (!this.block) this.focus.focus();
    cx.spawn(async cx => {
      for (;;) {
        const command = await nextCommand();
        // The status block owns global keys; a dialog handles them only when no status block is shown.
        if (transportKeys.includes(command) && (this.block || !hasStatus(layout()))) this.control(command, cx);
      }
    });
    cx.spawn(async cx => {
      for (;;) {
        if (window()?.visible !== false) await this.refresh(cx);
        // ponytail: polls Now Playing; `media-control stream` would push changes if polling ever costs too much.
        await cx.sleep(this.player.error ? 10000 : this.block ? 3000 : 1000);
      }
    });
  }

  async refresh(cx) {
    const revision = this.revision;
    let state;
    try { state = await helper("state", appHome() + "/data/" + MOD + "/art"); }
    catch (e) { state = { error: message(e) }; }
    if (revision !== this.revision) return;
    this.player = state;
    if (this.block) {
      const width = state.running ? 320 : 32;
      if (width !== this.barWidth) {
        this.barWidth = width;
        run("layout.resize", { id: this.block, px: width });
      }
    }
    cx.notify();
  }

  control(command, cx) {
    const s = this.player;
    if (!this.mac || !s.running) {
      if (command === "toggle") this.openApp();
      return;
    }
    if (command === "toggle") command = s.playing ? "pause" : "play";
    if (command === "play" || command === "pause") this.player = { ...s, playing: command === "play" };
    this.revision++;
    this.pressed = command === "play" || command === "pause" ? "toggle" : command;
    cx.notify();
    cx.spawn(async cx => {
      try { await helper(command); }
      catch (e) { notify({ title: "NetEase Mini", body: message(e), level: "warning" }); }
      this.pressed = null;
      // Now Playing takes a moment to report the change.
      await cx.sleep(400);
      await this.refresh(cx);
    });
  }

  // Opens the page in NetEase and presses 播放全部 there. Brings NetEase to the front for a moment.
  playList(name, cx) {
    const list = PLAYLISTS[name];
    if (!this.mac || !list || this.starting) return;
    const override = clickProps(layout())?.[name];
    const clicks = Array.isArray(override) && override.length % 2 === 0 && override.every(Number.isFinite) ? override : list.clicks;
    const tool = appHome() + "/mods/" + MOD + "/nclick";
    this.starting = name;
    cx.notify();
    cx.spawn(async cx => {
      try {
        const built = await exec("/bin/test", ["-x", tool]);
        if (built.code !== 0) throw new Error("先在 mods/" + MOD + " 里编译 nclick：swiftc -O nclick.swift -o nclick");
        const r = await exec(tool, ["click", ...clicks.map(String)], { timeout: 20000 });
        const result = JSON.parse(r.stdout.trim() || "{}");
        if (!result.ok) throw new Error(result.error || r.stderr?.trim() || "点击没有成功");
        await cx.sleep(1500);
        await this.refresh(cx);
      } catch (e) {
        notify({ title: "NetEase Mini", body: list.title + "：" + message(e), level: "warning" });
      } finally {
        this.starting = null;
        cx.notify();
      }
    });
  }

  // NetEase can't report its mode, so the dialog highlights the last one picked here.
  setMode(mode, cx) {
    if (!this.mac || this.modeBusy) return;
    this.modeBusy = true;
    cx.spawn(async cx => {
      try {
        await helper("mode", mode);
        localStorage.setItem("mode", mode);
      } catch (e) {
        notify({ title: "NetEase Mini", body: "切换播放模式：" + message(e), level: "warning" });
      } finally {
        this.modeBusy = false;
        cx.notify();
      }
    });
  }

  openApp() {
    exec("open", ["-b", BUNDLE]).catch(e => notify({ title: "NetEase Mini", body: message(e), level: "warning" }));
  }

  openPanel() { run("mod.open", { name: MOD }); }
  closePanel() { if (this.overlay) closeOverlay(this.overlay); }

  key(e, cx) {
    const key = e.keystroke;
    if (key === "escape") this.closePanel();
    else {
      const command = { space: "toggle", left: "previous", right: "next" }[key];
      if (!command) return;
      this.control(command, cx);
    }
    cx.stop_propagation();
  }

  render(cx) {
    const t = theme();
    return this.block ? statusBar(this, t, shared("names.hidden") === true, cx) : panel(this, t);
  }
}
