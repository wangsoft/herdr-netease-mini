# herdr-netease-mini

A [Herdr](https://herdr.dev) mod that puts the NetEase Cloud Music (网易云音乐)
**desktop app** in Herdr's status bar: the song playing, play/pause,
previous/next, play mode, and one-click 每日推荐 / 我喜欢的音乐. The interface is in
Chinese, like the app. 中文说明见下方。

![NetEase Mini](./preview.png)

The preview is an illustration with a made-up song, not a screen capture.

Unofficial; not affiliated with NetEase. macOS only.

## What it does

- **Status strip.** Shows the song and artist, scrolling when long, with
  previous / play-pause / next. It collapses to a small icon when NetEase isn't
  running. Click it to open the player.
- **Player dialog** (⌃⌘M). Cover, title, artist, album, progress; controls; an
  **打开网易云 ↗** button; a **播放模式** row (顺序 / 列表循环 / 单曲循环 / 随机);
  and **每日推荐** / **我喜欢的音乐**.
- **Keys** (from `keys.json`): ⌃⌘M opens the player, ⌃⌘P play/pause,
  ⌃⌘← previous, ⌃⌘→ next. In the dialog: Space, ←, →, Esc.
- **How it talks to NetEase:**
  - Song details come from macOS Now Playing, through
    [`media-control`](https://github.com/ungive/media-control).
  - Play/pause, previous/next and play mode click NetEase's own **控制** menu
    through System Events, so NetEase stays in the background.
  - 每日推荐 / 我喜欢的音乐 click fixed points in NetEase's window with the small
    `nclick` tool (see *Experimental* below). This brings NetEase to the front
    for a moment.
- Polls every 3 s for the strip and every 1 s while the dialog is open, and
  only while Herdr's window is visible. Keeps the 8 newest covers in
  `~/.config/herdr-app/data/netease-mini/art`.
- When another mod sets the shared `names.hidden` flag (for screenshots), the
  strip shows 网易云音乐 instead of the song.

## Requirements

- macOS, Herdr, and the NetEase Cloud Music desktop app with its Chinese
  interface (the menu items it clicks are named 控制, 下一个, 循环播放 …).
- `media-control`: `brew install ungive/media-control/media-control`
- `/usr/bin/python3` and `swiftc`: `xcode-select --install`
- **Accessibility permission for Herdr** (System Settings → Privacy & Security →
  Accessibility), for the menu clicks and `nclick`.

## Install

1. Copy `mods/netease-mini` to `~/.config/herdr-app/mods/netease-mini` (keep the
   folder name).
2. Build the click tool (needed only for 每日推荐 / 我喜欢的音乐):

   ```sh
   cd ~/.config/herdr-app/mods/netease-mini && swiftc -O nclick.swift -o nclick
   ```

3. Add the status strip to a row in your layout,
   `~/.config/herdr-app/layouts/<name>.json`, for example the bottom row. The
   `statusBlock` prop must be the block's own `id`; the mod resizes it to fit:

   ```json
   { "id": "netease-status", "type": "block", "size": { "px": 32 },
     "content": { "mod": "netease-mini", "props": { "statusBlock": "netease-status" } } }
   ```

   Herdr's own layouts are replaced on every start; clone one first and edit
   the clone: `herdr-app do layout.clone '{"name":"main","as":"my-main"}'`.
4. Merge `keys.json` into `~/.config/herdr-app/keys.json`. Ask yourself before
   replacing keys you already use.
5. Check: `herdr-app check ~/.config/herdr-app/mods/netease-mini`, then
   `herdr-app status` should list no errors.

## Experimental: 每日推荐 / 我喜欢的音乐

NetEase has no API or accessibility tree for these, so the mod clicks fixed
points in its window, measured on NetEase **3.1.15**:

| Button | Clicks (points from the window's top-left) |
|---|---|
| 每日推荐 | 推荐 (100, 108) → 每日推荐 card (320, 200) → 播放全部 (290, 189) |
| 我喜欢的音乐 | 我喜欢的音乐 (100, 371) → 播放全部 (482, 240) |

If your NetEase version or window puts them elsewhere, override them in the
status block's props, as x, y pairs in order:

```json
"props": { "statusBlock": "netease-status",
           "clicks": { "daily": [100, 108, 320, 200, 290, 189], "liked": [100, 371, 482, 240] } }
```

To measure: `./nclick frame` prints NetEase's window position (`x`, `y`). Press
⇧⌘4, hover over the target and read the screen coordinates, then subtract the
window's `x` and `y`. Press Esc to cancel the screenshot.

## Limits

- NetEase doesn't report its play mode, so the highlighted mode is the last one
  picked in this mod; changing it inside NetEase isn't reflected.
- 心动模式 isn't offered: reaching it means cycling NetEase's mode button.
- Now Playing sometimes drops NetEase until the next song. The strip then shows
  网易云音乐 and the controls keep working through the menu.

## Tests

```sh
python3 -m unittest discover test
```

They run `np.py` with `subprocess` mocked: Now Playing parsing, the
menu-playing fallback, covers, controls and modes. NetEase never runs.

## Credits and license

- Adapted from [herdr-spotify](https://github.com/jeffarese/herdr-spotify) by
  Jeff Arese (MIT): the mod's structure, the scrolling title, the buttons and
  the icons.
- `shortcut.js` is Herdr's own shortcut formatter (Apache-2.0), as shipped in
  Herdr 0.1.19 and carried over from herdr-spotify.
- MIT, see [LICENSE](./LICENSE).

---

## 中文说明

把网易云音乐**桌面版**接进 Herdr 的状态栏：显示正在播放的歌，播放/暂停、上一首/下一首、
切换播放模式，一键播放「每日推荐」和「我喜欢的音乐」。非官方项目，与网易无关，仅支持 macOS。

**需要：** 网易云音乐桌面版（中文界面）、`brew install ungive/media-control/media-control`、
`xcode-select --install`（提供 `/usr/bin/python3` 和 `swiftc`），并在「系统设置 → 隐私与安全性 →
辅助功能」里给 Herdr 打开权限。

**安装：**

1. 把 `mods/netease-mini` 复制到 `~/.config/herdr-app/mods/netease-mini`（文件夹名不要改）。
2. 编译点击工具（只有「每日推荐 / 我喜欢的音乐」需要）：
   `cd ~/.config/herdr-app/mods/netease-mini && swiftc -O nclick.swift -o nclick`
3. 在你的布局文件里（比如底部一行）加上上面英文部分第 3 步的那一行；`statusBlock` 要和这一块的
   `id` 一样。Herdr 自带的布局每次启动会被覆盖，先用 `layout.clone` 复制一份再改。
4. 把 `keys.json` 合并进 `~/.config/herdr-app/keys.json`：⌃⌘M 打开播放器，⌃⌘P 播放/暂停，
   ⌃⌘← / ⌃⌘→ 上一首/下一首。
5. 运行 `herdr-app check ~/.config/herdr-app/mods/netease-mini` 确认通过。

**实验功能：** 「每日推荐 / 我喜欢的音乐」是按网易云 3.1.15 窗口里的固定位置点击的。位置不对时，
在状态栏那一块的 props 里用 `clicks` 改坐标（见英文部分）。测量方法：`./nclick frame` 得到窗口
左上角坐标，按 ⇧⌘4 把十字光标放到按钮上读屏幕坐标，相减即可，按 Esc 取消截图。

**限制：** 网易云不会告诉外部当前的播放模式，所以高亮的是在这里最后选的模式；不提供心动模式；
系统「正在播放」偶尔会暂时丢掉网易云，这时状态栏显示「网易云音乐」，按钮照常可用。
