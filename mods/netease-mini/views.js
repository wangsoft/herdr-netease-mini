// Status strip and dialog. Marquee and button helpers adapted from spotify-mini (github.com/jeffarese/herdr-spotify, MIT, Jeff Arese).
import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { keys, settings, window } from "herdr";
import { formatShortcut } from "./shortcut.js";

const RED = "#ec4141";
const PLAYER = { foreground: "#fff5f5", background: "#1c1213", muted: "#d2b9ba", border: "#4b3a3b", hover: "#3a2829" };
const SCROLL_PAUSE_MS = 2000;
const icon = (name, size) => svg("mods/netease-mini/" + name + ".svg").size(size).flex_none();
const label = (text, size, color) => div().min_w(0).truncate().text_size(size).text_color(color).child(text);

function globalChord(command, mac) {
  const key = keys().find(b => b.section === "global" && b.action === "netease-mini." + command);
  return key ? formatShortcut(key.keys, mac) : undefined;
}

// Slide a long label to its end and back, pausing at each end. GPUI animates; the view only sends targets.
function marquee(v, id, text, size, color, cx, bold = false) {
  let m = v.marquees.get(id);
  if (!m || m.text !== text) {
    m = { text, generation: (m?.generation ?? 0) + 1 };
    v.marquees.set(id, m);
  }
  const key = id + "-" + m.generation;
  const measure = part => (bounds, cx) => {
    if (v.marquees.get(id) !== m || bounds.width === m[part]) return;
    m[part] = bounds.width;
    cx.notify();
  };
  const distance = m.natural && m.clip ? Math.max(0, (m.natural - m.clip) / (settings()?.zoom || 1)) : 0;
  const line = div().id(key + "-text").flex_none().relative().whitespace_nowrap()
    .text_size(size).text_color(color).when(bold, el => el.font_semibold())
    .on_size_change(measure("natural")).child(text);
  if (distance > 1 && !cx) {
    line.loop("left", { from: 0, to: -distance, period: Math.max(2600, distance * 75), easing: "linear" });
  } else if (distance > 1 && window()?.visible !== false) {
    if (m.motion?.distance !== distance) m.motion = { distance, offset: 0 };
    const motion = m.motion;
    const duration = Math.max(2000, Math.ceil(distance * 90));
    line.left(motion.offset).transition("left", { duration, easing: "ease-in-out" });
    if (!motion.pending) {
      motion.pending = true;
      cx.spawn(async cx => {
        await cx.sleep(SCROLL_PAUSE_MS + (motion.started ? duration : 0));
        if (m.motion !== motion) return;
        motion.offset = motion.offset === 0 ? -distance : 0;
        motion.started = true;
        motion.pending = false;
        cx.notify();
      });
    }
  } else m.motion = null;
  return h_flex().id(key + "-clip").w_full().min_w(0).overflow_hidden().on_size_change(measure("clip")).child(line);
}

function button(t, id, title, action, { glyph, size = 24, primary = false, disabled = false, pressed = false, text } = {}) {
  let el = h_flex().id(id).h(size).flex_none().items_center().justify_center().rounded(primary ? size / 2 : 5)
    .text_size(12).gap(6).text_color(primary ? "#ffffff" : t.foreground)
    .role("button").accessibility_label(title).tooltip(title);
  el = text ? el.px(8) : el.w(size);
  if (primary) el = el.bg(RED);
  else if (pressed) el = el.bg(t.hover);
  if (glyph) el = el.child(icon(glyph, size >= 36 ? 19 : 14));
  if (text) el = el.child(text);
  if (disabled) return el.opacity(0.4);
  return el.cursor_pointer().hover(s => primary ? s.opacity(0.85) : s.bg(t.hover))
    .on_click((_e, cx) => { cx.stop_propagation(); action(cx); });
}

function controls(v, t, small) {
  const s = v.player;
  const group = h_flex().items_center().gap(small ? 1 : 10).flex_none();
  const items = [
    ["previous", "previous", "上一首", "left"],
    ["toggle", s.playing ? "pause" : "play", s.playing ? "暂停" : "播放", "space"],
    ["next", "next", "下一首", "right"],
  ];
  for (const [cmd, glyph, tip, localKey] of items) {
    const global = globalChord(cmd, v.mac);
    const keyHint = small ? global : [formatShortcut(localKey, v.mac), global].filter(Boolean).join(" · ");
    group.child(button(t, cmd, keyHint ? tip + " (" + keyHint + ")" : tip, cx => v.control(cmd, cx), {
      glyph, disabled: !v.mac || (!s.running && cmd !== "toggle"), pressed: v.pressed === cmd,
      size: small ? 27 : cmd === "toggle" ? 46 : 36, primary: !small && cmd === "toggle",
    }));
  }
  return group;
}

function playingMark(playing, restingColor) {
  const bars = h_flex().flex_none().gap(2).h(13).items_end();
  for (const [i, height] of [7, 12, 9].entries()) {
    bars.child(div().id("beat-" + i).w(2).h(height).rounded(1).bg(playing ? RED : restingColor)
      .when(playing, el => el.loop("height", { from: 3, to: height, period: 700 + i * 190 })));
  }
  return bars;
}

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

export function statusBar(v, t, hidden, cx) {
  const s = v.player;
  const bar = h_flex().size_full().min_w(0).px(3).items_center().bg(t.chrome);
  if (!v.mac) return bar;
  const open = h_flex().id("open-netease-mini").h_full().min_w(0).flex_1().items_center().gap(6).px(3).rounded(4)
    .cursor_pointer().role("button").accessibility_label("Open NetEase Mini")
    .hover(h => h.bg(t.hover)).on_click(() => v.openPanel()).child(playingMark(s.playing, t.muted));
  if (s.running) {
    // track is null while macOS Now Playing has dropped NetEase; it returns on the next song.
    const song = hidden || !s.track ? "网易云音乐" : [s.track.title, s.track.artist].filter(Boolean).join(" · ") || "网易云音乐";
    open.tooltip(song + " — 打开播放器").child(div().flex_1().min_w(0).child(marquee(v, "status", song, 11.5, t.foreground, cx)));
  } else {
    open.tooltip(s.error || "NetEase Mini");
  }
  bar.child(open);
  if (s.running) bar.child(controls(v, t, true));
  return bar;
}

export function panel(v, t) {
  const s = v.player, track = s.track;
  const status = !v.mac ? "需要 macOS" : s.error ? "不可用" : s.playing ? "正在播放" : s.running ? "已暂停" :
    s.running === false ? "网易云音乐没有打开" : "连接中";
  const title = track?.title || "NetEase Mini";
  const subtitle = track?.artist || s.error || (s.running === false ? "按播放打开网易云音乐" : "");
  const root = v_flex().id("netease-panel").size_full().min_h(0).bg(PLAYER.background).text_color(PLAYER.foreground)
    .track_focus(v.focus).on_key_down((e, cx) => v.key(e, cx));
  const head = h_flex().h(40).flex_none().px(16).gap(10).items_center().bg("#140c0d")
    .child(div().text_size(14).font_semibold().text_color(RED).child("网易云音乐"))
    .child(div().flex_1()).child(playingMark(s.playing, PLAYER.muted)).child(label(status, 11, PLAYER.muted))
    .child(button(PLAYER, "close", "关闭 (" + formatShortcut("escape", v.mac) + ")", () => v.closePanel(), { text: "×" }));
  const info = v_flex().flex_1().min_w(0).gap(5)
    .child(marquee(v, "title", title, 20, PLAYER.foreground, null, true));
  if (subtitle) info.child(label(subtitle, 13, "#f0d6d7"));
  if (track?.album && track.album !== title) info.child(label(track.album, 11, PLAYER.muted).tooltip(track.album));
  const sleeve = track?.art ? image("data/netease-mini/art/" + track.art) : image("mods/netease-mini/record.svg");
  const hero = v_flex().flex_none().px(16).py(12).gap(10).bg("#2a1a1b")
    .child(h_flex().gap(16).items_center().child(sleeve.size(84).flex_none().rounded(4)).child(info));
  if (track?.duration > 0) {
    const fraction = Math.min(1, Math.max(0, (track.position || 0) / track.duration));
    hero.child(h_flex().gap(8).items_center().h(13)
      .child(label(clock(track.position), 10, PLAYER.muted))
      .child(div().flex_1().min_w(0).h(3).rounded(2).bg("#5a4344")
        .child(div().w((fraction * 100) + "%").h_full().rounded(2).bg(RED)))
      .child(label(clock(track.duration), 10, PLAYER.muted)));
  }
  const deck = h_flex().h(64).flex_none().px(16).gap(16).items_center().justify_between()
    .child(controls(v, PLAYER, false))
    .child(button(PLAYER, "open-app", "打开网易云音乐", () => v.openApp(), { text: "打开网易云 ↗" }));
  const play = (name, text) => button(PLAYER, "play-" + name, "在网易云里播放全部" + text, cx => v.playList(name, cx),
    { text: v.starting === name ? "正在打开…" : "▶ " + text, disabled: !v.mac || Boolean(v.starting) });
  const lists = h_flex().flex_1().px(16).gap(8).items_center().border_t(1).border_color(PLAYER.border)
    .child(play("daily", "每日推荐")).child(play("liked", "我喜欢的音乐"));
  const picked = localStorage.getItem("mode");
  const modes = h_flex().h(40).flex_none().px(16).gap(4).items_center().border_t(1).border_color(PLAYER.border)
    .child(label("播放模式", 11, PLAYER.muted).mr(6));
  for (const [mode, text] of [["order", "顺序"], ["list", "列表循环"], ["one", "单曲循环"], ["shuffle", "随机"]]) {
    modes.child(button(PLAYER, "mode-" + mode, text + "（最后在 Herdr 里选的会高亮；在网易云里改过则可能不准）",
      cx => v.setMode(mode, cx), { text, pressed: picked === mode, disabled: !v.mac || v.modeBusy }));
  }
  return root.child(head).child(hero).child(deck).child(modes).child(lists);
}
