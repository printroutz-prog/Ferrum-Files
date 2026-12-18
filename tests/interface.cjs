const { chromium } = require(process.argv[2] || "playwright-core");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const file = (name) => fs.readFileSync(__dirname + "/../src/" + name, "utf8");
const html = file("index.html")
  .replace(
    /\/\*(STYLE|PERSONAL|CODE|NOTES|COLLAPSE|WORKSPACE|WORKSTYLE)\*\//g,
    (_, id) =>
      file(
        {
          WORKSPACE: "workspace.js",
          WORKSTYLE: "workspace.css",
          STYLE: "style.css",
          PERSONAL: "personal.css",
          CODE: "app.js",
          NOTES: "personal.js",
          COLLAPSE: "collapse.js",
        }[id],
      ),
  )
  .replace("/*UPDATES*/", () => file("updates.json").replaceAll("<", "\\u003c"))
  .replaceAll(
    "__VERSION__",
    fs
      .readFileSync(__dirname + "/../Cargo.toml", "utf8")
      .match(/^version = "([^"]+)"/m)[1],
  )
  .replace(
    "__MARK__",
    fs.readFileSync(__dirname + "/../src/mark.png").toString("base64"),
  )
  .replace("__SURFACE__", "#19191c");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1160, height: 750 },
      timezoneId: "Europe/London",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    await page.evaluate(() => {
      const home = "C:\\Example",
        downloads = "D:\\Received";
      const when = (d, h) => {
        const t = new Date();
        t.setDate(t.getDate() - d);
        return t.setHours(h, 2, 0, 0);
      };
      const row = (name, d, h, dir = false) => [
        name,
        dir,
        dir ? 0 : 65322,
        when(60 - d, 2),
        null,
        false,
        d === null ? null : when(d, h),
      ];
      window.example = [
        row("Archive", 6, 10, true),
        row("Project brief.pdf", 0, 9),
        row("Lakeside.jpg", 1, 11),
        row("Recording.mp3", 0, 17),
        row("Screenshots", 1, 15, true),
        row("Design.zip", 3, 12),
        row("Travel notes.txt", 3, 14),
        row("Report.csv", null, 1),
        row("Notebook.txt", 0, 12),
      ];
      window.ipc = {
        postMessage(s) {
          const { cmd, id, path, q } = JSON.parse(s);
          if (cmd === "firstFrame") return window.enterFerrum();
          if (!id) return;
          const r =
            cmd === "boot"
              ? {
                  places: [
                    ["Home", home, "home"],
                    ["Downloads", downloads, "down"],
                  ],
                  start: downloads + "\\",
                }
              : cmd === "drives"
                ? []
                : cmd === "list"
                  ? {
                      path,
                      rows: window.example.filter(
                        (r) => !q || r[0].includes(q),
                      ),
                    }
                  : null;
          queueMicrotask(() => window.receive(id, r));
        },
      };
    });
    await page.setContent(html);
    await page.waitForSelector(".download-day");
    await page.click("#release");
    await page.waitForSelector(".updates details[open]");
    const versions = JSON.parse(file("updates.json"));
    assert.equal(await page.textContent("#version"), "v" + versions[0].version);
    assert.equal(
      await page.locator(".updates details").count(),
      versions.length,
    );
    assert.ok(
      (await page.textContent(".updates details:first-child summary")).includes(
        "Installed",
      ),
    );
    await page.locator(".updates summary").nth(2).click();
    assert.ok(
      await page
        .locator(".updates details")
        .nth(2)
        .locator("li")
        .first()
        .isVisible(),
    );
    if (process.env.FERRUM_UI_PREVIEW)
      await page.screenshot({
        path: process.env.FERRUM_UI_PREVIEW + "/updates.png",
      });
    await page.keyboard.press("Escape");
    await page.click('[data-do="more"]');
    await page
      .locator("#menu button")
      .filter({ hasText: "What’s new" })
      .click();
    assert.equal(await page.locator(".updates details[open]").count(), 1);
    await page.click("#actions .primary");
    await page.waitForSelector("dialog", { state: "hidden" });
    console.log(
      "PASS release history from title bar and More, expand, Escape and Done",
    );
    const names = () => page.locator(".name").allTextContents();
    const days = () => page.locator(".download-day strong").allTextContents();
    const expected = [
      "Recording.mp3",
      "Notebook.txt",
      "Project brief.pdf",
      "Screenshots",
      "Lakeside.jpg",
      "Travel notes.txt",
      "Design.zip",
      "Archive",
      "Report.csv",
    ];
    assert.deepEqual(await names(), expected);
    const labels = await days();
    assert.equal(labels.length, 5);
    assert.match(labels[0], /^Today · /);
    assert.match(labels[1], /^Yesterday · /);
    assert.equal(labels.at(-1), "Date unknown");
    assert.deepEqual(
      await page.locator(".download-day span").allTextContents(),
      ["3", "2", "2", "1", "1"],
    );

    await page.click('[data-do="sort:created"]');
    assert.equal((await names())[0], "Archive");
    assert.equal((await names()).at(-1), "Report.csv");
    await page.click('[data-do="sort"]');
    await page.locator("#menu button").filter({ hasText: "Modified" }).click();
    assert.equal((await days()).length, 0);
    assert.ok(await page.locator('[data-do="sort:time"].sorted').count());
    await page.click('[data-do="sort"]');
    await page
      .locator("#menu button")
      .filter({ hasText: "Downloaded" })
      .click();
    assert.deepEqual(await names(), expected);
    await page.click('[data-do="grid"]');

    await page.click('[data-row="2"]');
    await page.keyboard.press("ArrowDown");
    assert.equal(
      await page.locator(".selected .name").textContent(),
      "Lakeside.jpg",
    );
    await page.keyboard.press("Shift+ArrowUp");
    assert.equal(await page.locator(".selected").count(), 4);
    await page.click('[data-do="list"]');
    await page.click('aside [data-path="C:\\\\Example"]');
    assert.equal((await days()).length, 0);
    assert.equal((await names())[0], "Archive");
    await page.click('[data-do="sort:type"]');
    await page.click('aside [data-path="D:\\\\Received"]');
    assert.deepEqual(await names(), expected);
    await page.click('[data-do="back"]');
    assert.ok(await page.locator('[data-do="sort:type"].sorted').count());
    await page.click('[data-do="next"]');
    assert.deepEqual(await names(), expected);
    await page.fill("#search", "Notebook");
    await page.waitForFunction(
      () => document.querySelectorAll("[data-row]").length === 1,
    );
    assert.equal((await days()).length, 1);
    await page.fill("#search", "");
    await page.waitForFunction(
      () => document.querySelectorAll("[data-row]").length === 9,
    );
    await page.click('[data-do="split"]');
    assert.equal(await page.locator(".pane .download-day").count(), 10);
    await page.click('[data-do="split"]');
    await page.evaluate(async () => {
      window.example = Array.from({ length: 6000 }, (_, i) => [
        "Item " + i,
        false,
        1,
        0,
        null,
        false,
        new Date(2026, 6, 1, 1, 0).getTime() - i * 3600000,
      ]);
      prefs.compact = true;
      prefs.light = true;
      await load(cur);
    });
    for (const view of ["grid", "list"]) {
      await page.click('[data-do="' + view + '"]');
      for (const pos of [0.5, 0.98, 0.18, 1, 0]) {
        await page.evaluate((pos) => {
          cur.list.scrollTop = cur.list.scrollHeight * pos;
        }, pos);
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
            ),
        );
        const stats = await page.evaluate(() => {
          const b = cur.list.getBoundingClientRect();
          const rects = Array.from(cur.canvas.children, (x) =>
            x.getBoundingClientRect(),
          );
          const visible = rects.filter(
            (x) => x.bottom > b.top && x.top < b.bottom,
          );
          const overlap = visible.some((x, i) =>
            visible
              .slice(i + 1)
              .some(
                (y) =>
                  x.left < y.right - 1 &&
                  x.right > y.left + 1 &&
                  x.bottom > y.top &&
                  x.top < y.bottom,
              ),
          );
          return [
            visible.length,
            overlap,
            rects.length,
            !!document.querySelector('[data-row="5999"]'),
          ];
        });
        assert.ok(stats[0] > 0 && !stats[1] && stats[2] < 300);
        if (pos === 1) assert.equal(stats[3], true);
      }
    }
    assert.deepEqual(
      await page.evaluate(() =>
        downloadLayout(
          [
            { created: Date.parse("2026-07-15T23:10:00Z") },
            { created: Date.parse("2026-07-15T22:50:00Z") },
          ],
          4,
          97,
        ).lines.map((l) => l.count),
      ),
      [1, 1],
    );

    await page.evaluate(async () => {
      window.example = window.example.slice(0, 5);
      await load(cur);
      await newTab(home);
      split();
      switchPane(tab.panes[1]);
      go(places[1][1]);
      saveSession();
      const count = tabs.length;
      tabs = [];
      await startTabs();
      if (
        count !== tabs.length ||
        tab.panes.length !== 2 ||
        cur !== tab.panes[1] ||
        cur.path !== places[1][1]
      )
        throw Error("session restoration");
      split();
      window.writes = [];
      window.binItems = [
        {
          name: "Project notes.txt",
          item: "file1",
          origin: "C:\\Example\\Documents",
          date: "17/12/2026 15:31",
          bytes: 1593,
          deleted: 10,
        },
        {
          name: "Coastline.jpg",
          item: "file2",
          origin: "D:\\Photos\\Summer",
          date: "16/12/2026 18:04",
          bytes: 4718592,
          deleted: 9,
        },
        {
          name: "Design exports",
          item: "folder1",
          origin: "D:\\Projects",
          date: "15/12/2026 13:27",
          dir: true,
          bytes: 67108864,
          deleted: 8,
        },
        {
          name: "Recording.mp4",
          item: "file3",
          origin: "D:\\Received",
          date: "14/12/2026 12:13",
          bytes: 1073741824,
          deleted: 7,
        },
        {
          name: "Archive.zip",
          item: "file4",
          origin: "D:\\Projects",
          date: "10/12/2026 16:20",
          bytes: 25165824,
          deleted: 6,
        },
        {
          name: "Invoices.pdf",
          item: "file5",
          origin: "C:\\Example\\Documents",
          date: "09/12/2026 09:22",
          bytes: 262144,
          deleted: 5,
        },
        {
          name: "Cover art.png",
          item: "file6",
          origin: "D:\\Photos",
          date: "02/12/2026 16:30",
          bytes: 163840,
          deleted: 4,
        },
      ];
      const original = window.ipc.postMessage;
      window.ipc.postMessage = (s) => {
        const m = JSON.parse(s),
          { cmd, id } = m;
        window.writes.push(m);
        const answer = (r) => queueMicrotask(() => window.receive(id, r));
        if (cmd === "watch") {
          window.watchDone = () => answer(true);
          return;
        }
        if (cmd === "zipBrowse")
          return answer([
            ["Folder/readme.md", 45, false],
            ["Other.txt", 900, false],
          ]);
        if (cmd === "binSummary")
          return answer({
            count: binItems.length,
            bytes: binItems.length ? 1610612736 : 0,
          });
        if (cmd === "bin") return answer(binItems);
        if (cmd === "emptyBin") {
          if (m.confirmed === true && m.summary.count === binItems.length)
            window.binItems = [];
          return answer({ count: binItems.length, bytes: 0 });
        }
        if (cmd === "transfer") {
          window.transId = id;
          window.progress = { done: 4, total: 100, paused: false };
          if (window.retry) answer({ done: [["a", "b", "stamp"]] });
          return;
        }
        if (cmd === "control") {
          if (m.op === "cancel") {
            window.retry = true;
            window.receive(window.transId, { done: [], error: "Cancelled" });
          }
          if (m.op === "pause") window.progress.paused = true;
          if (m.op === "resume") window.progress.paused = false;
          return answer(window.progress);
        }
        if (cmd === "recover")
          return answer([
            {
              id: "draft-fake.json",
              docs: [
                {
                  path: null,
                  name: "Untitled-2",
                  text: "recovered text",
                  raw: "",
                  bom: "",
                  eol: "\r\n",
                },
              ],
            },
          ]);
        if (cmd === "rename") return answer("D:\\Received\\Changed.txt");
        if (cmd === "stamp") return answer("123");
        if (cmd === "undo")
          return answer({ done: [[m.rows[0][1], m.rows[0][0]]] });
        return original(s);
      };
      watching.clear();
      syncWatches();
      window.example.push([
        "Newest.txt",
        false,
        55,
        0,
        null,
        false,
        Date.now(),
      ]);
      window.watchDone();
    });
    await page.waitForFunction(() => cur.rows.length === 6);
    await page.click('[data-row="0"]');
    await page.keyboard.press("Alt+Enter");
    assert.equal(await page.evaluate(() => writes.at(-1).cmd), "properties");
    await page.keyboard.press("F2");
    await page.fill("#name", "Changed.txt");
    await page.click("#actions .primary");
    await page.waitForFunction(() => historyOps.length === 1);
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => historyOps.length === 0);
    await page.keyboard.press("Control+Shift+s");
    await page.fill("#filter-ext", "txt");
    await page.fill("#filter-minMB", "1.5");
    await page.fill("#filter-contains", "needle");
    await page.click("#actions .primary");
    await page.waitForFunction(() => cur.filter?.contains === "needle");
    assert.equal(await page.evaluate(() => cur.filter.min), 1572864);
    await page.click("#clear button");
    await page.waitForFunction(() => !cur.filter);
    await page.evaluate(() => {
      browseZip({ name: "File.zip", path: "test" });
    });
    await page.locator("#zipRows button").filter({ hasText: "Folder" }).click();
    assert.equal(
      await page.locator("#zipRows .trunc").textContent(),
      "readme.md",
    );
    await page.click("#zipBack");
    await page.click("#actions button:first-child");
    await page.click('[data-do="bin"]');
    await page.waitForSelector("#binRows .danger");
    assert.match(
      await page.locator("#binSummary").textContent(),
      /1.5 GB.*7 items/,
    );
    assert.equal(
      await page.locator("#binRows strong").first().textContent(),
      "Project notes.txt",
    );
    if (process.env.FERRUM_UI_PREVIEW)
      await page.screenshot({
        path: process.env.FERRUM_UI_PREVIEW + "/bin.png",
      });
    await page.click('#binHead [data-sort="bytes"]');
    assert.equal(
      await page.locator("#binRows strong").first().textContent(),
      "Recording.mp4",
    );
    await page.evaluate(() => {
      const sample = binItems[0];
      window.smallBin = binItems;
      window.binItems = [
        ...binItems,
        ...Array.from({ length: 247 }, (_, i) => ({
          ...sample,
          name: "Sample " + i + ".txt",
          item: "extra-" + i,
        })),
      ];
    });
    await page.click("#binRefresh");
    await page.waitForFunction(
      () => document.querySelectorAll(".binEntry").length === 254,
    );
    await page.locator(".binEntry").last().scrollIntoViewIfNeeded();
    assert.ok(await page.locator("#binHead").isVisible());
    await page.evaluate(() => {
      window.binItems = window.smallBin;
    });
    await page.click("#binRefresh");
    await page.waitForFunction(
      () => document.querySelectorAll(".binEntry").length === 7,
    );
    await page.fill("#binSearch", "coast");
    assert.equal(await page.locator(".binEntry").count(), 1);
    await page.locator("#binRows .danger").click();
    await page.waitForFunction(() =>
      document.querySelector("dialog h2").textContent.startsWith("Permanently"),
    );
    await page.click("#actions button:first-child");
    await page.waitForSelector("#binRows .danger");
    assert.equal(await page.inputValue("#binSearch"), "coast");
    await page.click("#binEmpty");
    await page.waitForSelector("dialog.binConfirm");
    assert.match(
      await page.locator("dialog p").textContent(),
      /all 7 items.*hidden by your search/,
    );
    assert.equal(
      await page.evaluate(() => document.activeElement.textContent),
      "Cancel",
    );
    await page.keyboard.press("Escape");
    await page.waitForSelector("#binEmpty");
    assert.equal(
      await page.evaluate(() => writes.some((m) => m.cmd === "emptyBin")),
      false,
    );
    await page.fill("#binSearch", "");
    await page.evaluate(() => {
      prefs.light = false;
      appearance(prefs);
    });
    if (process.env.FERRUM_UI_PREVIEW)
      await page.screenshot({
        path: process.env.FERRUM_UI_PREVIEW + "/bin-dark.png",
      });
    await page.setViewportSize({ width: 680, height: 520 });
    assert.ok(
      await page.evaluate(
        () =>
          document.querySelector("#binTable").scrollWidth <=
          document.querySelector("#binTable").clientWidth,
      ),
    );
    if (process.env.FERRUM_UI_PREVIEW)
      await page.screenshot({
        path: process.env.FERRUM_UI_PREVIEW + "/bin-small.png",
      });
    await page.setViewportSize({ width: 1160, height: 750 });
    await page.click("#binEmpty");
    await page.waitForSelector("dialog.binConfirm");
    await page.click("#actions .primary");
    await page.waitForSelector("#binEmpty:disabled");
    await page.waitForFunction(() =>
      document.querySelector("#binSummary")?.textContent.includes("0 items"),
    );
    assert.equal(
      await page.evaluate(
        () => writes.filter((m) => m.cmd === "emptyBin").length,
      ),
      1,
    );
    assert.ok(await page.locator("#binEmpty").isDisabled());
    await page.click("#actions .primary");
    assert.equal(
      await page.evaluate(() =>
        writes.some((m) => m.cmd === "bin" && m.op === "delete"),
      ),
      false,
    );
    await page.evaluate(() => {
      runTransfer(["a"], "dest");
    });
    await page.click('[data-do="toggleTransfer"]');
    await page.waitForFunction(() => transferJob.paused);
    await page.click('[data-do="toggleTransfer"]');
    await page.waitForFunction(() => !transferJob.paused);
    await page.click('[data-do="cancelTransfer"]');
    await page.click('[data-do="retryTransfer"]');
    await page.waitForFunction(() => transferJob.success);
    await page.evaluate((code) => {
      window.ferrumCode = Function(code + "\nreturn FerrumEngine")();
    }, file("engine.min.js"));
    await page.evaluate(() => recoverEditor());
    assert.equal(
      await page.evaluate(() => note.state.doc.toString()),
      "recovered text",
    );
    assert.ok(
      await page.evaluate(
        () =>
          note.dirty &&
          writes.some(
            (m) => m.cmd === "drafts" && m.docs[0]?.text === "recovered text",
          ),
      ),
    );
    await page.keyboard.type("a");
    await page.waitForFunction(() =>
      writes.some(
        (m) => m.cmd === "drafts" && m.docs[0]?.text === "arecovered text",
      ),
    );
    await page.keyboard.press("Control+z");
    assert.equal(
      await page.evaluate(() => note.state.doc.toString()),
      "recovered text",
    );
    console.log(
      "PASS session, watcher, properties, undo, filters, ZIP, bin totals, sort, refresh, 254 items, cancel and simulated empty, transfer pause/resume/cancel/retry, CodeMirror recovery",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS Downloads order, dates, grid, keyboard, navigation, search, split, 6000 rows, local midnight",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
