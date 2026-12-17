# NetEase Mini

A NetEase Cloud Music (网易云音乐) mini player for Herdr on macOS. A strip in the
status bar shows the song and has previous / play-pause / next; clicking it
opens a dialog with the cover, progress, play mode and one-click 每日推荐 /
我喜欢的音乐. It controls the NetEase **desktop app**; the interface is Chinese.

![NetEase Mini](preview.png)

## What you see

- **Status strip** (a layout block, 320 px wide while NetEase runs, 32 px when
  not), background `chrome`:
  - a small mark: three 2 px bars (7, 12, 9 px) in NetEase red (`#ec4141`)
    that bounce (`.loop("height")`, 700/890/1080 ms) while playing, muted and
    still when paused;
  - "title · artist" at 11.5 px in `foreground`, sliding to its end and back
    when it doesn't fit (2 s pause at each end); "网易云音乐" when the song is
    unknown or the shared `names.hidden` flag is true;
  - previous, play/pause and next icon buttons.
- **Dialog** (`mod.json` overlay, 420×340), its own dark palette: background
  `#1c1213`, text `#fff5f5`, muted `#d2b9ba`, lines `#4b3a3b`, hover
  `#3a2829`, accent `#ec4141`. Top to bottom:
  - header "网易云音乐" in red, a status ("正在播放", "已暂停",
    "网易云音乐没有打开", "连接中", "不可用") and ×;
  - an 84 px cover (the song's artwork, else `record.svg`), title (bold),
    artist, album;
  - elapsed time, a red progress bar, duration;
  - previous, a round red play/pause, next, and "打开网易云 ↗";
  - "播放模式": 顺序 / 列表循环 / 单曲循环 / 随机, the last one picked highlighted;
  - "▶ 每日推荐" and "▶ 我喜欢的音乐".

## How it behaves

- Play/pause shows the new state at once, then confirms from Now Playing
  400 ms later. With NetEase closed, play opens it (`open -b com.netease.163music`).
- Keys: global `netease-mini.toggle`, `.previous`, `.next` (shipped
  `keys.json`: ⌃⌘P, ⌃⌘←, ⌃⌘→; ⌃⌘M runs `mod.open:netease-mini`). The status
  copy handles them; a dialog handles them only when no status block is shown.
  In the dialog: Space, ←, →, Esc (close).
- Polling: every 3 s in the strip, 1 s in the dialog, 10 s after an error;
  skipped while `window().visible` is false.
- Play mode: set through the menu and remembered in `localStorage` ("mode"),
  since NetEase can't report it.
- 每日推荐 / 我喜欢的音乐 bring NetEase forward, click a fixed path, put the
  mouse back; both buttons are disabled and the pressed one reads "正在打开…"
  until done.
- Errors go to a warning toast titled "NetEase Mini".

## Built from

- Layout block: `{ "id": "netease-status", "type": "block", "size": { "px": 32 },
  "content": { "mod": "netease-mini", "props": { "statusBlock": "netease-status" } } }`.
  The view resizes it with `run("layout.resize", { id, px })`. Optional prop
  `clicks: { daily: [x, y, ...], liked: [x, y, ...] }` overrides the click paths.
- `main.js` (view, polling, commands), `views.js` (strip, dialog, marquee),
  `shortcut.js` (Herdr's key-label formatter), SVG icons.
- `np.py`, run as `/usr/bin/python3 -I np.py …`, prints one JSON line:
  - `state <cover-folder>`: `pgrep -x NeteaseMusic`; `media-control get --now`
    filtered to bundle `com.netease.163music`; track `id` (contentItemIdentifier),
    title, artist, album, duration, position (elapsedTime), and `art`: the
    base64 artwork written as `<sha1>.jpg`, newest 8 kept. When Now Playing has
    no NetEase track: `{running: true, track: null, playing: <from the menu>}`.
  - `toggle|play|pause|next|previous` and `mode order|list|one|shuffle`: click
    NetEase's menu with `osascript` → System Events → process "NeteaseMusic":
    控制 ▸ first item (reads 暂停 while playing, 播放 while paused), 下一个,
    上一个, 循环播放 ▸ 关 / 全部 / 单曲, 随机播放 (a toggle; shuffle = 全部 then
    随机播放).
- `nclick.swift` (build: `swiftc -O nclick.swift -o nclick`): `nclick frame`
  prints the main window's frame from Accessibility (the window isn't in
  CGWindowList); `nclick click X Y …` activates NetEase, posts CGEvent clicks at
  window-relative points 0.9 s apart, restores the mouse. Needs
  `AXIsProcessTrusted`.
- Default click paths (NetEase 3.1.15): daily `[100,108, 320,200, 290,189]`
  (推荐 → 每日推荐 card → 播放全部), liked `[100,371, 482,240]`
  (我喜欢的音乐 → 播放全部).
- Herdr API: `exec`, `appHome`, `props`, `layout`, `keys`, `run`, `notify`,
  `nextCommand`, `closeOverlay`, `shared`, `settings`, `theme`, `window`,
  `checking`, `localStorage`.

## Watch out

- NetEase 3.1.15 has no AppleScript dictionary, no web accessibility tree and no
  working `orpheus://` deep links; only its native menu bar and raw clicks work.
- Menu items show no checkmarks: modes can be set, not read.
- Now Playing drops NetEase now and then until the next song; fall back to the
  menu for play state and keep the strip visible.
- Never touch the mode button in the window: it cycles five modes including
  心动模式, which can replace the queue.
- Accessibility must be granted to Herdr (the process that runs the helpers).
- Skip all `exec` during `herdr-app check` (`checking()`).

## Done when

- `herdr-app check ~/.config/herdr-app/mods/netease-mini` passes and
  `python3 -m unittest discover test` passes.
- With NetEase playing, the strip shows "title · artist" and its controls pause,
  resume and skip; ⌃⌘P does the same.
- The dialog's mode buttons change NetEase's mode (visible on its own mode
  icon) without bringing it forward.
- With `nclick` built, 每日推荐 starts the daily list and 我喜欢的音乐 starts the
  liked list on NetEase 3.1.15.
- With NetEase closed, the strip shrinks to 32 px and play opens NetEase.
