/* Takes the notes and indentation out of the files visitors download, so pages show sooner. Run by the deploy on its
   own copy; the repository keeps every note. Nothing is renamed or rewritten: in a script only what lies BETWEEN two
   words of code is touched (a gap with a line break stays a line break), and each result is read back and compared,
   word for word and string for string, with the original. A file that does not match is left exactly as it was.

     node .github/scripts/strip-notes.mjs <folder holding the acorn package> [--check]                               */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [acornHome, flag] = process.argv.slice(2);
const acorn = createRequire(path.resolve(acornHome || ".", "index.js"))("acorn");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPTS = ["app.js", "book-form.js", "contracts.js"];
const STYLES = ["styles.css"];

const tokens = (src) => {
  const out = [];
  acorn.parse(src, { ecmaVersion: "latest", sourceType: "script", allowHashBang: true, onToken: (t) => out.push(t) });
  return out;
};

function stripScript(src) {
  const list = tokens(src);
  let out = "", at = 0;
  for (const t of list) {
    if (t.type.label === "eof") break;
    const gap = src.slice(at, t.start);
    // Only spacing and notes can lie between two words of code. A line break is kept, for the semicolons it stands for.
    out += (/[\n\r\u2028\u2029]/.test(gap) ? "\n" : gap ? " " : "") + src.slice(t.start, t.end);
    at = t.end;
  }
  const words = (s, l) => l.filter((t) => t.type.label !== "eof").map((t) => s.slice(t.start, t.end));
  const before = words(src, list), after = words(out, tokens(out));
  if (before.length !== after.length || before.some((w, i) => w !== after[i])) throw new Error("the result does not read the same");
  return out + "\n";
}

// Style sheets: notes go and each run of spacing becomes one space or line break; text in quotes is never touched.
const stripStyles = (src) => src
  .replace(/("(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*')|\/\*[\s\S]*?\*\//g, (m, quoted) => quoted || " ")
  .replace(/("(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*')|\s+/g, (m, quoted) => quoted || (m.includes("\n") ? "\n" : " "));

let failed = 0;
for (const [files, strip] of [[SCRIPTS, stripScript], [STYLES, stripStyles]]) {
  for (const rel of files) {
    const file = path.join(ROOT, rel);
    try {
      const src = fs.readFileSync(file, "utf8"), out = strip(src);
      if (flag !== "--check") fs.writeFileSync(file, out);
      console.log(`strip-notes: ${rel} ${Math.round(Buffer.byteLength(src) / 1024)} KB -> ${Math.round(Buffer.byteLength(out) / 1024)} KB${flag === "--check" ? " (check only)" : ""}`);
    } catch (e) {
      failed++;
      console.error(`strip-notes: ${rel} left as it was: ${e.message}`);
    }
  }
}
process.exit(failed ? 1 : 0);
