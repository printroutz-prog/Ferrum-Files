// Run with node tests/colours.cjs and playwright-core + Edge.
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const file = (n) => fs.readFileSync(__dirname + "/../src/" + n, "utf8");
const parts = {
  STYLE: "style.css",
  PERSONAL: "personal.css",
  WORKSTYLE: "workspace.css",
  NOTES: "personal.js",
  WORKSPACE: "workspace.js",
  CODE: "app.js",
  COLLAPSE: "collapse.js",
  UPDATES: "updates.json",
};
const html = file("index.html")
  .replace(/\/\*(\w+)\*\//g, (_, k) => file(parts[k]))
  .replaceAll("__VERSION__", JSON.parse(file("updates.json"))[0].version)
  .replace("__SURFACE__", "#19191c")
  .replace(
    "__MARK__",
    fs.readFileSync(__dirname + "/../src/mark.png").toString("base64"),
  );
(async () => {
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1120, height: 700 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.evaluate(() => {
      const home = "C:\\Studio",
        folder = home + "\\Projects";
      const folders = [
        "Artwork",
        "Audio",
        "Briefs",
        "Exports",
        "Photography",
        "Reference",
        "Textures",
        "Typography",
      ];
      const files = [
        "Archive.zip",
        "Brand guide.pdf",
        "Contact sheet.jpg",
        "Launch notes.md",
        "Meeting notes.txt",
        "Palette.json",
        "Storyboard.pdf",
        "Timeline.csv",
      ];
      const path = (n) => folder + "\\" + n;
      const names = [...folders, ...files];
      const places = [
        "Home",
        "Desktop",
        "Downloads",
        "Documents",
        "Pictures",
        "Music",
        "Videos",
        "Projects",
      ].map((n, i) => [
        n,
        i ? home + "\\" + n : home,
        ["home", "desktop", "down", "doc", "photo", "music", "video", "folder"][
          i
        ],
      ]);
      const prefs = {
        accent: "#d66ae1",
        tags: {
          [path("Artwork")]: ["Design"],
          [path("Briefs")]: ["Review"],
          [path("Exports")]: ["Final"],
          [path("Photography")]: ["Design"],
        },
        colors: Object.fromEntries(
          folders.map((n, i) => [path(n), [3, 5, 0, 6, 2, 4, 1, 7][i]]),
        ),
      };
      window.ipc = {
        postMessage(s) {
          const { cmd, id, path } = JSON.parse(s);
          if (cmd === "firstFrame") return enterFerrum();
          if (!id || cmd === "watch") return;
          const data =
            cmd === "boot"
              ? { prefs, places, start: folder }
              : cmd === "drives"
                ? [
                    {
                      name: "Local Disk (C:)",
                      path: "C:\\",
                      free: 186e9,
                      total: 512e9,
                    },
                  ]
                : cmd === "list"
                  ? {
                      path,
                      rows: names.map((n, i) => [
                        n,
                        i < 8,
                        i < 8 ? 0 : 48271 * i * i,
                        Date.UTC(2026, 11, 18 - i, 8 + (i % 10), 27),
                        null,
                        false,
                      ]),
                    }
                  : cmd.endsWith("Frame")
                    ? window.fixture
                    : null;
          queueMicrotask(() => receive(id, data, null));
        },
      };
    });
    await page.setContent(html);
    await page.waitForSelector('[data-row="2"]');
    assert.deepEqual(await page.evaluate(() => orbitColour()), [214, 106, 225]);
    await page.click('[data-row="0"]');
    await page.mouse.move(1, 1);
    const screen = await page.screenshot();
    await page.evaluate(
      (img) => (window.fixture = img),
      "data:image/png;base64," + screen.toString("base64"),
    );
    const colours = await page.evaluate(async () => {
      const colours = [
        ...accents.map((a) => a[1]),
        "#00ff77",
        "#000000",
        "#ffffff",
        "#441100",
      ];
      const out = [];
      for (const [i, c] of colours.entries()) {
        prefs.accent = c;
        const canvas = document.createElement("canvas");
        const draw = await vortex(canvas, i % 2 === 0);
        draw(0.78);
        const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
        const buf = new Uint8Array(4 * canvas.width * canvas.height);
        gl.readPixels(
          0,
          0,
          canvas.width,
          canvas.height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          buf,
        );
        const sum = [0, 0, 0];
        for (let k = 0; k < buf.length; k += 4)
          for (let j = 0; j < 3; j++) sum[j] += buf[k + j];
        out.push([c, orbitColour(), sum]);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      prefs.accent = "#d66ae1";
      return out;
    });
    for (const [c, rgb, sum] of colours) {
      assert.ok(Math.max(...sum) > 1e5, c);
      if (Math.max(...rgb) - Math.min(...rgb) > 30)
        assert.equal(
          sum.indexOf(Math.max(...sum)),
          rgb.indexOf(Math.max(...rgb)),
          c,
        );
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const shadow = await page.evaluate(async () => {
      const p = simpleCollapse(true);
      const colour = getComputedStyle(
        document.querySelector(".lastOrbit"),
      ).boxShadow;
      await p;
      return colour;
    });
    assert.match(shadow, /214, 106, 225/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS WebGL preset and custom colours, opening and closing captures, fallback glow, saved accent",
    );
    if (process.env.FERRUM_FRAMES) {
      fs.writeFileSync(process.env.FERRUM_FRAMES + "/screen.png", screen);
      for (const [name, c] of [
        ["orchid", "#d66ae1"],
        ["lagoon", "#26bacc"],
        ["copper", "#f58d50"],
      ]) {
        await page.evaluate(async (c) => {
          prefs.accent = c;
          appearance(prefs);
          window.demo = document.createElement("canvas");
          window.drawFrame = await vortex(demo, true);
        }, c);
        const save = async (i, t) => {
          const data = await page.evaluate((t) => {
            drawFrame(t);
            return demo.toDataURL();
          }, t);
          fs.writeFileSync(
            process.env.FERRUM_FRAMES + "/" + name + i + ".png",
            Buffer.from(data.split(",")[1], "base64"),
          );
        };
        await save("hero", 0.764);
        if (name === "orchid")
          for (let i = 0; i <= 30; i++) await save(i, i / 30);
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
