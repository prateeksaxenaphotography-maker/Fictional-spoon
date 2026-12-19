// Guards the published portfolio against the failure class that repeatedly
// blanked the live site: data.js and app.js drifting out of agreement about
// the data format, or a bad sync shrinking the album list. Runs on every
// push (the "check" job in .github/workflows/pages.yml, which gates the
// deploy; its own workflow ran the same checks a second time and was removed
// in Sep 2026, audit A18); a failure emails the repo
// owner instead of being discovered as a broken website.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";

let failed = false;
const fail = (msg) => { console.error("FAIL: " + msg); failed = true; };
// A warning is printed and shows in the run, but does not stop the deploy.
// Some checks are judgement calls — the studio really might delete four promo
// codes or re-price everything on the same day — and a guess must never be
// able to lock the owner out of publishing their own site.
const warn = (msg) => { console.warn("WARNING: " + msg); };
// What "the previous version" means for every comparison below: the commit
// this push started from, not simply the one before HEAD. A push of several
// commits used to compare only the last two, so a loss in an earlier one went
// unseen (Sep 2026 audit, A13).
const PREV_REF = (() => {
  const before = (process.env.BEFORE_SHA || "").trim();
  if (!before || /^0+$/.test(before)) return "HEAD~1";
  try { execSync(`git cat-file -e ${before}^{commit}`, { stdio: "ignore" }); return before; } catch { return "HEAD~1"; }
})();

// ── 1. data.js must execute and expose a valid album array ─────────────────
const dataText = readFileSync("data.js", "utf8");
const win = {};
try {
  new Function("window", dataText)(win);
} catch (e) {
  console.error("FAIL: data.js does not execute: " + e.message);
  process.exit(1);
}
const shoots = win.WPS_DATA && win.WPS_DATA.DEMO_SHOOTS;
if (!Array.isArray(shoots)) {
  console.error("FAIL: window.WPS_DATA.DEMO_SHOOTS is not an array");
  process.exit(1);
}

// ── 2. every album: unique id, photos present on disk ──────────────────────
const ids = new Set();
for (const s of shoots) {
  if (!s || !s.id) { fail("album without an id: " + JSON.stringify(s).slice(0, 80)); continue; }
  if (ids.has(s.id)) fail("duplicate album id: " + s.id);
  ids.add(s.id);
  for (const p of s.photos || []) {
    for (const key of ["url", "small", "medium"]) {
      const u = p[key];
      if (u && !u.startsWith("data:") && !existsSync(u)) {
        fail(`album "${s.title || s.id}" references a missing photo file: ${u}`);
      }
    }
  }
}

// ── 3. parser parity: the app's real parser must read the real data.js ─────
// Extract the parser functions from app.js verbatim (string/comment-aware
// brace matching) and run them, so what CI tests is what browsers execute.
const appText = readFileSync("app.js", "utf8");
function extractFunction(name) {
  const fnStart = appText.indexOf("function " + name);
  if (fnStart === -1) throw new Error(name + " not found in app.js");
  const braceStart = appText.indexOf("{", fnStart);
  let depth = 0, i = braceStart, mode = null; // mode: ', ", `, //, /*
  for (; i < appText.length; i++) {
    const c = appText[i], n = appText[i + 1];
    if (mode === "//") { if (c === "\n") mode = null; continue; }
    if (mode === "/*") { if (c === "*" && n === "/") { mode = null; i++; } continue; }
    if (mode) { // inside a string/template
      if (c === "\\") { i++; continue; }
      if (c === mode) mode = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") { mode = c; continue; }
    if (c === "/" && n === "/") { mode = "//"; i++; continue; }
    if (c === "/" && n === "*") { mode = "/*"; i++; continue; }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) break;
  }
  return appText.slice(fnStart, i + 1);
}
// Same brace-matching walk, for the `const NAME = …;` form (arrow functions
// and const literals), which extractFunction's "function NAME" anchor misses.
function extractConst(name) {
  const start = appText.indexOf("\n  const " + name + " ");
  if (start === -1) throw new Error("const " + name + " not found in app.js");
  let depth = 0, i = start + 1, mode = null;
  for (; i < appText.length; i++) {
    const c = appText[i], n = appText[i + 1];
    if (mode === "//") { if (c === "\n") mode = null; continue; }
    if (mode === "/*") { if (c === "*" && n === "/") { mode = null; i++; } continue; }
    if (mode) {
      if (c === "\\") { i++; continue; }
      if (c === mode) mode = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") { mode = c; continue; }
    if (c === "/" && n === "/") { mode = "//"; i++; continue; }
    if (c === "/" && n === "*") { mode = "/*"; i++; continue; }
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === ";" && depth === 0) break;
  }
  return appText.slice(start + 1, i + 1);
}

try {
  const src = ["parseArrayAfterKey", "parseShootsFromDataJs", "parseDeletedIdsFromDataJs"].map(extractFunction).join("\n");
  const api = new Function(src + "\nreturn { parseShootsFromDataJs, parseDeletedIdsFromDataJs };")();
  const parsed = api.parseShootsFromDataJs(dataText);
  if (!parsed) fail("app.js parser returned null for the current data.js — visitors would see no albums");
  else if (parsed.length !== shoots.length) fail(`parser/data drift: app.js parser sees ${parsed.length} album(s) but data.js holds ${shoots.length}`);
  else console.log(`parser parity OK (${parsed.length} albums)`);
  const parsedDeleted = api.parseDeletedIdsFromDataJs(dataText);
  const declaredDeleted = Array.isArray(win.WPS_DATA.DELETED_IDS) ? win.WPS_DATA.DELETED_IDS : [];
  if (parsedDeleted.length !== declaredDeleted.length) {
    fail(`tombstone drift: app.js parser sees ${parsedDeleted.length} deleted id(s) but data.js declares ${declaredDeleted.length}`);
  }
} catch (e) {
  fail("could not run app.js parsers: " + e.message);
}

// ── 4. album count must not silently collapse vs the previous commit ───────
try {
  const prevText = execSync(`git show ${PREV_REF}:data.js`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const prevWin = {};
  new Function("window", prevText)(prevWin);
  const prev = (prevWin.WPS_DATA && prevWin.WPS_DATA.DEMO_SHOOTS) || [];
  if (prev.length > 0 && shoots.length === 0) {
    fail(`album count collapsed from ${prev.length} to 0 — this is the signature of a bad sync, not a deliberate wipe`);
  } else if (shoots.length < prev.length) {
    console.warn(`WARN: album count decreased ${prev.length} → ${shoots.length} (fine if albums were deliberately deleted)`);
  }
  // The same on the photo axis: an album count that holds while every album
  // empties is the other shape a bad sync can take, and nothing checked it.
  const photoCount = (list) => list.reduce((n, s) => n + ((s && Array.isArray(s.photos)) ? s.photos.length : 0), 0);
  const prevPhotos = photoCount(prev), nowPhotos = photoCount(shoots);
  if (prevPhotos > 0 && nowPhotos === 0 && shoots.length > 0) {
    fail(`photo count collapsed from ${prevPhotos} to 0 while ${shoots.length} album(s) remain — the signature of a bad sync`);
  } else if (nowPhotos < prevPhotos) {
    const prevById = new Map(prev.map((s) => [s && s.id, s]));
    const shrunk = shoots.map((s) => {
      const was = prevById.get(s.id);
      const before = was && Array.isArray(was.photos) ? was.photos.length : 0;
      const after = Array.isArray(s.photos) ? s.photos.length : 0;
      return after < before ? `${s.title || s.id} ${before} → ${after}` : null;
    }).filter(Boolean);
    console.warn(`WARN: photo count decreased ${prevPhotos} → ${nowPhotos} (fine if photos were deliberately deleted)${shrunk.length ? ": " + shrunk.join("; ") : ""}`);
  }
  /* An album keeps its photos unless someone removed them. Since v533 every
     removal is recorded in the album's removedPhotoIds, by the first part of
     the photo's id; a photo that vanishes without that record is what a
     stale device publishing an old copy looks like (Sep 2026 audit, A1). */
  const baseOf = (id) => String(id || "").split("-")[0];
  const prevAlbums = new Map(prev.map((s) => [s && s.id, s]));
  for (const s of shoots) {
    const was = prevAlbums.get(s && s.id);
    if (!was || !Array.isArray(was.photos) || !Array.isArray(s.photos)) continue;
    const now = new Set(s.photos.map((p) => baseOf(p && p.id)));
    const meant = new Set((s.removedPhotoIds || []).map(String));
    const lost = was.photos.map((p) => baseOf(p && p.id)).filter((b) => b && !now.has(b) && !meant.has(b));
    if (!lost.length) continue;
    const msg = `album "${s.title || s.id}" lost ${lost.length} of ${was.photos.length} photo(s) that nobody recorded removing (${lost.slice(0, 4).join(", ")}${lost.length > 4 ? "…" : ""})`;
    if (lost.length === was.photos.length || (s.updatedAt && lost.length * 2 > was.photos.length)) fail(msg + " — the signature of an old copy published over a newer one");
    else warn(msg);
  }
  // Blocked days only go away when someone opens them (and since v533 that
  // stamps the day in dateStamps).
  const prevCal = (prevWin.WPS_DATA && prevWin.WPS_DATA.CALENDAR_SETTINGS) || {};
  const nowCal = win.WPS_DATA.CALENDAR_SETTINGS || {};
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const reopened = Object.keys(prevCal.customBlockedDates || {}).filter((d) => d >= today && !(nowCal.customBlockedDates || {})[d]
    && !((nowCal.dateStamps || {})[d] > (Number(prevCal.updatedAt) || 0)));
  if (reopened.length) warn(`${reopened.length} future blocked date(s) reopened with no record of anyone opening them: ${reopened.slice(0, 6).join(", ")}`);
} catch { /* first commit, shallow clone, or no prior data.js */ }

// ── 5. format contract both the parser and the sync generator rely on ──────
if (!dataText.includes('"DEMO_SHOOTS"')) fail('data.js is missing the quoted "DEMO_SHOOTS" key the app parser anchors on');
if (!dataText.includes("window.SHOOTS = window.WPS_DATA.DEMO_SHOOTS")) fail("data.js is missing the trailing window.* alias lines");

// ── 6. deletion tombstones: valid shape, and never contradicting the albums ─
const deleted = win.WPS_DATA.DELETED_IDS;
if (deleted !== undefined) {
  if (!Array.isArray(deleted) || deleted.some((x) => typeof x !== "string")) {
    fail("WPS_DATA.DELETED_IDS must be an array of shoot-id strings");
  } else {
    for (const id of deleted) {
      if (ids.has(id)) fail(`album ${id} is published AND tombstoned in DELETED_IDS — a deleted album must not ship in DEMO_SHOOTS`);
    }
  }
}

// ── 7. cache-buster: every page's ?v= must match sw.js's ASSET_VERSION ─────
// These silently drifted apart for five weeks — the HTML asked for ?v=253 from
// 2026-07-03 while sw.js climbed to 262. Pages get `max-age=14400` from GitHub
// Pages, so a URL that never changes means browsers keep serving a four-hour-
// old app.js, and editing from that stale copy is how a feature got wiped on
// 2026-08-08. Drift is now a build failure rather than something to discover
// on someone else's phone.
const swText = readFileSync("sw.js", "utf8");
const swVersion = (swText.match(/ASSET_VERSION\s*=\s*["'](\d+)["']/) || [])[1];
if (!swVersion) {
  fail("sw.js no longer declares ASSET_VERSION = \"<number>\" — the cache-buster check cannot run");
} else {
  const htmlFiles = execSync("git ls-files '*.html'", { encoding: "utf8" }).split("\n").filter(Boolean);
  for (const file of htmlFiles) {
    const found = new Set([...readFileSync(file, "utf8").matchAll(/\?v=(\d+)/g)].map((m) => m[1]));
    for (const v of found) {
      if (v !== swVersion) fail(`${file} requests ?v=${v} but sw.js declares ASSET_VERSION=${swVersion} — bump every page and sw.js together`);
    }
  }

  // The HTML sweep above cannot see version literals pinned inside app.js. One
  // was: the service-worker registration sat on '/sw.js?v=267' and silently
  // missed eight bumps, because search-and-replace for the current version
  // never matches a literal left behind at an older one. Any ?v=<n> in app.js
  // must track ASSET_VERSION, or carry no version at all.
  const appText = readFileSync("app.js", "utf8");
  for (const m of appText.matchAll(/['"`][^'"`\s]*\?v=(\d+)/g)) {
    if (m[1] !== swVersion) {
      fail(`app.js pins ?v=${m[1]} ("${m[0].slice(1, 60)}") but sw.js declares ASSET_VERSION=${swVersion} — a pinned literal drifts silently; bump it or drop the ?v=`);
    }
  }
}

// ── 8. share links: every album's link must resolve back to that album ─────
// Album share links silently rotted: the /share/… handler looked albums up by
// exact id and required isPublic to be truthy, so it answered "Album not
// found" for every album published before that flag existed — and for every
// comp card, whose album is assembled on the fly and has no stored id at all.
// Nothing tested it, so it stayed broken for as long as it took someone to
// click a link they had sent. This runs the app's real link builder and
// resolver over the real published data on every push.
try {
  const visibleEarly = shoots.filter((s) => s && s.isPublic !== false);
  const modelsPublishedEarly = (win.WPS_DATA && win.WPS_DATA.MODELS) || null;
  const modelItemsEarly = (modelsPublishedEarly && Array.isArray(modelsPublishedEarly.items)) ? modelsPublishedEarly.items
    : (Array.isArray(modelsPublishedEarly) ? modelsPublishedEarly : []);
  const decls = [
    extractFunction("getTalentCleanName"),
    extractFunction("shuffleArray"),
    extractFunction("normalizeModelType"),
    extractFunction("modelTypesOf"),
    extractFunction("buildCompCardDisplayList"),
    extractFunction("shareIdFor"),
    extractFunction("resolveShareId"),
    extractConst("MODEL_TYPES"),
    extractConst("MODEL_TYPES_MAX"),
    extractConst("MODEL_TYPE_MAXLEN"),
    extractConst("qualifiesAsCompCard"),
    extractConst("showsOnModelPage"),
    // Polaroids: usableOnCompCard / usableInPortfolio read them, and
    // albumFacing is the one place a visitor's album side drops them.
    extractConst("isPolaroid"),
    extractConst("polaroidStranded"),
    extractConst("usageOf"),
    extractConst("polaroidsShowInAlbum"),
    extractConst("photoInAlbum"),
    extractFunction("albumFacing"),
    // buildCompCardDisplayList decides which photos belong on a comp card and
    // on the Model Portfolio page with these two.
    extractConst("usableOnCompCard"),
    extractConst("usableInPortfolio"),
    extractConst("slugify"),
    // buildCompCardDisplayList reads the per-surface credit switches and the
    // handle cleaner when it assembles a unified album. Lifting the function
    // without them left the whole share-link check dead on "REP_SWITCHES is
    // not defined" — a silent hole in the exact test that exists to stop
    // broken links reaching a client. A dependency this check picks up later
    // will fail the same way, and the fix is to lift it here too.
    extractConst("REP_SWITCHES"),
    extractConst("REP_SURFACES"),
    extractConst("showRep"),
    extractConst("cleanIgHandle"),
    // Who is in a photograph. buildCompCardDisplayList deals every frame out
    // to the people tagged in it with these, so a brand's campaign or a
    // makeup artist's day reaches the right models' cards and no one else's.
    extractConst("modelKeyOf"),
    extractConst("modelNameFromKey"),
    extractConst("modelRoster"),
    extractConst("albumModelKeys"),
    extractConst("photoModelKeys"),
    extractConst("feedsModelCards"),
    extractConst("compCardContext"),
  ].join("\n");
  const globals = `const MODELS = ${JSON.stringify(modelItemsEarly)};\nconst SHOOTS = ${JSON.stringify(visibleEarly)};\n`;
  const api = new Function(globals + decls + "\nreturn { albumFacing, shareIdFor, resolveShareId, buildCompCardDisplayList, qualifiesAsCompCard, showsOnModelPage, modelTypesOf, albumModelKeys, photoModelKeys, modelKeyOf };")();

  // Model types are free text now — the studio can add its own from the panel
  // — so the published values are worth a look. modelTypesOf silently drops
  // anything blank and truncates past the cap; that is right at render time
  // but wrong to discover only there, because a dropped type is a type the
  // studio thought it had set.
  for (const s of shoots) {
    if (s.modelTypes === undefined) continue;
    if (!Array.isArray(s.modelTypes)) { fail(`album "${s.title || s.id}" has modelTypes that is not an array: ${JSON.stringify(s.modelTypes)}`); continue; }
    const kept = api.modelTypesOf(s);
    if (kept.length < s.modelTypes.length) {
      fail(`album "${s.title || s.id}" stores ${s.modelTypes.length} model type(s) ${JSON.stringify(s.modelTypes)} but only ${kept.length} survive normalisation ${JSON.stringify(kept)} — the rest are blank, duplicates, or past the cap and would never show`);
    }
  }

  // Public albums, as a visitor's SHOOTS list would hold them.
  const visible = visibleEarly;
  const modelItems = modelItemsEarly;
  // Plus the unified albums the Comp Cards and Model Portfolio pages build.
  // The same context the site hands the builder: the studio's people, and the
  // whole archive to find contributing albums in.
  const ccCtx = { roster: modelItems, pool: visible };
  const unified = [
    ...api.buildCompCardDisplayList(visible.filter((s) => api.showsOnModelPage(s, "Comp Cards")), "type", "Comp Cards", ccCtx),
    ...api.buildCompCardDisplayList(visible.filter((s) => api.showsOnModelPage(s, "Model Portfolio")), "type", "Model Portfolio", ccCtx),
  ].filter((a) => a && a.isCompCard);

  // The album side must never show a Polaroid unless the album's own switch
  // says so. This runs the very function a visitor's browser runs
  // (albumFacing) over every published album and fails if one gets through.
  for (const s of visible) {
    const seen = api.albumFacing(s);
    const leaked = seen ? (seen.photos || []).filter((p) => p && p.polaroid === true).length : 0;
    if (leaked && s.showPolaroidsInAlbum !== true) fail(`album "${s.title || s.id}": ${leaked} Polaroid(s) would show in the album although its "show polaroids" switch is off`);
    if (seen && !(seen.photos || []).length) fail(`album "${s.title || s.id}" would show an empty gallery to visitors`);
  }

  // ── season: the month the album's page and cards print ─────────────────
  // It is typed by hand, and every album so far has just said "<Month> <Year>"
  // of its date. "Nover 2026" shipped to the home page for two weeks, and
  // another album had it blank (Dec 2026 audit). A warning, not a failure:
  // a season such as "Spring 2027" is allowed to differ on purpose.
  for (const s of visible) {
    if (!s.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(s.date))) continue;
    const want = new Date(s.date + "T00:00:00Z").toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const have = String(s.season || "").trim();
    if (!have || have === "—") warn(`album "${s.title || s.id}" has no season — its date says "${want}"`);
    else if (have !== want && /^[A-Za-z]+ \d{4}$/.test(have)) warn(`album "${s.title || s.id}" says season "${have}" but its date says "${want}" — a typo?`);
  }

  // ── models: the registry albums and photographs point at ─────────────────
  // A tag naming somebody who is not in the list is a photograph that will
  // never reach a card, and a duplicate key is one model with two cards —
  // which is the whole reason the list exists.
  {
    const seenKey = new Set();
    for (const m of modelItems) {
      if (!m || typeof m.key !== "string" || !m.key) { fail("a model record has no key: " + JSON.stringify(m).slice(0, 80)); continue; }
      if (!String(m.name || "").trim()) fail(`model "${m.key}" has no name — its card would print nothing`);
      if (seenKey.has(m.key)) fail(`two model records share the key "${m.key}" — that model would get two cards`);
      seenKey.add(m.key);
    }
    for (const s of shoots) {
      if (!Array.isArray(s.modelKeys)) continue;
      for (const k of s.modelKeys) {
        if (!seenKey.has(k)) fail(`album "${s.title || s.id}" tags a model "${k}" who is not in MODELS — those photographs would reach no card`);
      }
      const albumKeys = new Set(s.modelKeys);
      for (const p of s.photos || []) {
        if (!Array.isArray(p.models)) continue;
        for (const k of p.models) {
          if (!seenKey.has(k)) fail(`a photo in "${s.title || s.id}" tags a model "${k}" who is not in MODELS`);
          else if (!albumKeys.has(k)) warn(`a photo in "${s.title || s.id}" tags "${k}", who is not listed among that album's models`);
        }
      }
      // Several models and nothing tagged on a frame means that frame reaches
      // nobody — deliberate (see photoModelKeys), but worth saying out loud.
      if (s.modelKeys.length > 1) {
        const untagged = (s.photos || []).filter((p) => !(Array.isArray(p.models) && p.models.length)).length;
        if (untagged) warn(`album "${s.title || s.id}" has ${s.modelKeys.length} models and ${untagged} photo(s) with nobody tagged — those appear on no model's card`);
      }
    }
  }

  let checked = 0;
  const seenLinks = new Map();
  for (const album of [...visible, ...unified]) {
    const shareId = api.shareIdFor(album);
    if (!shareId) { fail(`album "${album.title || album.id}" produces an empty share link`); continue; }
    if (/[\s?#/]/.test(shareId)) {
      fail(`share link for "${album.title || album.id}" is not URL-safe: /share/${shareId}`);
      continue;
    }
    // Two different albums answering to one link would make the link
    // ambiguous — whichever resolved first would win, silently.
    const prev = seenLinks.get(shareId);
    if (prev && prev !== (album.talent || album.title)) {
      fail(`two albums share the link /share/${shareId}: "${prev}" and "${album.talent || album.title}"`);
    }
    seenLinks.set(shareId, album.talent || album.title);

    for (const form of [shareId, encodeURIComponent(shareId)]) {
      const back = api.resolveShareId(form, visible);
      if (!back) { fail(`share link /share/${form} resolves to nothing (album "${album.talent || album.title}")`); continue; }
      const wantName = (album.talent || album.title || "").trim();
      const gotName = (back.talent || back.title || "").trim();
      if (back.id !== album.id && gotName !== wantName) {
        fail(`share link /share/${form} resolves to "${gotName}" but was built for "${wantName}"`);
      }
    }
    checked++;
  }
  console.log(`share links OK (${checked} albums, real + unified comp cards)`);
} catch (e) {
  fail("could not run app.js share-link builder/resolver: " + e.message);
}

// ── 9. portfolio PDF sales: the price and UPI ID every client is shown ─────
// The Model Portfolio PDF asks clients to pay PORTFOLIO_PDF.price to
// PORTFOLIO_PDF.upiId. A mangled price quotes nonsense and a malformed UPI ID
// sends money nowhere, so both are held to the pattern app.js's UPI_ID_RE uses.
const pdfSale = win.WPS_DATA.PORTFOLIO_PDF;
if (pdfSale !== undefined && pdfSale !== null) {
  if (typeof pdfSale !== "object" || Array.isArray(pdfSale)) {
    fail("WPS_DATA.PORTFOLIO_PDF must be an object { enabled, price, upiId }");
  } else {
    if (pdfSale.enabled !== undefined && typeof pdfSale.enabled !== "boolean") fail(`WPS_DATA.PORTFOLIO_PDF.enabled must be true or false — got ${JSON.stringify(pdfSale.enabled)}`);
    if (!Number.isInteger(pdfSale.price) || pdfSale.price < 0) fail(`WPS_DATA.PORTFOLIO_PDF.price must be whole rupees, 0 or more — got ${JSON.stringify(pdfSale.price)}`);
    if (typeof pdfSale.upiId !== "string" || (pdfSale.upiId && !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(pdfSale.upiId))) {
      fail(`WPS_DATA.PORTFOLIO_PDF.upiId is not a UPI ID: ${JSON.stringify(pdfSale.upiId)}`);
    }
  }
}
// ── 9b. studio portfolio books (book-builder.js) ──────────────────────────
// Saved books are the studio's own work, rebuilt by hand if lost, so their
// shape is held to what cleanStudioPortfolios in app.js keeps. A book whose
// style or pages the app does not recognise would open blank or be dropped.
// Saved model portfolios: the arrangement of a PDF the studio built for a
// model, not the file. Same shape rules, same reason — a version the app
// cannot read opens empty.
const mpdfs = win.WPS_DATA.MODEL_PDFS;
if (mpdfs !== undefined && mpdfs !== null) {
  if (typeof mpdfs !== "object" || !Array.isArray(mpdfs.versions) || !Array.isArray(mpdfs.deleted)) {
    fail("WPS_DATA.MODEL_PDFS must be an object { versions: [], deleted: [] }");
  } else {
    for (const v of mpdfs.versions) {
      if (!v || typeof v.id !== "string" || !v.id) fail("a saved model portfolio has no id");
      else if (!v.spec || typeof v.spec !== "object") fail(`saved model portfolio ${v.id} has no spec`);
      else if (!Array.isArray(v.spec.order) || !Array.isArray(v.spec.picks)) fail(`saved model portfolio ${v.id} has no photo list`);
    }
    console.log(`saved model portfolios OK (${mpdfs.versions.length})`);
  }
}

/* Testimonials — what people have written about the studio. They arrive by
   email and are typed in by hand, so this is the one publish path with a
   person at the keyboard, and the checks are aimed at what a person can get
   wrong: an id that collides with another, a rating outside 1–5 (the card
   draws that many stars and would draw seven), a quote past the length the
   normaliser trims to, and an entry that is both published and tombstoned —
   the same contradiction DELETED_IDS is checked for above.

   Nothing here may carry a proof file: the documentation someone attaches
   stays in the studio's inbox and must never reach this public repository,
   so a data: URL anywhere in the store fails the build outright. */
/* The same limit the write-in form enforces, counted the same way.
   TESTIMONIAL_LIMITS.quote in app.js is the pair of this: a testimonial is
   allowed its emoji, so the limit is in graphemes — things a person can see —
   and not in UTF-16 units, where "👨‍👩‍👧‍👦" would cost eleven. Counting the two
   differently is worse than either choice: CI would fail a publish carrying
   emoji that the form had accepted as well within the limit. The second,
   much higher unit ceiling is a sanity bound on the stored string itself, to
   catch something that never came through the form at all. */
const TESTIMONIAL_MAX_CHARS = 1000;
const TESTIMONIAL_MAX_UNITS = TESTIMONIAL_MAX_CHARS * 12;
const countChars = (s) => {
  const str = String(s ?? "");
  try {
    if (Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(str)].map((g) => g.segment).length;
  } catch { /* fall through */ }
  return [...str].length;
};

const tms = win.WPS_DATA.TESTIMONIALS;
if (tms !== undefined && tms !== null) {
  if (typeof tms !== "object" || !Array.isArray(tms.items) || !Array.isArray(tms.deleted)) {
    fail("WPS_DATA.TESTIMONIALS must be an object { items: [], deleted: [] }");
  } else {
    const KINDS = new Set(["model", "brand", "workshop", "other", ""]);
    const seen = new Set();
    const buried = new Set(tms.deleted);
    const before = failed;
    for (const t of tms.items) {
      if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) { fail("a testimonial has no id"); continue; }
      const who = t.by || t.id;
      if (seen.has(t.id)) fail(`two testimonials share the id ${t.id} — the newer one would hide the older`);
      seen.add(t.id);
      if (buried.has(t.id)) fail(`testimonial ${t.id} ("${who}") is published AND listed as deleted`);
      if (typeof t.quote !== "string" || !t.quote.trim()) fail(`testimonial ${t.id} ("${who}") has no words in it`);
      else if (countChars(t.quote) > TESTIMONIAL_MAX_CHARS) {
        fail(`the testimonial from "${who}" is ${countChars(t.quote)} characters; the form's limit is ${TESTIMONIAL_MAX_CHARS}, so this was not written through it`);
      } else if (t.quote.length > TESTIMONIAL_MAX_UNITS) {
        fail(`the testimonial from "${who}" is ${t.quote.length} UTF-16 units long; that is beyond anything the form can send`);
      }
      if (t.rating !== undefined && !(Number.isInteger(t.rating) && t.rating >= 0 && t.rating <= 5)) {
        fail(`the testimonial from "${who}" is rated ${JSON.stringify(t.rating)}; it must be a whole 0 (unrated) to 5`);
      }
      if (t.kind !== undefined && !KINDS.has(t.kind)) fail(`the testimonial from "${who}" is of kind ${JSON.stringify(t.kind)}, which the app does not know`);
      for (const [k, v] of Object.entries(t)) {
        if (typeof v === "string" && /^data:/.test(v)) {
          fail(`the testimonial from "${who}" carries a file in "${k}" — documentation belongs in the studio's inbox, never in this public repository`);
        }
      }
    }
    // "OK" only if this block actually found nothing; printing it under a
    // FAIL it had just raised made a broken publish look half-fine in the log.
    if (failed === before) console.log(`testimonials OK (${tms.items.length})`);
  }
}

/* The studio's spaces (Dec 2026). The first space is the studio itself; the others are in STUDIO.more and are published
   only once the studio has opened them — a space it has not opened stays on the studio's computer, so a closed one here
   means a draft leaked into this public file. Times are "9:00 AM"; a cost is a whole number of rupees. */
{
  const st = win.WPS_DATA.STUDIO;
  if (st !== undefined && st !== null) {
    const before = failed;
    const time12 = /^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/;
    if (typeof st !== "object" || Array.isArray(st)) fail("WPS_DATA.STUDIO must be an object");
    else {
      if (st.kind !== "home" && st.kind !== "own") fail(`STUDIO.kind must be "home" or "own" (it is ${JSON.stringify(st.kind)})`);
      if (st.startBy !== undefined && st.startBy !== "" && !time12.test(st.startBy)) fail(`STUDIO.startBy must look like "9:00 AM" (it is ${JSON.stringify(st.startBy)})`);
      if (st.finishBy !== undefined && !time12.test(st.finishBy)) fail(`STUDIO.finishBy must look like "7:00 PM" (it is ${JSON.stringify(st.finishBy)})`);
      if (st.more !== undefined) {
        if (!Array.isArray(st.more)) fail("STUDIO.more must be a list of spaces");
        else {
          if (st.more.length > 5) fail(`STUDIO.more holds ${st.more.length} spaces; the most is 5`);
          const ids = new Set(), labels = new Set([`${st.name || (st.kind === "own" ? "nerdyphotographer.in studio" : "Home studio")}, ${st.area}`.toLowerCase()]);
          st.more.forEach((m, i) => {
            const at = `STUDIO.more[${i}]`;
            if (!m || typeof m !== "object") { fail(`${at} is not an object`); return; }
            if (typeof m.id !== "string" || !/^[a-z0-9]{3,24}$/i.test(m.id) || m.id === "main" || ids.has(m.id)) fail(`${at}: id must be 3-24 letters or numbers, different from the others and from "main"`);
            ids.add(m.id);
            if (m.open !== true) fail(`${at} (${JSON.stringify(m.name || "")}) is not open — a closed space must stay on the studio's computer and never be published`);
            if (typeof m.name !== "string" || !m.name.trim()) fail(`${at}: an open space needs a name`);
            if (m.kind !== "home" && m.kind !== "own") fail(`${at}: kind must be "home" or "own"`);
            if (typeof m.area !== "string" || !m.area.trim()) fail(`${at}: area is missing`);
            if (!Number.isInteger(m.capacity) || m.capacity < 2 || m.capacity > 50) fail(`${at}: capacity must be a whole number from 2 to 50`);
            if (m.startBy !== undefined && m.startBy !== "" && !time12.test(m.startBy)) fail(`${at}: startBy must look like "9:00 AM"`);
            if (m.finishBy !== undefined && !time12.test(m.finishBy)) fail(`${at}: finishBy must look like "7:00 PM"`);
            for (const k of ["cost", "costTfp"]) if (m[k] !== null && m[k] !== undefined && (!Number.isInteger(m[k]) || m[k] < 0)) fail(`${at}: ${k} must be a whole number of rupees, or empty`);
            if (m.showCost === true && (m.cost === null || m.cost === undefined)) fail(`${at}: the cost is ticked to count but no cost is set`);
            const label = `${m.name || ""}, ${m.area || ""}`.toLowerCase();
            if (labels.has(label)) fail(`${at}: "${m.name}, ${m.area}" is the name and area of another space`);
            labels.add(label);
          });
        }
      }
    }
    if (failed === before) console.log(`studio spaces OK (${1 + (Array.isArray(st.more) ? st.more.length : 0)} open)`);
  }
}

const books = win.WPS_DATA.STUDIO_PORTFOLIOS;
if (books !== undefined && books !== null) {
  if (typeof books !== "object" || !Array.isArray(books.versions) || !Array.isArray(books.deleted)) {
    fail("WPS_DATA.STUDIO_PORTFOLIOS must be an object { versions: [], deleted: [] }");
  } else {
    /* A book made for a brand, a client or a talent is kept on the studio's
       computer and must never be published (owner's decision, Sep 26 2026).
       The app refuses before committing; this is the tripwire behind it. By
       the time CI runs the commit is already in the public history, so the
       failure says to rewrite it out, not just to fix the next publish. */
    const others = books.versions.filter((v) => v && (v.madeFor !== undefined || /^bf/.test(String(v.id || ""))));
    if (others.length) fail(`STUDIO_PORTFOLIOS holds ${others.length} book(s) made for someone else (${others.map((v) => v.id).join(", ")}). Those are never published: this commit is already public, so remove it from the history as well as from data.js.`);
    if (/"lg_[a-z0-9]{4,}"/.test(JSON.stringify(books))) fail("STUDIO_PORTFOLIOS names a client's logo (an lg_ id). Logos are kept on the studio's computer and never published.");
    const BOOK_STYLES = new Set(["elegant", "modern", "vogue", "lookbook", "noir", "swiss", "pinboard", "dossier", "poster", "atelier", "gazette"]);
    // The seven after Lookbook: a release that doesn't know one turns the book back into Modern.
    const NEWER_STYLES = new Set(["noir", "swiss", "pinboard", "dossier", "poster", "atelier", "gazette"]);
    const PAGE_TYPES = new Set(["photos", "spread", "about", "services", "contact", "divider", "story", "note", "quote", "letter", "feature", "article", "ways", "process", "free", "end", "look", "contents", "more"]);
    // The same caps as STUDIO_BOOK_LIMITS.fields in app.js. Over a cap FAILS
    // here rather than being trimmed: the app's cleaner would otherwise cut a
    // hand-edited data.js without a word.
    const FIELD_MAX = {
      story: { kicker: 32, headline: 52, intro: 150, body: 20000 },
      note: { title: 40, note: 300, detail: 90 },
      quote: { quote: 220, name: 40, role: 48 },
      letter: { kicker: 32, heading: 52, body: 20000, signName: 40, signLine: 48 },
      feature: { kicker: 32, headline: 52, sub1: 40, text1: 360, sub2: 40, text2: 360 },
      article: { kicker: 32, headline: 52, intro: 150, body: 20000, caption: 90 },
      contents: { heading: 60 },
      ways: { kicker: 32, heading: 52, intro: 160 },
      process: { kicker: 32, heading: 52, intro: 160, note: 120 },
      end: { text: 160, note: 60 },
      look: { title: 40 },
      photos: { caption: 90 }
    };
    const BORDERS = new Set(["none", "top", "bottom", "left", "right", "all"]);
    const BORDER_WIDTHS = new Set(["narrow", "broad"]);
    const FONTS = new Set(["fraunces", "archivo", "inter", "outfit", "playfair", "cormorant", "baskerville", "bodoni", "dmserif", "sourcesans", "jost", "manrope", "spacegrotesk", "oswald", "plexmono"]);
    const ALIGNS = new Set(["left", "center", "right", "justify"]);
    // One text's formatting: the whole text, and, for a flowing text, each of
    // its paragraphs (numbered from 1, at most 60, the same as the app keeps).
    const PARA_FLOW = { story: ["body"], article: ["body"], letter: ["body"], note: ["note"], about: ["about"] };
    const checkOneFormat = (f, what) => {
      if (f.size !== undefined && !(typeof f.size === "number" && f.size >= 0.6 && f.size <= 1.6)) fail(`${what} at size ${JSON.stringify(f.size)}; it must be 0.6 to 1.6`);
      if (f.weight !== undefined && !["light", "regular", "bold"].includes(f.weight)) fail(`${what} in weight ${JSON.stringify(f.weight)}`);
      if (f.italic !== undefined && f.italic !== true) fail(`${what} with italic ${JSON.stringify(f.italic)}; only true is written`);
      if (f.font !== undefined && !FONTS.has(f.font) && !/^own_[a-z0-9]{4,24}$/.test(String(f.font))) fail(`${what} in an unknown font ${JSON.stringify(f.font)}`);
      if (f.color !== undefined && !["ink", "soft", "accent", "paper", "white", "deep"].includes(f.color) && !/^#[0-9a-f]{6}$/.test(String(f.color))) fail(`${what} in the colour ${JSON.stringify(f.color)}; use ink, soft, accent, paper, white, deep or #rrggbb`);
      if (f.align !== undefined && !ALIGNS.has(f.align)) fail(`${what} aligned ${JSON.stringify(f.align)}`);
      if (f.list !== undefined && !["bullet", "number"].includes(f.list)) fail(`${what} as a list ${JSON.stringify(f.list)}; the app knows bullet and number`);
      if (f.columns !== undefined && ![2, 3].includes(f.columns)) fail(`${what} in ${JSON.stringify(f.columns)} columns; the app writes 2 or 3, and nothing for one`);
    };
    const checkFormat = (f, what, key, flows) => {
      for (const k of Object.keys(f)) if (!["font", "color", "align", "size", "weight", "italic", "list", "columns", "paras"].includes(k)) fail(`${what} with ${JSON.stringify(k)}, which the app drops`);
      checkOneFormat(f, what);
      if (f.paras === undefined) return;
      if (!f.paras || typeof f.paras !== "object" || Array.isArray(f.paras)) { fail(`${what} with paragraphs that are not an object`); return; }
      if (flows === false) fail(`${what} paragraph by paragraph, but ${key} is one run of words, so the app draws it whole`);
      for (const [at, p] of Object.entries(f.paras)) {
        if (!/^[1-9][0-9]{0,2}$/.test(at) || Number(at) > 60) { fail(`${what} a paragraph ${JSON.stringify(at)}; paragraphs are numbered 1 to 60`); continue; }
        if (!p || typeof p !== "object" || Array.isArray(p)) { fail(`${what} paragraph ${at} with formatting that is not an object`); continue; }
        for (const k of Object.keys(p)) if (!["font", "color", "align", "size", "weight", "italic", "list", "columns"].includes(k)) fail(`${what} paragraph ${at} with ${JSON.stringify(k)}, which the app drops`);
        checkOneFormat(p, `${what} paragraph ${at}`);
      }
    };
    const PAPERS = new Set(["a4", "b5", "a5", "letter", "ig45", "square", "story", "a3", "a2", "in1218", "sq12", "desk86", "a6", "custom"]);
    const PHOTO_AT = { story: ["top", "bottom", "left", "right"], note: ["top", "bottom", "left", "right"], quote: ["top", "bottom", "left", "right"], feature: ["left", "right"], article: ["left", "right"] };
    const FITS = new Set(["fill", "whole", "width", "height"]);
    // Lines a page draws for itself that the studio can write over, and the
    // most each may hold. They are kept only when typed.
    const PAGE_TEXT = { label: 32, heading: 60, note: 90, credit: 60, qrLabel: 24 };
    const SERVICE_ITEM = { kicker: 28, title: 40, blurb: 120 };
    const CONTACT_ROW = { label: 24, value: 60 };
    const CREDIT_PAGES = new Set(["photos", "spread", "article", "story", "note", "quote", "feature", "look"]);
    const KNOWN_KEYS_BASE = {
      // gap and nums: a photos page's own spacing and plate numbers (v538); the
      // app keeps them, so they are known keys, not ones it drops.
      photos: ["type", "photos", "caption", "credit", "rows", "border", "borderWidth", "style", "gap", "nums"], spread: ["type", "photos", "credit", "border", "borderWidth"], divider: ["type", "heading", "line", "style"],
      about: ["type", "label", "heading", "style"], services: ["type", "label", "heading", "note", "items", "hide"], contact: ["type", "label", "heading", "rows", "qrLabel", "hide"],
      story: ["type", "photos", "photoAt", "credit", "style", ...Object.keys(FIELD_MAX.story)], note: ["type", "photos", "photoAt", "credit", "style", ...Object.keys(FIELD_MAX.note)],
      quote: ["type", "photos", "photoAt", "credit", "style", ...Object.keys(FIELD_MAX.quote)], letter: ["type", "style", ...Object.keys(FIELD_MAX.letter)],
      feature: ["type", "photos", "photoAt", "credit", "style", ...Object.keys(FIELD_MAX.feature)],
      article: ["type", "photos", "photoAt", "credit", "style", "border", "borderWidth", ...Object.keys(FIELD_MAX.article)],
      ways: ["type", "items", "style", ...Object.keys(FIELD_MAX.ways)],
      process: ["type", "way", "steps", "style", ...Object.keys(FIELD_MAX.process)],
      contents: ["type", "style", ...Object.keys(FIELD_MAX.contents)], more: ["type"],
      free: ["type", "bg", "blocks", "nums", "name"],
      end: ["type", "layout", "photos", "text", "note", "lines", "noLines", "style"],
      look: ["type", "photos", "label", "title", "lines", "credit", "style"]
    };
    // Any page can carry its own colour behind everything.
    // Any page can be the team's alone, left out of the client copy (v577).
    const KNOWN_KEYS = Object.fromEntries(Object.entries(KNOWN_KEYS_BASE).map(([k, v]) => [k, [...(v.includes("bg") ? v : [...v, "bg"]), "teamOnly"]]));
    // An Anything page: what the studio placed, as fractions of the A4 frame.
    const BLOCK_KINDS = new Set(["text", "photo", "shape", "line", "cal", "tbl"]);
    const BLOCK_ROLES = new Set(["head", "intro", "body", "kicker", "quote"]);
    const THICKS = new Set(["hair", "narrow", "medium", "broad", "heavy"]);
    const LINE_PATHS = new Set(["v", "d", "u", "curve", "wave", "free"]);
    const LINE_ENDS = new Set(["end", "start", "both"]);
    const LINE_TIPS = new Set(["pencil", "brush", "marker", "nib", "taper", "sumi", "bristle"]);
    const FILLS = new Set(["ink", "soft", "accent", "paper", "white", "deep", "rule"]);
    const BLOCK_KEYS = { tbl: ["k", "x", "y", "w", "h", "r", "cols", "rows", "look", "size", "color", "sum"], cal: ["k", "x", "y", "w", "h", "r", "m", "look", "title", "color"], text: ["k", "x", "y", "w", "h", "r", "t", "role", "fit", "style", "fill", "o", "shape", "corner"], photo: ["k", "x", "y", "w", "h", "r", "p", "edge", "edgeWidth", "shape", "corner"], shape: ["k", "x", "y", "w", "h", "r", "fill", "o", "shape", "corner"], line: ["k", "x", "y", "w", "h", "r", "color", "o", "thick", "width", "path", "bend", "waves", "soft", "pts", "ends", "tip"] };
    const SHAPE_KINDS = new Set(["round", "chamfer", "ellipse", "triangle", "diamond", "star", "parallelogram", "g:heart", "g:sparkle", "g:burst", "g:badge", "g:ring", "g:flower", "g:sun", "g:moon", "g:leaf", "g:arrow", "g:curve", "g:speech", "g:quotes", "g:camera", "g:film", "g:frame", "g:focus", "g:pin", "g:mail", "g:phone", "g:check", "g:plus", "g:stroke", "g:woman", "g:man", "g:shapedwoman", "g:shapedman"]);
    const isFill = (v) => FILLS.has(v) || /^#[0-9a-f]{6}$/.test(String(v));
    // A photograph's adjustments (v561): whole numbers, -100…100 (vignette 0…100), none written as 0; bw is true or absent.
    const ADJ_FROM = { br: -100, ct: -100, sa: -100, wm: -100, vg: 0 };
    const checkAdj = (at, s) => {
      if (!s || typeof s !== "object" || s.adj === undefined) return;
      const a = s.adj;
      if (!a || typeof a !== "object" || Array.isArray(a)) { fail(`${at} has photo adjustments that are not an object`); return; }
      if (!Object.keys(a).length) fail(`${at} has an empty set of photo adjustments; the app writes none`);
      for (const [k, v] of Object.entries(a)) {
        if (k === "bw") { if (v !== true) fail(`${at} has black and white ${JSON.stringify(v)}; the app writes true`); continue; }
        if (!(k in ADJ_FROM)) { fail(`${at} adjusts ${JSON.stringify(k)}, which the app drops`); continue; }
        if (!Number.isInteger(v) || v === 0 || v < ADJ_FROM[k] || v > 100) fail(`${at} has ${k} ${JSON.stringify(v)}; the app writes a whole number from ${ADJ_FROM[k]} to 100, and nothing for 0`);
      }
    };
    const BLEND_MODES = new Set(["multiply", "screen", "overlay", "soft-light", "darken", "lighten", "color", "luminosity"]);
    // Everything placed on an Anything page, or on a cover from scratch.
    const checkBlocks = (where, blocks, what) => {
      if (!Array.isArray(blocks)) { fail(`${where} (${what}) has no list of things on it`); return; }
      if (blocks.length > 60) fail(`${where} has ${blocks.length} things on it; the builder allows 60`);
      if (blocks.filter((x) => x && x.k === "photo").length > 30) fail(`${where} has more than thirty photographs on it`);
      blocks.forEach((x, bi) => {
        const at = `${where} thing ${bi + 1}`;
        if (!x || typeof x !== "object" || Array.isArray(x)) { fail(`${at} is not an object`); return; }
        if (!BLOCK_KINDS.has(x.k)) { fail(`${at} is a ${JSON.stringify(x.k)}, which the app drops`); return; }
        // Grouped, locked or hidden (v559) on any kind of thing.
        for (const k of Object.keys(x)) if (!BLOCK_KEYS[x.k].includes(k) && !["g", "lock", "hide", "ex", "shadow", "blend", "outline"].includes(k)) fail(`${at} (${x.k}) has ${JSON.stringify(k)}, which the app drops`);
        // A design grid's box (v643) is measured from the page, so it may sit further outside the A4 frame.
        if (x.ex !== undefined && x.ex !== 1) fail(`${at} has ex ${JSON.stringify(x.ex)}; the app writes 1, and nothing otherwise`);
        const [posLo, posHi, sizeHi] = x.ex === 1 ? [-3, 4, 6] : [-0.3, 1.3, 1.6];
        // Effects (v561).
        if (x.shadow !== undefined) {
          const sh = x.shadow;
          if (!sh || typeof sh !== "object" || Array.isArray(sh)) fail(`${at} has a shadow that is not an object`);
          else {
            for (const k of Object.keys(sh)) if (!["d", "b", "o", "a", "c"].includes(k)) fail(`${at} has a shadow ${JSON.stringify(k)}, which the app drops`);
            for (const [k, lo, hi] of [["d", 0, 20], ["b", 0, 20], ["o", 0.05, 1], ["a", 0, 359]]) if (typeof sh[k] !== "number" || !(sh[k] >= lo && sh[k] <= hi)) fail(`${at} has a shadow ${k} of ${JSON.stringify(sh[k])}; it must be a number from ${lo} to ${hi}`);
            if (sh.c !== undefined && !isFill(sh.c)) fail(`${at} has a shadow colour ${JSON.stringify(sh.c)}`);
          }
        }
        if (x.outline !== undefined) {
          const ol = x.outline;
          if (x.k !== "text" && x.k !== "shape") fail(`${at} (${x.k}) has an outline; only words and shapes take one`);
          else if (!ol || typeof ol !== "object" || Array.isArray(ol)) fail(`${at} has an outline that is not an object`);
          else {
            for (const k of Object.keys(ol)) if (!["w", "c"].includes(k)) fail(`${at} has an outline ${JSON.stringify(k)}, which the app drops`);
            if (typeof ol.w !== "number" || !(ol.w >= 0.1 && ol.w <= 3)) fail(`${at} has an outline ${JSON.stringify(ol.w)} mm thick; it must be from 0.1 to 3`);
            if (ol.c !== undefined && !isFill(ol.c)) fail(`${at} has an outline colour ${JSON.stringify(ol.c)}`);
          }
        }
        if (x.blend !== undefined && !BLEND_MODES.has(x.blend)) fail(`${at} blends as ${JSON.stringify(x.blend)}; the app knows ${[...BLEND_MODES].join(", ")}`);
        if (x.g !== undefined && !(typeof x.g === "string" && /^[a-z0-9]{1,12}$/i.test(x.g))) fail(`${at} is in a group named ${JSON.stringify(x.g)}; the app writes up to 12 letters and numbers`);
        for (const k of ["lock", "hide"]) if (x[k] !== undefined && x[k] !== true) fail(`${at} has ${k} ${JSON.stringify(x[k])}; the app writes true, and nothing otherwise`);
        for (const k of ["x", "y"]) if (typeof x[k] !== "number" || !(x[k] >= posLo && x[k] <= posHi)) fail(`${at} has ${k} of ${JSON.stringify(x[k])}; it must be a number from ${posLo} to ${posHi}`);
        for (const k of x.k === "line" && !(x.path && x.path !== "h") ? ["w"] : ["w", "h"]) if (typeof x[k] !== "number" || !(x[k] >= 0.01 && x[k] <= sizeHi)) fail(`${at} has ${k} of ${JSON.stringify(x[k])}; it must be a number from 0.01 to ${sizeHi}`);
        if (x.r !== undefined && (typeof x.r !== "number" || !(x.r >= -180 && x.r <= 180) || x.r === 0)) fail(`${at} is turned ${JSON.stringify(x.r)}; it must be a number from -180 to 180, and 0 is not written`);
        // A table (v609): the app writes whole lists of short text, and drops what it cannot hold.
        if (x.k === "tbl") {
          if (!Array.isArray(x.cols) || !x.cols.length || x.cols.length > 8) fail(`${at} has ${Array.isArray(x.cols) ? x.cols.length : "no"} columns; a table has 1 to 8`);
          else for (const [ci, c] of x.cols.entries()) {
            if (!c || typeof c !== "object" || typeof c.h !== "string" || c.h.length > 40) fail(`${at} column ${ci + 1} has no name of up to 40 characters`);
            else {
              for (const k of Object.keys(c)) if (!["h", "w", "a", "f", "v"].includes(k)) fail(`${at} column ${ci + 1} has ${JSON.stringify(k)}, which the app drops`);
              if (c.v !== undefined && !["name", "role", "what", "version", "date", "number"].includes(c.v)) fail(`${at} column ${ci + 1} is filled from the Vault with ${JSON.stringify(c.v)}; the app knows name, role, what, version, date and number`);
              if (typeof c.w !== "number" || !(c.w >= 0.2 && c.w <= 20)) fail(`${at} column ${ci + 1} has width ${JSON.stringify(c.w)}; it must be a number from 0.2 to 20`);
              if (c.a !== undefined && c.a !== "r") fail(`${at} column ${ci + 1} aligns ${JSON.stringify(c.a)}; the app writes "r", and nothing for left`);
              if (c.f !== undefined && c.f !== "qr") fail(`${at} column ${ci + 1} works out ${JSON.stringify(c.f)}; the app knows "qr"`);
            }
          }
          if (!Array.isArray(x.rows) || x.rows.length > 80) fail(`${at} has ${Array.isArray(x.rows) ? x.rows.length : "no list of"} rows; a table holds at most 80`);
          else x.rows.forEach((r, ri) => { if (!Array.isArray(r) || r.length > 8 || r.some((v) => typeof v !== "string" || v.length > 160)) fail(`${at} row ${ri + 1} is not a list of up to 8 short pieces of text`); });
          if (x.look !== undefined && x.look !== "grid" && x.look !== "plain") fail(`${at} has lines ${JSON.stringify(x.look)}; the app writes "grid" or "plain", and nothing for a rule under each row`);
          if (x.size !== undefined && (typeof x.size !== "number" || !(x.size >= 0.7 && x.size <= 1.5))) fail(`${at} has text size ${JSON.stringify(x.size)}; it must be from 0.7 to 1.5`);
          if (x.color !== undefined && !isFill(x.color)) fail(`${at} has text in ${JSON.stringify(x.color)}`);
          if (x.sum !== undefined) {
            const sm = x.sum;
            if (!sm || typeof sm !== "object" || Array.isArray(sm)) fail(`${at} adds up with something that is not an object`);
            else {
              for (const k of Object.keys(sm)) if (!["col", "cur", "contingency", "gst"].includes(k)) fail(`${at} adds up with ${JSON.stringify(k)}, which the app drops`);
              if (!Number.isInteger(sm.col) || sm.col < 0 || (Array.isArray(x.cols) && sm.col >= x.cols.length)) fail(`${at} adds up column ${JSON.stringify(sm.col)}, which is not one of its columns`);
              for (const k of ["contingency", "gst"]) if (sm[k] !== undefined && (!Number.isInteger(sm[k]) || sm[k] < 1 || sm[k] > 100)) fail(`${at} has ${k} ${JSON.stringify(sm[k])}; the app writes a whole number from 1 to 100, and nothing for none`);
            }
          }
        }
        if (x.k === "cal") {
          if (!Number.isInteger(x.m) || x.m < 0 || x.m > 12) fail(`${at} shows month ${JSON.stringify(x.m)}; the app writes 0 to 12 after the calendar's first`);
          if (x.look !== undefined && x.look !== "mini" && x.look !== "habits") fail(`${at} looks ${JSON.stringify(x.look)}; the app writes "mini" or "habits", and nothing for a month to write in`);
          if (x.title !== undefined && x.title !== false) fail(`${at} has title ${JSON.stringify(x.title)}; the app writes false, and nothing otherwise`);
          if (x.color !== undefined && !isFill(x.color)) fail(`${at} has numbers in ${JSON.stringify(x.color)}`);
        }
        if (x.k === "text") {
          if (typeof x.t !== "string") fail(`${at} has words that are not text`);
          else if (x.t.length > 2000) fail(`${at} holds ${x.t.length} characters; the most is 2000`);
          if (x.role !== undefined && !BLOCK_ROLES.has(x.role)) fail(`${at} has a kind of words ${JSON.stringify(x.role)} the app doesn't know`);
          if (x.fit !== undefined && x.fit !== "cut") fail(`${at} has fit ${JSON.stringify(x.fit)}; the app writes "cut", and nothing when the words shrink`);
          if (x.style !== undefined) {
            if (!x.style || typeof x.style !== "object" || Array.isArray(x.style)) fail(`${at} has formatting that is not an object`);
            else checkFormat(x.style, `${at} formats its words`, "t", true);
          }
        }
        if (x.k === "photo") {
          if (x.p !== undefined) {
            if (!x.p || typeof x.p !== "object" || typeof x.p.id !== "string") fail(`${at} has a photo that is not a chosen photograph`);
            else {
              if (x.p.fit !== undefined && !FITS.has(x.p.fit)) fail(`${at} places its photo as ${JSON.stringify(x.p.fit)}`);
              if (x.p.opacity !== undefined && !(typeof x.p.opacity === "number" && x.p.opacity >= 0.1 && x.p.opacity < 1)) fail(`${at} has a photo opacity of ${JSON.stringify(x.p.opacity)}`);
              if (x.p.flip !== undefined && !["h", "v", "hv"].includes(x.p.flip)) fail(`${at} flips its photo ${JSON.stringify(x.p.flip)}; the app writes h, v or hv`);
              checkAdj(at, x.p);
            }
          }
          if (x.edge !== undefined && !FILLS.has(x.edge)) fail(`${at} has an edge colour ${JSON.stringify(x.edge)} the app drops`);
          if (x.edgeWidth !== undefined && !THICKS.has(x.edgeWidth)) fail(`${at} has an edge width ${JSON.stringify(x.edgeWidth)}`);
        }
        if ((x.k === "shape" || x.k === "text") && x.fill !== undefined && !isFill(x.fill)) fail(`${at} is filled ${JSON.stringify(x.fill)}; use ${[...FILLS].join(", ")} or #rrggbb`);
        if (x.shape !== undefined && !SHAPE_KINDS.has(x.shape)) fail(`${at} is shaped ${JSON.stringify(x.shape)}; the app writes ${[...SHAPE_KINDS].join(", ")}, and nothing for a box`);
        if (x.corner !== undefined && !((typeof x.corner === "number" && x.corner >= 0 && x.corner <= 0.5) || ["small", "medium", "large"].includes(x.corner))) fail(`${at} has corners ${JSON.stringify(x.corner)}; a number from 0 to 0.5`);
        if (x.k === "line") {
          if (x.color !== undefined && !isFill(x.color)) fail(`${at} is drawn in ${JSON.stringify(x.color)}; use ${[...FILLS].join(", ")} or #rrggbb`);
          if (x.thick !== undefined && !THICKS.has(x.thick)) fail(`${at} has a thickness ${JSON.stringify(x.thick)}`);
          if (x.width !== undefined && !(typeof x.width === "number" && x.width >= 0.2 && x.width <= 12)) fail(`${at} has a width ${JSON.stringify(x.width)}; it must be a number of millimetres from 0.2 to 12`);
          if (x.path !== undefined && !LINE_PATHS.has(x.path)) fail(`${at} runs ${JSON.stringify(x.path)}; the app writes ${[...LINE_PATHS].join(", ")}, and nothing for across`);
          if (x.ends !== undefined && !LINE_ENDS.has(x.ends)) fail(`${at} has arrowheads ${JSON.stringify(x.ends)}; the app writes end, start or both`);
          if (x.tip !== undefined && !LINE_TIPS.has(x.tip)) fail(`${at} is drawn with ${JSON.stringify(x.tip)}; the app writes ${[...LINE_TIPS].join(", ")}, and nothing for a pen`);
          if (x.bend !== undefined && (typeof x.bend !== "number" || !(x.bend >= -1 && x.bend <= 1) || !(x.path === "curve" || x.path === "wave"))) fail(`${at} has a bend ${JSON.stringify(x.bend)}; a curved or wavy line bends from -1 to 1, and 0.5 is not written`);
          if (x.pts !== undefined && (x.path !== "free" || !Array.isArray(x.pts) || x.pts.length < 2 || x.pts.length > 200 || x.pts.some((q) => !Array.isArray(q) || q.length !== 2 || q.some((v) => typeof v !== "number" || v < 0 || v > 1)))) fail(`${at} has points the app drops; a line drawn by hand keeps 2 to 200 points, each two numbers from 0 to 1`);
          if (x.path === "free" && x.pts === undefined) fail(`${at} is drawn by hand but has no points`);
          if (x.waves !== undefined && (x.path !== "wave" || !Number.isInteger(x.waves) || x.waves < 2 || x.waves > 8)) fail(`${at} has ${JSON.stringify(x.waves)} waves; a wavy line has 2 to 8 written, and nothing for one`);
          if (x.soft !== undefined && (x.path !== "wave" || typeof x.soft !== "number" || !(x.soft >= 0 && x.soft < 1))) fail(`${at} is ${JSON.stringify(x.soft)} rounded; a wavy line writes 0 to under 1, and nothing for fully rounded`);
        }
        if (x.o !== undefined && !(typeof x.o === "number" && x.o >= 0.05 && x.o < 1)) fail(`${at} is faded to ${JSON.stringify(x.o)}; it must be a number from 0.05 to under 1`);
      });
    };
    const seenBooks = new Set();
    for (const b of books.versions) {
      const name = b && b.name ? `"${b.name}"` : JSON.stringify(b && b.id);
      if (!b || typeof b.id !== "string" || !b.id) { fail(`a studio portfolio book has no id: ${JSON.stringify(b).slice(0, 120)}`); continue; }
      if (seenBooks.has(b.id)) fail(`two studio portfolio books share the id ${b.id}`);
      seenBooks.add(b.id);
      if (!BOOK_STYLES.has(b.style)) fail(`studio portfolio book ${name} has an unknown style ${JSON.stringify(b.style)}`);
      if (b.orientation !== "portrait" && b.orientation !== "landscape") fail(`studio portfolio book ${name} has an unknown page shape ${JSON.stringify(b.orientation)}`);
      if (!Array.isArray(b.pages)) { fail(`studio portfolio book ${name} has no pages list`); continue; }
      b.pages.forEach((pg, i) => {
        const where = `studio portfolio book ${name} page entry ${i + 1}`;
        if (!pg || !PAGE_TYPES.has(pg.type)) { fail(`${where} has an unknown type ${JSON.stringify(pg && pg.type)}`); return; }
        const extra = Object.keys(pg).filter((k) => !KNOWN_KEYS[pg.type].includes(k));
        if (pg.name !== undefined && (typeof pg.name !== "string" || !pg.name.trim() || pg.name.length > 40)) fail(`${where} has a page name ${JSON.stringify(pg.name)}; the app writes up to 40 characters, and nothing for none`);
        if (pg.teamOnly !== undefined && pg.teamOnly !== true) fail(`${where} has teamOnly ${JSON.stringify(pg.teamOnly)}; the app writes true, and nothing otherwise`);
        if (extra.length) fail(`${where} (${pg.type}) has ${extra.map((k) => JSON.stringify(k)).join(", ")}, which the app drops when the book loads`);
        for (const [k, max] of Object.entries(FIELD_MAX[pg.type] || {})) {
          if (pg[k] === undefined) continue;
          if (typeof pg[k] !== "string") fail(`${where} (${pg.type}) has a ${k} that is not text`);
          else if (pg[k].length > max) fail(`${where} (${pg.type}) has a ${k} of ${pg[k].length} characters; the most it can hold is ${max}`);
        }
        if (pg.type === "story" || pg.type === "note" || pg.type === "quote") {
          if (!Array.isArray(pg.photos) || pg.photos.length > 1 || pg.photos.some((s) => !s || typeof s.id !== "string")) fail(`${where} (${pg.type}) must have a photos list of at most one photo`);
        }
        if (pg.type === "feature" && (!Array.isArray(pg.photos) || pg.photos.length > 2)) fail(`${where} (feature) must have a photos list of at most two photos`);
        if (pg.type === "article" && (!Array.isArray(pg.photos) || pg.photos.length > 1)) fail(`${where} (article) must have a photos list of at most one photo`);
        if (pg.type === "ways") {
          if (!Array.isArray(pg.items) || pg.items.length > 4) fail(`${where} (ways) must have a list of at most four ways`);
          else pg.items.forEach((it, k) => {
            if (!it || typeof it !== "object") { fail(`${where} way ${k + 1} is not an object`); return; }
            for (const key of Object.keys(it)) if (!["name", "forWho", "text", "lead", "liked"].includes(key)) fail(`${where} way ${k + 1} has ${JSON.stringify(key)}, which the app drops`);
            for (const [key, max] of Object.entries({ name: 56, forWho: 80, text: 150 })) { if (typeof it[key] !== "string") fail(`${where} way ${k + 1} has no ${key}`); else if (it[key].length > max) fail(`${where} way ${k + 1} ${key} is ${it[key].length} characters; the most is ${max}`); }
            if (!["you", "together", "studio"].includes(it.lead)) fail(`${where} way ${k + 1} says ${JSON.stringify(it.lead)} leads`);
            if (it.liked !== undefined && it.liked !== true) fail(`${where} way ${k + 1} has liked ${JSON.stringify(it.liked)}; only true is written`);
          });
        }
        if (pg.type === "process") {
          if (pg.way !== undefined && !["execute", "pitch", "lead", "test"].includes(pg.way)) fail(`${where} shows an unknown way ${JSON.stringify(pg.way)}`);
          if (!Array.isArray(pg.steps) || pg.steps.length > 6) fail(`${where} (process) must have a list of at most six steps`);
          else pg.steps.forEach((st, k) => {
            if (!st || typeof st !== "object") { fail(`${where} step ${k + 1} is not an object`); return; }
            for (const key of Object.keys(st)) if (!["who", "title", "text"].includes(key)) fail(`${where} step ${k + 1} has ${JSON.stringify(key)}, which the app drops`);
            for (const [key, max] of Object.entries({ title: 36, text: 130 })) { if (typeof st[key] !== "string") fail(`${where} step ${k + 1} has no ${key}`); else if (st[key].length > max) fail(`${where} step ${k + 1} ${key} is ${st[key].length} characters; the most is ${max}`); }
            if (!["you", "together", "studio"].includes(st.who)) fail(`${where} step ${k + 1} says ${JSON.stringify(st.who)} does it`);
          });
        }
        if (pg.type === "contact" && pg.hide !== undefined && (!Array.isArray(pg.hide) || pg.hide.some((k) => !["email", "whatsapp", "instagram", "website", "book", "studio", "qr"].includes(k)))) fail(`${where} hides contact lines the app doesn't know: ${JSON.stringify(pg.hide)}`);
        // The lines a page draws for itself, written over by the studio.
        for (const [k, max] of Object.entries(PAGE_TEXT)) {
          if (pg[k] === undefined || (FIELD_MAX[pg.type] || {})[k] !== undefined) continue;
          if (!KNOWN_KEYS[pg.type].includes(k)) continue;
          if (typeof pg[k] !== "string" || !pg[k].trim()) fail(`${where} (${pg.type}) has a ${k} the app would drop`);
          else if (pg[k].length > max) fail(`${where} (${pg.type}) has a ${k} of ${pg[k].length} characters; the most it can hold is ${max}`);
        }
        if (pg.type === "services") {
          if (pg.items !== undefined) {
            if (!pg.items || typeof pg.items !== "object" || Array.isArray(pg.items)) fail(`${where} has items that are not an object of shoots`);
            else for (const [slug, o] of Object.entries(pg.items)) {
              if (!slug || slug.length > 60) { fail(`${where} writes over a shoot ${JSON.stringify(slug)} the app drops`); continue; }
              if (!o || typeof o !== "object" || Array.isArray(o)) { fail(`${where} has words for the shoot ${slug} that are not an object`); continue; }
              for (const [k, v2] of Object.entries(o)) {
                if (!(k in SERVICE_ITEM)) { fail(`${where} writes a ${JSON.stringify(k)} for the shoot ${slug}, which the app drops`); continue; }
                if (typeof v2 !== "string" || !v2.trim() || v2.length > SERVICE_ITEM[k]) fail(`${where} has a ${k} for the shoot ${slug} the app would drop or cut`);
              }
            }
          }
          if (pg.hide !== undefined && (!Array.isArray(pg.hide) || pg.hide.some((k) => typeof k !== "string" || !k || k.length > 60))) fail(`${where} leaves out shoots the app can't name: ${JSON.stringify(pg.hide)}`);
        }
        if (pg.bg !== undefined && !isFill(pg.bg)) fail(`${where} has a page colour ${JSON.stringify(pg.bg)}; use ${[...FILLS].join(", ")} or #rrggbb`);
        if (pg.type === "free") checkBlocks(where, pg.blocks, "free");
        if (pg.type === "look") {
          if (!Array.isArray(pg.photos) || pg.photos.length > 2 || pg.photos.some((s2) => !s2 || typeof s2.id !== "string")) fail(`${where} (look) must have a photos list of at most two photos`);
          if (pg.lines !== undefined && (!Array.isArray(pg.lines) || !pg.lines.length || pg.lines.length > 4 || pg.lines.some((l) => typeof l !== "string" || l.length > 60) || !pg.lines[pg.lines.length - 1].trim())) fail(`${where} (look) has lines the app would drop: up to four of 60 characters, the last not blank`);
        }
        if (pg.type === "end") {
          if (!["back", "closing"].includes(pg.layout)) fail(`${where} (end) has a layout ${JSON.stringify(pg.layout)}; the app writes back or closing`);
          if (pg.layout === "closing" && (!Array.isArray(pg.photos) || pg.photos.length > 1 || pg.photos.some((s2) => !s2 || typeof s2.id !== "string"))) fail(`${where} (end) must have a photos list of at most one photo`);
          if (pg.layout === "back" && pg.photos !== undefined) fail(`${where} (end) is a back cover, which carries no photo`);
          if (pg.lines !== undefined && (pg.layout !== "back" || !Array.isArray(pg.lines) || !pg.lines.length || pg.lines.length > 3 || pg.lines.some((l) => typeof l !== "string" || l.length > 40) || !pg.lines[pg.lines.length - 1].trim())) fail(`${where} (end) has lines the app would drop: up to three of 40 characters, on a back cover, the last not blank`);
          if (pg.noLines !== undefined && (pg.noLines !== true || pg.layout !== "back")) fail(`${where} (end) writes noLines ${JSON.stringify(pg.noLines)}; only true is written, on a back cover`);
        }
        if (pg.type === "contact" && pg.rows !== undefined) {
          if (!pg.rows || typeof pg.rows !== "object" || Array.isArray(pg.rows)) fail(`${where} has rows that are not an object`);
          else for (const [key, o] of Object.entries(pg.rows)) {
            if (!["email", "whatsapp", "instagram", "website", "book", "studio", "qr"].includes(key)) { fail(`${where} writes over a contact line ${JSON.stringify(key)} the app drops`); continue; }
            if (!o || typeof o !== "object" || Array.isArray(o)) { fail(`${where} has a contact line ${key} that is not an object`); continue; }
            for (const [k, v2] of Object.entries(o)) {
              if (!(k in CONTACT_ROW)) { fail(`${where} writes a ${JSON.stringify(k)} on the contact line ${key}, which the app drops`); continue; }
              if (typeof v2 !== "string" || !v2.trim() || v2.length > CONTACT_ROW[k]) fail(`${where} has a ${k} on the contact line ${key} the app would drop or cut`);
            }
          }
        }
        // `rows` is the row of three on a photos page; on Contact it is the lines in your own words.
        if (pg.type === "photos" && pg.rows !== undefined && !(["3top", "3bottom", "2across"].includes(pg.rows) || (/^[1-5]\+[1-5]$/.test(pg.rows) && Number(pg.rows[0]) + Number(pg.rows[2]) <= 6))) fail(`${where} divides its photographs into rows ${JSON.stringify(pg.rows)}, which the builder does not write`);
        if (pg.gap !== undefined && !(pg.type === "photos" && ["none", "narrow", "medium", "wide"].includes(pg.gap))) fail(`${where} has a spacing ${JSON.stringify(pg.gap)} the builder does not write`);
        if (pg.nums !== undefined && !((pg.type === "photos" || pg.type === "free") && typeof pg.nums === "boolean")) fail(`${where} has numbers set to ${JSON.stringify(pg.nums)}, which the builder does not write`);
        if (pg.border !== undefined && !BORDERS.has(pg.border)) fail(`${where} has an unknown border ${JSON.stringify(pg.border)}`);
        if (pg.borderWidth !== undefined && !BORDER_WIDTHS.has(pg.borderWidth)) fail(`${where} has an unknown border width ${JSON.stringify(pg.borderWidth)}`);
        if (pg.style !== undefined) {
          const extra = { divider: ["heading", "line"], about: ["about"] }[pg.type] || [];
          if (!pg.style || typeof pg.style !== "object" || Array.isArray(pg.style)) fail(`${where} has a style that is not an object`);
          else for (const [k, f] of Object.entries(pg.style)) {
            if (!(k in (FIELD_MAX[pg.type] || {})) && !extra.includes(k)) { fail(`${where} formats ${JSON.stringify(k)}, which isn't one of its texts`); continue; }
            if (!f || typeof f !== "object") { fail(`${where} has formatting for ${k} that is not an object`); continue; }
            checkFormat(f, `${where} formats ${k}`, k, (PARA_FLOW[pg.type] || []).includes(k));
          }
        }
        if (pg.photoAt !== undefined && !(PHOTO_AT[pg.type] || []).includes(pg.photoAt)) fail(`${where} (${pg.type}) puts its photo at ${JSON.stringify(pg.photoAt)}; allowed: ${(PHOTO_AT[pg.type] || []).join(", ") || "nowhere"}`);
        for (const s of pg.photos || []) {
          if (s && s.fit !== undefined && !FITS.has(s.fit)) fail(`${where} has a photo placed as ${JSON.stringify(s.fit)}; the app knows ${[...FITS].join(", ")}`);
          if (s && s.opacity !== undefined && !(typeof s.opacity === "number" && s.opacity >= 0.1 && s.opacity < 1)) fail(`${where} has a photo opacity of ${JSON.stringify(s.opacity)}; it must be a number from 0.1 to under 1`);
          if (s && s.flip !== undefined && !["h", "v", "hv"].includes(s.flip)) fail(`${where} flips a photo ${JSON.stringify(s.flip)}; the app writes h, v or hv`);
          checkAdj(`${where} photo ${s && s.id}`, s);
        }
      });
      if (b.cover && b.cover.fit !== undefined && !FITS.has(b.cover.fit)) fail(`studio portfolio book ${name} has a cover photo placed as ${JSON.stringify(b.cover.fit)}`);
      checkAdj(`studio portfolio book ${name} cover photo`, b.cover);
      if (b.paper !== undefined && (!PAPERS.has(b.paper) || b.paper === "a4")) fail(`studio portfolio book ${name} has paper ${JSON.stringify(b.paper)}; the app writes b5, a5 or letter, and nothing for A4`);
      if (b.coverText !== undefined) {
        const CT_MAX = { label: 32, mast: 18, tagline: 24, foot: 40, place: 40 };
        const CT_SIDE = (side, lines) => {
          if (!Array.isArray(lines) || lines.length > 3) fail(`studio portfolio book ${name} has ${side} cover lines that are not a list of at most three`);
          else lines.forEach((l, i) => { if (typeof l !== "string" || l.length > 24) fail(`studio portfolio book ${name} has a ${side} cover line ${i + 1} the app would cut`); });
        };
        if (!b.coverText || typeof b.coverText !== "object" || Array.isArray(b.coverText)) fail(`studio portfolio book ${name} has coverText that is not an object`);
        else for (const [k, v2] of Object.entries(b.coverText)) {
          if (k === "showCounts") { if (v2 !== false) fail(`studio portfolio book ${name} writes showCounts ${JSON.stringify(v2)}; only false is written`); continue; }
          if (k === "left" || k === "right") { CT_SIDE(k, v2); continue; }
          if (!(k in CT_MAX)) { fail(`studio portfolio book ${name} has a cover line ${JSON.stringify(k)}, which the app drops`); continue; }
          if (typeof v2 !== "string" || !v2.trim() || v2.length > CT_MAX[k]) fail(`studio portfolio book ${name} has a cover ${k} the app would drop or cut`);
        }
      }
      // The book's master settings: text styles, running head, baseline grid.
      if (b.typeset !== undefined) {
        if (!b.typeset || typeof b.typeset !== "object" || Array.isArray(b.typeset)) fail(`studio portfolio book ${name} has text styles that are not an object`);
        else for (const [role, f] of Object.entries(b.typeset)) {
          if (!["head", "intro", "body", "label", "quote", "caption"].includes(role)) { fail(`studio portfolio book ${name} has a text style ${JSON.stringify(role)} the app drops`); continue; }
          if (!f || typeof f !== "object" || f.list !== undefined || f.columns !== undefined || f.paras !== undefined) { fail(`studio portfolio book ${name} has a ${role} text style the app would drop or cut`); continue; }
          checkFormat(f, `studio portfolio book ${name} text style ${role}`, role, false);
        }
      }
      if (b.runHead !== undefined && !["title", "section", "both"].includes(b.runHead)) fail(`studio portfolio book ${name} has a running head ${JSON.stringify(b.runHead)}; the app writes title, section or both`);
      if (b.baseline !== undefined && b.baseline !== true) fail(`studio portfolio book ${name} writes baseline ${JSON.stringify(b.baseline)}; only true is written`);
      // How new the shapes in this book are; see the guard in section 10.
      if (b.schema !== undefined && !(Number.isInteger(b.schema) && b.schema >= 1 && b.schema <= 99)) fail(`studio portfolio book ${name} has a schema mark ${JSON.stringify(b.schema)}; it must be a whole number from 1 to 99`);
      if (b.pages.some((pg) => pg && pg.type === "free") && !(b.schema >= 1)) fail(`studio portfolio book ${name} has an Anything page but no schema mark; the app writes schema: 1 for one, and CI needs it to catch an out-of-date tab dropping the page`);
      if (b.coverLayout !== undefined && !["photo", "framed", "poster", "custom"].includes(b.coverLayout)) fail(`studio portfolio book ${name} has a cover layout ${JSON.stringify(b.coverLayout)}; the app writes photo, framed, poster or custom, and nothing for the style's own`);
      if (b.noCover !== undefined && b.noCover !== true) fail(`studio portfolio book ${name} writes noCover ${JSON.stringify(b.noCover)}; only true is written`);
      if (b.coverPage !== undefined) {
        if (b.coverLayout !== "custom") fail(`studio portfolio book ${name} has a coverPage but its cover layout is ${JSON.stringify(b.coverLayout)}; the app writes one only for a cover from scratch`);
        if (!b.coverPage || typeof b.coverPage !== "object" || Array.isArray(b.coverPage)) fail(`studio portfolio book ${name} has a coverPage that is not an object`);
        else {
          for (const k of Object.keys(b.coverPage)) if (!["blocks", "bg"].includes(k)) fail(`studio portfolio book ${name} cover has ${JSON.stringify(k)}, which the app drops`);
          if (b.coverPage.bg !== undefined && !isFill(b.coverPage.bg)) fail(`studio portfolio book ${name} cover has a colour ${JSON.stringify(b.coverPage.bg)}; use ${[...FILLS].join(", ")} or #rrggbb`);
          checkBlocks(`studio portfolio book ${name} cover`, b.coverPage.blocks, "cover");
        }
      } else if (b.coverLayout === "custom") fail(`studio portfolio book ${name} has a cover from scratch but no coverPage`);
      if (b.pages.some((pg) => pg && (pg.type === "contents" || pg.type === "more")) && !(b.schema >= 6)) fail(`studio portfolio book ${name} has a contents or continued page but a schema mark under 6; the app writes schema: 6 for one, and CI needs it to catch an out-of-date tab dropping it`);
      if (NEWER_STYLES.has(b.style) && !(b.schema >= 5)) fail(`studio portfolio book ${name} is in the ${b.style} style but has a schema mark under 5; the app writes schema: 5 for one, and CI needs it to catch an out-of-date tab turning it back into Modern`);
      if (b.style === "lookbook" && !(b.schema >= 4)) fail(`studio portfolio book ${name} is in the Lookbook style but has a schema mark under 4; the app writes schema: 4 for one, and CI needs it to catch an out-of-date tab turning it back into Modern`);
      if (b.pages.some((pg) => pg && pg.type === "look") && !(b.schema >= 3)) fail(`studio portfolio book ${name} has a look but a schema mark under 3; the app writes schema: 3 for one, and CI needs it to catch an out-of-date tab dropping it`);
      if ((b.coverLayout !== undefined || b.pages.some((pg) => pg && pg.type === "end")) && !(b.schema >= 2)) fail(`studio portfolio book ${name} has a cover layout or an end page but a schema mark under 2; the app writes schema: 2 for one, and CI needs it to catch an out-of-date tab dropping them`);
      if (b.footText !== undefined && (typeof b.footText !== "string" || !b.footText.trim() || b.footText.length > 40)) fail(`studio portfolio book ${name} has a running foot the app would drop or cut`);
      if (b.bg !== undefined && !isFill(b.bg)) fail(`studio portfolio book ${name} has a page colour ${JSON.stringify(b.bg)}; use ${[...FILLS].join(", ")} or #rrggbb`);
      if (b.showPageNumbers !== undefined && b.showPageNumbers !== false) fail(`studio portfolio book ${name} writes showPageNumbers ${JSON.stringify(b.showPageNumbers)}; only false is written`);
      if (b.edgeBar !== undefined && b.edgeBar !== false) fail(`studio portfolio book ${name} writes edgeBar ${JSON.stringify(b.edgeBar)}; only false is written`);
      if (b.watermark !== undefined) {
        const w = b.watermark;
        if (!w || typeof w !== "object" || Array.isArray(w)) fail(`studio portfolio book ${name} has a watermark that is not an object`);
        else {
          for (const key of Object.keys(w)) if (!["text", "strength"].includes(key)) fail(`studio portfolio book ${name} has a watermark ${JSON.stringify(key)}, which the app drops`);
          if (w.text !== undefined && (typeof w.text !== "string" || w.text.length > 40)) fail(`studio portfolio book ${name} has watermark words the app would cut`);
          if (w.strength !== undefined && !["light", "strong"].includes(w.strength)) fail(`studio portfolio book ${name} has watermark strength ${JSON.stringify(w.strength)}; the app writes light or strong, and nothing for medium`);
        }
      }
      if (b.coverStyle !== undefined) {
        if (!b.coverStyle || typeof b.coverStyle !== "object" || Array.isArray(b.coverStyle)) fail(`studio portfolio book ${name} has a coverStyle that is not an object`);
        else for (const [k, f] of Object.entries(b.coverStyle)) {
          if (!["title", "subtitle"].includes(k)) { fail(`studio portfolio book ${name} formats a cover text ${JSON.stringify(k)} the app drops`); continue; }
          if (!f || typeof f !== "object") { fail(`studio portfolio book ${name} has cover formatting for ${k} that is not an object`); continue; }
          checkFormat(f, `studio portfolio book ${name} formats the cover ${k}`, k, false);
        }
      }
      if (books.deleted.includes(b.id)) fail(`studio portfolio book ${name} is published and also marked deleted`);
    }
  }
}

// The Model Portfolio page's own switch: true, false, or absent (an album saved
// before it existed, which follows its comp card setting).
for (const s of shoots) {
  if (s.showOnModelPortfolio !== undefined && typeof s.showOnModelPortfolio !== "boolean") {
    fail(`album "${s.title || s.id}" has showOnModelPortfolio that is not true/false: ${JSON.stringify(s.showOnModelPortfolio)}`);
  }
}
// Pose tags decide which photos a client can put in the PDF; a value the app
// doesn't know would silently leave that photo out of every one.
const POSES = new Set(["full-body", "front", "left-profile", "right-profile", "three-quarter", "back", "close-up"]);
// Same for usage: the app asks "is this photo allowed here", so a value it does
// not know hides the photo from comp cards and the portfolio PDF without a word.
// A typo such as "None" or "comps" would do exactly that.
const USAGES = new Set(["both", "portfolio", "comp", "none"]);
for (const s of shoots) {
  // A Polaroid is true or absent, and the album switch true or false: the app
  // tests them with === true, so "yes" or 1 would quietly mean "no".
  if (s.showPolaroidsInAlbum !== undefined && typeof s.showPolaroidsInAlbum !== "boolean") fail(`album "${s.title || s.id}" has showPolaroidsInAlbum that is not true/false: ${JSON.stringify(s.showPolaroidsInAlbum)}`);
  for (const p of s.photos || []) {
    if (p.polaroid !== undefined && p.polaroid !== true) fail(`album "${s.title || s.id}" photo ${p.id} has polaroid ${JSON.stringify(p.polaroid)} — it must be true or absent`);
    if (p.angle !== undefined && !POSES.has(p.angle)) fail(`album "${s.title || s.id}" photo ${p.id} has an unknown pose tag ${JSON.stringify(p.angle)}`);
    if (p.usage !== undefined && !USAGES.has(p.usage)) fail(`album "${s.title || s.id}" photo ${p.id} has an unknown usage ${JSON.stringify(p.usage)}`);
  }
}
// The kind of work a photo is and who an album was made for are keys from
// config.js (`looks`, `clients`). One it doesn't list puts a photo on no
// "What I shoot" grid, or an album on no client page, without a word.
const cfgWin = {};
try { new Function("window", readFileSync("config.js", "utf8"))(cfgWin); } catch (e) { fail("config.js does not execute: " + e.message); }
const cfg = cfgWin.STUDIO_CONFIG || {};
const LOOK_KEYS = new Set((cfg.looks || []).map((l) => l && l.key));
const CLIENT_KEYS = new Set((cfg.clients || []).map((c) => c && c.key));
for (const s of shoots) {
  const name = s.title || s.id;
  for (const p of s.photos || []) {
    if (p.look !== undefined && p.look !== "" && !LOOK_KEYS.has(p.look)) fail(`album "${name}" photo ${p.id} has an unknown kind of work ${JSON.stringify(p.look)} — config.js looks are ${[...LOOK_KEYS].join(", ")}`);
  }
  if (s.forClient !== undefined && s.forClient !== "" && !CLIENT_KEYS.has(s.forClient)) fail(`album "${name}" is for an unknown client ${JSON.stringify(s.forClient)} — config.js clients are ${[...CLIENT_KEYS].join(", ")}`);
  if (s.alsoFor !== undefined && (!Array.isArray(s.alsoFor) || s.alsoFor.some((k) => !CLIENT_KEYS.has(k) || k === s.forClient))) fail(`album "${name}" has an alsoFor that is not a list of other known clients: ${JSON.stringify(s.alsoFor)}`);
  // Per-person choices ("Where it shows", v636): an unknown role or choice would be read as "not set", silently.
  if (s.crewShow !== undefined) {
    const roles = ["secondaryPhotographers", "artDirector", "stylist", "hair", "mua", "videographer", "mentor", "client", "credits"], choices = ["hidden", "names", "ig", "all"];
    if (!s.crewShow || typeof s.crewShow !== "object" || Array.isArray(s.crewShow) || Object.entries(s.crewShow).some(([k, v]) => !roles.includes(k) || !choices.includes(v))) fail(`album "${name}" has a crewShow the site cannot read: ${JSON.stringify(s.crewShow)}`);
  }
  // "Use these for new albums" (v638): a snapshot of switches, never anything else (and never an email switch).
  if (s.newAlbumDefaults !== undefined) {
    const d = s.newAlbumDefaults;
    if (!d || typeof d !== "object" || !d.ticks || typeof d.ticks !== "object" || Object.entries(d.ticks).some(([k, v]) => !/^f_show_[a-z_]+$/.test(k) || /email/.test(k) || typeof v !== "boolean")) fail(`album "${name}" has saved new-album choices the site cannot read: ${JSON.stringify(d).slice(0, 200)}`);
  }
}

// ── 10. a publish must not strip what the previous one carried ─────────────
// A browser tab left open across a release keeps running the old publish
// code, which drops fields newer code writes. On 2026-09-14 one such tab
// wiped every pose tag, 107 usage settings and PORTFOLIO_PDF (074a44f), and
// did it again three minutes later (1003e9b), while changing nothing else.
// Deploys don't wait for this check, but its failure emails the owner, which
// beats hearing it from a client whose PDF button vanished.
try {
  const prevText = execSync(`git show ${PREV_REF}:data.js`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const prevWin = {};
  new Function("window", prevText)(prevWin);
  const prevData = prevWin.WPS_DATA || {};
  const stale = " This is the signature of a publish from an out-of-date browser tab: restore data.js from the previous commit, and reload every open tab of the site before publishing again.";
  if (prevData.PORTFOLIO_PDF && win.WPS_DATA.PORTFOLIO_PDF === undefined) fail(`PORTFOLIO_PDF vanished from data.js.${stale}`);
  // Saved portfolio books are hours of arranging; an old tab dropping the key,
  // or a publish that shrinks the list without a matching deletion, loses them.
  if (prevData.STUDIO_PORTFOLIOS && win.WPS_DATA.STUDIO_PORTFOLIOS === undefined) fail(`STUDIO_PORTFOLIOS vanished from data.js.${stale}`);
  const prevBooks = (prevData.STUDIO_PORTFOLIOS && prevData.STUDIO_PORTFOLIOS.versions) || [];
  const nowBooks = win.WPS_DATA.STUDIO_PORTFOLIOS || { versions: [], deleted: [] };
  const lostBooks = prevBooks.filter((b) => b && !(nowBooks.versions || []).some((x) => x && x.id === b.id) && !(nowBooks.deleted || []).includes(b.id));
  if (lostBooks.length) fail(`${lostBooks.length} studio portfolio book(s) disappeared without being deleted: ${lostBooks.map((b) => b.name || b.id).join(", ")}.${stale}`);
  // The same protection for the saved model portfolios: arranging one takes
  // real time, and a stale tab publishing over them would lose the lot.
  if (prevData.MODEL_PDFS && win.WPS_DATA.MODEL_PDFS === undefined) fail(`MODEL_PDFS vanished from data.js.${stale}`);
  const prevPdfs = (prevData.MODEL_PDFS && prevData.MODEL_PDFS.versions) || [];
  const nowPdfs = win.WPS_DATA.MODEL_PDFS || { versions: [], deleted: [] };
  const lostPdfs = prevPdfs.filter((v) => v && !(nowPdfs.versions || []).some((x) => x && x.id === v.id) && !(nowPdfs.deleted || []).includes(v.id));
  if (lostPdfs.length) fail(`${lostPdfs.length} saved model portfolio(s) disappeared without being deleted: ${lostPdfs.map((v) => v.name || v.id).join(", ")}${stale}`);
  // An admin.js from before three-page PDFs clamps a saved arrangement back to
  // one page and drops the first-page split, without touching its updatedAt.
  // An arrangement that loses pages while its edit time stands still can only
  // have come through that older normaliser.
  for (const was of prevPdfs) {
    if (!was || !was.spec) continue;
    const now = (nowPdfs.versions || []).find((x) => x && x.id === was.id);
    if (!now || !now.spec || now.updatedAt !== was.updatedAt) continue;
    const label = was.name || was.id;
    if (Number(now.spec.pages || 1) < Number(was.spec.pages || 1)) fail(`saved model portfolio "${label}" went from ${was.spec.pages} pages to ${now.spec.pages} without being edited, which means an out-of-date browser tab published over it.${stale}`);
    if ((was.spec.perPage || []).length && !(now.spec.perPage || []).length) fail(`saved model portfolio "${label}" lost its photos-per-page without being edited, which means an out-of-date browser tab published over it.${stale}`);
    if (was.spec.firstPage && now.spec.firstPage === undefined) fail(`saved model portfolio "${label}" lost its first-page split without being edited, which means an out-of-date browser tab published over it.${stale}`);
  }

  // A deletion that vanishes lets a stale copy of the book come back.
  const lostTombstones = ((prevData.STUDIO_PORTFOLIOS && prevData.STUDIO_PORTFOLIOS.deleted) || []).filter((id) => !(nowBooks.deleted || []).includes(id));
  if (lostTombstones.length) fail(`${lostTombstones.length} deleted portfolio book(s) lost their deletion record, so they can reappear: ${lostTombstones.join(", ")}.${stale}`);
  // An old app.js strips writing pages and captions from books it never
  // opened, without touching their updatedAt. Words that shrink while the
  // book's edit time stays the same can only come from that.
  const WRITING = new Set(["story", "note", "quote", "letter", "feature", "article", "ways", "process", "free", "end", "look", "contents", "more"]);
  const wordsIn = (b) => {
    let pages = 0, chars = 0, fits = 0;
    const settings = (s) => (s ? (s.fit ? 1 : 0) + (s.opacity !== undefined ? 1 : 0) + (s.flip ? 1 : 0) + (s.adj && typeof s.adj === "object" ? Object.keys(s.adj).length : 0) : 0);
    const effects = (bl) => (bl.shadow ? 1 : 0) + (bl.outline ? 1 : 0) + (bl.blend ? 1 : 0);
    fits += settings(b && b.cover) + (b && b.paper ? 1 : 0) + (b && b.coverStyle ? Object.keys(b.coverStyle).length : 0) + (b && b.watermark ? Object.keys(b.watermark).length : 0) + (b && b.coverText ? Object.keys(b.coverText).length : 0) + (b && b.footText ? 1 : 0) + (b && b.bg ? 1 : 0) + (b && b.showPageNumbers === false ? 1 : 0) + (b && b.edgeBar === false ? 1 : 0);
    for (const side of ["left", "right"]) for (const l of ((b && b.coverText && b.coverText[side]) || [])) if (typeof l === "string") chars += l.length;
    // The cover's layout, and everything placed on a cover from scratch.
    fits += (b && b.coverLayout ? 1 : 0) + (b && b.coverPage && b.coverPage.bg ? 1 : 0);
    // Master settings: each text style's settings, the running head, the grid.
    for (const f of Object.values((b && b.typeset) || {})) fits += 1 + (f && typeof f === "object" ? Object.keys(f).length : 0);
    fits += (b && b.runHead ? 1 : 0) + (b && b.baseline ? 1 : 0);
    for (const bl of (b && b.coverPage && b.coverPage.blocks) || []) { if (!bl) continue; fits += 1 + settings(bl.p) + effects(bl); if (typeof bl.t === "string") chars += bl.t.length; }
    for (const pg of (b && b.pages) || []) {
      if (!pg) continue;
      if (WRITING.has(pg.type)) pages++;
      for (const [k, v] of Object.entries(pg)) if (k !== "type" && typeof v === "string") chars += v.length;
      // `items` is a list on a ways page and an object of shoots on What I shoot.
      for (const row of [...(Array.isArray(pg.items) ? pg.items : Object.values(pg.items || {})), ...(pg.steps || []), ...Object.values(pg.rows || {})]) {
        for (const v of Object.values(row || {})) if (typeof v === "string") chars += v.length;
      }
      for (const s of pg.photos || []) fits += settings(s);
      // Everything placed on an Anything page: its words, and the thing itself.
      for (const bl of pg.blocks || []) {
        if (!bl) continue;
        fits += 1 + settings(bl.p) + effects(bl);
        if (typeof bl.t === "string") chars += bl.t.length;
      }
      // Each formatted text counts once, and each of its formatted paragraphs
      // once more, so losing paragraph formatting shows up as a shrink too.
      const props = (f) => (f && typeof f === "object" ? Object.keys(f).filter((k) => k !== "paras").length : 0);
      const styleWeight = (style) => Object.values(style || {}).reduce((n, f) => n + 1 + props(f) + (f && f.paras ? Object.values(f.paras).reduce((m, p) => m + 1 + props(p), 0) : 0), 0);
      // An end page: which one it is, its lines, and whether they print.
      for (const l of Array.isArray(pg.lines) ? pg.lines : []) if (typeof l === "string") chars += l.length;
      fits += (pg.layout ? 1 : 0) + (pg.noLines ? 1 : 0);
      fits += (pg.photoAt ? 1 : 0) + (pg.bg ? 1 : 0) + (pg.type === "photos" && pg.rows ? 1 : 0) + (pg.border ? 1 : 0) + (pg.borderWidth ? 1 : 0) + styleWeight(pg.style) + (Array.isArray(pg.hide) ? pg.hide.length : 0);
    }
    return { pages, chars, fits, entries: ((b && b.pages) || []).length };
  };
  // The mark of how new a book's shapes are only ever goes up while this
  // release is the one saving. An older tab drops a page kind it doesn't know
  // AND the mark with it, and it bumps updatedAt while doing so — which is
  // exactly the case the words guard below skips. So this one ignores
  // updatedAt: a mark that goes backwards is always an out-of-date tab.
  for (const was of prevBooks) {
    const now = was && (nowBooks.versions || []).find((x) => x && x.id === was.id);
    if (!now || !was.schema) continue;
    if (!(now.schema >= was.schema)) fail(`portfolio book "${was.name || was.id}" was published by an older browser tab: its schema mark went from ${was.schema} to ${JSON.stringify(now.schema)}, which means pages it could not read were dropped.${stale}`);
  }
  for (const was of prevBooks) {
    const now = was && (nowBooks.versions || []).find((x) => x && x.id === was.id);
    if (!now || now.updatedAt !== was.updatedAt) continue;
    const a = wordsIn(was), b = wordsIn(now);
    if (b.pages < a.pages || b.chars < a.chars) fail(`portfolio book "${was.name || was.id}" lost ${a.pages - b.pages} writing page(s) and ${a.chars - b.chars} characters of words without being edited.${stale}`);
    // A book has no page limit now; an older tab's cleaner cut books to 30 entries.
    if (b.entries < a.entries) fail(`portfolio book "${was.name || was.id}" lost ${a.entries - b.entries} page(s) without being edited.${stale}`);
    if (b.fits < a.fits) fail(`portfolio book "${was.name || was.id}" lost ${a.fits - b.fits} photo, paper, border or text-format setting(s) without being edited.${stale}`);
  }
  const photosById = (data) => new Map((data.DEMO_SHOOTS || []).flatMap((s) => (s.photos || []).map((p) => [p.id, p])));
  const before = photosById(prevData);
  let lostPose = 0, lostUsage = 0, lostLook = 0, lostPolaroid = 0;
  for (const [id, p] of photosById(win.WPS_DATA)) {
    const q = before.get(id);
    if (!q) continue;
    if (q.angle && !p.angle) lostPose++;
    if (q.usage && !p.usage) lostUsage++;
    if (q.look && !p.look) lostLook++;
    if (q.polaroid && !p.polaroid) lostPolaroid++;
  }
  // One photo un-tagged on purpose is normal; a batch vanishing at once isn't.
  if (lostPose >= 5) fail(`${lostPose} photos lost their pose tag in one publish.${stale}`);
  if (lostUsage >= 10) fail(`${lostUsage} photos lost their usage setting in one publish.${stale}`);
  if (lostLook >= 5) fail(`${lostLook} photos lost their kind of work in one publish.${stale}`);
  // An older tab's photo field list has never heard of "polaroid", so saving
  // from it would turn every one back into an album photo.
  if (lostPolaroid >= 8) fail(`${lostPolaroid} photos stopped being Polaroids in one publish.${stale}`);
} catch { /* first commit, shallow clone, or no prior data.js */ }

/* ---- 12 · settings must not vanish or shrink between publishes ----
   Prices, invite and promo codes, the portfolio-PDF settings and the studio
   rates are published whole, and until v445 whichever device published last
   simply replaced them. CI watched albums and books for a collapse but never
   these, so a price list or a code could disappear from the live site with
   nothing to say so (Sep 2026 audit). */
try {
  const D = win.WPS_DATA;
  const countOf = (v) => (Array.isArray(v) ? v.length : (v && typeof v === "object") ? Object.keys(v).length : (v === undefined || v === null) ? 0 : 1);
  for (const key of ["PACKAGES", "INVITE_CODES", "PROMO_CODES", "PORTFOLIO_PDF", "TFP_PACKAGE", "HOME_STUDIO_RATE"]) {
    if (D[key] === undefined || D[key] === null) fail(`data.js no longer publishes ${key} — clients would fall back to built-in defaults that do not match the studio's`);
  }
  if (Array.isArray(D.PACKAGES) && D.PACKAGES.length === 0) fail("PACKAGES is published as an empty list — the booking form would have nothing to quote");
  // A test shoot's length and the extra-hour price (Dec 2026): absent, the site uses 4 hours and ₹1,000.
  const T = D.TFP_PACKAGE || {};
  if (T.hours !== undefined && !(typeof T.hours === "number" && T.hours >= 4 && T.hours <= 12)) fail(`TFP_PACKAGE.hours must be a number from 4 to 12 (${JSON.stringify(T.hours)})`);
  if (T.extraHourRate !== undefined && !(Number.isInteger(T.extraHourRate) && T.extraHourRate >= 0 && T.extraHourRate <= 100000)) fail(`TFP_PACKAGE.extraHourRate must be a whole number of rupees (${JSON.stringify(T.extraHourRate)})`);
  // A package's own studio fee (v624): absent follows the standard rate; present it is a whole number of rupees, 0 or more.
  (Array.isArray(D.PACKAGES) ? D.PACKAGES : []).forEach((p) => {
    if (p.hours !== undefined && p.hours !== 4 && p.hours !== 8) fail(`PACKAGES: "${p.name}" runs ${JSON.stringify(p.hours)} hours — a package is 4 or 8`);
    if (p.altPrice !== undefined && !(Number.isInteger(p.altPrice) && p.altPrice > 0)) fail(`PACKAGES: "${p.name}" has a second price that is not a whole number of rupees (${JSON.stringify(p.altPrice)})`);
  });
  (Array.isArray(D.PACKAGES) ? D.PACKAGES : []).forEach((p) => {
    if (p && p.studioFee !== undefined && !(typeof p.studioFee === "number" && Number.isInteger(p.studioFee) && p.studioFee >= 0)) {
      fail(`PACKAGES: "${p.name}" has a studio fee that is not a whole number of rupees (${JSON.stringify(p.studioFee)}) — the quote would charge the wrong rental`);
    }
  });
  // The studio (Oct 2026): what and where it is, its room limit and finishing
  // time. Optional — absent, the site uses the home studio as it always was —
  // but read into the contract a client agrees to, so a malformed one stops
  // the publish rather than reaching a contract.
  if (D.STUDIO !== undefined && D.STUDIO !== null) {
    const S = D.STUDIO;
    if (typeof S !== "object" || Array.isArray(S)) fail("STUDIO is not an object");
    else {
      if (S.kind !== "home" && S.kind !== "own") fail(`STUDIO.kind must be "home" or "own" (${JSON.stringify(S.kind)})`);
      for (const [k, max] of [["name", 60], ["area", 80]]) {
        if (S[k] !== undefined && (typeof S[k] !== "string" || S[k].length > max || /[<>]/.test(S[k]))) fail(`STUDIO.${k} must be plain words of at most ${max} characters`);
      }
      if (!S.area || !String(S.area).trim()) fail("STUDIO.area is empty — the booking page and contracts would name no place");
      if (!Number.isInteger(S.capacity) || S.capacity < 2 || S.capacity > 50) fail(`STUDIO.capacity must be a whole number from 2 to 50 (${JSON.stringify(S.capacity)})`);
      if (typeof S.finishBy !== "string" || !/^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/.test(S.finishBy)) fail(`STUDIO.finishBy must read like "7:00 PM" (${JSON.stringify(S.finishBy)})`);
    }
  }
  // The dates a code works between (v472). app.js ignores a date it cannot
  // read, which turns a mistyped end date into a code that never ends — the
  // expensive direction — so a malformed one stops the publish instead.
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + "T00:00:00Z"));
  const datedCodes = [
    ...(Array.isArray(D.INVITE_CODES) ? D.INVITE_CODES : []).map((c) => [`invite code ${c && c.code}`, c]),
    ...Object.entries((D.PROMO_CODES && typeof D.PROMO_CODES === "object") ? D.PROMO_CODES : {}).map(([k, c]) => [`promo code ${k}`, c])
  ];
  for (const [name, c] of datedCodes) {
    if (!c || typeof c !== "object") continue;
    // The shoot dates a code allows (v608): a malformed one reads as "any date",
    // which opens exactly the days the studio meant to keep closed — so it stops the publish.
    for (const f of ["startDate", "endDate", "shootFrom", "shootTo"]) {
      if (c[f] !== undefined && c[f] !== null && c[f] !== "" && !isDay(c[f])) fail(`${name}: ${f} is not a YYYY-MM-DD date (${JSON.stringify(c[f])})`);
    }
    // "Agreed by email" (v613): an invite code that lets one agreed date through although its month is
    // full. Without shoot dates it would mean "any date in any full month", which is never what was meant.
    if (c.allowFullMonth !== undefined) {
      if (c.allowFullMonth !== true) fail(`${name}: allowFullMonth must be true or left out`);
      else if (!isDay(c.shootFrom) && !isDay(c.shootTo)) fail(`${name}: "Agreed by email" needs the shoot dates it is for`);
      else if (String(name).startsWith("promo")) warn(`${name}: "Agreed by email" only works on an invite code`);
    }
    // A code's own deliverables line (v588) is shown to the client and named
    // in their signed record: a line of text, as the admin form keeps it.
    if (c.deliverables !== undefined && (typeof c.deliverables !== "string" || c.deliverables.length > 200)) fail(`${name}: deliverables must be a line of text of up to 200 characters`);
    // Hours an invite code includes, where they differ from the test-shoot setting. A malformed one reads as "not set".
    if (c.hours !== undefined && !(typeof c.hours === "number" && c.hours >= 4 && c.hours <= 12)) fail(`${name}: hours included must be a number from 4 to 12 (${JSON.stringify(c.hours)})`);
    // What an invite code can fix and what a code can give beyond a discount (Dec 2026). The session is one of the
    // booking page's three lengths; the free extras are ids from CALENDAR_SETTINGS.bookingOptions.addons. A malformed
    // one reads as "not set" in the app, which would quietly hand out the extras or the session the studio did not
    // mean, so it stops the publish; an id that matches no extra on offer only gives nothing, so it is a warning.
    if (c.session !== undefined) {
      if (!["full", "halfAm", "halfPm"].includes(c.session)) fail(`${name}: session must be "full", "halfAm" or "halfPm" (${JSON.stringify(c.session)})`);
      else if (String(name).startsWith("promo")) warn(`${name}: a session only works on an invite code`);
    }
    if (c.freeExtras !== undefined) {
      const ids = c.freeExtras;
      if (!Array.isArray(ids)) fail(`${name}: freeExtras must be a list of extra-deliverable ids`);
      else if (ids.length > 12 || ids.some((id) => typeof id !== "string" || !/^[a-z0-9]{3,24}$/i.test(id)) || new Set(ids).size !== ids.length) fail(`${name}: freeExtras must be up to 12 different extra-deliverable ids (3-24 letters or numbers)`);
      else {
        const offered = new Set((((D.CALENDAR_SETTINGS || {}).bookingOptions || {}).addons || []).map((a) => a && a.id));
        const gone = ids.filter((id) => !offered.has(id));
        if (gone.length) warn(`${name} gives ${gone.join(", ")} free, but the booking page offers no extra with ${gone.length === 1 ? "that id" : "those ids"}, so ${gone.length === 1 ? "it is" : "they are"} not given`);
      }
    }
    // The cheap direction — nobody gets a discount they should not — so it is
    // worth saying but not worth holding the whole site back for.
    if (isDay(c.shootFrom) && isDay(c.shootTo) && c.shootTo < c.shootFrom) warn(`${name} allows shoots from ${c.shootFrom} to ${c.shootTo}, which is backwards, so no date would be allowed`);
    if (isDay(c.startDate) && isDay(c.endDate) && c.endDate < c.startDate) warn(`${name} ends (${c.endDate}) before it starts (${c.startDate}), so it can never work`);
  }
  // The previous publish, read the same way as check 10 (absent on a first
  // commit or a shallow clone, in which case only the presence checks run).
  let prevData = null;
  try {
    const prevWin = {};
    new Function("window", execSync(`git show ${PREV_REF}:data.js`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))(prevWin);
    prevData = prevWin.WPS_DATA || null;
  } catch (e) { /* nothing to compare against */ }
  if (prevData) {
    for (const key of ["PACKAGES", "INVITE_CODES", "PROMO_CODES"]) {
      const was = countOf(prevData[key]), now = countOf(D[key]);
      if (was >= 2 && now < was) warn(`${key} shrank from ${was} to ${now} in one publish — the signature of an older device overwriting a newer change`);
    }
    const wasPrices = new Map((prevData.PACKAGES || []).map((p) => [p.id, p.price]));
    const changed = (D.PACKAGES || []).filter((p) => wasPrices.has(p.id) && wasPrices.get(p.id) !== p.price);
    if (changed.length >= 3) warn(`${changed.length} package prices changed in one publish (${changed.map((p) => `${p.id}: ${wasPrices.get(p.id)}→${p.price}`).join(", ")}) — check this was deliberate`);
  }
} catch (e) { warn("could not check the published settings: " + e.message); }

/* ---- 13 · the nine page shells must share one footer, viewer and skip link ----
   Each shell is a hand-kept copy of the same frame, and they had drifted: five
   showed visitors a footer with an "Upload" link that bounces them home and no
   Albums or Book links, the same album opened in two different-looking photo
   viewers depending on the page arrived from, and six had no skip-to-content
   link at all (Sep 2026 audit). Fixed in v450; this keeps them fixed. */
try {
  const shells = ["index.html", "404.html", "albums/index.html", "book/index.html", "categories/index.html",
                  "share/index.html", "studio/index.html", "testimonials/index.html", "upload/index.html"];
  const parts = {
    footer: /<footer[^>]*>[\s\S]*?<\/footer>/,
    "photo viewer": /<div class="lightbox" id="lightbox"[\s\S]*?\n  <\/div>/,
    "skip link": /<a href="#view" class="skip-link">[^<]*<\/a>/
  };
  const tidy = (t) => t.replace(/\s+/g, " ").trim();
  for (const [name, pat] of Object.entries(parts)) {
    let reference = null, referenceFile = "";
    for (const f of shells) {
      if (!existsSync(f)) { fail(`${f} is missing — every page shell must exist`); continue; }
      const m = readFileSync(f, "utf8").match(pat);
      if (!m) { fail(`${f} has no ${name} — the nine page shells must all carry the same one`); continue; }
      const now = tidy(m[0]);
      if (reference === null) { reference = now; referenceFile = f; }
      else if (now !== reference) fail(`${f} has a different ${name} from ${referenceFile} — copy it across, or a visitor gets a different page depending on which one they land on`);
    }
  }
} catch (e) { fail("could not compare the page shells: " + e.message); }

/* ---- 14 · code changed, so the cache-buster must change too ----
   Every page asks for app.js?v=<n> and the service worker caches by that
   number, so a release that edits the code without bumping it reaches nobody
   who has been to the site before: their browser keeps serving the copy it
   already has. 29 commits on 2026-09-05 changed app.js or styles.css without
   touching sw.js (Sep 2026 audit). Only runs when there is a previous commit
   to compare against. */
try {
  // The whole push, not just the last commit: a release is often two commits —
  // the change, then a follow-up — and the version is bumped once, in one of
  // them. Comparing only HEAD~1 failed a perfectly good release for that
  // (3124a82, Sep 2026). The workflow passes the commit the branch was at
  // before this push; without it, fall back to the last commit.
  const beforeSha = (process.env.BEFORE_SHA || "").trim();
  const usable = beforeSha && !/^0+$/.test(beforeSha) &&
    (() => { try { execSync(`git cat-file -e ${beforeSha}^{commit}`, { stdio: "ignore" }); return true; } catch { return false; } })();
  const base = usable ? beforeSha : "HEAD~1";
  const changed = execSync(`git diff --name-only ${base} HEAD`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n").map((x) => x.trim()).filter(Boolean);
  // admin.js and pdf-tools.js belong here for the same reason book-builder.js
  // does: each is fetched with the same ?v= as app.js, so a release that only
  // touches one of them still has to bump the version or browsers keep running
  // the copy they already hold.
  const codeFiles = ["app.js", "admin.js", "contracts.js", "pdf-tools.js", "talk-first.js", "book-form.js", "styles.css", "config.js", "book-builder.js", "book-print.js", "sw.js"];
  const codeChanged = changed.filter((f) => codeFiles.includes(f) && f !== "sw.js");
  if (codeChanged.length) {
    const prevSw = execSync(`git show ${base}:sw.js`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const was = (prevSw.match(/ASSET_VERSION\s*=\s*"(\d+)"/) || [])[1];
    const now = (readFileSync("sw.js", "utf8").match(/ASSET_VERSION\s*=\s*"(\d+)"/) || [])[1];
    if (was && now && was === now) {
      fail(`${codeChanged.join(", ")} changed but ASSET_VERSION is still ${now} — bump it and every page's ?v=, or returning visitors keep the old code`);
    }
  }
} catch (e) { /* first commit, or a shallow clone: nothing to compare */ }

// ── the rest of the Sep 2026 audit's checks (A6, A13) ─────────────────────
{
  // A file written into data.js as text is downloaded by every visitor on
  // every page. Photos, album PDFs and lighting diagrams are uploaded as files.
  for (const s of shoots) {
    for (const [what, v] of [["PDF", s.pdfUrl], ["lighting diagram", s.lightingDiagram], ...((s.photos || []).map((p) => ["photo", p && p.url]))]) {
      if (typeof v === "string" && v.startsWith("data:") && v.length > 20000) fail(`album "${s.title || s.id}" carries its ${what} inside data.js (${Math.round(v.length / 1024)} KB) — it must be uploaded as a file`);
    }
  }
  // A booking both on a date and listed as removed: the two devices disagree,
  // and which one a visitor sees depends on the order of a merge.
  const cal = win.WPS_DATA.CALENDAR_SETTINGS || {};
  const removedB = new Set(cal.removedBookingIds || []);
  for (const [d, list] of Object.entries(cal.bookedDates || {})) {
    for (const b of Array.isArray(list) ? list : []) {
      const key = `${d}::${(b && (b.id || b.name)) || ""}`;
      if (removedB.has(key)) fail(`the booking ${key} is on the calendar AND listed as removed`);
      // How much of the day a booking takes (a half day holds half the date). Anything else reads as a full day in the
      // app, so a typo would quietly close a half the studio meant to leave open; fail it instead.
      if (b && b.part !== undefined && !["am", "pm", "full"].includes(b.part)) fail(`the booking ${key} has a day-part of ${JSON.stringify(b.part)}; it must be "am", "pm" or "full"`);
    }
  }
  // The monthly test-shoot limits (v607). A malformed number reads as "no
  // limit" in the app, so a typo here would quietly open a month the studio
  // meant to close; fail it instead.
  if (cal.testShootLimits !== undefined) {
    const lim = cal.testShootLimits;
    const okNum = (n) => Number.isInteger(n) && n >= 0 && n <= 99;
    if (!lim || typeof lim !== "object" || Array.isArray(lim)) fail("CALENDAR_SETTINGS.testShootLimits must be an object");
    else {
      if (lim.default !== null && lim.default !== undefined && !okNum(lim.default)) fail(`testShootLimits.default must be a whole number 0-99 or empty, not ${JSON.stringify(lim.default)}`);
      for (const [k, n] of Object.entries(lim.months || {})) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)) fail(`testShootLimits.months has a key that is not a month (YYYY-MM): ${JSON.stringify(k)}`);
        if (!okNum(n)) fail(`testShootLimits.months["${k}"] must be a whole number 0-99, not ${JSON.stringify(n)}`);
      }
      if (lim.at !== undefined && !(Number(lim.at) > 0)) fail("testShootLimits.at must be a timestamp");
    }
  }
  // What the booking page offers: project types, the length of session and extra deliverables (Dec 2026). The app
  // reads a malformed list as "the standard one", so a typo here would quietly undo a price the studio set, or put a
  // wrong extra in front of a client; fail it instead. The standard names mirror BKOPT_TYPES in app.js.
  if (cal.bookingOptions !== undefined) {
    const bo = cal.bookingOptions;
    const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
    const standardTypes = new Set(["Model Portfolio / Comp Card", "Fashion Editorial", "Fitness & Athletic", "Sports Action", "Designer / Stylist / Make-up Portfolio", "Creative Shoot", "Commercial Campaign", "Selective Collaboration (TFP)", "Other"]);
    const lockedTypes = new Set(["Selective Collaboration (TFP)", "Other"]);
    const sessionKeys = new Set(["full", "halfAm", "halfPm"]);
    const money = (n) => Number.isInteger(n) && Math.abs(n) <= 1000000;
    const text = (s, max) => typeof s === "string" && s.trim() !== "" && s.length <= max;
    if (!isObj(bo)) fail("CALENDAR_SETTINGS.bookingOptions must be an object");
    else {
      if (bo.at !== undefined && !(Number(bo.at) > 0)) fail("bookingOptions.at must be a timestamp");
      const t = bo.types;
      if (t !== undefined) {
        if (!isObj(t)) fail("bookingOptions.types must be an object");
        else {
          for (const v of Array.isArray(t.hidden) ? t.hidden : []) {
            if (!standardTypes.has(v)) fail(`bookingOptions.types.hidden names a project type that does not exist: ${JSON.stringify(v)}`);
            else if (lockedTypes.has(v)) fail(`bookingOptions.types.hidden hides "${v}", which the booking form needs`);
          }
          for (const [v, l] of Object.entries(isObj(t.labels) ? t.labels : {})) {
            if (!standardTypes.has(v)) fail(`bookingOptions.types.labels rewords a project type that does not exist: ${JSON.stringify(v)}`);
            if (!text(l, 60)) fail(`bookingOptions.types.labels["${v}"] must be 1-60 characters`);
          }
          const own = Array.isArray(t.custom) ? t.custom : [];
          if (own.length > 12) fail(`bookingOptions.types.custom has ${own.length} project types; the limit is 12`);
          const seen = new Set([...standardTypes].map((s) => s.toLowerCase()));
          for (const c of own) {
            if (!text(c, 60)) { fail(`bookingOptions.types.custom has an entry that is not 1-60 characters: ${JSON.stringify(c)}`); continue; }
            if (seen.has(c.trim().toLowerCase())) fail(`bookingOptions.types.custom lists "${c}" twice, or it repeats a standard project type`);
            seen.add(c.trim().toLowerCase());
          }
        }
      }
      const ses = bo.sessions;
      if (ses !== undefined) {
        if (!isObj(ses)) fail("bookingOptions.sessions must be an object");
        else {
          for (const [k, n] of Object.entries(isObj(ses.adjust) ? ses.adjust : {})) {
            if (!sessionKeys.has(k)) fail(`bookingOptions.sessions.adjust has a session that does not exist: ${JSON.stringify(k)}`);
            else if (!money(n)) fail(`bookingOptions.sessions.adjust.${k} must be a whole number of rupees (up to 1,000,000 either way), not ${JSON.stringify(n)}`);
          }
          for (const k of Array.isArray(ses.hidden) ? ses.hidden : []) if (!sessionKeys.has(k)) fail(`bookingOptions.sessions.hidden names a session that does not exist: ${JSON.stringify(k)}`);
        }
      }
      if (bo.addons !== undefined) {
        if (!Array.isArray(bo.addons)) fail("bookingOptions.addons must be a list");
        else {
          if (bo.addons.length > 12) fail(`bookingOptions.addons has ${bo.addons.length} extras; the limit is 12`);
          const ids = new Set();
          for (const a of bo.addons) {
            if (!isObj(a)) { fail("bookingOptions.addons has an entry that is not an object"); continue; }
            if (typeof a.id !== "string" || !/^[a-z0-9]{3,24}$/i.test(a.id)) fail(`an extra deliverable has an id that is not 3-24 letters or digits: ${JSON.stringify(a.id)}`);
            else if (ids.has(a.id)) fail(`two extra deliverables share the id ${a.id}`);
            else ids.add(a.id);
            if (!text(a.label, 80)) fail(`an extra deliverable needs a name of 1-80 characters: ${JSON.stringify(a.label)}`);
            if (!Number.isInteger(a.price) || a.price < 1 || a.price > 1000000) fail(`the extra deliverable "${a.label}" needs a price of ₹1 to ₹1,000,000, not ${JSON.stringify(a.price)}`);
            if (a.each !== undefined && typeof a.each !== "boolean") fail(`the extra deliverable "${a.label}" has "each" set to ${JSON.stringify(a.each)}; it is true or false`);
          }
        }
      }
    }
  }
  // Every photo a saved book or model portfolio names still exists (by the
  // first part of its id, the way the builders now look them up).
  const photoBases = new Set();
  const photoIds = new Set();
  for (const s of shoots) for (const p of s.photos || []) { if (p && p.id) { photoIds.add(p.id); photoBases.add(String(p.id).split("-")[0]); } }
  const known = (id) => photoIds.has(id) || photoBases.has(String(id).split("-")[0]);
  const idLike = /^[a-z0-9]{8,}-\d+$/;
  const collect = (o, out) => {
    if (typeof o === "string") { if (idLike.test(o)) out.add(o); return out; }
    if (Array.isArray(o)) { o.forEach((x) => collect(x, out)); return out; }
    if (o && typeof o === "object") Object.entries(o).forEach(([k, x]) => { if (idLike.test(k)) out.add(k); collect(x, out); });
    return out;
  };
  const sources = [
    ...(((win.WPS_DATA.STUDIO_PORTFOLIOS || {}).versions) || []).map((b) => [`portfolio book "${b.name || b.id}"`, b.pages, b.cover]),
    ...(((win.WPS_DATA.MODEL_PDFS || {}).versions) || []).map((v) => [`saved model portfolio "${v.name || v.id}"`, v.spec]),
  ];
  for (const [label, ...parts] of sources) {
    const missing = [...collect(parts, new Set())].filter((id) => !known(id));
    if (missing.length) warn(`${label} names ${missing.length} photo(s) no album has any more: ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? "…" : ""}`);
  }
}

// ── Contracts: a new version must not be missed anywhere ───────────────────
// The Contract Vault page listed V3.7 as "ACTIVE" long after V4.x went live,
// because its cards were written out by hand (found Oct 2026). Two checks keep
// that class of miss from coming back; the rest (every version has a card, the
// active ones are flagged, nothing failed to compose) are in audit-tests.
//  1. window.ACTIVE_CONTRACTS in app.js must name the newest version of each
//     kind that contracts.js defines. Add V4.3 to contracts.js and forget to
//     switch ACTIVE_CONTRACTS, and new bookings would keep signing the old one.
//  2. No file may write a version's card or "(ACTIVE)" tag by hand: the vault
//     builds them from the archive.
{
  const contractsText = readFileSync("contracts.js", "utf8");
  const act = appText.match(/window\.ACTIVE_CONTRACTS\s*=\s*\{\s*commercial:\s*"([^"]+)"\s*,\s*tfp:\s*"([^"]+)"/);
  if (!act) fail("app.js no longer sets window.ACTIVE_CONTRACTS in the form this check reads — the contract versions can no longer be checked");
  else {
    const newest = (kind) => {
      let best = null;
      for (const m of contractsText.matchAll(new RegExp(`V(\\d+)\\.(\\d+)-(?:${kind}|\\$\\{kind\\})`, "g"))) {
        const v = [Number(m[1]), Number(m[2])];
        if (!best || v[0] > best[0] || (v[0] === best[0] && v[1] > best[1])) best = v;
      }
      return best;
    };
    for (const [kind, key] of [["COMMERCIAL", act[1]], ["TFP", act[2]]]) {
      const have = (key.match(/^V(\d+)\.(\d+)-/) || []).slice(1).map(Number);
      const top = newest(kind);
      if (!top) fail(`contracts.js defines no ${kind} versions this check can find`);
      else if (have.length !== 2 || have[0] !== top[0] || have[1] !== top[1]) {
        fail(`ACTIVE_CONTRACTS.${kind.toLowerCase()} is ${key} but contracts.js defines V${top[0]}.${top[1]}-${kind} — a new version is not the active one until app.js says so`);
      }
    }
  }
  for (const f of ["admin.js", "app.js"]) {
    const t = f === "app.js" ? appText : readFileSync(f, "utf8");
    if (/openContractArchiveModal\(\s*['"]V\d/.test(t)) fail(`${f} opens a contract version by a hand-written number — the vault's cards come from the archive (vaultCardsHtml in admin.js)`);
    if (/V\d+\.\d+[A-Z /]*\((?:ACTIVE|ARCHIVED)\)/.test(t.replace(/\$\{[^}]*\}/g, ""))) fail(`${f} hand-writes an "(ACTIVE)" or "(ARCHIVED)" contract tag — the vault builds these from the archive`);
  }
}

// ── The private copy of books (v618): nothing readable may ever sit in private/ ─────────────────
// The repository is public. The portfolio builder writes a studio's moodboards and client books there
// ENCRYPTED, with a key made from a passphrase only the owner knows (see PRIV in book-builder.js). This stops a bug,
// a hand edit or an old tab from ever putting a book there as plain text: only a manifest of the known shape and files
// that are not text may be in the folder.
if (existsSync("private")) {
  for (const name of readdirSync("private")) {
    const path = `private/${name}`;
    if (name === "manifest.json") {
      let m = null; try { m = JSON.parse(readFileSync(path, "utf8")); } catch (e) { fail(`${path} is not JSON`); continue; }
      const keys = Object.keys(m || {}).sort().join();
      if (keys !== "at,box,iter,salt,v") fail(`${path} must hold only v, salt, iter, at and box (it holds: ${keys})`);
      else if (m.v !== 1 || typeof m.salt !== "string" || typeof m.box !== "string" || !Number.isInteger(m.iter) || m.iter < 100000) fail(`${path} is not a well-formed manifest`);
    } else if (/^[bp]-[A-Za-z0-9_-]+\.bin$/.test(name)) {
      const buf = readFileSync(path);
      if (buf.length < 29) fail(`${path} is too short to be an encrypted file`);
      // An encrypted file starts with a random 12-byte nonce. Text, JSON or a picture's data address never does.
      const head = buf.subarray(0, 24).toString("latin1");
      if (/^\s*[\[{"]/.test(head) || /^data:/i.test(head) || /^(?:\x89PNG|\xFF\xD8\xFF|GIF8|RIFF)/.test(head)) fail(`${path} looks like readable text or a picture, not an encrypted file`);
    } else fail(`${path}: only manifest.json and encrypted b-/p- .bin files belong in private/`);
  }
}

if (failed) process.exit(1);
console.log(`OK: ${shoots.length} albums, ids unique, all photo files present, format contract intact, cache-buster in sync.`);
