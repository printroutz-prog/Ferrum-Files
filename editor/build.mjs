import { build } from "esbuild";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const result = await build({
  entryPoints: ["engine.js"],
  outfile: "../src/engine.min.js",
  minify: true,
  bundle: true,
  format: "iife",
  globalName: "FerrumEngine",
  target: "chrome110",
  metafile: true,
  legalComments: "inline",
});
const inputs = Object.keys(result.metafile.inputs);
const deps = [
  ...new Set(
    inputs
      .filter((x) => x.startsWith("node_modules/"))
      .map((p) =>
        p
          .split("/")
          .slice(0, p.startsWith("node_modules/@") ? 3 : 2)
          .join("/"),
      ),
  ),
].sort();
const notices = deps
  .map((folder) => {
    const meta = JSON.parse(readFileSync(folder + "/package.json", "utf8"));
    const f = [
      "LICENSE",
      "LICENSE.md",
      "LICENSE.txt",
      "license",
      "license.md",
    ].find((x) => existsSync(folder + "/" + x));
    if (!f) throw new Error("No license found in " + folder);
    return (
      meta.name +
      " " +
      meta.version +
      "\n\n" +
      readFileSync(folder + "/" + f, "utf8")
    );
  })
  .join("\n\n------------------------------------\n\n");
writeFileSync("../src/EDITOR-LICENSES.txt", notices);
