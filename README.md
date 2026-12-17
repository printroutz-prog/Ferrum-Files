# Ferrum Files 0.3.3

[Download for Windows](https://printroutz-prog.github.io/PringleZ/#ferrum) · [Code signing policy](SIGNING.md) · [GPLv3](LICENSE)

Ferrum Files is a Rust desktop file manager with tabs, split panes, file previews, folder sizes, tags, bulk renaming and a built-in code editor. The current pre-release is unsigned. To uninstall, close Ferrum and delete its standalone executable. Local settings and WebView data can be removed from %LOCALAPPDATA%\Ferrum Files.

Copyright 2026 PringleZ. Original project code is distributed under GNU GPL version 3 only, without warranty. See [LICENSE](LICENSE). Third-party components retain their own licences, including the [editor notices](src/EDITOR-LICENSES.txt).

Windows x64 pre-release built in Rust with an embedded HTML, CSS and JavaScript interface using the Windows WebView2 runtime. All interface assets are bundled in the executable.

The title bar shows the build version beside PRE-RELEASE. On launch, the file manager unfolds out of a glowing black hole. On exit, the window twists back into it. The effect uses a single frame from the app's own WebView in memory, with no capture of the desktop and no image written to disk. There is a simpler animation for systems without WebGL or when the frame isn't available in time. Windows' reduced-motion preference skips these animations. Closing waits for any unsaved editor decisions first.

## Ferrum Editor

Double-click a text or source file inside Ferrum Files to open it in the built-in editor. Selecting the file and pressing Enter does the same. Right-click and choose **Open with Windows default** for a one-off exception, or disable **Open text and code in Ferrum Editor** in Settings. This preference applies inside Ferrum only. You can also choose **Editor** in the sidebar or press **Ctrl+Alt+N**. Use **Ctrl+E** to try editing a file with an unrecognised extension.

Each document has a separate tab, cursor position and undo history. Drag the divider to resize the editor, expand it for a wider view, or use the minus button to hide it without closing files. An accent dot marks unsaved work. Ferrum asks about unsaved documents when closing normally. Save before shutting down Windows as there is no crash recovery.

| Shortcut while editing | Action |
| --- | --- |
| Ctrl+N / Ctrl+O | New tab / open file |
| Ctrl+S / Ctrl+Shift+S | Save / save a new copy |
| Ctrl+W / Ctrl+Tab | Close document / switch document |
| Ctrl+F / Ctrl+H | Find and replace |
| Ctrl+G | Go to a line or line and column, e.g. 12:5 |
| Ctrl+Space | Show completions |
| Ctrl+/ | Toggle comment in supported languages |
| Alt+Z | Toggle word wrap |
| Tab / Shift+Tab | Indent / outdent |

The editor uses CodeMirror, loaded locally on demand. Highlighting covers common languages including Rust, JavaScript, Python, C#, Lua and Luau. Some formats use plain text. Files over one million characters open without syntax highlighting. Editing supports UTF-8 files up to 4 MB. Save as requires an unused name. New documents use Windows line endings. Existing documents keep their UTF-8 byte order mark and use the first line ending found. Saving checks for outside edits and asks you to save a separate copy on conflict.

## Appearance

Open **Settings**. Select one of eight accent colours or use the custom colour picker. Turn on **Falling snowflakes** for animated snow behind the file list. Windows reduced-motion preferences can pause the snow. Use Apply to remember your choices or Cancel to revert the preview.

## File manager

- Ctrl+L edits the address. Ctrl+T opens a tab. F3 splits the window. F6 copies selected items to the other pane and Shift+F6 moves them.
- Ctrl+F searches the current directory tree. Ctrl+Shift+F builds a filename index of accessible local fixed drives in memory. The first scan takes time. F5 rebuilds it. Clear index releases it. PC search displays up to 500 matches and folder search up to 5,000.
- Sizes calculates folder totals on demand. Inaccessible locations and junctions may be skipped. Right-click a folder to set its colour. Tags and folder colours use local path-based metadata and may need updating after external moves.
- F2 renames an item or opens a bulk rename preview for multiple selected items. Ctrl+D adds a bookmark. Space opens a quick preview. Alt+P toggles the preview panel.
- Single-window mode reuses Ferrum Files when its executable receives a folder path. It leaves Windows folder associations alone.

Preferences and WebView2 data are under `%LOCALAPPDATA%\Ferrum Files`.

## Build

Use a recent stable Rust MSVC toolchain supporting edition 2024, Visual Studio C++ build tools and the Windows SDK. The runtime needs WebView2. From the extracted source directory run the following commands.

```powershell
cargo test --locked --release
cargo build --locked --release
```

The generated program is `target\release\ferrum-files.exe`. The Rust tests create disposable files under target. No separate JavaScript build step is required. The custom icon comes from the supplied Ferrum artwork.

To change the editor engine, install Node.js and run `npm ci` followed by `npm run build` from the editor folder before rebuilding the Rust executable. This regenerates the bundled script and third-party notices under src. The editor licences are also available in Ferrum's More menu.

