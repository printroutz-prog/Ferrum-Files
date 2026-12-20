"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icons = {
  notepad: "e70b",
  save: "e74e",
  saveAs: "e792",
  wrap: "e8e4",
  restore: "e923",
  home: "e80f",
  desktop: "e7f4",
  down: "e896",
  doc: "e8a5",
  photo: "eb9f",
  music: "ec4f",
  video: "e714",
  folder: "e8b7",
  drive: "eda2",
  add: "e710",
  minus: "e921",
  max: "e922",
  close: "e8bb",
  back: "e72b",
  forward: "e72a",
  up: "e74a",
  refresh: "e72c",
  right: "e76c",
  left: "e76b",
  arrow: "e70d",
  rise: "e70e",
  search: "e721",
  copy: "e8c8",
  cut: "e8c6",
  paste: "e77f",
  rename: "e8ac",
  delete: "e74d",
  split: "e89f",
  preview: "e8a1",
  more: "e712",
  grid: "e80a",
  list: "ea37",
  settings: "e713",
  sort: "e8cb",
  tag: "e8ec",
  star: "e734",
  fav: "e735",
  pin: "e718",
  unpin: "e77a",
  bookmark: "e8a4",
  expand: "e740",
  newfolder: "e8f4",
  hidden: "ed1a",
  check: "e73e",
  pc: "e7f8",
  link: "e71b",
  open: "e8a7",
  info: "e946",
  size: "e9d9",
  panel: "e700",
  recent: "e81c",
  stop: "e71a",
  color: "e790",
  file: "e7c3",
  send: "e724",
};
const icon = (k, cls = "") =>
  '<i aria-hidden="true" class="ico ' +
  cls +
  '">&#x' +
  (icons[k] || icons.file) +
  ";</i>";
const btn = (id, k, h, label = "", cls = "", disabled = false) =>
  '<button type="button" data-do="' +
  id +
  '" class="' +
  (label ? "" : "icon ") +
  cls +
  '" title="' +
  esc(h) +
  '" aria-label="' +
  esc(h) +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  icon(k) +
  label +
  "</button>";
const sep = '<i class="sep"></i>',
  grow = '<div class="grow"></div>';
const colors = [
  "#F4B551",
  "#FF815E",
  "#E57097",
  "#B18BF6",
  "#6DAAF9",
  "#4FCAC7",
  "#71C883",
  "#A5ADBE",
];
const palette = [
  "#f9c46b",
  "#ff956f",
  "#f993b8",
  "#bf9cfb",
  "#8bb9ff",
  "#67dfda",
  "#88d995",
  "#b7c4d6",
];
function folder(c = 0) {
  c = +c || 0;
  return (
    '<svg viewBox="0 0 28 25"><path fill="' +
    colors[c] +
    '" d="M1 5a3 3 0 0 1 3-3h6c2 0 3 3.6 5 3.6h9a3 3 0 0 1 3 3V19a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3Z"/><path fill="#fffeee" opacity=".85" d="M3 8h22v9H3z"/><path fill="' +
    palette[c] +
    '" d="M1 11q0-2 2-2h22q2 0 2 2v8q0 3-3 3H4q-3 0-3-3z"/><path fill="' +
    colors[c] +
    '" opacity=".45" d="M1 18l26-5v6q0 3-3 3H4q-3 0-3-3z"/></svg>'
  );
}
const groups = {
  Image: "png jpg jpeg webp bmp gif avif svg heic tiff",
  Video: "mp4 mov mkv avi webm wmv",
  Audio: "mp3 wav flac m4a ogg",
  Code: "js jsx ts tsx rs cpp py html lua css c h go json cs xml toml yml yaml ps1 php rb java sql",
  Archive: "zip 7z rar gz tar jar",
  Text: "txt log ini",
  Spreadsheet: "csv xls xlsx ods",
  Document: "doc docx odt rtf",
  Presentation: "ppt pptx",
  PDF: "pdf",
  Application: "exe msi",
  Shortcut: "lnk url",
  Markdown: "md",
};
const types = Object.fromEntries(
  Object.entries(groups).flatMap(([k, s]) => s.split(" ").map((e) => [e, k])),
);
function art(r) {
  if (r.dir)
    return folder(
      prefs.colors[r.path] ??
        ([0, 4, 5, 0, 3, 2, 1][places.findIndex((a) => same(a[1], r.path))] ||
          0),
    );
  const color =
    {
      Image: "#b09af6",
      Video: "#ee9274",
      Audio: "#ee8eb4",
      Code: "#78c7cf",
      Archive: "#eab464",
      Spreadsheet: "#6ccd91",
      Document: "#729ffe",
      PDF: "#fb7e79",
      Application: "#8aa9fa",
      Presentation: "#f69164",
      Markdown: "#85b4ff",
    }[r.type] || "#a1acbd";
  const path =
    {
      Image: "M6 18l4-5 3 3 2-2 3 4M14 10a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
      Video: "M10 10l6 4-6 4z",
      Code: "M9 11l-3 3 3 3m6-6 3 3-3 3m-2-7-2 8",
      Audio: "M11 16V9l5-1v7M11 16a2 2 0 1 1-2-2h2m5 1a2 2 0 1 1-2-2h2",
      Archive: "M10 4h2m-1 3h2m-3 3h2m-1 3h2m-3 3h3v3h-3z",
      Spreadsheet: "M7 10h10v8H7zM7 14h10m-5-4v8",
      Application: "M7 10h10v8H7zM7 13h10",
    }[r.type] || "M7 11h8m-8 3h10m-10 3h6";
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="' +
    color +
    '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path fill="' +
    color +
    '20" d="M5 2h9l6 6v12q0 2-2 2H5q-2 0-2-2V4q0-2 2-2Z"/><path d="M14 2v5q0 1 1 1h5M' +
    path.slice(1) +
    '"/></svg>'
  );
}
let seq = 0,
  pending = new Map();
function send(cmd, data = {}) {
  window.ipc.postMessage(JSON.stringify({ cmd, ...data }));
}
function api(cmd, data = {}) {
  return new Promise((ok, no) => {
    let id = ++seq;
    pending.set(id, { ok, no });
    send(cmd, { ...data, id });
  });
}
function receive(id, v, e) {
  let cb = pending.get(id);
  pending.delete(id);
  if (cb) e ? cb.no(Error(e)) : cb.ok(v);
}
let toastTimer;
function toast(msg) {
  let t = $("#toast");
  t.textContent = String(msg?.message || msg);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3600);
}
window.onunhandledrejection = (e) => toast(e.reason);
const defaults = {
  restore: true,
  thumbnails: true,
  accent: "#f58d50",
  snow: false,
  noteWrap: false,
  editOnOpen: true,
  light: false,
  hidden: false,
  compact: false,
  single: true,
  sidebar: true,
  bookbar: true,
  grid: false,
  tools: true,
  preview: false,
  details: true,
  tagMenu: true,
  colorMenu: true,
  transferMenu: true,
  pins: [],
  marks: [],
  tags: {},
  colors: {},
};
let prefs = { ...defaults },
  places = [],
  disks = [],
  home,
  tabs = [],
  tab,
  cur,
  serial = 0,
  large = false,
  processing = false,
  lastPreview = "",
  pv = 0,
  cut = [],
  timer;
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
const join = (p, n) => p.replace(/\\$/, "") + "\\" + n;
const parent = (p) =>
  p.replace(/\\$/, "").includes("\\")
    ? p
        .replace(/\\$/, "")
        .replace(/\\[^\\]+$/, "")
        .replace(/^([a-z]:)$/i, "$1\\")
    : p;
const label = (p) =>
  places.find((a) => same(p, a[1]))?.[0] ||
  p.split("\\").filter(Boolean).pop() ||
  p;
const title = (a) =>
  a.tag ? "#" + a.tag : a.global ? "This PC" : label(a.path);
const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const coll = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});
function bytes(n) {
  if (n == null) return "—";
  let i = 0;
  while (n >= 1024 && i < 5) {
    n /= 1024;
    i++;
  }
  return +n.toFixed(i ? 1 : 0) + " " + ["B", "KB", "MB", "GB", "TB", "PB"][i];
}
function save() {
  send("save", { prefs });
}
function selected(a = cur) {
  return !a.sel.size
    ? []
    : a.sel.size === 1
      ? [a.byPath?.get(a.sel.values().next().value)].filter(Boolean)
      : a.rows.filter((r) => a.sel.has(r.path));
}
function inDownloads(a) {
  const path = places.find((p) => p[2] === "down")?.[1];
  return (
    !!path &&
    !a.global &&
    !a.tag &&
    same(a.path.replace(/\\$/, ""), path.replace(/\\$/, ""))
  );
}
function pane(path) {
  return {
    id: ++serial,
    path,
    q: "",
    tag: "",
    global: false,
    sel: new Set(),
    rows: [],
    all: [],
    back: [],
    next: [],
    folderOrder: { key: "name", dir: 1 },
    downloadOrder: { key: "created", dir: -1 },
    get order() {
      return inDownloads(this) ? this.downloadOrder : this.folderOrder;
    },
    scroll: 0,
    token: 0,
    grid: prefs.grid,
    anchor: -1,
  };
}
function newTab(p = home) {
  const a = pane(p);
  tab = { panes: [a], active: a };
  tabs.push(tab);
  activate(tab);
  return load(a);
}
function activate(t) {
  if (!t) return;
  const switching = tab !== t;
  tab = t;
  cur = t.active;
  $("#search").value = cur.q;
  render();
  if (switching)
    for (const a of t.panes)
      if (
        a.baseline &&
        !a.q &&
        !a.filter &&
        !a.global &&
        !a.tag &&
        !a.busy &&
        !a.sizing
      )
        load(a, false, true);
}
function closeTab(t = tab) {
  if (processing) return toast("Wait for the file operation to finish.");
  if (tabs.length === 1) {
    if (!same(cur.path, home) || cur.tag || cur.global) go(home);
    else requestExit();
    return;
  }
  t.panes.forEach(stop);
  const i = tabs.indexOf(t);
  tabs.splice(i, 1);
  activate(t === tab ? tabs[Math.min(i, tabs.length - 1)] : tab);
}
function stop(a) {
  a.token++;
  a.sizing = false;
  clearTimeout(a.poll);
  send("cancel", { channel: a.id * 2 });
  send("cancel", { channel: a.id * 2 + 1 });
}
function switchPane(a) {
  if (a === cur) return;
  cur = tab.active = a;
  $("#search").value = cur.q;
  chromeUI();
  $$(".pane").forEach((el, i) =>
    el.classList.toggle("current", tab.panes[i] === a),
  );
  preview();
}
function split() {
  if (tab.panes.length === 2) {
    stop(tab.panes.find((p) => p !== cur));
    tab.panes = [cur];
    render();
  } else {
    const a = pane(cur.path);
    tab.panes.push(a);
    render();
    load(a);
  }
}
function snap(a) {
  return {
    path: a.path,
    q: a.q,
    tag: a.tag,
    global: a.global,
    filter: a.filter,
  };
}
function go(p, a = cur, extras = {}, history = true) {
  if (!p) return;
  if (history) {
    a.back.push(snap(a));
    a.next = [];
  }
  Object.assign(
    a,
    {
      path: p,
      q: "",
      global: false,
      tag: "",
      filter: null,
      scroll: 0,
      anchor: -1,
    },
    extras,
  );
  a.sel.clear();
  a.downloadOrder = { key: "created", dir: -1 };
  a.all = [];
  a.rows = [];
  a.baseline = [];
  if (a === cur) $("#search").value = a.q;
  load(a);
}
function historyGo(next) {
  const a = cur,
    src = next ? a.next : a.back;
  if (!src.length) return;
  (next ? a.back : a.next).push(snap(a));
  const s = src.pop();
  go(s.path, a, s, false);
}
function entry([name, dir, size, time, folderPath, hidden, created], a) {
  const ext =
    name.lastIndexOf(".") > 0 ? name.split(".").pop().toLowerCase() : "";
  const path = join(folderPath || a.path, name);
  return {
    name,
    path,
    dir,
    size: dir ? null : size,
    time,
    created,
    hidden,
    folderPath,
    type: dir
      ? "Folder"
      : types[ext] || (ext ? ext.toUpperCase() + " file" : "File"),
    tags: prefs.tags[path] || [],
  };
}
async function load(a = cur, reset = false, poll = false) {
  stop(a);
  const token = a.token;
  a.error = "";
  a.note = "";
  a.busy = !poll;
  a.skipped = 0;
  if (!poll && tab.panes.includes(a)) {
    if (!a.all.length) render();
    else if (a === cur) status();
  }
  try {
    const opts = {
      path: a.path,
      q: a.q,
      filter: a.filter,
      hidden: prefs.hidden,
      channel: a.id * 2,
      reset,
    };
    let result;
    if (!a.tag && !a.global && a.q && !a.filter) {
      const q = a.q.toLowerCase().trim().split(/\s+/);
      a.all = (a.baseline || []).filter((r) =>
        q.every((t) => r.name.toLowerCase().includes(t)),
      );
      sortRows(a);
      if (tab.panes.includes(a)) {
        draw(a);
        status();
      }
    }
    if (a.tag) {
      let files = Object.keys(prefs.tags).filter((f) =>
        prefs.tags[f].includes(a.tag),
      );
      result = { rows: files.length ? await api("lookup", { files }) : [] };
    } else if (a.global) result = await api("index", opts);
    else result = await api("list", opts);
    if (token !== a.token || !result) return;
    if (result.path)
      a.path = result.path.replace(/\\$/, "").replace(/^([a-z]:)$/i, "$1\\");
    a.all = result.rows.map((r) => entry(r, a));
    a.skipped = result.skipped;
    if (!a.global && !a.tag && !a.q && !a.filter) a.baseline = a.all;
    if (a.global) {
      a.note =
        (result.running ? "Indexing " : "Indexed ") +
        result.count.toLocaleString() +
        " names" +
        (a.all.length >= 500 ? " · First 500 matches" : "");
      if (result.running) a.poll = setTimeout(() => load(a, false, true), 1400);
    } else if (result.limited) a.note = "First 5,000 matches";
    sortRows(a);
    a.sel = new Set(a.rows.filter((r) => a.sel.has(r.path)).map((r) => r.path));
  } catch (e) {
    if (a.token !== token) return;
    a.error = e.message;
    a.all = a.rows = [];
  }
  if (a.token === token) {
    a.busy = false;
    if (tab.panes.includes(a)) {
      if (poll) {
        draw(a);
        if (a === cur) {
          tools();
          status();
          preview();
        }
      } else render();
    }
  }
}
function sortRows(a) {
  const cursorPath = a.rows[a.cursor]?.path;
  const anchorPath = a.rows[a.anchor]?.path;
  a.rows = a.all.filter(
    (r) => !a.tag || r.name.toLowerCase().includes(a.q.toLowerCase()),
  );
  a.byPath = new Map(a.rows.map((r) => [r.path, r]));
  const { key: k, dir } = a.order;
  a.layout = null;
  a.rows.sort((x, y) => {
    if (k === "created") {
      if ((x.created == null) !== (y.created == null))
        return x.created == null ? 1 : -1;
      return (x.created - y.created) * dir || coll.compare(x.name, y.name);
    }
    if (k !== "size" && x.dir !== y.dir) return x.dir ? -1 : 1;
    if (k === "size" && (x.size == null) !== (y.size == null))
      return x.size == null ? 1 : -1;
    if (k === "name" && x.name.startsWith(".") !== y.name.startsWith("."))
      return x.name.startsWith(".") ? 1 : -1;
    const cmp =
      k === "time" || k === "size"
        ? (x[k] || 0) - (y[k] || 0)
        : coll.compare(x[k], y[k]);
    return cmp * dir || coll.compare(x.name, y.name);
  });
  if (cursorPath)
    a.cursor = Math.max(
      0,
      a.rows.findIndex((r) => r.path === cursorPath),
    );
  if (anchorPath) a.anchor = a.rows.findIndex((r) => r.path === anchorPath);
}
function sort(k) {
  const order = cur.order;
  order.dir =
    order.key === k
      ? -order.dir
      : ["size", "time", "created"].includes(k)
        ? -1
        : 1;
  order.key = k;
  sortRows(cur);
  cur.scroll = 0;
  if (
    k === "size" &&
    !cur.sizing &&
    !cur.global &&
    !cur.tag &&
    cur.rows.some((r) => r.dir && r.size == null)
  )
    sizes(cur);
  render();
}
async function sizes(a = cur) {
  if (a.sizing) {
    a.sizing = false;
    send("cancel", { channel: a.id * 2 + 1 });
    tools();
    status();
    return;
  }
  const token = a.token;
  const queue = a.rows.filter((r) => r.dir && r.size == null);
  a.sizing = true;
  tools();
  for (let i = 0; i < queue.length; i++) {
    a.progress = i + 1 + " / " + queue.length;
    status();
    const r = queue[i];
    const info = await api("sizeOf", { path: r.path, channel: a.id * 2 + 1 });
    if (!info || token !== a.token || !a.sizing) return;
    r.size = info.size;
    r.partial = !!info.skipped;
    if (a.order.key === "size" && (i === queue.length - 1 || i % 10 === 0))
      sortRows(a);
    if (tab.panes.includes(a)) draw(a);
  }
  a.sizing = false;
  tools();
  status();
}
function searchInput() {
  clearTimeout(timer);
  const a = cur;
  const value = $("#search").value;
  stop(a);
  a.q = value;
  a.scroll = 0;
  a.sel.clear();
  $("#clear").hidden = !value && !a.filter;
  timer = setTimeout(
    () => {
      if (a.q === value) {
        if (a.tag) {
          sortRows(a);
          render();
        } else load(a);
      }
    },
    a.global ? 45 : 110,
  );
}
function globalSearch() {
  if (!cur.global) go(home, cur, { global: true, q: cur.q });
  $("#search").focus();
  $("#search").select();
}
function openExternal(p) {
  if (!p) return;
  const t = tabs.find((t) =>
    t.panes.some((a) => same(a.path, p) && !a.global && !a.tag),
  );
  if (t) {
    t.active = t.panes.find((a) => same(a.path, p));
    activate(t);
    go(p);
  } else newTab(p);
}
function render() {
  appearance(prefs);
  document.body.style.setProperty("--row", prefs.compact ? "32px" : "41px");
  $("aside").hidden = !prefs.sidebar;
  chromeUI();
  $("#panes").innerHTML = tab.panes
    .map(
      (a, i) =>
        '<div class="pane ' +
        (cur === a ? "current" : "") +
        '" data-pane="' +
        i +
        '">' +
        (tab.panes.length === 2
          ? '<div class="bar">' +
            btn("up", "up", "Parent folder") +
            '<strong class="trunc grow" title="' +
            esc(a.path) +
            '">' +
            esc(title(a)) +
            "</strong>" +
            btn("here", "link", "Edit path") +
            btn("unsplit", "close", "Close this pane") +
            "</div>"
          : "") +
        (!a.grid
          ? '<div class="cols">' +
            [
              ["name", "Name", ""],
              ["size", "Size", "size"],
              ["type", "Type", "kind"],
              inDownloads(a) && a.order.key !== "time"
                ? ["created", "Downloaded", "date"]
                : ["time", "Modified", "date"],
            ]
              .map(
                ([k, text, c]) =>
                  '<button class="' +
                  c +
                  (a.order.key === k ? " sorted" : "") +
                  '" data-do="sort:' +
                  k +
                  (k === "created"
                    ? '" title="Estimated from the Windows creation date'
                    : "") +
                  '">' +
                  text +
                  (a.order.key === k
                    ? icon(a.order.dir === 1 ? "rise" : "arrow")
                    : "") +
                  "</button>",
              )
              .join("") +
            "</div>"
          : "") +
        '<div class="list" tabindex="0"><div class="canvas"></div></div></div>',
    )
    .join("");
  $$(".pane").forEach((el, i) => {
    const a = tab.panes[i];
    a.el = el;
    a.list = el.querySelector(".list");
    a.canvas = el.querySelector(".canvas");
    el.onpointerdown = () => switchPane(a);
    a.list.onscroll = () => {
      const offset = a.list.scrollTop;
      const needs = Math.floor(a.scroll / a.rh) !== Math.floor(offset / a.rh);
      a.scroll = offset;
      if (needs && !a.drawing) {
        a.drawing = true;
        requestAnimationFrame(() => {
          a.drawing = false;
          draw(a);
        });
      }
    };
    draw(a);
    a.list.scrollTop = a.scroll;
  });
  preview();
}
function chromeUI() {
  syncWatches();
  scheduleSession();
  $("#tabs").innerHTML = tabs
    .map(
      (t, i) =>
        '<button class="tab ' +
        (t === tab ? "active" : "") +
        '" title="' +
        esc(t.active.path) +
        '" data-tab="' +
        i +
        '">' +
        icon(
          t.panes.length === 2
            ? "split"
            : t.active.global
              ? "search"
              : t.active.tag
                ? "tag"
                : same(t.active.path, home)
                  ? "home"
                  : "folder",
        ) +
        "<span>" +
        esc(title(t.active)) +
        '</span><b aria-label="Close tab">×</b></button>',
    )
    .join("");
  $("#tabs .active")?.scrollIntoView({ inline: "nearest" });
  $("#history").innerHTML =
    btn("sidebar", "panel", "Toggle sidebar") +
    btn("back", "back", "Back  ·  Alt+Left", "", "", !cur.back.length) +
    btn("next", "forward", "Forward  ·  Alt+Right", "", "", !cur.next.length) +
    btn("up", "up", "Parent folder  ·  Alt+Up") +
    btn("refresh", "refresh", cur.global ? "Rebuild index" : "Refresh  ·  F5");
  address();
  sidebar();
  tools();
  status();
  $("#search").placeholder = "Search " + title(cur);
  $("#glass").innerHTML = btn(
    "scope",
    cur.global ? "pc" : "search",
    "Search scope",
  );
  $("#clear").innerHTML = btn("clear", "close", "Clear search");
  $("#clear").hidden = !cur.q && !cur.filter;
  $("#find").classList.toggle("filtered", !!cur.filter);
}
function address() {
  const el = $("#address");
  if (el.contains(document.activeElement)) return;
  let p = cur.path,
    steps = [];
  if (cur.global || cur.tag)
    steps.push([p, title(cur), cur.global ? "pc" : "tag"]);
  else {
    for (let i = 0; i < 64; i++) {
      const root = same(p, home) || parent(p) === p;
      steps.unshift([
        p,
        label(p),
        same(p, home) ? "home" : root ? "drive" : "",
      ]);
      if (root) break;
      p = parent(p);
    }
  }
  const pinned = prefs.marks.includes(cur.path);
  el.innerHTML =
    steps
      .map(
        ([path, name, k]) =>
          '<button class="crumb" data-path="' +
          esc(path) +
          '">' +
          (k ? icon(k) : "") +
          "<span>" +
          esc(name) +
          "</span></button>",
      )
      .join(icon("right")) +
    grow +
    btn(
      "mark",
      pinned ? "fav" : "star",
      pinned ? "Remove bookmark" : "Bookmark this folder  ·  Ctrl+D",
      "",
      pinned ? "on" : "",
      !!(cur.global || cur.tag),
    );
  while (
    el.scrollWidth > el.clientWidth + 1 &&
    el.querySelectorAll(".crumb").length > 1
  ) {
    el.children[0].remove();
    el.children[0].remove();
  }
}
function editAddress() {
  const el = $("#address");
  el.innerHTML = '<input spellcheck="false" aria-label="Folder location">';
  const f = el.firstChild;
  f.value = cur.path;
  f.focus();
  f.select();
  f.onblur = () => {
    setTimeout(address, 0);
  };
  f.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      let val = f.value
        .replaceAll("/", "\\")
        .replace(/^"|"$/g, "")
        .replace(/^~(?=\\|$)/, () => home);
      f.blur();
      if (e.key === "Enter" && val) go(val);
      address();
    }
  };
}
function sidebar() {
  const navItem = (name, path, k) =>
    '<button data-path="' +
    esc(path) +
    '" title="' +
    esc(path) +
    '" class="side ' +
    (!cur.tag && !cur.global && same(path, cur.path) ? "on" : "") +
    '">' +
    (prefs.colors[path] != null ? folder(prefs.colors[path]) : icon(k)) +
    "<span>" +
    esc(name) +
    "</span></button>";
  const tags = [...new Set(Object.values(prefs.tags).flat())].sort();
  $("#side").innerHTML =
    '<div class="caption">Favourites</div>' +
    places.map((a) => navItem(...a)).join("") +
    '<button class="side" data-do="bin">' +
    icon("delete") +
    "<span>Recycle Bin</span></button>" +
    prefs.pins.map((p) => navItem(label(p), p, "folder")).join("") +
    '<div class="caption">Devices</div><button class="side ' +
    (cur.global ? "on" : "") +
    '" data-do="global">' +
    icon("pc") +
    "<span>Search this PC</span></button>" +
    disks
      .map(
        (d) =>
          '<button data-path="' +
          esc(d.path) +
          '" class="side drive ' +
          (same(cur.path, d.path) ? "on" : "") +
          '"><div class="pair">' +
          icon("drive") +
          "<span>" +
          esc(d.name) +
          "</span></div>" +
          (d.total
            ? '<div class="meter"><i style="width:' +
              (100 - (100 * d.free) / d.total) +
              '%"></i></div><small>' +
              bytes(d.free) +
              " free of " +
              bytes(d.total) +
              "</small>"
            : "") +
          "</button>",
      )
      .join("") +
    (tags.length
      ? '<div class="caption">Tags</div>' +
        tags
          .map(
            (t) =>
              '<button data-tag="' +
              esc(t) +
              '" class="side ' +
              (cur.tag === t ? "on" : "") +
              '"><i class="dot"></i><span>' +
              esc(t) +
              "</span></button>",
          )
          .join("")
      : "");
  $("#settings").innerHTML =
    btn(
      "notepad",
      "notepad",
      "Ferrum Editor  ·  Ctrl+Alt+N",
      pad.hidden && hasEdits() ? "Editor •" : "Editor",
      "side" + (pad.hidden ? "" : " on"),
    ) + btn("settings", "settings", "Preferences", "Settings", "side");
  let bar = $("#bookmarks");
  bar.hidden = !prefs.bookbar || !prefs.marks.length;
  bar.innerHTML = prefs.marks
    .map(
      (p) =>
        '<button data-path="' +
        esc(p) +
        '" title="' +
        esc(p) +
        '">' +
        folder(prefs.colors[p]) +
        '<span class="trunc">' +
        esc(label(p)) +
        "</span></button>",
    )
    .join("");
}
function tools() {
  let n = cur.sel.size,
    x = !!(cur.tag || cur.global),
    multi = tab.panes.length === 2;
  $("#tools").innerHTML =
    btn(
      "new",
      "add",
      "New folder or file",
      "New " + icon("arrow", "tiny"),
      "primary",
      x,
    ) +
    (prefs.tools
      ? sep +
        btn("cut", "cut", "Cut  ·  Ctrl+X", "", "", !n) +
        btn("copy", "copy", "Copy  ·  Ctrl+C", "", "", !n) +
        btn("paste", "paste", "Paste  ·  Ctrl+V", "", "", x) +
        btn("rename", "rename", "Rename  ·  F2", "", "", !n) +
        btn("delete", "delete", "Recycle  ·  Delete", "", "", !n) +
        btn("tag", "tag", "Edit tags  ·  Ctrl+Shift+T", "", "optional", !n)
      : "") +
    (multi
      ? btn("transfer", "send", "Copy to other pane  ·  F6", "", "", !n)
      : "") +
    grow +
    btn(
      "sizes",
      cur.sizing ? "stop" : "size",
      cur.sizing ? "Stop folder scan" : "Calculate folder sizes",
      cur.sizing ? "Stop" : "Sizes",
      "optional " + (cur.sizing ? "on" : ""),
      cur.global || !!cur.tag,
    ) +
    btn(
      "advanced",
      "search",
      "Advanced search · Ctrl+Shift+S",
      "",
      cur.filter ? "on" : "optional",
      !!(cur.global || cur.tag),
    ) +
    btn("sort", "sort", "Sort files", "Sort", "narrow") +
    '<div class="seg">' +
    btn("list", "list", "Details view", "", cur.grid ? "" : "on") +
    btn("grid", "grid", "Grid view", "", cur.grid ? "on" : "") +
    "</div>" +
    sep +
    btn("split", "split", "Split view  ·  F3", "", multi ? "on" : "") +
    btn(
      "preview",
      "preview",
      "Preview pane  ·  Alt+P",
      "",
      prefs.preview && pad.hidden ? "on" : "",
    ) +
    btn("more", "more", "More actions");
}
function status() {
  const a = cur,
    n = a.sel.size,
    notes = [
      a.sizing ? "Sizing " + a.progress : "",
      a.filter ? "Advanced filters on" : "",
      a.note,
      a.skipped ? a.skipped + " skipped" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  $("footer").innerHTML =
    "<span>" +
    (a.busy
      ? "Searching…"
      : a.rows.length.toLocaleString() +
        " item" +
        (a.rows.length !== 1 ? "s" : "")) +
    "</span>" +
    (n
      ? sep +
        n +
        " selected · " +
        bytes(selected().reduce((t, r) => t + (r.size || 0), 0))
      : "") +
    grow +
    '<span class="trunc">' +
    esc(notes || (!a.tag && !a.global ? a.path : "")) +
    "</span>" +
    (transferJob
      ? btn(
          "transfers",
          "send",
          "Show transfers",
          transferJob.running ? "Transferring…" : "Transfers",
        )
      : "") +
    (a.global ? btn("stopIndex", "stop", "Clear index", "Clear index") : "") +
    sep +
    btn(
      "hidden",
      "hidden",
      "Toggle hidden items  ·  Ctrl+H",
      prefs.hidden ? "Hidden shown" : "Hidden off",
      prefs.hidden ? "on" : "",
    );
}
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
function localDay(time) {
  return time == null ? null : new Date(time).setHours(0, 0, 0, 0);
}
function dayLabel(day) {
  if (day == null) return "Date unknown";
  const today = new Date();
  const prefix =
    day === localDay(today)
      ? "Today · "
      : day === localDay(today.setDate(today.getDate() - 1))
        ? "Yesterday · "
        : "";
  return prefix + dayFormat.format(day);
}
// Keep headings out of the file indices used by selection and file commands.
// Each day starts a fresh grid line, even when the previous one was only partly full.
function downloadLayout(rows, cols, h) {
  const lines = [],
    lineOf = [];
  const heading = prefs.compact ? 32 : 40;
  let height = 0;
  for (let first = 0; first < rows.length;) {
    const day = localDay(rows[first].created);
    let end = first + 1;
    while (end < rows.length && localDay(rows[end].created) === day) end++;
    height += heading;
    for (let i = first; i < end; i += cols) {
      const last = Math.min(i + cols, end);
      for (let j = i; j < last; j++) lineOf.push(lines.length);
      lines.push({
        first: i,
        last,
        top: height,
        day,
        count: i === first ? end - first : 0,
      });
      height += h;
    }
    first = end;
  }
  return { lines, lineOf, height, heading, cols, h };
}
function firstVisibleLine(lines, offset) {
  let lo = 0,
    hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (lines[mid].top < offset) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}
function draw(a) {
  const el = a.canvas,
    box = a.list;
  if (!el || !el.isConnected) return;
  const deep = a.tag || a.global || a.q || a.filter;
  if (a.error || !a.rows.length) {
    a.prevHTML = null;
    el.style.height = "100%";
    el.innerHTML =
      '<div class="empty">' +
      icon(a.error ? "info" : deep ? "search" : "folder") +
      "<strong>" +
      esc(
        a.error
          ? "Can’t open this folder"
          : a.busy
            ? "Searching…"
            : a.global && !a.q
              ? "Search across your PC"
              : deep
                ? "No matches"
                : "This folder is empty",
      ) +
      "</strong><p>" +
      esc(
        a.error ||
          (a.global && !a.q
            ? "Enter a file or folder name above. Local drives are indexed in memory."
            : a.busy
              ? ""
              : deep
                ? "Try a different name or check your search scope."
                : "Create a folder or paste files here."),
      ) +
      "</p>" +
      (a.error ? btn("back", "back", "Go back", "Go back") : "") +
      "</div>";
    return;
  }
  const cols = a.grid ? Math.max(1, Math.floor(el.clientWidth / 124)) : 1,
    h = a.grid
      ? prefs.compact
        ? 97
        : 119
      : deep
        ? 53
        : prefs.compact
          ? 32
          : 41;
  a.cols = cols;
  a.rh = h;
  const showCreated = inDownloads(a) && a.order.key !== "time";
  if (
    a.order.key === "created" &&
    (a.layout?.cols !== cols || a.layout.h !== h)
  )
    a.layout = downloadLayout(a.rows, cols, h);
  const layout = a.layout;
  el.style.height =
    (layout?.height ?? Math.ceil(a.rows.length / cols) * h) + "px";
  let first = Math.max(0, Math.floor(a.scroll / h) - 3) * cols,
    last = Math.min(
      a.rows.length,
      (Math.ceil((a.scroll + box.clientHeight) / h) + 3) * cols,
    );
  if (layout) {
    const start = firstVisibleLine(layout.lines, a.scroll - 3 * h);
    first = layout.lines[start].first;
    last = a.rows.length;
  }
  let html = "";
  for (let i = first; i < last; i++) {
    const line = layout?.lines[layout.lineOf[i]];
    if (line && line.top > a.scroll + box.clientHeight + 3 * h) break;
    if (line?.count && i === line.first)
      html +=
        '<div class="download-day" role="heading" aria-level="2" style="top:' +
        (line.top - layout.heading) +
        "px;height:" +
        layout.heading +
        'px"><strong>' +
        dayLabel(line.day) +
        "</strong><span>" +
        line.count +
        "</span></div>";
    const r = a.rows[i],
      date = showCreated ? r.created : r.time || null,
      info = (r.partial ? "≥ " : "") + bytes(r.size);
    html +=
      '<div data-row="' +
      i +
      '" class="' +
      (a.grid ? "card" : "row") +
      (a.sel.has(r.path) ? " selected" : "") +
      (r.hidden || cut.includes(r.path) ? " faded" : "") +
      '" style="top:' +
      (line ? line.top : Math.floor(i / cols) * h) +
      "px;height:" +
      (h - 1) +
      "px;left:" +
      ((line ? i - line.first : i % cols) * 100) / cols +
      "%;width:" +
      100 / cols +
      '%" title="' +
      esc(r.path + (r.partial ? " · Some locations skipped" : "")) +
      '">' +
      (a.grid ? "" : '<div class="cell">') +
      (a.grid
        ? '<div class="fileIcon" data-version="' + (r.time || 0) + '">'
        : '<div class="fileIcon">') +
      art(r) +
      '</div><span class="name">' +
      esc(r.name) +
      (r.folderPath && !a.grid
        ? "<small>" + esc(r.folderPath) + "</small>"
        : "") +
      "</span>" +
      (a.grid
        ? "<small>" + (r.dir && r.size == null ? "Folder" : info) + "</small>"
        : (r.tags.length
            ? '<span class="chip">' +
              esc(r.tags[0]) +
              (r.tags.length > 1 ? " +" + (r.tags.length - 1) : "") +
              "</span>"
            : "") +
          '</div><div class="cell size">' +
          info +
          '</div><div class="cell kind">' +
          esc(r.type) +
          '</div><div class="cell date">' +
          (date != null ? fmt.format(date) : "—") +
          "</div>") +
      "</div>";
  }
  if (a.prevHTML !== html || el.childNodes.length === 0) {
    el.innerHTML = html;
    a.prevHTML = html;
    showThumbnails(a);
  }
}
function select(a, i, ctrl = false, shift = false) {
  if (!ctrl) a.sel.clear();
  if (i >= 0 && a.rows[i]) {
    if (shift && a.anchor >= 0) {
      for (
        let j = Math.min(i, a.anchor);
        j <= Math.max(i, a.anchor) && j < a.rows.length;
        j++
      )
        a.sel.add(a.rows[j].path);
    } else {
      let p = a.rows[i].path;
      if (ctrl && a.sel.has(p)) a.sel.delete(p);
      else a.sel.add(p);
      a.anchor = i;
    }
    a.cursor = i;
  }
  draw(a);
  tools();
  status();
  preview();
}
async function preview(page = 0, force = false) {
  const el = $("#preview");
  el.hidden = (!prefs.preview || !pad.hidden) && !large;
  el.classList.toggle("big", large);
  const r = selected()[0];
  if (el.hidden) {
    lastPreview = "";
    pv++;
    requestAnimationFrame(() => tab.panes.forEach(draw));
    return;
  }
  if (!r || cur.sel.size !== 1) {
    el.innerHTML =
      '<div class="empty">' +
      icon("preview") +
      "Select one item to preview</div>";
    lastPreview = "";
    pv++;
    return;
  }
  const key = r.path + "|" + r.time + "|" + large + "|" + page;
  if (lastPreview === key && !force) return;
  lastPreview = key;
  const ticket = ++pv;
  el.innerHTML =
    '<div class="between"><strong>Preview</strong><div class="pair">' +
    btn("space", "expand", "Toggle full preview") +
    btn("hidePreview", "close", "Close") +
    '</div></div><div class="thumb">' +
    art(r) +
    '</div><div id="pages"></div><h3>' +
    esc(r.name) +
    '</h3><div class="tagList">' +
    r.tags.map((t) => '<span class="chip">' + esc(t) + "</span>").join(" ") +
    '</div><div class="info"><span>Type</span><div>' +
    esc(r.type) +
    '</div><span>Size</span><div id="pvsize">' +
    bytes(r.size) +
    "</div><span>Modified</span><div>" +
    (r.time ? fmt.format(r.time) : "—") +
    "</div><span>Location</span><div>" +
    esc(parent(r.path)) +
    "</div></div>" +
    btn("open", "open", "Open selection", "Open", "on");
  el.scrollTop = 0;
  if (r.dir) {
    if (r.size == null)
      $("#pvsize").innerHTML = btn(
        "calc",
        "size",
        "Calculate folder size",
        "Calculate",
      );
    return;
  }
  try {
    let data = await api("preview", { path: r.path, page });
    if (pv !== ticket || !data) return;
    const thumb = el.querySelector(".thumb");
    if (data.img) {
      let img = new Image();
      img.src = data.img;
      thumb.replaceChildren(img);
    }
    if (data.pages)
      $("#pages").innerHTML =
        '<div class="pair" style="justify-content:center">' +
        btn("page:" + (page - 1), "left", "Previous page", "", "", !page) +
        (page + 1) +
        " / " +
        data.pages +
        btn(
          "page:" + (page + 1),
          "right",
          "Next page",
          "",
          "",
          page + 1 >= data.pages,
        ) +
        "</div>";
    if (data.media) {
      const m = document.createElement(data.media);
      m.controls = true;
      m.src = data.url;
      thumb.replaceChildren(m);
    }
    if (data.text != null) {
      const pre = document.createElement("pre");
      pre.textContent = data.text + (data.more ? "\n…" : "");
      thumb.replaceChildren(pre);
    }
    if (data.note) thumb.textContent = data.note;
  } catch (e) {
    if (ticket === pv)
      el.querySelector(".thumb").textContent = "Preview unavailable";
  }
}
let menuItems = [];
function hideMenu() {
  $("#menu").hidden = true;
}
function popup(x, y, items, colourPath) {
  const m = $("#menu");
  menuItems = items;
  m.innerHTML = items
    .map((a, i) =>
      !a
        ? "<hr>"
        : '<button data-menu="' +
          i +
          '" class="' +
          (a[0] === "delete" ? "danger" : "") +
          '">' +
          icon(a[0]) +
          esc(a[1]) +
          "<small>" +
          esc(a[3]) +
          "</small></button>",
    )
    .join("");
  if (colourPath) {
    m.innerHTML +=
      '<hr><div class="swatches">' +
      colors
        .map(
          (c, i) =>
            '<button title="' +
            [
              "Gold",
              "Orange",
              "Rose",
              "Violet",
              "Blue",
              "Teal",
              "Green",
              "Grey",
            ][i] +
            '" data-color="' +
            i +
            '" style="background:' +
            c +
            '"></button>',
        )
        .join("") +
      "</div>";
    m.dataset.path = colourPath;
  }
  m.hidden = false;
  m.style.left =
    Math.max(5, Math.min(x, innerWidth - m.offsetWidth - 6)) + "px";
  m.style.top =
    Math.max(5, Math.min(y, innerHeight - m.offsetHeight - 6)) + "px";
}
function dropdown(el, items) {
  const r = el.getBoundingClientRect();
  popup(r.left, r.bottom + 5, items);
}
function togglePath(key, p) {
  const arr = prefs[key];
  if (arr.includes(p)) arr.splice(arr.indexOf(p), 1);
  else arr.push(p);
  if (key === "marks") prefs.bookbar = true;
  save();
  chromeUI();
}
function pathMenu(p) {
  return [
    ["add", "Open in new tab", () => newTab(p), "Ctrl+click"],
    ["split", "Open in other pane", () => otherPane(p)],
    [
      prefs.marks.includes(p) ? "fav" : "star",
      prefs.marks.includes(p) ? "Remove bookmark" : "Add bookmark",
      () => togglePath("marks", p),
    ],
    ...(!places.some((a) => same(a[1], p))
      ? [
          [
            "pin",
            prefs.pins.includes(p)
              ? "Unpin from favourites"
              : "Pin to favourites",
            () => togglePath("pins", p),
          ],
        ]
      : []),
  ];
}
function otherPane(p) {
  if (tab.panes.length < 2) {
    const a = pane(p);
    tab.panes.push(a);
    render();
    load(a);
  } else
    go(
      p,
      tab.panes.find((a) => a !== cur),
    );
}
function context(e) {
  e.preventDefault();
  if ($("dialog").open) return;
  const path = e.target.closest("[data-path]")?.dataset.path;
  if (path) {
    popup(e.clientX, e.clientY, pathMenu(path), prefs.colorMenu ? path : null);
    return;
  }
  const el = e.target.closest(".pane");
  if (!el) return;
  switchPane(tab.panes[+el.dataset.pane]);
  const i = e.target.closest("[data-row]")?.dataset.row;
  if (i == null) {
    select(cur, -1);
    popup(
      e.clientX,
      e.clientY,
      [
        ["newfolder", "New folder", "mkdir", "Ctrl+Shift+N"],
        ["doc", "New file", "touch"],
        ["paste", "Paste", "paste", "Ctrl+V"],
        ["refresh", "Refresh", "refresh", "F5"],
        ["restore", "Undo last file operation", "undo", "Ctrl+Z"],
        ["search", "Advanced search…", "advanced"],
        ["size", "Calculate folder sizes", "sizes"],
        ...pathMenu(cur.path),
      ],
      prefs.colorMenu ? cur.path : null,
    );
    return;
  }
  const r = cur.rows[i];
  if (!cur.sel.has(r.path)) select(cur, +i);
  const n = cur.sel.size;
  popup(
    e.clientX,
    e.clientY,
    [
      ...(n === 1
        ? [
            [
              "open",
              opensInEditor(r) ? "Open in Ferrum Editor" : "Open",
              "open",
              "Enter",
            ],
            ...(r.dir
              ? pathMenu(r.path)
              : [
                  ["preview", "Quick preview", "space", "Space"],
                  opensInEditor(r)
                    ? [
                        "open",
                        "Open with Windows default",
                        () => api("open", { path: r.path }),
                      ]
                    : [
                        "notepad",
                        "Edit in Ferrum Editor",
                        "editNote",
                        "Ctrl+E",
                      ],
                ]),
            ["folder", "Open containing folder", () => go(parent(r.path))],
            ["info", "Properties…", "properties", "Alt+Enter"],
            ...(!r.dir && /\.zip$/i.test(r.name)
              ? [
                  ["folder", "Browse ZIP", "browseZip"],
                  ["down", "Extract ZIP…", "extractZip"],
                ]
              : []),
            null,
          ]
        : []),
      ["cut", "Cut", "cut", "Ctrl+X"],
      ["copy", "Copy", "copy", "Ctrl+C"],
      ["link", "Copy as path", "path"],
      ["file", "Create ZIP…", "makeZip"],
      ...(prefs.transferMenu && tab.panes.length === 2
        ? [
            ["send", "Copy to other pane", "transfer", "F6"],
            ["forward", "Move to other pane", "move", "Shift+F6"],
          ]
        : []),
      null,
      ["rename", n > 1 ? "Bulk rename…" : "Rename", "rename", "F2"],
      ...(prefs.tagMenu ? [["tag", "Edit tags…", "tag"]] : []),
      ["delete", "Move to Recycle Bin", "delete", "Del"],
    ],
    n === 1 && r.dir && prefs.colorMenu ? r.path : null,
  );
}
const dlg = $("dialog");
function dialog(
  title,
  detail,
  ok = "Save",
  value = null,
  content = "",
  setup = null,
  wide = false,
) {
  if (dlg.open) return Promise.resolve(null);
  hideMenu();
  dlg.className = wide ? "wide" : "";
  dlg.querySelector("h2").textContent = title;
  dlg.querySelector("p").textContent = detail;
  const input = $("#name");
  input.value = value || "";
  input.hidden = value === null;
  const extra = $("#extra");
  extra.innerHTML = content;
  const accept = $("#actions .primary");
  accept.disabled = false;
  accept.textContent = ok;
  const cancel = $("#actions button");
  cancel.onclick = () => dlg.close("cancel");
  dlg.returnValue = "cancel";
  dlg.showModal();
  if (value != null) {
    input.focus();
    input.select();
  } else cancel.focus();
  const collect = setup?.(extra, accept);
  return new Promise((resolve) => {
    dlg.onclose = () => {
      const result =
        dlg.returnValue === "ok" ? (collect ? collect() : input.value) : null;
      extra.innerHTML = "";
      resolve(result);
    };
  });
}
async function settings() {
  const groups = [
    [
      "Appearance",
      [
        ["light", "Light theme"],
        ["snow", "Falling snowflakes"],
        ["compact", "Compact file rows"],
        ["sidebar", "Show favourites sidebar"],
        ["bookbar", "Bookmarks bar"],
        ["tools", "Clipboard and file actions in toolbar"],
        ["preview", "Preview pane"],
      ],
    ],
    [
      "Right-click menu",
      [
        ["colorMenu", "Folder colours"],
        ["tagMenu", "Tag editor"],
        ["transferMenu", "Transfer between panes"],
      ],
    ],
    [
      "Browsing",
      [
        ["single", "Reuse this window for new launches"],
        ["restore", "Restore tabs and split panes on launch"],
        ["thumbnails", "Image and video thumbnails in grid view"],
        ["editOnOpen", "Open text and code in Ferrum Editor"],
        ["hidden", "Show hidden and system items"],
      ],
    ],
  ];
  const result = await dialog(
    "Settings",
    "Preferences are saved on this PC.",
    "Apply",
    null,
    colourPicker() +
      groups
        .map(
          ([name, opts]) =>
            '<div class="caption">' +
            name +
            '</div><div class="fields">' +
            opts
              .map(
                ([k, t]) =>
                  '<label style="display:flex"><input type="checkbox" data-pref="' +
                  k +
                  '" ' +
                  (prefs[k] ? "checked" : "") +
                  ">" +
                  t +
                  "</label>",
              )
              .join("") +
            "</div>",
        )
        .join("") +
      "<hr><p>Space previews a file. F3 toggles split view. Ctrl+Shift+F searches this PC. Ctrl+D bookmarks a folder. Ctrl+L edits the path.</p>",
    setupAppearance,
    true,
  );
  appearance(prefs);
  if (result) {
    const diff = prefs.hidden !== result.hidden;
    Object.assign(prefs, result);
    save();
    if (diff) resetHidden();
    else render();
  }
}
function resetHidden() {
  send("stopIndex");
  for (const t of tabs) for (const a of t.panes) load(a);
  render();
}
function remap(plan) {
  const map = (p) => {
    for (const [a, b] of plan)
      if (p === a || p.startsWith(a + "\\")) return b + p.slice(a.length);
    return p;
  };
  for (let k of ["colors", "tags"])
    prefs[k] = Object.fromEntries(
      Object.entries(prefs[k]).map(([p, v]) => [map(p), v]),
    );
  for (let k of ["marks", "pins"]) prefs[k] = prefs[k].map(map);
  remapEditorPaths(map);
  for (const t of tabs)
    for (const a of t.panes) {
      a.path = map(a.path);
      a.sel = new Set([...a.sel].map(map));
    }
  save();
}
async function editTags(rows) {
  const common = rows[0].tags.filter((t) =>
    rows.every((r) => r.tags.includes(t)),
  );
  const value = await dialog(
    "Edit tags",
    "Separate tags with commas. " +
      (rows.length > 1
        ? "Shared tags can be added or removed. Other tags stay in place."
        : "Choose a tag in the sidebar to find it across folders."),
    "Save tags",
    common.join(", "),
  );
  if (value == null) return;
  const add = value
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  for (let r of rows) {
    const tags = [
      ...new Set([...r.tags.filter((t) => !common.includes(t)), ...add]),
    ];
    if (tags.length) prefs.tags[r.path] = tags;
    else delete prefs.tags[r.path];
    r.tags = tags;
  }
  save();
  lastPreview = "";
  for (const t of tabs)
    for (const a of t.panes)
      for (const r of a.all) r.tags = prefs.tags[r.path] || [];
  if (cur.tag) load(cur);
  else render();
}
function renameWorker() {
  self.onmessage = ({
    data: {
      names,
      find,
      replace,
      pattern,
      start,
      width,
      regex,
      sensitive,
      ext,
    },
  }) => {
    try {
      const re = find
        ? new RegExp(
            regex ? find : find.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&"),
            sensitive ? "g" : "gi",
          )
        : null;
      const output = names.map(([name, dir], i) => {
        let idx = ext && !dir ? name.lastIndexOf(".") : -1;
        let base = idx > 0 ? name.slice(0, idx) : name,
          tail = idx > 0 ? name.slice(idx) : "";
        if (re) base = base.replace(re, replace);
        const n = String(i + start).padStart(width, "0");
        return (
          (pattern || "{name}").replace(/\{name\}|\{n\}/g, (k) =>
            k === "{name}" ? base : n,
          ) + tail
        );
      });
      self.postMessage({ output });
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
}
async function bulk(rows) {
  let worker,
    delay,
    rev = 0,
    plan = [];
  const src = URL.createObjectURL(
    new Blob(["(" + renameWorker.toString() + ")()"], {
      type: "text/javascript",
    }),
  );
  const result = await dialog(
    "Bulk rename",
    "Use {name} for the original name and {n} for a sequence number. The list follows the current sort order.",
    "Rename",
    null,
    '<div class="fields"><label>Find<input id="match" placeholder="Text or expression"></label><label>Replace with<input id="replace" placeholder="Replacement"></label><label>Pattern<input id="pattern" value="{name}"></label><div class="pair"><label>Start<input id="start" type="number" min="0" max="99999999" value="1"></label><label>Digits<input id="width" type="number" min="1" max="9" value="2"></label></div></div><div class="pair"><label><input type="checkbox" id="regex">Regex</label><label><input type="checkbox" id="sensitive">Match case</label><label><input type="checkbox" id="ext" checked>Keep extensions</label></div><p id="report"></p><div class="plan"></div>',
    (el, accept) => {
      function update() {
        const id = ++rev;
        clearTimeout(delay);
        worker?.terminate();
        accept.disabled = true;
        $("#report").textContent = "Checking names…";
        delay = setTimeout(() => {
          worker = new Worker(src);
          const w = worker;
          const fail = (t) => {
            if (id === rev && dlg.open && $("#report"))
              $("#report").textContent = t;
          };
          const limit = setTimeout(() => {
            w.terminate();
            fail("Expression took too long. Try a simpler one.");
          }, 2000);
          w.onmessage = async ({ data }) => {
            clearTimeout(limit);
            w.terminate();
            if (id !== rev || !dlg.open) return;
            if (data.error) {
              fail(data.error);
              return;
            }
            plan = [];
            let html = "";
            rows.forEach((r, i) => {
              const name = data.output[i];
              if (name !== r.name) plan.push([r.path, name]);
              if (i < 300)
                html +=
                  "<div><span>" +
                  esc(r.name) +
                  "</span>→<span>" +
                  esc(name) +
                  "</span></div>";
            });
            $(".plan").innerHTML = html;
            if (!plan.length) {
              fail("No names changed.");
              return;
            }
            try {
              await api("validate", { plan });
              if (id !== rev || !dlg.open) return;
              accept.disabled = false;
              fail(
                plan.length +
                  " changes ready." +
                  (rows.length > 300 ? " Showing first 300." : ""),
              );
            } catch (e) {
              fail(e.message);
            }
          };
          worker.postMessage({
            names: rows.map((r) => [r.name, r.dir]),
            find: $("#match").value,
            replace: $("#replace").value,
            pattern: $("#pattern").value,
            start: Number($("#start").value),
            width: Math.min(9, Number($("#width").value)),
            regex: $("#regex").checked,
            sensitive: $("#sensitive").checked,
            ext: $("#ext").checked,
          });
        }, 140);
      }
      el.oninput = update;
      update();
      return () => plan;
    },
    true,
  );
  rev++;
  clearTimeout(delay);
  worker?.terminate();
  URL.revokeObjectURL(src);
  $("#extra").oninput = null;
  if (result?.length)
    await perform(
      async () => {
        const pairs = await api("bulk", { plan: result });
        remap(pairs);
        await recordPaths("bulk rename", pairs);
      },
      "Renamed " + result.length + " items",
    );
}
function refreshAll() {
  for (const t of tabs) for (const a of t.panes) load(a);
  api("drives").then((d) => {
    disks = d;
    sidebar();
  });
}
async function perform(action, success) {
  if (processing) return toast("Another file operation is in progress.");
  processing = true;
  try {
    await action();
    toast(success);
  } catch (e) {
    toast(e);
  } finally {
    processing = false;
    refreshAll();
  }
}
async function transfer(files, path, moving = false) {
  if (!files.length) return;
  if (
    (await dialog(
      moving ? "Move items" : "Copy items",
      files.length +
        " item(s) to " +
        path +
        "\nWindows will keep both copies if a name is taken.",
      moving ? "Move" : "Copy",
    )) == null
  )
    return;
  return runTransfer(files, path, moving);
}
function externalDrop(files, x, y) {
  const p = document
    .elementFromPoint(x / devicePixelRatio, y / devicePixelRatio)
    ?.closest(".pane");
  const a = p ? tab.panes[+p.dataset.pane] : cur;
  if (a && !a.tag && !a.global) transfer(files, a.path);
}
async function action(id, el) {
  if (typeof id === "function") return id();
  const a = cur,
    rows = selected(),
    r = rows[0],
    files = rows.map((x) => x.path),
    other = tab.panes.find((p) => p !== a);
  const [cmd, arg] = id.split(":");
  if (cmd.startsWith("note") || cmd === "editNote") return padAction(cmd, r);
  if (
    [
      "copy",
      "cut",
      "path",
      "rename",
      "delete",
      "tag",
      "open",
      "space",
      "calc",
      "transfer",
      "move",
    ].includes(cmd) &&
    !r
  )
    return;
  if (["mkdir", "touch", "paste", "mark"].includes(cmd) && (a.global || a.tag))
    return;
  switch (cmd) {
    case "updates":
      return showUpdates();
    case "undo":
      return undoFiles();
    case "advanced":
      return advancedSearch(a);
    case "properties":
      if (r) return api("properties", { path: r.path });
      return;
    case "bin":
      return recycleManager();
    case "makeZip":
      if (rows.length) return makeZip(rows);
      return;
    case "extractZip":
      if (r) return extractZip(r);
      return;
    case "browseZip":
      if (r) return browseZip(r);
      return;
    case "transfers":
    case "hideTransfer":
    case "retryTransfer":
    case "toggleTransfer":
    case "cancelTransfer":
      return controlJob(cmd);
    case "min":
    case "max":
    case "close":
      if (cmd === "close") return requestExit();
      return send(cmd);
    case "tab":
      return newTab(a.path);
    case "closeTab":
      return closeTab();
    case "back":
      return historyGo(false);
    case "next":
      return historyGo(true);
    case "up":
      return go(a.global || a.tag ? a.path : parent(a.path));
    case "here":
      return editAddress();
    case "refresh":
      load(cur, true);
      disks = await api("drives");
      sidebar();
      return;
    case "settings":
      return settings();
    case "preview":
      if (!pad.hidden) {
        hidePad();
        prefs.preview = true;
        save();
        render();
        return;
      }
      prefs.preview = !prefs.preview;
      save();
      render();
      return;
    case "sidebar":
    case "hidden":
      prefs[cmd] = !prefs[cmd];
      save();
      if (cmd === "hidden") resetHidden();
      else render();
      return;
    case "split":
      return split();
    case "unsplit":
      switchPane(other);
      return split();
    case "sort":
      if (arg) return sort(arg);
      return dropdown(el, [
        ["sort", "Name", "sort:name"],
        ["size", "Size", "sort:size"],
        ["file", "Type", "sort:type"],
        ...(inDownloads(a) ? [["down", "Downloaded", "sort:created"]] : []),
        ["recent", "Modified", "sort:time"],
      ]);
    case "list":
    case "grid":
      a.grid = prefs.grid = cmd === "grid";
      save();
      render();
      return;
    case "mark":
      togglePath("marks", a.path);
      render();
      return;
    case "global":
      return globalSearch();
    case "scope":
      return dropdown(el, [
        [
          "folder",
          "This folder and subfolders",
          () => {
            if (a.global || a.tag) go(a.path, a, { q: a.q });
            $("#search").focus();
          },
        ],
        ...(!a.global && !a.tag
          ? [["search", "Advanced search…", "advanced", "Ctrl+Shift+S"]]
          : []),
        ["pc", "Search this PC", "global", "Ctrl+Shift+F"],
        ["tag", "Search tags…", "findTag"],
      ]);
    case "findTag": {
      const tags = [...new Set(Object.values(prefs.tags).flat())];
      if (!tags.length) return toast("Select an item and add a tag first.");
      const t = await dialog("Find a tag", tags.join("  ·  "), "Search", "");
      if (!t) return;
      const hit =
        tags.find((x) => same(x, t)) ||
        tags.find((x) => x.toLowerCase().includes(t.toLowerCase()));
      if (hit) go(home, a, { tag: hit });
      else toast("No matching tag.");
      return;
    }
    case "clear":
      a.filter = null;
      $("#search").value = "";
      searchInput();
      $("#search").focus();
      return;
    case "stopIndex":
      for (const t of tabs)
        for (const p of t.panes) if (p.global) go(p.path, p);
      send("stopIndex");
      return;
    case "open":
      if (large) {
        large = false;
        preview();
      }
      if (r.dir) return go(r.path);
      if (/\.zip$/i.test(r.name)) return browseZip(r);
      if (opensInEditor(r)) return openInPad(r.path);
      return api("open", { path: r.path });
    case "space":
      if (rows.length !== 1) return;
      large = !large;
      preview();
      return;
    case "page":
      return preview(+arg);
    case "hidePreview":
      if (large) large = false;
      else {
        prefs.preview = false;
        save();
        tools();
      }
      preview();
      return;
    case "sizes":
      return sizes();
    case "calc": {
      const ticket = pv;
      $("#pvsize").textContent = "Calculating…";
      let result = await api("sizeOf", { path: r.path, channel: 1 });
      if (!result || ticket !== pv) return;
      r.size = result.size;
      $("#pvsize").textContent =
        (result.skipped ? "≥ " : "") + bytes(result.size);
      draw(a);
      return;
    }
    case "tag":
      return editTags(rows);
    case "transfer":
    case "move":
      if (!other || other.tag || other.global)
        return toast("Open a destination folder in the other pane.");
      return transfer(files, other.path, cmd === "move");
    case "more":
      return dropdown(el, [
        [
          "restore",
          "Undo " + (historyOps.at(-1)?.label || "file operation"),
          "undo",
          "Ctrl+Z",
        ],
        ["send", "Transfer manager", "transfers"],
        ["delete", "Recycle Bin", "bin"],
        ...(!a.global && !a.tag
          ? [["search", "Advanced search…", "advanced", "Ctrl+Shift+S"]]
          : []),
        ["notepad", "Ferrum Editor", "notepad", "Ctrl+Alt+N"],
        ["info", "Editor licences", "noteLicenses"],
        ["size", "Calculate folder sizes", "sizes"],
        ["tag", "Find a tag…", "findTag"],
        ["star", "Bookmark folder", "mark", "Ctrl+D"],
        [
          "hidden",
          prefs.hidden ? "Hide hidden items" : "Show hidden items",
          "hidden",
          "Ctrl+H",
        ],
        inDownloads(a)
          ? ["down", "Sort by download date", "sort:created"]
          : ["sort", "Sort by date", "sort:time"],
        ["recent", "What’s new", "updates"],
        ["settings", "Settings", "settings"],
      ]);
    case "new":
      return dropdown(el, [
        ["notepad", "New editor tab", "noteNew"],
        ["newfolder", "New folder", "mkdir", "Ctrl+Shift+N"],
        ["doc", "New file", "touch"],
      ]);
    case "copy":
    case "cut":
    case "path":
      await api(cmd, { files });
      cut = cmd === "cut" ? files : [];
      draw(a);
      return toast(
        cmd === "path"
          ? "Path copied"
          : cmd === "cut"
            ? "Ready to move"
            : files.length + " copied",
      );
    case "paste": {
      const clip = await api("clipboardFiles");
      return runTransfer(clip.files, a.path, clip.moving, clip.seq);
    }
    case "delete":
      if (
        (await dialog(
          "Move to Recycle Bin?",
          (rows.length === 1 ? r.name : rows.length + " selected items") +
            "\nWindows may ask before permanently deleting items that cannot be recycled.",
          "Continue",
        )) == null
      )
        return;
      return perform(
        () => api("recycle", { files }),
        "Delete operation complete",
      );
    case "rename":
    case "touch":
    case "mkdir": {
      if (cmd === "rename" && rows.length > 1) return bulk(rows);
      const rename = cmd === "rename",
        base = rename
          ? r.name
          : cmd === "mkdir"
            ? "New folder"
            : "New file.txt";
      const value = await dialog(
        rename ? "Rename" : cmd === "mkdir" ? "New folder" : "New file",
        rename ? parent(r.path) : a.path,
        rename ? "Rename" : "Create",
        base,
        "",
        () => {
          if ((!rename || !r.dir) && base.lastIndexOf(".") > 0)
            $("#name").setSelectionRange(0, base.lastIndexOf("."));
        },
      );
      if (value == null || (rename && base === value)) return;
      return perform(
        async () => {
          const dest = await api(cmd, {
            path: rename ? r.path : a.path,
            name: value,
          });
          if (rename) remap([[r.path, dest]]);
          await recordPaths(rename ? "rename" : "creation", [
            [rename ? r.path : null, dest],
          ]);
          a.sel = new Set([dest]);
        },
        rename ? "Renamed" : "Created",
      );
    }
  }
}
let previousClick = {};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#menu")) hideMenu();
  if (
    e.target.closest("header") &&
    !e.target.closest("button") &&
    e.button === 0
  ) {
    if (e.detail > 1) return;
    send("drag");
  }
});
document.addEventListener("dblclick", (e) => {
  if (e.target.closest("header") && !e.target.closest("button")) send("max");
});
document.addEventListener("contextmenu", context);
document.addEventListener("click", (e) => {
  const target = e.target,
    b = target.closest("button");
  if (dlg.open) return;
  if (large && !target.closest("#preview")) {
    action("hidePreview");
    return;
  }
  if (b) {
    const d = b.dataset;
    if (d.menu != null) {
      hideMenu();
      action(menuItems[d.menu][2], b);
      return;
    }
    if (d.color != null) {
      const p = $("#menu").dataset.path;
      prefs.colors[p] = +d.color;
      hideMenu();
      save();
      render();
      return;
    }
    if (d.do) return action(d.do, b);
    if (d.tag) return go(home, cur, { tag: d.tag });
    if (d.tab != null)
      return target.closest("b")
        ? closeTab(tabs[+d.tab])
        : activate(tabs[+d.tab]);
    if (d.path) return e.ctrlKey ? newTab(d.path) : go(d.path);
  }
  if (target.closest("#address") && target.tagName !== "INPUT")
    return editAddress();
  const el = target.closest(".pane");
  if (!el) return;
  const a = tab.panes[+el.dataset.pane],
    i = target.closest("[data-row]")?.dataset.row;
  if (i == null) {
    if (target.closest(".list")) select(a, -1);
    return;
  }
  const r = a.rows[i],
    time = Date.now();
  if (
    !e.ctrlKey &&
    !e.shiftKey &&
    previousClick.path === r.path &&
    previousClick.a === a &&
    time - previousClick.time < 480
  ) {
    previousClick = {};
    return action("open");
  }
  previousClick = e.ctrlKey || e.shiftKey ? {} : { path: r.path, a, time };
  select(a, +i, e.ctrlKey, e.shiftKey);
});
document.addEventListener("auxclick", (e) => {
  if (e.button === 3 || e.button === 4) {
    e.preventDefault();
    historyGo(e.button === 4);
  }
  if (e.button !== 1) return;
  if (e.target.closest("#notepad")) return;
  let b = e.target.closest("[data-tab]");
  if (b) return closeTab(tabs[+b.dataset.tab]);
  const row = e.target.closest("[data-row]");
  if (row) {
    let r = cur.rows[row.dataset.row];
    if (r.dir) newTab(r.path);
  }
});
document.onkeydown = (e) => {
  if (dlg.open || !cur) return;
  if (padShortcut(e)) return;
  let k = e.key.toLowerCase();
  const input = e.target.tagName === "INPUT";
  const run = (id) => {
    e.preventDefault();
    hideMenu();
    action(id);
  };
  if (k === "escape") {
    hideMenu();
    if (large) return run("hidePreview");
    if (input) {
      if (e.target === $("#search")) {
        cur.filter = null;
        e.target.value = "";
        searchInput();
      }
      e.target.blur();
      return;
    }
    if (cur.q || cur.filter) return run("clear");
    select(cur, -1);
    return;
  }
  if (e.ctrlKey && k === "l") {
    e.preventDefault();
    return editAddress();
  }
  if (e.ctrlKey && k === "f") {
    e.preventDefault();
    if (e.shiftKey) globalSearch();
    else {
      $("#search").focus();
      $("#search").select();
    }
    return;
  }
  if (input) return;
  if (e.ctrlKey) {
    if (k === "a") {
      e.preventDefault();
      cur.sel = new Set(cur.rows.map((r) => r.path));
      draw(cur);
      status();
      tools();
      preview();
      return;
    }
    if (k === "tab") {
      e.preventDefault();
      return activate(
        tabs[
          (tabs.indexOf(tab) + (e.shiftKey ? -1 : 1) + tabs.length) %
            tabs.length
        ],
      );
    }
    const key = {
      z: "undo",
      s: e.shiftKey ? "advanced" : null,
      t: e.shiftKey ? "tag" : "tab",
      w: "closeTab",
      n: e.shiftKey ? "mkdir" : "tab",
      c: e.shiftKey ? "path" : "copy",
      v: "paste",
      x: "cut",
      d: "mark",
      h: "hidden",
      r: "refresh",
      ",": "settings",
    }[k];
    if (key) return run(key);
  }
  if (e.altKey) {
    const key = {
      enter: "properties",
      arrowleft: "back",
      arrowright: "next",
      arrowup: "up",
      p: "preview",
    }[k];
    if (key) return run(key);
  }
  if (k === "enter" && e.target.tagName === "BUTTON") return;
  const key = {
    f2: "rename",
    f3: "split",
    f5: "refresh",
    f6: e.shiftKey ? "move" : "transfer",
    delete: "delete",
    backspace: "back",
    enter: "open",
    " ": "space",
  }[k];
  if (key) return run(key);
  const a = cur;
  if (k.startsWith("arrow") && a.rows.length) {
    e.preventDefault();
    const step = {
      arrowup: -a.cols,
      arrowdown: a.cols,
      arrowleft: -1,
      arrowright: 1,
    }[k];
    const cursor = a.cursor || 0;
    let target = a.sel.size
      ? Math.max(0, Math.min(a.rows.length - 1, cursor + step))
      : 0;
    const layout = a.layout;
    if (layout && a.sel.size && (k === "arrowup" || k === "arrowdown")) {
      const index = layout.lineOf[cursor];
      const next = layout.lines[index + Math.sign(step)];
      if (next)
        target = Math.min(
          next.last - 1,
          next.first + cursor - layout.lines[index].first,
        );
    }
    select(a, target, false, e.shiftKey);
    const line = layout?.lines[layout.lineOf[target]];
    const y = line ? line.top : Math.floor(target / a.cols) * a.rh;
    const top = line?.count ? y - layout.heading : y;
    if (top < a.scroll) a.list.scrollTop = top;
    else if (y + a.rh + 6 > a.scroll + a.list.clientHeight)
      a.list.scrollTop = y + a.rh + 6 - a.list.clientHeight;
  }
};
async function boot() {
  $("#window").innerHTML =
    btn("min", "minus", "Minimise") +
    btn("max", "max", "Maximise or restore") +
    btn("close", "close", "Close");
  $("#plus").innerHTML = btn("tab", "add", "New tab  ·  Ctrl+T");
  $("#search").oninput = searchInput;
  for (let dir of ["n", "s", "w", "e", "nw", "ne", "se", "sw"]) {
    const el = document.createElement("div");
    el.className = "resize";
    el.style.cssText =
      "cursor:" +
      dir +
      "-resize;" +
      (dir.includes("n")
        ? "top:0;"
        : dir.includes("s")
          ? "bottom:0;"
          : "top:5px;bottom:5px;") +
      (dir.includes("e")
        ? "right:0;"
        : dir.includes("w")
          ? "left:0;"
          : "left:5px;right:5px;") +
      (/[ew]/.test(dir) ? "width:5px;" : "") +
      (/[ns]/.test(dir) ? "height:5px;" : "");
    el.onmousedown = (e) => {
      if (e.button === 0) send("size", { dir });
    };
    document.body.appendChild(el);
  }
  const data = await api("boot");
  places = data.places;
  home = places[0][1];
  Object.assign(prefs, data.prefs || {});
  appearance(prefs);
  const listing = startTabs(data.start);
  recoverEditor().catch(toast);
  const storage = api("drives").then((items) => {
    disks = items;
    sidebar();
  });
  // An unavailable drive must not stall the first frame.
  prepareFirstFrame(Promise.allSettled([listing, storage]));
  const observer = new ResizeObserver(() => {
    if (cur) {
      tab.panes.forEach(draw);
      address();
    }
  });
  observer.observe($("#panes"));
  observer.observe($("#address"));
  window.addEventListener("focus", () => {
    if (!cur || opening || closing || processing || dlg.open || large) return;
    for (const a of tab.panes) {
      if (
        !a.sizing &&
        !a.global &&
        !a.q &&
        !a.filter &&
        !a.tag &&
        !a.rows.some((r) => r.dir && r.size != null)
      )
        load(a);
    }
  });
  window.onresize = () => {
    hideMenu();
    address();
    tab.panes.forEach(draw);
  };
}
