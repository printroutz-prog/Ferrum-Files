function showUpdates() {
  const builds = JSON.parse($("#updateData").textContent);
  const installed = $("#version").textContent;
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const list = builds
    .map(({ version, title, date: day, changes }) => {
      const current = "v" + version === installed;
      return (
        "<details " +
        (current ? 'open class="installed"' : "") +
        "><summary>" +
        '<div><div class="buildLine"><strong>v' +
        esc(version) +
        "</strong>" +
        (current ? "<span>Installed</span>" : "") +
        '<time datetime="' +
        esc(day) +
        '">' +
        date.format(new Date(day)) +
        "</time></div>" +
        '<div class="releaseTitle">' +
        esc(title) +
        "</div></div>" +
        icon("arrow") +
        "</summary><ul>" +
        changes.map((text) => "<li>" + esc(text) + "</li>").join("") +
        "</ul></details>"
      );
    })
    .join("");
  return dialog(
    "What’s new in Ferrum Files",
    "Release history",
    "Done",
    null,
    '<div class="updates">' + list + "</div>",
    (_, done) => {
      dlg.classList.add("updateDialog");
      dlg.scrollTop = 0;
      done.focus({ preventScroll: true });
    },
    true,
  );
}

// Persist only navigation state. Queries and search terms stay in memory.
let sessionTimer;
function saveSession() {
  clearTimeout(sessionTimer);
  if (!tabs.length) return;
  const session = prefs.restore
    ? {
        index: tabs.indexOf(tab),
        tabs: tabs.map((t) => ({
          active: t.panes.indexOf(t.active),
          panes: t.panes.map((p) => ({ path: p.path, grid: p.grid })),
        })),
      }
    : null;
  if (JSON.stringify(session) !== JSON.stringify(prefs.session)) {
    prefs.session = session;
    save();
  }
}
function scheduleSession() {
  clearTimeout(sessionTimer);
  sessionTimer = setTimeout(saveSession, 300);
}
function startTabs(start) {
  const session = prefs.restore && prefs.session;
  if (!session?.tabs?.length) return newTab(start || home);
  for (const state of session.tabs) {
    const panes = state.panes
      .filter((p) => typeof p.path === "string" && p.path)
      .slice(0, 2)
      .map((p) => Object.assign(pane(p.path), { grid: !!p.grid }));
    if (panes.length)
      tabs.push({ panes, active: panes[state.active] || panes[0] });
  }
  if (!tabs.length) return newTab(start || home);
  let active = tabs[session.index] || tabs[0];
  if (start) {
    active = tabs.find((t) => t.panes.some((p) => same(p.path, start)));
    if (!active) {
      const a = pane(start);
      active = { panes: [a], active: a };
      tabs.push(active);
    } else active.active = active.panes.find((p) => same(p.path, start));
  }
  activate(active);
  return Promise.allSettled(tabs.flatMap((t) => t.panes.map((a) => load(a))));
}

// Watch only the visible panes. Re-arm before reading the next directory snapshot.
const watching = new Map();
function syncWatches() {
  for (const [a, w] of watching) {
    if (
      tab.panes.includes(a) &&
      a.path === w.path &&
      !a.q &&
      !a.filter &&
      !a.tag &&
      !a.global
    )
      continue;
    watching.delete(a);
    clearTimeout(w.timer);
    clearTimeout(w.reload);
    send("cancel", { channel: w.channel });
  }
  for (const a of tab.panes) {
    if (a.global || a.q || a.filter || a.tag || watching.has(a)) continue;
    const w = { path: a.path, channel: 1000000 + a.id };
    watching.set(a, w);
    const refresh = () => {
      w.reload = null;
      if (watching.get(a) !== w || a.q || a.filter || a.path !== w.path) return;
      if (
        processing ||
        a.busy ||
        a.sizing ||
        dlg.open ||
        closing ||
        !$("#menu").hidden ||
        $("#address").contains(document.activeElement)
      ) {
        w.reload = setTimeout(refresh, 500);
        return;
      }
      load(a, false, true);
    };
    async function arm() {
      if (watching.get(a) !== w) return;
      let changed;
      try {
        changed = await api("watch", { path: w.path, channel: w.channel });
      } catch {
        changed = "fallback";
      }
      if (watching.get(a) !== w || !changed) return;
      w.timer = setTimeout(arm, changed === "fallback" ? 3500 : 0);
      if (!w.reload)
        w.reload = setTimeout(refresh, changed === "fallback" ? 3100 : 180);
    }
    arm();
  }
}

let draftTimer,
  draftStarted = false;
function scheduleDrafts() {
  if (!draftTimer && !closing)
    draftTimer = setTimeout(() => writeDrafts().catch(toast), 450);
}
async function writeDrafts(consumed = [], clear = false) {
  clearTimeout(draftTimer);
  draftTimer = null;
  const dirty = clear
    ? []
    : docs
        .filter((d) => d.dirty)
        .map((d) => ({
          path: d.path,
          name: d.name,
          raw: d.raw,
          text: d.state.doc.toString(),
          eol: d.eol,
          bom: d.bom,
        }));
  if (!dirty.length && !draftStarted && !consumed.length) return;
  draftStarted = true;
  await api("drafts", { docs: dirty, consumed });
}
async function recoverEditor() {
  const groups = await api("recover");
  if (!groups?.length) return;
  const drafts = groups.flatMap((g) => g.docs);
  await initEngine();
  for (const d of drafts) {
    const duplicate = d.path && docs.some((o) => same(o.path, d.path));
    loadNote(duplicate ? null : d.path, d.raw, d.text);
    if (duplicate || !d.path)
      note.name = duplicate ? "Recovered " + label(d.path) : d.name;
    note.bom = d.bom;
    note.eol = d.eol;
  }
  paintDocs();
  protect();
  await writeDrafts(groups.map((g) => g.id));
  toast(
    "Recovered " +
      drafts.length +
      " unsaved document(s). Review before saving.",
  );
}

// The thumbnail queue is bounded both in flight and in retained images.
const thumbnails = new Map(),
  requests = new Map();
let thumbWorkers = 0;
function showThumbnails(a) {
  if (!a.grid || !prefs.thumbnails) return;
  for (const card of a.canvas.querySelectorAll("[data-row]")) {
    const r = a.rows[card.dataset.row];
    if (
      r.dir ||
      !/\.(avif|bmp|gif|heic|jpe?g|png|tiff?|webp|mp4|mov|m4v|mkv|webm|avi|wmv|mpeg|mpg)$/i.test(
        r.name,
      )
    )
      continue;
    const key = JSON.stringify([r.path, r.size, r.time]);
    const place = card.querySelector(".fileIcon");
    const apply = (url) => {
      if (!place.isConnected || !url) return;
      const img = new Image();
      img.alt = "";
      img.className = "miniature";
      img.src = url;
      place.replaceChildren(img);
    };
    if (thumbnails.has(key)) {
      apply(thumbnails.get(key));
      continue;
    }
    if (!requests.has(key))
      requests.set(key, { path: r.path, targets: new Map(), busy: false });
    requests.get(key).targets.set(a, { place, apply });
  }
  pumpThumbs();
}
function pumpThumbs() {
  for (const [key, req] of requests) {
    if (thumbWorkers >= 3) break;
    if (req.busy) continue;
    if (![...req.targets.values()].some((t) => t.place.isConnected)) {
      requests.delete(key);
      continue;
    }
    req.busy = true;
    thumbWorkers++;
    api("thumb", { path: req.path })
      .catch(() => null)
      .then((url) => {
        thumbnails.set(key, url);
        if (thumbnails.size > 220)
          thumbnails.delete(thumbnails.keys().next().value);
        for (const { apply } of req.targets.values()) apply(url);
      })
      .finally(() => {
        requests.delete(key);
        thumbWorkers--;
        pumpThumbs();
      });
  }
}

const historyOps = [];
function remember(label, rows) {
  if (!rows.length) return;
  historyOps.push({ label, rows });
  if (historyOps.length > 40) historyOps.shift();
}
async function recordPaths(label, pairs) {
  const rows = [];
  for (const [old, dest] of pairs) {
    try {
      rows.push([old, dest, await api("stamp", { path: dest })]);
    } catch {
      toast("Could not record undo for " + dest);
      return;
    }
  }
  remember(label, rows);
}
async function undoFiles() {
  const op = historyOps.at(-1);
  if (!op) return toast("No file operations to undo.");
  if (processing) return toast("Wait for the current operation.");
  if (
    !op.rows[0][0] &&
    (await dialog(
      "Undo " + op.label + "?",
      "Send " +
        op.rows.length +
        " created item(s) to the Recycle Bin? Windows may warn if recycling is unavailable.",
      "Continue",
    )) === null
  )
    return;
  await perform(async () => {
    const result = await api("undo", { rows: op.rows });
    if (result?.done?.length) {
      remap(result.done);
      op.rows.splice(op.rows.length - result.done.length);
    }
    if (result?.error) throw Error(result.error);
    historyOps.pop();
  }, "Undid " + op.label);
}

let transferJob;
const transferPanel = document.createElement("div");
transferPanel.id = "transferPanel";
transferPanel.hidden = true;
document.body.append(transferPanel);
function paintTransfer() {
  const job = transferJob;
  if (!job) return;
  const fraction = job.success
    ? 1
    : Math.min(1, job.total ? job.done / job.total : 0);
  const remaining = job.rate ? (job.total - job.done) / job.rate : 0;
  const eta =
    remaining > 60
      ? Math.ceil(remaining / 60) + " min"
      : Math.max(1, Math.ceil(remaining)) + " sec";
  transferPanel.innerHTML =
    '<div class="pair"><strong class="grow">' +
    (job.success
      ? "Transfer complete"
      : job.error
        ? "Transfer stopped"
        : job.paused
          ? "Paused"
          : job.moving
            ? "Moving files"
            : "Copying files") +
    "</strong>" +
    btn("hideTransfer", "minus", "Hide transfer panel") +
    '</div><div class="trunc" title="' +
    esc(job.path) +
    '">' +
    esc(job.label || job.path) +
    '</div><progress max="1" ' +
    (job.total || job.success ? 'value="' + fraction + '"' : "") +
    '></progress><div class="transferStats">' +
    Math.floor(fraction * 100) +
    "% · " +
    bytes(job.done) +
    " / " +
    bytes(job.total) +
    (job.running && !job.paused && job.rate
      ? " · " + bytes(job.rate) + "/s · " + eta + " left"
      : "") +
    "</div>" +
    (job.error
      ? '<div class="transferError">' + esc(job.error) + "</div>"
      : "") +
    '<div class="pair">' +
    (job.running
      ? btn(
          "toggleTransfer",
          job.paused ? "forward" : "stop",
          "Pause or resume",
          job.paused ? "Resume" : "Pause",
        ) + btn("cancelTransfer", "close", "Cancel transfer", "Cancel")
      : job.error
        ? btn(
            "retryTransfer",
            "refresh",
            "Retry remaining items",
            "Retry",
            "primary",
          )
        : "") +
    "</div>";
}
async function runTransfer(files, path, moving = false, seq = null) {
  if (processing) return toast("Wait for the current file operation.");
  if (!files.length) return;
  const job = (transferJob = {
    files,
    path,
    moving,
    seq,
    running: true,
    total: 0,
    done: 0,
    rate: 0,
  });
  processing = true;
  transferPanel.hidden = false;
  paintTransfer();
  status();
  let last = performance.now(),
    before = 0,
    polling = false;
  const timer = setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      const state = await api("control");
      if (!job.running || !state) return;
      const now = performance.now();
      if (!state.paused && state.done > before)
        job.rate = ((state.done - before) * 1000) / (now - last);
      before = state.done;
      last = now;
      Object.assign(job, state);
      paintTransfer();
      status();
    } finally {
      polling = false;
    }
  }, 350);
  try {
    const result = await api("transfer", { path, files, moving });
    const rows = result.done;
    if (rows.length) {
      job.files = files.slice(rows.length);
      if (moving) remap(rows);
      remember(
        moving ? "move" : "copy",
        rows.map(([src, dst, stamp]) => [moving ? src : null, dst, stamp]),
      );
    }
    if (result.error) throw Error(result.error);
    const state = await api("control");
    Object.assign(job, state);
    job.success = true;
    job.label = path;
    if (moving && seq != null) {
      await api("finishCut", { seq });
      cut = [];
    }
  } catch (e) {
    job.error = e.message;
  } finally {
    clearInterval(timer);
    processing = false;
    job.running = false;
    refreshAll();
    paintTransfer();
    status();
    if (job.success)
      setTimeout(() => {
        if (transferJob === job) transferPanel.hidden = true;
      }, 3200);
  }
}
async function controlJob(cmd) {
  const j = transferJob;
  if (!j) return toast("No recent transfers.");
  if (cmd === "hideTransfer") {
    transferPanel.hidden = true;
    return;
  }
  transferPanel.hidden = false;
  if (cmd === "retryTransfer" && !j.running)
    return runTransfer(j.files, j.path, j.moving, j.seq);
  if (j.running && cmd !== "transfers") {
    const op =
      cmd === "cancelTransfer" ? "cancel" : j.paused ? "resume" : "pause";
    Object.assign(j, await api("control", { op }));
  }
  paintTransfer();
}

async function advancedSearch(a) {
  if (a.global || a.tag) return toast("Open a folder to search its contents.");
  const values = a.filter || {};
  const field = (key, label, type = "text", hint = "") =>
    "<label>" +
    label +
    '<input id="filter-' +
    key +
    '" type="' +
    type +
    '" value="' +
    esc(values[key] ?? "") +
    '" placeholder="' +
    hint +
    '" ' +
    (type === "number" ? 'min="0" step="any"' : "") +
    "></label>";
  const result = await dialog(
    "Advanced search",
    "Search this folder and its subfolders. Date filters use the modified date. Content search reads local UTF-8 text files.",
    "Search",
    null,
    '<div class="fields">' +
      field("ext", "Extensions", "text", "pdf, txt, jpg") +
      field("contains", "File contains", "text", "Text or phrase") +
      field("minMB", "Minimum size (MB)", "number") +
      field("maxMB", "Maximum size (MB)", "number") +
      field("start", "From", "date") +
      field("end", "Through", "date") +
      "</div>",
    () => () =>
      Object.fromEntries(
        [...dlg.querySelectorAll("[id^=filter-]")].map((x) => [
          x.id.slice(7),
          x.value.trim(),
        ]),
      ),
    true,
  );
  if (!result) return;
  const f = result;
  if (f.minMB) f.min = Math.round(Number(f.minMB) * 1048576);
  if (f.maxMB) f.max = Math.round(Number(f.maxMB) * 1048576);
  if (f.start) f.from = +new Date(f.start + "T00:00:00");
  if (f.end) {
    const end = new Date(f.end + "T00:00:00");
    f.until = end.setDate(end.getDate() + 1);
  }
  if (f.min > f.max || f.from >= f.until)
    return toast("Check the range and try again.");
  go(a.path, a, {
    q: a.q,
    filter: Object.values(f).some((v) => v !== "") ? f : null,
  });
}
async function makeZip(rows) {
  const root = parent(rows[0].path);
  let name = await dialog(
    "Create ZIP",
    root,
    "Create",
    rows.length === 1 ? rows[0].name + ".zip" : "Archive.zip",
  );
  if (!name) return;
  if (!/\.zip$/i.test(name)) name += ".zip";
  return perform(async () => {
    const path = await api("zipCreate", {
      path: root,
      files: rows.map((r) => r.path),
      name,
    });
    await recordPaths("ZIP creation", [[null, path]]);
  }, "Created " + name);
}
async function extractZip(row) {
  const name = await dialog(
    "Extract ZIP",
    "Create a new folder beside the archive. Existing files are never replaced.",
    "Extract",
    row.name.slice(0, -4) || "Extracted",
  );
  if (!name) return;
  return perform(async () => {
    const path = await api("zipExtract", { path: row.path, name });
    await recordPaths("extraction", [[null, path]]);
  }, "Extracted to " + name);
}
async function browseZip(row) {
  const entries = await api("zipBrowse", { path: row.path });
  let prefix = "";
  const answer = await dialog(
    row.name,
    entries.length.toLocaleString() + " entries · Read-only ZIP browser",
    "Extract all",
    null,
    '<div class="pair"><button type="button" id="zipBack">↑ Up</button><strong class="trunc" id="zipPath"></strong></div><div id="zipRows" class="itemList"></div>',
    () => {
      function renderZip() {
        $("#zipBack").disabled = !prefix;
        $("#zipPath").textContent = "/" + prefix;
        const children = new Map();
        for (const [name, size, dir] of entries) {
          if (!name.startsWith(prefix) || name === prefix) continue;
          const rest = name.slice(prefix.length),
            first = rest.split("/")[0];
          if (!first || first === "." || first === "..") continue;
          children.set(first, rest.includes("/") || dir ? null : size);
        }
        const arr = [...children].sort(
          ([a, x], [b, y]) =>
            Number(x !== null) - Number(y !== null) || coll.compare(a, b),
        );
        let page = 0;
        const paint = () => {
          $("#zipRows").innerHTML =
            arr
              .slice(page * 200, (page + 1) * 200)
              .map(
                ([name, size], i) =>
                  '<button type="button" data-index="' +
                  (page * 200 + i) +
                  '" ' +
                  (size !== null ? "disabled" : "") +
                  ">" +
                  icon(size === null ? "folder" : "file") +
                  '<span class="trunc grow">' +
                  esc(name) +
                  "</span><small>" +
                  (size === null ? "Open" : bytes(size)) +
                  "</small></button>",
              )
              .join("") || "<p>Empty folder</p>";
          if (arr.length > 200)
            $("#zipRows").insertAdjacentHTML(
              "beforeend",
              '<div class="pair"><button type="button" data-nav="-1" ' +
                (!page ? "disabled" : "") +
                '>Previous</button><button type="button" data-nav="1" ' +
                ((page + 1) * 200 >= arr.length ? "disabled" : "") +
                ">Next</button></div>",
            );
          $("#zipRows").scrollTop = 0;
        };
        $("#zipRows").onclick = (e) => {
          const b = e.target.closest("button");
          if (!b) return;
          if (b.dataset.nav) {
            page += Number(b.dataset.nav);
            paint();
            return;
          }
          if (b.dataset.index != null) {
            prefix += arr[+b.dataset.index][0] + "/";
            renderZip();
          }
        };
        paint();
      }
      $("#zipBack").onclick = () => {
        prefix = prefix.replace(/[^/]+\/$/, "");
        renderZip();
      };
      renderZip();
    },
    true,
  );
  if (answer !== null) return extractZip(row);
}
const binPageSize = 500;
const binCount = (n) => n.toLocaleString() + " item" + (n === 1 ? "" : "s");
function binItem(r, i) {
  const ext = r.name.split(".").pop().toLowerCase();
  const artHtml = art({ dir: r.dir, path: r.item, type: types[ext] });
  const size =
    r.bytes != null && (!r.dir || r.bytes > 0) ? bytes(r.bytes) : r.size || "—";
  return (
    '<div class="binEntry"><div class="binIdentity">' +
    artHtml +
    '<div class="trunc"><strong class="trunc" title="' +
    esc(r.name) +
    '">' +
    esc(r.name) +
    "</strong>" +
    '<small class="trunc" title="' +
    esc(r.origin) +
    '">' +
    esc(r.origin || "Original folder unavailable") +
    "</small></div></div>" +
    '<span class="binWhen trunc" title="' +
    esc(r.date) +
    '">' +
    esc(r.date || "—") +
    "</span>" +
    '<span class="binSize" title="' +
    esc(r.bytes != null ? r.bytes.toLocaleString() + " bytes" : size) +
    '">' +
    esc(size) +
    "</span>" +
    '<div class="binActions"><button type="button" data-op="restore" data-i="' +
    i +
    '" title="Restore ' +
    esc(r.name) +
    '">' +
    icon("back") +
    "<span>Restore</span></button>" +
    '<button type="button" class="danger" data-op="delete" data-i="' +
    i +
    '" title="Permanently delete ' +
    esc(r.name) +
    '" aria-label="Permanently delete ' +
    esc(r.name) +
    '">' +
    icon("delete") +
    "</button></div></div>"
  );
}

async function recycleManager(
  state = { query: "", sort: "deleted", dir: -1, page: 0 },
) {
  if (dlg.open) return;
  let choice;
  const content =
    '<div class="binTitle"><div class="binMark">' +
    icon("delete") +
    "</div>" +
    '<div class="grow"><div class="binHeading" role="heading" aria-level="2">Recycle Bin</div>' +
    '<div id="binSummary" aria-live="polite">Calculating size…</div></div>' +
    '<button type="button" id="binEmpty" disabled>' +
    icon("delete") +
    "Empty Recycle Bin</button></div>" +
    '<div class="binTools"><div class="binField">' +
    icon("search") +
    '<input type="search" aria-label="Search Recycle Bin" id="binSearch" placeholder="Search by name or original folder"></div>' +
    '<button type="button" id="binRefresh" aria-label="Refresh Recycle Bin" title="Refresh">' +
    icon("refresh") +
    "</button>" +
    '<button type="button" id="binWindows">' +
    icon("open") +
    "Open in Windows</button></div>" +
    '<div id="binTable"><div id="binHead"></div><div id="binRows"><div class="binBlank">Reading Recycle Bin…</div></div></div>' +
    '<div class="binFoot"><span class="grow" id="binResult" aria-live="polite"></span>' +
    '<button type="button" id="binPrev">Previous</button><button type="button" id="binNext">Next</button></div>';
  await dialog(
    "Recycle Bin",
    "",
    "Done",
    null,
    content,
    () => {
      dlg.classList.add("binWindow");
      const query = $("#binSearch"),
        rows = $("#binRows"),
        head = $("#binHead"),
        summary = $("#binSummary"),
        empty = $("#binEmpty"),
        count = $("#binResult"),
        prev = $("#binPrev"),
        next = $("#binNext"),
        reload = $("#binRefresh");
      let totals,
        items = [],
        matches = [],
        generation = 0;
      query.value = state.query;
      query.focus();
      query.onkeydown = (e) => {
        if (e.key === "Enter") e.preventDefault();
      };
      function renderPage() {
        state.page = Math.max(
          0,
          Math.min(state.page, Math.ceil(matches.length / binPageSize) - 1),
        );
        const start = state.page * binPageSize,
          end = Math.min(matches.length, start + binPageSize);
        rows.innerHTML =
          matches.slice(start, end).map(binItem).join("") ||
          '<div class="binBlank">' +
            icon(items.length ? "search" : "delete") +
            "<strong>" +
            (items.length
              ? "No matches"
              : totals?.count
                ? "List unavailable"
                : "Recycle Bin is empty") +
            "</strong>" +
            (items.length
              ? "Try a different name or folder."
              : totals?.count
                ? "Choose Open in Windows to see the remaining items."
                : "") +
            "</div>";
        $("#binTable").scrollTop = 0;
        prev.hidden = next.hidden = matches.length <= binPageSize;
        prev.disabled = !start;
        next.disabled = end === matches.length;
        count.textContent =
          (matches.length > binPageSize ? start + 1 + "–" + end + " of " : "") +
          (state.query.trim()
            ? matches.length.toLocaleString() +
              " matches · " +
              binCount(items.length) +
              " total"
            : binCount(matches.length));
      }
      function paint() {
        const q = state.query.trim().toLowerCase();
        matches = items.filter((r) =>
          (r.name + " " + r.origin).toLowerCase().includes(q),
        );
        matches.sort((a, b) => {
          const k = state.sort;
          if (k === "name") return state.dir * coll.compare(a.name, b.name);
          if ((a[k] == null) !== (b[k] == null)) return a[k] == null ? 1 : -1;
          if (a[k] == null) return 0;
          return state.dir * (a[k] - b[k]) || coll.compare(a.name, b.name);
        });
        head.innerHTML =
          [
            ["name", "Name & original folder"],
            ["deleted", "Date deleted"],
            ["bytes", "Size"],
          ]
            .map(
              ([key, label]) =>
                '<button type="button" data-sort="' +
                key +
                '" class="' +
                (state.sort === key ? "active" : "") +
                '" ' +
                (state.sort === key
                  ? 'aria-label="' +
                    label +
                    ", sorted " +
                    (state.dir === 1 ? "ascending" : "descending") +
                    '"'
                  : "") +
                ">" +
                label +
                (state.sort === key
                  ? icon(state.dir === 1 ? "rise" : "arrow")
                  : "") +
                "</button>",
            )
            .join("") + "<span>Actions</span>";
        renderPage();
      }
      function finish(op) {
        choice = op;
        dlg.close("cancel");
      }
      async function loadBin() {
        const token = ++generation;
        const current = () => rows.isConnected && generation === token;
        totals = null;
        reload.disabled = query.disabled = empty.disabled = true;
        head.innerHTML = "";
        count.textContent = "";
        prev.hidden = next.hidden = true;
        rows.innerHTML = '<div class="binBlank">Reading Recycle Bin…</div>';
        summary.textContent = "Calculating size…";
        const summaryTask = api("binSummary")
          .then((info) => {
            if (!current()) return;
            totals = info;
            summary.innerHTML =
              '<strong title="' +
              info.bytes.toLocaleString() +
              ' bytes">' +
              bytes(info.bytes) +
              "</strong> <span>·</span> " +
              binCount(info.count) +
              " <span>·</span> All drives";
          })
          .catch(() => {
            if (current()) summary.textContent = "Total size unavailable";
          });
        try {
          const result = await api("bin");
          if (!current()) return;
          items = result;
          await summaryTask;
          if (!current()) return;
          query.disabled = false;
          empty.disabled = !totals?.count;
          paint();
          query.focus();
        } catch {
          if (current())
            rows.innerHTML =
              '<div class="binBlank">Could not load items. Refresh or open the Recycle Bin in Windows.</div>';
        } finally {
          if (current()) reload.disabled = false;
        }
      }
      query.oninput = () => {
        state.query = query.value;
        state.page = 0;
        paint();
      };
      head.onclick = (e) => {
        const key = e.target.closest("button")?.dataset.sort;
        if (!key) return;
        state.dir = state.sort === key ? -state.dir : key === "name" ? 1 : -1;
        state.sort = key;
        state.page = 0;
        paint();
      };
      prev.onclick = () => {
        state.page--;
        renderPage();
      };
      next.onclick = () => {
        state.page++;
        renderPage();
      };
      reload.onclick = loadBin;
      $("#binWindows").onclick = () => finish({ op: "windows" });
      empty.onclick = () => {
        if (totals?.count) finish({ op: "empty", summary: totals });
      };
      rows.onclick = (e) => {
        const b = e.target.closest("button[data-op]");
        if (!b) return;
        const item = matches[state.page * binPageSize + Number(b.dataset.i)];
        if (item) finish({ ...item, op: b.dataset.op });
      };
      loadBin();
    },
    true,
  );
  if (!choice) return;
  if (choice.op === "windows") return api("nativeBin");
  const all = choice.op === "empty",
    remove = all || choice.op === "delete";
  const message = all
    ? "Permanently delete all " +
      binCount(choice.summary.count) +
      " (" +
      bytes(choice.summary.bytes) +
      ") in your Recycle Bin across all drives?" +
      (state.query.trim()
        ? " This includes items hidden by your search."
        : "") +
      "\n\nThis cannot be undone."
    : choice.name +
      "\n" +
      choice.origin +
      (remove ? "\nThis cannot be undone." : "");
  const confirmed = await dialog(
    all
      ? "Empty Recycle Bin?"
      : remove
        ? "Permanently delete this item?"
        : "Restore this item?",
    message,
    all ? "Empty Recycle Bin" : remove ? "Delete permanently" : "Restore",
    null,
    "",
    () => {
      if (remove) dlg.classList.add("binConfirm");
    },
  );
  if (confirmed !== null) {
    if (processing) {
      await dialog(
        "Recycle Bin",
        "Wait for the other file operation to finish before changing the Recycle Bin.",
        "OK",
      );
      return recycleManager(state);
    }
    processing = true;
    try {
      if (all) {
        const after = await api("emptyBin", {
          confirmed: true,
          summary: choice.summary,
        });
        state.query = "";
        state.page = 0;
        if (after.count)
          throw Error(
            binCount(after.count) + " remain. Review the updated list.",
          );
      } else {
        const sent = await api("bin", choice);
        if (!sent) throw Error("This item is no longer available.");
        await new Promise((r) => setTimeout(r, 650));
      }
      refreshAll();
    } catch (e) {
      await dialog("Recycle Bin", e.message, "OK");
    } finally {
      processing = false;
    }
  }
  return recycleManager(state);
}
