const accents = [
  ["Copper", "#f58d50"],
  ["Honey", "#f4be43"],
  ["Mint", "#37c49b"],
  ["Lagoon", "#26bacc"],
  ["Ocean", "#538cf6"],
  ["Iris", "#9b7df8"],
  ["Orchid", "#d66ae1"],
  ["Rose", "#ef647c"],
];
const validAccent = (c) =>
  /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : defaults.accent;
let lastAppearance = "";
let lastLight;
function appearance(options) {
  const c = validAccent(options.accent),
    light = !!options.light;
  const stamp = [c, light, !!options.snow].join("/");
  if (lastAppearance === stamp) return;
  lastAppearance = stamp;
  const body = document.body;
  if (light !== lastLight) {
    lastLight = light;
    document.documentElement.style.backgroundColor = light
      ? "#f1f3f7"
      : "#19191c";
    send("surface", { light });
  }
  body.classList.toggle("light", light);
  const set = (k, v) => body.style.setProperty("--" + k, v);
  const mix = (other, percent) =>
    "color-mix(in srgb, " + c + " " + percent + "%, " + other + ")";
  const rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const luminance = rgb.reduce(
    (s, x, i) =>
      s +
      [0.2126, 0.7152, 0.0722][i] *
        (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4),
    0,
  );
  const readable = light
    ? luminance > 0.18
      ? mix("#11131a", Math.round(100 * Math.sqrt(0.14 / luminance)))
      : c
    : luminance < 0.32
      ? mix("white", Math.round(43 + 80 * luminance))
      : c;
  set("accent", readable);
  set("primary", c);
  set("primaryInk", luminance > 0.19 ? "#14151a" : "#ffffff");
  set("wash", mix("var(--base)", light ? 15 : 19));
  set("active", mix("var(--base)", light ? 23 : 28));
  set("outline", mix("var(--edge)", 60));
  if (c !== defaults.accent) {
    set("base", mix(light ? "#ffffff" : "#14151a", light ? 2 : 4));
    set("side", mix(light ? "#f6f7fa" : "#191a20", light ? 6 : 7));
    set("bar", mix(light ? "#f9fafb" : "#1d1e24", 5));
    set("hover", mix(light ? "#f0f0f5" : "#292a30", 9));
  } else
    for (const k of ["base", "side", "bar", "hover"])
      body.style.removeProperty("--" + k);
  const snow = $("#snow");
  snow.hidden = !options.snow;
  if (!options.snow) snow.replaceChildren();
  else if (!snow.childElementCount) {
    for (let i = 0; i < 32; i++) {
      const f = document.createElement("i");
      f.textContent = "❄";
      f.style.cssText =
        "left:" +
        ((i * 37.93) % 100) +
        "%;font-size:" +
        (10 + ((i * 11) % 15)) +
        "px;opacity:" +
        (0.09 + ((i * 13) % 14) / 100) +
        ";animation-duration:" +
        (17 + ((i * 5) % 19)) +
        "s;animation-delay:-" +
        ((i * 2.67) % 30) +
        "s;--drift:" +
        (((i * 23) % 107) - 53) +
        "px";
      snow.append(f);
    }
  }
}
function colourPicker() {
  return (
    '<div class="paletteHead"><span>App colour</span><small id="colourName"></small></div><div class="palette">' +
    accents
      .map(
        ([name, c]) =>
          '<button type="button" aria-label="' +
          name +
          '" title="' +
          name +
          '" data-accent="' +
          c +
          '" style="--swatch:' +
          c +
          '">' +
          icon("check") +
          "</button>",
      )
      .join("") +
    '<label class="customTint">Custom<input type="color" id="customColour" value="' +
    validAccent(prefs.accent) +
    '" aria-label="Custom app colour"></label></div>'
  );
}
function setupAppearance(el) {
  const input = $("#customColour");
  const read = () => ({
    accent: input.value,
    ...Object.fromEntries(
      $$("[data-pref]").map((f) => [f.dataset.pref, f.checked]),
    ),
  });
  function update() {
    const v = read();
    $("#colourName").textContent =
      accents.find(([, c]) => c === v.accent)?.[0] || v.accent.toUpperCase();
    for (let b of $$("[data-accent]"))
      b.setAttribute("aria-pressed", String(b.dataset.accent === v.accent));
    appearance(v);
  }
  for (let b of $$("[data-accent]"))
    b.onclick = () => {
      input.value = b.dataset.accent;
      update();
    };
  for (let field of $$("[data-pref],#customColour")) field.oninput = update;
  update();
  return read;
}

const pad = $("#notepad"),
  paper = $("#paper"),
  docs = [];
let note = null,
  editor = null,
  engine = null,
  engineLoad = null,
  untitled = 0,
  savePending = false,
  askingNote = false;
const languages = {
  "Plain Text":
    "txt text log csv tsv srt vtt nfo asc list datatxt lock conf cfg env gitignore gitattributes editorconfig bat cmd gradle hcl tf psd1 gd r pl ex exs zig vue svelte php tex proto graphql",
  JavaScript: "js jsx mjs cjs",
  TypeScript: "ts cts mts",
  TSX: "tsx",
  HTML: "html htm xhtml",
  CSS: "css scss less",
  JSON: "json jsonc jsonl ndjson geojson ipynb code-workspace",
  XML: "xml svg xaml csproj vbproj fsproj props targets plist resx rss xslt xsd slnx",
  SQL: "sql",
  YAML: "yaml yml",
  Markdown: "md mdx markdown",
  Rust: "rs",
  Python: "py pyw pyi",
  C: "c",
  "C++": "cpp cxx cc h hpp hh hxx ino",
  "C#": "cs csx",
  Java: "java",
  Kotlin: "kt kts",
  Dart: "dart",
  Lua: "lua",
  Luau: "luau",
  PowerShell: "ps1 psm1",
  Shell: "sh bash zsh fish bashrc zshrc",
  Go: "go",
  TOML: "toml",
  INI: "ini properties",
  Ruby: "rb",
  Dockerfile: "dockerfile",
  Swift: "swift",
  Diff: "diff patch",
};
const langByExt = Object.fromEntries(
  Object.entries(languages).flatMap(([lang, exts]) =>
    exts.split(" ").map((e) => [e, lang]),
  ),
);
const specialFiles = {
  readme: "Markdown",
  license: "Plain Text",
  licence: "Plain Text",
  authors: "Plain Text",
  changelog: "Markdown",
  makefile: "Plain Text",
  dockerfile: "Dockerfile",
  gemfile: "Ruby",
  rakefile: "Ruby",
  procfile: "Plain Text",
  "cargo.lock": "TOML",
};
function inferLanguage(name) {
  const key = name.toLowerCase();
  if (Object.hasOwn(specialFiles, key)) return specialFiles[key];
  if (key.startsWith(".env.")) return "INI";
  const ext = key.includes(".") ? key.split(".").pop() : "";
  return Object.hasOwn(langByExt, ext) ? langByExt[ext] : null;
}
function opensInEditor(r) {
  return !!(prefs.editOnOpen && r && !r.dir && inferLanguage(r.name));
}
const hasEdits = () => docs.some((d) => d.dirty);
const docName = (d) => (d.path ? d.path.split("\\").pop() : d.name);
const noteHome = () =>
  note?.path ? parent(note.path) : cur.global || cur.tag ? home : cur.path;
function protect() {
  send("protectNote", { dirty: hasEdits() || savePending });
}
async function initEngine() {
  if (!engineLoad)
    engineLoad = api("editorEngine")
      .then(() => {
        engine = window.ferrumCode;
        if (!engine) throw Error("Editor could not load.");
      })
      .catch((e) => {
        engineLoad = null;
        throw e;
      });
  await engineLoad;
}
function refreshStatus() {
  if (!note) return;
  const state = note.state,
    sel = state.selection.main,
    line = state.doc.lineAt(sel.head);
  $("#lineInfo").textContent =
    "Ln " +
    line.number +
    ", Col " +
    (sel.head - line.from + 1) +
    (sel.empty ? "" : " (" + (sel.to - sel.from) + ")");
  $("#noteState").textContent = savePending
    ? "Saving…"
    : note.dirty
      ? "Modified"
      : note.path
        ? "Saved"
        : "Untitled";
  pad.classList.toggle("dirty", note.dirty);
  $("#noteFormat").textContent =
    (note.bom ? "UTF-8 BOM" : "UTF-8") +
    "  ·  " +
    (note.eol === "\r\n" ? "CRLF" : note.eol === "\r" ? "CR" : "LF");
  $("#noteLang").textContent = note.large ? "Plain Text (large)" : note.lang;
}
function docBadge(d) {
  const [text, col] = {
    JavaScript: ["JS", "#e7c453"],
    TypeScript: ["TS", "#61aafb"],
    TSX: ["TS", "#56d2ed"],
    Python: ["Py", "#eacb72"],
    Rust: ["Rs", "#f09b68"],
    JSON: ["{}", "#e9c068"],
    HTML: ["<>", "#ed8564"],
    CSS: ["#", "#85aaff"],
    Markdown: ["M", "#89bafa"],
    Lua: ["Lu", "#a99bff"],
    Luau: ["Lu", "#75aaff"],
    "C#": ["C#", "#b89df9"],
    "C++": ["C+", "#73a6ed"],
    "Plain Text": ["≡", "var(--muted)"],
  }[d.lang] || ["<>", "var(--accent)"];
  return (
    '<span class="docBadge" style="color:' + col + '">' + esc(text) + "</span>"
  );
}
function paintDocs() {
  const list = $("#editTabs");
  list.innerHTML = docs
    .map(
      (d, i) =>
        '<button role="tab" aria-selected="' +
        (d === note) +
        '" class="edTab ' +
        (d === note ? "chosen" : "") +
        '" data-doc="' +
        i +
        '" title="' +
        esc(d.path || d.name) +
        '">' +
        docBadge(d) +
        '<span class="trunc">' +
        esc(docName(d)) +
        '</span><b class="' +
        (d.dirty ? "unsaved" : "") +
        '" title="Close file"></b></button>',
    )
    .join("");
  list
    .querySelector(".chosen")
    ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  refreshStatus();
}
function editorTools() {
  $("#padWindow").innerHTML =
    btn("noteNew", "add", "New file  ·  Ctrl+N") +
    btn(
      "noteExpand",
      pad.classList.contains("full") ? "restore" : "expand",
      "Expand or dock  ·  Ctrl+Shift+Enter",
    ) +
    btn("noteHide", "minus", "Hide editor and keep tabs open");
  $("#padBar").innerHTML =
    btn("noteOpen", "folder", "Open file  ·  Ctrl+O") +
    btn("noteSave", "save", "Save  ·  Ctrl+S", "Save", "primary") +
    btn("noteSaveAs", "saveAs", "Save as  ·  Ctrl+Shift+S") +
    '<span class="grow trunc editorPath" title="' +
    esc(note.path || "New file") +
    '">' +
    esc(note.path ? parent(note.path) : "") +
    "</span>" +
    btn(
      "noteWrap",
      "wrap",
      "Word wrap  ·  Alt+Z",
      "",
      prefs.noteWrap ? "on" : "",
    ) +
    btn("noteFind", "search", "Find and replace  ·  Ctrl+F") +
    btn("noteMore", "more", "Editor commands");
}
function syncState(update) {
  if (!note || update.view !== editor) return;
  note.state = update.state;
  if (update.docChanged) {
    scheduleDrafts();
    const dirty = !update.state.doc.eq(note.saved);
    if (note.dirty !== dirty) {
      note.dirty = dirty;
      paintDocs();
      protect();
    }
  }
  if (update.selectionSet || update.docChanged) refreshStatus();
}
function showDoc(d, focus = true) {
  if (!d || !docs.includes(d)) return;
  hideMenu();
  large = false;
  const change = note !== d,
    wasHidden = pad.hidden;
  if (change && editor && note) {
    note.state = editor.state;
    if (!wasHidden) note.scroll = editor.scrollSnapshot();
  }
  note = d;
  pad.hidden = false;
  if (!editor) editor = engine.mount(paper, d.state);
  else if (change) editor.setState(d.state);
  if (d.wrap !== prefs.noteWrap) {
    engine.setWrap(editor, prefs.noteWrap);
    d.wrap = prefs.noteWrap;
  }
  if (d.modeChanged) {
    engine.setMode(editor, d.lang);
    d.modeChanged = false;
  }
  if ((change || wasHidden) && d.scroll) editor.dispatch({ effects: d.scroll });
  editorTools();
  paintDocs();
  sidebar();
  tools();
  preview();
  editor.requestMeasure();
  if (focus) editor.focus();
}
function loadNote(path = null, raw = "", recovered = null) {
  const bom = raw.startsWith("\uFEFF") ? "\uFEFF" : "";
  const eol = raw.match(/\r\n|\n|\r/)?.[0] || "\r\n";
  const base = raw.slice(bom.length).replace(/\r\n?/g, "\n");
  const lang = inferLanguage(path?.split("\\").pop() || "") || "Plain Text";
  const state = engine.createState(
    recovered ?? base,
    lang,
    prefs.noteWrap,
    syncState,
  );
  const d = {
    path,
    raw,
    eol,
    bom,
    lang,
    state,
    saved:
      recovered == null
        ? state.doc
        : engine.createState(base, lang, prefs.noteWrap, syncState).doc,
    dirty: recovered != null,
    wrap: prefs.noteWrap,
    large: state.doc.length > 1000000,
    name: path ? "" : "Untitled-" + ++untitled,
  };
  if (
    path &&
    docs.length === 1 &&
    !docs[0].path &&
    !docs[0].dirty &&
    !docs[0].state.doc.length
  )
    docs.splice(0, 1);
  docs.push(d);
  showDoc(d);
  protect();
}
function remapEditorPaths(map) {
  for (const d of docs) {
    if (!d.path) continue;
    d.path = map(d.path);
    const lang = inferLanguage(docName(d)) || "Plain Text";
    if (d.lang !== lang) {
      d.lang = lang;
      d.modeChanged = true;
    }
  }
  if (hasEdits()) scheduleDrafts();
  if (note && !pad.hidden) showDoc(note, false);
}
function hidePad() {
  if (editor && note) note.scroll = editor.scrollSnapshot();
  pad.hidden = true;
  pad.classList.remove("full");
  sidebar();
  tools();
  preview();
  cur.list?.focus();
}
async function openInPad(path) {
  if (savePending || askingNote) return;
  try {
    if (!path)
      path = await api("pickNote", { path: noteHome(), saving: false });
    if (!path) return;
    await initEngine();
    let exists = docs.find((d) => same(d.path, path));
    if (exists) return showDoc(exists);
    const file = await api("readNote", { path });
    if (savePending || askingNote) return;
    exists = docs.find((d) => same(d.path, path));
    if (exists) return showDoc(exists);
    loadNote(file.path, file.raw);
  } catch (e) {
    toast(e);
  }
}
async function saveNote(asCopy = false) {
  if (savePending || !note) return false;
  const d = note;
  if (!asCopy && d.path && !d.dirty) return true;
  savePending = true;
  engine.readOnly(editor, true);
  protect();
  refreshStatus();
  try {
    const creating = asCopy || !d.path;
    const dest = creating
      ? await api("pickNote", { path: noteHome(), saving: true })
      : d.path;
    if (!dest) return false;
    if (docs.some((other) => other !== d && same(other.path, dest)))
      throw Error("That file is already open in another tab.");
    const doc = d.state.doc;
    const raw = doc.eq(d.saved)
      ? d.raw
      : d.bom + doc.toString().replaceAll("\n", d.eol);
    await api("writeNote", {
      path: dest,
      raw,
      original: creating ? null : d.raw,
    });
    Object.assign(d, {
      path: dest,
      raw,
      saved: doc,
      dirty: !doc.eq(d.state.doc),
    });
    const lang = inferLanguage(docName(d)) || "Plain Text";
    if (lang !== d.lang) {
      d.lang = lang;
      engine.setMode(editor, lang);
    }
    for (const a of tab.panes)
      if (!a.global && !a.tag && same(a.path, parent(dest))) load(a);
    editorTools();
    paintDocs();
    writeDrafts().catch(toast);
    toast("Saved " + docName(d));
    return !d.dirty;
  } catch (e) {
    toast(e);
    return false;
  } finally {
    savePending = false;
    engine.readOnly(editor, false);
    protect();
    refreshStatus();
    editor.focus();
  }
}
async function canClose(d) {
  if (!d.dirty) return true;
  if (savePending || askingNote || dlg.open) return false;
  showDoc(d);
  askingNote = true;
  try {
    let discard = false;
    const answer = await dialog(
      "Save your changes?",
      docName(d) + " has unsaved edits.",
      "Save",
      null,
      "",
      () => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "danger";
        b.textContent = "Discard";
        b.id = "discardNote";
        b.onclick = () => {
          discard = true;
          dlg.close("cancel");
        };
        $("#actions").insertBefore(b, $("#actions .primary"));
      },
    );
    $("#discardNote")?.remove();
    return discard || (answer !== null && (await saveNote()));
  } finally {
    askingNote = false;
  }
}
async function closeDoc(d = note) {
  if (!d || savePending || askingNote || !(await canClose(d))) return;
  const i = docs.indexOf(d);
  if (i < 0) return;
  docs.splice(i, 1);
  writeDrafts().catch(toast);
  if (!docs.length) {
    editor.destroy();
    editor = null;
    note = null;
    hidePad();
  } else if (d === note) showDoc(docs[Math.min(i, docs.length - 1)]);
  else paintDocs();
  protect();
}
const veil = $("#veil");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let closing = false,
  checkingExit = false,
  frameSent = false;
let opening = true,
  launchFrame = null,
  preparing = false;
const waitFrame = () =>
  Promise.race([
    new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    ),
    new Promise((done) => setTimeout(done, 70)),
  ]);

// Capture the themed file list while the outer window is still hidden.
// Cover it before revealing the native window, then unwind the same shader.
async function prepareFirstFrame(content = Promise.resolve()) {
  if (preparing) return;
  preparing = true;
  try {
    if (!reduceMotion.matches && veil.animate) {
      await Promise.race([content, new Promise((r) => setTimeout(r, 95))]);
      await waitFrame();
      launchFrame = await prepareVortex(true);
      veil.hidden = false;
      document.body.inert = true;
      await waitFrame();
    } else await waitFrame();
  } finally {
    if (!closing && !frameSent) {
      frameSent = true;
      send("firstFrame");
    }
  }
}
function startupError(error) {
  prepareFirstFrame();
  toast(error);
}
async function enterFerrum() {
  if (closing) return;
  try {
    veil.hidden = true;
    if (launchFrame && !reduceMotion.matches)
      await playCollapse(true, launchFrame);
  } finally {
    launchFrame = null;
    opening = false;
    if (!closing) document.body.inert = false;
  }
}
async function leaveFerrum(minimized) {
  closing = true;
  document.body.inert = true;
  if (
    opening ||
    minimized ||
    document.hidden ||
    reduceMotion.matches ||
    !veil.animate
  )
    return;
  veil.hidden = true;
  hideMenu();
  await playCollapse();
}
async function requestExit(minimized = false) {
  if (closing || checkingExit) return;
  if (processing || savePending)
    return toast("Wait for the file operation to finish.");
  if (askingNote || dlg.open) return;
  checkingExit = true;
  try {
    for (const d of [...docs]) if (!(await canClose(d))) return;
    try {
      saveSession();
      await writeDrafts([], true).catch(toast);
      await leaveFerrum(minimized);
    } finally {
      send("close");
    }
  } finally {
    checkingExit = false;
  }
}
async function padAction(cmd, row) {
  if (savePending || askingNote) return;
  if (cmd === "noteLicenses") {
    const text = await api("editorLicenses");
    return dialog(
      "Editor licences",
      "Ferrum Editor uses CodeMirror and Lezer.",
      "Done",
      null,
      '<pre style="max-height:45vh;overflow:auto;white-space:pre-wrap;user-select:text">' +
        esc(text) +
        "</pre>",
      null,
      true,
    );
  }
  if (cmd === "editNote") {
    if (row && !row.dir) return openInPad(row.path);
    return;
  }
  if (cmd === "noteOpen") return openInPad();
  await initEngine();
  switch (cmd) {
    case "notepad":
      return note ? showDoc(note) : loadNote();
    case "noteNew":
      return loadNote();
    case "noteSave":
      return saveNote();
    case "noteSaveAs":
      return saveNote(true);
    case "noteWrap":
      prefs.noteWrap = !prefs.noteWrap;
      save();
      showDoc(note);
      return;
    case "noteExpand":
      pad.classList.toggle("full");
      editorTools();
      editor.requestMeasure();
      editor.focus();
      return;
    case "noteHide":
      return hidePad();
    case "noteClose":
      return closeDoc();
    case "noteLine": {
      const target = note,
        total = target.state.doc.lines;
      const here = target.state.doc.lineAt(target.state.selection.main.head);
      const val = await dialog(
        "Go to line",
        "Enter a line from 1 to " +
          total +
          " and an optional column, such as 12:5.",
        "Go",
        String(here.number),
        "",
        (_, accept) => {
          const valid = () => {
            const match = /^(\d+)(?::([1-9]\d*))?$/.exec(
              $("#name").value.trim(),
            );
            accept.disabled =
              !match || Number(match[1]) < 1 || Number(match[1]) > total;
          };
          $("#name").oninput = valid;
          valid();
        },
      );
      $("#name").oninput = null;
      if (note !== target || val == null) return;
      const [n, col = 1] = val.trim().split(":").map(Number);
      if (n >= 1 && n <= total) engine.jump(editor, n, col);
      return;
    }
    case "noteFind":
      engine.openSearchPanel(editor);
      return;
    case "noteMore":
      return dropdown($("#padBar [data-do=noteMore]"), [
        ["add", "New file", "noteNew", "Ctrl+N"],
        ["folder", "Open file…", "noteOpen", "Ctrl+O"],
        ["saveAs", "Save as…", "noteSaveAs", "Ctrl+Shift+S"],
        null,
        ["search", "Find and replace", "noteFind", "Ctrl+F"],
        ["right", "Go to line…", "noteLine", "Ctrl+G"],
        ["wrap", "Toggle word wrap", "noteWrap", "Alt+Z"],
        ["close", "Close file", "noteClose", "Ctrl+W"],
      ]);
  }
}
function padShortcut(e) {
  const k = e.key.toLowerCase();
  if (e.ctrlKey && e.altKey && k === "n") {
    e.preventDefault();
    padAction("notepad");
    return true;
  }
  if (large) return false;
  if (!pad.contains(e.target)) {
    if (e.ctrlKey && k === "e" && e.target.tagName !== "INPUT") {
      e.preventDefault();
      action("editNote");
      return true;
    }
    if (e.ctrlKey && k === "s" && !pad.hidden) {
      e.preventDefault();
      saveNote(e.shiftKey);
      return true;
    }
    return false;
  }
  if (e.defaultPrevented) return true;
  if (e.ctrlKey && k === "tab") {
    e.preventDefault();
    showDoc(
      docs[
        (docs.indexOf(note) + (e.shiftKey ? -1 : 1) + docs.length) % docs.length
      ],
    );
    return true;
  }
  const cmd = e.ctrlKey
    ? {
        s: e.shiftKey ? "noteSaveAs" : "noteSave",
        f: "noteFind",
        o: "noteOpen",
        n: "noteNew",
        w: "noteClose",
        g: "noteLine",
        enter: e.shiftKey ? "noteExpand" : null,
      }[k]
    : e.altKey && k === "z"
      ? "noteWrap"
      : null;
  if (cmd) {
    e.preventDefault();
    padAction(cmd);
  } else if (k === "escape") {
    hideMenu();
    if (engine.closeSearchPanel(editor)) editor.focus();
    else if (pad.classList.contains("full")) padAction("noteExpand");
    else cur.list?.focus();
  }
  return true;
}
$("#editTabs").onclick = (e) => {
  const item = e.target.closest("[data-doc]");
  if (!item || savePending || askingNote) return;
  const d = docs[+item.dataset.doc];
  if (e.target.closest("b")) closeDoc(d);
  else showDoc(d);
};
$("#editTabs").onauxclick = (e) => {
  const b = e.target.closest("[data-doc]");
  if (e.button === 1 && b) closeDoc(docs[+b.dataset.doc]);
};
$("#editTabs").onwheel = (e) => {
  if (e.deltaY) {
    e.preventDefault();
    $("#editTabs").scrollLeft += e.deltaY;
  }
};
const handle = $("#padResize");
handle.onpointerdown = (e) => {
  if (!e.button) handle.setPointerCapture(e.pointerId);
};
handle.onpointermove = (e) => {
  if (!handle.hasPointerCapture(e.pointerId)) return;
  const box = $("#space").getBoundingClientRect();
  const w = Math.max(320, Math.min(box.width - 205, box.right - e.clientX));
  pad.style.setProperty("--padWidth", ((100 * w) / box.width).toFixed(2) + "%");
};
