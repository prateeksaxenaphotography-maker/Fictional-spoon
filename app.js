/* ============================================================
   § HTTPS ONLY
   ============================================================ */
/* The site answered over plain http:// with no redirect (Sep 2026 audit, S3),
   so a booking form or the admin token screen could load unencrypted. The
   real fix is Cloudflare's "Always Use HTTPS" + HSTS, which redirect before
   any page is sent; this is the fallback for a visitor who still lands on
   http://, and it only acts on the real domain so local testing is untouched. */
if (location.protocol === "http:" && /(^|\.)nerdyphotographer\.in$/i.test(location.hostname)) {
  location.replace("https://" + location.host + location.pathname + location.search + location.hash);
}

/* ============================================================
   § BROWSER STORAGE SAFETY NET
   ============================================================ */
/* Safari's "Block All Cookies" and Chrome's "block all site data" make even
   READING localStorage throw a SecurityError. The site reads it very early
   (isAdmin, the theme, the loader's seen-flag), so that one throw used to
   abort the boot before the loader was dismissed and leave those visitors on
   a black screen with "STUDIO 000" forever (Sep 2026 audit). Swapping in an
   in-memory stand-in keeps everything working for the session; nothing is
   remembered after the tab closes, which is exactly what the visitor asked
   their browser for. */
(function installStorageSafetyNet() {
  const inMemory = () => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => { m.set(String(k), String(v)); },
      removeItem: (k) => { m.delete(String(k)); },
      clear: () => m.clear(),
      key: (i) => [...m.keys()][i] ?? null,
      get length() { return m.size; }
    };
  };
  ["localStorage", "sessionStorage"].forEach((name) => {
    let broken = false;
    try {
      const store = window[name];
      const probe = "__wps_probe__";
      store.setItem(probe, "1");
      store.removeItem(probe);
    } catch (e) { broken = true; }
    if (!broken) return;
    try {
      Object.defineProperty(window, name, { configurable: true, writable: true, value: inMemory() });
      window.__wpsStorageIsMemoryOnly = true;   // nothing survives a reload
    }
    catch (e) { console.warn(`${name} is blocked and could not be stood in for; some settings will not stick.`); }
  });
})();

/* ============================================================
   § CODE FINGERPRINTS
   ============================================================ */
/* Every discount and invite code used to sit in plain text in data.js, a
   public file: anyone could read SAANUJ (a ₹7,000 package for ₹0) or the
   "invitation only" test-shoot codes (Sep 2026 audit, B10). A publish now
   writes each code as a fingerprint — the first 20 hex characters of a
   SHA-256 — and a typed code is fingerprinted the same way to be checked.
   The studio's own devices keep the readable codes they were made with.
   This hides codes from anyone reading the file; it does not stop someone
   guessing a short, obvious code, which is why the form also says discounts
   are confirmed before invoicing. Synchronous on purpose: the quote is
   worked out on every keystroke. */
function sha256Hex(message) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const bytes = [];
  const s = unescape(encodeURIComponent(String(message)));
  for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
  const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const w = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
window.isCodeFingerprint = (v) => /^#[0-9a-f]{20}$/i.test(String(v || ""));
window.codeFingerprint = (code) => "#" + sha256Hex("nerdyphotographer.in|" + String(code || "").trim().toUpperCase()).slice(0, 20);
// A stored code (readable on the studio's own device, a fingerprint anywhere
// else) against what someone typed.
window.codeMatches = (stored, typed) => {
  const s = String(stored || "").trim().toUpperCase(), t = String(typed || "").trim().toUpperCase();
  if (!s || !t) return false;
  return s === t || (window.isCodeFingerprint(s) && s === window.codeFingerprint(t).toUpperCase());
};
window.codeForDisplay = (stored) => window.isCodeFingerprint(stored) ? "•••• (made on another device)" : stored;

/* ============================================================
   § EMAIL TO THE STUDIO, THROUGH TWO RELAYS AT ONCE
   ============================================================
   Every form on the site — a booking, the signed contract, a photo release,
   a testimonial, a portfolio PDF sale — reaches the studio's Gmail through
   free form-to-email relays (there is no server). Since Dec 2026 each message
   goes through BOTH at once, at the studio's request: a relay that says
   "sent" and delivers nothing cannot be caught by trying the other only on
   failure. With both working, the studio gets two emails for one message.

   - Web3Forms. Its free plan (250 a month) takes no file, no copy to a second
     address (_cc) and no automatic receipt (_autoresponse); its email names
     whatever it could not send.
   - FormSubmit, which carries all three. It has been down for everyone twice
     (Sep and Dec 2026).

   A message with a file goes to FormSubmit alone (`backup: false`); if that
   fails, the caller sends it again without the file, through both.

   `payload` is what FormSubmit is sent: a FormData (it may carry a file) or
   a plain object of fields. Each relay gets `wait` ms. Returns
   { ok, via, message }: ok if either one took it. */
window.sendStudioMail = async function(to, payload, { wait = 15000, backup = true } = {}) {
  const entries = payload instanceof FormData ? [...payload.entries()] : Object.entries(payload || {});
  const key = window.STUDIO_CONFIG && window.STUDIO_CONFIG.web3formsKey;
  const needsFormSubmit = entries.some(([k, v]) => typeof v !== "string" || k === "_cc" || k === "_autoresponse");
  const timed = async (url, init) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), wait);
    try { return await fetch(url, { ...init, signal: stop.signal }); } finally { clearTimeout(timer); }
  };
  const why = (err) => (err && err.name === "AbortError" ? `no answer in ${Math.round(wait / 1000)}s` : ((err && err.message) || "unreachable"));

  // FormSubmit gets the message as it is: its copy to a client is this one.
  const viaFormSubmit = async () => {
    try {
      let init;
      if (payload instanceof FormData) {
        const fd = new FormData();
        entries.forEach(([k, v]) => (typeof v === "string" ? fd.append(k, v) : fd.append(k, v, v.name)));
        init = { method: "POST", headers: { Accept: "application/json" }, body: fd };
      } else {
        init = { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload || {}) };
      }
      const res = await timed(`https://formsubmit.co/ajax/${encodeURIComponent(to)}`, init);
      // FormSubmit answers 200 with success:"false" when it refuses, so the
      // body's flag is the only honest signal.
      const body = await res.json().catch(() => null);
      if (res.ok && body && (body.success === true || body.success === "true")) return { ok: true, message: "" };
      return { ok: false, message: (body && body.message) || res.statusText || `HTTP ${res.status}` };
    } catch (err) { return { ok: false, message: why(err) }; }
  };

  // Web3Forms, with FormSubmit's own fields put in its words; whatever it
  // cannot carry is named in the email instead of silently dropped.
  const viaWeb3Forms = async (note) => {
    if (!key) return { ok: false, message: "no Web3Forms key" };
    const out = { access_key: key, from_name: "nerdyphotographer.in website" };
    const missed = [];
    entries.forEach(([k, v]) => {
      if (typeof v !== "string") { missed.push(`the attached file (${(v && v.name) || "attachment"})`); return; }
      if (k === "_subject") out.subject = v;
      else if (k === "_replyto") out.replyto = v;
      else if (k === "_honey") out.botcheck = v;
      else if (k === "_cc") missed.push(`the copy to ${v}`);
      else if (k === "_autoresponse") missed.push("the automatic receipt to the client");
      else if (!k.startsWith("_")) out[k] = v;
    });
    if (note) out["Sent through"] = note;
    if (missed.length) out["Only FormSubmit can send"] = `${missed.join("; ")}. If its email did not reach you too, forward this one where needed.`;
    try {
      const res = await timed("https://api.web3forms.com/submit", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(out)
      });
      const body = await res.json().catch(() => null);
      if (body && body.success === true) return { ok: true, message: "" };
      return { ok: false, message: (body && body.message) || res.statusText || `HTTP ${res.status}` };
    } catch (err) { return { ok: false, message: why(err) }; }
  };

  // One relay only: a message with a file, or no Web3Forms key.
  if (!backup || !key) {
    const useWeb3 = !!key && !needsFormSubmit;
    const r = await (useWeb3 ? viaWeb3Forms("") : viaFormSubmit());
    return { ok: r.ok, via: r.ok ? (useWeb3 ? "web3forms" : "formsubmit") : "", message: r.message };
  }

  // Both at once. Neither throws, and both are waited for: the contract email
  // follows this one, and FormSubmit refuses two from one visitor together.
  const [w, f] = await Promise.all([
    viaWeb3Forms("Web3Forms. The same message also goes through FormSubmit, so two emails are one message, not two."),
    viaFormSubmit()
  ]);
  if (!w.ok) console.warn("Web3Forms did not take it:", w.message);
  if (!f.ok) console.warn("FormSubmit did not take it:", f.message);
  const via = [w.ok && "web3forms", f.ok && "formsubmit"].filter(Boolean).join("+");
  const message = [!w.ok && `Web3Forms: ${w.message}`, !f.ok && `FormSubmit: ${f.message}`].filter(Boolean).join("; ");
  return { ok: !!via, via, message };
};

/* ============================================================
   § UNIFIED MASTER ADMIN PROMO & INVITE CODES ENGINE
   ============================================================ */
// Empty on purpose: a readable list here would publish the codes in app.js
// instead of data.js (Sep 2026 audit, B10). Only reached if data.js failed.
const DEFAULT_PROMO_CODES = {};

window.adminDraftPromoCodes = null;
window.adminDraftInviteCodes = null;
// Which existing code the creator form is editing (null = creating new).
window._editingPromoKey = null;
window._editingInviteCode = null;
// --- PROMO CODE HANDLERS ---
/* Prices, codes, the portfolio-PDF switch and the display settings are kept
   on the studio's device until they are published — and every getter below
   read that local copy FIRST, on any browser. So a visitor could set "sales
   on" or a ₹1 price in their own storage and be offered it (Sep 2026 audit,
   P5). A local copy now counts only on a device that has signed in as the
   studio; everyone else gets the published settings. */
const studioDevice = () => { try { return localStorage.getItem("wps-admin-authorized") === "1"; } catch (e) { return false; } };
const studioLocal = (key) => (studioDevice() ? localStorage.getItem(key) : null);
window.studioLocal = studioLocal;

/* A studio device keeps its own copy of the codes, and the getters below
   read it first — so a second signed-in device carried on with the list it
   had saved days before after a new code was published from the first: the
   code worked for every client and was refused on the studio's own phone,
   and a Save & push live from the phone would have taken it off the site
   (Sep 29 2026: "why is a promo code/invite code made on a device not
   getting live on other device when testing"). When the site's copy is newer
   than this device's, and this device has no code changes of its own waiting
   to be published, the site's copy is taken — under this device's readable
   names where it knows them. With changes waiting, the device keeps its own
   and the code panel shows each code the two disagree on. */
function siteCodesIfNewer(field, storageKey) {
  try {
    const pubAt = Number(window.WPS_DATA && window.WPS_DATA.SETTINGS_AT && window.WPS_DATA.SETTINGS_AT[field]) || 0;
    if (!pubAt || pubAt <= settingStamp(storageKey)) return null;
    if (localStorage.getItem("wps_codes_unpublished") === "1") return null;
    const pub = window.WPS_DATA[field];
    return pub && typeof pub === "object" ? { pub, pubAt } : null;
  } catch (e) { return null; }
}
// Fingerprint -> the readable name this device knows it by.
function codeNamesHere(names) {
  const out = {};
  names.forEach((n) => { if (n && !window.isCodeFingerprint(n)) out[window.codeFingerprint(n).toLowerCase()] = String(n).trim().toUpperCase(); });
  return out;
}
function takeSiteCodes(storageKey, list, pubAt) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
    // The site's own date, not now: nothing here is waiting to be published.
    localStorage.setItem(`wps_at_${storageKey}`, String(pubAt));
  } catch (e) {}
}

window.getAdminPromoCodes = function() {
  if (window.adminDraftPromoCodes && typeof window.adminDraftPromoCodes === "object") {
    return window.adminDraftPromoCodes;
  }
  try {
    const saved = studioLocal("wps_custom_promo_codes");
    if (saved) {
      let codes = JSON.parse(saved);
      const site = siteCodesIfNewer("PROMO_CODES", "wps_custom_promo_codes");
      if (site && !Array.isArray(site.pub)) {
        const names = codeNamesHere(Object.keys(codes && typeof codes === "object" ? codes : {}));
        codes = Object.fromEntries(Object.entries(site.pub).map(([fp, v]) => [names[String(fp).toLowerCase()] || fp, v]));
        takeSiteCodes("wps_custom_promo_codes", codes, site.pubAt);
      }
      window.adminDraftPromoCodes = codes;
      return window.adminDraftPromoCodes;
    }
  } catch(e) {}
  // Published promo codes — see the note on INVITE_CODES in getAdminInviteCodes.
  try {
    const pub = window.WPS_DATA && window.WPS_DATA.PROMO_CODES;
    if (pub && typeof pub === "object" && Object.keys(pub).length > 0) {
      window.adminDraftPromoCodes = { ...pub };
      return window.adminDraftPromoCodes;
    }
  } catch(e) {}
  window.adminDraftPromoCodes = { ...DEFAULT_PROMO_CODES };
  return window.adminDraftPromoCodes;
};

// A promo code's discount on the home studio rental, kept separate from its
// package discount so a code can (say) take 20% off the package and only a
// flat ₹500 off the room, or knock the rental to ₹0 outright. Codes saved
// before this existed only ever carried the boolean freeHomeStudio — read
// here as {type:'free'} so an old code keeps behaving exactly as it did.
// A switch, not a delete: a code turned off keeps its wording and its
// settings and can be turned back on. Absent means on, so every code saved
// before this existed carries on working untouched.
window.promoCodeIsActive = function(entry) {
  return !!entry && entry.active !== false;
};

// A code can also carry the dates it works between: startDate and endDate, both
// optional, both "YYYY-MM-DD", both inclusive — a code ending on the 31st still
// works all day on the 31st. No startDate means it works straight away, and no
// endDate means it runs until the studio switches it off, which is what every
// code saved before this existed already does. Shared by promo and invite codes.
//
// The dates are the studio's, so "today" is read off the studio's calendar
// (India) rather than the visitor's: someone booking from abroad gets the same
// answer as someone in Noida, and the last day ends when it ends here.
window.cleanCodeDate = function(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
};

window.codeTodayKey = function(now) {
  const d = now || new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value;
    if (get("year") && get("month") && get("day")) return `${get("year")}-${get("month")}-${get("day")}`;
  } catch (e) {}
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

window.formatCodeDate = function(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  if (!m) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] || ""} ${m[1]}`;
};

// Where a code stands today: "off" (switched off, or not a code at all),
// "early" (its start date has not come), "ended" (its end date has passed) or
// "live". Only a live code does anything on the booking form.
window.codeStatus = function(entry, todayKey) {
  if (!entry) return "off";
  if (typeof entry !== "object") return "live";
  if (entry.active === false) return "off";
  const today = todayKey || window.codeTodayKey();
  const start = window.cleanCodeDate(entry.startDate);
  const end = window.cleanCodeDate(entry.endDate);
  if (start && today < start) return "early";
  if (end && today > end) return "ended";
  return "live";
};

// An expired code says so plainly and sends them to the studio (the owner,
// Oct 10 2026: "code has expired please connect with the studio"); the end date
// is no use to them, so it is no longer quoted.
// What to tell a client whose code is real but outside its dates. A code that
// is switched off says nothing here on purpose — it behaves as if it had never
// been created — but "not recognised" for a code that simply starts next week
// would send them back to the studio asking whether they were given a typo.
window.codeDatesReason = function(entry) {
  const st = window.codeStatus(entry);
  if (st === "early") return `starts working on ${window.formatCodeDate(entry.startDate)}`;
  if (st === "ended") return "has expired — please get in touch with the studio";
  return "";
};

/* Which SHOOT dates a code allows (v608). Separate from startDate/endDate, which
   say when the code itself can be typed in: shootFrom / shootTo say which days a
   client holding it may book. Both optional, both "YYYY-MM-DD", both days
   included; neither means any date, which is every code saved before this. A
   client with such a code sees the other days greyed out in the date picker and
   is told the window if a date outside it gets in anyway. The studio, signed
   in, is never held to it. */
window.codeShootWindow = function(entry) {
  if (!entry || typeof entry !== "object") return null;
  const from = window.cleanCodeDate(entry.shootFrom), to = window.cleanCodeDate(entry.shootTo);
  return from || to ? { from, to } : null;
};
window.shootDateAllowedBy = function(entry, dateKey) {
  const w = window.codeShootWindow(entry);
  if (!w) return true;
  return !((w.from && dateKey < w.from) || (w.to && dateKey > w.to));
};
window.shootWindowWords = function(entry) {
  const w = window.codeShootWindow(entry);
  if (!w) return "";
  if (w.from && w.to) return `between ${window.formatCodeDate(w.from)} and ${window.formatCodeDate(w.to)}`;
  return w.from ? `from ${window.formatCodeDate(w.from)} onwards` : `up to ${window.formatCodeDate(w.to)}`;
};
window.shootWindowMessage = function(entry) {
  const words = window.shootWindowWords(entry);
  return words ? `With this code you can book dates ${words}.` : "";
};
/* A place agreed by email (v613). A test shoot in a month the studio has filled
   is refused, and "send a request instead" ends with the studio and the client
   agreeing a date by email. This is how that date becomes a signed booking: the
   studio makes the client an invite code for the agreed date and switches on
   "Agreed by email" (allowFullMonth), and with that code the date can be booked
   although the month is full. It only ever applies INSIDE the code's shoot
   dates, so a switch with no date set does nothing. */
window.codeAllowsFullMonth = function(entry, dateKey) {
  return !!entry && typeof entry === "object" && entry.allowFullMonth === true && !!window.codeShootWindow(entry) && window.shootDateAllowedBy(entry, dateKey);
};

window.getPromoHomeStudioDiscount = function(entry) {
  if (!entry) return { type: "none" };
  if (entry.homeStudioDiscount && entry.homeStudioDiscount.type && entry.homeStudioDiscount.type !== "none") {
    return entry.homeStudioDiscount;
  }
  if (entry.freeHomeStudio) return { type: "free" };
  return { type: "none" };
};

// Applies that discount to one specific rental fee. The amount is capped at
// the fee itself so a flat ₹ code larger than the rental can never turn into
// a negative charge, and isFree covers both an explicit "free" type and a
// flat/pct value that happens to equal or exceed the fee.
window.applyPromoHomeStudioDiscount = function(entry, fee) {
  const hs = window.getPromoHomeStudioDiscount(entry);
  if (!(fee > 0) || hs.type === "none") return { amount: 0, isFree: false, label: "" };
  if (hs.type === "free") return { amount: fee, isFree: true, label: "FREE" };
  const rawVal = Number(hs.value) || 0;
  if (hs.type === "flat") {
    const amount = Math.max(0, Math.min(fee, Math.round(rawVal)));
    return { amount, isFree: amount >= fee, label: `FLAT ₹${rawVal.toLocaleString("en-IN")} OFF` };
  }
  if (hs.type === "pct") {
    const pct = Math.max(0, Math.min(100, rawVal));
    const amount = Math.round((fee * pct) / 100);
    return { amount, isFree: amount >= fee, label: `${pct}% OFF` };
  }
  // "fixed" says what the room costs with this code rather than what comes off
  // it. It is still returned as a discount — the gap between the standard rate
  // and that price — so every total, contract and email downstream keeps
  // working with no idea this option exists.
  //
  // The price can be ABOVE the standard rate, and then the "discount" is
  // negative and the rental goes up: the owner, Sep 29 2026, "rental can be
  // increased because i have given discount on shoot" — a code that takes
  // ₹7,000 off the package may ask ₹3,000 for the room. It used to be capped at
  // the standard rate, so the quote said ₹2,000 and nothing said why. Callers
  // that count savings take only a positive amount.
  // Below the standard rate the set price IS a home studio discount, and the
  // client is told how big as a percentage — 40% for ₹1,500 on a ₹2,500 room
  // (owner, Sep 29 2026: "if its lower than standard rate … show home studio
  // discount given and … the % discount"). Above it, no discount is claimed.
  if (hs.type === "fixed") {
    const price = Math.max(0, Math.round(rawVal));
    const pct = price < fee ? Math.max(1, Math.round(((fee - price) / fee) * 100)) : 0;
    return { amount: fee - price, isFree: price <= 0, pct, label: price <= 0 ? "FREE" : pct ? `${pct}% DISCOUNT` : `STUDIO ₹${price.toLocaleString("en-IN")}` };
  }
  return { amount: 0, isFree: false, label: "" };
};
// --- INVITE CODE HANDLERS ---
window.getAdminInviteCodes = function() {
  const normalize = (arr) => {
    const seen = new Set();
    const result = [];
    (arr || []).forEach(item => {
      let codeStr = typeof item === 'object' ? item.code : item;
      let descStr = typeof item === 'object' ? (item.desc || '') : 'Default Photographer Unlock Code';
      let locationStr = typeof item === 'object' ? (item.location || '') : '';
      // What the talent pays for the venue this code supplies. Only meaningful
      // alongside a locked location: the studio has chosen where the shoot
      // happens, so it also says what that costs. Blank means complimentary —
      // the common case — and a number bills exactly that, which covers a
      // rented space with a real cost as well as the home studio.
      // Codes with no locked venue leave the choice to the talent, so the
      // standard home studio rate governs there instead of this field.
      let venueCostVal = null;
      if (typeof item === 'object' && item.venueCost !== undefined && item.venueCost !== null && item.venueCost !== "") {
        const n = parseInt(item.venueCost, 10);
        if (!isNaN(n) && n >= 0) venueCostVal = n;
      }
      // Same shape as a promo code's home studio discount (none/flat/pct/free)
      // — carried through here so it survives a reload instead of being
      // silently dropped like any other field this normalizer does not know.
      const hsDiscount = (typeof item === 'object' && item.homeStudioDiscount && item.homeStudioDiscount.type && item.homeStudioDiscount.type !== "none")
        ? item.homeStudioDiscount
        : null;
      // The on/off switch and the dates it works between, in the same shape a
      // promo code uses (see codeStatus). Written only when they say something,
      // so a code with neither stays byte-for-byte what it was.
      const isOff = typeof item === 'object' && item.active === false;
      const startDate = typeof item === 'object' ? window.cleanCodeDate(item.startDate) : "";
      const endDate = typeof item === 'object' ? window.cleanCodeDate(item.endDate) : "";
      // Which shoot dates it allows (v608) — dropped here, it would vanish on reload.
      const shootFrom = typeof item === 'object' ? window.cleanCodeDate(item.shootFrom) : "";
      const shootTo = typeof item === 'object' ? window.cleanCodeDate(item.shootTo) : "";
      // A place agreed by email (v613): written only when on, and only means anything with shoot dates.
      const allowFullMonth = typeof item === 'object' && item.allowFullMonth === true && !!(shootFrom || shootTo);
      // This invite's own deliverables, in place of the test-shoot default (v588).
      const deliverables = typeof item === 'object' ? window.cleanDeliverables(item.deliverables) : "";
      // The session this invite fixes (full day, or one half) and the extra deliverables it gives free (Dec 2026).
      const session = typeof item === 'object' ? window.cleanInviteSession(item.session) : "";
      // Hours this invite includes, where they differ from the test-shoot setting (Dec 2026).
      const hours = typeof item === 'object' ? window.cleanTfpHours(item.hours) : 0;
      const freeExtras = typeof item === 'object' ? window.cleanFreeExtras(item.freeExtras) : [];
      if (codeStr && typeof codeStr === 'string' && !seen.has(codeStr.trim().toUpperCase())) {
        const cleanStr = codeStr.trim().toUpperCase();
        seen.add(cleanStr);
        result.push({
          code: cleanStr, desc: descStr, location: locationStr, venueCost: venueCostVal,
          ...(hsDiscount ? { homeStudioDiscount: hsDiscount } : {}),
          ...(isOff ? { active: false } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(shootFrom ? { shootFrom } : {}),
          ...(shootTo ? { shootTo } : {}),
          ...(allowFullMonth ? { allowFullMonth: true } : {}),
          ...(deliverables ? { deliverables } : {}),
          ...(session ? { session } : {}),
          ...(hours ? { hours } : {}),
          ...(freeExtras.length ? { freeExtras } : {})
        });
      }
    });
    return result;
  };

  if (window.adminDraftInviteCodes && Array.isArray(window.adminDraftInviteCodes)) {
    window.adminDraftInviteCodes = normalize(window.adminDraftInviteCodes);
    return window.adminDraftInviteCodes;
  }

  try {
    const saved = studioLocal("wps_custom_invite_codes");
    if (saved) {
      let parsed = JSON.parse(saved);
      const site = siteCodesIfNewer("INVITE_CODES", "wps_custom_invite_codes");
      if (site && Array.isArray(site.pub) && site.pub.length > 0) {
        const names = codeNamesHere((Array.isArray(parsed) ? parsed : []).map((c) => (c && typeof c === "object") ? c.code : c));
        parsed = site.pub.map((c) => (c && typeof c === "object" && c.code) ? { ...c, code: names[String(c.code).toLowerCase()] || c.code } : c);
        takeSiteCodes("wps_custom_invite_codes", parsed, site.pubAt);
      }
      if (Array.isArray(parsed) && parsed.length > 0) {
        window.adminDraftInviteCodes = normalize(parsed);
        return window.adminDraftInviteCodes;
      }
    }
  } catch(e) {}

  // Published codes: what a visitor's browser sees. Checked after this
  // device's own list so the studio's unsaved edits still win locally, and
  // before the built-ins so a code retired in the panel does not come back.
  try {
    const pub = window.WPS_DATA && window.WPS_DATA.INVITE_CODES;
    if (Array.isArray(pub) && pub.length > 0) {
      window.adminDraftInviteCodes = normalize(pub);
      return window.adminDraftInviteCodes;
    }
  } catch(e) {}

  // Empty for the same reason as DEFAULT_PROMO_CODES.
  const defaultList = [];

  window.adminDraftInviteCodes = normalize(defaultList);
  return window.adminDraftInviteCodes;
};

// The code a share link carries: the first one that works today. A link built
// from a code that is switched off or past its end date would open the form
// and unlock nothing. Falls back to the head of the list when none is live.
window.getAdminInviteCode = function() {
  const list = window.getAdminInviteCodes();
  const live = list.find((c) => window.codeStatus(c) === "live");
  return ((live || list[0] || {}).code) || "";
};

/* ============================================================
   § ADMIN NO-CODE DYNAMIC PACKAGE & PRICING MANAGEMENT ENGINE
   ============================================================ */
// Only ever reached when the published data.js could not be read. The ids
// match the published ones (they were pkg1…pkg5 against the real pkg_1…pkg_5,
// so every rule that filters by id quietly matched nothing offline), and the
// prices are NOT treated as quotable — see pricesArePublished(): a booking is
// taken without a quote rather than at a figure that may not be the studio's.
const DEFAULT_PACKAGES = [
  { id: "pkg_1", name: "Comp Card Starter", price: 7000, specs: "20 proofs + 2 retouched photos" },
  { id: "pkg_2", name: "Mini Portfolio", price: 10000, specs: "25 proofs + 3–5 retouched photos" },
  { id: "pkg_3", name: "Standard Editorial Portfolio", price: 25000, specs: "50 proofs + 8–12 retouched photos" },
  { id: "pkg_4", name: "Premium Brand Campaign", price: 50000, specs: "100 proofs + 15–25 retouched photos" },
  { id: "pkg_5", name: "High-End Full Day Production", price: 75000, specs: "Full proof gallery + 30+ retouched photos" }
];

/* Are the prices on screen the studio's own?

   The booking form quoted from the built-in list whenever data.js failed to
   load, and those figures had drifted from the published ones — a home studio
   at ₹3,000 against the real ₹2,000, a test-shoot rental at ₹3,000 against
   ₹4,000. Nothing said anything was wrong, so a wrong total could go into a
   contract email (Sep 2026 audit). When the answer here is false the form
   shows no figures at all and says why. */
function pricesArePublished() {
  try {
    const pub = window.WPS_DATA && window.WPS_DATA.PACKAGES;
    if (Array.isArray(pub) && pub.length) return true;
    // The studio's own device holds its prices locally, and is the one place
    // they are authoritative without a publish.
    return !!studioLocal("wps_custom_packages");
  } catch (e) { return false; }
}
window.pricesArePublished = pricesArePublished;

// Fixed rental added to a PAID booking when the client picks the home studio.
// Editable in the pricing panel and published with the rest of the rates, so
// the number a client is quoted is the number the studio set — the whole point
// of publishing PACKAGES rather than keeping rates on one device.
const DEFAULT_HOME_STUDIO_RATE = 3000;

// Where the home studio is, as contracts, quotes and the booking form name it.
// Only the area: the exact address of a private residence is shared on
// confirmation, never published.
// Campaign / production payment schedule, switched on the Calendar admin
// page and published with the calendar settings. "503020" is the original
// three-step split; "50301010" holds the last 20% back as two 10% steps —
// one when the clicks are finalised, one after they are delivered. The brief
// form shows whichever is set, and the enquiry email records the same one.
const PRODUCTION_SCHEDULES = {
  "503020": {
    label: "50 / 30 / 20",
    steps: [
      ["At booking", "50% advance retainer, plus the studio and lighting cost in full"],
      ["At wrap", "30%"],
      ["Before final delivery", "20%"]
    ],
    text: "50% advance + studio & lighting cost at booking · 30% at wrap · 20% before final delivery"
  },
  "50301010": {
    label: "50 / 30 / 10 / 10",
    steps: [
      ["At booking", "50% advance retainer, plus the studio and lighting cost in full"],
      ["At wrap", "30%"],
      ["On finalising the clicks", "10%"],
      ["After delivery of the clicks", "10%"]
    ],
    text: "50% advance + studio & lighting cost at booking · 30% at wrap · 10% on finalising the clicks · 10% after delivery of the clicks"
  }
};
// Package payment milestones, switched on the Calendar admin page. The legs
// split the package rate only — a studio rental is always due in full with
// the advance — and every place that quotes them (the flowchart, the quote
// card, the contract text, the terms sheet, the emails, the admin PDF) reads
// this table, so a schedule added here appears everywhere at once. The 50/50
// and 50/30/20 wording is the text those places carried before the table.
const PACKAGE_SCHEDULES = {
  "5050": {
    label: "50 / 50",
    legs: [50, 50],
    quoteSteps: ["Step 2 · 50% Wrap Balance (Prior to Deliverables)"],
    emailLegs: ["Balance {amt} at wrap, before any file is released"],
    short: "50% before the shoot · 50% before delivery",
    contract: "Standard 50/50 Milestones (50% Advance Retainer before the shoot day [moves to a new date if rescheduled at least 24 hours ahead, otherwise kept]; 50% Final Balance after the shoot, before the final files are sent)",
    sheet: "50% advance retainer before the shoot day (moves to a new date if rescheduled at least 24 hours ahead, otherwise kept), 50% balance after the shoot and before the final files are sent",
    release: "Deliverables are released only after the final milestone is cleared.",
    pdf: "Standard 50/50 Milestones (50% Advance Retainer before the shoot day; 50% Balance before the final files are sent)."
  },
  "503020": {
    label: "50 / 30 / 20",
    legs: [50, 30, 20],
    quoteSteps: ["Step 2 · 30% Review Milestone (After Shoot)", "Step 3 · 20% Final Deliverables"],
    emailLegs: ["Review milestone {amt} after the shoot", "Final release {amt} before download"],
    short: "50% before the shoot · 30% after it · 20% before the final files",
    contract: "3-Tier Campaign Milestones (50% Advance Retainer before shoot day start [non-refundable]; 30% Review Milestone after shoot before proofing gallery [non-refundable]; 20% Final Release prior to receiving any downloadable file)",
    sheet: "50% advance retainer before the shoot day (non-refundable), 30% review milestone after the shoot and before the proofing gallery (non-refundable), 20% final release before any downloadable file",
    release: "Deliverables are released only after the final milestone is cleared.",
    pdf: "3-Tier Milestones (50% Advance Retainer / 30% Proofing / 20% Final Deliverables)."
  },
  "50301010": {
    label: "50 / 30 / 10 / 10",
    legs: [50, 30, 10, 10],
    quoteSteps: ["Step 2 · 30% Review Milestone (After Shoot)", "Step 3 · 10% On Finalising the Clicks", "Step 4 · 10% After Delivery of the Clicks"],
    emailLegs: ["Review milestone {amt} after the shoot", "{amt} on finalising the clicks", "{amt} after delivery of the clicks"],
    short: "50% before the shoot · 30% at wrap · 10% on finalising the clicks · 10% after delivery",
    contract: "4-Tier Campaign Milestones (50% Advance Retainer before shoot day start [non-refundable]; 30% Review Milestone after shoot before proofing gallery [non-refundable]; 10% once the selection of clicks is finalised; 10% after delivery of the retouched clicks)",
    sheet: "50% advance retainer before the shoot day (non-refundable), 30% review milestone after the shoot and before the proofing gallery (non-refundable), 10% once the selection of clicks is finalised, 10% after the retouched clicks are delivered",
    release: "Retouched deliverables are released once the third milestone is cleared; the final 10% is due after delivery.",
    pdf: "4-Tier Milestones (50% Advance Retainer / 30% Proofing / 10% on finalising the clicks / 10% after delivery)."
  }
};
function getPackageScheduleKey() {
  const key = window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS && window.WPS_DATA.CALENDAR_SETTINGS.paymentScheduleType;
  return PACKAGE_SCHEDULES[key] ? key : "5050";
}
// The package portion split into the schedule's legs. The first leg also
// carries the studio rental, and the last leg absorbs rounding so the legs
// always add back up to the total exactly.
function splitPackageMilestones(packageNet, homeStudioFee, key) {
  const legs = (PACKAGE_SCHEDULES[key] || PACKAGE_SCHEDULES["5050"]).legs;
  // A discount larger than the package (a flat code that also covers the
  // rental) makes packageNet negative; that shortfall comes off the rental,
  // so step 1 can never be more than the whole total (Sep 2026 audit, B23).
  const shortfall = Math.min(0, Number(packageNet) || 0);
  homeStudioFee = Math.max(0, (Number(homeStudioFee) || 0) + shortfall);
  const net = Math.max(0, Number(packageNet) || 0);
  const amounts = legs.map((p) => Math.round(net * p / 100));
  amounts[amounts.length - 1] = Math.max(0, net - amounts.slice(0, -1).reduce((a, b) => a + b, 0));
  amounts[0] += Math.max(0, Number(homeStudioFee) || 0);
  return amounts;
}

function getProductionSchedule() {
  const key = window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS && window.WPS_DATA.CALENDAR_SETTINGS.productionScheduleType;
  const use = PRODUCTION_SCHEDULES[key] ? key : "503020";
  return { key: use, ...PRODUCTION_SCHEDULES[use] };
}

// The contract archive's own words for the studio. A contract someone signed
// keeps the place, the room limit and the finishing time it named, so these
// two never change: contracts.js is written in them, and old invite codes
// that lock "Home studio, Sector 46, Noida" are recognised by them.
const HOME_STUDIO_AREA = "Sector 46, Noida";
const HOME_STUDIO_NAME = `Home studio, ${HOME_STUDIO_AREA}`;

/* The studio as it is NOW — set on the Calendar page (Oct 2026, the owner:
   "in future i might change my home … eventually i will buy my small studio
   space … and then contracts should also reflect the same"). What it is (a
   home studio, or a studio space of the studio's own), its name, the area
   shown on the site, how many people the room holds counting the
   photographer, and the time sessions finish by. Kept on this device until
   published, then read by every visitor from data.js — the same path as the
   rental rates. Everything a client reads about the studio goes through
   studioText(), which turns the archive's words into these; with the
   settings as they were it changes nothing, letter for letter. */
const STUDIO_DEFAULTS = { kind: "home", name: "", area: HOME_STUDIO_AREA, capacity: 3, startBy: "", finishBy: "7:00 PM" };
const STUDIO_OWN_NAME = "nerdyphotographer.in studio";
/* More than one space (Dec 2026, the owner: "both locations can have different start and end timings or can have the
   same ... we can also add more spaces ... each location will have its own cost but that needs to be ticked to make it
   visible on booking page", and "i dont have a studio space so i dont want to make it live as of now").
   The first space is the studio exactly as it always was; the others are listed in `more`. An added space is CLOSED
   until the studio ticks it open: closed, it is kept for the studio and shown to no client. Its own cost only counts
   once ticked, and then it stands in for the studio fee at that space. */
const MAX_MORE_SPACES = 5;
const TIME12_RE = /^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/;
const cleanTime12 = (v) => { const t = String(v == null ? "" : v).trim().toUpperCase().replace(/\s*(AM|PM)$/, " $1").slice(0, 12); return TIME12_RE.test(t) ? t : ""; };
const cleanMoney = (v) => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 1000000 ? n : null; };
const studioStr = (v, max) => String(v == null ? "" : v).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const studioCap = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 2 && n <= 50 ? n : STUDIO_DEFAULTS.capacity; };
// One added space, cleaned; `seen` keeps the ids apart.
function cleanSpace(m, seen = new Set()) {
  if (!m || typeof m !== "object") return null;
  let id = String(m.id || "").replace(/[^a-z0-9]/gi, "").slice(0, 24);
  if (id.length < 3 || id === "main" || seen.has(id)) id = "s" + Math.random().toString(36).slice(2, 9);
  seen.add(id);
  return {
    id,
    kind: m.kind === "home" ? "home" : "own",
    name: studioStr(m.name, 60),
    area: studioStr(m.area, 80) || STUDIO_DEFAULTS.area,
    capacity: studioCap(m.capacity),
    sameHours: m.sameHours !== false,
    startBy: cleanTime12(m.startBy),
    finishBy: cleanTime12(m.finishBy) || STUDIO_DEFAULTS.finishBy,
    cost: cleanMoney(m.cost),
    costTfp: cleanMoney(m.costTfp),
    showCost: m.showCost === true,
    open: m.open === true
  };
}
function cleanStudio(s) {
  if (!s || typeof s !== "object") return null;
  const seen = new Set();
  return {
    kind: s.kind === "own" ? "own" : "home",
    name: studioStr(s.name, 60),
    area: studioStr(s.area, 80) || STUDIO_DEFAULTS.area,
    capacity: studioCap(s.capacity),
    startBy: cleanTime12(s.startBy),
    finishBy: cleanTime12(s.finishBy) || STUDIO_DEFAULTS.finishBy,
    more: (Array.isArray(s.more) ? s.more : []).slice(0, MAX_MORE_SPACES).map((m) => cleanSpace(m, seen)).filter(Boolean)
  };
}
/* Spaces the studio has added but not opened. They stay on this computer and are never published: nothing about a space
   that is not open reaches the live site. Opening one moves it into the studio's published list. */
function getStudioDrafts() {
  try {
    const list = JSON.parse(studioLocal("wps_studio_drafts") || "[]");
    const seen = new Set();
    return (Array.isArray(list) ? list : []).slice(0, MAX_MORE_SPACES).map((m) => cleanSpace(m, seen)).filter(Boolean).map((m) => ({ ...m, open: false }));
  } catch (e) { return []; }
}
window.getStudioDrafts = getStudioDrafts;
window.cleanSpace = cleanSpace;
window.MAX_MORE_SPACES = MAX_MORE_SPACES;
/* The studio as saved (the first space, with the others in `more`), before any one space is picked. */
function getStudioRoot() {
  try { const saved = cleanStudio(JSON.parse(studioLocal("wps_studio") || "null")); if (saved) return saved; } catch (e) {}
  return cleanStudio(window.WPS_DATA && window.WPS_DATA.STUDIO) || cleanStudio({ ...STUDIO_DEFAULTS });
}
// One added space as a studio of its own, the shape every studio reader expects.
function spaceAsStudio(sp, root) {
  return { kind: sp.kind, name: sp.name, area: sp.area, capacity: sp.capacity,
    startBy: sp.sameHours ? root.startBy : sp.startBy, finishBy: sp.sameHours ? root.finishBy : sp.finishBy,
    id: sp.id, cost: sp.cost, costTfp: sp.costTfp, showCost: sp.showCost, open: sp.open, sameHours: sp.sameHours, more: [] };
}
// The spaces a client may pick: the first space always, an added one only once it is open and named.
function openStudioSpaces(root = getStudioRoot()) {
  return [{ ...root, id: "main", more: [] }, ...root.more.filter((m) => m.open && m.name).map((m) => spaceAsStudio(m, root))];
}
/* The space the booking page is booking at, when the client has picked one; otherwise the first, which is the studio as
   every page has always known it. Only the booking page sets it, and only to a space that is open. */
function getStudio() {
  const root = getStudioRoot(), id = window.__bookingSpaceId;
  if (id && id !== "main") { const sp = root.more.find((m) => m.id === id && m.open && m.name); if (sp) return spaceAsStudio(sp, root); }
  return root;
}
// "Home studio" / "nerdyphotographer.in studio", or the name the studio gave it.
const studioName = (st = getStudio()) => st.name || (st.kind === "own" ? STUDIO_OWN_NAME : "Home studio");
// "Home studio, Sector 46, Noida": how the venue is named on the booking page.
const studioLabel = (st = getStudio()) => `${studioName(st)}, ${st.area}`;
const studioIsArchive = (st = getStudio()) => st.kind === "home" && st.area === HOME_STUDIO_AREA && st.capacity === 3 && st.finishBy === "7:00 PM" && !st.startBy;
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/* The archive's words about the home studio, said of the studio as it is now:
   its area, room limit and finishing time, and — for a studio space of its
   own — its name in place of "home studio", with the lines that only a
   private residence needs (whose home it is, the address held back until a
   booking is confirmed) left out. Only for text a client reads: never for a
   stored value, and never for a contract opened as the one someone agreed to. */
function studioText(text, st = getStudio()) {
  let t = String(text == null ? "" : text);
  if (!t || studioIsArchive(st)) return t;
  const n = st.capacity, word = NUMBER_WORDS[n] || String(n);
  if (st.kind === "own") {
    const nm = studioName(st);
    t = t
      // whose home it is, and the address a home keeps back
      .replace(/<strong>Home studio sessions<\/strong> take place at the photographer['’]s private residence:/g, `<strong>Sessions at the ${nm}</strong>:`)
      .replace(/at the photographer['’]s private residence/g, `at the ${nm} in ${HOME_STUDIO_AREA}`)
      .replace(/;? ?the full address is shared on booking confirmation;?/g, (m) => (m.endsWith(";") && m.startsWith(";") ? ";" : ""))
      .replace(/,? and the full address is shared once (?:your|the) booking is confirmed/g, "")
      .replace(/ ?The full address is shared on booking confirmation\./g, "")
      // the place itself
      .replace(/the (?:photographer|Studio|studio)['’]s home studio/g, `the ${nm}`)
      .replace(/Home [Ss]tudio [Rr]ental/g, `${nm} rental`)
      .replace(/HOME STUDIO/g, "STUDIO").replace(/Home [Ss]tudio/g, "Studio")
      .replace(/home studio/g, nm);
  }
  return t
    .split(HOME_STUDIO_AREA).join(st.area)
    .replace(/maximum of 3 people/g, `maximum of ${n} people`)
    .replace(/capped at 3 people in total, and that 3 counts/g, `capped at ${n} people in total, and that ${n} counts`)
    .replace(/capped at 3 people/g, `capped at ${n} people`)
    .replace(/\bthree people\b/g, `${word} people`)
    .replace(/7:00 PM/g, st.finishBy)
    // The earliest a session may begin, said where the clause already speaks of the latest it may end.
    .replace(/(and by (?:<strong>)?[0-9:]+ [AP]M(?:<\/strong>)? at the [^.<]*\.)( Notifying a delay)/, (m, a, b) => st.startBy ? `${a} Sessions there begin no earlier than ${st.startBy}.${b}` : m);
}
// Whether a venue as written (an invite's locked location) is the studio: its
// name now, or the archive's "home studio" wording an older invite carries.
function isStudioVenue(v, st = getStudio()) {
  const t = String(v || "").trim().toLowerCase();
  if (!t) return false;
  if (t === HOME_STUDIO_NAME.toLowerCase() || t === studioLabel(st).toLowerCase() || /home studio/.test(t) || (st.kind === "own" && t.includes(studioName(st).toLowerCase()))) return true;
  return openStudioSpaces().some((sp) => t === studioLabel(sp).toLowerCase());
}
// "9:00 AM – 7:00 PM", or "by 7:00 PM" when no earliest time is set.
const studioHoursWords = (st = getStudio()) => st.startBy ? `${st.startBy} – ${st.finishBy}` : `finish by ${st.finishBy}`;
// Minutes after midnight of "9:00 AM", or null.
const time12Minutes = (v) => { const m = String(v || "").match(/^(\d{1,2}):(\d{2}) (AM|PM)$/); if (!m) return null; return (Number(m[1]) % 12) * 60 + Number(m[2]) + (m[3] === "PM" ? 720 : 0); };
/* A space's own cost, when the studio has ticked it to count: it stands in for the studio fee at that space. A test shoot
   has its own figure and, left blank, follows the one for paid shoots. The first space has none: its fee is the one
   set under Prices (and on each package). */
function spaceOwnCost(st = getStudio(), forTestShoot = false) {
  if (!st || !st.id || st.id === "main" || !st.showCost) return null;
  const n = forTestShoot && st.costTfp !== null && st.costTfp !== undefined ? st.costTfp : st.cost;
  return n === null || n === undefined ? null : n;
}
window.studioHoursWords = studioHoursWords;
window.time12Minutes = time12Minutes;
window.spaceOwnCost = spaceOwnCost;
window.openStudioSpaces = openStudioSpaces;
window.getStudioRoot = getStudioRoot;
window.setBookingSpace = (id) => { window.__bookingSpaceId = id && id !== "main" ? String(id) : ""; };
window.isStudioVenue = isStudioVenue;
window.getStudio = getStudio;
window.cleanStudio = cleanStudio;
window.studioName = studioName;
window.studioLabel = studioLabel;
window.studioText = studioText;
window.STUDIO_DEFAULTS = STUDIO_DEFAULTS;

// forTestShoot picks the collaboration rate. A test shoot brings no shoot fee
// with it, so the studio may want to hand the space over cheaper than a paid
// client pays for the same room. Left blank it simply follows the paid rate,
// which is what every booking did before the two rates were split.
function getHomeStudioRate(forTestShoot) {
  const readRate = (localKey, publishedKey) => {
    try {
      const saved = studioLocal(localKey);
      // "same": the studio gave up the separate figure here — skip the older published one and follow the paid rate.
      if (saved === "same") return null;
      if (saved !== null && saved !== "") {
        const n = parseInt(saved, 10);
        // 0 is a real value — it switches the charge off — so only a genuinely
        // unparseable or negative entry falls through to the published rate.
        if (!isNaN(n) && n >= 0) return n;
      }
    } catch(e) {}
    try {
      const pub = window.WPS_DATA && window.WPS_DATA[publishedKey];
      if (typeof pub === "number" && !isNaN(pub) && pub >= 0) return pub;
    } catch(e) {}
    return null;
  };

  if (forTestShoot) {
    const tfpRate = readRate("wps_home_studio_rate_tfp", "HOME_STUDIO_RATE_TFP");
    if (tfpRate !== null) return tfpRate;
    // No separate collaboration rate set — fall through to the paid one.
  }
  const paidRate = readRate("wps_home_studio_rate", "HOME_STUDIO_RATE");
  return paidRate !== null ? paidRate : DEFAULT_HOME_STUDIO_RATE;
}
window.getHomeStudioRate = getHomeStudioRate;

/* A package's own studio fee (v624, the owner: "in each package I should be able to configure an independent fee for home
   studio or studio in future"). It is what a client pays to use the studio (the home studio today, a studio of its own
   later) WITH THAT PACKAGE. Blank follows the standard rate above (the "Paid shoots" box); a number replaces it; 0 means
   the studio comes with the package. A test shoot has its own rate and has no package fee. The fee lives on the package,
   so it follows the package when it is renamed, reordered or published. */
window.packageStudioFee = function(pkg) {
  const n = pkg && pkg.studioFee;
  if (n === null || n === undefined || n === "") return null;
  const v = Number(n);
  return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
};
window.getHomeStudioRateFor = function(pkg, forTestShoot) {
  if (!forTestShoot) { const own = window.packageStudioFee(pkg); if (own !== null) return own; }
  const spaceCost = spaceOwnCost(getStudio(), forTestShoot);
  if (spaceCost !== null) return spaceCost;
  return getHomeStudioRate(forTestShoot);
};
// The package a booking form's "Budget / package" box has chosen, by the exact option it wrote, then by name.
window.packageOfBudget = function(value) {
  const v = String(value || "");
  const all = (typeof getAdminPackages === "function" ? getAdminPackages() : []) || [];
  return all.find((p) => v === `₹${Number(p.price).toLocaleString("en-IN")} (${p.name})`) || all.find((p) => v.includes(p.name)) || null;
};

// Model portfolio PDF: whether clients can buy the one- or two-page PDF they
// build from a model's pose-tagged photos, what it costs, and the UPI ID that
// receives it. Published with the other rates, because visitors can only read
// data.js. Off until the studio switches it on: no client sees the buy button
// and Model Portfolio stays out of the menu. A price of 0 makes it free.
const DEFAULT_PORTFOLIO_PDF = { enabled: false, price: 50, upiId: "" };

/* How every line of the portfolio PDF is set. Each entry is one line the
   studio can point at on the page, so the editor can name it in their words
   rather than in the code's.

   Only the four families the site already loads are offered. Adding another
   would put a whole new font on every visitor's first paint — the opposite of
   the work that took the site from six families to four — and the PDF is drawn
   on a canvas, which can only use a font the page has already loaded.

   The model's name has no size here on purpose: it is fitted to the width it
   has to fill, so a fixed size would either overflow the page or leave a gap.
   Family, weight and colour still apply to it. */
const PDF_TYPE_FAMILIES = {
  display: { label: "Archivo (headings)", stack: "Archivo, Inter, 'Helvetica Neue', Arial, sans-serif" },
  sans: { label: "Inter (plain text)", stack: "Inter, 'Helvetica Neue', Arial, sans-serif" },
  mono: { label: "IBM Plex Mono (labels)", stack: "'IBM Plex Mono', monospace" },
  serif: { label: "Fraunces (serif)", stack: "Fraunces, Georgia, serif" }
};
const PDF_TYPE_ROLES = [
  { key: "name", label: "The model's name", note: "Size is fitted to the page", sized: false, family: "display", weight: 800, color: "#000000" },
  { key: "role", label: "What they are cast for", note: "The line under the name", sized: true, adaptive: true, family: "mono", size: 2.0, weight: 600, color: "auto" },
  { key: "statLabel", label: "Stat headings", note: "HEIGHT, CHEST, WAIST…", sized: true, aligns: true, align: "left", family: "mono", size: 2.0, weight: 600, color: "#8a8782" },
  { key: "statValue", label: "The stats themselves", note: "5'9, 38-40, 30…", sized: true, aligns: true, align: "left", family: "sans", size: 3.3, weight: 600, color: "#000000" },
  { key: "header", label: "The line along the top", note: "MODEL PORTFOLIO · UPDATED…", sized: true, adaptive: true, family: "mono", size: 2.3, weight: 600, color: "auto" },
  { key: "brand", label: "Your name on the page", note: "In the header and the credit", sized: true, adaptive: true, family: "mono", size: 2.3, weight: 700, color: "auto" },
  /* Ink, not white. The tag is drawn ON a near-opaque white chip (drawPdfSlot
     paints rgba(255,255,255,0.9) and then writes the label over it), so white
     here put white words on a white ground and the pose tags were invisible on
     every portfolio PDF ever built — the chips printed as pale empty
     rectangles. The drawing code always meant this to be dark: it passes
     "#111" as its fallback. That fallback could never fire, because
     cleanPdfType always returns a COMPLETE settings object seeded from this
     list, so pdfType always found a colour here and never used its own.
     Changing this does not repair a PDF built from an already-published
     setting — a saved "#ffffff" still wins over this default — it stops a
     fresh install being born broken. */
  { key: "photoTag", label: "Labels on the photos", note: "FRONT, LEFT PROFILE, CLOSE-UP", sized: true, fills: true, fill: "auto", family: "mono", size: 2.0, weight: 600, color: "#111111" },
  { key: "note", label: "The booking note", note: "“To book this talent…”", sized: true, family: "sans", size: 2.1, weight: 400, color: "#8a8782" },
  { key: "footer", label: "The book-a-shoot line", sized: true, family: "mono", size: 2.2, weight: 700, color: "#000000" },
  { key: "fine", label: "The small print", sized: true, family: "sans", size: 1.9, weight: 400, color: "#9a9791" }
];
const PDF_TYPE_WEIGHTS = [400, 500, 600, 700, 800];
// A rule drawn just inside the edge of every page. Off by default: the pages
// are designed to run to the paper, and a frame is a choice, not a fix.
const DEFAULT_PDF_BORDER = { on: false, width: 0.5, inset: 6, color: "#141416" };
const cleanPdfBorder = (o) => {
  const b = { ...DEFAULT_PDF_BORDER };
  if (!o || typeof o !== "object") return b;
  b.on = o.on === true;
  const w = Number(o.width), i = Number(o.inset);
  // Millimetres. A hairline under 0.1 does not print; past 4 it is a band.
  if (Number.isFinite(w) && w >= 0.1 && w <= 4) b.width = Math.round(w * 10) / 10;
  // Far enough in to clear nothing, close enough not to crowd the content.
  if (Number.isFinite(i) && i >= 0 && i <= 20) b.inset = Math.round(i * 10) / 10;
  if (typeof o.color === "string" && HEX_RE.test(o.color.trim())) b.color = o.color.trim().toLowerCase();
  // The thin line round each photograph: on unless the studio turned it off.
  if (o.photoLines === false) b.photoLines = false;
  return b;
};
window.DEFAULT_PDF_BORDER = DEFAULT_PDF_BORDER;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const defaultPdfType = () => {
  const out = {};
  for (const r of PDF_TYPE_ROLES) {
    out[r.key] = { family: r.family, weight: r.weight, color: r.color };
    if (r.sized) out[r.key].size = r.size;
  }
  return out;
};
// Anything unrecognised falls back to the built-in value rather than reaching
// the drawing code, where a bad number means text off the edge of the page.
const cleanPdfType = (o) => {
  const base = defaultPdfType();
  if (!o || typeof o !== "object") return base;
  for (const r of PDF_TYPE_ROLES) {
    const got = o[r.key];
    if (!got || typeof got !== "object") continue;
    const t = base[r.key];
    if (PDF_TYPE_FAMILIES[got.family]) t.family = got.family;
    if (PDF_TYPE_WEIGHTS.includes(Number(got.weight))) t.weight = Number(got.weight);
    if (typeof got.color === "string") {
      const c = got.color.trim().toLowerCase();
      if (HEX_RE.test(c)) t.color = c;
      else if (c === "auto" && r.adaptive) t.color = "auto";
    }
    /* A stat heading and its value each line up inside their own cell —
       left under left, or both centred, or both to the right. Separate from
       where the whole ROW sits on the page (detailsAlign), which moves the
       block rather than the words inside it. */
    if (r.aligns && ["left", "centre", "right"].includes(String(got.align || "").toLowerCase())) {
      t.align = String(got.align).toLowerCase();
    }
    /* The chip a pose label sits on. "auto" is the old behaviour — a pale
       panel when the label is over a photograph, and only when the type would
       otherwise be unreadable. "none" leaves the words on the picture itself,
       which the studio asked for. Anything else is a colour they chose. */
    if (r.fills && typeof got.fill === "string") {
      const f = got.fill.trim().toLowerCase();
      if (f === "auto" || f === "none" || HEX_RE.test(f)) t.fill = f;
    }
    if (r.sized) {
      const n = Number(got.size);
      // Millimetres on an A4 page: under 1 is unreadable, over 20 cannot fit.
      if (Number.isFinite(n) && n >= 1 && n <= 20) t.size = Math.round(n * 10) / 10;
    }
  }
  return base;
};
window.PDF_TYPE_FAMILIES = PDF_TYPE_FAMILIES;
window.PDF_TYPE_ROLES = PDF_TYPE_ROLES;
window.PDF_TYPE_WEIGHTS = PDF_TYPE_WEIGHTS;
window.defaultPdfType = defaultPdfType;
// name@handle, as UPI apps take it. CI holds the published value to the same
// pattern (.github/scripts/validate-data.mjs).
const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/;
function getPortfolioPdfSettings() {
  const clean = (o) => {
    if (!o || typeof o !== "object") return null;
    const price = Number(o.price);
    const upiId = typeof o.upiId === "string" ? o.upiId.trim() : "";
    return {
      enabled: o.enabled === true,
      price: Number.isInteger(price) && price >= 0 ? price : DEFAULT_PORTFOLIO_PDF.price,
      upiId: UPI_ID_RE.test(upiId) ? upiId : "",
      type: cleanPdfType(o.type),
      border: cleanPdfBorder(o.border)
    };
  };
  try {
    const saved = clean(JSON.parse(studioLocal("wps_portfolio_pdf") || "null"));
    if (saved) return saved;
  } catch(e) {}
  return clean(window.WPS_DATA && window.WPS_DATA.PORTFOLIO_PDF) || { ...DEFAULT_PORTFOLIO_PDF };
}
window.getPortfolioPdfSettings = getPortfolioPdfSettings;
window.stampPortfolioPdfSetting = () => stampSetting("wps_portfolio_pdf");

/* Which device last changed a setting. Prices, invite and promo codes, the
   portfolio-PDF settings and the studio rates are NOT merged at publish time
   the way albums and books are: whatever the publishing device holds wins. So
   a price edited on the phone was silently restored to the laptop's older copy
   the next time the laptop published anything (Sep 2026 audit). Every local
   save stamps the key; the stamps are published alongside the values, and the
   publish keeps whichever side is newer. */
const SETTINGS_KEYS = {
  PACKAGES: "wps_custom_packages",
  TFP_PACKAGE: "wps_tfp_package",
  INVITE_CODES: "wps_custom_invite_codes",
  PROMO_CODES: "wps_custom_promo_codes",
  PORTFOLIO_PDF: "wps_portfolio_pdf",
  HOME_STUDIO_RATE: "wps_home_studio_rate",
  HOME_STUDIO_RATE_TFP: "wps_home_studio_rate_tfp",
  MEASURE_UNITS: "wps_measure_units",
  HOME_SLIDESHOW: "wps_home_slideshow",
  BOOK_PICTURES: "wps_book_pictures",
  STUDIO: "wps_studio"
};
/* Seconds each home-page photo stays up (the owner, Sep 2026: 5 by default,
   set on the Calendar page). Published as { seconds } for the same reason
   MEASURE_UNITS is an object. */
function getHomeSlideSeconds() {
  const ok = (n) => Number.isFinite(n) && n >= 3 && n <= 30;
  try {
    const saved = JSON.parse(studioLocal("wps_home_slideshow") || "null");
    if (saved && ok(Number(saved.seconds))) return Number(saved.seconds);
  } catch (e) {}
  const pub = window.WPS_DATA && window.WPS_DATA.HOME_SLIDESHOW;
  return pub && ok(Number(pub.seconds)) ? Number(pub.seconds) : 5;
}
window.getHomeSlideSeconds = getHomeSlideSeconds;
/* The pictures beside the booking form: one for the models and portfolio side, one for campaigns, or one for both
   (the owner, Nov 2026). Published as { same, models, campaigns }: photo ids, "none" for no picture, "" for the
   starting choice below. With "same" ticked both sides use the campaigns one. */
const BOOK_PICTURE_DEFAULTS = { models: "mtrcnsbj428ce3-1", campaigns: "mu1bk493tm3duj-15" };
window.BOOK_PICTURE_DEFAULTS = BOOK_PICTURE_DEFAULTS;
function getBookPictures() {
  const clean = (o) => (o && typeof o === "object" && !Array.isArray(o))
    ? { same: o.same === true, models: typeof o.models === "string" ? o.models : "", campaigns: typeof o.campaigns === "string" ? o.campaigns : "" }
    : null;
  try {
    const saved = clean(JSON.parse(studioLocal("wps_book_pictures") || "null"));
    if (saved) return saved;
  } catch (e) {}
  return clean(window.WPS_DATA && window.WPS_DATA.BOOK_PICTURES) || { same: false, models: "", campaigns: "" };
}
window.getBookPictures = getBookPictures;
/* What the booking page offers for "Desired Project Type", for the length of the session and for extra deliverables, and
   what the studio has changed (the owner, Dec 2026: "customize desired project type, session duration — full and half
   day — and deliverables", and the price should follow). Published inside CALENDAR_SETTINGS.bookingOptions, the same
   place and the same newer-stamp-wins merge as the monthly test-shoot limits, so it saves, publishes and merges with
   the rest of the calendar and needs no plumbing of its own.

   Only the CHANGES are stored. With nothing stored every list is exactly what the form had before and no price moves:
     types:    { hidden: [value], labels: { value: "new wording" }, custom: ["a type of the studio's own"] }
     sessions: { adjust: { full: ±₹, halfAm: ±₹, halfPm: ±₹ }, hidden: [key] }   (added to a PAID booking's package rate)
     addons:   [{ id, label, price, each }]   (extra deliverables a client may tick, added to the package, paid bookings
                                          only; where `each` is true it is a rate, charged after the shoot, not a tick)
     at:       ms   (when it was last changed, for the merge) */
const BKOPT_TYPES = [
  ["Model Portfolio / Comp Card", "Model portfolio / comp card"],
  ["Fashion Editorial", "Fashion Editorial"],
  ["Fitness & Athletic", "Fitness & Athletic"],
  ["Sports Action", "Sports Action"],
  ["Designer / Stylist / Make-up Portfolio", "Designer, stylist or make-up portfolio"],
  ["Creative Shoot", "Creative or conceptual shoot"],
  ["Commercial Campaign", "Commercial Campaign"],
  ["Selective Collaboration (TFP)", "SELECTIVE COLLABORATION / TFP (Portfolio Collab)"],
  ["Other", "Other Focus Area"]
];
// The form's own logic keys off these two (a test shoot has its own rules; "Other" asks for a description), so the
// studio can reword them but never take them away.
const BKOPT_LOCKED_TYPES = ["Selective Collaboration (TFP)", "Other"];
// The three time windows the form's collaboration limits and defaults are written around, so their times stay fixed:
// the studio chooses whether each is offered and what it adds to, or takes off, a paid booking.
const BKOPT_SESSIONS = [
  { key: "full", value: "Full Day (10:30 AM – 6:30 PM)", label: "Full Day Shoot (10:30 AM – 6:30 PM · 8 Hours)", name: "Full day" },
  { key: "halfAm", value: "Half Day Morning (10:30 AM – 2:30 PM)", label: "Half Day Morning (10:30 AM – 2:30 PM · 4 Hours)", name: "Half day, morning" },
  { key: "halfPm", value: "Half Day Afternoon (1:30 PM – 5:30 PM)", label: "Half Day Afternoon (1:30 PM – 5:30 PM · 4 Hours)", name: "Half day, afternoon" }
];
const BKOPT_LIMITS = { custom: 12, typeLabel: 60, addons: 12, addonLabel: 80, money: 1000000 };
// An extra is ticked at booking, or (`each`) charged for each one and chosen after the shoot: nobody can say how many
// photos they will want before seeing them, so the booking page only states the rate. Where the studio never said, an
// "extra photos" wording with no number of its own ("10 more photos" is a bundle) is taken to mean each.
function bkoptEachByWording(label) {
  return /\b(extra|additional)\b/i.test(label) && /\b(photos?|photographs?|images?|pictures?)\b/i.test(label) && !/\d/.test(label);
}
window.addonUnit = (label) => (/\b(photos?|photographs?|images?|pictures?)\b/i.test(label) ? "per photo" : "each");
// What a code gives free of an extra charged for each one is a single one of them.
window.addonFreeName = (a) => (a.each ? `${a.label} × 1` : a.label);
// Whatever is in storage, or in a published file, only ever comes out in this shape.
function bkoptClean(o) {
  const src = o && typeof o === "object" && !Array.isArray(o) ? o : {};
  const L = BKOPT_LIMITS;
  const text = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
  const known = new Set(BKOPT_TYPES.map(([v]) => v));
  const typ = src.types && typeof src.types === "object" && !Array.isArray(src.types) ? src.types : {};
  const hidden = (Array.isArray(typ.hidden) ? typ.hidden : []).filter((v, i, a) => known.has(v) && !BKOPT_LOCKED_TYPES.includes(v) && a.indexOf(v) === i);
  const labels = {};
  if (typ.labels && typeof typ.labels === "object") Object.entries(typ.labels).forEach(([v, l]) => { const t = text(l, L.typeLabel); if (known.has(v) && t) labels[v] = t; });
  const taken = new Set(BKOPT_TYPES.flatMap(([v, l]) => [v.toLowerCase(), l.toLowerCase()]));
  const custom = [];
  (Array.isArray(typ.custom) ? typ.custom : []).forEach((c) => {
    const t = text(c, L.typeLabel);
    if (t && !taken.has(t.toLowerCase()) && custom.length < L.custom) { taken.add(t.toLowerCase()); custom.push(t); }
  });
  const ses = src.sessions && typeof src.sessions === "object" && !Array.isArray(src.sessions) ? src.sessions : {};
  const adjust = {};
  BKOPT_SESSIONS.forEach((s) => {
    const n = Math.round(Number(ses.adjust && ses.adjust[s.key]));
    if (Number.isFinite(n) && n !== 0) adjust[s.key] = Math.max(-L.money, Math.min(L.money, n));
  });
  const offHours = (Array.isArray(ses.hidden) ? ses.hidden : []).filter((k, i, a) => BKOPT_SESSIONS.some((s) => s.key === k) && a.indexOf(k) === i);
  const addons = [], ids = new Set();
  (Array.isArray(src.addons) ? src.addons : []).forEach((a) => {
    if (!a || typeof a !== "object" || addons.length >= L.addons) return;
    const label = text(a.label, L.addonLabel), price = Math.round(Number(a.price));
    if (!label || !Number.isFinite(price) || price <= 0 || price > L.money) return;
    let id = /^[a-z0-9]{3,24}$/i.test(String(a.id || "")) ? String(a.id) : "";
    if (!id || ids.has(id)) { id = "x" + Date.now().toString(36) + addons.length; while (ids.has(id)) id += "x"; }
    ids.add(id);
    addons.push({ id, label, price, each: typeof a.each === "boolean" ? a.each : bkoptEachByWording(label) });
  });
  return { types: { hidden, labels, custom }, sessions: { adjust, hidden: offHours }, addons, at: Number(src.at) > 0 ? Number(src.at) : 0 };
}
function bkoptGet() {
  const cs = window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS;
  return bkoptClean(cs && cs.bookingOptions);
}
// "+₹2,000" / "−₹1,000": a change to a price, said with its sign.
function bkoptMoney(n) {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? "−" : "+"}₹${Math.abs(v).toLocaleString("en-IN")}`;
}
// The project types a client is offered, in the order they see them: the standard ones, the studio's own, then the two
// the form's logic needs last. [{ value, label }]
function bkoptTypeList(opts) {
  const o = opts || bkoptGet();
  const label = (v, d) => o.types.labels[v] || d;
  const normal = BKOPT_TYPES.filter(([v]) => !BKOPT_LOCKED_TYPES.includes(v) && !o.types.hidden.includes(v)).map(([v, d]) => ({ value: v, label: label(v, d) }));
  const own = o.types.custom.map((c) => ({ value: c, label: c }));
  const locked = BKOPT_TYPES.filter(([v]) => BKOPT_LOCKED_TYPES.includes(v)).map(([v, d]) => ({ value: v, label: label(v, d) }));
  return [...normal, ...own, ...locked];
}
// The session lengths on offer, each with what it adds to a paid booking. A price change shows in the label so the
// client sees it before they pick.
function bkoptSessionList(opts) {
  const o = opts || bkoptGet();
  return BKOPT_SESSIONS.filter((s) => !o.sessions.hidden.includes(s.key)).map((s) => {
    const adjust = o.sessions.adjust[s.key] || 0;
    return { ...s, adjust, text: adjust ? `${s.label} · ${bkoptMoney(adjust)}` : s.label };
  });
}
window.BKOPT_TYPES = BKOPT_TYPES;
window.BKOPT_LOCKED_TYPES = BKOPT_LOCKED_TYPES;
window.BKOPT_SESSIONS = BKOPT_SESSIONS;
window.BKOPT_LIMITS = BKOPT_LIMITS;
window.bkoptClean = bkoptClean;
window.bkoptGet = bkoptGet;
window.bkoptMoney = bkoptMoney;
window.bkoptTypeList = bkoptTypeList;
window.bkoptSessionList = bkoptSessionList;
/* How measurements are shown everywhere — "imperial" (height in feet and
   inches, chest/waist/hips in inches) or "metric" (all in cm). Published as
   { display } because the settings reader only reads objects, lists and
   numbers back out of data.js. This device's choice wins until published. */
function getMeasureUnits() {
  try {
    const saved = JSON.parse(studioLocal("wps_measure_units") || "null");
    if (saved && (saved.display === "metric" || saved.display === "imperial")) return saved.display;
  } catch (e) {}
  const pub = window.WPS_DATA && window.WPS_DATA.MEASURE_UNITS;
  return pub && pub.display === "metric" ? "metric" : "imperial";
}
window.getMeasureUnits = getMeasureUnits;
function stampSetting(storageKey) {
  try { localStorage.setItem(`wps_at_${storageKey}`, String(Date.now())); } catch (e) {}
  markUnpublished("settings");
}
/* What on this device has not reached the live site yet. Only codes and
   testimonials used to say so; an album, a blocked date or a price could sit
   unpublished with nothing on screen to show it (Sep 2026 audit, A11). Every
   studio edit marks it here; a publish clears only what was marked before it
   began, so an edit made while it ran still shows. admin.js paints it. */
const UNPUBLISHED_KEY = "wps_unpublished";
function unpublishedState() {
  try { const v = JSON.parse(localStorage.getItem(UNPUBLISHED_KEY) || "null"); return v && typeof v === "object" ? v : { kinds: [], at: 0 }; }
  catch (e) { return { kinds: [], at: 0 }; }
}
function markUnpublished(kind) {
  try {
    const s = unpublishedState();
    const kinds = new Set(Array.isArray(s.kinds) ? s.kinds : []);
    kinds.add(String(kind || "changes"));
    localStorage.setItem(UNPUBLISHED_KEY, JSON.stringify({ kinds: [...kinds], at: Date.now() }));
  } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("wps-unpublished")); } catch (e) {}
}
function clearUnpublished(before) {
  try { if ((unpublishedState().at || 0) <= before) localStorage.removeItem(UNPUBLISHED_KEY); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("wps-unpublished")); } catch (e) {}
}
window.markUnpublished = markUnpublished;
window.clearUnpublished = clearUnpublished;
window.unpublishedState = unpublishedState;
function settingStamp(storageKey) {
  try { return Number(localStorage.getItem(`wps_at_${storageKey}`)) || 0; } catch (e) { return 0; }
}
// The stamps to publish: this device's, except where the live file already
// carries a newer one for a value we are about to re-publish unchanged.
function localSettingStamps() {
  const out = {};
  Object.entries(SETTINGS_KEYS).forEach(([field, storageKey]) => { out[field] = settingStamp(storageKey); });
  return out;
}
window.stampSetting = stampSetting;
window.settingStamp = settingStamp;
window.localSettingStamps = localSettingStamps;
window.SETTINGS_KEYS = SETTINGS_KEYS;

/* Every package is sold as 4 hours or 8 (Dec 2026, the owner: a price for each). `hours` is the length it usually
   runs and `price` is the price for that length; `altPrice` is the price for the other one (absent: the same). A
   package saved before this has no hours, so the two starter packages are 4 and the rest 8. */
window.packageHours = function (p) {
  const h = Number(p && p.hours);
  return h === 4 || h === 8 ? h : (p && (p.id === "pkg_1" || p.id === "pkg_2") ? 4 : 8);
};
window.packagePriceFor = function (p, hours) {
  const alt = Number(p && p.altPrice);
  return (hours === 4 || hours === 8) && hours !== window.packageHours(p) && Number.isInteger(alt) && alt > 0 ? alt : Number(p && p.price);
};

function getAdminPackages() {
  // The hours travel with each package from the moment it is read, so moving or deleting one cannot hand them to another.
  const withHours = (list) => (Array.isArray(list) ? list.map((p) => (p && p.hours !== 4 && p.hours !== 8 ? { ...p, hours: window.packageHours(p) } : p)) : list);
  try {
    const saved = studioLocal("wps_custom_packages");
    if (saved) return withHours(JSON.parse(saved));
  } catch(e) {}
  // Published rates — without this a price edit in the panel changed what the
  // studio saw and nothing a client was ever quoted.
  try {
    const pub = window.WPS_DATA && window.WPS_DATA.PACKAGES;
    if (Array.isArray(pub) && pub.length > 0) return withHours(pub);
  } catch(e) {}
  return withHours(DEFAULT_PACKAGES);
}

window.getAdminPackages = getAdminPackages;

// The test-shoot "package": no fee (the TFP home-studio rental is its own
// setting), but a name and a deliverables line the studio can edit in the
// same panel as the paid tiers. Same resolution order as the tiers —
// this device's draft, then what is published, then the default.
const DEFAULT_TFP_PACKAGE = { name: "Test Shoot / TFP Collaboration", specs: "Full proof gallery + 8 retouched photos (RAW files not included)", hours: 4, extraHourRate: 1000 };
/* How long a test shoot runs (Dec 2026, the owner: "max 4hrs, for extra hours extra studio cost"): the hours included,
   and what each extra hour at the studio costs. Never under 4 (the half day the booking page offers), in half hours.
   A value that is neither comes back as 0 (hours) or null (rate), and the caller uses the default. */
window.cleanTfpHours = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 4 && n <= 12 ? Math.round(n * 2) / 2 : 0; };
window.cleanExtraHourRate = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n) : null;
};
function getAdminTfpPackage() {
  // Delivery time too: the panel saves it, and this dropped it, so it never reached the quote (Oct 2026).
  const clean = (o) => (o && typeof o === "object") ? { name: String(o.name || "").trim() || DEFAULT_TFP_PACKAGE.name, specs: String(o.specs || "").trim() || DEFAULT_TFP_PACKAGE.specs, ...(String(o.delivery || "").trim() ? { delivery: String(o.delivery).trim().slice(0, 60) } : {}), hours: window.cleanTfpHours(o.hours) || DEFAULT_TFP_PACKAGE.hours, extraHourRate: window.cleanExtraHourRate(o.extraHourRate) ?? DEFAULT_TFP_PACKAGE.extraHourRate } : null;
  try { const saved = studioLocal("wps_tfp_package"); if (saved) { const c = clean(JSON.parse(saved)); if (c) return c; } } catch(e) {}
  try { const c = clean(window.WPS_DATA && window.WPS_DATA.TFP_PACKAGE); if (c) return c; } catch(e) {}
  return { ...DEFAULT_TFP_PACKAGE };
}
window.getAdminTfpPackage = getAdminTfpPackage;

/* What a booking's deliverables are (v588, the owner: "there can be default
   and then one overide based on test invite" — "same for promocode"). A test
   shoot gets the test-shoot line above, or the line set on the invite code it
   is booked with; a paid shoot gets its package's line, or the line set on the
   promo code applied to it. Contracts V4.1 say the deliverables are the ones
   stated in the booking, and the signed record names this line. */
window.cleanDeliverables = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 200) : "");
/* What a code can fix or give beyond the discount (Dec 2026): an invite code can fix the session a test shoot runs
   (one of the booking page's three lengths), and a promo or invite code can give some of the studio's extra
   deliverables free, named by their ids in Calendar → Booking page. Whatever is in storage or in a published file only
   ever comes out as one of these shapes; an id the studio has since deleted is simply not found. */
window.cleanInviteSession = (v) => (["full", "halfAm", "halfPm"].includes(v) ? v : "");
window.cleanFreeExtras = (v) => (Array.isArray(v)
  ? v.filter((id, i, a) => typeof id === "string" && /^[a-z0-9]{3,24}$/i.test(id) && a.indexOf(id) === i).slice(0, BKOPT_LIMITS.addons)
  : []);
// The extras this code gives free, as the studio offers them now: [{ id, label, price }].
window.codeFreeExtras = function(code) {
  const ids = window.cleanFreeExtras(code && typeof code === "object" ? code.freeExtras : null);
  if (!ids.length) return [];
  const offered = bkoptGet().addons;
  return ids.map((id) => offered.find((a) => a.id === id)).filter(Boolean);
};
const RAW_NOT_INCLUDED = /\s*\((No RAW files delivered|RAW files not included)\)\s*$/i;
window.bookingDeliverables = function ({ tfp = false, invite = null, promo = null, pkg = null, extras = [] } = {}) {
  if (tfp) {
    // An invite code's own line wins; failing that, a promo code's (a test
    // shoot can carry one when it owes a home studio rental); then the default.
    // Extras the invite gives free are added to whichever line it is, and the
    // default's "(RAW files not included)" goes if it would contradict them.
    const free = window.codeFreeExtras(invite).map(window.addonFreeName);
    const named = (line, from) => ({
      line: free.length ? `${line.replace(RAW_NOT_INCLUDED, "")} + ${free.join(" + ")}` : line,
      from, free
    });
    const own = invite && typeof invite === "object" ? window.cleanDeliverables(invite.deliverables) : "";
    if (own) return named(own, "invite");
    const promoOwn = promo && typeof promo === "object" ? window.cleanDeliverables(promo.deliverables) : "";
    return promoOwn ? named(promoOwn, "promo") : named(getAdminTfpPackage().specs, "default");
  }
  // Extras that hand over RAW files (ticked, or free with the code) take the "no RAW files" note off the line.
  const rawGiven = (Array.isArray(extras) ? extras : []).some((a) => a && /\braw\b/i.test(a.label || ""));
  const clean = (line) => (rawGiven ? line.replace(RAW_NOT_INCLUDED, "") : line);
  const own = promo && typeof promo === "object" ? window.cleanDeliverables(promo.deliverables) : "";
  if (own) return { line: clean(own), from: "promo" };
  return { line: clean((pkg && pkg.specs) || ""), from: "package" };
};

/* ============================================================
   § STUDIO CONTRACT ARCHIVE & VERSION RESOLUTION
   Kept at top level, beside the other published-data helpers, because the
   Contracts page and the PDF generator can both be reached without ever
   opening the Calendar view. Defined inside a view function, the archive
   simply did not exist on those paths.
   ============================================================ */
window.ACTIVE_CONTRACTS = { commercial: "V4.5-COMMERCIAL", tfp: "V4.6-TFP" };

/* ============================================================
   § CALL TIME, GRACE PERIOD & NO-SHOW
   One wording, built in both plain text and HTML, because this clause has to
   appear identically in five places: the terms modal, the emailed contract
   record, the on-page policy notice, the studio policy list and the archived
   PDF. Written out five times by hand they drift, and a contract that
   contradicts the page it was agreed on is worse than no clause at all.
   ============================================================ */
// How long the set is held past the confirmed call time before the Studio may
// cancel. A paid booking gets three hours against a collaboration's one: the
// client has already paid a non-refundable retainer, so they carry a real loss
// of their own if the day collapses, and a commercial crew is far more likely
// to have a legitimate reason for a long delay.
window.GRACE_MINUTES = { tfp: 60, paid: 180 };
// The Studio holds itself to one hour either way. Making a paying client wait
// three hours for the photographer because that is their own grace period
// would be reciprocity in name only.
window.STUDIO_GRACE_MINUTES = 60;

window.graceMinutesFor = (isTfp) => (isTfp ? window.GRACE_MINUTES.tfp : window.GRACE_MINUTES.paid);
window.graceLabelFor = (isTfp) => {
  const m = window.graceMinutesFor(isTfp);
  return m >= 120 ? `${m} minutes (${m / 60} hours)` : `${m} minutes`;
};

// Plain text, for the emailed contract record and the archived PDF.
window.buildLateArrivalText = function (isTfp, sectionNumber) {
  const label = window.graceLabelFor(isTfp);
  const mins = window.graceMinutesFor(isTfp);
  const consequence = isTfp
    ? "A session cancelled on this basis is not rescheduled as of right; any home studio rental or other amount already paid is forfeited and non-refundable; and the photographer invite code under which the session was booked may be withdrawn."
    : "A session cancelled on this basis is not rescheduled as of right, and the advance retainer is forfeited under the non-refundable milestone terms set out above. The shoot day is released and any further session must be booked afresh.";
  const reschedule = isTfp
    ? "A delay or cancellation notified at least 24 hours before the call time is treated as a reschedule rather than a no-show, and nothing is forfeited — up to a maximum of two reschedules, beyond which the invite lapses."
    : "A delay or cancellation notified at least 24 hours before the call time is treated as a reschedule rather than a no-show, and the advance retainer carries over to the rescheduled date — up to a maximum of two reschedules.";
  return `${sectionNumber}. CALL TIME, GRACE PERIOD, LATE ARRIVAL & NO-SHOW
The call time confirmed by the Studio is the time the Participant is expected on set and ready to begin, not the time they set out. The Studio holds the set for ${label} past that call time. Arriving within that window does not extend the session: the booked wrap time stands, and time lost to a late arrival comes out of the shoot.
If the Participant has not arrived within those ${mins} minutes and has not agreed a later start with the Studio, the Studio may cancel the session at its sole discretion. ${consequence}
${reschedule}
A delay notified on the shoot day may be accommodated where the set is still free and the session can still finish within booked daylight hours, and by 7:00 PM at the home studio. Notifying a delay is a courtesy and not an entitlement: it does not by itself extend the grace period or move the wrap time, and acceptance remains at the Studio's discretion.
If the Studio is not ready to begin within ${window.STUDIO_GRACE_MINUTES} minutes of the confirmed call time, the Participant may reschedule at no cost, or proceed with the wrap time extended by the length of the delay where the venue allows.`;
};

// The same clause as modal HTML.
window.buildLateArrivalHtml = function (isTfp, sectionNumber) {
  const label = window.graceLabelFor(isTfp);
  const mins = window.graceMinutesFor(isTfp);
  const consequence = isTfp
    ? "A session cancelled on this basis is not rescheduled as of right; any home studio rental or other amount already paid is forfeited and non-refundable; and the photographer invite code under which the session was booked may be withdrawn."
    : "A session cancelled on this basis is not rescheduled as of right, and the advance retainer is forfeited under the non-refundable milestone terms set out above. The shoot day is released and any further session must be booked afresh.";
  const reschedule = isTfp
    ? "and nothing is forfeited — up to a maximum of <strong>two reschedules</strong>, beyond which the invite lapses."
    : "and the advance retainer carries over to the rescheduled date — up to a maximum of <strong>two reschedules</strong>.";
  return `
    <h4 style="margin: 0 0 6px 0; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--danger-text);">${sectionNumber}. CALL TIME, GRACE PERIOD, LATE ARRIVAL &amp; NO-SHOW</h4>
    <p style="margin: 0; font-weight: 500;">The call time confirmed by the Studio is the time the Participant is expected on set and ready to begin — not the time they set out. The Studio holds the set for <strong>${label}</strong> past that call time. Arriving within that window does not extend the session: the booked wrap time stands, and time lost to a late arrival comes out of the shoot.</p>
    <p style="margin: 6px 0 0 0; font-weight: 500;">If the Participant has not arrived within those ${mins} minutes and has not agreed a later start with the Studio, the Studio may <strong>cancel the session at its sole discretion</strong>. ${consequence}</p>
    <p style="margin: 6px 0 0 0;">A delay or cancellation notified <strong>at least 24 hours</strong> before the call time is treated as a reschedule rather than a no-show, ${reschedule}</p>
    <p style="margin: 6px 0 0 0;">A delay notified on the shoot day may be accommodated where the set is still free and the session can still finish within booked daylight hours, and by <strong>7:00 PM</strong> at the home studio. Notifying a delay is a courtesy and not an entitlement: it does not by itself extend the grace period or move the wrap time, and acceptance remains at the Studio's discretion.</p>
    <p style="margin: 6px 0 0 0;">If the <strong>Studio</strong> is not ready to begin within ${window.STUDIO_GRACE_MINUTES} minutes of the confirmed call time, the Participant may reschedule at no cost, or proceed with the wrap time extended by the length of the delay where the venue allows.</p>`;
};

// The one-line version for the on-page policy notice and policy list.
window.buildLateArrivalSummary = function (isTfp) {
  const label = window.graceLabelFor(isTfp);
  const tail = isTfp
    ? "the studio may cancel the shoot at its discretion, any rental paid is forfeited, and the invite code may be withdrawn"
    : "the studio may cancel the shoot at its discretion and the advance retainer is forfeited";
  return `the set is held for <strong>${label}</strong> past your confirmed call time; arriving late does not extend the session — the booked wrap time stands. Beyond that, ${tail}. Tell us at least 24 hours ahead and it is a reschedule instead (max 2). If the studio runs more than ${window.STUDIO_GRACE_MINUTES} minutes late, you may reschedule at no cost.`;
};

// Bookings carry a version in whichever form the UI of the day wrote: a
// bare "V3.3", a document reference like "COMMERCIAL-CONTRACT-V3.4", or a
// canonical archive key. Only the last is actually a key, so a direct
// lookup misses — and printContractPdf's two fallbacks both reached for
// "V3.3", which has never been a key at all. The result was an archiveObj
// of undefined and a contract PDF printed with an entirely empty terms
// section, silently, for every commercial booking.
window.resolveContractArchive = function(version) {
  const archive = window.WPS_CONTRACT_ARCHIVE || {};
  const raw = String(version || "").trim();
  if (archive[raw]) return archive[raw];

  const upper = raw.toUpperCase();
  const wantsTfp = upper.includes("TFP");
  const num = (upper.match(/V(\d+\.\d+)/) || [])[1];
  if (num) {
    // V3.3 onwards are split into -COMMERCIAL / -TFP pairs; V3.2 and older
    // are single unsuffixed documents covering both kinds of shoot.
    const paired = archive[`V${num}-${wantsTfp ? "TFP" : "COMMERCIAL"}`];
    if (paired) return paired;
    if (archive[`V${num}`]) return archive[`V${num}`];
  }
  return archive[wantsTfp ? window.ACTIVE_CONTRACTS.tfp : window.ACTIVE_CONTRACTS.commercial];
};

/* ============================================================
   nerdyphotographer.in — app (multi-view studio)
   Hash-free router · 7 views · overlay nav · rich upload form ·
   IndexedDB persistence · GitHub publishing · lightbox.
   No backend, no framework.

   TABLE OF CONTENTS
   §1  Data & environment
   §2  Core utilities            ($, esc, uid, toast, shuffle, focus trap)
   §3  Photo & media helpers     (src/srcset/alt, read, resize, palette)
   §4  Text, credits & socials   (names, credit links, IG/Kavyar parsing)
   §5  Shoot helpers             (future shoots, testimonials)
   §6  Admin mode & view context (?admin= unlock, comp-card/portfolio views)
   §7  Persistence — IndexedDB   (shoots store)
   §8  App state                 (SHOOTS, demo fallback, loading)
   §9  Published data            (parsers for data.js; publishing is admin.js)
   §10 Lightbox                  (viewer, sidebar, keyboard/touch nav)
   §11 Site chrome               (overlay nav, admin & theme controls)
   §12 Views                     (HTML builders for every route)
   §13 View wiring               (upload form, booking form, cards)
   §14 Router                    (routes, render, SEO metadata)
   §15 Animation & loader        (reveals, counters, boot loader)
   §16 Comp cards & PDFs         (the two buttons; the machinery is elsewhere)
   §17 Boot                      (init order, first render)

   The studio's own half — /calendar, /contracts, /upload, the code, package
   and contract editors, and publishing to the repository — is in admin.js,
   fetched by loadAdmin() the moment admin mode is on. A visitor never asks
   for it. See the header of that file.

   The comp-card print sheet, the A4 PDF writer and the pose-picking builder
   behind "Export comp card PDF" and "Make portfolio PDF" are in pdf-tools.js,
   fetched by loadPdfTools() on the first press of either button. They are
   visitor-facing, not admin — but most visitors never press either, and it is
   ~150 KB. See the header of that file.
   ============================================================ */
(() => {
  "use strict";

  /* ============================================================
     §1 · DATA & ENVIRONMENT
     ============================================================ */
  // Falls back to {} rather than throwing if data.js failed to load — a hard
  // throw here happens before boot()'s try/catch even exists, so the loader
  // would be left spinning forever with no error page and no 2.5s failsafe.
  const { ACTIVITIES: rawAct, TYPES: rawTyp, BRANDS: rawBrs, DEMO_SHOOTS } = window.WPS_DATA || {};
  const cfgData = window.STUDIO_CONFIG || {};
  const ACTIVITIES = [...new Set([...(rawAct || []), ...(cfgData.activities || [])])];
  const TYPES = [...new Set([...(rawTyp || []), ...(cfgData.types || [])])];
  const BRANDS = [...new Set([...(rawBrs || []), ...(cfgData.brands || [])])];
  // Kinds of work a photo can be (config.js `looks`) and who an album was made
  // for (`clients`). .github/scripts/build-seo.mjs writes the "What I shoot"
  // pages with the same rules as albumLook / photoLook / albumClients and
  // albumOnClientPage below: keep the two in step.
  const LOOKS = Array.isArray(cfgData.looks) ? cfgData.looks : [];
  const CLIENTS = Array.isArray(cfgData.clients) ? cfgData.clients : [];
  const lookByKey = new Map(LOOKS.map((l) => [l.key, l]));
  const clientByKey = new Map(CLIENTS.map((c) => [c.key, c]));
  const lookLabel = (k) => (lookByKey.get(k) || {}).label || "";
  // What an album is filed as, which its untagged photos follow. Activity
  // decides first; Type only where a look names one (Fine Art → Creative).
  const albumLook = (s) => ((LOOKS.find((l) => (l.activities || []).includes(s.activity))
    || LOOKS.find((l) => (l.types || []).includes(s.type)) || {}).key) || "";
  // A photo's own tag wins; an untagged photo follows its album.
  const photoLook = (p, s) => (lookByKey.has(p.look) ? p.look : albumLook(s));
  // Who an album was made for: the main client first, then anyone it is also
  // for. Empty for an album saved before clients existed.
  const albumClients = (s) => (clientByKey.has(s.forClient)
    ? [...new Set([s.forClient, ...(Array.isArray(s.alsoFor) ? s.alsoFor : []).filter((k) => clientByKey.has(k))])]
    : []);
  // Categories: an Activity also lists the albums with a look of that kind
  // inside them — a fitness look in a fashion album is under Fitness too. A look
  // is filed under its first activity (Fashion & Editorial → Fashion).
  const albumHasActivity = (s, activity) => s.activity === activity
    || (s.photos || []).some((p) => p && lookByKey.has(p.look) && (lookByKey.get(p.look).activities || [])[0] === activity);
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // There was a COMP_CARD_API_BASE here, pointing at a Render service
  // (wolverine-photostudio-api.onrender.com) that was written but never
  // deployed. Four calls went to it: a view beacon on every lightbox open, the
  // full booking payload on every agreed contract, and two admin loaders that
  // put the admin passcode in the query string. Render hands an unused
  // subdomain to whoever creates a service with that name, and render.yaml and
  // server.js are in this public repo, so anyone could have taken the name and
  // started receiving clients' names, emails, phones and signatures. All four
  // calls and the host's CSP entry are gone (v443, site audit Sep 2026).
  // Anything server-backed must use a domain the studio owns.

  /* ============================================================
     §2 · CORE UTILITIES
     ============================================================ */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // For a value interpolated inside a single-quoted JS string literal that
  // itself sits inside an HTML on* attribute (e.g. onclick="fn('${id}')").
  // esc() alone only guards the HTML attribute boundary (") — an apostrophe
  // in the value (e.g. a model's name flowing into a synthetic album id)
  // would still break out of the JS string and leave the handler a syntax
  // error, silently no-op'ing the button for that model.
  const escJs = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let toastTimer;
  /* Every message used to vanish after 2.6 seconds whatever it said, so a
     three-line reason a publish failed was gone before it could be read, and
     nothing announced it to a screen reader (Sep 2026 audit, A11 and G6). A
     message now stays as long as it takes to read; one that says something
     went wrong stays until it is closed, and is announced as an alert. */
  const TOAST_PROBLEM = /^(NOT |Nothing was|Sync aborted|Could not|Couldn['’]t|GitHub )|failed|aborting|was not (saved|published)|rejected/i;
  function toast(msg) {
    let el = $(".toast");
    if (!el) {
      el = document.createElement("div"); el.className = "toast";
      el.innerHTML = `<span class="toast-msg"></span><button type="button" class="toast-x" aria-label="Close message">×</button>`;
      el.querySelector(".toast-x").addEventListener("click", () => { clearTimeout(toastTimer); el.classList.remove("show", "toast-sticky"); });
      document.body.appendChild(el);
    }
    const problem = TOAST_PROBLEM.test(String(msg || ""));
    el.setAttribute("role", problem ? "alert" : "status");
    el.setAttribute("aria-live", problem ? "assertive" : "polite");
    el.querySelector(".toast-msg").textContent = msg;
    el.classList.toggle("toast-sticky", problem);
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    if (!problem) toastTimer = setTimeout(() => el.classList.remove("show"), Math.min(9000, Math.max(3200, String(msg || "").length * 60)));
  }
  // The admin promo/invite/package engine at the top of this file lives in
  // global scope (its handlers are wired via onclick attributes), so it can
  // only reach these module helpers through window. Its
  // `typeof toast === "function"` / `typeof render === "function"` guards
  // silently no-op'd forever while these stayed IIFE-private — no toasts, no
  // re-render after Save. (render is a function declaration further down;
  // hoisting makes this binding valid here.)
  window.toast = toast;
  window.render = render;
  function shuffleArray(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  // Shared focus trap: keep Tab cycling within `root` while it's open.
  // `isActive` (optional) can veto trapping (e.g. only when a menu is open).
  function trapTabKey(root, focusableSelector, isActive) {
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      if (isActive && !isActive()) return;
      const f = [...root.querySelectorAll(focusableSelector)].filter(el => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  /* ============================================================
     §3 · PHOTO & MEDIA HELPERS
     ============================================================ */
  // A photo renders from its published file URL when it has one, else its local base64.
  /* An address safe to put in an href. Only http(s), mailto and tel links are
     let through; anything else — "javascript:" above all — becomes an empty
     link rather than something that runs when clicked. Only the studio can
     write these fields today, so this is a lock on a door rather than a fix
     for an open one (Sep 2026 audit). */
  const safeHref = (url) => {
    const u = String(url || "").trim();
    if (!u) return "";
    if (/^(https?:|mailto:|tel:|\/|#|\.\/)/i.test(u)) return u;
    // A bare domain or path with no scheme is fine; anything with a scheme we
    // did not name is not.
    return /^[a-z][a-z0-9+.-]*:/i.test(u) ? "" : u;
  };

  // A file published beside the photos ("photos/<album>/…") is addressed
  // from the site root, whatever page links to it.
  const siteFile = (u) => (typeof u === "string" && u.startsWith("photos/")) ? "/" + u : (u || "");
  /* What deleting an album really does, said before it happens: the photo
     files leave the site with the next publish, and any portfolio book or
     saved model portfolio using them shows a gap (Sep 2026 audit, A18). */
  const deleteAlbumQuestion = (name) => `Delete the photoshoot "${name}"?\n\nIts photo files are removed from the site when this publishes, and any portfolio book or saved model portfolio that uses them will show a gap. This can't be undone.`;
  const photoSrc = (p) => {
    if (!p) return "";
    let src = p.url || p.dataUrl || "";
    if (src.startsWith("photos/")) {
      src = "/" + src;
    }
    return src;
  };
  // Build responsive srcset attributes when a photo has generated size variants.
  // Existing single-size photos return "" (plain src is used, unchanged behaviour).
  // The raw candidate list, for code that assigns the `srcset` *property*
  // (the *Attr helper below returns a whole attribute string, which is right
  // for innerHTML but becomes a malformed value when assigned to img.srcset).
  /* Each file is labelled with its real WIDTH, which is what a srcset "w"
     means. The 480 and 960 files are 480 and 960 on their LONG edge, so a
     portrait's "480" is 320 wide: labelled by the long edge, phones took
     files twice the size they needed and laptops were handed soft ones
     (Sep 2026 audit, G2). The deployed data.js carries every photo's real
     size (build-seo.mjs); without it — the studio's own unpublished photos —
     a portrait shape is assumed, the site's usual one. */
  const srcsetValue = (p) => {
    if (!p || !p.url) return "";                 // base64/local: no srcset
    const fixPath = (url) => (url && url.startsWith("photos/")) ? "/" + url : url;
    const W = Number(p.w) || 0, H = Number(p.h) || 0;
    const long = Math.max(W, H) || 1600, wide = W && H ? W / long : 2 / 3;
    const widthAt = (edge) => Math.max(1, Math.round(Math.min(edge, long) * wide));
    const set = [];
    if (p.small)  set.push(`${fixPath(p.small)} ${widthAt(480)}w`);
    if (p.medium) set.push(`${fixPath(p.medium)} ${widthAt(960)}w`);
    if (set.length) set.push(`${fixPath(p.url)} ${W || widthAt(1600)}w`);
    return set.join(", ");
  };
  /* The picture's real pixel size, written into the tag. Without it a tile has
     no height until its photo arrives: every tile on an album page collapsed
     to nothing, which put all 19 photos inside the browser's lazy-load
     distance, so they were all requested in the same instant and the ones on
     screen queued behind the rest (Sep 2026 audit). It also stops the page
     jumping as each photo lands. */
  const sizeAttr = (p) => (p && p.w && p.h ? ` width="${p.w}" height="${p.h}"` : "");
  const srcsetAttr = (p, sizes = "(max-width: 620px) 90vw, (max-width: 1100px) 45vw, 640px") => {
    const value = srcsetValue(p);
    return value ? ` srcset="${esc(value)}" sizes="${esc(sizes)}"` : "";
  };
  // Descriptive, SEO-friendly alt text for a shoot's photo (Google Images).
  // How a shoot's type should read to a visitor. "Test Shoot" and "Selective
  // Collaboration (TFP)" are how the studio classifies a booking, not something
  // the work itself gains from announcing — on a portfolio it reads as "unpaid",
  // which devalues the frames beside it. Both are suppressed publicly unless a
  // shoot opts in with showTestShootCategory. The studio still sees them in
  // admin mode, where the classification is the point.
  // Returns "" when there is nothing to show, so callers must drop the label
  // rather than render an empty badge.
  const publicShootType = (s) => {
    const t = ((s && s.type) || "").trim();
    const isTestish = t === "Test Shoot" || t === "Selective Collaboration (TFP)";
    if (isTestish && !s.showTestShootCategory && !isAdmin()) return "";
    return t === "Selective Collaboration (TFP)" ? "Selective Collab" : t;
  };

  const altFor = (s, frame) => {
    if (!s) return "Photograph by nerdyphotographer.in";
    if (s.caption) return s.caption;
    // Cleaned: alt text is read aloud by screen readers, indexed by Google
    // Images, and shown verbatim when a photo fails to load — a raw
    // "Name (https://instagram.com/…)" spelled the whole URL out in all three.
    const who = getTalentCleanName(s.talent) || (s.title && s.title.trim()) || "";
    const what = [s.activity, publicShootType(s)].filter(Boolean).join(" ");
    const parts = [
      what ? `${what} photography` : "Photography",
      who ? `featuring ${who}` : "",
      `by nerdyphotographer.in, ${getTalentCleanName(s.location) || "Noida & Delhi NCR"}`,
      frame ? `(frame ${frame})` : ""
    ].filter(Boolean);
    return parts.join(" ");
  };
  function readAsDataURL(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); }); }
  /* A data: URL back to the bytes it stands for, for anything that has to be
     POSTed as a file rather than as text — the drawn signature on a contract,
     a picture attached to a testimonial. Returns null rather than throwing on
     anything that is not a base64 data URL, because every caller's answer to
     that is "send it without the attachment". */
  function dataUrlToBlob(dataUrl) {
    try {
      const m = String(dataUrl).match(/^data:([^;,]+);base64,/);
      if (!m) return null;
      const bin = atob(String(dataUrl).slice(m[0].length));
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: m[1] });
    } catch (e) {
      return null;
    }
  }
  // Always re-encodes, even when the photo is already small enough. Returning
  // the upload untouched (which this did) published whatever the camera or
  // Lightroom wrote: three files came in around 1 byte per pixel — 1.3 MB for
  // a 1020x1360 photo, six times what it needs — and seven carried full EXIF
  // including the camera body and lens serial numbers and the exact capture
  // time. Drawing through a canvas drops every metadata block and re-encodes
  // at a sane quality, so neither can reach the site again (Sep 2026 audit).
  function resize(dataUrl, maxDim = 1600, q = 0.82) {
    return new Promise((res) => { const img = new Image(); img.onload = () => {
      let { width: w, height: h } = img;
      if (Math.max(w, h) > maxDim) {
        const s = maxDim / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s);
      }
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h);
      const out = c.toDataURL("image/jpeg", q);
      // A photo that was already lean stays as it was rather than being
      // re-compressed for nothing.
      res(out.length < dataUrl.length ? out : dataUrl);
    }; img.onerror = () => res(dataUrl); img.src = dataUrl; });
  }
  /* A picture from the studio's computer, made ready for the web — or null
     when this browser cannot draw it. resize() hands back its input when it
     cannot decode it, or when the input is already smaller, so an iPhone
     HEIC went through untouched and was published as a ".jpg" that Chrome,
     Firefox and Android show broken (Sep 2026 audit, A8 and K3). Anything
     that is not already JPEG, PNG, WebP or GIF is always re-drawn as JPEG,
     and anything that will not draw is refused by name. */
  const WEB_IMAGE = /^data:image\/(jpeg|png|webp|gif);/i;
  async function webPhoto(file, maxDim = 1600, q = 0.82) {
    let raw;
    try { raw = await readAsDataURL(file); } catch (e) { return null; }
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { res(null); return; }
        if (Math.max(w, h) > maxDim) { const s = maxDim / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
        try {
          const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h);
          const out = c.toDataURL("image/jpeg", q);
          res(WEB_IMAGE.test(raw) && raw.length <= out.length ? raw : out);
        } catch (e) { res(null); }
      };
      img.onerror = () => res(null);
      img.src = raw;
    });
  }
  const isPhotoFile = (f) => !!f && (/^image\//.test(f.type || "") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name || ""));
  const refusedPhotosText = (names) => `NOT added — this browser cannot read ${names.length === 1 ? `“${names[0]}”` : `${names.length} files (${names.slice(0, 3).join(", ")}${names.length > 3 ? "…" : ""})`}. iPhone HEIC photos: export them as JPEG first, or set Settings → Camera → Formats → Most Compatible.`;
  window.webPhoto = webPhoto;

  function extractPalette(imgDataUrl) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        canvas.width = 10;
        canvas.height = 10;
        ctx.drawImage(img, 0, 0, 10, 10);
        const data = ctx.getImageData(0, 0, 10, 10).data;
        let r = 0, g = 0, b = 0, count = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i]; g += data[i+1]; b += data[i+2];
        }
        r = Math.round(r / count); g = Math.round(g / count); b = Math.round(b / count);
        const hex = (x, y, z) => "#" + [x, y, z].map(v => v.toString(16).padStart(2, "0")).join("");
        const dom = hex(r, g, b);
        const dark = hex(Math.max(10, Math.round(r * 0.45)), Math.max(10, Math.round(g * 0.45)), Math.max(10, Math.round(b * 0.45)));
        res([dom, dark]);
      };
      img.onerror = () => res(["#3a3a3a", "#0d0d0d"]);
      img.src = imgDataUrl;
    });
  }

  /* ============================================================
     §4 · TEXT, CREDITS & SOCIAL-HANDLE HELPERS
     ============================================================ */
  function getTalentCleanName(talentStr) {
    return (talentStr || "").replace(/\s*\([^)]+\)/g, "").trim();
  }

  function buildSocialLinkHtml(s, compact = false) {
    const c = classifySocial(s);
    if (!c) return "";
    const url = c.url, label = c.label;
    const arrow = (compact || c.kind === "email") ? "" : " ↗";
    const margin = compact ? "4px" : "6px";
    return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-text); font-weight:700; text-decoration:none; margin-left:${margin}; display:inline-flex; align-items:center; gap:2px;">${esc(label)}${arrow}</a>`;
  }

  function renderCreditLinks(text, delimiter = ";", compact = false, allow = null) {
    if (!text || text === "—") return "—";
    const items = text.split(",").map(item => item.trim()).filter(Boolean);
    const renderedItems = items.map(item => {
      // 1. Parentheses format: Name (@handle)
      const parenRegex = /\(([^)]+)\)/;
      const match = item.match(parenRegex);
      if (match) {
        const rawName = item.replace(parenRegex, "").trim();
        const rawSocials = match[1].split(delimiter).map(s => s.trim()).filter(Boolean);
        const socialLinks = rawSocials.filter(s => !allow || allow(s)).map(s => buildSocialLinkHtml(s, compact)).join(" ");
        return socialLinks ? `${esc(rawName)} ${socialLinks}` : esc(rawName);
      }
      
      // 2. Inline format: Name @handle or Name instagram.com/handle
      const handleRegex = /(https?:\/\/[^\s]+|@[\w._-]+|instagram\.com\/[^\s]+|kavyar\.com\/[^\s]+)/gi;
      const handles = item.match(handleRegex);
      if (handles && handles.length > 0) {
        let cleanName = item;
        handles.forEach(h => { cleanName = cleanName.replace(h, ""); });
        cleanName = cleanName.replace(/—|-/g, "").trim();
        const socialLinks = handles.filter(h => !allow || allow(h)).map(h => buildSocialLinkHtml(h, compact)).join(" ");
        return socialLinks ? `${esc(cleanName)} ${socialLinks}` : esc(cleanName);
      }

      return esc(item);
    });
    return renderedItems.join(", ");
  }

  const renderCreditValue = (text) => renderCreditLinks(text, ";", false);
  const renderCreditsValue = (text) => renderCreditLinks(text, ";", true);

  const shouldShowField = (shoot, fieldName) => isAdmin() || shoot[`show${fieldName}`] !== false;

  // Where a model's agency / email may appear, per surface (CompCard, Home,
  // Pdf). Older albums saved a single switch (showAgency / showModelEmail);
  // that is honoured when no per-surface value exists. Agency defaults to
  // shown, the email to hidden: it is personal data.
  // Every visibility switch: [input id stem, what, default]. All start off:
  // only names show until the studio ticks a detail on (v585, the owner: "only
  // names should be visible").
  const REP_SWITCHES = [
    ["ig", "ModelInstagram", false], ["kavyar", "ModelKavyar", false], ["linkedin", "ModelLinkedin", false], ["behance", "ModelBehance", false], ["website", "ModelWebsite", false], ["email", "Email", false],
    ["agency", "Agency", false], ["agency_ig", "AgencyInstagram", false], ["agency_kavyar", "AgencyKavyar", false], ["agency_linkedin", "AgencyLinkedin", false], ["agency_behance", "AgencyBehance", false], ["agency_website", "AgencyWebsite", false], ["agency_email", "AgencyEmail", false]
  ];
  const REP_SURFACES = [["cc", "CompCard"], ["home", "Home"], ["pdf", "Pdf"]];
  // Saved from the form: each switch as ticked, and that they were chosen (see showRep).
  const repSwitchValues = () => { const o = { socialsChosen: true }; REP_SWITCHES.forEach(([id, what, def]) => REP_SURFACES.forEach(([sfx, sf]) => { o[`show${what}On${sf}`] = $(`#f_show_${id}_${sfx}`)?.checked ?? def; })); return o; };
  const showRep = (shoot, what, surface) => {
    if (!shoot) return false;
    // The model's Instagram started ticked before v585, so an "on" saved then was
    // the form's, not the studio's (the owner: "unless i as admin turn it on"). It
    // counts once the album is saved again, with the switch chosen.
    if (what === "ModelInstagram" && shoot.socialsChosen !== true) return false;
    const v = shoot[`show${what}On${surface}`];
    if (v !== undefined) return v === true;
    // Only the model's Instagram is shown unless a switch says otherwise.
    if (what === "Agency") return shoot.showAgency === true;
    if (what === "Email") return shoot.showModelEmail === true;
    // Kavyar / LinkedIn / Behance / website briefly shared one switch.
    if (["ModelKavyar", "ModelLinkedin", "ModelBehance", "ModelWebsite"].includes(what)) return shoot[`showModelSocialsOn${surface}`] === true;
    return false;
  };
  // Which switch a model's handle answers to, by what it is.
  const MODEL_SOCIAL = { instagram: "ModelInstagram", kavyar: "ModelKavyar", linkedin: "ModelLinkedin", behance: "ModelBehance", website: "ModelWebsite", email: "Email" };
  // A credit's handles allowed on a surface: the model's under their switches; the crew's under "Crew's socials".
  const modelHandleOk = (shoot, surface) => (h) => showRep(shoot, MODEL_SOCIAL[(classifySocial(h) || {}).kind] || "ModelWebsite", surface);
  const crewHandleOk = (shoot) => () => !!shoot && shoot.showCrewSocials === true;
  /* What the pages say about each other person credited (v636, "Where it
     shows" stage 3): album.crewShow = { mua: "ig", stylist: "hidden", … }.
     A role with no entry stays as before: crew names show, with their links
     only if the crew-links tick is on; a brand (the Client field) is not
     credited at all. "All links" never includes an email address.
     build-seo.mjs mirrors the hidden rule for the search-engine pages. */
  const CREW_ROLES = [["secondaryPhotographers", "Second photographer"], ["artDirector", "Art direction"], ["stylist", "Styling"], ["hair", "Hair"], ["mua", "Make-up"], ["videographer", "Video"], ["mentor", "Mentor"], ["client", "Brand"]];
  const CREW_CHOICES = ["hidden", "names", "ig", "all"];
  const crewDefault = (shoot, role) => (role === "client" ? "hidden" : shoot && shoot.showCrewSocials === true ? "all" : "names");
  const crewChoice = (shoot, role) => {
    const v = shoot && shoot.crewShow && shoot.crewShow[role];
    return CREW_CHOICES.includes(v) ? v : crewDefault(shoot, role);
  };
  const crewShown = (shoot, role) => crewChoice(shoot, role) !== "hidden";
  // "Other credits" (the Also line) has its own Hidden choice, under "Location & other" on "Where it shows"; it is not a row of people.
  const otherCreditsShown = (shoot) => !(shoot && shoot.crewShow && shoot.crewShow.credits === "hidden");
  const crewLinkOk = (shoot, role) => {
    const c = crewChoice(shoot, role);
    return (h) => { const kind = (classifySocial(h) || {}).kind; return c === "ig" ? kind === "instagram" : c === "all" ? kind !== "email" : false; };
  };
  // A credit's names, or "" where the studio keeps that role off.
  const crewNames = (shoot, role) => (crewShown(shoot, role) ? shoot[role] : "");
  // The agency is typed like every other credit — "Name (@handle; site.com)" —
  // and stored split, because comp cards and PDFs print the name and link
  // the handle separately.
  const cleanIgHandle = (h) => {
    const v = String(h || "").trim();
    if (!v) return "";
    const m = v.match(/instagram\.com\/([\w._-]+)/i);
    if (m) return m[1];
    return v.replace(/^@/, "").replace(/[\/?#].*$/, "");
  };
  const siteFromCredit = (text) => {
    const m = (text || "").match(/\(([^)]+)\)/);
    if (!m) return "";
    const site = m[1].split(/[;,]/).map(x => x.trim()).filter(Boolean).find(p => !p.startsWith("@") && !/instagram\.com/i.test(p));
    return site ? site.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "") : "";
  };
  const siteHref = (site) => /^https?:\/\//i.test(site) ? site : `https://${site}`;
  const cleanSite = (v) => String(v || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
  // Everything that can follow a name in a credit, told apart by shape so
  // the order never matters and any part can be left out:
  //   @handle · instagram.com/x · ig:x          Instagram
  //   kavyar.com/x · kv:x                       Kavyar
  //   linkedin.com/in/x · li:x                  LinkedIn
  //   behance.net/x · be:x                      Behance
  //   name@domain.tld · mail:x                  email
  //   anything else with a dot · web:x          website
  // The short prefixes exist for the one case shape cannot settle: a bare
  // LinkedIn or Behance name typed without its domain.
  function classifySocial(raw) {
    let v = String(raw || "").trim();
    if (!v) return null;
    let forced = "";
    const pre = v.match(/^(ig|instagram|kv|kavyar|li|linkedin|be|behance|mail|email|web|site):\s*(.+)$/i);
    if (pre) {
      forced = { ig: "instagram", instagram: "instagram", kv: "kavyar", kavyar: "kavyar", li: "linkedin", linkedin: "linkedin", be: "behance", behance: "behance", mail: "email", email: "email", web: "website", site: "website" }[pre[1].toLowerCase()];
      v = pre[2].trim();
    }
    const pathAfter = (host) => { const m = v.match(new RegExp(host.replace(".", "\\.") + "\\/([^\\s?#]+)", "i")); return m ? m[1].replace(/\/+$/, "") : ""; };
    const has = (host) => new RegExp(host.replace(".", "\\."), "i").test(v);
    if (forced === "email" || (!forced && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))) return { kind: "email", label: v, url: `mailto:${v}` };
    if (forced === "instagram" || (!forced && (v.startsWith("@") || has("instagram.com")))) {
      const h = has("instagram.com") ? (pathAfter("instagram.com").split("/")[0] || "") : v.replace(/^@/, "");
      return h ? { kind: "instagram", label: `@${h}`, url: `https://instagram.com/${h}` } : null;
    }
    if (forced === "kavyar" || (!forced && has("kavyar.com"))) { const p = has("kavyar.com") ? pathAfter("kavyar.com") : v.replace(/^@/, ""); return { kind: "kavyar", label: "Kavyar", url: `https://kavyar.com/${p}` }; }
    if (forced === "linkedin" || (!forced && has("linkedin.com"))) { const p = has("linkedin.com") ? pathAfter("linkedin.com") : `in/${v.replace(/^@/, "")}`; return { kind: "linkedin", label: "LinkedIn", url: `https://www.linkedin.com/${p}` }; }
    if (forced === "behance" || (!forced && has("behance.net"))) { const p = has("behance.net") ? pathAfter("behance.net") : v.replace(/^@/, ""); return { kind: "behance", label: "Behance", url: `https://www.behance.net/${p}` }; }
    if (forced === "website" || /\./.test(v)) { const clean = cleanSite(v); return { kind: "website", label: clean, url: /^https?:\/\//i.test(v) ? v : `https://${clean}` }; }
    // A bare word has always meant an Instagram handle.
    return { kind: "instagram", label: `@${v}`, url: `https://instagram.com/${v}` };
  }
  const SOCIAL_ORDER = ["instagram", "kavyar", "linkedin", "behance", "website", "email"];
  const SOCIAL_LABEL = { instagram: "Instagram", kavyar: "Kavyar", linkedin: "LinkedIn", behance: "Behance", website: "Website", email: "Email" };
  const socialsFromCredit = (text) => {
    const m = String(text || "").match(/\(([^)]+)\)/);
    if (!m) return [];
    return m[1].split(";").map(x => x.trim()).filter(Boolean).map(classifySocial).filter(Boolean);
  };
  // Printed form of a link: the handle, the address, or the bare site/path.
  const socialPrintText = (l) => l.kind === "instagram" || l.kind === "email" ? l.label : cleanSite(l.url);
  const agencyLinksOf = (shoot) => {
    if (Array.isArray(shoot.agencyLinks) && shoot.agencyLinks.length) return shoot.agencyLinks;
    const out = [];
    const h = cleanIgHandle(shoot.agencyHandle); if (h) out.push({ kind: "instagram", label: `@${h}`, url: `https://instagram.com/${h}` });
    const site = cleanSite(shoot.agencySite); if (site) out.push({ kind: "website", label: site, url: siteHref(site) });
    return out;
  };
  const igHandleFromCredit = (text) => {
    const m = (text || "").match(/\(([^)]+)\)/);
    const parts = m ? m[1].split(/[;,]/).map(x => x.trim()).filter(Boolean) : ((text || "").match(/@[\w._-]+|instagram\.com\/[^\s)]+/gi) || []);
    for (const p of parts) {
      if (p.startsWith("@")) return p.slice(1);
      const ig = p.match(/instagram\.com\/([\w._-]+)/i);
      if (ig) return ig[1];
    }
    return "";
  };

  /* Has this person worked with the studio before? (Dec 2026) The Upload page asks as the studio types a model's name and
     links, so a returning model is noticed rather than remembered. A shared link of ANY kind (Instagram, Kavyar,
     LinkedIn, Behance, a website, an email) is a sure match; a name alone is only a "maybe", because two people share a
     name and one person spells it two ways. Everyone the studio has credited as talent counts: its model list and every
     album, apart from the album being edited. Nothing here is saved or published; it only reads. */
  const linkIdentity = (l) => {
    if (!l) return "";
    if (l.kind === "email") return "email:" + String(l.label || "").trim().toLowerCase();
    const u = String(l.url || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
    return u ? `${l.kind}:${u}` : "";
  };
  const nameTokens = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const sameName = (a, b) => {
    const x = nameTokens(a), y = nameTokens(b);
    if (!x.length || !y.length) return false;
    if (x.slice().sort().join(" ") === y.slice().sort().join(" ")) return true;
    return x.length > 1 && y.length > 1 && x[0] === y[0] && x[x.length - 1] === y[y.length - 1];
  };
  // "A (@a; a.com), B (@b)" into its people; commas inside the brackets do not split.
  const splitCredit = (text) => {
    const out = []; let depth = 0, cur = "";
    for (const ch of String(text || "")) {
      if (ch === "(") depth++; else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && !depth) { out.push(cur); cur = ""; } else cur += ch;
    }
    out.push(cur);
    return out.map((x) => x.trim()).filter((x) => x && x !== "—");
  };
  window.findPastModels = function ({ credits = [], links = [], skipId = "" } = {}) {
    const own = (id) => /nerdyphotographer/.test(id);
    const label = new Map(), typedKeys = new Set(), typedNames = [];
    const addTyped = (l) => { const id = linkIdentity(l); if (id && !own(id)) { typedKeys.add(id); label.set(id, l.kind === "instagram" || l.kind === "email" ? l.label : SOCIAL_LABEL[l.kind] || l.kind); } };
    credits.flatMap(splitCredit).forEach((entry) => {
      const name = getTalentCleanName(entry);
      if (name) typedNames.push(name);
      socialsFromCredit(entry).forEach(addTyped);
    });
    links.flatMap((v) => String(v || "").split(",")).map((v) => classifySocial(v)).forEach(addTyped);
    if (!typedKeys.size && !typedNames.length) return [];

    const people = new Map();
    const person = (name) => {
      const k = modelKeyOf(name) || name.toLowerCase();
      if (!people.has(k)) people.set(k, { name, keys: new Set(), albums: [], onList: false });
      return people.get(k);
    };
    modelRoster().forEach((rec) => {
      const name = String((rec && (rec.name || getTalentCleanName(rec.talent))) || "").trim();
      if (!name) return;
      const p = person(name); p.onList = true;
      socialsFromCredit(rec.talent).forEach((l) => p.keys.add(linkIdentity(l)));
      if (rec.modelEmail) p.keys.add(linkIdentity(classifySocial(rec.modelEmail)));
    });
    SHOOTS.forEach((s) => {
      if (!s || s.demo || (skipId && s.id === skipId)) return;
      const entries = splitCredit(s.talent);
      entries.forEach((entry) => {
        const name = getTalentCleanName(entry);
        if (!name) return;
        const p = person(name);
        socialsFromCredit(entry).forEach((l) => p.keys.add(linkIdentity(l)));
        // The album's own handles and Kavyar links belong to the model when there is only one.
        if (entries.length === 1) [s.instagram, s.kavyar].forEach((v) => String(v || "").split(",").forEach((x) => { const l = classifySocial(x); if (l) p.keys.add(linkIdentity(l)); }));
        const title = getTalentCleanName(s.title || s.talent) || "Untitled";
        const when = s.season || String(s.date || "").slice(0, 4);
        p.albums.push({ id: s.id, text: when ? `${title} (${when})` : title });
      });
    });

    const found = [];
    people.forEach((p) => {
      // Editing an album: a person known only from the model list entry this very album created has not "worked before".
      if (skipId && !p.albums.length) return;
      const shared = [...p.keys].filter((id) => id && typedKeys.has(id));
      if (shared.length) found.push({ name: p.name, strength: "sure", via: shared.map((id) => label.get(id)), albums: p.albums, onList: p.onList });
      else if (typedNames.some((n) => sameName(n, p.name))) found.push({ name: p.name, strength: "maybe", via: [], albums: p.albums, onList: p.onList });
    });
    return found.sort((a, b) => (a.strength === b.strength ? b.albums.length - a.albums.length : a.strength === "sure" ? -1 : 1)).slice(0, 4);
  };

  // Does this album belong on the Comp Cards / Model Portfolio pages?
  //
  // "Show as Comp Card" is the real switch. Type used to be the only way in,
  // which forced an album to be relabelled Test Shoot purely to appear here —
  // but a shoot's type describes what it was, not where it should be shown.
  // Test Shoot / TFP still qualify on their own so every album published
  // before the checkbox existed keeps working untouched.
  //
  // Workshop albums stay out either way, checkbox or not: the page states
  // outright that models from workshop projects are not included, and that
  // promise used to be kept only as a side effect of the type test.
  //
  // Defined once because three separate places gated on this and would
  // otherwise drift apart: the listing, the category tile samples, and the
  // lightbox's comp-card mode.
  const qualifiesAsCompCard = (s) => {
    if (!s || s.type === "Workshop Attended") return false;
    return !!(s.showAsCompCard || s.isCompCard || s.type === "Selective Collaboration (TFP)" || s.type === "Test Shoot");
  };

  // Is this album on the Comp Cards page, or on the Model Portfolio page? Each
  // page has its own switch. They used to share one pair of flags, so an album
  // saved before the split has no showOnModelPortfolio and follows its comp
  // card setting: nothing moved on either page when they were separated.
  const showsOnModelPage = (s, page) => {
    if (!s || s.type === "Workshop Attended") return false;
    if (page === "Model Portfolio" && typeof s.showOnModelPortfolio === "boolean") return s.showOnModelPortfolio;
    return qualifiesAsCompCard(s) && !s.hideFromCompCard;
  };

  // Where may a photo be used? Its `usage` is "both" (the default when the
  // field is missing), "portfolio", "comp", or "none" — none meaning it belongs
  // to its album and nowhere else: the home page, the Albums page, the album's
  // own page, the album lightbox and share links still show it, but no comp
  // card, no Model Portfolio page and no portfolio PDF ever will.
  //
  // Both tests ask "is this photo allowed here", never "is it forbidden".
  // That matters: the old exclusion tests (`!p.excludeFromCompCard && p.usage
  // !== "portfolio"`) let any value they had not been taught about through, so
  // "none" would have gone straight onto comp cards. Written this way, a value
  // this build does not know stays off both surfaces instead.
  //
  // Kept as single `const NAME = (p) => …;` statements at this indent because
  // .github/scripts/validate-data.mjs lifts them out of this file by text to
  // run buildCompCardDisplayList in CI.
  const usableOnCompCard = (p) => !!p && (!p.excludeFromCompCard || polaroidStranded(p)) && (usageOf(p) === undefined || usageOf(p) === "both" || usageOf(p) === "comp");
  const usableInPortfolio = (p) => !!p && (usageOf(p) === undefined || usageOf(p) === "both" || usageOf(p) === "portfolio");

  /* ---- Polaroids ------------------------------------------------------------
     A Polaroid is a frame made for the model's card and PDFs — an honest,
     unretouched picture — not for the album it was shot in. Ticked, it is left
     out of everything the album shows (its page, the Albums archive, the home
     page, share links, search, the sitemap), and still counts as a normal photo
     on comp cards, the Model Portfolio page and both PDFs. The album's own
     switch, showPolaroidsInAlbum, brings them back into the album. Untick
     Polaroid on a single frame to make it an ordinary photo again.

     What it is (polaroid) and where it may print (usage) are two questions
     with one bad combination: a Polaroid whose Usage still says "Album only"
     would be shown nowhere. It is read as "both" instead — the editor never
     lets that happen, and this is the net for a copy saved by an older tab.

     One-line consts at this indent, because .github/scripts/validate-data.mjs
     lifts them out of this file by text, like the two above. The same rule is
     mirrored in .github/scripts/build-seo.mjs for the pages written at deploy. */
  const isPolaroid = (p) => !!p && p.polaroid === true;
  const polaroidStranded = (p) => isPolaroid(p) && p.usage === "none";
  const usageOf = (p) => (polaroidStranded(p) ? "both" : p.usage);
  const polaroidsShowInAlbum = (s) => !!s && s.showPolaroidsInAlbum === true;
  const photoInAlbum = (p, s) => !!p && (!isPolaroid(p) || polaroidsShowInAlbum(s));

  /* ---- Who is in this photograph? -----------------------------------------

     A test shoot is one model's album, and for a long time that was the only
     kind of album a comp card could be built from: the model's name went into
     the credits, and the Comp Cards page grouped albums by that string. A
     brand's campaign or a makeup artist's day breaks both halves of that.
     Several models pass through in a day, the album belongs to the client
     rather than to any one of them, and a single frame can hold two of them
     at once.

     So who is in a picture is recorded rather than guessed:

       · MODELS — the studio's own list of the people it photographs. One
         record per person, holding what belongs to the person and not to any
         one shoot: their name, their socials, their measurements, their
         agency. Keyed by a slug of their name, and that key is what albums
         and photographs store, so spelling a name differently on a later
         album can no longer split one model into two cards.
       · album.modelKeys — everyone who appears somewhere in this album.
       · photo.models    — everyone in THIS frame. Empty means "whoever the
         album says", which is what a one-model album wants: a test shoot
         still needs no tagging at all.

     An album saved before any of this existed carries none of those fields,
     so albumModelKeys falls back to the old rule — one model named, no client
     and no brand — and every album already published groups exactly as it did
     before.

     Declared as two-space-indented `const NAME = …;` for the same reason as
     usableOnCompCard above: .github/scripts/validate-data.mjs lifts them out
     of this file by text to run buildCompCardDisplayList in CI. */
  const modelKeyOf = (name) => slugify(getTalentCleanName(name));

  // A key turned back into something printable, for a model tagged on an
  // album who has no record in MODELS yet. Their card should carry their
  // name, not the album's whole credit line.
  const modelNameFromKey = (k) => String(k || "").split("-").filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

  // The studio's list of people. CI hands it in; a browser reads the
  // published one. An empty list is a site that has not named anyone yet, and
  // every model then comes from the legacy path below.
  const modelRoster = (given) => Array.isArray(given) ? given
    : (typeof MODELS !== "undefined" && Array.isArray(MODELS) ? MODELS : []);

  // Everyone in this album. An explicit list wins. Without one the old rule
  // stands: a single model named in the credits, on an album that is nobody's
  // job but the studio's, is that model's album. Anything else — two names, a
  // brand, a client — answers with nothing, and the album is shown as itself
  // rather than folded into somebody's card, exactly as before.
  const albumModelKeys = (s) => {
    if (!s) return [];
    if (Array.isArray(s.modelKeys)) return s.modelKeys.map((k) => String(k || "").trim()).filter(Boolean);
    const talent = String(s.talent || "").trim();
    if (!talent) return [];
    const alone = !talent.includes(",") && !/\s(and|&)\s/i.test(talent);
    const studiosOwn = (!s.client || !s.client.trim()) && (!s.brand || s.brand === "Personal Project" || !s.brand.trim());
    return alone && studiosOwn ? [modelKeyOf(talent)].filter(Boolean) : [];
  };

  // Everyone in this frame. A photograph nobody is tagged in belongs to the
  // album's model when the album has exactly one — so a test shoot needs no
  // tagging — and to nobody when it has several. Spreading an untagged frame
  // across all of them would put one model's photograph on another model's
  // comp card, and a card showing the wrong person is worse than a card
  // missing a picture. The panel says how many frames are still untagged.
  const photoModelKeys = (p, s) => {
    const tagged = (p && Array.isArray(p.models)) ? p.models.map((k) => String(k || "").trim()).filter(Boolean) : [];
    if (tagged.length) return tagged;
    const album = albumModelKeys(s);
    return album.length === 1 ? album : [];
  };

  // May this album's photographs travel to the models' own cards? The
  // studio's own test shoots always could, so they still do without anything
  // being ticked. A paid job is the client's work, so it says no until the
  // studio says otherwise: the switch is the studio's record that these
  // frames are the model's to use for castings.
  const feedsModelCards = (s) => {
    if (!s || s.type === "Workshop Attended") return false;
    if (typeof s.feedsModelCards === "boolean") return s.feedsModelCards;
    return qualifiesAsCompCard(s);
  };

  // Which book is this model cast from? Agencies file talent by the kind of
  // work they get booked for, not only by measurements, and a model can
  // genuinely straddle two books (fashion who also shoots fitness) — so this
  // is a list, not one value. It is capped at two: a comp card claiming four
  // specialities reads as claiming none, and the printed card only has room
  // for two badges beside the name.
  // The four the studio started with. Not a closed list — the panel can add
  // its own (Commercial, Editorial, Runway, whatever a casting calls for);
  // these are just the ones that are always offered, so a fresh album never
  // opens on an empty picker.
  const MODEL_TYPES = ["Fashion", "Fitness", "Sports", "Lifestyle"];
  const MODEL_TYPES_MAX = 2;
  // Long enough for "Commercial Print", short enough that a typed-in essay
  // can't push the printed comp card's name off its own line.
  const MODEL_TYPE_MAXLEN = 24;

  // Canonical spelling for one type. Case and a trailing "Model"/"Models" are
  // noise — "fashion", "Fashion" and "Fashion Model" are the same book — so
  // they are normalised away here, and a value matching a built-in adopts the
  // built-in's exact casing. Without this, a type typed slightly differently
  // on two albums would show up as two separate options in the picker.
  function normalizeModelType(value) {
    const name = String(value ?? "").replace(/\s+/g, " ").trim().replace(/\s*models?$/i, "").trim();
    if (!name) return "";
    const known = MODEL_TYPES.find((t) => t.toLowerCase() === name.toLowerCase());
    if (known) return known;
    return name.slice(0, MODEL_TYPE_MAXLEN)
      .split(" ")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(" ");
  }

  // Accepts whatever a record happens to carry — a real array, a legacy
  // comma-separated string, or nothing at all — and always answers with a
  // normalised, deduped list at most MODEL_TYPES_MAX long. Everything that
  // reads model types goes through here so no surface has to re-guess the
  // shape or re-apply the cap.
  function modelTypesOf(shoot) {
    if (!shoot) return [];
    const raw = shoot.modelTypes ?? shoot.modelType;
    const list = Array.isArray(raw) ? raw : String(raw ?? "").split(",");
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const name = normalizeModelType(item);
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      out.push(name);
      if (out.length === MODEL_TYPES_MAX) break;
    }
    return out;
  }

  // Everything the picker offers: the built-ins, then whatever the studio has
  // added, in use order. A custom type is an option because some album
  // carries it — there is no separate list to keep in sync, and nothing extra
  // to publish, so a type added on one album is offered on every album as
  // soon as that one is saved.
  function modelTypeOptions(extra = []) {
    const seen = new Map();
    const add = (t) => {
      const name = normalizeModelType(t);
      if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
    };
    MODEL_TYPES.forEach(add);
    cardShoots().forEach((s) => modelTypesOf(s).forEach(add));
    (Array.isArray(extra) ? extra : [extra]).forEach(add);
    return [...seen.values()];
  }
  // Stored bare ("Fashion") so each surface can label it its own way; this is
  // the one the public sees.
  const modelTypeLabel = (t) => `${t} Model`;

  // Every card used to print "Chest/Bust" for everyone, which is a label no
  // real model has: a person has one or the other, whatever their gender, and
  // a comp card hedging between the two reads as a form, not a card. The
  // studio picks the word per model; "Chest" only stands in until they do.
  const CHEST_LABELS = ["Chest", "Bust"];
  // T-shirt size (Dec 2026, the owner): picked from a list, never typed, so a card never reads "Medium" on one model and "M" on the next.
  const SIZE_LABELS = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];
  /* Models send measurements however they have them — 180 cm, 5'11", "6 Ft",
     39 inch, "38-40" — and the studio wants them shown one way everywhere
     (the owner, Sep 2026). A value is kept as typed, with its unit; this reads
     it and prints it in the chosen style (getMeasureUnits). Nothing written
     with a unit is ever guessed: only a bare number is read by its size
     (under 60 is inches for chest/waist/hips; for height 4–8 is feet, 48–99
     inches, 100+ cm). Shoes, hair and eyes are never converted. */
  const MEASURE_KINDS = new Set(["height", "chest", "waist", "hips"]);
  function measureToCm(kind, raw) {
    const s = String(raw || "").toLowerCase().replace(/[–—]|\bto\b/g, "-").replace(/[’′]/g, "'").replace(/[”″]/g, '"').trim();
    if (!s) return null;
    const nums = (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!nums.length) return null;
    if (kind === "height") {
      const ftIn = s.match(/(\d)\s*(?:'|ft|feet|foot)\s*(\d{1,2}(?:\.\d+)?)?/);
      if (ftIn) return [Number(ftIn[1]) * 30.48 + Number(ftIn[2] || 0) * 2.54];
      const dotted = s.match(/^(\d)(?:\.|\s+)(\d{1,2})$/);
      if (dotted && Number(dotted[2]) <= 11) return [Number(dotted[1]) * 30.48 + Number(dotted[2]) * 2.54];
      const n = nums[0];
      if (/cm/.test(s) || n >= 100) return [n];
      if (/inch|\bin\b|"/.test(s) || (n >= 48 && n < 100)) return [n * 2.54];
      if (n >= 4 && n < 8) return [n * 30.48];
      return null;
    }
    const cm = /cm/.test(s) ? true : /inch|\bin\b|"/.test(s) ? false : nums[0] >= 60;
    return nums.slice(0, 2).map((n) => cm ? n : n * 2.54);
  }
  function formatMeasure(kind, raw, units) {
    const cms = measureToCm(kind, raw);
    if (!cms) return String(raw || "");
    const system = units || (typeof getMeasureUnits === "function" ? getMeasureUnits() : "imperial");
    const range = (v) => (v.length > 1 && v[0] !== v[1]) ? `${v[0]}–${v[1]}` : `${v[0]}`;
    if (system === "metric") return `${range(cms.map((c) => Math.round(c)))} cm`;
    if (kind === "height") { const t = Math.round(cms[0] / 2.54); return `${Math.floor(t / 12)}'${t % 12}"`; }
    return `${range(cms.map((c) => String(Math.round((c / 2.54) * 2) / 2)))}"`;
  }
  // Shoes keep their size; only the system is tidied to the front: "7.5 UK",
  // "UK11" and "uk 7.5" all print "UK 7.5". Anything else prints as typed.
  function formatShoe(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/(?<![a-z])(uk|us|eur?|ind)(?![a-z])/i);
    if (!m) return s;
    const size = s.replace(m[0], "").replace(/^[\s:·-]+|[\s:·-]+$/g, "").trim();
    const sys = m[1].toUpperCase() === "EUR" ? "EU" : m[1].toUpperCase();
    return size ? `${sys} ${size}` : s;
  }
  const statText = (kind, raw) => MEASURE_KINDS.has(kind) ? formatMeasure(kind, raw) : kind === "shoes" ? formatShoe(raw) : String(raw || "");
  window.statText = statText;
  window.measureToCm = measureToCm;

  const chestLabelOf = (shoot) => {
    const raw = String((shoot && shoot.chestLabel) || "").trim().toLowerCase();
    return CHEST_LABELS.find((l) => l.toLowerCase() === raw) || CHEST_LABELS[0];
  };

  // Fields that can exist only in the published copy, because they were
  // written into data.js directly rather than through the panel. "Local wins
  // by id" treats a device's copy of an album as the whole truth, which for
  // these means two silent failures at once: the field is invisible on the
  // one device that has a local copy — the studio's own — and the next
  // publish from that device removes it for everyone else too. Model type hit
  // exactly this. Both merges call this, and it is strictly additive: a value
  // actually set on a device always wins.
  function backfillPublishedOnlyFields(local, published) {
    if (!local || !published || local === published) return local;
    if (!modelTypesOf(local).length && modelTypesOf(published).length) {
      local.modelTypes = modelTypesOf(published);
    }
    if (!String(local.chestLabel || "").trim() && String(published.chestLabel || "").trim()) {
      local.chestLabel = published.chestLabel;
    }
    // T-shirt size: a copy saved before the field existed must not wipe it from the published one.
    if (!String(local.modelSize || "").trim() && String(published.modelSize || "").trim()) {
      local.modelSize = published.modelSize;
    }
    // A copy saved before clients existed has no forClient at all; one saved
    // since always has the field, even empty, so a cleared client stays cleared.
    if (local.forClient === undefined && published.forClient) {
      local.forClient = published.forClient;
      local.alsoFor = Array.isArray(published.alsoFor) ? published.alsoFor : [];
    }
    // Who is in this album, and whether its photographs may travel to their
    // own cards. A copy saved before models could be tagged carries neither
    // field, and publishing from that device must not untag everyone.
    if (local.modelKeys === undefined && Array.isArray(published.modelKeys)) {
      local.modelKeys = published.modelKeys;
    }
    if (local.feedsModelCards === undefined && typeof published.feedsModelCards === "boolean") {
      local.feedsModelCards = published.feedsModelCards;
    }
    // What each credited person shows (v636). A copy saved before it has no
    // field at all; one saved since always has it, even empty, so publishing
    // from an old copy or an old tab never undoes a "Hidden".
    if (local.crewShow === undefined && published.crewShow) {
      local.crewShow = published.crewShow;
    }
    // "Use these for new albums" (v638), kept on the album it was pressed on.
    if (local.newAlbumDefaults === undefined && published.newAlbumDefaults) {
      local.newAlbumDefaults = published.newAlbumDefaults;
    }
    // Whether the album shows its Polaroids. A copy saved before the switch
    // existed has no field; publishing from it must not hide them again.
    if (local.showPolaroidsInAlbum === undefined && typeof published.showPolaroidsInAlbum === "boolean") {
      local.showPolaroidsInAlbum = published.showPolaroidsInAlbum;
    }
    return local;
  }

  /* Two copies of one album — this device's and the published one — used to
     be settled by "this device wins", with no look at which was newer. So a
     laptop publishing after the phone put the phone's renames back, and the
     photos the phone had added counted as unused and had their files deleted
     (Sep 2026 audit, A1). Every edit now stamps the album's updatedAt, and
     the newer copy wins. A photo is only ever taken away by a removal someone
     actually made: removedPhotoIds records them, by the first part of the
     photo's id, and travels with the album. Anything else the older copy has
     and the newer one lacks is added back — a photo published from another
     device, or one waiting on this device to be uploaded.

     Albums saved before stamps existed carry none on either side. Every
     album save publishes at once, so an unstamped local copy is almost
     always an old copy of what is live: the published one wins, unless this
     device holds photos not yet uploaded (a publish that failed). */
  const photoBaseId = (id) => String(id || "").split("-")[0];
  function mergeAlbumCopies(local, published) {
    if (!local || !published || local === published) return local || published;
    const lt = Number(local.updatedAt) || 0, pt = Number(published.updatedAt) || 0;
    const waiting = (s) => (s.photos || []).some((p) => p && p.dataUrl && !p.url);
    const localWins = lt > pt || (lt === pt && (lt > 0 || waiting(local)));
    const win = localWins ? local : published, lose = localWins ? published : local;
    const removed = new Set([...(local.removedPhotoIds || []), ...(published.removedPhotoIds || [])].filter((x) => typeof x === "string"));
    const out = localWins ? local : { ...published };
    if (removed.size) out.removedPhotoIds = [...removed].slice(-500);
    const photos = (win.photos || []).filter((p) => p && !removed.has(photoBaseId(p.id)));
    const have = new Set(photos.map((p) => photoBaseId(p.id)));
    (lose.photos || []).forEach((p) => {
      if (!p || !p.id || have.has(photoBaseId(p.id)) || removed.has(photoBaseId(p.id))) return;
      // From the published side, anything live. From this device's side only
      // what never reached the site: a published photo missing from the newer
      // live copy was removed there, before removals were recorded.
      if (localWins ? !p.url : (p.url || !p.dataUrl)) return;
      photos.push(p);
      have.add(photoBaseId(p.id));
    });
    out.photos = photos;
    // Kept off the published file on purpose (publicOnly in admin.js), so the
    // live copy never has them: the studio's own copy must not lose them.
    if (!localWins) {
      if (!out.modelEmail && local.modelEmail) out.modelEmail = local.modelEmail;
      if (!out.lightingDiagram && local.lightingDiagram) out.lightingDiagram = local.lightingDiagram;
    }
    return backfillPublishedOnlyFields(out, published);
  }
  // On-screen chips. Shared by the album card and the lightbox so the two
  // never drift; the print surfaces have their own inline-styled version
  // because the PDF window carries none of this stylesheet.
  const modelTypeBadgesHtml = (shoot, style = "") => {
    const types = modelTypesOf(shoot);
    if (!types.length) return "";
    return `<div class="model-type-badges" style="${style}">${types.map((t) => `<span class="model-type-badge">${esc(modelTypeLabel(t))}</span>`).join("")}</div>`;
  };

  const parseIgHandle = (h) => {
    let clean = String(h ?? "").trim();
    if (!clean) return "";
    if (clean.includes("instagram.com")) {
      try {
        let temp = clean;
        if (!temp.startsWith("http://") && !temp.startsWith("https://")) {
          temp = "https://" + temp;
        }
        const url = new URL(temp);
        const parts = url.pathname.split("/").filter(Boolean);
        if (parts.length > 0) clean = parts[0];
      } catch {
        const segments = clean.split("/").filter(Boolean);
        clean = segments[segments.length - 1] || clean;
      }
    }
    return clean.replace(/^@/, "");
  };
  const parseKavyarLink = (h) => {
    let clean = String(h ?? "").trim();
    if (!clean) return "";
    if (clean.includes("kavyar.com")) {
      try {
        let temp = clean;
        if (!temp.startsWith("http://") && !temp.startsWith("https://")) {
          temp = "https://" + temp;
        }
        const url = new URL(temp);
        const parts = url.pathname.split("/").filter(Boolean);
        if (parts.length > 0) return "https://kavyar.com/" + parts[0];
      } catch {
        const segments = clean.split("/").filter(Boolean);
        const last = segments[segments.length - 1] || clean;
        return "https://kavyar.com/" + last;
      }
    }
    return "https://kavyar.com/" + clean.replace(/^@/, "");
  };
  // Which platform does a raw handle string belong to?
  const isIgHandle = (s) => !s.includes("kavyar.com") && (s.startsWith("@") || s.includes("instagram.com"));
  const isKavyarHandle = (s) => s.includes("kavyar.com");
  // Comp cards may inherit handles for the whole crew; narrow the list down to
  // the model's own. Preference order: handles inlined in the talent field's
  // parentheses → handles containing the model's name → first handle.
  function compCardOwnHandles(shoot, handles, isPlatformHandle) {
    if (!shoot.isCompCard) return handles;
    if (!handles.length) return handles; // nothing to narrow down — avoid falling through to [handles[0]] === [undefined]
    const talentNameLower = getTalentCleanName(shoot.talent).toLowerCase();
    const words = talentNameLower.split(/\s+/).filter(w => w.length > 2);
    const talentMatch = shoot.talent.match(/\(([^)]+)\)/);
    if (talentMatch) {
      const inline = talentMatch[1].split(";").map(s => s.trim()).filter(Boolean).filter(isPlatformHandle);
      return inline.length ? inline : handles;
    }
    if (words.length) {
      const matched = handles.filter(h => {
        const hClean = h.toLowerCase().replace(/[^a-z0-9]/g, "");
        return words.some(word => hClean.includes(word));
      });
      return matched.length ? matched : [handles[0]];
    }
    return [handles[0]];
  }

  /* ============================================================
     §5 · SHOOT HELPERS
     ============================================================ */
  const isFutureShoot = (s) => {
    if (!s.date) return false;
    const t = Date.parse(s.date);
    if (isNaN(t)) return false;
    const todayTime = new Date().setHours(0, 0, 0, 0);
    const shootTime = new Date(t).setHours(0, 0, 0, 0);
    return shootTime > todayTime;
  };
  /* ---- testimonials -------------------------------------------------------

     A testimonial used to be able to arrive only one way: as an album with
     "Testimonial Only" ticked, which put one person's sentence into the
     portfolio's own list of shoots and gave it a title, a brand and a season
     it never had. Anyone can write one now — a model, a brand, someone who
     came to a workshop — through the form on /testimonials, and it lands in a
     list of its own. Both are read here, so nothing published the old way
     disappears from the page.

     Shape in data.js: TESTIMONIALS: { items: [...], deleted: [...] }, merged
     by id with newest-updatedAt winning. Same bargain as MODEL_PDFS and
     STUDIO_PORTFOLIOS: two devices can both publish without one silently
     replacing what the other wrote. The merge itself lives in admin.js with
     the other publishing code; a visitor only ever reads the published file.

     Nothing a person sends reaches this list by itself. There is no server
     here (see the booking relay below), so a submission is an email to the
     studio and publishing is a deliberate act in the studio's own panel —
     which is also the moderation the page needs. The form says so plainly
     rather than implying the words appear straight away. */
  const TESTIMONIAL_KINDS = [
    { key: "model", label: "Model" },
    { key: "brand", label: "Brand or agency" },
    { key: "workshop", label: "We met at a workshop" },
    { key: "other", label: "Other" }
  ];
  const testimonialKindLabel = (k) => (TESTIMONIAL_KINDS.find((x) => x.key === k) || {}).label || "";
  // Limits are declared once and enforced in three places: the form the writer
  // types into, the studio's own panel, and the publish check in CI. A quote
  // longer than this is not rejected on arrival — it arrives by email, where
  // nothing can reject it — it is trimmed when the studio publishes it.
  const TESTIMONIAL_LIMITS = { quote: 1000, quoteMin: 30, name: 60, role: 80, shoot: 80, kindOther: 60 };
  /* Counted in what a person can SEE, not in UTF-16 units, because a
     testimonial is meant to carry emoji: the studio's clients write on
     WhatsApp, Instagram and LinkedIn, where they are ordinary punctuation.
     There is no emoji "set" to support — it is all just Unicode, and nothing
     in this path strips it — but the arithmetic was wrong for it. "🎉" is two
     UTF-16 units and "👨‍👩‍👧‍👦" is eleven, so a plain .length charged someone
     eleven characters for one picture and the counter under the box lied to
     them. Worse, .slice() at that boundary cuts a surrogate pair in half and
     leaves a lone surrogate, which is a replacement character in the relay
     email, in the studio's panel and in data.js. This file already dodges the
     same bug class when it animates a heading — see the kinetic-h1 note on
     the album page, which skips the per-unit boxes for non-ASCII names.

     Intl.Segmenter is in every browser this site supports and in the Node 22
     that runs CI, which is what lets .github/scripts/validate-data.mjs count
     a published quote exactly the same way. If you change the measure here,
     change it there in the same commit or a publish carrying emoji fails a
     build the app considered perfectly legal. */
  const graphemesOf = (s) => {
    const str = String(s ?? "");
    try {
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(str)].map((g) => g.segment);
      }
    } catch { /* fall through */ }
    // Code points at the very least: this still never splits a pair.
    return [...str];
  };
  const countChars = (s) => graphemesOf(s).length;
  const trimChars = (s, max) => {
    const g = graphemesOf(s);
    return g.length <= max ? String(s ?? "") : g.slice(0, max).join("");
  };
  /* The textarea's own maxlength cannot be expressed in graphemes, so it holds
     a generous UTF-16 ceiling instead: high enough that no honest testimonial
     within the visible limit can hit it even in emoji, low enough that a
     pasted novel never reaches the form handler. The real limit is enforced
     in JavaScript, where it can be counted properly. */
  const TESTIMONIAL_HARD_UNITS = TESTIMONIAL_LIMITS.quote * 12;
  // What the relay will carry. FormSubmit refuses a large attachment outright,
  // and a refusal here costs the studio the testimonial as well as the file,
  // so a picture is shrunk to fit and anything still over the line is left
  // behind with the words sent anyway (see wireTestimonials).
  const TESTIMONIAL_PROOF_MAX_MB = 4;

  /* The stored testimonials, as this page should see them. On a visitor's
     device that is exactly what data.js holds. On the studio's own device
     admin.js has a merged copy — the published list plus edits made here that
     have not been pushed yet — and that one wins, so the studio can see a
     draft on the real page before anyone else does. */
  function storedTestimonials() {
    let store = null;
    try {
      store = (window.WPS_ADMIN && window.WPS_ADMIN.testimonials)
        ? window.WPS_ADMIN.testimonials()
        : (window.WPS_DATA && window.WPS_DATA.TESTIMONIALS);
    } catch (e) { store = null; }
    const items = store && Array.isArray(store.items) ? store.items : [];
    const gone = new Set(store && Array.isArray(store.deleted) ? store.deleted : []);
    return items.filter((t) => t && t.id && t.quote && !gone.has(t.id));
  }

  /* One person, their newest words — for a surface that gathers several
     shoots into one place.

     A model's card is built from every album the model is tagged in, so a
     model who writes a testimonial after their March shoot and another after
     their September shoot used to appear twice on their own card, the same
     name over two quotes, reading like a bug rather than like two occasions.
     Their album pages are untouched by this: a testimonial is tied to a shoot
     and each album page asks only for its own, which is already right.

     Keyed on the name AND the credit line, not on the name alone, and
     deliberately so. A testimonial's identity is its `id`; the writer's email
     is in the studio's inbox and never in this public repository, so a name is
     the only thing a visitor's browser has to go on. Two different people
     called Atharv Sharma are told apart here exactly the way a reader tells
     them apart — "Model, Delhi" against "Model, Mumbai" — which also gives the
     studio a lever: when two same-named writers must both appear, credit them
     differently and both stay. Nothing is deleted or unpublished; the older
     words still carry their own album page, /testimonials and the home strip.

     Newest wins, and with no updatedAt to compare it is first-in that wins,
     so the caller's own ordering decides. */
  function newestPerPerson(list) {
    const seen = new Set();
    return list.filter((t) => {
      const key = [t.by, t.role].map((x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim()).join("|");
      if (key === "|") return true; // nothing to match on: never fold these together
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function getAllTestimonials() {
    const list = [];
    // Newest first, so a page that shows only a few shows the recent ones.
    storedTestimonials()
      .slice()
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .forEach((t) => {
        list.push({
          id: t.id,
          quote: t.quote || "",
          by: t.by || (t.confidential === true ? "A private client" : "Anonymous"),
          role: t.role || "",
          kind: t.kind || "",
          kindOther: t.kind === "other" ? String(t.kindOther || "") : "",
          // What sits under the name on a card. The old cards showed the
          // album's brand here; a written-in testimonial has the role its
          // author gave instead ("Model, Noida"), which says more.
          meta: t.role || (t.kind === "other" && t.kindOther ? String(t.kindOther) : testimonialKindLabel(t.kind)),
          season: t.dateLabel || "",
          rating: Number(t.rating) || 0,
          // The studio saw a document backing this one up — a letterhead, an
          // email, a screenshot — in its inbox, and said so. The file itself
          // is never published: see the note on the upload field.
          verified: t.verified === true,
          confidential: t.confidential === true,
          onHome: t.onHome !== false,
          // A confidential client is never tied to a shoot, whatever an older
          // copy of the record says.
          shootId: t.confidential === true ? "" : (t.shootId || ""),
          shootTitle: t.confidential === true ? "" : (t.shoot || "")
        });
      });
    SHOOTS.forEach(s => {
      if (s.isTestimonial) {
        list.push({
          id: s.id,
          quote: s.description || "",
          by: getTalentCleanName(s.talent) || "Anonymous",
          role: "",
          kind: "",
          meta: s.brand || "",
          season: s.season || "",
          rating: 0,
          verified: false,
          onHome: true,
          shootId: s.id,
          shootTitle: s.title
        });
      } else if (s.testimonials && s.testimonials.length) {
        s.testimonials.forEach((t, i) => {
          list.push({
            id: `${s.id}-q${i}`,
            quote: t.quote || "",
            by: t.by || "Anonymous",
            role: "",
            kind: "",
            meta: s.brand === "Personal Project" ? "" : s.brand,
            season: s.season || "",
            rating: 0,
            verified: false,
            onHome: true,
            shootId: s.id,
            shootTitle: s.title
          });
        });
      }
    });
    return list.filter((t) => String(t.quote).trim());
  }

  // Five stars with the first `n` filled, as one inline SVG per star. Written
  // once for the cards, the home page and the studio's list. A rating of 0
  // draws nothing at all: most testimonials are words, and an empty row of
  // grey stars reads as "rated zero" rather than "not rated".
  function starRow(n, label) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    if (!filled) return "";
    const star = (on) => `<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" class="tm-star${on ? " is-on" : ""}"><path d="M10 1.6l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/></svg>`;
    return `<span class="tm-stars" role="img" aria-label="${esc(label || `${filled} out of 5`)}">${
      [1, 2, 3, 4, 5].map((i) => star(i <= filled)).join("")
    }</span>`;
  }

  /* One testimonial card, used by the home page strip and the testimonials
     page. It was written out twice with its styling inline in both, which is
     why the two drifted apart in padding and type size; there is one of it
     now, and the look lives in styles.css with everything else. */
  function testimonialCard(t, i) {
    const under = [t.meta, t.season].filter(Boolean).join(" · ");
    // The album it came from, when that album is still on the site. A stored
    // testimonial keeps the shoot as the writer named it, which may be
    // nothing the archive knows — that stays plain text rather than becoming
    // a link to a page that does not exist.
    const album = t.shootId ? SHOOTS.find((s) => s.id === t.shootId) : null;
    const href = album ? albumPathFor(album) : "";
    const shoot = !t.shootTitle ? ""
      : href
        ? `<a class="tm-card-shoot" href="${esc(href)}" data-link>Album: ${esc(t.shootTitle)}</a>`
        : `<span class="tm-card-shoot">Album: ${esc(t.shootTitle)}</span>`;
    return `
      <figure class="tm-card reveal" style="--d:${((i % 8) * 0.05).toFixed(2)}s">
        <blockquote class="tm-card-quote">${esc(t.quote).replace(/(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu, '<span class="tm-quote-emoji">$1</span>')}</blockquote>
        <figcaption class="tm-card-by">
          <span class="tm-card-name">${esc(t.by)}${t.verified ? `<span class="tm-verified" title="The studio has documentation for this one on file">✓ Verified</span>` : ""}</span>
          ${starRow(t.rating, `Rated ${t.rating} out of 5`)}
          ${under ? `<span class="tm-card-meta">${esc(under)}</span>` : ""}
          ${shoot}
          ${t.confidential ? `<span class="tm-card-meta">Confidential project</span>` : ""}
        </figcaption>
      </figure>`;
  }

  /* ============================================================
     §6 · ADMIN MODE & VIEW CONTEXT
     ============================================================ */
  // ?admin=1 reveals the (passcode-gated) admin UI; ?admin=0 locks it again
  // and clears stored credentials. Both the search query and hash-routing
  // params are honoured. Called first thing at boot.
  // SECURITY: the old &pat=<token> URL parameter was removed on purpose —
  // tokens in URLs leak via browser history, logs and screenshots. The
  // GitHub token is only ever entered via the sync prompt now.
  function applyAdminUrlParams() {
    const fullUrlString = window.location.search + window.location.hash;
    const adminMatch = fullUrlString.match(/[?&]admin=([01])\b/);
    if (!adminMatch) return;
    if (adminMatch[1] === "1") {
      localStorage.setItem("wps-admin-authorized", "1");
    } else {
      localStorage.removeItem("wps-admin-authorized");
      localStorage.removeItem("wps-admin");
      // isAdmin() actually reads the session flag below, not localStorage's
      // "wps-admin" — without clearing it too, ?admin=0 then ?admin=1 in the
      // same tab silently restored full admin with no passcode re-entry.
      sessionStorage.removeItem("wps-admin");
      // Locking admin mode is harmless and always happens. Forgetting the saved
      // GitHub token is not: it has to be typed in again before anything can be
      // published, and this used to happen silently — so a link ending in
      // ?admin=0 from anyone at all cost the studio its token with one tap.
      // Ask first, and keep the token if the answer is no (site audit Sep 2026).
      if (localStorage.getItem("wps-github-pat")
        && window.confirm("Forget the saved GitHub token on this device?\n\nYou will have to enter it again the next time you publish. Admin mode is being locked either way.")) {
        localStorage.removeItem("wps-github-pat");
      }
    }
  }

  // SHA-256 hex digest (secure contexts: https or localhost, fallback to pure-JS).
  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      try {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
      } catch (e) {
        // fallback
      }
    }
    return sha256HexFallback(String(text));
  }

  function sha256HexFallback(str) {
    // UTF-8 encode first: the loop below packs 1 char = 1 byte, which is only
    // correct for code points 0-255. Without this, a passcode with any
    // non-Latin1 character hashes differently here than via the WebCrypto
    // path (or Node's crypto on the server), silently locking that passcode
    // out on non-secure origins where this fallback is the only one used.
    str = unescape(encodeURIComponent(str));
    function rotr(n, x) { return (x >>> n) | (x << (32 - n)); }
    function s0(x) { return rotr(2, x) ^ rotr(13, x) ^ rotr(22, x); }
    function s1(x) { return rotr(6, x) ^ rotr(11, x) ^ rotr(25, x); }
    function g0(x) { return rotr(7, x) ^ rotr(18, x) ^ (x >>> 3); }
    function g1(x) { return rotr(17, x) ^ rotr(19, x) ^ (x >>> 10); }

    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    var ascii = str + '\x80';
    var asciiLength = str.length * 8;
    while (ascii.length % 64 !== 56) ascii += '\x00';
    
    var words = [];
    for (var i = 0; i < ascii.length; i++) {
      words[i >> 2] |= ascii.charCodeAt(i) << (24 - (i % 4) * 8);
    }
    
    words.push(0);
    words.push(asciiLength);

    for (var chunk = 0; chunk < words.length; chunk += 16) {
      var w = words.slice(chunk, chunk + 16);
      while (w.length < 64) w.push(0);
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], j = h[7];

      for (var t = 0; t < 64; t++) {
        if (t >= 16) {
          w[t] = (g1(w[t - 2]) + w[t - 7] + g0(w[t - 15]) + w[t - 16]) | 0;
        }
        var T1 = (j + s1(e) + ((e & f) ^ (~e & g)) + k[t] + (w[t] || 0)) | 0;
        var T2 = (s0(a) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        j = g;
        g = f;
        f = e;
        e = (d + T1) | 0;
        d = c;
        c = b;
        b = a;
        a = (T1 + T2) | 0;
      }

      h[0] = (h[0] + a) | 0;
      h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0;
      h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0;
      h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0;
      h[7] = (h[7] + j) | 0;
    }

    var result = '';
    for (var i = 0; i < 8; i++) {
      var s = h[i] >>> 0;
      result += s.toString(16).padStart(8, '0');
    }
    return result;
  }

  // Verify an entered admin passcode. Preferred: compare its SHA-256 hash to
  // STUDIO_CONFIG.adminPasscodeHash, so no readable passcode ships with the
  // site's public source. A plaintext adminPasscode is honoured only as a
  // legacy fallback for older configs; there is no built-in default.
  async function verifyAdminPasscode(code) {
    if (!code) return false;
    const cfg = window.STUDIO_CONFIG || {};
    if (cfg.adminPasscodeHash) {
      try { return (await sha256Hex(code)) === String(cfg.adminPasscodeHash).toLowerCase(); }
      catch { return false; }
    }
    if (cfg.adminPasscode) return code === cfg.adminPasscode;
    return false;
  }

  const shouldShowWorkshopsToAll = () => {
    const workshops = SHOOTS.filter(s => s.type === "Workshop Attended");
    return workshops.length >= 1;
  };

  const isAdminAuthorized = () => localStorage.getItem("wps-admin-authorized") === "1";
  /* Another site can put this page inside a frame, cover it, and lure clicks
     onto controls the person cannot see — worth doing only while the studio is
     signed in, since that is where the destructive buttons are. A
     frame-ancestors header is the proper fix and only the host can set one, so
     until then admin mode simply does not exist inside a frame: there is
     nothing to aim a click at. Reading window.top across origins throws, and
     that throw is itself the answer (site audit Sep 2026).

     The one iframe this app makes is the contract print sheet, which is
     written into the frame directly and never loads this script, so it is not
     affected. */
  const isFramed = () => { try { return window.top !== window.self; } catch (e) { return true; } };
  /* The album editor's preview ("Where it shows", v635) draws the viewer as a
     visitor on a named page, from an album that may not be saved yet. While
     asVisitor runs, and only then (it is synchronous), nobody is the admin,
     the page counts as that surface, and the album list is the one handed in. */
  let previewAs = null;
  const asVisitor = (surface, pool, fn) => {
    const was = previewAs, card = window.currentCompCardShootObj;
    previewAs = { surface, pool };
    try { return fn(); }
    finally { previewAs = was; window.currentCompCardShootObj = card; }
  };
  const isAdmin = () => !previewAs && !isFramed() && isAdminAuthorized() && sessionStorage.getItem("wps-admin") === "1";

  /* The studio's own half of the app — the /calendar, /contracts and /upload
     screens, the code and package editors, the contract archive, publishing —
     lives in admin.js and is fetched only once admin mode is on. It is a
     third of the application, and a visitor has no use for any of it.
     Memoised, and the same version as the rest of the site: scraped off the
     app.js tag rather than written down, because a pinned literal is exactly
     the drift the cache-buster exists to prevent (see book-builder.js). */
  /* The contract archive. Same lazy pattern as admin.js and for the same
     reason — it is ~94 KB and only the booking page and the studio's screens
     need it — but unlike admin.js a VISITOR needs it too, because the terms
     modal now renders the real document rather than a copy of it. */
  let contractsLoad = null;
  function loadContracts() {
    if (window.WPS_CONTRACT_ARCHIVE) return Promise.resolve(window.WPS_CONTRACT_ARCHIVE);
    if (!contractsLoad) {
      contractsLoad = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        const v = (document.querySelector('script[src*="app.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "";
        s.src = `/contracts.js${v ? `?v=${v}` : ""}`;
        s.onload = () => {
          if (window.WPS_CONTRACT_ARCHIVE) { resolve(window.WPS_CONTRACT_ARCHIVE); return; }
          contractsLoad = null;
          reject(new Error("contracts.js loaded without WPS_CONTRACT_ARCHIVE"));
        };
        s.onerror = () => { contractsLoad = null; reject(new Error("contracts.js failed to load")); };
        document.head.appendChild(s);
      });
    }
    return contractsLoad;
  }
  window.loadContracts = loadContracts;

  let adminLoad = null;
  function loadAdmin() {
    if (window.WPS_ADMIN) return Promise.resolve(window.WPS_ADMIN);
    if (!adminLoad) {
      // admin.js reads window.WPS_CONTRACT_ARCHIVE throughout, so the archive
      // has to be in place before it runs.
      adminLoad = loadContracts().then(() => new Promise((resolve, reject) => {
        const s = document.createElement("script");
        const v = (document.querySelector('script[src*="app.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "";
        s.src = `/admin.js${v ? `?v=${v}` : ""}`;
        s.onload = () => {
          if (window.WPS_ADMIN) { resolve(window.WPS_ADMIN); return; }
          adminLoad = null;
          reject(new Error("admin.js loaded without WPS_ADMIN"));
        };
        s.onerror = () => { adminLoad = null; reject(new Error("admin.js failed to load")); };
        document.head.appendChild(s);
      }));
    }
    return adminLoad;
  }
  // Every publish goes through admin.js. Each caller below is on a path only
  // an admin can reach, so the file is loaded by the time one runs; if it
  // somehow is not, say so rather than reporting a publish that never went.
  const publishToLiveSite = (list, opts) => {
    const fn = window.WPS_ADMIN && window.WPS_ADMIN.publish;
    if (!fn) {
      toast("The studio screens have not loaded, so nothing was published. Reload the page and try again.");
      return Promise.resolve(false);
    }
    return fn(list, opts);
  };
  // studioPagePublic in config.js: false keeps /studio to the admin while it is rethought.
  const studioPageOpen = () => isAdmin() || window.STUDIO_CONFIG?.studioPagePublic !== false;
  
  // Both detectors also answer for /share/… links, because a shared comp card
  // is the same album seen through a different URL: without this it rendered
  // stripped of the stats, socials and model-type badges that are the whole
  // point of sending someone a comp card.
  const sharedAlbumSegment = () => {
    const path = location.pathname.replace(/\/index\.html$/, "");
    // A model's own address. Every /share/ link previews as the same generic
    // card whatever it points at, because one file cannot carry ten models'
    // titles and faces; the deploy writes a page per model instead, and it
    // means exactly what the comp-card share id means (Sep 2026 audit).
    const model = path.match(/^\/models\/([^/]+)/);
    if (model) { try { return "comp-card-" + decodeURIComponent(model[1]); } catch { return "comp-card-" + model[1]; } }
    if (!/^\/share(\/|$)/.test(path)) return "";
    const raw = new URLSearchParams(location.search).get("a") || (path.match(/^\/share\/([^/]+)/) || [])[1] || "";
    try { return decodeURIComponent(raw); } catch { return raw; }
  };

  // The model blocks live on the model portfolio service page; the old
  // /categories addresses and every link to them lead there (see render).
  //
  // One page, one detector. The separate Model Portfolio page was folded into
  // these blocks: a model's card now carries both PDFs, so the old address,
  // the old `portfolio-` share links and the fallback /categories views are
  // all the same view, and nothing branches on which address it was reached
  // by. (Before, the two boxes were mutually exclusive BY URL, which is why a
  // portfolio PDF could not be offered beside a comp card.)
  const COMP_CARDS_PAGE = "/services/model-portfolio-shoot-noida/";
  function isCurrentlyCompCardView() {
    if (previewAs) return previewAs.surface === "CompCard";
    if (location.pathname.replace(/\/?$/, "/") === COMP_CARDS_PAGE) return true;
    const search = location.pathname + location.search;
    const decoded = decodeURIComponent(search).replace(/\+/g, " ");
    const shared = sharedAlbumSegment();
    if (shared.startsWith("comp-card-") || shared.startsWith("portfolio-")) return true;
    return search.includes("categories") && (
      search.includes("Comp%20Cards") || decoded.includes("Comp Cards") ||
      search.includes("Model%20Portfolio") || decoded.includes("Model Portfolio") ||
      search.includes("Test%20Shoot") || decoded.includes("Selective Collaboration (TFP)") || search.includes("Test+Shoot")
    );
  }

  /* ============================================================
     §7 · PERSISTENCE — INDEXEDDB (shoots)
     ============================================================ */
  const DB = "personal-photostudio-v2", STORE = "shoots";
  let dbP;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((res, rej) => {
      let settled = false;
      const done = (fn, v) => { if (!settled) { settled = true; fn(v); } };
      // Never let an unresponsive IndexedDB (private mode, headless, blocked)
      // hang boot — time out and fall back to the demo archive.
      const t = setTimeout(() => done(rej, new Error("indexedDB timeout")), 1500);
      let r;
      try { r = indexedDB.open(DB, 1); }
      catch (e) { clearTimeout(t); return done(rej, e); }
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: "id" }); };
      r.onsuccess = () => { clearTimeout(t); done(res, r.result); };
      r.onerror = () => { clearTimeout(t); done(rej, r.error); };
      r.onblocked = () => { clearTimeout(t); done(rej, new Error("indexedDB blocked")); };
    });
    return dbP;
  }
  async function allShoots() { const d = await db(); return new Promise((res, rej) => { const q = d.transaction(STORE, "readonly").objectStore(STORE).getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); }
  async function putShoot(rec) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
  // Persistent local deletion tombstones. Removing the album from IndexedDB
  // and the in-memory list only covers this session: on the next load a stale
  // data.js (GitHub Pages caches it ~10 min) merges the album straight back,
  // and it stays until that cache turns over. The tombstone survives reloads,
  // filters the album out of every merge, and rides along on the next sync
  // into the published DELETED_IDS list so other devices retire it too.
  const LOCAL_TOMBSTONES_KEY = "wps-deleted-shoot-ids";
  function localTombstones() {
    try {
      const a = JSON.parse(localStorage.getItem(LOCAL_TOMBSTONES_KEY) || "[]");
      return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  }
  function rememberDeletedShoot(id) {
    try {
      const set = new Set(localTombstones());
      set.add(id);
      localStorage.setItem(LOCAL_TOMBSTONES_KEY, JSON.stringify([...set]));
    } catch { /* private mode / quota — the in-memory + sync paths still cover it */ }
  }
  async function delShoot(id) {
    rememberDeletedShoot(id);
    markUnpublished("albums");
    // Also drop it from the in-memory published list — loadShoots() merges
    // published shoots back in, so without this a just-deleted album would
    // resurrect on the very next render until the deletion syncs to GitHub.
    const pub = window.WPS_DATA && window.WPS_DATA.DEMO_SHOOTS;
    if (Array.isArray(pub)) {
      const i = pub.findIndex(s => s && s.id === id);
      if (i !== -1) pub.splice(i, 1);
    }
    const d = await db();
    return new Promise((res, rej) => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  }

  /* ============================================================
     §8 · APP STATE
     ============================================================ */
  // The page last painted, so render() can tell a new page from a repaint.
  let lastRenderPath = null;
  // The words a deploy-built page arrived with — see applyRouteSeo.
  const BUILT_SEO = document.querySelector(".prerender, [data-static-path]")
    ? { path: location.pathname, title: document.title, desc: (document.querySelector('meta[name="description"]') || {}).content || "" }
    : null;
  let SHOOTS = [];      // live shoots (real or demo)
  // Every album a model's card may draw from, polaroids included. For the
  // studio this IS SHOOTS (one array, so a push shows in both). For a visitor
  // SHOOTS is the album's own view — polaroids left out, see albumFacing — and
  // only the code that builds comp cards, the Model Portfolio page and the
  // PDFs reads this one. Reading SHOOTS where this was meant costs a card its
  // polaroids; reading this where SHOOTS was meant would leak a polaroid into
  // an album, which is why the album side is the default and this is opt in.
  let CARD_SHOOTS = [];
  const cardShoots = () => (previewAs && previewAs.pool ? previewAs.pool : CARD_SHOOTS.length ? CARD_SHOOTS : SHOOTS);
  let usingDemo = true;
  let CURRENT_VIEW_SHOOTS = [];
  // Resolves once boot() has loaded shoots and painted the first render (or
  // given up trying to) — the magic download link waits on this instead of a
  // fixed timeout, so it can't fire before SHOOTS is actually populated on a
  // slow connection, nor need to guess how long that will take.
  let resolveBootReady;
  const bootReady = new Promise((res) => { resolveBootReady = res; });

  // The brand became nerdyphotographer.in in July 2026, but albums saved
  // before then credit "nerdyphotographer" or the placeholder "Studio".
  // Corrected as albums load, for visitors and on the studio's own device,
  // and saved with the album the next time it is published.
  const brandName = () => (window.STUDIO_CONFIG && window.STUDIO_CONFIG.studioName) || "nerdyphotographer.in";
  // A credit names the person, "Prateek Saxena (nerdyphotographer.in)", not
  // the domain on its own (Sep 2026 audit, L18). Display only: the album
  // keeps the value it was published with.
  const photographerCredit = (v) => {
    const person = window.STUDIO_CONFIG && window.STUDIO_CONFIG.photographerName;
    return (person && typeof v === "string" && v.trim() === brandName()) ? `${person} (${brandName()})` : v;
  };
  function brandCredit(shoot) {
    if (shoot && typeof shoot.photographer === "string" && /^\s*(nerdyphotographer|studio)\s*$/i.test(shoot.photographer)) {
      shoot.photographer = brandName();
    }
    return shoot;
  }

  // What a visitor's album pages get to see of an album: the same album with
  // its Polaroids left out (unless the album's switch shows them). A copy, so
  // the stored album is never touched — the studio's own SHOOTS is the full
  // list and is what gets published, which is why this runs for visitors
  // only. An album holding nothing but hidden Polaroids has nothing left to
  // show and is dropped from the album side (null); its photographs still
  // reach the models' cards through CARD_SHOOTS. `allPhotos` keeps the full
  // list on the copy for anything that needs to see both.
  function albumFacing(s) {
    if (!s || !Array.isArray(s.photos) || !s.photos.some(isPolaroid)) return s;
    const shown = s.photos.filter((p) => photoInAlbum(p, s));
    if (shown.length === s.photos.length) return s;
    if (!shown.length) return null;
    return { ...s, photos: shown, allPhotos: s.photos };
  }

  async function loadShoots() {
    let real = [];
    try { real = await allShoots(); }
    catch { real = []; }
    
    const parseShootDate = (s) => {
      if (!s || !s.date) return (s && s.createdAt) || 0;
      const t = Date.parse(s.date);
      return isNaN(t) ? ((s && s.createdAt) || 0) : t;
    };
    
    const demoList = (window.WPS_DATA && window.WPS_DATA.DEMO_SHOOTS) || window.DEMO_SHOOTS || [];
    const validReal = real.filter(s => s && Array.isArray(s.photos) && s.photos.length > 0);
    demoList.forEach(brandCredit);
    validReal.forEach(brandCredit);
    usingDemo = validReal.length === 0;
    // Merge published (data.js) and local (IndexedDB) shoots by id, local
    // winning, instead of showing one list XOR the other: a browser holding a
    // stale subset locally must never hide albums that are published for
    // everyone else. True demo placeholders (s.demo) still vanish as soon as
    // any real shoot exists.
    const mergedById = new Map();
    demoList.forEach(s => { if (s && s.id && (usingDemo || !s.demo)) mergedById.set(s.id, s); });
    // The newer copy of each album wins — see mergeAlbumCopies. It also
    // carries the published-only fields across (backfillPublishedOnlyFields),
    // without which the studio's own browser is the one place they never appear.
    validReal.forEach(s => {
      if (!s || !s.id) return;
      const pub = mergedById.get(s.id);
      mergedById.set(s.id, pub ? mergeAlbumCopies(s, pub) : s);
    });
    // Deleted albums stay deleted: drop every id tombstoned either in the
    // published data.js (DELETED_IDS) or locally on this device — otherwise
    // the merge above would resurrect a deleted album from whichever side
    // still has a stale copy (cached data.js, another device's IndexedDB).
    const gone = new Set([...((window.WPS_DATA && window.WPS_DATA.DELETED_IDS) || []), ...localTombstones()]);
    gone.forEach(id => mergedById.delete(id));
    const shootsSource = [...mergedById.values()];

    const sorted = [...shootsSource].sort((a, b) => parseShootDate(b) - parseShootDate(a));
    
    if (isAdmin()) {
      SHOOTS = sorted;
      CARD_SHOOTS = sorted;
    } else {
      CARD_SHOOTS = sorted.filter(s => s && !isFutureShoot(s) && s.isPublic !== false);
      SHOOTS = CARD_SHOOTS.map(albumFacing).filter(Boolean);
    }
    if (typeof syncCalendarWithShoots === "function") syncCalendarWithShoots();
  }

  /* ============================================================
     §9 · READING THE PUBLISHED data.js
     What is left here is the reading half: the parsers that turn a
     published data.js back into albums and tombstones. They are used by
     the background refresh at the foot of this file, by the studio's
     publish in admin.js, and lifted verbatim by CI
     (.github/scripts/validate-data.mjs) so that what is tested is what
     browsers actually run — which is why they stay in app.js.
     Publishing itself — the per-shoot merge, the photo uploads and the
     single atomic commit — moved to admin.js with the rest of the
     studio's half.
     ============================================================ */

  // Pull a JSON array out of a data.js source string. Anchors on the quoted
  // JSON key inside WPS_DATA — never a bare identifier like the trailing
  // window.* alias lines (whose `|| []` literal is what a lastIndexOf-based
  // parse used to pick up, reading a full portfolio as empty) — and finds
  // the array's end by string-aware bracket matching instead of trusting
  // whatever "]" happens to be last in the file.
  function parseArrayAfterKey(text, quotedKey) {
    try {
      const key = text.indexOf(quotedKey);
      if (key === -1) return null;
      const start = text.indexOf("[", key);
      if (start === -1) return null;
      let depth = 0, inString = false, escaped = false;
      for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (escaped) { escaped = false; continue; }
        if (c === "\\") { escaped = true; continue; }
        if (c === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (c === "[") depth++;
        else if (c === "]" && --depth === 0) {
          const arr = JSON.parse(text.slice(start, i + 1));
          return Array.isArray(arr) ? arr : null;
        }
      }
      return null;
    } catch { return null; }
  }
  function parseShootsFromDataJs(text) {
    return parseArrayAfterKey(text, '"DEMO_SHOOTS"');
  }
  // The object after a quoted key, string-aware, the same way as the arrays
  // above. Not eval or new Function: the site's CSP has no 'unsafe-eval', so
  // running the fetched file would throw in production.
  // undefined = the key is absent (nothing published yet, a valid state);
  // null = present but unreadable, which the caller must treat as a failure.
  // Reads any JSON value that follows a key in the published file: object,
  // array or number. parseObjectAfterKey only ever handled objects.
  function parseValueAfterKey(text, quotedKey) {
    const at = text.indexOf(quotedKey);
    if (at === -1) return undefined;
    const colon = text.indexOf(":", at + quotedKey.length);
    if (colon === -1) return undefined;
    const rest = text.slice(colon + 1);
    // A published null is an answer too ("no separate figure"): without this a newer one from another device was lost.
    if (/^\s*null\b/.test(rest)) return null;
    const m = rest.match(/^\s*(\{|\[|-?\d)/);
    if (!m) return undefined;
    if (m[1] === "{" || m[1] === "[") {
      const openCh = m[1], closeCh = openCh === "{" ? "}" : "]";
      const start = rest.indexOf(openCh);
      let depth = 0, inStr = false, esc = false;
      for (let i = start; i < rest.length; i++) {
        const c = rest[i];
        if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
        if (c === '"') { inStr = true; continue; }
        if (c === openCh) depth++;
        else if (c === closeCh && --depth === 0) {
          try { return JSON.parse(rest.slice(start, i + 1)); } catch (e) { return undefined; }
        }
      }
      return undefined;
    }
    const num = rest.match(/^\s*(-?\d+(?:\.\d+)?)/);
    return num ? Number(num[1]) : undefined;
  }

  function parseObjectAfterKey(text, quotedKey) {
    const key = text.indexOf(quotedKey);
    if (key === -1) return undefined;
    try {
      const start = text.indexOf("{", key);
      if (start === -1) return null;
      let depth = 0, inString = false, escaped = false;
      for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (escaped) { escaped = false; continue; }
        if (c === "\\") { escaped = true; continue; }
        if (c === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (c === "{") depth++;
        else if (c === "}" && --depth === 0) return JSON.parse(text.slice(start, i + 1));
      }
      return null;
    } catch { return null; }
  }
  // Published deletion tombstones. A data.js from before tombstones existed
  // has no DELETED_IDS key — that is a valid empty list, not a parse failure.
  function parseDeletedIdsFromDataJs(text) {
    if (text.indexOf('"DELETED_IDS"') === -1) return [];
    const arr = parseArrayAfterKey(text, '"DELETED_IDS"');
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  }

  // The pricing/codes panel lives outside this scope, so without an exposed
  // handle its Save button could only ever write to this device — which is how
  // a rate edit came to announce "saved to live site" while every client kept
  // being quoted the old price. Returns whether the publish actually landed so
  // the caller can tell the truth about it.
  window.publishStudioDataToLiveSite = () => publishToLiveSite(SHOOTS);

  // The studio portfolio book lives in book-builder.js and is only loaded when
  // the studio opens it. It draws with the same page engine and PDF writer as
  // the model portfolio, so it borrows them from here rather than keeping a
  // second copy that would drift. Admin-only in practice: nothing here reads
  // or writes anything a visitor could not already get from the page.
  //
  // The page engine itself now lives in pdf-tools.js (§16), so the first eight
  // bindings are forwarded rather than held. admin.js's loadBookBuilder waits
  // for that file before it fetches the builder, so window.WPS_PDF is always
  // there by the time the builder calls one of these.
  window.closeLb = (keep) => closeLb(keep);
  // Phone: "Details & PDFs" opens the info panel to most of the screen (V5).
  const lbOnePage = () => window.matchMedia("(max-width: 767px)").matches;
  const lbDetailsLabel = () => {
    const box = document.getElementById("lightbox"), side = document.getElementById("lightboxSidebar"), btn = document.getElementById("lbDetailsBtn");
    if (!box || !side || !btn || !lbOnePage()) return;
    const there = box.scrollTop > side.offsetTop - 140;
    btn.textContent = there ? "Back to photo" : "Details & PDFs"; btn.setAttribute("aria-expanded", String(there));
  };
  document.getElementById("lightbox")?.addEventListener("scroll", lbDetailsLabel, { passive: true });
  document.getElementById("lbDetailsBtn")?.addEventListener("click", (e) => {
    const box = document.getElementById("lightbox");
    // A phone (v585, the owner: the photo "gets stuck on top" and the details "come down with scroll"): the viewer is
    // one page, so the button goes to the details and back rather than squeezing the photo.
    if (lbOnePage()) {
      const side = document.getElementById("lightboxSidebar");
      const there = box.scrollTop > side.offsetTop - 140;
      box.scrollTo({ top: there ? 0 : Math.max(0, side.offsetTop - 58), behavior: "smooth" });
      return;
    }
    const open = !box.classList.contains("lb-details-open");
    box.classList.toggle("lb-details-open", open);
    e.currentTarget.setAttribute("aria-expanded", String(open));
    e.currentTarget.textContent = open ? "Back to photo" : "Details & PDFs";
  });
  window.WPS_BOOK_API = {
    newPdfPage: (dpi, size) => window.WPS_PDF.newPdfPage(dpi, size),
    photoFocus: (p) => window.WPS_PDF.photoFocus(p),
    loadImage: (src, cache) => window.WPS_PDF.loadPdfImage(src, cache),
    buildPdf: (pages, title, who) => window.WPS_PDF.buildPortfolioPdf(pages, title, who),
    /* A talent's book (Sep 26 2026) reads the model's merged card — the one
       the comp card and the portfolio PDF draw from — so all three agree on
       which photographs are cleared, which contacts show and whether the
       measurements print (an under-18's are already blanked on the card). */
    /* The Vault's signed records, for a production pack's "Talent releases"
       page (v611): who signed which release, when, and the contract's number.
       Names, versions and numbers only — never an email or a phone number. Read
       from this computer's own calendar, so only the studio's device has them. */
    contracts: () => {
      const out = [];
      try {
        const booked = (window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS && window.WPS_DATA.CALENDAR_SETTINGS.bookedDates) || {};
        Object.entries(booked).forEach(([dateKey, list]) => (Array.isArray(list) ? list : []).forEach((b) => {
          if (!b) return;
          const signed = b.agreedContract || b.sigDataUrl || b.agreedToTerms || (b.contractVersion && b.contractVersion !== "Pending Agreement" && b.contractVersion !== "Not Required");
          if (!signed) return;
          const version = String(b.contractVersion || b.agreedContract || "").slice(0, 40);
          const arch = (window.WPS_CONTRACT_ARCHIVE && window.WPS_CONTRACT_ARCHIVE[version] && window.WPS_CONTRACT_ARCHIVE[version].title) || "";
          const what = arch ? arch.replace(/\s*\(.*$/, "").replace(/\s+V\d+(\.\d+)*.*$/, "").slice(0, 60) : (/TFP/i.test(version) ? "Test shoot release" : "Booking contract and release");
          out.push({ name: String(b.name || "").slice(0, 60), role: String(b.requesterRole || "").slice(0, 30), what, version, number: String(b.contractNumber || "").slice(0, 30), dateKey, at: Number(b.createdAt) || 0 });
        }));
      } catch (e) { /* none */ }
      return out.sort((a, b) => (b.dateKey || "").localeCompare(a.dateKey || "")).slice(0, 200);
    },
    talentList: () => {
      try {
        return buildCompCardDisplayList(cardShoots().filter((s) => qualifiesAsCompCard(s)), "type", "Comp Cards", compCardContext())
          .filter((c) => c.modelKey).map((c) => ({ key: c.modelKey, cleared: portfolioPdfPhotos(c).length }));
      } catch (e) { return []; }
    },
    talent: (key) => {
      try {
        const card = buildCompCardDisplayList(cardShoots().filter((s) => qualifiesAsCompCard(s)), "type", "Comp Cards", compCardContext()).find((c) => c.modelKey === key);
        if (!card) return null;
        const facts = window.WPS_PDF && typeof window.WPS_PDF.modelFacts === "function" ? window.WPS_PDF.modelFacts(card) : { stats: [], contacts: [] };
        const cleared = portfolioPdfPhotos(card);
        // The brands of the albums they appear in, for a comp card's "brand experience".
        const brands = [...new Set((card.sourceShootIds || []).map((id) => (cardShoots().find((s) => s && s.id === id) || {}).brand).map((b) => String(b || "").trim()).filter((b) => b && !/^personal project$/i.test(b)))];
        return { key, name: getTalentCleanName(card.talent || card.title), types: modelTypesOf(card).map(modelTypeLabel), photoIds: cleared.map((p) => p.id), photos: cleared.map((p) => ({ id: p.id, angle: p.angle || "", pos: p.objectPosition || "" })), brands, stats: facts.stats || [], contacts: facts.contacts || [] };
      } catch (e) { return null; }
    },
    canvasPng: (canvas) => window.WPS_PDF.pdfCanvasPng(canvas),
    canvasJpeg: (canvas, q) => window.WPS_PDF.pdfCanvasJpeg(canvas, q),
    loadQr: () => window.WPS_PDF.loadQrLibrary(),
    studioMark: () => window.WPS_PDF.studioMark(),
    photoSrc: (p) => photoSrc(p),
    shoots: () => SHOOTS,
    /* A book can take a photograph from the studio's own computer. Shrinking
       it to the site's 1600px keeps the store sane; saving the album it is
       filed under is what lets the studio's ordinary publish upload it, with
       all the care that path already takes. Both were needed only once the
       book could hold something the site has never seen (Sep 2026). */
    resize: (dataUrl, maxDim, q) => resize(dataUrl, maxDim, q),
    webPhoto: (file, maxDim, q) => webPhoto(file, maxDim, q),
    saveShoot: async (rec) => {
      if (!rec || !rec.id) return;
      if (!SHOOTS.some((s) => s && s.id === rec.id)) SHOOTS.push(rec);
      rec.updatedAt = Date.now();
      markUnpublished("albums");
      await putShoot(rec);
    },
    isAdmin: () => isAdmin(),
    esc: (x) => esc(x),
    toast: (m) => toast(m),
    publish: () => publishToLiveSite(SHOOTS),
    liveServices: () => liveServiceLinks(),
    packages: () => (typeof window.getAdminPackages === "function" ? window.getAdminPackages() : []),
    config: () => window.STUDIO_CONFIG || {}
  };

  /* ============================================================
     §10 · LIGHTBOX
     Fullscreen viewer: credits/stats sidebar, angle filters (Model
     Portfolio view), keyboard + touch navigation, focus handling.
     ============================================================ */
  const lb = $("#lightbox"), lbImg = $("#lightboxImg"), lbSidebar = $("#lightboxSidebar"), lbCount = $("#lbCounter");
  let lbList = [], lbIdx = 0, lbReturnFocus = null;
  
  window.toggleLbDiagram = () => {
    const el = document.getElementById("lbDiagramImg");
    if (el) {
      el.style.display = el.style.display === "none" ? "block" : "none";
    }
  };
  // The free comp card, as a box in the model's panel. It is offered when the
  // studio hasn't switched the download off AND at least one photo may go on a
  // comp card — the card itself now shows every photo tagged to the model,
  // whatever its Usage, so "this model has photos" no longer means "this model
  // has a comp card". An admin is told which of the two reasons hid the box,
  // because from the outside they look the same.
  function compCardBoxHtml(shoot) {
    const adminNote = (text) => isAdmin() ? `
      <div class="lb-sidebar-section lb-note lb-note-admin">${text} (only you see this)</div>
    ` : "";
    if (shoot.disableCompCardDownload) return adminNote("Comp card PDF download is switched off for this model");
    if (!compCardPdfPhotos(shoot).length) return adminNote("None of this model's photos are set to Comp Card or Both, so there's no comp card to export. Change their Usage in Upload, then publish");
    // Orientation choice is kept per-shoot (not a single global), so picking
    // Landscape for one model and then opening another — or just stepping to
    // that model's next photo — doesn't silently carry the choice over: the
    // toggle shown always matches what Export will actually produce for THIS
    // model.
    const currentOrient = (window.compCardOrientationByShoot && window.compCardOrientationByShoot[shoot.id]) || "portrait";
    const isPortraitActive = currentOrient !== "landscape";
    return `
      <div class="lb-sidebar-section lb-card lb-export">
        <span class="lb-h" style="margin: 0;"><span>Comp card PDF</span><small>Free</small></span>
        <div class="lb-export-head">
          <div class="lb-seg" id="compCardOrientGroup" role="radiogroup" aria-label="PDF orientation">
            <label class="orient-radio-label${isPortraitActive ? " active" : ""}">
              <input type="radio" name="compCardOrientRadio" value="portrait" ${isPortraitActive ? "checked" : ""} onchange="window.setCompCardOrientation('portrait', this, '${escJs(shoot.id)}')" />
              <span>Portrait</span>
            </label>
            <label class="orient-radio-label${!isPortraitActive ? " active" : ""}">
              <input type="radio" name="compCardOrientRadio" value="landscape" ${!isPortraitActive ? "checked" : ""} onchange="window.setCompCardOrientation('landscape', this, '${escJs(shoot.id)}')" />
              <span>Landscape</span>
            </label>
          </div>
        </div>
        <button class="btn btn-dark btn-block lb-export-btn" onclick="window.triggerCompCardDownload('${escJs(shoot.id)}')">Export comp card PDF</button>
        <p class="lb-note">Supporting photos are picked at random from every photo tagged to this model, so each export is a little different.</p>
      </div>
    `;
  }

  // The portfolio PDF, under the comp card box. Anyone can pick photos by pose
  // and preview a one- or two-page PDF; the studio downloads free, clients
  // download once sales are open and pay by UPI. Two switches gate it: "Show
  // on Model portfolio" (this box, nothing else — the model is on the page
  // either way) and whether any photo may go in a portfolio PDF at all.
  function portfolioPdfBoxHtml(shoot) {
    const adminNote = (text) => isAdmin() ? `
      <div class="lb-sidebar-section lb-note lb-note-admin">${text} (only you see this)</div>
    ` : "";
    if (!showsOnModelPage(shoot, "Model Portfolio")) return adminNote("\"Show on Model portfolio\" is off for this model, so no portfolio PDF is offered here. Turn it on in Upload, then publish");
    const photoCount = portfolioPdfPhotos(shoot).length;
    if (!photoCount) return adminNote("None of this model's photos are set to Portfolio or Both, so there's no portfolio PDF to build. Change their Usage in Upload, then publish");
    const pdfPrice = getPortfolioPdfSettings().price;
    const exportBtn = `<button class="btn btn-dark btn-block lb-export-btn" onclick="window.printModelPortfolio('${escJs(shoot.id)}')">Make portfolio PDF</button>`;
    if (isAdmin()) {
      const emailToBuy = `Clients download it as watermarked PNGs, and email you to buy the PDF${pdfPrice ? ` (₹${pdfPrice})` : ""}.`;
      const salesNote = !getPortfolioPdfSettings().enabled ? emailToBuy
        : !portfolioPdfSalesOpen() ? `${emailToBuy} Add your UPI ID to sell it on the site.`
        : pdfPrice ? `On for clients: they pay ₹${pdfPrice}.` : "On for clients, free.";
      // A full page load rather than an in-app link, so the lightbox closes;
      // the calendar opens the Portfolio PDF panel when it sees #portfolio-pdf.
      const settingsLink = `<a href="/calendar#portfolio-pdf">Portfolio PDF settings →</a>`;
      return `
        <div class="lb-sidebar-section lb-card lb-export">
          <span class="lb-h" style="margin: 0;"><span>Portfolio PDF</span><small>Free for you</small></span>
          ${exportBtn}
          <p class="lb-note">${esc(salesNote)} ${settingsLink}</p>
        </div>
      `;
    }
    const selling = portfolioPdfSalesOpen();
    // Until sales open, the price and the studio's email, to buy it by mail.
    const mail = selling ? "" : portfolioPdfMailLink(getTalentCleanName(shoot.talent) || (shoot.title || "").trim());
    return `
      <div class="lb-sidebar-section lb-card lb-export">
        <span class="lb-h" style="margin: 0;"><span>Portfolio PDF</span>${pdfPrice && (selling || mail) ? `<small>₹${pdfPrice}</small>` : ""}</span>
        ${exportBtn}
        <p class="lb-note">${selling ? "Pick your photos and download a PDF of 1 to 3 pages to send to casting directors and designers." : `Pick your photos and lay out 1 to 3 pages. Free to download as images, with a watermark. ${mail ? `To buy the PDF without it${pdfPrice ? ` for ₹${pdfPrice}` : ""}, email ${mail}.` : "The PDF without it isn't on sale yet."}`}</p>
      </div>
    `;
  }

  function renderLbSidebar(p) {
    const shoot = cardShoots().find(x => x.id === p.shootId) || p.shoot;
    if (!shoot) return "";
    const isCc = (shoot.type === "Selective Collaboration (TFP)" || shoot.type === "Test Shoot" || shoot.isCompCard) && isCurrentlyCompCardView();
    
    // Parse social handle
    let igHtml = "";
    const viewSurface = isCurrentlyCompCardView() ? "CompCard" : "Home";
    if (shoot.instagram && shouldShowField(shoot, "Instagram") && showRep(shoot, "ModelInstagram", viewSurface)) {
      const handles = compCardOwnHandles(shoot, shoot.instagram.split(",").map(x => x.trim()).filter(Boolean), isIgHandle);
      if (handles.length) {
        const links = handles.map(h => {
          let url = h;
          let label = h;
          if (!/^https?:\/\//i.test(h)) {
            const clean = h.replace(/^@/, "");
            url = `https://instagram.com/${clean}`;
            label = `@${clean}`;
          } else {
            try {
              const urlObj = new URL(h);
              const cleanPath = urlObj.pathname.replace(/^\/|\/$/g, "");
              if (cleanPath && !cleanPath.includes("/")) {
                label = `@${cleanPath}`;
              } else {
                label = `@${cleanPath.split("/").pop() || h}`;
              }
            } catch {
              label = h;
            }
          }
          return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-text); text-decoration: none; margin-right: 14px; display: inline-block;">${esc(label)}</a>`;
        }).join("");
        igHtml = links;
      }
    }

    let kavyarHtml = "";
    // The model's Kavyar answers to its own switch for this surface, as their Instagram does (v585, names only): the old
    // "Show Kavyar" tick alone let a link out that every new switch said off.
    if (shoot.kavyar && shouldShowField(shoot, "Kavyar") && showRep(shoot, "ModelKavyar", viewSurface)) {
      const handles = compCardOwnHandles(shoot, shoot.kavyar.split(",").map(x => x.trim()).filter(Boolean), isKavyarHandle);
      if (handles.length) {
        const links = handles.map(h => {
          let url = h;
          let label = h;
          if (!/^https?:\/\//i.test(h)) {
            url = `https://kavyar.com/${h}`;
            label = `Kavyar: ${h}`;
          } else {
            try {
              const urlObj = new URL(h);
              const cleanPath = urlObj.pathname.replace(/^\/|\/$/g, "");
              label = `Kavyar: ${cleanPath.split("/").pop() || h}`;
            } catch {
              label = "Kavyar";
            }
          }
          return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-text); text-decoration: none; margin-right: 14px; display: inline-block;">${esc(label)}</a>`;
        }).join("");
        kavyarHtml = links;
      }
    }

    // Which book the model is cast from. Deliberately outside the stats HUD
    // below and outside its "Show stats" toggle: hiding a model's
    // measurements is a privacy choice, but the kind of work they model for
    // is the headline of the card and stays visible either way.
    const modelTypeHtml = isCc ? modelTypeBadgesHtml(shoot, "margin-bottom: 14px;") : "";
    // Current representation — on a unified comp card this is the newest
    // album's agency (buildCompCardDisplayList picks it newest-first), so a
    // model who moved agencies between shoots shows where they are now.
    const repRows = [];
    if (isCc && shoot.agency && showRep(shoot, "Agency", "CompCard")) {
      const agSub = visibleAgencyLinks(shoot, "CompCard").map(l => `<a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${l.kind === "email" ? "" : " ↗"}</a>`).join("");
      repRows.push(`<div class="lb-credit"><dt>Agency</dt><dd><span class="lb-person">${esc(shoot.agency)}</span>${agSub ? `<span class="lb-person lb-person-sub">${agSub}</span>` : ""}</dd></div>`);
    }
    // Strictly opt-in, even for admins: it is the model's personal email.
    if (isCc && shoot.modelEmail && showRep(shoot, "Email", "CompCard")) {
      repRows.push(`<div class="lb-credit"><dt>Email</dt><dd><span class="lb-person"><a href="mailto:${esc(shoot.modelEmail)}">${esc(shoot.modelEmail)}</a></span></dd></div>`);
    }
    const agencyHtml = repRows.length ? `<dl class="lb-credits lb-credits-top">${repRows.join("")}</dl>` : "";

    // Agency Model Stats HUD Card (Album Space #4 Redesign with Smart Fallback)
    let statsHtml = "";
    const hasStats = shoot.height || shoot.chest || shoot.waist || shoot.hips || shoot.shoes || shoot.modelHair || shoot.modelEyes || shoot.modelSize;
    // One card, one answer: measurements on the page and in this panel follow
    // "Show stats on Comp Cards". "Show stats on Model Portfolio" still
    // decides whether they print inside the portfolio PDF.
    const statsAllowedHere = shoot.showStatsOnCompCard !== false;
    if (isCc && hasStats && statsAllowedHere) {
      const statItems = [
        ["Height", statText("height", shoot.height)],
        [chestLabelOf(shoot), statText("chest", shoot.chest)],
        ["Waist", statText("waist", shoot.waist)],
        ["Hips", statText("hips", shoot.hips)],
        ["Shoes", statText("shoes", shoot.shoes)],
        ["Hair", shoot.modelHair],
        ["Eyes", shoot.modelEyes],
        ["T-shirt", shoot.modelSize]
      ].filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`);
      statsHtml = `
        <div class="lb-sidebar-section lb-card lb-stats-card">
          <div class="lb-h"><span>Measurements</span></div>
          <dl class="lb-stats">${statItems.join("")}</dl>
        </div>
      `;
    }

    // No pose label and no pose filter in this panel: poses are a tool for
    // building the portfolio PDF, not a way to browse a model's card, and the
    // merged panel is the comp card panel plus the portfolio PDF box.

    // Credits as one definition list: the role on the left, the people on the
    // right. Models first, then the crew, then where it was shot.
    const isCcPage = !!shoot.isCompCard;
    const groups = [];
    const addGroup = (label, val, opts = {}) => {
      if (!val || val === "—") return;
      const items = String(val).split(",").map(x => x.trim()).filter(Boolean);
      if (!items.length) return;
      const rendered = items.map(item => {
        let html = isCcPage ? esc(getTalentCleanName(item)) : renderCreditLinks(item, ";", !!opts.plain, (opts.allowFor && opts.allowFor(item)) || opts.allow || crewHandleOk(shoot));
        // A model line with no link of its own borrows the album's handle.
        if (opts.attachIg && igHtml && !html.includes("href=") && !html.includes("@")) html += ` <span class="lb-ig">${igHtml}</span>`;
        return `<span class="lb-person">${html}</span>`;
      });
      groups.push({ label: (items.length > 1 && opts.plural) ? opts.plural : label, rendered });
    };
    const hasTalent = !!(shoot.talent && shoot.talent !== "—");
    // "Talent" everywhere, the owner's word (Sep 25 2026, audit L17): the cards
    // and credits already said it; this viewer said "Model".
    if (hasTalent) addGroup("Talent", shoot.talent, { plural: "Talent", attachIg: true, allow: modelHandleOk(shoot, viewSurface) });
    /* The agency that represents the model, credited here as it is on a model's own card (v625, the owner, looking at a
       test shoot's viewer: "why is the modeling agency name and link not coming … this screen should show credit to
       everyone"). The viewer only ever drew it on the comp card view, so an album's agency was never shown whatever the
       studio ticked. Each part answers to its own switch for this surface (names only until the studio ticks a detail
       on, v585): the name to "Agency", each link to its own. A comp card view still draws it above, with the stats. */
    if (!isCc && shoot.agency && showRep(shoot, "Agency", viewSurface)) {
      const agLinks = visibleAgencyLinks(shoot, viewSurface).map(l => `<a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${l.kind === "email" ? "" : " ↗"}</a>`).join("");
      groups.push({ label: "Agency", rendered: [`<span class="lb-person">${esc(shoot.agency)}</span>`, ...(agLinks ? [`<span class="lb-person lb-person-sub">${agLinks}</span>`] : [])] });
    }
    // Each credited person answers to their own choice on "Where it shows" (crewShow).
    if (shoot.client && crewShown(shoot, "client")) addGroup("Brand", shoot.client, { allow: crewLinkOk(shoot, "client") });
    if (shoot.photographer || shoot.secondaryPhotographers) {
      const second = crewNames(shoot, "secondaryPhotographers");
      const seconds = String(second || "").split(",").map((x) => x.trim()).filter(Boolean);
      addGroup("Photography", [photographerCredit(shoot.photographer), second].filter(Boolean).join(", "),
        { allowFor: (item) => (seconds.includes(item) ? crewLinkOk(shoot, "secondaryPhotographers") : null) });
    }
    [["mentor", "Mentor", { plural: "Mentors" }], ["artDirector", "Art direction"], ["stylist", "Styling"], ["hair", "Hair"], ["mua", "Make-up"], ["videographer", "Video"]]
      .forEach(([role, label, extra]) => { if (shoot[role]) addGroup(label, crewNames(shoot, role), { ...(extra || {}), allow: crewLinkOk(shoot, role) }); });
    if (shoot.credits && shouldShowField(shoot, "Credits") && otherCreditsShown(shoot)) addGroup("Also", shoot.credits, { plain: true });
    // Where it was shot. The studio's own profiles used to ride along on this
    // row, and unlabelled under a location — two rows below the model's name,
    // where the model has handles of their own — they read as the model's or
    // the venue's. They get a row of their own at the foot of the list now,
    // with the studio named. The links are named by platform: the Kavyar URL
    // ends in a random id, so there is no handle worth showing there.
    const cfg = window.STUDIO_CONFIG || {};
    const studioLinkHtml = (href, platform) =>
      `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(cfg.studioName || "the studio")} on ${platform}" aria-label="${esc(cfg.studioName || "the studio")} on ${platform} (opens in a new tab)">${platform} ↗</a>`;
    const locBits = [];
    if (shoot.location && shoot.location !== "—" && shouldShowField(shoot, "Location")) locBits.push(`<span class="lb-person">${renderCreditLinks(shoot.location, ";", false, crewHandleOk(shoot))}</span>`);
    if (locBits.length) groups.push({ label: "Location", rendered: locBits });
    const studioLinks = [];
    if (cfg.instagram) studioLinks.push(studioLinkHtml(cfg.instagram, "Instagram"));
    if (cfg.kavyar) studioLinks.push(studioLinkHtml(cfg.kavyar, "Kavyar"));
    // The model's own handles, unless the model line already links out.
    // Each platform is left out only if the model's own line already links to THAT platform: an Instagram link in the name
    // does not stand in for their Kavyar, and the other way round.
    const talentLine = hasTalent && groups[0] ? groups[0].rendered.join("") : "";
    const ownSocials = [/instagram\.com/i.test(talentLine) ? "" : igHtml, /kavyar\.com/i.test(talentLine) ? "" : kavyarHtml].filter(Boolean);
    if (ownSocials.length) {
      groups.push({ label: "Socials", rendered: ownSocials.map(h => `<span class="lb-person">${h}</span>`) });
    }
    if (shoot.pdfUrl && shouldShowField(shoot, "Pdf")) {
      groups.push({ label: "Publication", rendered: [`<span class="lb-person"><a href="${esc(safeHref(siteFile(shoot.pdfUrl)))}" download>Download PDF ↗</a></span>`] });
    }
    // One model on the album and a comp card exists for them: point at it.
    // The share link is the same slug form the Share button hands out.
    const soloModel = hasTalent && shoot.talent.split(",").map(x => x.trim()).filter(Boolean).length === 1;
    // …and that card has photos on it: a model with none has no card, so the
    // link would lead to "Album not found". Any photo counts, because since
    // v415 a card carries every photo tagged to the model whatever its Usage.
    // Testing for a comp-card photo here (as this did) hid the link from a
    // model whose work is all Portfolio Only, though their card exists.
    const hasCompCard = soloModel && !isCcPage && showsOnModelPage(shoot, "Comp Cards")
      // Compared as slugs, because that is how the link resolves: a second
      // album of the same model typed in a different case used to fail this
      // test and hide a link to a card that exists.
      && cardShoots().some((x) => showsOnModelPage(x, "Comp Cards")
        && slugify(getTalentCleanName(x.talent)) === slugify(getTalentCleanName(shoot.talent))
        && (x.photos || []).length);
    if (hasCompCard) {
      const modelName = getTalentCleanName(shoot.talent);
      const slug = slugify(modelName);
      if (slug) groups.push({ label: "Model portfolio", rendered: [`<span class="lb-person"><a href="/share/?a=comp-card-${encodeURIComponent(slug)}">View ${esc(modelName)}’s model portfolio ↗</a><small class="lb-person-note">All their photographs in one place, with the PDFs the studio offers for them. <a href="${esc(compCardsHref())}" data-link>See all model portfolios ↗</a></small></span>`] });
    }
    // Last row, below every credit that belongs to the shoot: these links are
    // the studio's own, not a credit for the work, and naming the studio on
    // the row is what tells a visitor whose profiles they are.
    if (studioLinks.length) {
      groups.push({
        label: "Follow",
        rendered: [`<span class="lb-person">${esc(cfg.studioName || "The studio")}</span><span class="lb-person lb-person-sub lb-studio-links">${studioLinks.join("")}</span>`]
      });
    }
    /* What the people in these photographs said about making them.

       The album's own page has carried this since v479 and the viewer did
       not, which the studio found the moment they tied their first real
       testimonial to a shoot: the viewer is where a visitor actually spends
       their time, reading the credits beside a photograph, and the one place
       the words were missing. Same source as everywhere else — the
       testimonials store, matched on the shoot the studio picked — plus
       anything an older build attached to the album itself. */
    /* Which shoot's words belong beside THIS photograph.

       `shoot` above is what the viewer was opened from, and on a model's card
       that is the card itself — a synthetic thing whose id is
       "comp-card-<name>". A testimonial is tied to a real shoot, and a real
       shoot id never equals a synthetic one, so matching on `shoot.id` here
       found nothing and the viewer on every model card showed no testimonial
       at all, while the card's own body showed them correctly. That is the
       same trap the comment on sourceShootIds names; the body was fixed for it
       and this was not.

       A photograph on a card carries `parent`: the album it was actually taken
       from. That is the right shoot to ask about, and it is better than the
       card's whole set — open a photograph from the March shoot and you get
       what was said about March, open one from September and you get
       September. So the duplicate never arises here, and no fold is needed. */
    const quoteShootId = (p.parent && p.parent.id) || shoot.id;    const lbQuotes = [
      ...storedTestimonials()
        .filter((t) => t.shootId === quoteShootId)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .map((t) => ({ quote: t.quote, by: [t.by, t.role].filter(Boolean).join(", "), rating: t.rating })),
      ...(shoot.testimonials || [])
    ];
    const quotesHtml = lbQuotes.length ? `
      <div class="lb-sidebar-section lb-quotes">
        <p class="lb-quotes-label">In their words</p>
        ${lbQuotes.map((t) => `
          <blockquote class="lb-quote">${esc(t.quote)}
            <cite>— ${esc(t.by || "Anonymous")}</cite>${t.rating ? starRow(t.rating, `Rated ${t.rating} out of 5`) : ""}
          </blockquote>`).join("")}
      </div>` : "";

    const creditRows = (list) => `<dl class="lb-credits">${list.map(g => `<div class="lb-credit"><dt>${esc(g.label)}</dt><dd>${g.rendered.join("")}</dd></div>`).join("")}</dl>`;
    /* The quotes are kept OUT of this, and placed on their own line in the
       panel below, because a model card's viewer drops the credit rows on
       purpose — a card is one model, not a crew list — and the quotes were
       riding along inside them. That, not the shoot id, was why the viewer on
       a model card showed no testimonial: the block was built correctly and
       then thrown away by `isCc ? "" : creditsHtml`. */
    const creditsHtml = groups.length ? creditRows(groups) : "";
    // Lighting diagram
    let diagHtml = "";
    if (shoot.lightingDiagram && (shoot.lightingDiagramVisibility === "public" || isAdmin())) {
      diagHtml = `
        <div class="lb-sidebar-section" style="margin-top: 10px;">
          <button class="btn btn-ghost btn-block" style="font-size: var(--font-xs); height: auto; padding: 8px;" onclick="window.toggleLbDiagram()">
            View Lighting Setup
          </button>
          <div id="lbDiagramImg" style="display:none; margin-top:12px; border:1px solid var(--line); padding:10px; background:var(--bone); border-radius:4px;">
            <img src="${esc(siteFile(shoot.lightingDiagram))}" style="max-width:100%; height:auto;" alt="Lighting setup" />
          </div>
        </div>
      `;
    }

    // Both PDFs, one under the other: the free comp card first, then the
    // portfolio PDF built by pose. Which boxes appear is decided by this
    // model's switches and photos and never by the address — the two used to
    // live on two different pages, which is the whole point of the merge.
    let pdfBtnHtml = "";
    if (isCc) {
      // printCompCard and printModelPortfolio resolve a synthetic album (one
      // with no id in SHOOTS) through this.
      window.currentCompCardShootObj = shoot;
      pdfBtnHtml = compCardBoxHtml(shoot) + portfolioPdfBoxHtml(shoot);
    }

    const disclaimerHtml = isCc ? `
      <p class="lb-disclaimer">To book this talent, connect through their social channels or their representing agency. The photos on this model portfolio were made by Prateek Saxena (nerdyphotographer.in).</p>
    ` : "";

    const metaBits = isCc ? [] : [
      // A photo tagged with its own kind of work says so, rather than the
      // album's Activity: a fitness look in a fashion album is fitness.
      lookByKey.has(p.look) ? `<div><dt>Kind of work</dt><dd>${esc(lookLabel(p.look))}</dd></div>`
        : shoot.activity ? `<div><dt>Activity</dt><dd>${esc(shoot.activity)}</dd></div>` : "",
      shoot.season ? `<div><dt>Season</dt><dd>${esc(shoot.season)}</dd></div>` : ""
    ].filter(Boolean);
    // Comp card panel: every social we have for the model, from the album
    // fields and the model credit alike (same list the PDF prints).
    const socialsHtml = (() => {
      const links = visibleModelLinks(shoot, "CompCard");
      if (!links.length) return "";
      return creditRows([{ label: "Socials", rendered: links.map(l => `<span class="lb-person"><a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${l.kind === "email" ? "" : " ↗"}</a></span>`) }]);
    })();
    return `
      <div class="lb-panel">
        <header class="lb-head">
          <span class="eyebrow lb-eyebrow">${isCc ? "Model portfolio" : p.gridLook ? esc(lookLabel(p.gridLook)) : esc([shoot.brand, publicShootType(shoot)].filter((v) => v && v !== "Personal Project").join(" · "))}</span>
          <h2 class="lb-title">${esc(getTalentCleanName(shoot.talent || shoot.title))}</h2>
          ${p.albumHref ? `<a href="${esc(p.albumHref)}" data-link class="link-arrow lb-album-link">See the full album →</a>` : ""}
          ${modelTypeHtml}
          ${shoot.description ? `<p class="lb-desc">${esc(shoot.description)}</p>` : ""}
        </header>
        ${metaBits.length ? `<dl class="lb-meta">${metaBits.join("")}</dl>` : ""}
        ${isCc ? socialsHtml : ""}
        ${agencyHtml}
        ${statsHtml}
        ${isCc ? "" : creditsHtml}
        ${quotesHtml}
        ${diagHtml}
        ${pdfBtnHtml}
        ${disclaimerHtml}
        ${(() => {
          if (!isAdmin()) return "";
          // Unified comp-card/portfolio "albums" are synthetic — they merge
          // several real shoots and their id doesn't exist in storage. Edit
          // and delete must target the REAL underlying shoots, so list one
          // row per original shoot (single-shoot albums get one plain row).
          const targets = (shoot.originalShoots && shoot.originalShoots.length) ? shoot.originalShoots : [shoot];
          // A model's shoots usually all carry the model's name as title, so
          // titles alone render as identical-looking duplicate rows. Label
          // each row with what actually distinguishes the shoots: season (or
          // date), activity, and photo count.
          const fmtDate = (t) => { const d = new Date(t.date); return isNaN(d) ? (t.season || t.date || "") : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
          const many = targets.length > 1;
          // Newest first, as the card itself orders them: the first row is the
          // album the agency, stats and socials are read from.
          const rows = targets.map((t, i) => `
              <div class="lb-admin-album">
                <div class="lb-admin-album-main">
                  <span class="lb-admin-album-name">${esc(t.title || t.talent || "Untitled")}</span>
                  <span class="lb-admin-album-meta">${esc(fmtDate(t))}${t.activity ? " · " + esc(t.activity) : ""} · ${(t.photos || []).length} photo${(t.photos || []).length === 1 ? "" : "s"}${many && i === 0 ? ' · <em>newest, supplies the details</em>' : ""}</span>
                </div>
                <div class="lb-admin-album-actions">
                  <button class="linkish work-edit" data-id="${t.id}">Edit details →</button>
                  <button class="linkish muted work-delete" data-id="${t.id}" data-title="${esc(t.title || t.talent || "")}${many ? ` — ${esc(fmtDate(t))}` : ""}">Delete →</button>
                </div>
              </div>`).join("");
          return `
            <div class="lb-sidebar-section lb-admin">
              <h4 class="lb-h"><span>Admin</span><small>${many ? `${targets.length} albums feed this card · ` : ""}only you see this</small></h4>
              ${rows}
            </div>
          `;
        })()}
      </div>
    `;
  }

  // An open photo is a step the Back button can undo. Without this, Back with a
  // photo open ran the router: the page underneath changed while the photo
  // stayed on top of it, and closing it left the visitor on a different page
  // (reported in the Sep 2026 audit; on a phone, Back is how people close
  // things). The entry keeps the same address — a photo has no address of its
  // own — so Back means "close this", and the page under it never moves.
  let lbHistoryEntry = false;
  function openLb(list, idx) {
    { const box = document.getElementById("lightbox"); if (box) box.scrollTop = 0; }
    if (!list || !list.length) return;   // nothing to show is not a lightbox
    lbReturnFocus = document.activeElement;
    lbList = list; lbIdx = idx; paintLb(); lb.hidden = false;
    document.body.style.overflow = "hidden"; $("#lightboxClose").focus();
    if (!lbHistoryEntry) {
      lbHistoryEntry = true;
      try { history.pushState({ wpsLightbox: true }, "", location.href); } catch {}
    }
  }
  // A logShootView() beacon fired here on every lightbox open, naming the shoot
  // and its talent to the never-deployed Render host. Removed with the rest of
  // that backend (v443). Which shoots get looked at is a question for Google
  // Analytics, which the site already loads.
  /* Stepping between photos used to assign lbImg.src directly, which makes the
     browser drop the photo on screen and render an EMPTY frame until the next
     one has downloaded and decoded — the flash/stutter on every next/prev.
     Instead: decode the next photo off-screen first, keep the current one
     visible meanwhile, and only then swap. Neighbours are prefetched so the
     common case (arrow/swipe through an album) is an instant swap.
     `lbPaintToken` discards a slow decode that a newer step has overtaken —
     without it, holding the arrow key down lands you on whichever photo
     happened to decode last rather than the one you stopped on. */
  const LB_SIZES = "100vw";
  let lbPaintToken = 0;

  function preloadLbNeighbours() {
    if (lbList.length < 2) return;
    [lbIdx + 1, lbIdx - 1].forEach((i) => {
      const p = lbList[(i + lbList.length) % lbList.length];
      const src = photoSrc(p);
      if (!src) return;
      const im = new Image();
      im.decoding = "async";
      const ss = srcsetValue(p);
      if (ss) { im.sizes = LB_SIZES; im.srcset = ss; }
      im.src = src;
    });
  }

  async function paintLbImage(p) {
    const token = ++lbPaintToken;
    const src = photoSrc(p);
    if (!src) return;
    const ss = srcsetValue(p);

    const apply = () => {
      if (token !== lbPaintToken) return false;   // a newer step won the race
      if (ss) { lbImg.sizes = LB_SIZES; lbImg.srcset = ss; }
      else { lbImg.removeAttribute("srcset"); lbImg.removeAttribute("sizes"); }
      lbImg.src = src;
      // Its own frame number, so each photo is not announced with the same
      // words as the one before it (Sep 2026 audit, G17).
      lbImg.alt = p.caption || altFor(p.shoot, lbIdx + 1);
      lbImg.style.objectPosition = "center";
      return true;
    };

    const next = new Image();
    next.decoding = "async";
    if (ss) { next.sizes = LB_SIZES; next.srcset = ss; }
    next.src = src;

    // Already cached (the usual case once neighbours are prefetched): swap now,
    // no waiting and no loading state to flicker.
    if (next.complete) { apply(); preloadLbNeighbours(); return; }

    // Only show the loading state if the wait is long enough to notice —
    // flashing it on every cached step would be its own kind of jitter. An
    // already-decoded photo returns above and never reaches this timer.
    //
    // 140ms was too patient on a phone: a tap that lands mid-download gets no
    // acknowledgement at all for a seventh of a second, on top of however long
    // the photo itself takes, so the tap reads as ignored and gets repeated —
    // which skips a photo, because the first tap did register. 60ms is still
    // above the threshold where a cached-but-not-instant step would flicker.
    const slowTimer = setTimeout(() => {
      if (token === lbPaintToken) lb.classList.add("lb-loading");
    }, 60);

    try {
      if (next.decode) await next.decode();
      else await new Promise((res) => { next.onload = res; next.onerror = res; });
    } catch (e) {
      // Decode failed (broken/missing file) — swap anyway so the global image
      // error handler can retry and show its placeholder.
    }

    clearTimeout(slowTimer);
    if (apply()) lb.classList.remove("lb-loading");
    preloadLbNeighbours();
  }

  function paintLb() {
    const p = lbList[lbIdx]; if (!p) return;
    paintLbImage(p);
    lbSidebar.innerHTML = renderLbSidebar(p);
    lbCount.textContent = `${lbIdx + 1} / ${lbList.length}`;
    // Read out as words, and politely, when the photo changes (G17).
    lbCount.setAttribute("aria-label", `Photo ${lbIdx + 1} of ${lbList.length}`);
    lbCount.setAttribute("aria-live", "polite");

    // Wire edit & delete buttons inside the lightbox sidebar if in admin mode.
    // Buttons carry data-id of the REAL underlying shoot (unified comp-card /
    // portfolio albums are synthetic and can't be edited or deleted directly).
    if (isAdmin()) {
      const shoot = SHOOTS.find(x => x.id === p.shootId) || p.shoot;
      if (shoot) {
        lbSidebar.querySelectorAll(".work-edit").forEach(btn => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            closeLb(true);   // Edit navigates next
            history.pushState(null, "", `/upload?edit=${btn.dataset.id || shoot.id}`);
            render();
          });
        });
        lbSidebar.querySelectorAll(".work-delete").forEach(btn => {
          btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const targetId = btn.dataset.id || shoot.id;
            const targetName = btn.dataset.title || shoot.title || shoot.talent;
            if (confirm(deleteAlbumQuestion(targetName))) {
              closeLb(true);   // Delete re-renders next
              await delShoot(targetId);
              await loadShoots();
              toast(`Deleted "${targetName}".`);
              render();
              await publishToLiveSite(SHOOTS, { deletedIds: [targetId] });
            }
          });
        });
      }
      // The photo's full-size original: download, or add one (admin.js, v633).
      if (window.WPS_ADMIN && typeof window.WPS_ADMIN.paintOriginal === "function") window.WPS_ADMIN.paintOriginal(lbSidebar, p);
    }

    // A link in the panel ("See the full album", "See all models' comp cards")
    // leaves the page: the router follows it, and the viewer must not stay open
    // on top of the page it leads to.
    lbSidebar.querySelectorAll("a[data-link]").forEach((a) => a.addEventListener("click", () => closeLb(true)));  // the link navigates next
  }
  function stepLb(d) { if (!lbList.length) return; lbIdx = (lbIdx + d + lbList.length) % lbList.length; paintLb(); }
  // keepHistory: the caller is about to navigate (a sidebar link, Edit,
  // Delete), so leave the history alone — stepping back here would land the
  // synthetic pop in the middle of that navigation and undo it.
  // Published because the shells' own markup calls window.closeLb(); a shell
  // served from a stale cache still carries that attribute.
  function closeLb(keepHistory) {
    lbPaintToken++;                 // cancel any decode still in flight
    lb.classList.remove("lb-details-open");
    document.getElementById("lbDetailsBtn")?.setAttribute("aria-expanded", "false");
    lb.classList.remove("lb-loading");
    lb.hidden = true; lbImg.src = ""; document.body.style.overflow = "";
    // Return focus to the thumbnail/card that opened the viewer.
    if (lbReturnFocus && document.contains(lbReturnFocus)) { try { lbReturnFocus.focus(); } catch {} }
    lbReturnFocus = null;
    if (lbHistoryEntry) {
      lbHistoryEntry = false;
      // Closing by hand spends the entry Back would have spent, so one Back
      // press still leaves the album rather than doing nothing first.
      if (!keepHistory) { lbClosingByHand = true; try { history.back(); } catch { lbClosingByHand = false; } }
    }
  }
  // Set while the line above walks history back; the router ignores that one
  // pop, because the view it would repaint is the one already on screen.
  let lbClosingByHand = false;
  function initLightbox() {
    // Simple focus trap: keep Tab within the lightbox while it's open.
    // Links too: the trap counted only buttons, so the side panel's links —
    // the model's Instagram, their model portfolio, the studio's own — could
    // never be reached with a keyboard (Sep 2026 audit).
    trapTabKey(lb, 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
    $("#lightboxClose").addEventListener("click", (e) => { e.stopPropagation(); closeLb(); });
    /* "← Close Viewer" is written into every shell as onclick="window.closeLb()",
       and closeLb lives inside this module — so the attribute called something
       that did not exist and the button did nothing at all, on all nine pages.
       Wired here rather than trusted to the attribute, and the name is also
       published so an older cached shell's onclick finds it. */
    document.querySelectorAll('[onclick*="closeLb"]').forEach((el) => {
      el.removeAttribute("onclick");
      el.addEventListener("click", (e) => { e.stopPropagation(); closeLb(); });
    });
    $("#lbPrev").addEventListener("click", (e) => { e.stopPropagation(); stepLb(-1); });
    $("#lbNext").addEventListener("click", (e) => { e.stopPropagation(); stepLb(1); });
    // Close only on a genuine backdrop click — never when the click lands on the
    // nav buttons, close button, image, caption, sidebar, or counter (or their children).
    lb.addEventListener("click", (e) => {
      if (e.target.closest(".lightbox-nav, .lightbox-close, .lightbox-figure, .lightbox-counter, .lightbox-sidebar, #lightboxSidebar, .lb-sidebar-section, .lightbox-main")) return;
      if (e.target === lb || e.target.classList.contains("lightbox")) {
        closeLb();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (lb.hidden) return;
      // A radio, a text box or a select inside the viewer owns its own arrow
      // keys: stepping the photo instead is what made Landscape unreachable
      // from the keyboard on the comp-card export (Sep 2026 audit).
      const t = e.target;
      const typing = t && (t.matches("input, select, textarea, [contenteditable]") || t.closest("[role='radiogroup']"));
      if (typing && e.key !== "Escape") return;
      if (e.key === "Escape") closeLb(); else if (e.key === "ArrowLeft") stepLb(-1); else if (e.key === "ArrowRight") stepLb(1); });

    // Touch swipe support for lightbox on mobile — scoped to the image/nav
    // area (.lightbox-main), not the whole overlay: attaching to `lb` meant a
    // diagonal scroll gesture inside the scrollable credits/stats sidebar
    // could register as a left/right swipe and jump to the next photo.
    let touchStartX = 0, touchStartY = 0;
    let touchEndX = 0;
    let lastSwipeAt = 0;
    const lbMain = $(".lightbox-main") || lb;
    lbMain.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].screenX; touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });
    lbMain.addEventListener("touchend", (e) => {
      touchEndX = e.changedTouches[0].screenX;
      const diff = touchEndX - touchStartX;
      if (Math.abs(diff) < 1.5 * Math.abs(e.changedTouches[0].screenY - touchStartY)) return;   // mostly up or down: a scroll
      if (diff < -50) { lastSwipeAt = Date.now(); stepLb(1); }       // Swipe left -> Next
      else if (diff > 50) { lastSwipeAt = Date.now(); stepLb(-1); }  // Swipe right -> Prev
    }, { passive: true });

    // Tapping the photo itself steps it: right half forward, left half back.
    //
    // Until now the only ways forward on a phone were a >50px swipe or one of
    // two 44px arrows pinned to the screen edges — which is where iOS and
    // Android put their own back/forward edge gestures, so taps aimed at
    // "next" routinely hit nothing at all. Tapping the picture did nothing
    // either, so the photo appeared frozen and the tap got repeated. That is
    // the part a loading spinner could never fix: those taps were not slow,
    // they were never reaching a handler.
    //
    // The figure fills the viewport between the header and the caption, so
    // this turns nearly the whole screen into the control.
    const lbFigure = $(".lightbox-figure");
    if (lbFigure) {
      lbFigure.addEventListener("click", (e) => {
        // Never hijack a real control that happens to sit over the photo.
        if (e.target.closest("button, a, input, select, textarea")) return;
        // A swipe can still emit a click on touchend; without this the two
        // handlers would both fire and skip two photos per gesture.
        if (Date.now() - lastSwipeAt < 500) return;
        const r = lbFigure.getBoundingClientRect();
        if (!r.width) return;
        stepLb(e.clientX - r.left > r.width / 2 ? 1 : -1);
      });
    }
  }

  /* ============================================================
     §11 · SITE CHROME — overlay nav, admin & theme controls
     ============================================================ */
  const menuBtn = $("#menuBtn"), overlay = $("#navOverlay");
  function toggleMenu(open) {
    const o = open ?? !overlay.classList.contains("open");
    overlay.classList.toggle("open", o);
    overlay.setAttribute("aria-hidden", String(!o));
    menuBtn.setAttribute("aria-expanded", String(o));
    menuBtn.setAttribute("aria-label", o ? "Close menu" : "Open menu");
    document.body.style.overflow = o ? "hidden" : "";
    // Fixed bars (the booking page's "Total payable / Submit" bar, the
    // upload page's publish bar) sit at the same layer as the menu and were
    // left floating over its footer while it was open. The stylesheet hides
    // them under this class.
    document.body.classList.toggle("menu-open", o);
    const header = $(".site-header");
    if (header) {
      header.classList.toggle("menu-open", o);
    }
    // Focus management: into the menu on open, back to the button on close.
    if (o) {
      const firstLink = overlay.querySelector(".nav-links a");
      setTimeout(() => firstLink?.focus(), 60);
    } else if (document.activeElement && overlay.contains(document.activeElement)) {
      menuBtn.focus();
    }
  }
  // Global safety net for images that fail to load (a stale cache, a photo
  // that didn't publish, or a transient GitHub Pages hiccup). Rather than
  // leaving a browser "broken image" icon, retry once with a cache-bust and,
  // if it still fails, swap in a subtle inline placeholder so the layout holds.
  function initImageErrorHandling() {
    const PLACEHOLDER =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='500'>` +
        `<rect width='100%' height='100%' fill='#1a1917'/>` +
        `<g fill='none' stroke='#4a473f' stroke-width='6' stroke-linecap='round'>` +
        `<circle cx='200' cy='215' r='52'/><path d='M200 178v-16M200 268v16M163 215h-16M363-148'/>` +
        `<path d='M120 330h160'/></g>` +
        `<text x='50%' y='400' fill='#6b665c' font-family='monospace' font-size='18' text-anchor='middle'>image unavailable</text></svg>`
      );
    document.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement)) return;
        if (img.dataset.imgFallback) return; // already handled
        const original = img.currentSrc || img.src || "";
        // Don't retry the placeholder itself or non-http(s)/data sources.
        if (!original || original.startsWith("data:")) return;
        if (!img.dataset.imgRetried) {
          img.dataset.imgRetried = "1";
          const bust = (original.includes("?") ? "&" : "?") + "retry=" + Date.now();
          img.removeAttribute("srcset"); // force it to use the single retried src
          img.src = original.split("#")[0] + bust;
          return;
        }
        // Second failure — show the placeholder and stop.
        img.dataset.imgFallback = "1";
        img.removeAttribute("srcset");
        img.src = PLACEHOLDER;
        img.style.objectFit = "cover";
      },
      true // capture phase: img error events don't bubble
    );
  }

  function initNav() {
    menuBtn.addEventListener("click", () => toggleMenu());
    // Trap Tab within the open menu overlay.
    trapTabKey(overlay, "a[href], button:not([disabled])", () => overlay.classList.contains("open"));
    overlay.addEventListener("click", (e) => { if (e.target.closest("[data-link]")) toggleMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && overlay.classList.contains("open")) toggleMenu(false); });
  }

  const adminBtn = $("#adminModeBtn");
  const themeBtn = $("#themeOverrideBtn");

  // There was a "Visits: N (24H) · N (7D)" line in the admin menu here. Its
  // numbers came from Math.sin of the day number, not from any visitor, so it
  // was removed (v442, at the studio's request). Real traffic is in Google
  // Analytics; nothing on a server-less site can count visits itself.

  function updateThemeBtnText() {
    if (!themeBtn) return;
    const mode = localStorage.getItem("wps-theme-override") || "auto";
    themeBtn.textContent = `Theme: ${mode}`;
    themeBtn.style.borderColor = mode !== "auto" ? "var(--accent)" : "currentColor";
    themeBtn.style.color = mode !== "auto" ? "var(--accent)" : "#fff";
  }

  function updateAdminBtn() {
    const active = isAdmin();
    const btnText = active ? "🔓 Admin Mode: On" : "🔒 Admin Mode: Off";
    const headerText = active ? "🔓 Admin: On" : "🔒 Admin: Off";

    const adminBtn = $("#adminModeBtn");
    if (adminBtn) {
      adminBtn.textContent = btnText;
      adminBtn.style.borderColor = active ? "var(--accent)" : "currentColor";
      adminBtn.style.color = active ? "var(--accent)" : "inherit";
    }

    const headerAdminBtn = $("#headerAdminBtn");
    if (headerAdminBtn) {
      headerAdminBtn.textContent = headerText;
      headerAdminBtn.style.borderColor = active ? "var(--accent)" : "currentColor";
      headerAdminBtn.style.color = active ? "var(--accent)" : "currentColor";
      headerAdminBtn.style.background = active ? "rgba(224, 73, 56, 0.15)" : "none";
    }

    const menuAdminBtnText = $("#menuAdminBtnText");
    if (menuAdminBtnText) {
      // This entry is the one thing in the menu a visitor can see, so signed
      // out it says only "Admin" rather than announcing a mode and its state.
      // Signed in it says what pressing it will do.
      menuAdminBtnText.textContent = active ? "Sign out of admin" : "Admin";
    }

    // Only in admin mode. A visitor opening the menu saw an ADMIN heading and
    // could open "Studio Links", a form pre-filled with the studio's own
    // addresses that even said "Studio links updated" on save (it changed
    // nothing that lasts, but it should not have been reachable at all —
    // Sep 2026 audit). The passcode prompt behind "Admin Mode" is unaffected:
    // the studio reaches it the same way it always has, by turning admin mode
    // on with the keyboard shortcut or the ?admin=1 address.
    const adminSec = $("#navAdminSec");
    if (adminSec) {
      adminSec.style.display = active ? "block" : "none";
    }

    // "Model portfolio" is shown and hidden by syncServicesNavLink, with What I
    // shoot: it leads to the models' cards on one of those pages (v440).
    const uploadLi = $("#navUploadLi"), bookLi = $("#navBookLi"), workshopLi = $("#navWorkshopLi"), calendarLi = $("#navCalendarLi");
    if (uploadLi) uploadLi.style.display = active ? "block" : "none";
    // Shown in Admin Mode too (Dec 2026, the owner): the studio checks the page
    // clients see. "Upload" sits above it, so nothing else moves.
    if (bookLi) bookLi.style.display = "block";
    if (workshopLi) workshopLi.style.display = "block"; // Always show Workshop in nav
    if (calendarLi) calendarLi.style.display = active ? "block" : "none";
    const bookBuilderLi = $("#navBookBuilderLi");
    if (bookBuilderLi) bookBuilderLi.style.display = active ? "block" : "none";
    // Every shell has its own copy of the menu and footer, so find the links rather than an id.
    document.querySelectorAll('a[href="/studio/"], a[href="/studio/"]').forEach((a) => {
      (a.closest(".nav-links li") || a).style.display = studioPageOpen() ? "" : "none";
    });

    if (themeBtn) {
      themeBtn.style.display = active ? "inline-block" : "none";
      updateThemeBtnText();
    }

    window.WPS_ADMIN?.updateReminders?.();
  }

  function initAdminControls() {
    // Signing in downloads the studio screens, which has taken 18 seconds on a
    // poor connection. Nothing on screen changed in that time, and a second
    // press, the natural response, signed straight back out. So the wait is
    // announced, and presses are ignored until the change has finished.
    let switching = "";
    const toggleAdminModeState = async () => {
      if (switching) { toast(switching); return; }
      const turningOn = !isAdmin();
      if (turningOn) {
        const code = prompt("Enter admin passcode to enable Admin Mode:");
        if (!code) return;
        if (!(await verifyAdminPasscode(code))) {
          alert("Incorrect passcode.");
          return;
        }
        localStorage.setItem("wps-admin-authorized", "1");
      }
      switching = turningOn ? "Still opening admin mode. Please wait." : "Still signing out. Please wait.";
      try {
        sessionStorage.setItem("wps-admin", turningOn ? "1" : "0");
        // Before loadShoots and the render below, both of which paint admin
        // chrome: without it the studio would get one visitor-shaped screen and
        // have to navigate again.
        if (turningOn) {
          const label = $("#menuAdminBtnText");
          if (label) label.textContent = "Opening admin…";
          toast("Opening admin mode. This can take a little while on a slow connection.");
          try { await loadAdmin(); }
          catch (err) {
            // Not half signed in: stay a visitor, so the next press tries again.
            console.error(err);
            sessionStorage.setItem("wps-admin", "0");
            updateAdminBtn();
            toast("The studio screens could not be loaded. Check the connection and try again.");
            return;
          }
        }
        await loadShoots();
        updateAdminBtn();
        toast(`Admin Mode ${isAdmin() ? "enabled" : "disabled"}.`);
        render();
      } finally {
        switching = "";
      }
    };

    // The menu's sign-in entry is built later, in initBranding, so it cannot
    // be wired by the listeners below — it reaches the toggle through here.
    window.__wpsSignIn = toggleAdminModeState;
    adminBtn?.addEventListener("click", toggleAdminModeState);
    $("#headerAdminBtn")?.addEventListener("click", toggleAdminModeState);
    $("#menuAdminBtn")?.addEventListener("click", toggleAdminModeState);

    // Secret trigger: 3 quick taps/clicks on footer copyright or notice unlocks Admin Mode directly!
    let secretClickCount = 0;
    let secretClickTimer = null;
    document.addEventListener("click", (e) => {
      if (e.target.closest("#footerCopyright") || e.target.closest("#footerNotice")) {
        secretClickCount++;
        if (secretClickTimer) clearTimeout(secretClickTimer);
        if (secretClickCount >= 3) {
          secretClickCount = 0;
          toggleAdminModeState();
        } else {
          secretClickTimer = setTimeout(() => { secretClickCount = 0; }, 800);
        }
      }
    });

    themeBtn?.addEventListener("click", () => {
      const current = localStorage.getItem("wps-theme-override") || "auto";
      let next = "auto";
      if (current === "auto") next = "light";
      else if (current === "light") next = "dark";
      else next = "auto";

      localStorage.setItem("wps-theme-override", next);
      updateThemeBtnText();
      if (window.applyWpsThemeOverride) {
        window.applyWpsThemeOverride();
      }
      syncHeaderThemeToggle();
    });
  }

  /* Public header theme toggle — simple light <-> dark for every visitor.
     Resolves the current effective theme, then flips to the opposite and
     stores it as an explicit override (leaving "auto" behind once used). */
  const headerThemeToggle = $("#headerThemeToggle");
  function currentEffectiveTheme() {
    return document.documentElement.classList.contains("theme-dark") ? "dark" : "light";
  }
  function syncHeaderThemeToggle() {
    if (!headerThemeToggle) return;
    const isDark = currentEffectiveTheme() === "dark";
    headerThemeToggle.setAttribute("aria-pressed", String(isDark));
    // "Dark theme, pressed / not pressed" — a name that says what the state
    // means; "Toggle light or dark theme" left that to guesswork (G17).
    headerThemeToggle.setAttribute("aria-label", "Dark theme");
    headerThemeToggle.setAttribute(
      "title",
      isDark ? "Switch to light theme" : "Switch to dark theme"
    );
  }

  function initThemeControls() {
    headerThemeToggle?.addEventListener("click", () => {
      const next = currentEffectiveTheme() === "dark" ? "light" : "dark";
      localStorage.setItem("wps-theme-override", next);
      if (window.applyWpsThemeOverride) window.applyWpsThemeOverride();
      updateThemeBtnText();
      syncHeaderThemeToggle();
    });
    // Keep the toggle icon/state in sync when the system theme changes in auto mode.
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncHeaderThemeToggle);
    syncHeaderThemeToggle();
  }

  /* ============================================================
     §12 · VIEWS — HTML builders for every route
     ============================================================ */
  const view = $("#view");

  // noth.in-style oversized section word that rises per-letter on scroll.
  const kineticWord = (word) => {
    const letters = String(word).split("").map((ch, i) =>
      ch === " "
        ? `<span class="kw-space">&nbsp;</span>`
        : `<span class="kw-letter" style="--i:${i}">${esc(ch)}</span>`
    ).join("");
    return `<div class="kinetic-word reveal" aria-hidden="true">${letters}</div>`;
  };
  // Turn a page-head <h1> into a per-letter kinetic headline (stays semantic for SEO).
  // Letters are grouped per word: the inner row is flex-wrap, and with bare
  // letter spans it wrapped between ANY two letters — "Studio Availability"
  // rendered as "Studio Availa / bility" on a phone. --i keeps counting
  // across words so the rise-in stagger is unchanged.
  const kineticH1 = (word, extraClass = "") => {
    let i = 0;
    const words = String(word).split(" ").map(w =>
      `<span class="kw-word">${w.split("").map(ch => `<span class="kw-letter" style="--i:${i++}">${esc(ch)}</span>`).join("")}</span>`
    );
    // The letters are separate elements so they can animate, which makes a
    // screen reader read the heading out one letter at a time ("A l b u m s").
    // The label carries the real word; the pieces are decoration.
    return `<h1 class="reveal kinetic-h1 ${extraClass}" aria-label="${esc(String(word))}"><span class="kinetic-word-inner" aria-hidden="true">${words.join(`<span class="kw-space">&nbsp;</span>`)}</span></h1>`;
  };
  // noth.in-style full-bleed work card: big image, title + tagline overlay,
  // image reveal on hover. Opens the shoot in the lightbox via .noth-work wiring.
  function nothWorkCard(s, i) {
    const cover = s.photos.find(p => p.id.split("-")[0] === s.coverPhotoId) || s.photos[0] || { objectPosition: "center" };
    const coverPos = cover.objectPosition || "center";
    // The homepage grid is a showcase, not the archive: a "Test Shoot" /
    // "Selective Collab" badge there reads as a disclaimer on the work.
    // The albums and category pages keep it, since there it is a filter.
    const onHome = location.pathname.replace(/\/index\.html$/, "").replace(/\/$/, "") === "";
    const rawType = ((s && s.type) || "").trim();
    const isTestish = rawType === "Test Shoot" || rawType === "Selective Collaboration (TFP)";
    const typeTag = (onHome && isTestish) ? "" : publicShootType(s);
    const tagline = s.description
      ? s.description
      : [s.activity, typeTag].filter(Boolean).join(" · ");
    let mentorText = "";
    if (s.type === "Workshop Attended" && s.mentor) {
      const cleanNames = s.mentor.split(",").map(item => {
        const name = item.trim().split(/\s+/).filter(w => !w.startsWith("@") && !w.includes("instagram.com") && !w.includes("kavyar.com") && !w.startsWith("http")).join(" ").trim();
        return name;
      }).filter(Boolean);
      if (cleanNames.length) mentorText = `Mentors: ${cleanNames.join(", ")}`;
    }
    /* The agency that represents the model, on the tile as well as in the viewer (v626: the owner had ticked the agency's
       Instagram for the Homepage column and asked for it on the tile too, Nov 18 2026). The name answers to the "Agency" switch for
       the homepage and album screens, each link to its own; with nothing ticked the tile shows no agency (names only,
       v585). Links open the agency's page in a new tab and never the album: only the picture and "View Album" do that. */
    let agencyLine = "";
    if (s.agency && showRep(s, "Agency", "Home")) {
      const agLinks = visibleAgencyLinks(s, "Home").map((l) => `<a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-text); font-weight: 600; margin-left: 6px;">${esc(l.label)}${l.kind === "email" ? "" : " ↗"}</a>`).join("");
      agencyLine = `<div class="noth-work-agency" style="font-size: var(--font-xs); margin-top: 2px;">Agency: ${esc(s.agency)}${agLinks}</div>`;
    }
    // getTalentCleanName on the location too: a venue saved as
    // "Tavish Studio (https://www.instagram.com/studiotavish/?hl=en)" printed
    // the whole address, in capitals, on the workshop card (Sep 2026 audit).
    const meta = [s.brand, s.season, shouldShowField(s, "Location") ? getTalentCleanName(s.location) : ""].filter(v => v && v !== "Personal Project" && v !== "—").join(" · ");
    const title = getTalentCleanName(s.isCompCard ? s.talent : (s.title || "Untitled"));
    // An album with "Show this album on the site" unticked is on no visitor
    // page; only the studio's own view lists it, so the card says so, or it
    // would pass for published. That is what a book-only album is.
    const hidden = s.isPublic === false;
    const hiddenTag = (hidden && isAdmin())
      ? `<span class="noth-work-hidden" style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 800; background: var(--accent); color: #ffffff; padding: 4px 9px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.05em;">Hidden · book only</span>`
      : "";

    return `
      <article class="noth-work reveal" data-shoot="${s.id}" data-category="${esc(s.type || '')}" data-activity="${esc(s.activity || '')}" data-talent="${esc(s.talent || '')}" style="--d:${(i % 2) * 0.08}s; position: relative; border-radius: 12px; overflow: hidden; background: var(--paper); border: 1px solid var(--line); box-shadow: var(--shadow-sm); transition: transform 0.3s ease, box-shadow 0.3s ease;">
        <button class="noth-work-media" aria-label="View ${esc(title)}" style="position: relative; overflow: hidden; border-radius: 12px 12px 0 0;">
          <!-- Floating micro-badge: shoot type. A photo-count badge used to sit
               opposite it, but a frame count is inventory, not something a
               visitor picks an album by, and it competed with the cover. -->
          ${(typeTag || hiddenTag) ? `
          <div style="position: absolute; top: 12px; left: 12px; z-index: 4; display: flex; gap: 6px; align-items: center;">
            ${typeTag ? `<span style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 800; background: rgba(10, 10, 10, 0.75); backdrop-filter: blur(8px); color: #ffffff; padding: 4px 9px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.2); text-transform: uppercase; letter-spacing: 0.05em;">${esc(typeTag)}</span>` : ""}${hiddenTag}
          </div>` : ""}

          <span class="noth-work-backdrop" style="background-image: url('${esc(photoSrc(cover))}');" aria-hidden="true"></span>
          <img src="${esc(photoSrc(cover))}"${srcsetAttr(cover, "(max-width: 760px) 94vw, (max-width: 1100px) 47vw, 30vw")} style="object-position: ${esc(coverPos)}; transition: transform 0.5s ease;" alt="${esc(altFor(s))}" loading="lazy" />
        </button>

        <div class="noth-work-row" style="padding: 16px;">
          <div class="noth-work-titles">
            <h3 class="noth-work-title" style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; margin-bottom: 4px;">${albumPathFor(s) ? `<a href="${esc(albumPathFor(s))}" data-link style="color: inherit; text-decoration: none;">${esc(title)}</a>` : esc(title)}</h3>
            <p class="noth-work-tagline" style="font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.4;">${esc(tagline)}</p>
          </div>
          <div class="noth-work-meta" style="margin-top: 10px; border-top: 1px solid var(--line); padding-top: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <div style="font-family: var(--mono-font); font-size: var(--font-xs); color: var(--ink-soft);">
              ${meta ? `<span>${esc(meta)}</span>` : ""}
              ${mentorText ? `<div style="font-size: var(--font-xs); color: var(--accent-text); margin-top: 2px; font-weight: 600;">${esc(mentorText)}</div>` : ""}
              ${agencyLine}
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="noth-work-cta" style="font-size: var(--font-xs); font-weight: 700; color: var(--accent-text);">View Album →</span>
              ${hidden ? "" : `<button class="work-share" data-id="${s.id}" style="background: var(--bone); border: 1px solid var(--line); border-radius: 6px; cursor: pointer; padding: 4px 8px; display: flex; align-items: center; justify-content: center; color: var(--ink); font-size: var(--font-xs);" title="Share this album" aria-label="Share ${esc(getTalentCleanName(s.title || s.talent) || "this album")}">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              </button>`}
            </div>
          </div>
          ${isAdmin() ? `
            <div class="noth-work-admin" style="margin-top: 10px; display: flex; gap: 12px; width: 100%; border-top: 1px dashed var(--line); padding-top: 10px;">
              <button class="link-arrow work-edit" style="color: var(--accent-text); font-weight: 700; padding: 0; font-size: var(--font-xs); height: auto;" data-id="${s.id}">Edit details →</button>
              <button class="link-arrow work-delete" style="color: var(--danger-text); font-weight: 700; padding: 0; font-size: var(--font-xs); height: auto;" data-id="${s.id}">Delete →</button>
            </div>
          ` : ""}
        </div>
      </article>`;
  }

  function fullBleedBlock(s, i, opts = {}) {
    const cover = s.photos.find(p => p.id.split("-")[0] === s.coverPhotoId) || s.photos[0] || { dataUrl: "", objectPosition: "center" };
    let coverPos = cover.objectPosition || "center";
    
    const latestShoot = s.originalShoots ? s.originalShoots[0] : s;
    // The measurements come from the card itself, which already puts the model's own saved details first and then their newest album
    // (findStat); reading only the newest album left out anything typed under "their own details", such as the T-shirt size.
    const cardStats = s.isCompCard ? s : latestShoot;

    // Parse multiple Instagram accounts/URLs to clickable links
    let igHtml = "";
    if (s.instagram) {
      let handles = s.instagram.split(",").map(x => x.trim()).filter(Boolean);
      if (s.isCompCard) {
        // Only show the model's (first) Instagram link for comp cards
        handles = handles.slice(0, 1);
      }
      igHtml = handles.map(h => {
        const clean = parseIgHandle(h);
        return `<a href="https://instagram.com/${encodeURIComponent(clean)}" target="_blank" rel="noopener" style="color:var(--accent-text); font-weight:600;">@${esc(clean)}</a>`;
      }).join(" · ");
    }

    // Cards render on the homepage / album pages and on the comp card pages;
    // each surface has its own switches for socials, agency and email.
    const repSurface = isCurrentlyCompCardView() ? "CompCard" : "Home";
    const creditsList = [];
    if (s.isCompCard) {
      // Name only — the handle lives in the talent field's parentheses (see
      // compCardOwnHandles) purely so the right social can be picked out, and
      // it is already rendered as the "Socials" credit right below. Printing
      // the raw field here spelled the whole instagram.com URL out in the
      // credits line.
      if (s.talent && s.talent !== "—") creditsList.push(`Talent <strong>${esc(getTalentCleanName(s.talent))}</strong>`);
      // Current agency: the unified card carries the newest album's value.
      // Name only on a card: the handle and website live on the comp card
      // panel and the PDF.
      if (s.agency && showRep(s, "Agency", repSurface)) creditsList.push(`Agency <strong>${esc(s.agency)}</strong>`);
      if (s.modelEmail && showRep(s, "Email", repSurface)) creditsList.push(`Email <a href="mailto:${esc(s.modelEmail)}" style="color:var(--accent-text); font-weight:600;">${esc(s.modelEmail)}</a>`);
      // The talent line already links the handle when it carries one; the
      // Socials line printed the same @handle again (V12).
      if (igHtml && showRep(s, "ModelInstagram", repSurface) && !/@|https?:/i.test(String(s.talent || ""))) creditsList.push(`Socials ${igHtml}`);
    } else {
      if (s.client && crewShown(s, "client")) creditsList.push(`Brand <strong>${esc(getTalentCleanName(s.client))}</strong>`);
      if (s.photographer || s.secondaryPhotographers) {
        const extra = (crewNames(s, "secondaryPhotographers") || "").split(",").map(x => getTalentCleanName(x.trim())).filter(Boolean);
        creditsList.push(`Photo <strong>${esc([photographerCredit(s.photographer), ...extra].filter(Boolean).join(", "))}</strong>`);
      }
      if (s.artDirector && crewShown(s, "artDirector")) creditsList.push(`AD <strong>${esc(s.artDirector)}</strong>`);
      if (crewNames(s, "stylist") && s.stylist !== "—") creditsList.push(`Style <strong>${esc(getTalentCleanName(s.stylist))}</strong>`);
      if (crewNames(s, "hair") && s.hair !== "—") creditsList.push(`Hair <strong>${esc(getTalentCleanName(s.hair))}</strong>`);
      if (crewNames(s, "mua") && s.mua !== "—") creditsList.push(`Make-up <strong>${esc(getTalentCleanName(s.mua))}</strong>`);
      // renderCreditValue (not getTalentCleanName) on this branch: a regular
      // album can list several models, each with their own handle inlined,
      // and s.instagram won't necessarily carry them. This strips the
      // parentheses AND renders each handle as a link, so no link is lost.
      if (s.talent && s.talent !== "—") creditsList.push(`Talent <strong>${renderCreditLinks(s.talent, ";", false, modelHandleOk(s, repSurface))}</strong>`);
      // The agency, name only on a card (v625): the album's own screen carries its links. Answers to the "Agency" switch.
      if (s.agency && showRep(s, "Agency", repSurface)) creditsList.push(`Agency <strong>${esc(s.agency)}</strong>`);
      // The talent line already links the handle when it carries one; the
      // Socials line printed the same @handle again (V12).
      if (igHtml && showRep(s, "ModelInstagram", repSurface) && !/@|https?:/i.test(String(s.talent || ""))) creditsList.push(`Socials ${igHtml}`);
    }
    const creditsHtml = creditsList.join("  ·  ");

    /* What someone said about THIS shoot, shown on its card.

       Two sources, and the order matters only in that neither may be lost.
       The upload form used to carry three quote boxes per album, and anything
       typed into them before v479 still lives on the album — that is the
       second half. The first is the testimonials store: one written on
       /testimonials and tied to this shoot by the panel's "Which shoot" is the
       same thing said a better way, and lands in the same place on the page.
       The boxes are gone from the upload form, so nothing new arrives by the
       old route, but nothing published by it disappears either. */
    // On a real album that is its own id; on a merged model card it is every
    // album the card was built from (see sourceShootIds above).
    const fromShoots = new Set([s.id, ...(Array.isArray(s.sourceShootIds) ? s.sourceShootIds : [])].filter(Boolean));
    // Sorted newest-first BEFORE the fold, so the one kept per person is the
    // most recent thing they said — see newestPerPerson. On a real album this
    // changes nothing unless the studio entered two from the same writer about
    // the same shoot, where keeping the newer one is also what is wanted.
    const ownTestimonials = newestPerPerson(
      storedTestimonials()
        .filter((t) => fromShoots.has(t.shootId))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    ).map((t) => ({ quote: t.quote, by: [t.by, t.role].filter(Boolean).join(", ") }));
    const legacyTestimonials = s.testimonials || (s.testimonial ? [s.testimonial] : []);
    const testimonialsHtml = [...ownTestimonials, ...legacyTestimonials].map(t => `
      <blockquote class="work-quote">“${esc(t.quote)}” <cite>— ${esc(t.by)}</cite></blockquote>
    `).join("");

    const showDiagram = s.lightingDiagram && (
      s.lightingDiagramVisibility === "public" || 
      (s.lightingDiagramVisibility === "private" && isAdmin())
    );

    const diagramHtml = showDiagram ? `
      <div class="work-diagram" style="margin-top: 24px; padding: 18px; border: 1px solid var(--line); border-radius: 8px; background: var(--bone);">
        <p class="eyebrow" style="margin: 0 0 10px; font-size: var(--font-xs);">Lighting Setup ${s.lightingDiagramVisibility === 'private' ? '🔒 (Admin Only)' : '🌐 (Public)'}</p>
        <button class="btn btn-ghost btn-block view-diagram-btn" style="padding: 10px; font-size: var(--font-xs); height: auto;" data-id="${s.id}">View Lighting Diagram</button>
        <div class="diagram-img-wrap" style="display: none; margin-top: 14px; text-align: center;">
          <img src="${esc(siteFile(s.lightingDiagram))}" style="max-width: 100%; height: auto; border-radius: 6px; box-shadow: var(--shadow);" alt="Lighting Setup Diagram" />
        </div>
      </div>
    ` : "";

    const mediaHtml = (s.isCompCard || s.type === "Selective Collaboration (TFP)") ? (() => {
      const activePhotos = s.photos || [];
      const shownPhotos = activePhotos.slice(0, 3);
      const remainingCount = activePhotos.length - 3;
      const fourthPhoto = activePhotos[3];
      return `
        <div class="comp-card-grid">
          ${shownPhotos.map((p, idx) => `
            <button class="comp-card-thumb reveal" data-index="${idx}">
              <img src="${esc(photoSrc(p))}"${srcsetAttr(p, "(max-width: 620px) 45vw, (max-width: 900px) 21vw, 11vw")}${sizeAttr(p)} alt="${esc(altFor(s, idx + 1))}" loading="lazy" />
            </button>
          `).join("")}
          ${fourthPhoto ? `
            <button class="comp-card-thumb comp-card-more reveal" data-index="3">
              <img src="${esc(photoSrc(fourthPhoto))}"${srcsetAttr(fourthPhoto, "(max-width: 620px) 45vw, (max-width: 900px) 21vw, 11vw")}${sizeAttr(fourthPhoto)} style="filter: brightness(0.42);" alt="${esc(altFor(s, 4))}" loading="lazy" />
              ${remainingCount > 1 ? `<div class="comp-card-more-overlay">+${remainingCount} more</div>` : ""}
            </button>
          ` : ""}
        </div>
      `;
    })() : `
      <button class="work-media" aria-label="View ${esc(s.title)}">
        <img src="${esc(photoSrc(cover))}"${srcsetAttr(cover)} style="object-position: ${esc(coverPos)};" alt="${esc(altFor(s))}" loading="lazy" />
        <span class="work-count">${s.photos.length} frame${s.photos.length !== 1 ? 's' : ''}</span>
      </button>
    `;

    return `
      <article class="work-block ${i % 2 ? "flip" : ""} reveal" data-shoot="${s.id}" data-talent="${esc(s.talent)}">
        ${s.isCompCard ? `
          <div class="comp-card-header">
            <h2${opts.pageHasName ? ' aria-hidden="true"' : ""}>${esc(getTalentCleanName(s.talent))}</h2>
            <p class="comp-card-eyebrow">Model portfolio</p>
            ${modelTypeBadgesHtml(s, "margin-top: 10px;")}
          </div>
        ` : ""}
        ${mediaHtml}
        <div class="work-info">
          ${isFutureShoot(s) ? `
            <div class="future-schedule-badge" style="display: inline-block; background: rgba(210,78,26,0.12); color: var(--accent-text); font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; padding: 6px 12px; border-radius: 4px; margin-bottom: 16px; border: 1px solid rgba(210,78,26,0.25);">
              To be visible to public after ${esc(s.date)}
            </div>
          ` : ""}
          ${(() => {
            const canInline = !s.demo && !s.isCompCard && isAdmin();
            const ed = (field, extra = "") => canInline
              ? ` class="inline-edit ${extra}" contenteditable="true" spellcheck="false" data-shoot="${s.id}" data-field="${field}" title="Click to edit"`
              : (extra ? ` class="${extra}"` : "");
            const brandAndType = [s.brand, publicShootType(s)].filter((v) => v && v !== "Personal Project").join(" · ");
            return `
            ${s.isCompCard ? "" : `
              <p class="eyebrow">${esc(brandAndType)}</p>
              <h3><span${ed("title")}>${esc(s.title)}</span></h3>
            `}
            <p class="work-desc"><span${ed("description")}>${esc(s.description || (canInline ? "Add a description…" : ""))}</span></p>
            ${s.isCompCard ? "" : `
            <dl class="work-credits">
              <div><dt>Main genre</dt><dd>${esc(s.activity)}</dd></div>
              <div><dt>Season</dt><dd><span${ed("season")}>${esc(s.season || "—")}</span></dd></div>
              <div><dt>Location</dt><dd><span${ed("location")}>${esc(s.location || "—")}</span></dd></div>
            </dl>
            `}`;
          })()}
          
          ${s.isCompCard && (cardStats.height || cardStats.chest || cardStats.waist || cardStats.hips || cardStats.shoes || cardStats.modelHair || cardStats.modelEyes || cardStats.modelSize) && s.showStatsOnCompCard !== false ? `
            <div style="margin-top: 14px; border-top: 1px solid var(--line); padding-top: 14px; width: 100%;">
              <p class="eyebrow" style="font-size: var(--font-xs); margin-bottom: 8px; color: var(--ink-soft); letter-spacing: 0.05em; text-align: left;">Model Stats</p>
              <dl class="stats-row">
                ${cardStats.height ? `<div class="stats-item"><dt>Height</dt><dd>${esc(statText("height", cardStats.height))}</dd></div>` : ""}
                ${cardStats.chest ? `<div class="stats-item"><dt>${esc(chestLabelOf(cardStats))}</dt><dd>${esc(statText("chest", cardStats.chest))}</dd></div>` : ""}
                ${cardStats.waist ? `<div class="stats-item"><dt>Waist</dt><dd>${esc(statText("waist", cardStats.waist))}</dd></div>` : ""}
                ${cardStats.hips ? `<div class="stats-item"><dt>Hips</dt><dd>${esc(statText("hips", cardStats.hips))}</dd></div>` : ""}
                ${cardStats.shoes ? `<div class="stats-item"><dt>Shoes</dt><dd>${esc(statText("shoes", cardStats.shoes))}</dd></div>` : ""}
                ${cardStats.modelHair ? `<div class="stats-item"><dt>Hair</dt><dd>${esc(cardStats.modelHair)}</dd></div>` : ""}
                ${cardStats.modelEyes ? `<div class="stats-item"><dt>Eyes</dt><dd>${esc(cardStats.modelEyes)}</dd></div>` : ""}
                ${cardStats.modelSize ? `<div class="stats-item"><dt>T-shirt</dt><dd>${esc(cardStats.modelSize)}</dd></div>` : ""}
              </dl>
            </div>
          ` : ""}

          ${""}

          <p class="work-by">${creditsHtml}</p>
          ${testimonialsHtml}
          ${diagramHtml}
          <div style="margin-top: 22px; display: flex; align-items: center; flex-wrap: wrap; gap: 14px; width: 100%;">
            <button class="link-arrow work-open" style="padding: 0;" aria-label="${esc(s.isCompCard ? `View ${getTalentCleanName(s.talent || s.title)}\u2019s details` : `View ${s.title || "project"}`)}">${s.isCompCard ? "View model details" : "View album"} →</button>
            <button class="link-arrow work-share" style="padding: 0; display: inline-flex; align-items: center; gap: 6px;" title="${s.isCompCard ? "Share this model portfolio" : "Share this album"}" aria-label="Share ${esc(getTalentCleanName(s.isCompCard ? s.talent : (s.title || s.talent)) || "this album")}${s.isCompCard ? " — model portfolio" : ""}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              Share link
            </button>
            ${(!s.demo && isAdmin()) ? `
              <button class="link-arrow work-edit" style="color: var(--accent-text); font-weight: 700; padding: 0;" data-id="${s.originalShoots ? s.originalShoots[0].id : s.id}">Edit details</button>
              <button class="link-arrow work-delete" style="color: var(--danger-text); font-weight: 700; padding: 0;" data-id="${s.originalShoots ? s.originalShoots[0].id : s.id}">Delete</button>
            ` : ""}
          </div>
        </div>
      </article>`;
  }

  // Minimal line-art camera drawn behind the hero wordmark. Uses stroke-dash
  // draw-on animation (see .hero-camera CSS). Decorative, so aria-hidden.
  function cameraSvg() {
    return `
      <div class="hero-camera" aria-hidden="true">
        <svg viewBox="0 0 640 440" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
          <g stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
            <path class="hc-body" pathLength="1" d="M70 130 h110 l34 -46 h172 l34 46 h110 a30 30 0 0 1 30 30 v190 a30 30 0 0 1 -30 30 H70 a30 30 0 0 1 -30 -30 V160 a30 30 0 0 1 30 -30 Z"/>
            <circle class="hc-lens-outer" pathLength="1" cx="320" cy="258" r="96"/>
            <circle class="hc-lens-inner" pathLength="1" cx="320" cy="258" r="58"/>
            <circle class="hc-lens-dot" pathLength="1" cx="292" cy="230" r="14"/>
            <path class="hc-flash" pathLength="1" d="M120 176 h70"/>
            <rect class="hc-view" pathLength="1" x="470" y="168" width="70" height="42" rx="8"/>
          </g>
        </svg>
      </div>`;
  }

  // The service landing pages, written at deploy from seo/services.mjs. Listed
  // here for the home-page cards and the menu. A slug is a public address —
  // never rename one.
  //
  // `phrase` reads inside "what a … shoot includes"; `packageIds` are the
  // packages that page prices; `match` is the rule deciding what the page shows
  // — the photos of one `look`, or the albums made for its `clients` — and
  // therefore whether the page exists at all. The build fails if any of the
  // three drifts from seo/services.mjs.
  //
  // The kicker names WHO THE PAGE IS FOR, and all five answer that same
  // question: two named after the client and two after the kind of photograph
  // left a fitness model unable to tell which page was theirs.
  const SERVICE_LINKS = [
    { slug: "model-portfolio-shoot-noida", kicker: "For models", title: "Model Portfolios & Comp Cards", phrase: "model portfolio", packageIds: ["pkg_1", "pkg_2", "pkg_3"], match: { clients: ["model", "agency"], modelWork: true }, blurb: "Agency-ready portfolio shoots and comp cards for new and working models, male and female.", cta: "Model portfolio shoots" },
    { slug: "fashion-editorial-photographer-delhi-ncr", kicker: "For magazines & editorial stories", title: "Fashion & Editorial", phrase: "fashion or editorial", packageIds: ["pkg_3", "pkg_4"], match: { look: "fashion" }, blurb: "Concept-led fashion, beauty and editorial stories for designers, stylists and magazine submissions.", cta: "Fashion & editorial" },
    { slug: "fitness-sports-photographer-noida", kicker: "For athletes, coaches & gyms", title: "Fitness & Sports", phrase: "fitness or sports", packageIds: ["pkg_2", "pkg_3"], match: { look: "fitness" }, blurb: "Physique, training and action photography for athletes, coaches, gyms and fitness brands.", cta: "Fitness & sports shoots" },
    { slug: "brand-campaign-photographer-noida", kicker: "For brands", title: "Campaigns, Lookbooks & E-commerce", phrase: "brand campaign", packageIds: ["pkg_4", "pkg_5"], match: { clients: ["brand"], types: ["Campaign", "Commercial", "E-commerce"], clientWork: true }, blurb: "Campaign, lookbook and e-commerce photography for fashion and lifestyle brands, with usage rights in writing.", cta: "Brand campaigns" },
    { slug: "designer-stylist-makeup-artist-shoot-noida", kicker: "For designers, stylists & make-up artists", title: "Designers, Stylists & Make-up Artists", phrase: "designer, stylist or make-up", packageIds: ["pkg_2", "pkg_3", "pkg_4"], match: { clients: ["designer", "stylist", "mua"] }, blurb: "Lookbooks, styling portfolios and make-up looks, shot for the designer, stylist or make-up artist whose work is in the frame.", cta: "Shoots for your work" },
    { slug: "creative-shoot-photographer-noida", kicker: "For anyone with an idea", title: "Creative & Conceptual Shoots", phrase: "creative or conceptual", packageIds: ["pkg_2", "pkg_3", "pkg_4"], match: { look: "creative", residual: true }, blurb: "Conceptual, themed and personal shoots for artists, makers and performers — the work that fits none of the other pages.", cta: "Creative shoots" }
  ];

  // A page exists once it has work of its own, and not before. The deploy does
  // not write a page with nothing to show, so the card and the menu link must
  // hide it too or they would lead to a 404. Same rules on both sides (see
  // build-seo.mjs), and the build checks `match` against seo/services.mjs.
  const oneModelAlbum = (s) => { const t = (s.talent || "").trim(); return !!t && !t.includes(",") && !/\s(and|&)\s/i.test(t); };
  const namesClient = (s) => !!(s.client && s.client.trim());
  // Filed as creative on purpose. For an album with no client set this wins over
  // the model-work rule (same as the build).
  const filedAsCreative = (s) => { const c = lookByKey.get("creative") || {}; return (c.activities || []).includes(s.activity) || (c.types || []).includes(s.type); };
  // An album with a client is on the pages for that client and no others. One
  // without falls back to the rules the page kept from before clients existed.
  const albumOnClientPage = (f, s) => {
    const mine = albumClients(s);
    if (mine.length) return (f.clients || []).some((c) => mine.includes(c));
    if (f.types && f.types.includes(s.type)) return true;
    if (f.modelWork && oneModelAlbum(s) && !namesClient(s) && !filedAsCreative(s)) return true;
    if (f.clientWork && namesClient(s)) return true;
    return false;
  };
  // What a page shows: the photos of its look, or the albums made for its clients.
  const serviceWork = (v) => {
    const f = v.match || {};
    const shown = SHOOTS.filter((s) => s && !s.isTestimonial && s.type !== "Workshop Attended" && s.isPublic !== false
      && !isFutureShoot(s) && !s.isCompCard && (s.photos || []).some((p) => p && p.url));
    if (!f.look) return shown.filter((s) => albumOnClientPage(f, s));
    // The catch-all also takes the untagged photos of an album that has no kind
    // of its own and that no client page claims.
    const claimed = (s) => SERVICE_LINKS.some((o) => (o.match || {}).clients && albumOnClientPage(o.match, s));
    return shown.flatMap((s) => s.photos.filter((p) => {
      if (!p || !p.url) return false;
      const k = photoLook(p, s);
      return k === f.look || (!!f.residual && !k && !claimed(s));
    }));
  };
  const liveServiceLinks = () => SERVICE_LINKS.filter((v) => serviceWork(v).length);
  // Where "comp cards" links go: the model portfolio page's cards once that page
  // exists (it is written only when it has work), the old page before then.
  const OLD_COMP_CARDS_HREF = "/categories?kind=type&val=Comp%20Cards";
  const compCardsHref = () => (liveServiceLinks().some((v) => `/services/${v.slug}/` === COMP_CARDS_PAGE) ? `${COMP_CARDS_PAGE}#comp-cards` : OLD_COMP_CARDS_HREF);
  // Upload: the client an album without one already gets from the page rules
  // (Model, Brand), or "" when none applies.
  const legacyClientOf = (s) => {
    const page = SERVICE_LINKS.find((v) => (v.match || {}).clients && albumOnClientPage(v.match, { ...s, forClient: "" }));
    return page ? page.match.clients[0] : "";
  };
  // Upload: what "follows the album" means for the Activity and Type on the form now.
  const followAlbumText = () => {
    const k = albumLook({ activity: $("#f_activity")?.value || "", type: $("#f_type")?.value || "" });
    return k ? `Follows album — ${lookLabel(k)}` : "Follows album";
  };

  function viewHome() {
    // Nine is a cap for a very large archive, not a curation: with the albums
    // published today every one of them appears. Trimming to six to make the
    // rows come out even had quietly cost two albums — one cut here and one
    // hidden by the grid — which is a far worse outcome than a last row that
    // is not completely full.
    // The album the hero was taken from is dropped: it is already the largest
    // image on the page, and showing it again as the first tile read as a
    // mistake. Dropping it also happens to leave six portraits, which fill the
    // grid exactly — the hero frame is the landscape one, and a wide tile in
    // this grid is shorter than the portraits beside it, so it left a dead gap
    // in its row and stranded the last album alone on a third row.
    const heroPhoto = (window.STUDIO_CONFIG?.heroImage || "").trim();
    const usesHeroPhoto = (s) => heroPhoto && (s.photos || []).some(p => (p.url || "") === heroPhoto);
    // (A slideshow drops no album from the grid below: its photos come from many.)
    // The albums ticked "Show on the homepage" in Upload, newest first, six to a
    // page. Home showed every album, which made Albums the same list twice and
    // left that switch doing nothing. An album saved before the switch existed
    // has no value and is shown. This filters the list, never SHOOTS itself.
    const feat = SHOOTS
      .filter(s => !s.isTestimonial && s.type !== "Workshop Attended" && s.featured !== false && !usesHeroPhoto(s));
    // Hand-picked in config.js. Falls back to the old typographic hero if it is
    // blank or points at a file that no longer exists, so a mistyped path
    // degrades to the previous design rather than a broken image.
    /* Until a frame is shot for it (config.js heroImage), the first screen shows
       the newest public album's cover — a photographer's home page opened on
       no photograph at all (Sep 2026 audit, V8; the owner's choice). */
    const newestCover = (() => {
      const s = SHOOTS.filter((x) => x && x.isPublic !== false && !x.isTestimonial && x.type !== "Workshop Attended" && (x.photos || []).length)
        .sort((a, b) => (Date.parse(b.date) || b.createdAt || 0) - (Date.parse(a.date) || a.createdAt || 0))[0];
      if (!s) return null;
      const cover = (s.coverPhotoId && s.photos.find((p) => String(p.id).split("-")[0] === s.coverPhotoId)) || s.photos[0];
      return cover && cover.url ? { url: cover.url, alt: altFor(s) } : null;
    })();
    /* Photos ticked "Home" in the album form, from every public album (v527).
       With any ticked, the first screen crossfades through them; the
       config.js heroImage, if set, still wins as a single fixed frame. */
    // The photo's own home-page dot first (v531), then its general one.
    const focusOf = (p) => (typeof p.homeFocalX === "number" && typeof p.homeFocalY === "number") ? `${p.homeFocalX}% ${p.homeFocalY}%`
      : (typeof p.focalX === "number" && typeof p.focalY === "number") ? `${p.focalX}% ${p.focalY}%` : (p.objectPosition && p.objectPosition !== "center" ? p.objectPosition : "50% 30%");
    // In a random order on every visit (the owner, Sep 2026), so the first
    // photo a visitor sees is not always the same one.
    const homeSlides = (window.STUDIO_CONFIG?.heroImage || "").trim() ? [] : shuffleArray(SHOOTS
      .filter((s) => s && s.isPublic !== false && !s.isTestimonial && s.type !== "Workshop Attended")
      .flatMap((s) => (s.photos || []).filter((p) => p && p.onHome && p.url).map((p) => ({ url: p.url, pos: focusOf(p), alt: p.caption || altFor(s) }))));
    const heroSrc = (window.STUDIO_CONFIG?.heroImage || "").trim() || (homeSlides[0] ? homeSlides[0].url : "") || (newestCover ? newestCover.url : "");
    // A stand-in cover is a portrait, framed for the album grid: keep the top
    // of it, where the face is, when a phone crops it to a wide strip.
    const heroFocus = ((window.STUDIO_CONFIG?.heroImage || "").trim() ? (window.STUDIO_CONFIG?.heroFocus || "50% 35%") : (homeSlides[0] ? homeSlides[0].pos : "50% 12%")).trim();
    const heroAlt = ((window.STUDIO_CONFIG?.heroImage || "").trim() ? (window.STUDIO_CONFIG?.heroAlt || "") : (newestCover ? newestCover.alt : "")).trim() || "Studio photography by nerdyphotographer.in";
    CURRENT_VIEW_SHOOTS = feat;
    const brandCount = new Set(SHOOTS.filter(s => s.client && s.client.trim() && s.type !== "Workshop Attended").map(s => s.brand)).size;
    const activeBrands = BRANDS.filter(b => SHOOTS.some(s => s.brand === b && s.client && s.client.trim() && s.type !== "Workshop Attended"));
    const displayBrands = activeBrands.length ? activeBrands : BRANDS;
    const clientNames = [...new Set(SHOOTS.filter(s => s.type !== "Workshop Attended").map(s => s.client).filter(c => c && c.trim()))];
    // Partners strip: every distinct brand on a published album, minus the
    // placeholders. Two rows drifting opposite ways; a brand shows as its
    // logo when STUDIO_CONFIG.partnerLogos names one, otherwise as a wordmark.
    // Appears once there are brands to show; until then the client band stays.
    const partnerNames = [...new Set(SHOOTS
      .filter(s => !s.isTestimonial && s.type !== "Workshop Attended")
      .map(s => (s.brand || "").trim())
      .filter(b => b && !/^(personal project|other|none|n\/a|self|-)$/i.test(b)))];
    const partnerLogos = (window.STUDIO_CONFIG && window.STUDIO_CONFIG.partnerLogos) || {};
    const partnerItem = (name) => partnerLogos[name]
      ? `<span class="partner"><img src="${esc(partnerLogos[name])}" alt="${esc(name)}" loading="lazy" /></span>`
      : `<span class="partner">${esc(name)}</span>`;
    const partnerRow = (names, dir) => {
      // Pad short rows so the loop never shows a gap, then repeat the set
      // twice: the animation slides exactly one set width.
      let list = names.slice();
      while (list.length && list.length < 6) list = list.concat(names);
      const set = `<div class="partners-set">${list.map(partnerItem).join("")}</div>`;
      return `<div class="partners-row" data-dir="${dir}"><div class="partners-track">${set}${set}</div></div>`;
    };
    const rowA = partnerNames.filter((_, i) => i % 2 === 0);
    const rowB = partnerNames.filter((_, i) => i % 2 === 1);
    const partnersHtml = partnerNames.length >= 2 ? `
      <section class="partners" aria-label="Our partners">
        <div class="container partners-head reveal">
          <p class="eyebrow">Our partners</p>
          <h2>Trusted by brands &amp; publications</h2>
        </div>
        ${partnerRow(rowA.length ? rowA : partnerNames, "ltr")}
        ${partnerRow(rowB.length ? rowB : partnerNames, "rtl")}
      </section>` : "";
    const nerdyLetters = "NERDY".split("").map((ch, i) =>
      `<span class="wm-letter" style="--i:${i}">${esc(ch)}</span>`
    ).join("");
    const subLetters = "PHOTOGRAPHER".split("").map((ch, i) =>
      `<span class="wm-sub-letter" style="--i:${i}">${esc(ch)}</span>`
    ).join("");

    const allT = getAllTestimonials();
    // A testimonial can be kept off the home page without being unpublished —
    // the studio's own switch. Everything published before that switch
    // existed counts as "yes", which is what it has always done.
    // All of them, in a new order each visit: the strip turns through them (startTestimonialRotor), a few at a time.
    const homeT = shuffleArray(allT.filter((t) => t.onHome !== false));
    return `
      <section class="hero ${heroSrc ? "hero-shot" : "hero-mono hero-brand"}">
        ${heroSrc ? `
          ${homeSlides.length > 1 ? `<div class="hero-slides" data-seconds="${getHomeSlideSeconds()}" aria-roledescription="slideshow">${homeSlides.map((h, i) => `<img class="hero-slide${i === 0 ? " is-on" : ""}" ${i === 0 ? `src="${esc(h.url)}" fetchpriority="high"` : `data-src="${esc(h.url)}"`} style="object-position: ${esc(h.pos)};" alt="${esc(h.alt)}" decoding="async" />`).join("")}</div>` : `<img class="hero-shot-img${(window.STUDIO_CONFIG?.heroImage || "").trim() ? "" : " hero-shot-portrait"}" src="${esc(heroSrc)}"${srcsetAttr({ url: heroSrc }, "100vw")} style="object-position: ${esc(heroFocus)};" alt="${esc(heroAlt)}" fetchpriority="high" decoding="async" />`}
          <div class="hero-shot-scrim" aria-hidden="true"></div>
        ` : `<div class="hero-bg" aria-hidden="true"></div>${cameraSvg()}`}
        <div class="container hero-inner">
          <div class="hero-topline reveal">
            <span class="hero-topline-l">The Creative Studio</span>
            <span class="hero-topline-r">Noida · Delhi NCR</span>
          </div>
          <div class="hero-brandmark">
            <h1 class="hero-wordmark hero-wordmark-nerdy" aria-label="nerdyphotographer.in — model portfolio &amp; fashion photographer in Noida">
              ${nerdyLetters}
            </h1>
            <p class="hero-subword" aria-hidden="true">${subLetters}</p>
          </div>
          <div class="hero-mono-foot">
            <p class="hero-mono-tagline reveal"><span class="hero-accent">Model portfolios</span>, fashion &amp; fitness, shot in Noida.</p>
            <div class="hero-actions reveal">
              <a href="/albums/" data-link class="btn btn-dark">See the work →</a>
              <a href="${esc(compCardsHref())}" data-link class="btn btn-ghost">Model portfolios</a>
              ${isAdmin() ? `<a href="/upload" data-link class="btn btn-ghost">Publish a shoot</a>` : `<a href="/book/" data-link class="btn btn-ghost">Book a shoot</a>`}
            </div>
          </div>
        </div>
        <div class="hero-scroll" aria-hidden="true"><span></span>SCROLL</div>
      </section>
      <h2 class="visually-hidden">Model portfolio, fashion &amp; fitness photography in Noida &amp; Delhi NCR</h2>

      ${partnersHtml}
      ${clientNames.length && !partnersHtml ? `
      <div class="marquee" aria-hidden="true">
        <div class="marquee-track">
          ${(clientNames.concat(clientNames)).map((c) => `<span>${esc(c)}</span><span>·</span>`).join("")}
        </div>
      </div>
      ` : ''}

      <!-- FEATURED PHOTOSHOOTS -->
      <section class="section container section-divider">
        ${kineticWord("WORKS")}
        <div class="section-head row reveal" style="margin-top: 8px;">
          <div><p class="eyebrow">Latest</p><h2>Photoshoots</h2></div>
          <a href="/albums/" data-link class="link-arrow">All albums →</a>
        </div>
        <div class="noth-work-list" data-paginate="6" aria-label="Photoshoots">${feat.map(nothWorkCard).join("")}</div>
      </section>

      <!-- SERVICES (WHO I SHOOT FOR) -->
      <section class="section container section-divider">
        <div class="section-head section-head-center reveal">
          <p class="eyebrow">Services</p>
          <h2>Who I shoot for</h2>
        </div>
        <div class="services-grid reveal-stagger">
          ${liveServiceLinks().map((v) => `
          <a href="/services/${v.slug}/" data-link class="service-card" style="display: block; text-decoration: none; color: inherit; cursor: pointer;">
            <div class="service-kicker">${esc(v.kicker)}</div>
            <h3>${esc(v.title)}</h3>
            <p>${esc(v.blurb)}</p>
            <span class="link-arrow" style="margin-top: 12px; display: inline-block; font-size: var(--font-xs); font-weight: 700; color: var(--accent-text);">${esc(v.cta)} →</span>
          </a>`).join("")}
        </div>
      </section>

      <!-- QUICK LINKS -->
      <section class="section container">
        <div class="quick-links-grid reveal" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; margin: 40px 0;">
          <a href="${esc(compCardsHref())}" data-link class="btn btn-dark" style="text-align: center; padding: 16px 24px;">Model portfolios &amp; comp cards →</a>
          <a href="/workshop-attended/" data-link class="btn btn-dark" style="text-align: center; padding: 16px 24px;">Workshops attended →</a>
        </div>
      </section>

      ${homeT.length ? `
      <!-- TESTIMONIALS (CLIENT REACTIONS) -->
      <section class="section container" style="border-top: 1px solid var(--line); padding-top: 60px; margin-top: 60px;">
        <div class="section-head row reveal" style="margin-bottom: 40px;">
          <div>
            <p class="eyebrow">Client Reactions</p>
            <h2>Testimonials &amp; Trust</h2>
          </div>
        </div>
        <div class="tm-rotor" id="tmRotor" aria-roledescription="carousel" aria-label="Client reactions"><div class="tm-grid">${homeT.map((t, i) => testimonialCard(t, i).replace('class="tm-card reveal"', 'class="tm-card"')).join("")}</div></div>
        <div class="tm-home-foot reveal">
          <a href="/testimonials/" data-link class="btn btn-dark">${allT.length > 3 ? `View all ${allT.length} testimonials` : "Read the testimonials"} →</a>
          <a href="/#tmHomeWrite" data-link class="btn btn-ghost">Write one →</a>
        </div>
        <!-- The short form: a visitor can write one here without leaving the page. -->
        <div class="tm-write tm-home-write" id="tmHomeWrite">${testimonialFormCard({ compact: true, level: 3 })}</div>
      </section>
      ` : ''}

      <!-- CTA BAND (the studio's only: visitors get the footer's "Book a shoot") -->
      ${isAdmin() ? `<section class="cta-band" style="border-top: 1px solid var(--line); margin-top: 60px;">
        <div class="container reveal">
          ${isAdmin() ? `
            <h2>Your shoot belongs in the archive.</h2>
            <a href="/upload" data-link class="btn btn-dark">Publish your photoshoot →</a>
          ` : ``}
        </div>
      </section>` : ""}`;
  }

  // Full listing of every album — the "All albums" page.
  function viewAlbums() {
    const userIsAdmin = isAdmin();
    const list = SHOOTS.filter(s => {
      if (s.type === "Workshop Attended") return false;
      if (!userIsAdmin && s.isPublic === false) return false;
      return true;
    });
    CURRENT_VIEW_SHOOTS = list;

    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">The archive</p>
          ${kineticH1("Albums")}
          <p class="page-sub reveal">${list.length} album${list.length !== 1 ? "s" : ""} in the archive — every photoshoot, newest first.</p>
        </div>
      </section>
      <section class="section container full-bleed" style="padding-top: 0;">
        <h2 class="visually-hidden">Every album</h2>
        <div class="noth-work-list" id="albumsMainGrid" data-paginate="9" aria-label="Albums">${list.map(nothWorkCard).join("") || emptyCat()}</div>
      </section>
      ${isAdmin() ? `<section class="cta-band">
        <div class="container reveal">
          ${isAdmin() ? `
            <h2>Add another to the archive.</h2>
            <a href="/upload" data-link class="btn btn-dark">Publish a photoshoot →</a>
          ` : ``}
        </div>
      </section>` : ""}`;
  }

  // Shared album view — anyone with the link can view
  function viewSharedAlbum(albumId) {
    const album = resolveShareId(albumId, SHOOTS, cardShoots());
    // `isPublic !== false`, not `isPublic` — every other gate in the app
    // treats a missing flag as public (see loadShoots and viewAlbums), and
    // the flag only exists on albums saved since the checkbox was added.
    // Testing it as truthy meant every album published before that — six of
    // the nine live ones — answered "Album not found" to its own share link.
    if (!album || album.isPublic === false) {
      return `
        <section class="page-head">
          <div class="container">
            <h1 class="kinetic-h1">Album not found</h1>
            <p class="page-sub reveal">This link doesn't match any published album. It may have been shared before the album was renamed, or the album may since have been unpublished.</p>
            <div class="hero-actions" style="margin-top: 18px;">
              <a href="/" data-link class="btn btn-dark">Back home →</a>
              <a href="${esc(compCardsHref())}" data-link class="btn btn-ghost">Model portfolios</a>
            </div>
          </div>
        </section>`;
    }
    CURRENT_VIEW_SHOOTS = [album];
    // The share page showed one card and asked for one more tap before any
    // photograph (Sep 2026 audit, V14). An album goes straight to its own page;
    // the share address keeps its link preview for WhatsApp and the like.
    if (!album.isCompCard && albumPathFor(album)) {
      const to = albumPathFor(album);
      setTimeout(() => { if (/^\/share\/?$/.test(location.pathname)) { history.replaceState(null, "", to); render(); } }, 0);
    }
    const title = getTalentCleanName(album.isCompCard ? album.talent : (album.title || "Untitled"));
    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">Shared ${album.isCompCard ? "Model portfolio" : "Album"}</p>
          <h1 class="kinetic-h1">${esc(title)}</h1>
          ${album.description ? `<p class="page-sub reveal">${esc(album.description)}</p>` : ""}
        </div>
      </section>
      <section class="section container full-bleed">
        ${album.isCompCard
          ? `<div class="work-list">${fullBleedBlock(album, 0, { pageHasName: true })}</div>`
          : `<div class="noth-work-list">${nothWorkCard(album, 0)}</div>`}
      </section>`;
  }

  function viewWorkshopAttended() {
    const list = SHOOTS.filter(s => s.type === "Workshop Attended");
    CURRENT_VIEW_SHOOTS = list;
    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">Workshops</p>
          ${kineticH1("Workshops", "kinetic-h1-wide")}
          <p class="page-sub reveal" style="max-width: 600px; line-height: 1.6; opacity: 1 !important; visibility: visible !important; transform: none !important;">Workshops I have attended, and the techniques I learned at them.</p>
        </div>
      </section>
      <section class="section container full-bleed">
        <h2 class="sr-only">Workshop albums</h2>
        <div class="noth-work-list">${list.map(nothWorkCard).join("") || `<p class="page-sub">No workshop albums published yet. Go to <a href="/upload" data-link style="text-decoration:underline; font-weight:600; color:var(--accent-text);">Upload</a> to add one with type 'Workshop Attended'.</p>`}</div>
      </section>
    `;
  }

  // The Analytics screen (rankedBarsHtml, renderAnalytics, viewAnalytics and
  // wireAnalytics) lived here. Its only source of numbers was the
  // never-deployed Render host, and its Load button put the admin passcode
  // into a query string. The /analytics route has redirected to home for a
  // long time, so nothing ever reached it. Removed in v443; real traffic is in
  // Google Analytics.

  /* ============================================================
     § CALENDAR AVAILABILITY & BOOKING SYSTEM DATA
     ============================================================ */
  if (!window.WPS_DATA) window.WPS_DATA = {};
  /* The published data.js is the calendar the whole studio shares; this
     device's localStorage is a working copy that can also hold bookings taken
     here but not published yet.

     The old merge was `Object.assign(defaults, published, saved)`. `saved` was
     applied LAST and Object.assign is shallow, so the localStorage snapshot
     replaced the ENTIRE published `bookedDates` map. Once a browser had any
     saved copy it could never see a newer publish again — that is why the
     calendar kept showing old data.

     Now the two sides are merged per date and per booking, so newly published
     bookings arrive and unpublished local ones survive. Deletions travel as
     tombstones (the same pattern data.js already uses for deleted albums via
     DELETED_IDS) rather than by dropping anything merely absent — "absent" is
     indistinguishable from "booked on another device", and guessing wrong
     there destroys real bookings. */
  const CAL_STORE_KEY = "wps-calendar-settings";

  const readSavedCalSettings = () => {
    try { return JSON.parse(localStorage.getItem(CAL_STORE_KEY) || "{}") || {}; }
    catch (e) { return {}; }
  };

  /* Identity of one booking, for de-duplication and for tombstones. Scoped by
     date on purpose: a shoot-derived entry keeps the same `shoot-<id>` across a
     date correction, so an id-only key would have the tombstone for the old
     date immediately delete the freshly written entry on the new one. Falls
     back to the name for legacy rows saved before bookings carried ids. */
  const calBookingKey = (dKey, b) => `${dKey}::${(b && (b.id || b.name)) || ""}`;

  function mergeCalendarSettings(published, saved) {
    const pub = published || {};
    const loc = saved || {};
    const publishedAt = Number(pub.updatedAt) || 0;
    const syncedAt = Number(loc.syncedAt) || 0;
    // A publish newer than the one this device last reconciled with is the
    // studio's current word on availability, so its blocked/opened maps win.
    // Otherwise this device holds the freshest edits and keeps its own.
    // A visitor never edits availability, so the studio's published word
    // always wins for them. A client who had once booked kept the calendar as
    // it was that day, for ever, because every publish is stamped 0 (Sep 2026
    // audit, B9). Only the studio's own devices keep local edits.
    const publishedIsNewer = !isAdmin() || publishedAt > syncedAt;

    const removedIds = new Set([
      ...(Array.isArray(pub.removedBookingIds) ? pub.removedBookingIds : []),
      ...(Array.isArray(loc.removedBookingIds) ? loc.removedBookingIds : []),
    ]);

    /* Blocked and opened days, one date at a time. The whole map used to
       come from one side, so a Saturday blocked on the laptop reopened the
       moment the phone published a price change (Sep 2026 audit, A3). Each
       change now stamps its date (dateStamps), and the side that changed a
       date last decides it. A date neither side has stamped — every one set
       before v533 — follows the old whole-calendar rule. A visitor's device
       never stamps, so the studio's word wins there as before. */
    const pubSt = (pub.dateStamps && typeof pub.dateStamps === "object") ? pub.dateStamps : {};
    const locSt = (isAdmin() && loc.dateStamps && typeof loc.dateStamps === "object") ? loc.dateStamps : {};
    const locSide = (k) => loc[k] || pub[k] || {};
    const sideFor = (d) => {
      const a = Number(locSt[d]) || 0, b = Number(pubSt[d]) || 0;
      if (a || b) return a > b ? "loc" : "pub";
      return publishedIsNewer ? "pub" : "loc";
    };
    const customBlockedDates = {}, customOpenedDates = {}, dateStamps = {};
    const allDates = new Set([pub.customBlockedDates, pub.customOpenedDates, loc.customBlockedDates, loc.customOpenedDates, pubSt, locSt]
      .flatMap((m) => Object.keys(m || {})));
    allDates.forEach((d) => {
      const side = sideFor(d);
      const blocked = side === "pub" ? (pub.customBlockedDates || {}) : locSide("customBlockedDates");
      const opened = side === "pub" ? (pub.customOpenedDates || {}) : locSide("customOpenedDates");
      if (blocked[d]) customBlockedDates[d] = true;
      if (opened[d]) customOpenedDates[d] = true;
      const st = Math.max(Number(pubSt[d]) || 0, Number(locSt[d]) || 0);
      if (st) dateStamps[d] = st;
    });

    const merged = {
      customBlockedDates,
      customOpenedDates,
      dateStamps,
      bookedDates: {},
      removedBookingIds: [...removedIds],
      paymentScheduleType: (publishedIsNewer ? pub.paymentScheduleType : loc.paymentScheduleType) || pub.paymentScheduleType || loc.paymentScheduleType || "5050",
      productionScheduleType: (publishedIsNewer ? pub.productionScheduleType : loc.productionScheduleType) || pub.productionScheduleType || loc.productionScheduleType || "503020",
      updatedAt: publishedAt,
      syncedAt: Math.max(publishedAt, syncedAt),
    };

    /* Union both sides, dropping anything tombstoned. A booking both sides
       hold is ONE record made of both: the published copy only ever carries
       what a visitor may see (the date's kind, not who booked it), and it
       used to replace this device's copy outright — client name, phone and
       notes were gone from the studio's own calendar at the next save. The
       copy changed last decides its status; this device's private details
       are always kept. */
    /* The monthly test-shoot limits (v607): whichever side was set last wins,
       by the stamp inside the object, so clearing every limit is a newer
       answer rather than a missing one. A visitor never sets them, so the
       published word is always theirs. */
    {
      const asObj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : null);
      const pl = asObj(pub.testShootLimits), ll = isAdmin() ? asObj(loc.testShootLimits) : null;
      const pick = pl && ll ? ((Number(ll.at) || 0) > (Number(pl.at) || 0) ? ll : pl) : (ll || pl);
      if (pick) merged.testShootLimits = pick;
      // What the booking page offers (project types, session lengths, extra deliverables): the same rule, the same
      // stamp. A visitor never sets it, so for them the published word is the only one.
      const pb = asObj(pub.bookingOptions), lb = isAdmin() ? asObj(loc.bookingOptions) : null;
      const pickB = pb && lb ? ((Number(lb.at) || 0) > (Number(pb.at) || 0) ? lb : pb) : (lb || pb);
      if (pickB) merged.bookingOptions = pickB;
    }

    const byKey = new Map();
    const absorb = (bookedDates, fromDevice) => {
      // A visitor's own request is not a confirmed booking, so it must not
      // paint their date as "already booked" on their device.
      if (fromDevice && !isAdmin()) return;
      Object.entries(bookedDates || {}).forEach(([dKey, list]) => {
        (Array.isArray(list) ? list : []).forEach((b) => {
          if (!b) return;
          const key = calBookingKey(dKey, b);
          if (removedIds.has(key)) return;
          const have = byKey.get(key);
          if (!have) { byKey.set(key, { dKey, b }); return; }
          const [p, l] = fromDevice ? [have.b, b] : [b, have.b];
          const newerPub = (Number(p.updatedAt) || 0) > (Number(l.updatedAt) || 0);
          have.b = newerPub ? { ...l, ...p } : { ...p, ...l };
          /* The published copy says only which half of the day is taken (`part`); this device knows the session itself,
             and the session wins when the two are read. So when the published copy is the newer word and says something
             else, its answer is written back as the session — otherwise an older session here would outvote a change
             made on another device. The part is then dropped: this device reads the session. */
          if (l.duration && p.part !== undefined) {
            if (newerPub && bookingDayPart({ ...l, part: undefined }) !== p.part) have.b.duration = p.part === "am" ? "Half Day (Morning)" : p.part === "pm" ? "Half Day (Afternoon)" : "Full Day";
            delete have.b.part;
          }
          // Published as "busy" so clients learn nothing; this device knows it is a meeting.
          if (l.status === "meeting" && have.b.status === "busy") have.b.status = "meeting";
        });
      });
    };
    absorb(pub.bookedDates);
    absorb(loc.bookedDates, true);
    byKey.forEach(({ dKey, b }) => {
      if (!merged.bookedDates[dKey]) merged.bookedDates[dKey] = [];
      merged.bookedDates[dKey].push(b);
    });

    return merged;
  }
  // The admin's publish merges the live calendar with this device's copy the
  // same way (admin.js), so the two can never disagree on the rule.
  window.mergeCalendarSettings = (pub, loc) => mergeCalendarSettings(pub, loc);
  // Marks the day as changed here, now — see dateStamps above.
  function stampCalDate(settings, dKey) {
    if (!settings.dateStamps || typeof settings.dateStamps !== "object") settings.dateStamps = {};
    settings.dateStamps[dKey] = Date.now();
  }

  window.WPS_DATA.CALENDAR_SETTINGS = mergeCalendarSettings(
    window.WPS_DATA.CALENDAR_SETTINGS,
    readSavedCalSettings()
  );

  /* This swallowed every error, so a device whose storage was full lost each
     calendar edit in silence: the booking left the screen, the toast said
     "Booking removed", and the next load brought it back from the published
     copy. The studio asked why they could not delete a booking (Sep 24 2026).
     Bookings carry their attachments as data URLs, so filling this store is
     not a remote possibility — it is the ordinary way it fails.

     It says so now, and the callers stop claiming success. */
  function saveCalendarSettings() {
    try {
      localStorage.setItem(CAL_STORE_KEY, JSON.stringify(window.WPS_DATA.CALENDAR_SETTINGS));
      return true;
    } catch (e) {
      const full = e && (e.name === "QuotaExceededError" || e.code === 22 || e.code === 1014);
      if (typeof toast === "function") {
        toast(full
          ? "NOT SAVED — this device's storage is full. Open a booking's Details and remove an attachment, then try again."
          : "NOT SAVED — this device would not keep the change. Private browsing blocks it.");
      }
      return false;
    }
  }

  function sanitizeCalendarBookings() {
    const settings = window.WPS_DATA?.CALENDAR_SETTINGS;
    if (!settings || !settings.bookedDates) return;
    let changed = false;
    Object.keys(settings.bookedDates).forEach(dKey => {
      const list = settings.bookedDates[dKey];
      if (Array.isArray(list)) {
        list.forEach(b => {
          if (b.name && /anticipated|tentative|hold/i.test(b.name)) {
            if (!b.isTentative || b.status !== "tentative") {
              b.isTentative = true;
              b.status = "tentative";
              changed = true;
            }
          }
          if (b.type && /anticipated|tentative|hold/i.test(b.type)) {
            if (!b.isTentative || b.status !== "tentative") {
              b.isTentative = true;
              b.status = "tentative";
              changed = true;
            }
          }
        });
      }
    });
    if (changed) {
      saveCalendarSettings();
    }
  }

  function syncCalendarWithShoots() {
    if (!window.WPS_DATA?.CALENDAR_SETTINGS) return;
    if (!window.WPS_DATA.CALENDAR_SETTINGS.bookedDates) {
      window.WPS_DATA.CALENDAR_SETTINGS.bookedDates = {};
    }
    const booked = window.WPS_DATA.CALENDAR_SETTINGS.bookedDates;
    let changed = false;

    // Entries derived from a published shoot are owned by that shoot, so they
    // have to follow it: this used to only ever ADD them, which left a phantom
    // booking on the calendar forever when a shoot was deleted, and left one
    // at BOTH dates when a shoot's date was corrected.
    //
    // Only ever prune against the COMPLETE shoot list. A visitor's SHOOTS is
    // filtered (future and non-public shoots are stripped), so pruning there
    // would delete the bookings for every upcoming shoot and show those dates
    // back to clients as free. Admin devices hold the full list; their pruning
    // reaches everyone else through the tombstones below.
    if (isAdmin()) {
      const shootDateById = new Map();
      (window.SHOOTS || []).forEach((s) => {
        if (s && s.id && s.date && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) shootDateById.set(s.id, s.date);
      });
      if (!Array.isArray(window.WPS_DATA.CALENDAR_SETTINGS.removedBookingIds)) {
        window.WPS_DATA.CALENDAR_SETTINGS.removedBookingIds = [];
      }
      const tombstones = window.WPS_DATA.CALENDAR_SETTINGS.removedBookingIds;
      Object.keys(booked).forEach((dKey) => {
        const list = Array.isArray(booked[dKey]) ? booked[dKey] : [];
        const kept = list.filter((b) => !b || !b.shootId || shootDateById.get(b.shootId) === dKey);
        if (kept.length === list.length) return;
        list.filter((b) => b && b.shootId && shootDateById.get(b.shootId) !== dKey)
            .forEach((b) => { const k = calBookingKey(dKey, b); if (!tombstones.includes(k)) tombstones.push(k); });
        changed = true;
        if (kept.length) booked[dKey] = kept;
        else delete booked[dKey];
      });
    }

    /* Every published shoot pencils its own date in — but until Sep 24 2026
       this loop did not look at the tombstones, so a booking the studio had
       just cancelled was put straight back on the next load, under the id
       `shoot-<id>` rather than the id it was removed under. The studio
       cancelled the same day over and over and asked why they could not
       delete it; the tombstone list in data.js is full of the evidence. */
    const tombs = new Set(window.WPS_DATA.CALENDAR_SETTINGS.removedBookingIds || []);
    (window.SHOOTS || []).forEach(s => {
      if (!s.date || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) return;
      const dKey = s.date;
      // Removed on purpose: leave the day alone. Both the id this loop would
      // give it and the one it may have carried when it was cancelled.
      if (tombs.has(`${dKey}::shoot-${s.id}`) || tombs.has(`${dKey}::${s.id}`)
        || (s.title && tombs.has(`${dKey}::${s.title}`))) return;
      if (!booked[dKey]) booked[dKey] = [];
      const exists = booked[dKey].some(b => b.shootId === s.id || b.name === s.title);
      if (!exists) {
        booked[dKey].push({
          id: `shoot-${s.id}`,
          shootId: s.id,
          name: s.title || s.client || "Published Production",
          type: s.type || s.activity || "Shoot",
          duration: "Full Day",
          status: s.type === "Workshop Attended" ? "workshop" : "confirmed",
          isTentative: false,
          notes: `Published Portfolio Shoot: ${s.title}`
        });
        changed = true;
      }
    });
    if (changed) {
      saveCalendarSettings();
    }
  }

  function parseToCalKey(str) {
    if (!str) return null;
    const trimmed = String(str).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
      const da = String(dmyMatch[1]).padStart(2, "0");
      const mo = String(dmyMatch[2]).padStart(2, "0");
      const yr = dmyMatch[3];
      return `${yr}-${mo}-${da}`;
    }
    const dObj = new Date(trimmed);
    if (isNaN(dObj.getTime())) return null;
    /* A date with no year in it is not a date.
       V8 answers `new Date("August 15")` with the year 2001, so a half-parsed
       string does not fail — it succeeds, quietly, on a day twenty-five years
       ago. The studio's calendar carries three such entries. Anything without
       a four-digit year is refused rather than guessed at, because a wrong
       day in a booking calendar is worse than no day. */
    if (!/\d{4}/.test(trimmed)) return null;
    const yr = dObj.getFullYear();
    const mo = String(dObj.getMonth() + 1).padStart(2, "0");
    const da = String(dObj.getDate()).padStart(2, "0");
    return `${yr}-${mo}-${da}`;
  }

  function syncCalendarWithAudits() {
    if (!window.WPS_DATA?.CALENDAR_SETTINGS) return;
    // Rebuilding bookings from signed contracts is the studio's recovery tool.
    // On a client's own device the only contract is their own request, and
    // it painted their date "already booked" as if confirmed (Sep 2026 audit, B9).
    if (!isAdmin()) return;
    if (!window.WPS_DATA.CALENDAR_SETTINGS.bookedDates) {
      window.WPS_DATA.CALENDAR_SETTINGS.bookedDates = {};
    }
    const booked = window.WPS_DATA.CALENDAR_SETTINGS.bookedDates;
    const audits = getLocalContractAudits();
    if (!Array.isArray(audits) || audits.length === 0) return;

    let changed = false;
    audits.forEach(audit => {
      if (!audit || !audit.date) return;
      /* Split only when the whole thing is not itself a date.
         This split exists for a booking over several days ("15 Aug, 16 Aug"),
         but it was applied first and unconditionally — so a contract dated
         "August 15, 2026" became ["August 15", "2026"], and neither half is
         the booking. "August 15" has no year, and V8 defaults a year-less
         date to 2001; "2026" parses as the 1st of January. The studio's live
         calendar carries exactly that: bookings on 2001-08-15, 2001-10-17 and
         2026-01-01 whose contract numbers say August 2026. The real day was
         never blocked by this path at all, which is the part that could cost
         a double booking rather than just look untidy. */
      const whole = String(audit.date).trim();
      const rawParts = parseToCalKey(whole)
        ? [whole]
        : whole.split(/[,–]/).map(s => s.trim()).filter(Boolean);
      rawParts.forEach(pStr => {
        const dKey = parseToCalKey(pStr);
        if (!dKey) return;
        if (!booked[dKey]) booked[dKey] = [];
        /* Is it already here?
           This asked about contractNumber, name and email — and all three are
           stripped out of the published data.js on purpose, so that a public
           file carries no client details (v443). On any device reading the
           published calendar every one of them is undefined, the test can
           never match, and the same booking is appended again on every run.
           That is why the live file lists some bookings two and three times.
           The id survives the strip, because it IS the contract number, so
           that is what the question is asked of now. */
        const auditId = "b_audit_" + (audit.contractNumber || "");
        /* Deleted on purpose: leave the day alone. Without this the studio
           could not get a contract's booking off the calendar at all — they
           deleted it, the removal was recorded and even published, and this
           loop put it straight back on the very next load under the same id,
           then saved it. "i have deleted many times but its not going out of
           calander", Sep 24 2026. The shoot backfill above had the same fault
           and was fixed a version earlier; this one was missed because the
           day in question had no shoot on it. */
        const tombed = new Set(window.WPS_DATA.CALENDAR_SETTINGS.removedBookingIds || []);
        if (tombed.has(`${dKey}::${auditId}`)
          || (audit.contractNumber && tombed.has(`${dKey}::${audit.contractNumber}`))
          || (audit.clientName && tombed.has(`${dKey}::${audit.clientName}`))) return;
        const exists = booked[dKey].some(b =>
          (audit.contractNumber && b.id === auditId) ||
          (b.contractNumber && audit.contractNumber && b.contractNumber === audit.contractNumber) ||
          (b.name && b.email && b.name === audit.clientName && b.email === audit.clientEmail)
        );
        if (!exists) {
          booked[dKey].push({
            id: "b_audit_" + (audit.contractNumber || (Date.now() + "_" + Math.random().toString(36).slice(2, 6))),
            name: audit.clientName || "Client Booking",
            email: audit.clientEmail || "",
            phone: audit.clientPhone || audit.phone || "",
            type: audit.shootType || "Shoot",
            // The session the client chose (a half day now holds half the date); older records have none and stay a full day.
            duration: audit.duration || "Full Day",
            isTentative: false,
            status: "confirmed",
            notes: audit.notes || "",
            location: audit.location || "",
            contractVersion: audit.contractVersion || "V3.3",
            agreedToTerms: true,
            contractNumber: audit.contractNumber || "",
            inviteMeta: audit.inviteMeta || null,
            promoMeta: audit.promoMeta || null,
            financials: audit.financials || null,
            createdAt: audit.timestamp ? new Date(audit.timestamp).getTime() : Date.now()
          });
          changed = true;
        }
      });
    });
    if (changed) {
      saveCalendarSettings();
    }
  }

  sanitizeCalendarBookings();
  syncCalendarWithShoots();
  syncCalendarWithAudits();

  function getCalDateKey(d) {
    if (!d) return "";
    if (typeof d === "string") return d;
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    return `${yr}-${mo}-${da}`;
  }

  /* What kind of day a calendar entry is. Hoisted out of getCalDateStatus so the
     monthly test-shoot count (below) asks exactly the same questions the date
     picker does. They only read fields the published calendar keeps (type,
     contractVersion, status, isTentative), so the studio's device and a client's
     browser reach the same answer. */
  const isTentativeBooking = (b) => {
    if (b.isTentative || b.status === "tentative") return true;
    if (b.name && /anticipated|tentative|hold/i.test(b.name)) return true;
    if (b.type && /anticipated|tentative|hold/i.test(b.type)) return true;
    return false;
  };
  const isWorkshopBooking = (b) => b.status === "workshop";
  const isAssistingBooking = (b) => b.status === "assisting";
  const isTestShootBooking = (b) => /TFP|Selective Collaboration/i.test(`${b.type || ""} ${b.contractVersion || ""} ${b.budget || ""}`);
  // A meeting or studio visit (v592). The studio's own copy says "meeting";
  // the published one says only "busy", which is all a client is told.
  const isBusyBooking = (b) => b.status === "meeting" || b.status === "busy";

  /* How much of a day an entry takes (Dec 2026, the owner: "make half day hold only half the date"): "am" for a half
     day booked for the morning, "pm" for the afternoon, "full" for everything else. Only a half day the client or the
     studio NAMED holds half: "Flexible / Photographer Choice", custom hours, a session left at the studio default, a
     half day with no side given, and every workshop, assisting day, meeting and entry with no session recorded keep the
     whole date, because nobody has said which half is free. The studio's copy knows the session ("Half Day Morning
     (10:30 AM – 2:30 PM)" from the booking form, "Half Day (Afternoon)" from the calendar's own forms); the published
     copy carries just this answer as `part` (a visitor is told which half is taken, not who booked it), so the session
     wins where both are present. The words morning/afternoon are what decide it: the hours also contain "AM" and "PM".
     A test shoot is the exception: it always holds half a day (testShootDayPart, below). */
  /* A test shoot is a half day whatever it was booked as (Dec 2026, the owner: "test shoots hold half a date"). The studio
     picks which half, so the morning (its standard window for them) holds the date unless the session says afternoon, or a
     custom call time is past noon. Only an explicit full day (an invite code can fix one) keeps the whole date. `startTime`
     ("13:30") is the form's own custom call time; a saved record carries it inside its session wording instead. */
  function testShootDayPart(b, dur) {
    // No session recorded: the published copy's own answer, and where there is none (an entry published before day
    // parts existed) the morning, which is what a test shoot holds.
    if (!dur) return b.part === "am" || b.part === "pm" || b.part === "full" ? b.part : "am";
    if (/^full\s*day/i.test(dur)) return "full";
    // A test shoot longer than a half day (extra hours, Dec 2026) holds the whole date.
    if (/custom/i.test(dur)) {
      const clock = (h, m, ap) => (Number(h) % 12 + (/pm/i.test(ap) ? 12 : 0)) * 60 + Number(m);
      const said = dur.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*(?:to|–|-)\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      const t24 = (v) => { const m = typeof v === "string" && v.match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
      const from = said ? clock(said[1], said[2], said[3]) : t24(b.startTime);
      const to = said ? clock(said[4], said[5], said[6]) : t24(b.endTime);
      if (from !== null && to !== null && (to - from + 1440) % 1440 > 240) return "full";
    }
    let startMin = null;
    if (/custom/i.test(dur)) {
      const t = typeof b.startTime === "string" ? b.startTime.match(/^(\d{1,2}):(\d{2})$/) : null;
      const w = dur.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (t) startMin = Number(t[1]) * 60 + Number(t[2]);
      else if (w) startMin = (Number(w[1]) % 12 + (/pm/i.test(w[3]) ? 12 : 0)) * 60 + Number(w[2]);
    }
    if (startMin !== null) return startMin >= 12 * 60 ? "pm" : "am";
    const morning = /morning/i.test(dur), afternoon = /afternoon|evening/i.test(dur);
    return afternoon && !morning ? "pm" : "am";
  }
  function bookingDayPart(b) {
    if (!b || typeof b !== "object") return "full";
    if (isWorkshopBooking(b) || isAssistingBooking(b) || isBusyBooking(b)) return "full";
    const dur = typeof b.duration === "string" ? b.duration.trim() : "";
    if (isTestShootBooking(b)) return testShootDayPart(b, dur);
    if (!dur) return b.part === "am" || b.part === "pm" ? b.part : "full";
    if (/studio default|flexible|custom/i.test(dur) || !/half\s*day/i.test(dur)) return "full";
    const morning = /morning/i.test(dur), afternoon = /afternoon|evening/i.test(dur);
    return morning && !afternoon ? "am" : afternoon && !morning ? "pm" : "full";
  }
  const dayPartWord = (part) => (part === "am" ? "morning" : part === "pm" ? "afternoon" : "day");
  window.bookingDayPart = bookingDayPart;
  window.dayPartWord = dayPartWord;

  /* Test shoots already on the calendar become half days (Dec 2026, the owner: "make all existing test shoots half
     days"). Until then the studio's own forms recorded a test shoot as a plain "Full Day" unless told otherwise, so every
     one held the whole date. Done once, on the studio's own device, to the test shoots from today on whose session is
     missing or a plain full day: each becomes the morning half day, and the studio can move it to the afternoon in Edit.
     A full day with its hours written in (an invite code that fixes one) is the studio's choice and is left alone, and so
     are shoots already past, which free nothing. The change is stamped so it outvotes the published copy, and the
     calendar is marked as not published: visitors see the freed half once the studio next presses Publish. */
  function halveExistingTestShoots() {
    const FLAG = "wps_testshoots_halved_v654";
    try {
      if (!isAdmin() || localStorage.getItem(FLAG)) return;
      const settings = window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS;
      if (!settings || !settings.bookedDates) return;
      const today = window.codeTodayKey ? window.codeTodayKey() : "";
      const now = Date.now();
      let changed = 0;
      Object.entries(settings.bookedDates).forEach(([dKey, list]) => {
        if (!today || dKey < today || !Array.isArray(list)) return;
        list.forEach((b) => {
          if (!b || !isTestShootBooking(b) || isWorkshopBooking(b) || isAssistingBooking(b) || isBusyBooking(b)) return;
          const dur = typeof b.duration === "string" ? b.duration.trim() : "";
          if (dur && !/^full\s*day$/i.test(dur)) return;
          b.duration = "Half Day (Morning)";
          b.updatedAt = now;
          changed++;
        });
      });
      if (changed) {
        if (!saveCalendarSettings()) return;
        if (window.markUnpublished) window.markUnpublished("calendar");
        setTimeout(() => { if (typeof toast === "function") toast(`${changed} test shoot${changed === 1 ? "" : "s"} on your calendar ${changed === 1 ? "is" : "are"} now a half day (the morning), so the afternoon is free for clients. Press Publish now to show it on the site.`); }, 2500);
      }
      localStorage.setItem(FLAG, String(now));
    } catch (e) { /* try again next time */ }
  }
  halveExistingTestShoots();

  /* ---- Test shoots per month (v607) -------------------------------------
     The studio says how many test shoots it will do in a month; a client who
     asks for one in a month that is full is told so. CALENDAR_SETTINGS carries
       testShootLimits: { default: n | null, months: { "2026-11": n }, at: ms }
     A month's own number wins over the default; neither means no limit (what
     every month had before). 0 is a limit too: no test shoots that month.

     What uses up a month: the CONFIRMED test shoots on the calendar the studio
     has published (the owner's choice, Oct 2026). A hold, a penciled-in day, a
     workshop, assisting day or meeting does not. There is no server, so a
     client's request is not counted until the studio puts it on the calendar
     and publishes — two clients can ask for the last place before that.
     The studio itself is never held to it: only the booking form asks. */
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const testShootMonthKey = (dateKeyOrDate) => String(typeof dateKeyOrDate === "string" ? dateKeyOrDate : getCalDateKey(dateKeyOrDate)).slice(0, 7);
  const testShootMonthName = (monthKey) => { const m = /^(\d{4})-(\d{2})$/.exec(monthKey || ""); return m ? `${MONTH_NAMES[+m[2] - 1]}${+m[1] !== new Date().getFullYear() ? " " + m[1] : ""}` : String(monthKey || ""); };
  const testShootMonthAfter = (monthKey, n = 1) => { const m = /^(\d{4})-(\d{2})$/.exec(monthKey); const d = new Date(+m[1], +m[2] - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const isConfirmedTestShoot = (b) => !!b && b.status !== "pencil" && !isTentativeBooking(b) && !isWorkshopBooking(b) && !isAssistingBooking(b) && !isBusyBooking(b)
    && /TFP|Selective Collaboration|test shoot/i.test(`${b.type || ""} ${b.contractVersion || ""}`);
  // Only a number, or a number typed as text, is a limit: an empty box is saved as null, and Number(null) is 0 — "none this month" — so null (and anything else) must read as "no limit".
  const cleanLimit = (v) => { if (typeof v !== "number" && typeof v !== "string") return null; const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v); return Number.isInteger(n) && n >= 0 && n <= 99 ? n : null; };
  function testShootLimitFor(monthKey, settings) {
    const lim = (settings || window.WPS_DATA.CALENDAR_SETTINGS || {}).testShootLimits;
    if (!lim || typeof lim !== "object") return null;
    const own = lim.months && Object.prototype.hasOwnProperty.call(lim.months, monthKey) ? cleanLimit(lim.months[monthKey]) : null;
    return own !== null ? own : cleanLimit(lim.default);
  }
  function confirmedTestShootsIn(monthKey, settings) {
    const booked = (settings || window.WPS_DATA.CALENDAR_SETTINGS || {}).bookedDates || {};
    let n = 0;
    Object.keys(booked).forEach((dKey) => {
      if (dKey.slice(0, 7) !== monthKey) return;
      (Array.isArray(booked[dKey]) ? booked[dKey] : [booked[dKey]]).forEach((b) => { if (isConfirmedTestShoot(b)) n++; });
    });
    return n;
  }
  // { limit, used, left, full } for a month, or null when it has no limit.
  function testShootSpots(monthKey, settings) {
    const limit = testShootLimitFor(monthKey, settings);
    if (limit === null) return null;
    const used = confirmedTestShootsIn(monthKey, settings);
    return { monthKey, limit, used, left: Math.max(0, limit - used), full: used >= limit };
  }
  // The first month after this one that can take a test shoot, within a year.
  function nextTestShootMonth(monthKey, settings) {
    const now = getCalDateKey(new Date()).slice(0, 7);
    for (let i = 1; i <= 12; i++) {
      const k = testShootMonthAfter(monthKey, i);
      if (k < now) continue;
      const sp = testShootSpots(k, settings);
      if (!sp || !sp.full) return { monthKey: k, name: testShootMonthName(k), left: sp ? sp.left : null };
    }
    return null;
  }
  // "November: 1 of 2 test-shoot places left" — null when the month has no limit.
  function testShootSpotsLine(monthKey, settings) {
    const sp = testShootSpots(monthKey, settings);
    if (!sp) return null;
    const name = testShootMonthName(monthKey);
    if (sp.limit === 0) return `${name}: no test shoots planned`;
    if (sp.full) return `${name}: test shoots are full`;
    return `${name}: ${sp.left} of ${sp.limit} test-shoot place${sp.limit === 1 ? "" : "s"} left`;
  }
  // What a client is told when they ask for a test shoot in a month that is full.
  function testShootFullMessage(monthKey, settings) {
    const sp = testShootSpots(monthKey, settings);
    if (!sp || !sp.full) return "";
    const name = testShootMonthName(monthKey);
    const nxt = nextTestShootMonth(monthKey, settings);
    const tail = nxt
      ? ` You can try ${nxt.name}${nxt.left !== null ? ` — ${nxt.left} place${nxt.left === 1 ? "" : "s"} left` : ""}.`
      : " Please check back later, or write to the studio.";
    return sp.limit === 0
      ? `The studio is not planning any test shoots in ${name}.${tail}`
      : `The studio has planned ${sp.limit} test shoot${sp.limit === 1 ? "" : "s"} in ${name} and ${sp.limit === 1 ? "it is" : "they are all"} taken.${tail}`;
  }
  window.testShootLimitFor = testShootLimitFor;
  window.confirmedTestShootsIn = confirmedTestShootsIn;
  window.testShootSpots = testShootSpots;
  window.testShootSpotsLine = testShootSpotsLine;
  window.testShootFullMessage = testShootFullMessage;
  window.testShootMonthName = testShootMonthName;
  window.testShootMonthKey = testShootMonthKey;
  window.isConfirmedTestShoot = isConfirmedTestShoot;

  function getCalDateStatus(d) {
    const key = getCalDateKey(d);
    const settings = window.WPS_DATA.CALENDAR_SETTINGS || {};
    const dayOfWeek = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    
    // Default rule: Monday (1) through Friday (5) are permanently blocked unless custom opened
    const isDefaultBlockedWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isManuallyOpened = !!(settings.customOpenedDates && settings.customOpenedDates[key]);
    const isCustomBlocked = !!(settings.customBlockedDates && settings.customBlockedDates[key]);
    const bookings = (settings.bookedDates && settings.bookedDates[key]) || [];
    /* A penciled-in day (v598) is someone who has said they will book, kept in
       the studio's own calendar. It does NOT take the day: everyone else can
       still book it. So every "is this day taken" answer below is worked out
       from the firm entries only; the penciled ones are reported on their own
       for the admin's grid. */
    const isPencil = (b) => b && b.status === "pencil";
    const penciled = bookings.filter(isPencil);
    const firm = bookings.filter((b) => !isPencil(b));
    const isBooked = firm.length > 0;
    /* Which halves of the day the firm entries take. A day with one half-day booking is HALF booked: the other half can
       still be asked for and is not flagged as already taken. isBooked stays "any firm entry", so everything that asks
       it keeps its meaning; the picker, the date badge, the studio email and the admin grid ask these as well. */
    /* A half day is the studio's own knowledge (Dec 2026, the owner: "even if it's a half day booking for an external
       client … the site should show it's booked for the day; it is half day for the admin", then on seeing a half-day
       test shoot: "as a visitor I am seeing half day booked not full day"). A visitor sees the whole date taken, test
       shoots included; the studio, signed in, sees which half is free. */
    const takenParts = firm.map(isAdmin() ? bookingDayPart : () => "full");
    const takenAm = takenParts.some((p) => p === "am" || p === "full");
    const takenPm = takenParts.some((p) => p === "pm" || p === "full");
    const isHalfBooked = isBooked && takenAm !== takenPm;
    const freePart = isHalfBooked ? (takenAm ? "pm" : "am") : null;

    const hasConfirmedBooking = firm.some(b => !isTentativeBooking(b) && !isWorkshopBooking(b) && !isAssistingBooking(b));
    const isTentativeOnly = isBooked && !hasConfirmedBooking && firm.some(b => isTentativeBooking(b));
    const hasWorkshop = firm.some(b => isWorkshopBooking(b));
    const hasAssisting = firm.some(b => isAssistingBooking(b));
    const hasTestShoot = firm.some(b => isTestShootBooking(b) && !isWorkshopBooking(b) && !isAssistingBooking(b));
    const hasMeeting = firm.some(b => b.status === "meeting");
    const isBusyOnly = isBooked && firm.every(isBusyBooking);
    
    let isBlocked = false;
    if (isCustomBlocked) {
      isBlocked = true;
    } else if (isDefaultBlockedWeekday && !isManuallyOpened) {
      isBlocked = true;
    }
    
    return {
      key,
      dayOfWeek,
      isDefaultBlockedWeekday,
      isManuallyOpened,
      isCustomBlocked,
      isBlocked,
      isBooked,
      takenAm,
      takenPm,
      isHalfBooked,
      freePart,
      hasConfirmedBooking,
      isTentativeOnly,
      hasWorkshop,
      hasAssisting,
      hasTestShoot,
      hasMeeting,
      isBusyOnly,
      hasPencil: penciled.length > 0,
      bookings
    };
  }

  function toggleCalDateBlock(dKey) {
    const settings = window.WPS_DATA.CALENDAR_SETTINGS;
    if (!settings.customOpenedDates) settings.customOpenedDates = {};
    if (!settings.customBlockedDates) settings.customBlockedDates = {};

    const parts = dKey.split("-").map(Number);
    const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    const status = getCalDateStatus(dateObj);

    stampCalDate(settings, dKey);
    markUnpublished("calendar");
    if (status.isDefaultBlockedWeekday) {
      if (settings.customOpenedDates[dKey]) {
        delete settings.customOpenedDates[dKey];
      } else {
        settings.customOpenedDates[dKey] = true;
      }
    } else {
      if (settings.customBlockedDates[dKey]) {
        delete settings.customBlockedDates[dKey];
      } else {
        settings.customBlockedDates[dKey] = true;
      }
    }
    saveCalendarSettings();
  }

  function getLocalContractAudits() {
    try {
      const raw = localStorage.getItem("wps-contract-audit");
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  // Only an actual image data URL may reach an <img>. Anything else (a legacy
  // sentinel string, an empty value) resolves as a relative path, 404s, and the
  // global image-error handler swaps in the "image unavailable" placeholder —
  // so a checkbox agreement rendered as a broken image in the admin views.
  const isSigImage = (v) => typeof v === "string" && v.startsWith("data:image/");
  const agreedBadge = (b) =>
    `<span style="display:inline-block; font-size: var(--font-xs); font-weight:700; color: var(--accent-text); border:1px solid var(--accent); border-radius:4px; padding:2px 7px;">\u2713 Agreed via checkbox</span>`;

  function saveLocalContractAudit(entry) {
    try {
      const audits = getLocalContractAudits();
      audits.push(entry);
      localStorage.setItem("wps-contract-audit", JSON.stringify(audits));
      return entry;
    } catch (e) {
      return null;
    }
  }

  function generateContractNumber() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    // NP- for nerdyphotographer.in. Numbers already issued as WPS-… stay as
    // they are: they are on contracts clients already hold.
    return `NP-${timestamp}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }

  // Delivery outcome of the signed-contract PDF email, keyed by contract
  // number. Kept in its own store (not on the booking) because the email
  // send resolves asynchronously and may finish before or after the booking
  // record is created.
  function getContractEmailStatuses() {
    try {
      return JSON.parse(localStorage.getItem("wps-contract-email-status") || "{}");
    } catch (e) {
      return {};
    }
  }

  function setContractEmailStatus(contractNumber, status) {
    if (!contractNumber) return;
    try {
      const statuses = getContractEmailStatuses();
      statuses[contractNumber] = { status, at: new Date().toISOString() };
      localStorage.setItem("wps-contract-email-status", JSON.stringify(statuses));
    } catch (e) {}
  }

  function addCalBooking(dKey, bookingObj) {
    const settings = window.WPS_DATA.CALENDAR_SETTINGS;
    if (!settings.bookedDates) settings.bookedDates = {};
    if (!settings.bookedDates[dKey]) settings.bookedDates[dKey] = [];
    const booking = {
      id: "b_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      name: bookingObj.name || "Anticipated Client Hold",
      // Who asked for a test shoot — model, designer, brand, make-up artist… (v591).
      // Kept on this device with the name; never published.
      requesterRole: bookingObj.requesterRole || "",
      // Workshops, assisting days and meetings (v592): where, when, who runs
      // it, the fee, and for a meeting whether you go to them or they come.
      // Kept on this device; never published.
      place: bookingObj.place || "",
      timeFrom: bookingObj.timeFrom || "",
      timeTo: bookingObj.timeTo || "",
      host: bookingObj.host || "",
      fee: bookingObj.fee || "",
      meetWhere: bookingObj.meetWhere || "",
      email: bookingObj.email || "",
      phone: bookingObj.phone || "",
      type: bookingObj.type || "Shoot",
      // What was typed under "Other", and what the client asked to have delivered beyond the package (v653). Both
      // were passed in and dropped here, because this object is a list of named fields.
      typeDetail: bookingObj.typeDetail || "",
      otherDeliverables: bookingObj.otherDeliverables || "",
      // A test shoot with no session named is a half day, the morning (Dec 2026); anything else is a full day.
      duration: bookingObj.duration || (/TFP|Selective Collaboration/i.test(String(bookingObj.type || "")) ? "Half Day (Morning)" : "Full Day"),
      isTentative: bookingObj.isTentative || bookingObj.status === "tentative" || false,
      notes: bookingObj.notes || "",
      location: bookingObj.location || "",
      // True when the shoot venue is supplied by the studio (an invite code
      // carrying a location). Stored on the booking so the PDF contract reads
      // it from the record it is generating, not from page state.
      venueByStudio: !!bookingObj.venueByStudio,
      // How the client agreed: "signature" (drawn) or "checkbox". This object
      // is an explicit whitelist rather than a spread, so a field that is not
      // listed here is silently dropped on save.
      agreementMethod: bookingObj.agreementMethod || (bookingObj.sigDataUrl ? "signature" : ""),
      links: Array.isArray(bookingObj.links) ? bookingObj.links : (bookingObj.links ? [bookingObj.links] : []),
      attachments: Array.isArray(bookingObj.attachments) ? bookingObj.attachments : [],
      status: bookingObj.status || (bookingObj.isTentative ? "tentative" : "confirmed"),
      // A new booking marked as agreed but with no version named should carry
      // the ACTIVE terms, not V3.2 — which stopped being active when V3.3
      // shipped. Display fallbacks for older stored records are left alone on
      // purpose: relabelling them would misstate what was actually signed.
      contractVersion: bookingObj.contractVersion || (bookingObj.agreedToTerms ? "V3.3" : "Pending Agreement"),
      agreedToTerms: bookingObj.agreedToTerms !== undefined ? bookingObj.agreedToTerms : (bookingObj.contractVersion && bookingObj.contractVersion !== "Pending Agreement" && bookingObj.contractVersion !== "Not Required"),
      contractNumber: bookingObj.contractNumber || "",
      // When a PDF contract was generated for this date. Set on the hold that
      // printing a contract places, so the roster can say the terms are out
      // and waiting rather than claiming the client already agreed to them.
      contractSentAt: Number(bookingObj.contractSentAt) || 0,
      sigDataUrl: bookingObj.sigDataUrl || "",
      agreedContract: bookingObj.agreedContract || "",
      // What the client was quoted. These were passed in by the booking form
      // but never listed here, and the whitelist above drops anything unlisted
      // — so every booking was stored with no money on it at all, including
      // the home studio rental the client had just agreed to pay.
      budget: bookingObj.budget || "",
      homeStudioFee: Number(bookingObj.homeStudioFee) || 0,
      finalPayable: Number(bookingObj.finalPayable) || 0,
      financials: bookingObj.financials || null,
      inviteMeta: bookingObj.inviteMeta || null,
      promoMeta: bookingObj.promoMeta || null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    settings.bookedDates[dKey].push(booking);
    if (isAdmin()) markUnpublished("calendar");
    saveCalendarSettings();
    return booking;
  }

  function updateCalBooking(dKey, bookingId, updatedObj) {
    const settings = window.WPS_DATA.CALENDAR_SETTINGS;
    if (settings.bookedDates && settings.bookedDates[dKey]) {
      let idx = settings.bookedDates[dKey].findIndex(b => (b.id && b.id === bookingId) || (!b.id && b.name === bookingId));
      if (idx === -1 && settings.bookedDates[dKey].length === 1) idx = 0;
      if (idx !== -1) {
        const cur = settings.bookedDates[dKey][idx];
        const updated = {
          ...cur,
          id: cur.id || ("b_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
          name: updatedObj.name || cur.name,
          requesterRole: updatedObj.requesterRole !== undefined ? updatedObj.requesterRole : (cur.requesterRole || ""),
          ...Object.fromEntries(["place", "timeFrom", "timeTo", "host", "fee", "meetWhere"].map((f) => [f, updatedObj[f] !== undefined ? updatedObj[f] : (cur[f] || "")])),
          email: updatedObj.email !== undefined ? updatedObj.email : cur.email,
          phone: updatedObj.phone !== undefined ? updatedObj.phone : cur.phone,
          type: updatedObj.type || cur.type,
          duration: updatedObj.duration || cur.duration || "Full Day",
          isTentative: updatedObj.isTentative !== undefined ? updatedObj.isTentative : (updatedObj.status === "tentative"),
          status: updatedObj.status || (updatedObj.isTentative ? "tentative" : cur.status || "confirmed"),
          notes: updatedObj.notes !== undefined ? updatedObj.notes : cur.notes,
          links: updatedObj.links !== undefined ? updatedObj.links : cur.links,
          contractVersion: updatedObj.contractVersion !== undefined ? updatedObj.contractVersion : cur.contractVersion,
          agreedToTerms: updatedObj.agreedToTerms !== undefined ? updatedObj.agreedToTerms : cur.agreedToTerms,
          contractNumber: updatedObj.contractNumber !== undefined ? updatedObj.contractNumber : cur.contractNumber,
          updatedAt: Date.now()
        };
        markUnpublished("calendar");

        const newDateKey = updatedObj.newDateKey || dKey;
        if (newDateKey !== dKey) {
          settings.bookedDates[dKey].splice(idx, 1);
          if (!settings.bookedDates[dKey].length) delete settings.bookedDates[dKey];
          if (!settings.bookedDates[newDateKey]) settings.bookedDates[newDateKey] = [];
          settings.bookedDates[newDateKey].push(updated);
        } else {
          settings.bookedDates[dKey][idx] = updated;
        }

        saveCalendarSettings();
        return updated;
      }
    }
    return null;
  }

  function removeCalBooking(dKey, bookingId) {
    const settings = window.WPS_DATA.CALENDAR_SETTINGS;
    if (settings.bookedDates && settings.bookedDates[dKey]) {
      const here = settings.bookedDates[dKey].filter(b => b.id === bookingId || b.name === bookingId);
      settings.bookedDates[dKey] = settings.bookedDates[dKey].filter(b => b.id !== bookingId && b.name !== bookingId);
      if (!settings.bookedDates[dKey].length) {
        delete settings.bookedDates[dKey];
      }
      /* The same booking copied onto other dates — an old date bug made
         such copies — goes with it: matched by its own id or its contract
         number, never by name, which two clients can share (Sep 2026 audit,
         A15). Each copy is tombstoned on its own date. */
      const ids = new Set(here.map((b) => b && b.id).filter((x) => x && !/^shoot-/.test(x)));
      const contracts = new Set(here.map((b) => b && b.contractNumber).filter(Boolean));
      const copies = [];
      if (ids.size || contracts.size) {
        Object.keys(settings.bookedDates).forEach((d) => {
          const list = settings.bookedDates[d] || [];
          const gone = list.filter((b) => b && ((b.id && ids.has(b.id)) || (b.contractNumber && contracts.has(b.contractNumber))));
          if (!gone.length) return;
          gone.forEach((b) => copies.push([d, b]));
          settings.bookedDates[d] = list.filter((b) => !gone.includes(b));
          if (!settings.bookedDates[d].length) delete settings.bookedDates[d];
        });
      }
      const doomed = here;
      // Tombstone the deletion, so the merge on the next load (or on another
      // device, once this is published) knows the booking was deliberately
      // removed instead of treating it as one that simply hasn't arrived yet
      // and adding it straight back.
      if (!Array.isArray(settings.removedBookingIds)) settings.removedBookingIds = [];
      /* One booking, several names. A booking derived from a published shoot
         is remade as `shoot-<shootId>` whatever id it happens to carry now,
         so removing it has to stop THAT too, or the shoot puts it back. */
      if (doomed.length) markUnpublished("calendar");
      copies.forEach(([d, b]) => {
        const key = calBookingKey(d, b);
        if (!settings.removedBookingIds.includes(key)) settings.removedBookingIds.push(key);
      });
      doomed.forEach((b) => {
        const keys = [calBookingKey(dKey, b)];
        if (b && b.shootId) keys.push(`${dKey}::shoot-${b.shootId}`, `${dKey}::${b.shootId}`);
        // A booking built from a signed contract is remade as
        // `b_audit_<contractNumber>`, whatever id it is carrying now.
        if (b && b.contractNumber) keys.push(`${dKey}::b_audit_${b.contractNumber}`, `${dKey}::${b.contractNumber}`);
        if (b && b.name) keys.push(`${dKey}::${b.name}`);
        keys.forEach((key) => {
          if (key && !settings.removedBookingIds.includes(key)) settings.removedBookingIds.push(key);
        });
      });
      return saveCalendarSettings();
    }
    return true;
  }

  // A hold that is waiting on an answer: the date is penciled in for a named
  // client and terms have gone out, but nobody has signed. These are the only
  // holds the roster offers Accept / Reject on \u2014 a bare "Anticipated Client
  // Hold" you placed to keep a weekend free has nothing to accept.
  function isDecidableHold(b) {
    if (!b) return false;
    if (!(b.isTentative || b.status === "tentative")) return false;
    const name = String(b.name || "").trim();
    if (!name || /^anticipated client hold$/i.test(name)) return false;
    const ver = String(b.contractVersion || "").trim();
    return !!ver && ver !== "Pending Agreement" && ver !== "Not Required";
  }

  // Printing a contract for an off-site / DM inquiry also pencils the date in,
  // so a day you have already sent terms for stops being offered to anyone
  // else. It lands as a Hold \u2014 visitors see the day as taken \u2014 and stays a
  // hold until you Accept it (it becomes the confirmed shoot) or Reject it
  // (the day goes back on sale). Nothing here confirms anything by itself.
  function createHoldFromContract(details) {
    const dKey = String(details.date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dKey)) {
      toast("Contract printed. The shoot date is not a plain YYYY-MM-DD, so no calendar hold was placed \u2014 add it by hand from the calendar.");
      return null;
    }
    const name = String(details.clientName || "").trim() || "Anticipated Client Hold";
    const settings = window.WPS_DATA?.CALENDAR_SETTINGS || {};
    const already = ((settings.bookedDates && settings.bookedDates[dKey]) || [])
      .find(x => String(x.name || "").trim().toLowerCase() === name.toLowerCase());
    if (already) {
      toast(`\u{1F4C5} ${dKey} is already on your calendar for ${name} \u2014 no second hold added.`);
      return already;
    }
    const version = String(details.contractVersion || "").trim();
    const booking = addCalBooking(dKey, {
      name: name,
      email: details.email || "",
      phone: details.phone || "",
      type: details.type || (/tfp|test/i.test(version) ? "Selective Collaboration (TFP)" : "Client Shoot"),
      duration: details.duration || ((details.type ? /TFP|Selective Collaboration/i.test(details.type) : /tfp|test/i.test(version)) ? "Half Day (Morning)" : "Full Day"),
      location: details.location || "",
      venueByStudio: !!details.venueByStudio,
      isTentative: true,
      status: "tentative",
      notes: details.notes || "",
      budget: details.budget || "",
      homeStudioFee: Number(details.homeStudioFee) || 0,
      finalPayable: Number(details.finalPayable) || 0,
      promoMeta: details.promoMeta || null,
      financials: details.financials || null,
      contractVersion: version || "Pending Agreement",
      // The contract has been sent, not signed. Accept is what marks it agreed.
      agreedToTerms: false,
      contractSentAt: Date.now()
    });
    if (typeof window.refreshAdminCalendarViews === "function") window.refreshAdminCalendarViews();
    toast(`\u{1F4C5} ${dKey} held for ${name}. Accept or Reject the hold once they reply, then press Publish now (bottom of the screen).`);
    return booking;
  }
  function catCard(label, kind, val, count, sample, cover) {
    const coverSrc = cover ? photoSrc(cover) : "";
    const coverImg = coverSrc
      ? `<img src="${esc(coverSrc)}" alt="${esc(label)}" style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.5s ease;" loading="lazy" />`
      : `<div style="width:100%; height:100%; background:linear-gradient(150deg,${esc(sample[0])},${esc(sample[1])});"></div>`;
    
    return `
      <a href="/categories?kind=${kind}&amp;val=${encodeURIComponent(val)}" data-link class="cat-card reveal" style="display: flex; flex-direction: column; background: var(--paper); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; padding: 0; text-decoration: none; color: inherit; box-shadow: var(--shadow-sm); transition: transform 0.3s ease, box-shadow 0.3s ease;">
        <div style="position: relative; height: 180px; overflow: hidden; background: var(--bone);">
          ${coverImg}
          <div style="position: absolute; top: 10px; left: 10px; z-index: 2;">
            <span style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 800; background: rgba(10,10,10,0.75); backdrop-filter: blur(8px); color: #fff; padding: 4px 8px; border-radius: 20px; text-transform: uppercase;">${esc(kind)}</span>
          </div>
          <div style="position: absolute; top: 10px; right: 10px; z-index: 2;">
            <span style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 800; background: var(--accent); color: #fff; padding: 4px 9px; border-radius: 20px;">${count} Album${count !== 1 ? "s" : ""}</span>
          </div>
        </div>
        <div style="padding: 16px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; margin: 0 0 2px; color: var(--ink);">${esc(label)}</h3>
            <span style="font-size: var(--font-xs); color: var(--ink-soft); font-family: var(--mono-font);">Browse Category Collection</span>
          </div>
          <span style="font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); display: inline-flex; align-items: center; gap: 4px;">Explore →</span>
        </div>
      </a>`;
  }

  // The Comp Cards and Model Portfolio pages don't list raw shoots: several
  // shoots of the same model collapse into one unified album per model. That
  // grouping lived inline in viewCategories, which meant a shared link to one
  // of those albums had nothing to resolve against — the album only existed
  // while the category page was being rendered. It is a function now so
  // viewSharedAlbum can rebuild the exact same album from an id alone.
  //   `kind`/`d` are the category axis and its decoded value: kind "type"
  //   with "Comp Cards" / "Selective Collaboration (TFP)" for the comp-card
  //   page, or "Model Portfolio" for the portfolio page. Any other category
  //   returns the list untouched.
  // The studio's people, and the whole archive to look for contributing
  // albums in. Passed in rather than reached for, so CI can run the builder
  // over a published data.js with no browser around it.
  // `typeof` rather than a bare read because CI lifts this out of app.js and
  // runs it with nothing but the published data around it.
  const compCardContext = () => ({
    roster: modelRoster(),
    // The card pool, which keeps the polaroids the album side leaves out.
    // Falls back to SHOOTS where CI runs this with nothing but published data.
    pool: (typeof CARD_SHOOTS !== "undefined" && CARD_SHOOTS.length) ? CARD_SHOOTS
      : (typeof SHOOTS !== "undefined" && Array.isArray(SHOOTS)) ? SHOOTS : []
  });
  function buildCompCardDisplayList(list, kind, d, ctx) {
    let displayList = list;
    if (kind === "type" && (d === "Selective Collaboration (TFP)" || d === "Model Portfolio" || d === "Comp Cards")) {
      const page = d === "Model Portfolio" ? "Model Portfolio" : "Comp Cards";
      const roster = modelRoster(ctx && ctx.roster);
      const named = (s) => (s.instagram && s.instagram.trim()) || (s.kavyar && s.kavyar.trim()) || (s.talent && s.talent.trim()) || albumModelKeys(s).length > 0;
      const own = list.filter((s) => showsOnModelPage(s, page) && named(s));
      // Albums that are comp-card material themselves, as before — plus the
      // ones that merely CONTRIBUTE photographs to somebody's card: a brand's
      // campaign, a makeup artist's day. Those are filed under their own type
      // and so never arrive in `list`; they are fetched from the whole
      // archive instead. An album joins this way only if it says who is in it
      // and the studio has said its frames may travel.
      // Strictly opt in, on both counts: the album has to say who is in it
      // AND carry the studio's own tick that these frames may travel. An
      // album from before models could be tagged can never arrive this way,
      // which is what keeps the pages showing exactly what they showed
      // before — including the albums deliberately hidden from them.
      const seen = new Set(own.map((s) => s.id));
      const contributed = (ctx && Array.isArray(ctx.pool) ? ctx.pool : []).filter((s) =>
        s && !seen.has(s.id) && s.isPublic !== false
        && s.feedsModelCards === true && feedsModelCards(s)
        && Array.isArray(s.modelKeys) && s.modelKeys.length > 0);
      const filteredList = [...own, ...contributed];
      // One card per model, showing EVERY photo tagged to them — Comp Card,
      // Portfolio, Both, or neither. The card is where a visitor judges the
      // model, so it holds all the work; Usage decides only what each PDF may
      // print (usableOnCompCard / usableInPortfolio, applied where the PDFs
      // are built). Before the merge each page filtered the card to its own
      // PDF's photos, which is why one model appeared twice with two different
      // sets of pictures.
      // …except a photo the studio marked "Albums only". The rule above says
      // none means no comp card, and the card showed them anyway: six and nine
      // photos on two models' cards (Sep 2026 audit, P4).
      const usableHere = (p) => !!p && (p.usage !== "none" || polaroidStranded(p));
      const newestFirst = (a, b) => {
        const when = (x) => x.date ? Date.parse(x.date) : (x.createdAt || 0);
        return when(b) - when(a);
      };
      // Photographs are dealt to the people in them, one bucket per model, so
      // a frame holding two models reaches both their cards. An album naming
      // nobody cannot be dealt out and is shown as itself — a group shot from
      // before models could be tagged, or a brand album not yet tagged. It
      // gets a copy holding only the photos allowed on this page; everything
      // downstream (cover, thumbnails, counts, lightbox) reads .photos, so
      // filtering here is what keeps one "none" photo off all of them. The id
      // is kept, so edit, delete and share links still resolve.
      const buckets = new Map();
      const nonGroupable = [];
      for (const s of filteredList) {
        if (!albumModelKeys(s).length) {
          // A contributed album with nobody tagged has nothing to give and is
          // not on this page in its own right either, so it is simply skipped.
          if (!showsOnModelPage(s, page)) continue;
          const shown = (s.photos || []).filter(usableHere);
          if (shown.length) nonGroupable.push({ ...s, photos: shown });
          continue;
        }
        for (const p of (s.photos || [])) {
          if (!usableHere(p)) continue;
          for (const key of photoModelKeys(p, s)) {
            if (!buckets.has(key)) buckets.set(key, { photos: [], albums: [] });
            const bucket = buckets.get(key);
            bucket.photos.push({ ...p, parent: s });
            if (!bucket.albums.includes(s)) bucket.albums.push(s);
          }
        }
      }

      const unifiedAlbums = Array.from(buckets.entries()).map(([modelKey, bucket]) => {
        const shootsInGroup = bucket.albums.slice().sort(newestFirst);
        const latestShoot = shootsInGroup[0];
        // A model's record answers for the model; their albums answer for the
        // shoot. Asking the record first and the albums newest-first after it
        // is what lets a model tagged only on a brand's job still have
        // measurements, an agency and a handle of their own — and it is also
        // exactly what every card did before the registry existed, for a
        // model who has no record yet.
        const rec = roster.find((r) => r && r.key === modelKey) || null;
        const sources = rec ? [rec, ...shootsInGroup] : shootsInGroup;
        // Marked under 18 by the studio: no measurements and no email on the
        // card or in any PDF, whatever an album holds (Sep 2026 audit, P9).
        const minor = !!(rec && rec.under18 === true);
        const findStat = (field) => {
          if (minor) return "";
          const found = sources.find((x) => x[field] && String(x[field]).trim());
          return found ? String(found[field]).trim() : "";
        };
        // The raw credit string: the model's name with their own handles in
        // parentheses, which compCardOwnHandles reads back out. A record
        // carries its own. Without one, the key came from a single-model
        // album, so that album's credit line IS the model — unless the album
        // tags models explicitly, in which case its credit line names a whole
        // crew and only the key can say who this card is for.
        // Failing a record, an album whose OWN credit line is this model
        // answers instead — handles in parentheses and all, which is what
        // compCardOwnHandles reads back out. It matches only when that line
        // names them and nobody else, so a brand album crediting six models
        // can never hand its whole crew to one card. Last resort, the key
        // itself, which at least prints their name rather than a crew list.
        const fromOwnAlbum = shootsInGroup
          .map((gs) => String(gs.talent || "").trim())
          .find((t) => t && modelKeyOf(t) === modelKey);
        const modelName = rec
          ? String(rec.talent || rec.name || modelNameFromKey(modelKey)).trim()
          : (fromOwnAlbum || modelNameFromKey(modelKey));
        // Every photo of the model, from every album of theirs: see usableHere
        // above. A photo's Usage is read again where each PDF is built, never
        // here.
        const allGroupPhotos = bucket.photos;
        const coverId = latestShoot.coverPhotoId || (latestShoot.photos && latestShoot.photos[0] && latestShoot.photos[0].id);
        // Only if that cover is one of THIS model's frames. On a shoot with
        // several models the album's cover is very often somebody else.
        const coverPhotoObj = allGroupPhotos.find((p) => p.id.split("-")[0] === coverId);
        const remainingPhotos = allGroupPhotos.filter((p) => p.id.split("-")[0] !== coverId);
        // Supporting photos come from each album in turn — a shuffled lane per
        // album, dealt round-robin — so every shoot is represented instead of
        // the largest one crowding the rest out.
        const lanesByAlbum = new Map();
        (coverPhotoObj ? remainingPhotos : allGroupPhotos).forEach(p => { const k = p.parent ? p.parent.id : "?"; if (!lanesByAlbum.has(k)) lanesByAlbum.set(k, []); lanesByAlbum.get(k).push(p); });
        const lanes = shuffleArray(Array.from(lanesByAlbum.values()).map(list => shuffleArray(list.slice())));
        const dealt = [];
        for (let i = 0; lanes.some(l => i < l.length); i++) lanes.forEach(l => { if (i < l.length) dealt.push(l[i]); });
        const finalPhotos = coverPhotoObj ? [coverPhotoObj, ...dealt] : dealt;

        // Each visibility switch travels with whatever supplied the value it
        // guards — the model's record if it holds one, otherwise the album.
        const agencySrc = sources.find((x) => x.agency && String(x.agency).trim());
        const emailSrc = minor ? null : sources.find((x) => x.modelEmail && String(x.modelEmail).trim());
        const repFlags = {};
        REP_SWITCHES.forEach(([, what]) => REP_SURFACES.forEach(([, sf]) => { const src = what.startsWith("Agency") ? agencySrc : what === "Email" ? emailSrc : sources[0]; repFlags[`show${what}On${sf}`] = showRep(src, what, sf); }));
        repFlags.socialsChosen = true;   // decided above, album by album
        repFlags.showCrewSocials = sources.some((x) => x && x.showCrewSocials === true);

        // Model type merges across the group instead of taking the latest
        // shoot's value: a model tagged Fashion on one shoot and Fitness on
        // another is both, and the unified card is the only place that can
        // say so. modelTypesOf re-applies the two-type cap on the union.
        const groupModelTypes = modelTypesOf({
          modelTypes: sources.flatMap((x) => modelTypesOf(x))
        });
        const statFlag = (field) => {
          const src = sources.find((x) => typeof x[field] === "boolean");
          return src ? src[field] : undefined;
        };

        // `portfolio-…` ids exist only so links shared from the retired
        // Model Portfolio page still open this same card; nothing on the site
        // builds that list any more except resolveShareId.
        const isPort = d === "Model Portfolio";
        return {
          id: isPort ? `portfolio-${encodeURIComponent(modelName)}` : `comp-card-${encodeURIComponent(modelName)}`,
          /* Every real album this card draws on.
             The id above is synthetic — "comp-card-<name>" — so anything that
             matches on an album id finds nothing here. Testimonials did
             exactly that and silently never appeared on a model's card, while
             appearing correctly everywhere else, because the tie is to a shoot
             and a shoot id never equals a synthetic one. Stated explicitly
             rather than rediscovered from photos[].parent, so a rewrite of
             this function has something named to carry forward.
             Since a card is built from the photographs a model is tagged in
             rather than from whole albums, this is the set of albums those
             photographs came from — a brand's campaign they appear in counts,
             and one they do not appear in never enters the list. */
          sourceShootIds: shootsInGroup.map((gs) => gs.id).filter(Boolean),
          // Display title is cleaned; `talent` below stays raw on purpose,
          // because compCardOwnHandles parses its parentheses to pick the
          // model's own social. Same reason `id` is left alone — changing
          // it would break links already shared for this album.
          title: `${getTalentCleanName(modelName)} — Model portfolio`,
          brand: "Personal Project",
          activity: latestShoot.activity,
          type: "Selective Collaboration (TFP)",
          height: findStat("height"),
          chest: findStat("chest"),
          chestLabel: findStat("chestLabel"),
          waist: findStat("waist"),
          hips: findStat("hips"),
          shoes: findStat("shoes"),
          modelHair: findStat("modelHair"),
          modelEyes: findStat("modelEyes"),
          modelSize: findStat("modelSize"),
          // The model's own record first, then their newest album — so this is
          // their current agency even when older shoots were booked through a
          // different one.
          agency: findStat("agency"),
          agencyHandle: cleanIgHandle(agencySrc ? agencySrc.agencyHandle : ""),
          agencySite: agencySrc ? (agencySrc.agencySite || "") : "",
          agencyLinks: agencySrc ? (agencySrc.agencyLinks || []) : [],
          modelEmail: findStat("modelEmail"),
          // Each flag travels with the album that supplied its value, so the
          // newest album's choice decides what visitors and the PDF may see.
          ...repFlags,
          modelTypes: groupModelTypes,
          // Carried over so the "Show stats on Comp Cards / Model
          // Portfolio" checkboxes still apply once shoots are merged into
          // this synthetic album — without this, every stats display that
          // reads from the album (not the raw shoot) ignored the toggle.
          showStatsOnCompCard: statFlag("showStatsOnCompCard"),
          showStatsOnModelPortfolio: statFlag("showStatsOnModelPortfolio"),
          // "Show on Model portfolio" on ANY of this model's albums offers the
          // portfolio PDF on the merged card, because the PDF draws on every
          // album's photos. Without this the merged card had no such field at
          // all, and showsOnModelPage silently fell back to the comp-card
          // switch — the box would have followed the wrong tick.
          showOnModelPortfolio: shootsInGroup.some((s) => showsOnModelPage(s, "Model Portfolio")),
          // "Turn off the comp card download" on any of this model's albums
          // holds for the merged card too. It was never copied here, so on the
          // Comp cards page (which shows only merged cards) the switch did nothing.
          disableCompCardDownload: shootsInGroup.some((s) => s.disableCompCardDownload),
          mentor: latestShoot.mentor || "",
          season: latestShoot.season || "Comp Card",
          photographer: latestShoot.photographer || brandName(),
          secondaryPhotographers: latestShoot.secondaryPhotographers || "",
          artDirector: latestShoot.artDirector || "",
          stylist: latestShoot.stylist || "",
          hair: latestShoot.hair || "",
          mua: latestShoot.mua || "",
          videographer: latestShoot.videographer || "",
          talent: modelName,
          modelKey,
          location: latestShoot.location || "Studio",
          description: latestShoot.description || "",
          tags: latestShoot.tags || "",
          gear: latestShoot.gear || "",
          client: "",
          date: latestShoot.date,
          instagram: latestShoot.instagram,
          kavyar: latestShoot.kavyar,
          link: latestShoot.link,
          rights: latestShoot.rights,
          palette: latestShoot.palette || ["#3a3a3a", "#0d0d0d"],
          photos: finalPhotos,
          // The frame this card actually opens on. Taking the album's cover
          // outright named a photograph that need not be in the card at all
          // once an album can hold several models.
          coverPhotoId: (finalPhotos[0] && String(finalPhotos[0].id).split("-")[0]) || null,
          isCompCard: true,
          originalShoots: shootsInGroup
        };
      // A model every one of whose photos is kept off this page gets no card at
      // all, rather than a card with an empty grid that opens a blank lightbox.
      }).filter(a => a.photos.length);

      // Order by model name. unifiedAlbums came out of the bucket map,
      // i.e. the order the photographs happened to be dealt — so the list read
      // as date-ish/random while the A–Z filter bar right below promised an
      // alphabet. Sort on the cleaned name so "Sumitt Verma (instagram…)"
      // files under S, not under whatever its raw string starts with, and
      // so it matches the letter its alpha-filter button assigns it.
      const sortName = (s) => getTalentCleanName(s.talent || s.title || "").trim();
      displayList = [...unifiedAlbums, ...nonGroupable].sort((a, b) => {
        const an = sortName(a), bn = sortName(b);
        if (!an !== !bn) return an ? -1 : 1; // unnamed albums sink to the bottom
        return an.localeCompare(bn, undefined, { sensitivity: "base", numeric: true });
      });
    }
    return displayList;
  }

  /* ---- Album share links ---------------------------------------------------
     A shared link has to survive being pasted into WhatsApp and clicked days
     later, which ruled out the id these albums render under. A unified
     comp-card album's id is built from the raw `talent` field, and that field
     inlines the model's Instagram URL in parentheses — so the link came out
     as /share/comp-card-Sumitt%20Verma%20(https%3A%2F%2F…%3Fhl%3Den): it
     broke on any client that stops linkifying at a bracket, and even intact
     it resolved to nothing, because that id exists only for as long as the
     Comp Cards page is on screen.

     Links are built from a slug of the model's clean name instead, and
     resolved by slug — with the old raw and percent-encoded forms still
     accepted, so links already sent out keep working. */
  const slugify = (s) => String(s ?? "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  /* ---- Album pages (/albums/<slug>/) ---------------------------------------
     Every public album has an address of its own, so Google can index it and
     a link to it previews with the album's own cover. The deploy writes a real
     page at each address (.github/scripts/build-seo.mjs); this is the same
     rule for which albums get one and what the slug is. KEEP THE TWO IN STEP —
     a slug built here that the build did not write is a 404 for crawlers. */
  function albumPageList() {
    // Built from what is published, never from an admin's unpublished drafts:
    // the slugs must come out the same for everyone.
    // A future-dated album is under embargo ("visible to public after …"): an
    // admin's SHOOTS still holds it, so it is dropped here, as the build drops it.
    return SHOOTS.filter((s) => s && !s.isTestimonial && s.type !== "Workshop Attended" && s.isPublic !== false
      && !isFutureShoot(s) && !s.isCompCard && (s.photos || []).some((p) => p && p.url));
  }
  function albumSlugMap() {
    // Oldest album keeps the bare name; a later album of the same name gets its
    // id appended, so a second shoot never moves the first one's address.
    const map = new Map(), taken = new Set();
    const byAge = albumPageList().slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id)));
    for (const s of byAge) {
      const base = slugify(getTalentCleanName(s.title || s.talent)) || slugify(s.id);
      let slug = taken.has(base) ? `${base}-${slugify(s.id)}` : base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${slugify(s.id)}-${n}`;
      taken.add(base); taken.add(slug);
      map.set(s.id, slug);
    }
    return map;
  }
  // "" when the album has no page (private, a workshop, a merged comp card).
  const albumPathFor = (s) => { const slug = s && albumSlugMap().get(s.id); return slug ? `/albums/${slug}/` : ""; };
  function resolveAlbumSlug(slug) {
    let wanted = String(slug || "");
    try { wanted = decodeURIComponent(wanted); } catch { /* literal */ }
    for (const [id, sl] of albumSlugMap()) if (sl === wanted) return SHOOTS.find((s) => s.id === id) || null;
    // The slug is built from the album's name, so renaming the album moves it.
    // Shared links carry the album's id as ?a= for exactly that case; after
    // that, fall back to the forgiving share-link lookup for a hand-typed or
    // older form of the address rather than answer "not found".
    const byId = new URLSearchParams(location.search).get("a");
    const hit = (byId && SHOOTS.find((s) => s.id === byId)) || resolveShareId(wanted, SHOOTS);
    return hit && !hit.isCompCard ? hit : null;
  }
  const albumPlace = (s) => (s.showLocation === false ? "" : getTalentCleanName(s.location).replace(/^—$/, ""));
  const albumNotFoundHtml = () => `
        <section class="page-head">
          <div class="container">
            <h1 class="kinetic-h1">Album not found</h1>
            <p class="page-sub reveal">This link doesn't match any published album. It may have been shared before the album was renamed, or the album may since have been unpublished.</p>
            <div class="hero-actions" style="margin-top: 18px;">
              <a href="/" data-link class="btn btn-dark">Back home →</a>
              <a href="/albums/" data-link class="btn btn-ghost">Browse albums</a>
            </div>
          </div>
        </section>`;

  function viewAlbumPage(slug) {
    const album = resolveAlbumSlug(slug);
    if (!album || (album.isPublic === false && !isAdmin())) { CURRENT_VIEW_SHOOTS = []; return albumNotFoundHtml(); }
    CURRENT_VIEW_SHOOTS = [album];
    const name = getTalentCleanName(album.title || album.talent) || "Untitled";
    const place = albumPlace(album);
    const season = (album.season || "").replace(/^—$/, "");
    const eyebrow = [album.activity && `${album.activity} photography`, place, season].filter(Boolean).join(" · ") || "Album";
    // The model's agency too (v625), as far as its switches for album pages allow: its name, then each link it ticked on.
    const agencyHere = album.agency && showRep(album, "Agency", "Home");
    const agencyLinks = agencyHere ? visibleAgencyLinks(album, "Home").map((l) => `<a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${l.kind === "email" ? "" : " ↗"}</a>`).join(" ") : "";
    const credits = album.showCredits === false ? [] : [
      ["Brand", album.client && crewShown(album, "client") ? getTalentCleanName(album.client) : ""],
      ["Photographer", photographerCredit(getTalentCleanName(album.photographer))], ["Art direction", getTalentCleanName(crewNames(album, "artDirector"))],
      ["Styling", getTalentCleanName(crewNames(album, "stylist"))], ["Hair", getTalentCleanName(crewNames(album, "hair"))], ["Make-up", getTalentCleanName(crewNames(album, "mua"))],
      ["Agency", agencyHere ? album.agency : "", agencyLinks]
    ].filter(([, v]) => v && v !== "—");
    const others = albumPageList().filter((s) => s.id !== album.id)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 3);
    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">${esc(eyebrow)}</p>
          ${/[^\x20-\x7e]/.test(name)
            // kineticH1 wraps every UTF-16 unit in its own box, which splits an
            // emoji in two and breaks Devanagari shaping. Owner-typed names get
            // the animation only when they are plain ASCII.
            ? `<h1 class="kinetic-h1 album-page-h1">${esc(name)}</h1>`
            : kineticH1(name, "album-page-h1")}
          ${album.description ? `<p class="page-sub reveal">${esc(album.description)}</p>` : ""}
          ${album.isPublic === false ? `<p class="page-sub reveal album-hidden-note" style="margin-top: 14px; padding: 10px 12px; border: 1px dashed var(--line-2); border-radius: 10px; font-size: var(--font-xs);">Only you can see this album: it is hidden from the site, a book-only album. Its photos are offered in your portfolio book. To put it on the site, tick "Show this album on the site" in Upload → Publish settings.</p>` : ""}
        </div>
      </section>
      <section class="section container album-page">
        <div class="album-page-grid" data-shoot="${esc(album.id)}">
          ${album.photos.map((p, i) => {
            // The studio sees every frame, so a Polaroid that visitors will not
            // see in this album says so on the picture.
            const hiddenPolaroid = isAdmin() && isPolaroid(p) && !polaroidsShowInAlbum(album);
            return `
            <button type="button" class="album-page-photo" data-index="${i}"${hiddenPolaroid ? ` data-polaroid-hidden="1" style="position: relative;"` : ""} aria-label="Open photo ${i + 1} of ${album.photos.length}">${hiddenPolaroid ? `<span class="album-polaroid-note" style="position: absolute; left: 8px; bottom: 8px; z-index: 2; background: rgba(14,14,14,.78); color: #fff; font-family: var(--mono-font); font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 3px 8px; border-radius: 100px;">Polaroid · hidden from visitors</span>` : ""}
              <img src="${esc(photoSrc(p))}"${srcsetAttr(p, "(max-width: 760px) 45vw, 30vw")}${sizeAttr(p)} alt="${esc(p.caption || altFor(album, i + 1))}" ${i < 3 ? `fetchpriority="${i === 0 ? "high" : "auto"}" decoding="async"` : `loading="lazy" decoding="async"`} />
            </button>`;
          }).join("")}
        </div>
        ${credits.length ? `<p class="album-page-credits">${credits.map(([k, v, links]) => `<span><strong>${esc(k)}</strong> ${esc(v)}${links ? ` ${links}` : ""}</span>`).join("")}</p>` : ""}
        ${(() => {
          // The service pages this album's photographs appear on — the same
          // rule as partOfHtml in build-seo.mjs (Sep 2026 audit, G11).
          const pages = liveServiceLinks().filter((v) => {
            const work = serviceWork(v);
            return (v.match || {}).look ? work.some((p) => album.photos.includes(p)) : work.some((s) => s.id === album.id);
          });
          return pages.length ? `<p class="album-page-partof">Part of: ${pages.map((v) => `<a href="/services/${esc(v.slug)}/" data-link class="link-arrow">${esc(v.title)} →</a>`).join(" ")}</p>` : "";
        })()}
        ${(() => {
          /* What the people in these pictures said about making them.

             The album's own page showed no testimonial at all until v479 —
             the three quote boxes the upload form used to carry fed the
             category and comp-card pages and never this one, which is the
             page anybody actually lands on for a shoot. Tying a testimonial
             to a shoot in the studio panel now puts it here, where a visitor
             reading about that shoot will meet it, as well as on the cards
             that already showed quotes. */
          // One page, one shoot, so a writer can only double up by writing
          // twice about the same shoot — rare, but the rule the model cards
          // follow reads the same way here: their newest words, once.
          const mine = [
            ...newestPerPerson(
              storedTestimonials().filter((t) => t.shootId === album.id)
                .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            ).map((t) => ({ quote: t.quote, by: [t.by, t.role].filter(Boolean).join(", "), rating: t.rating })),
            ...(album.testimonials || [])
          ];
          return mine.length ? `
        <div class="album-page-quotes reveal">
          ${mine.map((t) => `
            <blockquote class="work-quote">“${esc(t.quote)}”
              <cite>— ${esc(t.by || "Anonymous")}</cite>${t.rating ? starRow(t.rating, `Rated ${t.rating} out of 5`) : ""}
            </blockquote>`).join("")}
        </div>` : "";
        })()}
        <div class="album-page-actions">
          <button type="button" class="btn btn-ghost work-share" data-id="${esc(album.id)}">Share this album</button>
          <a href="/albums/" data-link class="link-arrow">All albums →</a>
        </div>
      </section>
      ${others.length ? `
      <section class="section container section-divider">
        <div class="section-head row reveal">
          <div><p class="eyebrow">Keep looking</p><h2>More albums</h2></div>
          <a href="/albums/" data-link class="link-arrow">All albums →</a>
        </div>
        <div class="noth-work-list" aria-label="More albums">${others.map(nothWorkCard).join("")}</div>
      </section>` : ""}
      <section class="cta-band">
        <div class="container reveal">
          <h2>Want pictures like these?</h2>
          <a href="/book/" data-link class="btn btn-dark">Book your photoshoot session →</a>
        </div>
      </section>`;
  }

  // The path segment that identifies an album in a /share/… link. Real albums
  // keep their own id (short, stable, already URL-safe); unified comp-card and
  // portfolio albums get the readable slug form.
  function shareIdFor(album) {
    if (!album) return "";
    const id = String(album.id || "");
    const prefix = id.startsWith("portfolio-") ? "portfolio-" : id.startsWith("comp-card-") ? "comp-card-" : "";
    if (!prefix) return id;
    const slug = slugify(getTalentCleanName(album.talent || album.title));
    return slug ? prefix + slug : id;
  }
  // /share/?a=… and not /share/…: GitHub Pages has no file at the second path,
  // so it answered every shared link with 404.html — a real HTTP 404, titled
  // "Page not found" and marked noindex, whatever the app then rendered
  // underneath. /share/ is a real directory, so this form is a 200 with the
  // right metadata behind it.
  const shareUrlFor = (album) => `${window.location.origin}/share/?a=${encodeURIComponent(shareIdFor(album))}`;
  // An album with a page of its own (see "Album pages" above) is better shared
  // by that address: it previews with the album's own cover and title, where
  // every /share/ link shows the same generic card. But that page is written by
  // the deploy, so it does not exist for the first minutes after an album is
  // published, nor if the build step failed — hence albumPageIsLive(), and
  // /share/ as the fallback. ?a=<id> keeps the link working after a rename.
  const albumShareUrlFor = (album) => {
    const own = albumPathFor(album);
    return own ? `${window.location.origin}${own}?a=${encodeURIComponent(album.id)}` : "";
  };
  // A model card's own page, for the same reason: it previews with that
  // model's name and face instead of the one generic "shared album" card.
  const modelPathFor = (album) => {
    const id = String((album && album.id) || "");
    if (!/^(comp-card|portfolio)-/.test(id)) return "";
    // The deploy writes each page under the model's KEY, and a key never
    // changes: Sohit became "Sohit Yaduvanshi" and his page stayed at
    // /models/sohit/, so a link built from the name asked for a page that does
    // not exist and the share quietly fell back to the generic card (Dec 2026
    // audit). Models whose key is their name slug come out the same as before.
    const key = String((album && album.modelKey) || "");
    const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(key) ? key : slugify(getTalentCleanName((album && (album.talent || album.title)) || ""));
    return slug ? `/models/${slug}/` : "";
  };
  const ALBUM_PAGE_LIVE = new Map(); // path → Promise<boolean>
  function albumPageIsLive(path) {
    if (!path) return Promise.resolve(false);
    if (!ALBUM_PAGE_LIVE.has(path)) {
      ALBUM_PAGE_LIVE.set(path, fetch(path, { method: "HEAD", cache: "no-store" })
        .then((res) => res.status === 200)
        .catch(() => { ALBUM_PAGE_LIVE.delete(path); return false; }));
    }
    return ALBUM_PAGE_LIVE.get(path);
  }

  // Reverse of shareIdFor, and deliberately forgiving — it has to keep every
  // link that has ever been sent out resolvable. Accepts a real album id, the
  // slug form, the legacy percent-encoded synthetic id, and the raw talent
  // string. Returns the album object, or null when nothing matches.
  // `cardList` is the list a model's card is built from (polaroids included);
  // `shoots` is the album side. A shared album must not give up a polaroid, a
  // shared card must not lose one, so each branch reads its own list. Left
  // out, both read `shoots`, as they did before polaroids existed.
  function resolveShareId(rawId, shoots, cardList) {
    const list = Array.isArray(shoots) ? shoots : [];
    let id = String(rawId ?? "");
    if (!id) return null;
    // A link pasted into a chat app can arrive still-encoded or already
    // decoded; try the decode, and fall back to the literal text if it is not
    // valid percent-encoding rather than throwing the whole lookup away.
    try { id = decodeURIComponent(id); } catch { /* not valid %-encoding — match on the literal */ }

    const direct = list.find((s) => s && s.id === id);
    if (direct) return direct;

    const nameSlug = (x) => slugify(getTalentCleanName((x && (x.talent || x.title)) || ""));
    const m = id.match(/^(comp-card|portfolio)-([\s\S]*)$/);
    if (m) {
      // getTalentCleanName on the tail as well: a legacy id carries the raw
      // talent string, parenthesised Instagram URL and all, which would
      // otherwise slugify into something no album's clean name can match.
      const wanted = new Set([slugify(m[2]), slugify(getTalentCleanName(m[2]))].filter(Boolean));
      const category = m[1] === "portfolio" ? "Model Portfolio" : "Comp Cards";
      const unified = buildCompCardDisplayList((Array.isArray(cardList) ? cardList : list).filter((s) => showsOnModelPage(s, category)), "type", category, compCardContext());
      const hit = unified.find((a) => wanted.has(nameSlug(a)))
        // A model renamed ("Sohit" → "Sohit Yaduvanshi") keeps the key they were first saved under, so a link sent
        // under the old name still opens their card.
        || unified.find((a) => a.modelKey && wanted.has(a.modelKey));
      if (hit) return hit;
    }

    // Last resort: any album whose model/title slugifies to what was asked
    // for. Covers a link typed or trimmed by hand.
    const wanted = slugify(id);
    return wanted ? (list.find((s) => nameSlug(s) === wanted) || null) : null;
  }

  // Only a category the site really has gets a page of its own. Anything else
  // used to be echoed back as the heading and the tab title — escaped, so not
  // a script, but a link anyone could word as they liked (Dec 2026 audit).
  function isKnownCategory(kind, val) {
    let d = String(val || "");
    try { d = decodeURIComponent(d); } catch { /* literal */ }
    d = d.replace(/\+/g, " ");
    if (kind === "activity") return ACTIVITIES.includes(d) || SHOOTS.some((s) => albumHasActivity(s, d));
    if (kind === "type") return TYPES.includes(d) || ["Model Portfolio", "Comp Cards", "Selective Collaboration (TFP)", "Test Shoot", "Workshop Attended"].includes(d) || SHOOTS.some((s) => s.type === d);
    if (kind === "brand") return BRANDS.includes(d) || SHOOTS.some((s) => s.brand === d);
    return false;
  }

  function viewCategories(kind, val) {
    if (kind && val && !isKnownCategory(kind, val)) {
      return `
        <section class="page-head">
          <div class="container">
            <h1 class="kinetic-h1">Nothing here</h1>
            <p class="page-sub reveal">That category doesn't exist. <a href="/albums/" data-link style="text-decoration: underline;">See every album</a>.</p>
          </div>
        </section>`;
    }
    // Detail: a filtered work list
    if (kind && val) {
      const d = decodeURIComponent(val);
      // A model page is built from the card pool (polaroids included); every
      // other category is a list of albums, which is the album side.
      const modelPage = kind === "type" && (d === "Model Portfolio" || d === "Comp Cards" || d === "Selective Collaboration (TFP)");
      const list = (modelPage ? cardShoots() : SHOOTS).filter((s) => {
        if (kind === "brand" && (!s.client || !s.client.trim())) return false;
        if (kind === "type" && (d === "Model Portfolio" || d === "Comp Cards" || d === "Selective Collaboration (TFP)" || d === "Test Shoot")) {
          return d === "Model Portfolio" ? showsOnModelPage(s, "Model Portfolio") : qualifiesAsCompCard(s);
        }
        if (kind === "activity") return albumHasActivity(s, d);
        return (kind === "brand" ? s.brand : s.type) === d;
      });

      let displayList = buildCompCardDisplayList(list, kind, d, compCardContext());

      CURRENT_VIEW_SHOOTS = displayList;

      const isTestShoot = (kind === "type" && (d === "Selective Collaboration (TFP)" || d === "Comp Cards" || d === "Model Portfolio"));
      const alphaFilterHtml = isTestShoot ? alphaFilterBarHtml(displayList) : "";

      // A filtered view shows the work but never says what such a shoot costs
      // or what you get. This points up at the page that does. Genres map onto
      // the four pages; anything unmapped simply gets no line.
      const serviceForCategory = (kind2, val) => {
        const byGenre = {
          "Fashion": "fashion-editorial-photographer-delhi-ncr",
          "Editorial": "fashion-editorial-photographer-delhi-ncr",
          "Beauty": "fashion-editorial-photographer-delhi-ncr",
          "Fitness": "fitness-sports-photographer-noida",
          "Sports": "fitness-sports-photographer-noida",
          "Portrait": "model-portfolio-shoot-noida"
        };
        const byType = {
          "Comp Cards": "model-portfolio-shoot-noida",
          "Model Portfolio": "model-portfolio-shoot-noida",
          "Selective Collaboration (TFP)": "model-portfolio-shoot-noida",
          "Test Shoot": "model-portfolio-shoot-noida",
          "Campaign": "brand-campaign-photographer-noida",
          "Commercial": "brand-campaign-photographer-noida",
          "E-commerce": "brand-campaign-photographer-noida"
        };
        const slug = kind2 === "activity" ? byGenre[val] : kind2 === "type" ? byType[val] : "";
        // Only point at a page that exists.
        return slug ? liveServiceLinks().find((v) => v.slug === slug) : null;
      };
      const service = serviceForCategory(kind, d);
      // No price in this line: shoots are quoted to the brief, so nothing public
      // sets a ceiling before the conversation starts.
      const serviceLineHtml = service ? `
        <p class="cat-service reveal">${esc(service.kicker)} — <a href="/services/${esc(service.slug)}/" data-link>what a ${esc(service.phrase)} shoot includes →</a></p>` : "";

      const getCategoryTitle = (val) => {
        if (val === "Selective Collaboration (TFP)" || val === "Comp Cards") return "Model Comp Cards";
        if (val === "Model Portfolio") return "Model Portfolio";
        return val;
      };

      const getCategoryDescription = (val) => {
        if (val === "Model Portfolio") {
          return "This portfolio archive displays curated, agency-standard portfolios.";
        }
        if (val === "Comp Cards" || val === "Selective Collaboration (TFP)") {
          return "This compcard archive includes photos clicked or produced under nerdyphotographer.in studio or its subsidiaries.";
        }
        return "This compcard archive includes photos clicked or produced under nerdyphotographer.in studio or its subsidiaries.";
      };

      return `
        <section class="page-head">
          <div class="container">
            <p class="eyebrow reveal"><a href="/albums/" data-link>Albums</a> / ${esc(kind)}</p>
             <h1 class="reveal">${esc(getCategoryTitle(d))}</h1>
            ${isTestShoot ? `<p class="page-sub" style="max-width: 600px; line-height: 1.6; opacity: 1 !important; visibility: visible !important; transform: none !important;">${esc(getCategoryDescription(d))}<span style="font-size: var(--font-xs); color: var(--ink-soft); display: block; margin-top: 8px;">Note: Models from workshop projects are not included here.</span></p>` : `<p class="page-sub reveal">${displayList.length} album${displayList.length !== 1 ? "s" : ""}.</p>`}
            ${serviceLineHtml}
          </div>
        </section>
        ${alphaFilterHtml}
        <section class="section container full-bleed"><div class="work-list">${displayList.map(fullBleedBlock).join("") || emptyCat()}</div></section>`;
    }
    // Index: three lenses
    const grp = (arr, key) => arr.map((v) => {
      const shoots = SHOOTS.filter((s) => {
        if (s.type === "Workshop Attended") return false;
        if (key === "brand" && (!s.client || !s.client.trim())) return false;
        return key === "activity" ? albumHasActivity(s, v) : s[key] === v;
      });
      const sample = (shoots[0] || SHOOTS[0] || {}).palette || ["#3a3a3a", "#0d0d0d"];
      // Pick a representative cover photo for the tile
      let cover = null;
      for (const s of shoots) {
        const c = s.photos && (s.photos.find(p => p.id && p.id.split("-")[0] === s.coverPhotoId) || s.photos[0]);
        if (c) { cover = c; break; }
      }
      return { v, count: shoots.length, sample, cover };
    }).filter((x) => x.count > 0);
    const typFilter = TYPES.filter(t => {
      if (t === "Workshop Attended") return false;
      if (t === "Selective Collaboration (TFP)") return SHOOTS.some(s => s.type === "Selective Collaboration (TFP)" && s.showTestShootCategory);
      return true;
    });
    const act = grp(ACTIVITIES, "activity"), brs = grp(BRANDS, "brand"), typ = grp(typFilter, "type");
    
    if (act.length === 0 && brs.length === 0 && typ.length === 0) {
      return `
        <section class="page-head">
          <div class="container">
            <p class="eyebrow reveal">03 — Browse</p>
            <h1 class="reveal">Categories</h1>
            <p class="page-sub reveal">No categories or shoots exist yet. Publish a shoot to populate the archive.</p>
          </div>
        </section>`;
    }

    const getSamples = (key, val, limit = 3) => {
      const targetVal = (key === "type" && (val === "Comp Cards" || val === "Model Portfolio" || val === "Selective Collaboration (TFP)")) ? "Selective Collaboration (TFP)" : val;
      let shoots = SHOOTS.filter(s => (s[key] === targetVal || (targetVal === "Selective Collaboration (TFP)" && (val === "Model Portfolio" ? showsOnModelPage(s, "Model Portfolio") : qualifiesAsCompCard(s)))) && ((s.instagram && s.instagram.trim()) || (s.kavyar && s.kavyar.trim()) || (s.talent && s.talent.trim())));
      // These thumbnails advertise the Comp Cards and Model Portfolio pages, so
      // they may only show photos that are allowed on them. `index` below is an
      // index into this pool, used to avoid picking the same photo twice.
      const poolOf = (s) => {
        const all = s.photos || [];
        if (key !== "type") return all;
        if (val === "Model Portfolio") return all.filter(usableInPortfolio);
        if (val === "Comp Cards" || val === "Selective Collaboration (TFP)") return all.filter(usableOnCompCard);
        return all;
      };
      shoots = shoots.filter(s => poolOf(s).length);
      if (!shoots.length) return [];
      
      // Group shoots by UNIQUE model/talent name to ensure distinct models in thumbnails!
      const modelGroups = new Map();
      shoots.forEach(s => {
        const modelName = getTalentCleanName(s.talent || s.title).trim().toLowerCase();
        if (!modelGroups.has(modelName)) {
          modelGroups.set(modelName, []);
        }
        modelGroups.get(modelName).push(s);
      });

      // Pick 1 random shoot per unique model
      const distinctModelShoots = [];
      for (const [mName, mShoots] of modelGroups.entries()) {
        const randShoot = mShoots[Math.floor(Math.random() * mShoots.length)];
        distinctModelShoots.push(randShoot);
      }

      // Shuffle the distinct models array to randomize thumbnail selection on each page view
      const shuffledShoots = distinctModelShoots.sort(() => Math.random() - 0.5);
      
      const samples = [];
      // 1. Take a random photo from each distinct model to guarantee distinct models!
      for (const s of shuffledShoots) {
        const pool = poolOf(s);
        if (pool.length) {
          const randomIdx = Math.floor(Math.random() * pool.length);
          samples.push({ ...pool[randomIdx], parent: s, index: randomIdx });
        }
        if (samples.length >= limit) break;
      }
      
      // 2. Fallback: If total unique models < 3, fill remaining slots with remaining photos from available shoots
      if (samples.length < limit) {
        const remaining = [];
        for (const s of shoots) {
          const pool = poolOf(s);
          if (pool.length > 1) {
            const selectedIdxs = samples.filter(p => p.parent.id === s.id).map(p => p.index);
            for (let i = 0; i < pool.length; i++) {
              if (!selectedIdxs.includes(i)) {
                remaining.push({ ...pool[i], parent: s, index: i });
              }
            }
          }
        }
        const shuffledRemaining = remaining.sort(() => Math.random() - 0.5);
        for (const photo of shuffledRemaining) {
          if (samples.length >= limit) break;
          samples.push(photo);
        }
      }
      return samples.slice(0, limit);
    };

    const renderSpecialtyGallery = (samples, placeholderPrefix, kind = "", val = "") => {
      let html = '';
      for (let i = 0; i < 3; i++) {
        const photo = samples[i];
        if (photo) {
          const src = photoSrc(photo);
          html += `<button class="specialty-thumb-btn reveal" data-kind="${esc(kind)}" data-val="${esc(val)}" data-src="${esc(src)}" style="aspect-ratio: 3/4; overflow: hidden; background: var(--bone); border: 1px solid var(--line); border-radius: 4px; padding: 0; cursor: pointer; display: block; width: 100%;">
                     <img src="${esc(src)}"${srcsetAttr(photo, "(max-width: 620px) 30vw, 18vw")}${sizeAttr(photo)} style="width:100%; height:100%; object-fit:cover; object-position:center; transition: transform .4s var(--ease);" alt="${esc(photo.parent ? altFor(photo.parent) : placeholderPrefix + ' photography by nerdyphotographer.in')}" loading="lazy" />
                   </button>`;
        } else {
          html += `<div class="specialty-thumb-empty">${placeholderPrefix}_0${i+1}</div>`;
        }
      }
      return html;
    };

    const fashionSamples = getSamples("activity", "Fashion");
    const portraitSamples = getSamples("activity", "Portrait");
    const fitnessSamples = getSamples("activity", "Fitness");
    const sportsSamples = getSamples("activity", "Sports");
    const testShootSamples = getSamples("type", "Selective Collaboration (TFP)");

    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">03 — Browse</p>
          ${kineticH1("Categories")}
          <p class="page-sub reveal">Three ways into the archive — by what was shot, who it was for, and how it was made.</p>
        </div>
      </section>
      ${act.length ? `
      <section class="section container">
        <div class="section-head reveal"><p class="eyebrow">By activity</p><h2>What we shot</h2></div>
        <div class="cat-grid">${act.map((x) => catCard(x.v, "activity", x.v, x.count, x.sample, x.cover)).join("")}</div>
      </section>
      ` : ""}
      ${brs.length ? `
      <section class="section container">
        <div class="section-head reveal"><p class="eyebrow">By brand</p><h2>Who it was for</h2></div>
        <div class="cat-grid">${brs.map((x) => catCard(x.v, "brand", x.v, x.count, x.sample, x.cover)).join("")}</div>
      </section>
      ` : ""}

      <!-- SPECIALTIES DIRECTORY -->
      ${(fashionSamples.length || portraitSamples.length || fitnessSamples.length || sportsSamples.length || testShootSamples.length) ? `
      <section class="section container section-divider">
        <div class="section-head reveal" style="margin-bottom: 45px;">
          <p class="eyebrow">Our Specialties</p>
          <h2>Photography Focus Areas</h2>
        </div>
        <div class="specialties-list">
          
          ${fashionSamples.length ? `
          <div class="specialty-item reveal">
            <div class="specialty-meta">
              <h3>
                <a href="/categories?kind=activity&amp;val=Fashion" data-link>Fashion Editorial</a>
              </h3>
              <p>
                Editorial-grade fashion photography combining styling, dramatic concepts, and high-fashion modelling portfolios. Crafted for designer campaigns, apparel lookbooks, and modelling agency submissions in Noida &amp; Delhi NCR.
              </p>
              <a href="/categories?kind=activity&amp;val=Fashion" data-link class="link-arrow" style="font-size: var(--font-xs); font-weight: 700;">Explore fashion edit →</a>
            </div>
            <div class="specialty-gallery" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
              ${renderSpecialtyGallery(fashionSamples, "FASHION", "activity", "Fashion")}
            </div>
          </div>
          ` : ""}

          ${portraitSamples.length ? `
          <div class="specialty-item reveal">
            <div class="specialty-meta">
              <h3>
                <a href="/categories?kind=activity&amp;val=Portrait" data-link>Beauty &amp; Portrait</a>
              </h3>
              <p>
                Fine art beauty portraits, cinematic lighting setups, and magazine-style close-ups. Focused on capturing expressive features, professional model headshots, and high-fidelity skin textures with natural detailing.
              </p>
              <a href="/categories?kind=activity&amp;val=Portrait" data-link class="link-arrow" style="font-size: var(--font-xs); font-weight: 700;">Explore beauty &amp; portraits →</a>
            </div>
            <div class="specialty-gallery" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
              ${renderSpecialtyGallery(portraitSamples, "BEAUTY", "activity", "Portrait")}
            </div>
          </div>
          ` : ""}

          ${fitnessSamples.length ? `
          <div class="specialty-item reveal">
            <div class="specialty-meta">
              <h3>
                <a href="/categories?kind=activity&amp;val=Fitness" data-link>Fitness &amp; Athletic</a>
              </h3>
              <p>
                Physique, fitness, and bodybuilding editorial photography. High-contrast athletic portraits, highlighting musculature, dedication, and form for personal trainers, fitness models, and activewear brands.
              </p>
              <a href="/categories?kind=activity&amp;val=Fitness" data-link class="link-arrow" style="font-size: var(--font-xs); font-weight: 700;">Explore fitness catalog →</a>
            </div>
            <div class="specialty-gallery" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
              ${renderSpecialtyGallery(fitnessSamples, "FITNESS", "activity", "Fitness")}
            </div>
          </div>
          ` : ""}

          ${sportsSamples.length ? `
          <div class="specialty-item reveal">
            <div class="specialty-meta">
              <h3>
                <a href="/categories?kind=activity&amp;val=Sports" data-link>Sports Action</a>
              </h3>
              <p>
                Action-stopping sports photography capturing motion, speed, and raw intensity. Documenting athletes in their element with high-speed shutter setups and responsive editorial lensing.
              </p>
              <a href="/categories?kind=activity&amp;val=Sports" data-link class="link-arrow" style="font-size: var(--font-xs); font-weight: 700;">Explore sports action →</a>
            </div>
            <div class="specialty-gallery" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
              ${renderSpecialtyGallery(sportsSamples, "SPORTS", "activity", "Sports")}
            </div>
          </div>
          ` : ""}

          ${testShootSamples.length ? `
          <div class="specialty-item reveal">
            <div class="specialty-meta">
              <h3>
                <a href="${esc(compCardsHref())}" data-link>Model Comp Cards</a>
              </h3>
              <p>
                Comprehensive testing shoots and comp card layout photography designed for aspiring and professional model talent. Direct submissions focus: clean test lighting, polaroids, digitals, and styling versatility.
                <span style="display: block; margin-top: 8px; font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.4;">This compcard archive includes photos clicked or produced under nerdyphotographer.in studio or its subsidiaries.</span>
              </p>
              <a href="${esc(compCardsHref())}" data-link class="link-arrow" style="font-size: var(--font-xs); font-weight: 700;">Explore comp cards →</a>
            </div>
            <div class="specialty-gallery" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
              ${renderSpecialtyGallery(testShootSamples, "MODEL", "type", "Comp Cards")}
            </div>
          </div>
          ` : ""}

        </div>
      </section>
      ` : ""}
      `;
  }
  const emptyCat = () => `<p class="page-sub">No albums here yet — <a href="/albums/" data-link>see all albums →</a></p>`;

  const PROCESS = [
    ["The Brief", "We start with the story the brand needs to tell — the feeling before the frame."],
    ["Direction", "Mood, location, casting, and shot list. Every frame is decided before the shutter."],
    ["The Shoot", "On set: light, motion, and patience. We shoot for the hero and the archive both."],
    ["The Edit", "Selects, color, and sequence. The edit is where a shoot becomes a story."],
    ["Deliver", "Tagged, credited, and filed by activity, brand, and type — ready to find in seconds."],
  ];
  function viewStudio() {
    const activeBrands = BRANDS.filter(b => SHOOTS.some(s => s.brand === b && s.client && s.client.trim()));
    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">04 — The studio</p>
          ${kineticH1("Studio")}
          <p class="page-sub reveal">A home for the photography behind ${esc(window.STUDIO_CONFIG?.studioName || "our studio")}'s work — a working studio and a living archive, in one place.</p>
        </div>
      </section>
      <section class="section container">
        <div class="studio-intro reveal">
          <p class="serif-lead">${esc(window.STUDIO_CONFIG?.introQuote || "“The best photography doesn't just record a moment. It captures the light, the mood, and the silent story within the frame.”")}</p>
        </div>
      </section>
      <section class="section container">
        <div class="section-head reveal"><p class="eyebrow">How a shoot happens</p><h2>The process</h2></div>
        <ol class="process">
          ${PROCESS.map(([t, d], i) => `<li class="reveal" style="--d:${i * 0.06}s"><span class="process-num">0${i + 1}</span><h3>${t}</h3><p>${d}</p></li>`).join("")}
        </ol>
      </section>
      ${activeBrands.length ? `
      <section class="section container">
        <div class="section-head reveal"><p class="eyebrow">Our house</p><h2>The brands we shoot for.</h2></div>
        <ul class="brand-row">${activeBrands.map((b, i) => `<li class="reveal" style="--d:${i * 0.04}s">${esc(b)}</li>`).join("")}</ul>
      </section>
      ` : ""}
      <section class="cta-band">
        <div class="container reveal">
          ${isAdmin() ? `
            <h2>Have a shoot to add?</h2>
            <a href="#/upload" data-link class="btn btn-dark">Publish to the archive →</a>
          ` : `
            <h2>Looking to collaborate?</h2>
            <a href="#/book" data-link class="btn btn-dark">Book a photoshoot session →</a>
          `}
        </div>
      </section>`;
  }

  /* The testimonials page.

     Two pages in one address, because the studio starts with nothing to show.
     With no testimonial published, this is the form and an honest line saying
     so — and the page is kept out of the menu and out of search (the menu
     link is painted by syncTestimonialsNavLink, the noindex tag is stamped at
     deploy by build-seo.mjs). The address keeps working the whole time, so the
     studio can send it to a client and collect the first one. Publish that
     first testimonial and the page becomes itself: the wall, the numbers, and
     the form underneath it.

     The studio's own panel is mounted at the top by admin.js — on this page
     rather than on a screen of its own, so the studio edits a card while
     looking at the page the client will see. */
  function viewTestimonials() {
    const allT = getAllTestimonials();
    const wall = shuffleArray(allT);
    const rated = allT.filter((t) => t.rating > 0);
    // An average of one rating is not an average, it is that rating with a
    // decimal point after it. Two is the least that can honestly be called one.
    const avg = rated.length >= 2 ? rated.reduce((a, t) => a + t.rating, 0) / rated.length : 0;
    const kinds = TESTIMONIAL_KINDS.filter((k) => allT.some((t) => t.kind === k.key));
    // Chips only once they would actually divide something. Below this they
    // are four buttons over five cards, which is noise with a filter on it.
    const showChips = allT.length >= 6 && kinds.length >= 2;

    const stats = [
      { n: String(allT.length), label: allT.length === 1 ? "testimonial" : "testimonials" },
      avg ? { n: avg.toFixed(1).replace(/\.0$/, ""), label: `average of ${rated.length} ratings`, stars: Math.round(avg) } : null,
      allT.some((t) => t.verified) ? { n: String(allT.filter((t) => t.verified).length), label: "with documentation on file" } : null
    ].filter(Boolean);

    const albums = SHOOTS
      .filter((s) => s && !s.isTestimonial && s.type !== "Workshop Attended" && s.isPublic !== false && !isFutureShoot(s))
      .slice()
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">${allT.length ? "In their words" : "Your turn"}</p>
          ${kineticH1("Testimonials")}
          <p class="page-sub reveal">${allT.length
            ? "Words from the models, brands and creative partners who have been in front of this camera — and anyone else with something to say about working with the studio."
            : "Nobody has written one yet. If you have shot with the studio — as a model, a brand, or at a workshop — yours would be the first."}</p>
          ${stats.length && allT.length ? `
          <div class="tm-stats reveal">
            ${stats.map((s) => `
              <div class="tm-stat">
                <span class="tm-stat-n">${esc(s.n)}${s.stars ? starRow(s.stars, `${s.n} out of 5`) : ""}</span>
                <span class="tm-stat-label">${esc(s.label)}</span>
              </div>`).join("")}
          </div>` : ""}
          <div class="hero-actions reveal" style="margin-top: 22px;">
            <a href="#write" class="btn btn-dark tm-jump">Write a testimonial →</a>
            ${allT.length ? `<a href="/albums/" data-link class="btn btn-ghost">See the work</a>` : ""}
          </div>
        </div>
      </section>

      ${isAdmin() ? `<div id="tmAdminRoot" class="tm-admin-root"><p class="page-sub container">Loading the studio's panel…</p></div>` : ""}

      ${allT.length ? `
      <section class="section container">
        ${showChips ? `
        <div class="tm-chips reveal" role="group" aria-label="Filter testimonials">
          <button type="button" class="tm-chip is-on" data-kind="">All <span>${allT.length}</span></button>
          ${kinds.map((k) => `<button type="button" class="tm-chip" data-kind="${esc(k.key)}">${esc(k.label)} <span>${allT.filter((t) => t.kind === k.key).length}</span></button>`).join("")}
        </div>` : ""}
        <div class="tm-grid tm-wall" id="tmWall">
          ${wall.map((t, i) => `<div class="tm-cell" data-kind="${esc(t.kind || "")}">${testimonialCard(t, i)}</div>`).join("")}
        </div>
        <p class="tm-empty-filter" id="tmNoMatch" hidden>Nothing in that group yet.</p>
      </section>` : ""}

      <section class="section container tm-write" id="write">
        ${testimonialFormCard({ albums })}
      </section>

    `;
  }

  /* The testimonial form, used twice: whole, under the wall on /testimonials,
     and short, on the home page. The short one leaves off "Which shoot was it?"
     and the documentation upload; everything else — the fields, the limits, the
     checks, the send — is the same code, wired by wireTestimonialForm. `level`
     is the heading size, so the title sits under whatever heading is above it. */
  function testimonialFormCard({ albums = [], compact = false, level = 2 } = {}) {
    return `
        <div class="tm-write-card reveal">
          <div class="tm-write-head">
            <p class="eyebrow">Write one</p>
            <h${level}>Say how it went</h${level}>
            <p class="tm-write-sub">${compact
              ? "Worked with the studio? A couple of sentences is plenty. It arrives as an email in the studio's inbox, and goes up on the Testimonials page once the studio has read it."
              : "Anyone who has worked with the studio can write a testimonial — models, brands and agencies, people I met at a workshop, anyone the studio has shot with or for. It arrives as an email in the studio's inbox, and goes on this page once the studio puts it up."}</p>
          </div>

          <form id="tmForm" class="tm-form" data-from="${compact ? "home" : "testimonials"}" novalidate>
            <div class="field-row">
              <label class="field"><span>Your name *</span>
                <input id="tm_name" type="text" maxlength="${TESTIMONIAL_LIMITS.name}" autocomplete="name" placeholder="The name that appears under your words" required />
              </label>
              <label class="field"><span>Your email *</span>
                <input id="tm_email" type="email" autocomplete="email" placeholder="name@example.com" required />
              </label>
            </div>
            <p class="field-hint">Your email is how the studio replies and checks it really is you. It is never published. It reaches the studio's inbox through a form service — see the <a href="/privacy/" data-link>privacy page</a>.</p>

            <div class="field-row">
              <label class="field"><span>Credit you as</span>
                <input id="tm_role" type="text" maxlength="${TESTIMONIAL_LIMITS.role}" placeholder="e.g. Model, Noida · Founder, Label Name" />
              </label>
              <label class="field"><span>You are</span>
                <select id="tm_kind">
                  ${TESTIMONIAL_KINDS.map((k) => `<option value="${esc(k.key)}">${esc(k.label)}</option>`).join("")}
                </select>
              </label>
            </div>
            <label class="field" id="tm_kindOtherWrap" hidden><span>What do you do? <em class="tm-opt">optional</em></span>
              <input id="tm_kindOther" type="text" maxlength="${TESTIMONIAL_LIMITS.kindOther}" placeholder="e.g. Stylist, make-up artist, photographer, art director" />
            </label>

            ${compact ? "" : `            <label class="field"><span>Which shoot was it?</span>
              <select id="tm_shoot">
                <option value="">Not listed, or not about one shoot</option>
                ${albums.map((s) => `<option value="${esc(s.id)}">${esc(s.title || s.talent || s.id)}${s.season ? ` · ${esc(s.season)}` : ""}</option>`).join("")}
              </select>
            </label>`}

            <fieldset class="tm-rate">
              <legend>How was it? <span class="tm-opt">optional</span></legend>
              <div class="tm-rate-stars">
                ${[1, 2, 3, 4, 5].map((n) => `
                  <input type="radio" name="tm_rating" id="tm_rating_${n}" value="${n}" class="tm-rate-input" />
                  <label for="tm_rating_${n}" class="tm-rate-star" title="${n} out of 5">
                    <span class="sr-only">${n} out of 5</span>
                    <svg viewBox="0 0 20 20" width="30" height="30" aria-hidden="true"><path d="M10 1.6l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/></svg>
                  </label>`).join("")}
                <button type="button" class="tm-rate-clear" id="tm_rate_clear" hidden>Clear</button>
              </div>
            </fieldset>

            <label class="field"><span>Your testimonial *</span>
              <textarea id="tm_quote" rows="6" maxlength="${TESTIMONIAL_HARD_UNITS}" placeholder="What the shoot was like, what you got out of it, and whether you would do it again." required></textarea>
            </label>
            <p class="field-hint tm-count"><span id="tm_count">0</span> / ${TESTIMONIAL_LIMITS.quote} characters · at least ${TESTIMONIAL_LIMITS.quoteMin}</p>

            ${compact ? "" : `            <fieldset class="tm-proof">
              <legend>Anything backing it up? <span class="tm-opt">optional</span></legend>
              <p class="field-hint" style="margin-bottom: 10px;">A PDF or a picture — a letter on your company's paper, an email, a screenshot of a message, an invoice. It helps the studio show the words are real. <strong>The file goes to the studio's inbox (through a form service) and is never put on this website.</strong></p>
              <label class="attachments-dropzone tm-drop" id="tm_drop" for="tm_proof">
                📎 <strong>Choose a PDF or a picture</strong>
                <div style="font-size: var(--font-xs); margin-top: 4px;">One file, up to ${TESTIMONIAL_PROOF_MAX_MB} MB. Pictures are shrunk before they are sent.</div>
              </label>
              <input id="tm_proof" type="file" accept="image/*,.pdf,application/pdf" class="sr-only" />
              <div class="attachment-list" id="tm_proof_list"></div>
            </fieldset>`}

            <label class="check-line tm-consent">
              <input type="checkbox" id="tm_consent" required />
              <span>I am happy for these words, and the name above, to appear on nerdyphotographer.in. I can ask for them to be taken down at any time by emailing the studio. *</span>
            </label>

            <!-- FormSubmit drops anything that fills this in; a person never
                 sees it, and a script filling every field does. -->
            <input type="text" id="tm_honey" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true" class="tm-honey" />

            <p class="field-error" id="tmError" hidden></p>
            <div class="tm-form-foot">
              <button type="submit" class="btn btn-dark" id="tmSubmit">Send it to the studio →</button>
              <p class="field-hint">Nothing appears here straight away — the studio reads it first, and puts it up.</p>
            </div>
            ${compact ? `<p class="field-hint tm-fullform">Want to name the shoot, or attach a letter or screenshot? <a href="/testimonials/#write" data-link>Use the full form</a>.</p>` : ""}
          </form>

          <div class="tm-done" id="tmDone" hidden aria-live="polite">
            <div class="tm-done-icon" id="tmDoneIcon"></div>
            <h3 id="tmDoneTitle"></h3>
            <p id="tmDoneBody"></p>
            <div class="tm-done-actions" id="tmDoneActions" hidden>
              <a class="btn btn-dark" id="tmGmailLink" target="_blank" rel="noopener">Open Gmail with it →</a>
              <a class="btn btn-ghost" id="tmMailLink">Use my mail app</a>
              <button type="button" class="btn btn-ghost" id="tmCopyBtn">Copy the text</button>
            </div>
            <button type="button" class="tm-done-again" id="tmAgain" hidden>Write another</button>
          </div>
        </div>
    `;
  }

  /* Everything the testimonials page does once it is on screen.

     The send is the booking form's bargain in miniature, and for the same
     reason: there is no server, so an email to the studio is the submission.
     FormSubmit answers 200 with success:"false" when it refuses, so the body
     flag decides — never res.ok — and a refusal turns into Gmail-and-buttons
     rather than a tick over an email nobody received. What it does NOT do is
     navigate the visitor's tab at a mailto: URL (see the booking relay).

     The one thing that cannot survive the fallback is the attachment: a
     compose window cannot be handed a file. So the fallback says so in as
     many words and asks them to attach it themselves. */
  function wireTestimonials() {
    // The studio's panel is built in admin.js — the same arrangement as the
    // upload and calendar screens. A visitor has neither the file nor the root.
    const adminRoot = view.querySelector("#tmAdminRoot");
    if (adminRoot) {
      const mount = window.WPS_ADMIN?.mountTestimonials;
      if (mount) mount(adminRoot);
      else adminRoot.innerHTML = `<p class="page-sub container">The studio's screens have not loaded. Use “Load fresh version” in the menu and try again.</p>`;
    }

    // Arriving at /testimonials#write (from the home page, or the studio's own
    // link to a client) should land on the form, not the top of the page.
    if (location.hash === "#write") {
      setTimeout(() => view.querySelector("#write")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
    view.querySelector(".tm-jump")?.addEventListener("click", (e) => {
      e.preventDefault();
      view.querySelector("#write")?.scrollIntoView({ behavior: "smooth", block: "start" });
      view.querySelector("#tm_name")?.focus({ preventScroll: true });
    });

    // Filter chips. Cards are hidden rather than re-rendered, so the shuffle
    // does not reshuffle under the reader every time they press one.
    const chips = [...view.querySelectorAll(".tm-chip")];
    if (chips.length) {
      const cells = [...view.querySelectorAll(".tm-cell")];
      const noMatch = view.querySelector("#tmNoMatch");
      chips.forEach((chip) => chip.addEventListener("click", () => {
        const want = chip.dataset.kind || "";
        chips.forEach((c) => c.classList.toggle("is-on", c === chip));
        let shown = 0;
        cells.forEach((cell) => {
          const on = !want || cell.dataset.kind === want;
          cell.hidden = !on;
          if (on) shown++;
        });
        if (noMatch) noMatch.hidden = shown > 0;
      }));
    }

    wireTestimonialForm();
  }

  /* The form itself: counting, the rating, the file, the checks and the send.
     Called by the testimonials page and by the home page, each of which holds
     one #tmForm. The home page's short form has no shoot or file field, and
     every line below reads those through a lookup that finds nothing rather
     than failing, so the two share this code unchanged. */
  function wireTestimonialForm() {
    const form = view.querySelector("#tmForm");
    if (!form) return;
    const $$ = (sel) => view.querySelector(sel);
    const quote = $$("#tm_quote"), count = $$("#tm_count"), errorEl = $$("#tmError");

    const updateCount = () => {
      if (!count) return;
      const n = countChars(quote.value.trim());
      count.textContent = String(n);
      count.parentElement.classList.toggle("is-short", n > 0 && n < TESTIMONIAL_LIMITS.quoteMin);
      // Over the line is shown, never silently cut: the words are the
      // person's, so the form says what to shorten rather than deciding.
      count.parentElement.classList.toggle("is-over", n > TESTIMONIAL_LIMITS.quote);
    };
    quote?.addEventListener("input", updateCount);
    updateCount();

    // A rating is optional, and a radio group cannot be un-picked by clicking.
    const clearBtn = $$("#tm_rate_clear");
    const rateInputs = [...view.querySelectorAll(".tm-rate-input")];
    rateInputs.forEach((r) => r.addEventListener("change", () => { if (clearBtn) clearBtn.hidden = false; }));
    clearBtn?.addEventListener("click", () => {
      rateInputs.forEach((r) => { r.checked = false; });
      clearBtn.hidden = true;
    });

    /* The documentation file. Kept as a Blob ready for the relay, with the
       picture already shrunk: a phone photograph of a letter is four or five
       megabytes, which the relay refuses outright — and its refusal would
       take the testimonial down with it. */
    let proof = null;  // { blob, name, note }
    const fileInput = $$("#tm_proof"), fileList = $$("#tm_proof_list"), drop = $$("#tm_drop");
    // "0.0 MB" beside a file that plainly exists reads as a failure, so
    // anything under a tenth of a megabyte is shown in kilobytes.
    const sizeText = (bytes) => (bytes < 102400 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
    const mb = (bytes) => (bytes / 1048576).toFixed(1);
    const paintProof = () => {
      if (!fileList) return;
      fileList.innerHTML = proof ? `
        <div class="attachment-pill">
          <span>${esc(proof.name)} · ${esc(sizeText(proof.blob.size))}${proof.note ? ` · ${esc(proof.note)}` : ""}</span>
          <button type="button" class="remove-att" id="tm_proof_remove" aria-label="Remove this file">×</button>
        </div>` : "";
      fileList.querySelector("#tm_proof_remove")?.addEventListener("click", () => {
        proof = null;
        if (fileInput) fileInput.value = "";
        paintProof();
      });
    };
    fileInput?.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      proof = null;
      if (!f) { paintProof(); return; }
      const cap = TESTIMONIAL_PROOF_MAX_MB * 1048576;
      if (/^image\//.test(f.type)) {
        if (drop) drop.classList.add("is-busy");
        try {
          const shrunk = await resize(await readAsDataURL(f), 1800, 0.82);
          const blob = dataUrlToBlob(shrunk);
          if (blob && blob.size <= cap) proof = { blob, name: f.name.replace(/\.[^.]+$/, "") + ".jpg", note: "shrunk to fit" };
        } catch (e) { console.warn("proof image could not be prepared:", e); }
        if (drop) drop.classList.remove("is-busy");
        if (!proof) {
          showError(`That picture is too big to send even after shrinking. Email it to ${window.STUDIO_CONFIG?.email || "the studio"} instead — the testimonial itself will still go through.`);
          fileInput.value = "";
        }
      } else if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        // A PDF cannot be made smaller here, so it either fits or it does not.
        if (f.size <= cap) proof = { blob: f, name: f.name, note: "" };
        else {
          showError(`That PDF is ${mb(f.size)} MB, and the studio's inbox will only take ${TESTIMONIAL_PROOF_MAX_MB} MB. Email it to ${window.STUDIO_CONFIG?.email || "the studio"} separately — the testimonial itself will still go through.`);
          fileInput.value = "";
        }
      } else {
        showError("That file is neither a picture nor a PDF, so it was not attached.");
        fileInput.value = "";
      }
      paintProof();
    });
    // Dragging onto the label is the gesture people try first.
    ["dragenter", "dragover"].forEach((ev) => drop?.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
    ["dragleave", "drop"].forEach((ev) => drop?.addEventListener(ev, () => drop.classList.remove("is-over")));
    drop?.addEventListener("drop", (e) => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (!f || !fileInput) return;
      const dt = new DataTransfer();
      dt.items.add(f);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("change"));
    });

    function showError(msg) {
      if (!errorEl) return;
      errorEl.textContent = msg;
      errorEl.hidden = !msg;
      if (msg) errorEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    // Wired once, and given their text by whichever send last finished.
    let copyText = "";
    $$("#tmCopyBtn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(copyText)
        .then(() => toast("Copied — paste it into an email to the studio."))
        .catch(() => toast("Could not copy it here; select the text instead."));
    });
    $$("#tmAgain")?.addEventListener("click", () => {
      form.reset();
      proof = null;
      paintProof();
      updateCount();
      if (clearBtn) clearBtn.hidden = true;
      showError("");
      const done = $$("#tmDone");
      if (done) done.hidden = true;
      form.hidden = false;
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    const field = (id) => view.querySelector(id);
    const valOf = (id) => String(field(id)?.value || "").trim();
    const markInvalid = (id, bad) => field(id)?.closest(".field, .check-line")?.classList.toggle("field-invalid", bad);

    // "You are: Other" offers an optional "What do you do?" box.
    const syncKindOther = () => { const w = field("#tm_kindOtherWrap"); if (w) w.hidden = valOf("#tm_kind") !== "other"; };
    field("#tm_kind")?.addEventListener("change", syncKindOther);
    syncKindOther();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      showError("");
      const name = trimChars(valOf("#tm_name"), TESTIMONIAL_LIMITS.name);
      const email = valOf("#tm_email");
      const role = trimChars(valOf("#tm_role"), TESTIMONIAL_LIMITS.role);
      const kind = valOf("#tm_kind");
      const shootId = valOf("#tm_shoot");
      const shoot = shootId ? (SHOOTS.find((s) => s.id === shootId) || {}) : {};
      const rating = Number(view.querySelector(".tm-rate-input:checked")?.value || 0);
      const text = String(quote?.value || "").trim();
      const consent = !!field("#tm_consent")?.checked;

      const problems = [
        [!name, "#tm_name", "Please give the name to publish this under."],
        [!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "#tm_email", "That email address does not look right."],
        [countChars(text) < TESTIMONIAL_LIMITS.quoteMin, "#tm_quote", `The testimonial needs at least ${TESTIMONIAL_LIMITS.quoteMin} characters — a sentence or two.`],
        // Trimming it here would throw away words somebody chose to write.
        [countChars(text) > TESTIMONIAL_LIMITS.quote, "#tm_quote", `That is ${countChars(text)} characters and the limit is ${TESTIMONIAL_LIMITS.quote} — please shorten it by ${countChars(text) - TESTIMONIAL_LIMITS.quote}.`],
        [!consent, "#tm_consent", "The studio cannot publish it without your permission, so please tick the box."]
      ];
      problems.forEach(([bad, id]) => markInvalid(id, bad));
      const first = problems.find(([bad]) => bad);
      if (first) {
        showError(first[2]);
        field(first[1])?.focus({ preventScroll: true });
        return;
      }

      const studioEmail = window.STUDIO_CONFIG?.email || "prateeksaxenaphotography@gmail.com";
      // "Other" can say what they do. Optional, and only read when Other is chosen.
      const kindOther = kind === "other" ? trimChars(valOf("#tm_kindOther"), TESTIMONIAL_LIMITS.kindOther) : "";
      const kindLabel = (testimonialKindLabel(kind) || "Other") + (kindOther ? ` — ${kindOther}` : "");
      const shootLine = shoot.title ? `${shoot.title}${shoot.season ? ` · ${shoot.season}` : ""}` : "Not about one particular shoot";
      const plain = [
        `Testimonial for nerdyphotographer.in`,
        ``,
        `Name to publish: ${name}`,
        `Credit as: ${role || "—"}`,
        `They are: ${kindLabel}`,
        `Email: ${email}`,
        `Shoot: ${shootLine}`,
        `Rating: ${rating ? `${rating} out of 5` : "—"}`,
        ``,
        `Testimonial:`,
        text,
        ``,
        `Permission: yes — happy for these words and this name to appear on nerdyphotographer.in.`,
        proof ? `Documentation: ${proof.name} (attached)` : `Documentation: none`
      ].join("\n");

      const subject = `Testimonial from ${name}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(studioEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(plain)}`;
      const mailtoUrl = `mailto:${encodeURIComponent(studioEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plain.slice(0, 1700))}`;

      // A filled honeypot is a script, not a person: it is told nothing went
      // wrong, and nothing is sent. Below the message builders above, because
      // the panel it opens reads them.
      if (valOf("#tm_honey")) { finish("sent"); return; }

      const submitBtn = field("#tmSubmit");
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Sending…"; }
      finish("sending");

      const postIt = async (withProof) => {
        const fd = new FormData();
        fd.append("_subject", subject);
        fd.append("_template", "box");
        fd.append("_replyto", email);
        // Travels empty from a person and filled from a script, and FormSubmit
        // drops the filled ones at its end. The check above already refuses
        // them here; this is the second line, in case a bot posts straight to
        // the relay without going through the form at all.
        fd.append("_honey", valOf("#tm_honey"));
        fd.append("Record Type", `TESTIMONIAL — written through the form on ${form.dataset.from === "home" ? "the home page" : "/testimonials"}`);
        fd.append("Name to publish", name);
        fd.append("Credit as", role || "—");
        fd.append("They are", kindLabel);
        fd.append("Email", email);
        fd.append("Shoot", shootLine);
        fd.append("Rating", rating ? `${rating} out of 5` : "—");
        fd.append("Testimonial", text);
        fd.append("Permission to publish", "Yes — ticked on the form, for these words and this name.");
        fd.append("Documentation", proof ? `Attached: ${proof.name}${withProof ? "" : " (too large for this email — ask them to send it separately)"}` : "None sent");
        fd.append("To put it on the site", "Open nerdyphotographer.in in Admin Mode, go to Testimonials, press “Add a testimonial”, paste this in and press Save & push live.");
        if (withProof && proof) fd.append("attachment", proof.blob, proof.name);
        // With a file, FormSubmit alone (the backup carries no file); the
        // second try, without it, may go by either relay (sendStudioMail).
        return (await window.sendStudioMail(studioEmail, fd, { backup: !withProof })).ok;
      };

      try {
        let ok = await postIt(!!proof);
        // If the attachment is what the relay choked on, send the words
        // without it: a testimonial in the inbox beats none, and the studio
        // can ask for the file. Same rule as the signed-contract email.
        if (!ok && proof) ok = await postIt(false);
        finish(ok ? "sent" : (openGmail() ? "gmail" : "manual"));
      } catch (err) {
        console.warn("Testimonial relay unreachable:", err && err.message);
        finish(openGmail() ? "gmail" : "manual");
      }
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Send it to the studio →"; }

      function openGmail() {
        try {
          const w = window.open(gmailUrl, "_blank");
          if (!w || w.closed || typeof w.closed === "undefined") return false;
          try { w.focus(); } catch (e) {}
          return true;
        } catch (e) { return false; }
      }

      /* The four honest states, the same four the booking form has. Only
         "sent" may look finished: a tick over an email that is still sitting
         in a compose window is the thing that made clients believe they had
         booked when the studio had received nothing. */
      function finish(mode) {
        const done = $$("#tmDone"), icon = $$("#tmDoneIcon"), title = $$("#tmDoneTitle"), bodyEl = $$("#tmDoneBody");
        const actions = $$("#tmDoneActions"), again = $$("#tmAgain");
        if (!done) return;
        form.hidden = true;
        done.hidden = false;
        done.classList.toggle("is-sent", mode === "sent");
        const proofLine = proof
          ? (mode === "sent" ? ` Your file (${esc(proof.name)}) went with it.` : ` <strong>Your file was not attached</strong> — please attach ${esc(proof.name)} to that email yourself.`)
          : "";
        const say = {
          sending: ["⏳", "Sending…", "Handing it to the studio's inbox."],
          sent: ["✓", "Thank you — it is with the studio.", `Your words are in ${esc(studioEmail)}. The studio reads every one and puts it on this page; if anything needs checking, they will reply to ${esc(email)}.${proofLine}`],
          gmail: ["✉️", "Almost — press send.", `The studio's relay did not answer, so nothing has been sent yet. A Gmail window is open with your testimonial already written out: press send there and it is done.${proofLine}`],
          manual: ["✉️", "One more step.", `The studio's relay did not answer, so nothing has been sent yet. Use one of these to send the same text — it is all written out for you.${proofLine}`]
        }[mode] || ["", "", ""];
        if (icon) icon.textContent = say[0];
        if (title) title.textContent = say[1];
        if (bodyEl) bodyEl.innerHTML = say[2];
        if (actions) actions.hidden = mode !== "gmail" && mode !== "manual";
        if (again) again.hidden = mode === "sending";
        const g = $$("#tmGmailLink"), m = $$("#tmMailLink");
        if (g) g.href = gmailUrl;
        if (m) m.href = mailtoUrl;
        // The copy and write-another buttons are wired once per page, not once
        // per call: finish runs twice on a normal send (sending, then sent),
        // and a listener added each time would fire twice per click.
        copyText = plain;
        done.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  /* The picture beside the booking form (the studio's choice, "Booking page pictures" on the studio's calendar page).
     Chosen by photo id among the public albums, so a photo that has since been removed or hidden leaves the form on its
     own instead of showing a broken frame. Returns { src, pos } or null. */
  function bookPhotoById(id) {
    for (const s of SHOOTS) {
      if (!s || s.isPublic === false) continue;
      const p = (s.photos || []).find((x) => x && x.id === id);
      const src = p ? p.medium || p.url || "" : "";
      if (!src) continue;
      // "center" suits the tall frame beside the form but cuts faces off the short one on a phone.
      const pos = /^[\w.% -]+$/.test(p.objectPosition || "") && p.objectPosition !== "center" ? p.objectPosition : "50% 18%";
      return { src: /^(https?:|data:|blob:|\/)/.test(src) ? src : `/${src}`, pos };
    }
    return null;
  }
  window.bookPhotoById = bookPhotoById;
  // What the studio can choose from: every photograph in a public album, leaving out workshop frames and Polaroids.
  window.bookPhotoChoices = () => SHOOTS.filter((s) => s && !s.isTestimonial && s.type !== "Workshop Attended" && s.isPublic !== false)
    .flatMap((s) => (s.photos || []).filter((p) => p && p.id && !p.polaroid && (p.small || p.url)).map((p) => {
      const src = p.small || p.url;
      return { id: p.id, album: s.title || "", src: /^(https?:|data:|blob:|\/)/.test(src) ? src : `/${src}` };
    }));
  function bookPicture(kind) { // "models" or "campaigns"
    const set = getBookPictures();
    const key = set.same ? "campaigns" : kind;
    const id = set[key] || BOOK_PICTURE_DEFAULTS[key];
    return id === "none" ? null : bookPhotoById(id);
  }

  function viewBook() {
    const picModels = bookPicture("models"), picCampaigns = bookPicture("campaigns");
    const figure = (mode, pic, caption) => pic ? `<figure class="book-brand-photo" data-mode="${mode}"><img src="${esc(pic.src)}" style="object-position: ${esc(pic.pos)};" alt="A portrait by nerdyphotographer.in" loading="lazy" /><figcaption>${caption}</figcaption></figure>` : "";
    const studioEmail = window.STUDIO_CONFIG?.email || "prateeksaxenaphotography@gmail.com";
    const params = new URLSearchParams(location.search);
    const prefilledType = params.get("type") || "";
    const isSelected = (val) => {
      if (val === "Fashion Editorial" && prefilledType === "Editorial") return "selected";
      if (val === "Commercial Campaign" && prefilledType === "Commercial") return "selected";
      return val === prefilledType ? "selected" : "";
    };

    /* The page is built in pieces and put together at the end of this function, in
       the order a client meets them (Dec 2026, the owner: "About you should be
       first then packages then where and when"), with the quote, the send button
       and all the terms in a column of their own. */
    const pageTop = `
      <section class="page-head admin-page-head book-page-head">
        <div class="container bk-head">
          <div>
            <p class="eyebrow reveal">Book a session</p>
            <h1 class="admin-h1 reveal">Tell me about the shoot.</h1>
            <p class="page-sub admin-sub" hidden></p>
          </div>
          <div class="bk-talk">
            <button type="button" class="btn btn-ghost talk-first-btn" id="talkSubmitBtn">Prefer to talk first?</button>
            <span class="bk-talk-hint">Add your name and email below, then press this. Nothing is booked.</span>
          </div>
        </div>
      </section>
      <section class="section container">
        <div class="book-wrap${picModels ? " has-picture" : ""}">
          <div class="book-success" id="bookSuccess" style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 20px; width: 100%; max-width: 580px; margin: 0 auto;" hidden>
            <div class="book-success-icon" id="bookSuccessIcon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <h2 id="bookSuccessHeading">Request prepared.</h2>
            <p id="bookSuccessMsg" style="margin: 0; line-height: 1.6;">Your booking inquiry is ready in your email app — please hit <strong>Send</strong> in your mail client to complete the request.</p>
            <ol class="next-steps" aria-label="What happens next">
              <li><strong>I reply within 24 hours</strong><span class="ns-std">At the email you gave, with answers to your questions and the confirmed quote.</span><span class="ns-prod">At the email you gave, to set up a call at a time that suits you.</span></li>
              <li><strong class="ns-std">Your date is confirmed</strong><strong class="ns-prod">We talk the production through</strong><span class="ns-paid">Once the advance retainer is paid, the date is held for you. Payment details come with that reply.</span><span class="ns-tfp">Once you confirm the plan by reply, the date is held for you.</span><span class="ns-prod">Scope, team, locations, dates and usage, on the call.</span></li>
              <li><strong class="ns-std">Shoot day</strong><strong class="ns-prod">Proposal and agreement follow the call</strong><span class="ns-std">Call time, venue and wardrobe notes arrive the day before. Proofs follow after the shoot.</span><span class="ns-prod">A written proposal with the quote and the ${esc(getProductionSchedule().label)} schedule, then the agreement. The date is held once it is signed.</span></li>
            </ol>

            <div style="display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; width: 100%;">
              <a href="" id="bookGmailLink" target="_blank" rel="noopener noreferrer" class="btn btn-dark" style="font-size: var(--font-xs); height: auto; padding: 10px 18px; text-decoration: none; background: #ea4335; border-color: #ea4335; color: #fff;">Send via Gmail (Web)</a>
              <a href="" id="bookOutlookLink" target="_blank" rel="noopener noreferrer" class="btn btn-dark" style="font-size: var(--font-xs); height: auto; padding: 10px 18px; text-decoration: none; background: #0078d4; border-color: #0078d4; color: #fff;">Send via Outlook (Web)</a>
              <a href="" id="bookMailtoLink" class="btn btn-dark" style="font-size: var(--font-xs); height: auto; padding: 10px 18px; text-decoration: none;">Open my Mail app</a>
            </div>
            <div style="display: flex; gap: 12px; justify-content: center; width: 100%; margin-top: 6px;">
              <button type="button" class="btn btn-ghost" id="bookAnother" style="font-size: var(--font-xs); height: auto; padding: 8px 18px;">Send another request</button>
              <a href="/" data-link class="btn btn-ghost" style="font-size: var(--font-xs); height: auto; padding: 8px 18px; text-decoration: none;">Back to home</a>
            </div>

            <div style="margin-top: 14px; border-top: 1px dashed var(--line); padding-top: 20px; width: 100%; display: flex; flex-direction: column; gap: 10px; align-items: center;">
              <p id="inquiryCopyNote" style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Mail app didn't open? Copy the inquiry details below and email them to <strong style="color: var(--ink); font-family: monospace;">${studioEmail}</strong>:</p>
              <button type="button" class="btn btn-ghost" id="copyInquiryBtn" style="font-size: var(--font-xs); padding: 8px 16px; height: auto;">Copy Inquiry Text</button>
              <pre id="inquiryTextPreview" style="width: 100%; box-sizing: border-box; background: var(--bone); padding: 14px; border-radius: 6px; font-size: var(--font-xs); font-family: monospace; white-space: pre-wrap; text-align: left; max-height: 200px; overflow-y: auto; border: 1px solid var(--line); color: var(--ink); margin: 0;"></pre>
            </div>
          </div>
          <form class="shoot-form bk-form${picModels ? " has-picture" : ""}" id="bookingForm" novalidate>
            <!-- Two doors, asked before anything is typed. Portfolio / small-brand shoots take the priced path; a campaign
                 or production sends a brief only — no packages, no quote, no contract at this step — and the studio
                 quotes after a call. -->
            <div class="scale-cards" id="scaleCards" role="radiogroup" aria-label="What are we planning?">
              <label class="scale-card is-on"><input type="radio" id="b_scale_standard" name="shoot_scale" value="standard" checked /><strong>Portfolio or small projects</strong><small>Set packages, an instant quote and standard terms. For portfolios, comp cards and single shoots.</small></label>
              <label class="scale-card"><input type="radio" id="b_scale_production" name="shoot_scale" value="production" /><strong>Campaign or production</strong><small>Advertising, several days or locations, or a crew. No prices here: send the brief, we set up a call and quote on it.</small></label>
            </div>
            <div class="book-main">
            <fieldset id="bookContactFs" class="bk-step">
              <legend class="bk-legend">About you</legend>
              <div class="bk-step-head" aria-hidden="true"><h2>About you</h2></div>
               <label class="field" id="b_company_field" hidden><span>Brand or magazine *</span><input id="b_company" type="text" maxlength="120" autocomplete="organization" placeholder="Company name" /></label>
               <div class="field-row">
                 <label class="field"><span id="b_name_label">Your Name / Brand *</span><input id="b_name" type="text" required autocomplete="name" placeholder="e.g. John Doe / Brand Name" /></label>
                 <label class="field"><span>Role *</span>
                   <select id="b_role">
                     <option value="Model">Model / Talent</option>
                     <option value="MUA">Make-up artist / MUA</option>
                     <option value="Stylist">Stylist / Wardrobe</option>
                     <option value="Designer">Fashion designer</option>
                     <option value="Brand">Brand / Client</option>
                     <option value="Agency">Agency / Agent</option>
                     <option value="Other">Other</option>
                   </select>
                 </label>
               </div>
               <!-- Booking for someone else is a thing you say, not something
                    inferred from your job. A makeup artist may well be booking
                    a shoot of themselves, and reading it off the Role dropdown
                    made the form demand a second person's details from them. -->
               <!-- The talent's age, one line (the owner, Oct 2026: "agency or parents if they are filling ... it should be someone who
                    is getting shot", "can we have something like drop down", "i need one line"). One answer, so a drop-down
                    like Role beside it. "Under 18" is the booking-for-someone-under-18 flow with the talent as the person
                    photographed, the guardian copied on the signed contract and the studio waiting for the guardian's reply;
                    only the guardian's name and email are asked on top, and the line below the box says so only then. -->
               <label class="field" id="b_age_field"><span>Talent over 18 or under? *</span>
                 <select id="b_age">
                   <option value="">Choose one</option>
                   <option value="adult">18 or over</option>
                   <option value="under18">Under 18</option>
                 </select>
                 <small class="field-hint" id="b_age_hint" hidden>Add a parent or guardian's name and their own email below. They get a copy of everything, and nothing is confirmed until they reply to say yes.</small>
               </label>
               <label class="check-line" id="b_onbehalf_line"><input type="checkbox" id="b_onbehalf" /><span>I am booking on behalf of someone else — they are being photographed, not me</span></label>
               <div class="field-row">
                 <label class="field"><span>Email Address *</span><input id="b_email" type="email" required autocomplete="email" placeholder="name@example.com" /></label>
                 <label class="field"><span>Phone Number</span><input id="b_phone" type="tel" maxlength="20" autocomplete="tel" placeholder="+91 99999-99999" /></label>
               </div>
               <label class="field"><span id="b_instagram_label">Instagram / Website</span><input id="b_instagram" type="text" placeholder="e.g. @handle or website.com" /></label>
               <!-- How they found the studio (v621, the owner: "an option asking if the person is referred by someone or how
                    did they hear about it ... non mandatory"). Skipping it is a complete answer. Only "Referred by someone"
                    opens a second box, and that is optional too: one box for whichever the person has — a name, an email,
                    a website or a social handle — because nobody should have to know which kind to give. -->
               <label class="field" id="b_heard_field"><span>How did you hear about us? <span class="field-opt">(optional)</span></span>
                 <select id="b_heard">
                   <option value="">Choose one, or skip</option>
                   <option value="Referred by someone">Someone referred me</option>
                   <option value="Instagram">Instagram</option>
                   <option value="Kavyar">Kavyar</option>
                   <option value="Google search">Google search</option>
                   <option value="Saw your credit on another page">I saw your credit on another page</option>
                   <option value="Other">Other</option>
                 </select>
               </label>
               <label class="field" id="b_referrer_field" hidden><span>Who referred you? <span class="field-opt">(optional)</span></span>
                 <input id="b_referrer" type="text" maxlength="120" autocomplete="off" placeholder="Name, email, website or @handle" />
                 <small class="field-hint">Whichever you have. You can leave this empty.</small>
               </label>

               <!-- Booking for someone else. An agency, a brand or a manager
                    could always book, but the form only ever asked for ONE
                    name, so the contract's Participant clauses — the physical
                    risk on the premises, the image release, the indemnity —
                    attached to whoever signed rather than to the person in
                    front of the camera. The model had agreed to nothing,
                    including to their pictures being used.

                    Shown only when the booker is not the talent. The person
                    photographed is named on the contract and sent their own
                    release; an under-18's release goes to a parent or
                    guardian, never to the child. -->
               <div id="b_subject_block" class="subject-block" hidden>
                 <p class="subject-lede" id="b_subject_lede"><strong>Who is being photographed?</strong> You are booking for someone else, so we need their details as well as yours. They are named on the contract and sent their own release — their pictures, their say.</p>
                 <div class="field-row">
                   <label class="field"><span>Their full name *</span><input id="b_subject_name" type="text" placeholder="The person in front of the camera" /></label>
                   <label class="field"><span id="b_subject_email_label">Their email *</span><input id="b_subject_email" type="email" placeholder="name@example.com" /></label>
                 </div>
                 <!-- The hint sits under the whole row, not under the email.
                      Inside the cell it made that column taller than the one
                      beside it, so the two fields read as stepped and the
                      ticks below started against an L-shaped gap. -->
                 <p class="field-hint subject-hint" id="b_subject_email_hint">Their release goes to their email address. It does not replace yours.</p>
                 <!-- Set by the age answer at the top ("Is the talent 18 or over?"), never asked twice (v623, the owner: the age is the
                      talent's, whoever fills the form in). Kept as the box the rest of the form reads. -->
                 <label class="check-line" id="b_subject_minor_line" hidden><input type="checkbox" id="b_subject_minor" /><span>They are under 18</span></label>
                 <div id="b_guardian_block" class="guardian-block" hidden>
                   <p class="subject-lede">Someone under 18 cannot give this permission themselves, so the release goes to their parent or guardian instead. They are copied on the signed contract, so this needs their own email address, not the child's.</p>
                   <div class="field-row">
                     <label class="field"><span>Parent or guardian's name *</span><input id="b_guardian_name" type="text" placeholder="Who is responsible for them" /></label>
                     <label class="field"><span>Their email *</span><input id="b_guardian_email" type="email" placeholder="name@example.com" /></label>
                   </div>
                 </div>
                 <label class="check-line"><input type="checkbox" id="b_authorised" /><span id="b_authorised_text">I am authorised to book on their behalf. *</span></label>
               </div>
             </fieldset>
 
`;
    const codeBlock = `
<div style="margin-bottom: 14px; text-align: left;">
                  <a id="toggleInviteCodeLink" href="javascript:void(0)" style="font-size: var(--font-xs); color: var(--accent-text); font-weight: 700; text-decoration: underline; font-family: var(--mono-font); cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">Have a photographer invite code? (test shoot)</a>
                </div>

                <!-- Photographer Direct Invite Code (Hidden by default, expandable via discreet link) -->
                <div id="inviteCodeContainer" style="display: none; background: rgba(var(--accent-rgb), 0.04); border: 1px solid var(--line); border-radius: 10px; padding: 16px; margin-bottom: 18px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                    <span style="font-weight: 700; color: var(--ink); font-size: var(--font-sm);">Photographer invite code</span>
                    <span id="inviteCodeStatus" style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; display: none;"></span>
                  </div>
                  <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-bottom: 10px; line-height: 1.4;">Enter your photographer invite code to unlock direct Test Shoot / TFP options.</div>
                  <div style="display: flex; gap: 8px;">
                    <input id="b_invite_code" type="text" aria-label="Invite code" autocomplete="off" placeholder="Enter Direct Invite Code" style="text-transform: uppercase; font-family: var(--mono-font); font-weight: 700; flex: 1; padding: 10px; border: 1px solid var(--line); border-radius: 6px;" />
                    <button type="button" id="btnApplyInviteCode" style="background: var(--accent); color: #ffffff; border: none; padding: 0 18px; border-radius: 6px; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; cursor: pointer; white-space: nowrap;">Verify Code</button>
                  </div>
                </div>
                <!-- Codes come before the project type: a verified invite locks the type
                     to a test shoot, so the box has to be reachable first.
                     One box for both kinds of code. The old invite and promo
                     fields stay in the DOM (hidden) because updateFields, the
                     quote and the contract clauses all read them; this box just
                     writes the right one and shows the outcome. -->
                <div class="code-box" id="codeBox">
                  <div class="code-box-head">
                    <span class="code-box-title">Have an invite or promo code?</span>
                    <span class="code-box-sub">An invite code opens a test shoot. A promo code lowers the package or studio price, and is confirmed by the studio before anything is invoiced.</span>
                  </div>
                  <div class="code-box-row">
                    <input id="b_any_code" type="text" aria-label="Invite or promo code" placeholder="Type your code" autocomplete="off" autocapitalize="characters" spellcheck="false" />
                    <button type="button" class="btn btn-dark" id="btnApplyAnyCode">Apply</button>
                  </div>
                  <div class="code-box-chips" id="codeChips" aria-live="polite" hidden></div>
                </div>
`;
    // The project types come from the studio's own list (Calendar → Booking page): the standard ones unless it hid or
    // reworded any, then its own, then the two the form's logic needs. "Other" opens a box to describe the project.
    const typeRowStart = `
               <div class="field-row">
                 <label class="field" id="b_type_field_wrap"><span>Desired Project Type *</span>
                   <select id="b_type">
                     ${bkoptTypeList().map((t) => `<option value="${esc(t.value)}" ${isSelected(t.value)}>${esc(t.label)}</option>`).join("\n                     ")}
                   </select>
                   <input id="b_type_other" type="text" maxlength="120" aria-label="Describe your project" placeholder="Describe your project in a few words" autocomplete="off" style="display: none; margin-top: 8px;" />
                    <div id="b_type_notice" style="font-size: var(--font-xs); color: #059669; margin-top: 6px; font-family: var(--mono-font); background: rgba(5,150,105,0.08); border: 1px solid rgba(5,150,105,0.25); border-radius: 6px; padding: 8px 12px; display: none;">
                      <strong>Test shoot deliverables:</strong> <span data-deliverables-line>${esc(getAdminTfpPackage().specs)}</span> · Mandatory Instagram credit @nerdyphotographer.in.
                    </div>
                  </label>

`;
    const lockedCard = `
                  <!-- Option B: Locked TFP Card displayed when Photographer Invite Code is verified -->
                  <div id="lockedTfpCard" style="display: none; background: rgba(5,150,105,0.06); border: 1.5px solid #059669; border-radius: 8px; padding: 14px 16px; margin-bottom: 6px; box-shadow: var(--shadow-sm); width: 100%; box-sizing: border-box;">
                    <div class="bk-lock-head"><strong>Test shoot / collaboration</strong><span>Locked by your code</span></div>
                    <p class="bk-lock-line"><strong>No shoot fee.</strong> You get: <span data-deliverables-line>${esc(getAdminTfpPackage().specs)}</span>.<br />Instagram credit to @nerdyphotographer.in is required.</p>
                  </div>
`;
    const typeRowEnd = `
                 <label class="field" id="b_date_field">
                    <span><span id="b_date_label_text">Preferred Date / Timeline *</span> <span id="b_date_availability_badge" style="display: none; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; padding: 2.5px 7px; border-radius: 4px; margin-left: 8px; vertical-align: middle; text-transform: uppercase; letter-spacing: 0.05em;"></span></span>
                    <div class="date-picker-wrap">
                      <input id="b_date" type="text" required placeholder="e.g. 24 Oct 2026" autocomplete="off" />
                      <button type="button" class="date-picker-toggle" id="datePickerToggle" aria-label="Open date picker" title="Pick dates from calendar">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      </button>
                      <div class="date-picker-popup" id="datePickerPopup"></div>
                    </div>
                    <div id="b_date_booked_note" style="display: none; font-size: var(--font-xs); color: #dc2626; margin-top: 6px; line-height: 1.4;">This date already has a booking — you're welcome to send a request anyway. I'll confirm it or suggest an alternative date.</div>
                    <div id="b_date_limit_note" role="alert" style="display: none; font-size: var(--font-xs); color: #dc2626; margin-top: 6px; line-height: 1.45; font-weight: 600;"></div>
                    <button type="button" id="b_date_request_btn" class="link-arrow" hidden style="margin-top: 6px; padding: 0; font-size: var(--font-xs); text-align: left;">No month suits? Book it now with the date to be agreed →</button>
                  </label>
                  <div id="b_date_later" hidden role="status" style="margin-top: 8px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--paper); font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);"><strong style="color: var(--ink);">The date is to be agreed by email.</strong> Everything else is booked as usual: the costs and the terms are below for you to read and sign, and the studio will reply to fix a date with you. Put any dates you would like in the box above, or leave it empty for whenever the studio is free. <button type="button" id="b_date_later_undo" class="link-arrow" style="padding: 0; font-size: var(--font-xs);">Choose a date instead</button></div>
               </div>
`;
    const productionBlock = `
                <div class="production-brief" id="productionBrief" hidden>
                  <label class="field"><span>What are we shooting, and for whom?</span><input id="p_subject" type="text" placeholder="e.g. Autumn campaign for a footwear brand" /></label>
                  <div class="field-row">
                    <label class="field"><span>Where will the images be used?</span>
                      <select id="p_usage">
                        <option value="">Choose…</option>
                        <option>Web &amp; social</option>
                        <option>E-commerce</option>
                        <option>Print &amp; outdoor</option>
                        <option>Web, print &amp; outdoor campaign</option>
                        <option>Not sure yet</option>
                      </select>
                    </label>
                    <label class="field"><span>For how long?</span>
                      <select id="p_term">
                        <option value="">Choose…</option>
                        <option>6 months</option>
                        <option>1 year</option>
                        <option>2 years</option>
                        <option>Longer</option>
                        <option>Not sure yet</option>
                      </select>
                    </label>
                  </div>
                  <div class="field-row">
                    <label class="field"><span>Budget band <em class="label-hint">optional</em></span>
                      <select id="p_budget" style="font-family: var(--mono-font);">
                        <option value="">Prefer to discuss</option>
                        <option>Under ₹2 lakh</option>
                        <option>₹2–5 lakh</option>
                        <option>₹5–10 lakh</option>
                        <option>₹10 lakh and above</option>
                      </select>
                    </label>
                    <label class="field"><span>Rough scale <em class="label-hint">optional</em></span><input id="p_scale" type="text" placeholder="e.g. 2 days, 4 looks, 6 models, video crew on set" /></label>
                  </div>
                  <div class="production-terms" role="note">
                    <span class="production-terms-k">How payment works</span>
                    <ol class="production-terms-list" id="productionTermsList">
                      ${getProductionSchedule().steps.map(([k, v]) => `<li><b>${k}</b><span>${v}</span></li>`).join("")}
                    </ol>
                    <span class="production-terms-sub">For information now. The exact figures, and the agreement, come with the written proposal after the call. Nothing is due for sending the brief.</span>
                  </div>
                  <p class="production-note">I reply within 24 hours to set up a call, then send a proposal and agreement after it.</p>
                </div>
`;
    const venueBlock = `
                <div class="field-row">
                  <label class="field venue-native" style="grid-column: 1 / -1;"><span>Where are we shooting? *</span>
                    <!-- A choice of venue rather than a yes/no: the home studio
                         carries no rental, so a yes/no framing on cost no longer
                         fits. No price is stated on the first line on purpose —
                         only the commercial option mentions billing, and that
                         contrast reads as "included" without the discount-sounding
                         wording. Outdoor stays selected by default so an inquiry
                         can never silently claim the home studio; the client has
                         to pick it deliberately. -->
                    <!-- Hidden until the venue question applies. It kept its
                         tab stop while invisible, so a keyboard user lost
                         focus for a press (Sep 2026 audit); the code that
                         shows it clears these. -->
                    <select id="b_studio_space" tabindex="-1" aria-hidden="true">
                      <option value="Home Studio - Noida (Provided by Studio)" id="b_studio_space_home">${esc(studioLabel())} — intimate setup, best for portraits, comp cards &amp; solo talent</option>
                      <option value="Dedicated Commercial Studio Rental (Billed at Actuals)">Dedicated Commercial Studio</option>
                      <option value="Outdoor / On-Location (No Studio Required)" selected>Outdoor / on-location — no studio required</option>
                    </select>
                  </label>
                  <!-- Visible face of the <select> above: a pick writes the select
                       and fires change, so every consumer of #b_studio_space
                       (updateFields, the submit payload, the contract clause)
                       is untouched. Kept inside this .field-row so the invite
                       code's venue lock hides both together. -->
                  <div class="venue-cards" id="venueCards" style="grid-column: 1 / -1;" role="radiogroup" aria-label="Where are we shooting?">
                    <label class="venue-card"><input type="radio" name="venue_pick" value="Home Studio - Noida (Provided by Studio)" /><span class="vc-main"><strong>${esc(studioLabel())}</strong><small>Intimate setup · portraits, comp cards, solo talent</small></span><span class="vc-tag" id="venueHomeTag">Rental itemised in your quote</span></label>
                    <label class="venue-card"><input type="radio" name="venue_pick" value="Dedicated Commercial Studio Rental (Billed at Actuals)" /><span class="vc-main"><strong>Commercial studio</strong><small>Rented space, booked by you or by us</small></span><span class="vc-tag">Rental quoted separately</span></label>
                    <label class="venue-card"><input type="radio" name="venue_pick" value="Outdoor / On-Location (No Studio Required)" checked /><span class="vc-main"><strong>Outdoor / on location</strong><small>Your venue, or the outdoors</small></span><span class="vc-tag">No studio needed</span></label>
                  </div>
                </div>
                <!-- Shown only for the rented commercial studio: that space
                     does not come with the photographer's own lighting kit
                     built in the way the home studio does, so the client has
                     to say who is actually booking the space and lighting —
                     themselves, or the photographer on their behalf, billed
                     at actuals. Neither radio is pre-checked, so submitting
                     without an explicit pick is not possible while the row
                     is visible. -->
                <div class="field-row" id="b_studio_arranger_wrap" style="display: none;">
                  <label class="field" style="grid-column: 1 / -1;"><span>Who Will Arrange the Rented Studio? *</span>
                    <div style="font-weight: 400; font-size: 0.85em; opacity: 0.75; margin-top: 4px;">This studio does not include lighting equipment — please choose one:</div>
                    <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-top: 8px;">
                      <label style="display: flex; align-items: flex-start; gap: 6px; font-weight: 400; cursor: pointer; flex: 1 1 220px;">
                        <input type="radio" name="b_studio_arranger" id="b_studio_arranger_client" value="Client Arranges Studio & Lighting Independently" style="width: 15px; height: 15px; padding: 0; border: none; background: transparent; border-radius: 0; margin: 0; margin-top: 3px; flex-shrink: 0;" />
                        I'll rent the studio and lighting on my own and share the details with the photographer
                      </label>
                      <label style="display: flex; align-items: flex-start; gap: 6px; font-weight: 400; cursor: pointer; flex: 1 1 220px;">
                        <input type="radio" name="b_studio_arranger" id="b_studio_arranger_photog" value="Photographer Arranges Studio & Lighting (Billed at Actuals)" style="width: 15px; height: 15px; padding: 0; border: none; background: transparent; border-radius: 0; margin: 0; margin-top: 3px; flex-shrink: 0;" />
                        The photographer should arrange the studio and lighting for me
                      </label>
                    </div>
                    <p id="arrangerTermsNote" class="arranger-terms-note" hidden></p>
                  </label>
                </div>
`;
    const timeBlock = `
                <div class="field-row">
                  <label class="field"><span>Preferred Session Duration (Optional)</span>
                    <select id="b_duration">
                      <option value="Flexible / Photographer Choice" selected>Flexible / Photographer Choice (Recommended)</option>
                      ${bkoptSessionList().map((s) => `<option value="${esc(s.value)}" data-adjust="${s.adjust}">${esc(s.text)}</option>`).join("\n                      ")}
                      <option value="Custom Timings">Custom Timings (Pick Call &amp; Wrap Time)</option>
                    </select>
                    <div id="b_duration_note" style="font-size: var(--font-xs); color: #059669; margin-top: 6px; font-family: var(--mono-font); background: rgba(5,150,105,0.08); border: 1px solid rgba(5,150,105,0.25); border-radius: 6px; padding: 8px 12px; display: none;">
                      <strong>Test shoots run up to 4 hours.</strong>
                    </div>
                  </label>
                  <label class="field"><span>Shoot Location / Venue Address *</span><input id="b_location" type="text" required placeholder="" /></label>
                </div>

                <div id="b_custom_time_wrap" style="display: none; background: var(--bone); border: 1px solid var(--line); border-radius: 8px; padding: 14px; margin-bottom: 16px;">
                  <div style="font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em;">⏰ Custom Call &amp; Wrap Timings</div>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <label style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft);">Start / Call Time *
                      <input type="time" id="b_time_start" value="10:30" style="width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; font-family: inherit; margin-top: 4px;" />
                    </label>
                    <label style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft);">End / Wrap Time *
                      <input type="time" id="b_time_end" value="18:30" style="width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; font-family: inherit; margin-top: 4px;" />
                    </label>
                  </div>
                  <div id="b_custom_time_badge" style="margin-top: 8px; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text);">
                    ⏱️ 8 Hours Session (10:30 AM – 6:30 PM)
                  </div>
                </div>

`;
    // A line of the list is the package and what they get (the owner, Dec 2026); the price is in the quote below. The
    // "(No RAW files delivered)" each one ends with is left to the card under the list, so the line fits its box.
    window.packageLine = (p) => [p.name, String(p.specs || "").replace(/\s*\(no raw files delivered\)/i, "").trim()].filter(Boolean).join(" · ");
    const packageBlock = `
               <div class="field-row">
                 <label class="field" id="b_budget_field" style="grid-column: 1 / -1;"><span>Package *</span><span class="field-hint">Bigger than these, or with a crew? Choose “Campaign or production” at the top.</span>
                   <select id="b_budget">
                     ${getAdminPackages().map((p, i) => `<option value="₹${esc(p.price.toLocaleString('en-IN'))} (${esc(p.name)})"${i===0?' selected':''}>${esc(window.packageLine(p))}</option>`).join("")}
                   </select>
                 </label>
               </div>
               <div class="bk-picked" id="bkPicked" aria-live="polite" hidden></div>
               <div id="collabFallbackWrap" style="display: none; background: var(--bone); border: 1px dashed var(--line); border-radius: 8px; padding: 14px; margin-bottom: 16px; text-align: left; grid-column: 1 / -1;"></div>

               <!-- Extra deliverables the studio offers (Calendar → Booking page), and a box for anything else. Shown for a
                    paid booking with published prices only: a test shoot's deliverables are fixed, and a campaign brief is
                    quoted on a call. What is ticked is added to the quote; what is typed is quoted by the studio. An extra
                    charged for each one has nothing to tick: its rate is stated above, and it is chosen after the shoot. -->
               <!-- The rates charged after the shoot, test shoots included. -->
               <div id="bookRates" class="bk-extras">
                 ${bkoptGet().addons.filter((a) => a.each).map((a) => `<p class="bk-rate">${esc(a.label)}: <strong>₹${a.price.toLocaleString("en-IN")} ${window.addonUnit(a.label)}</strong>. Nothing to pick now; ${window.addonUnit(a.label) === "per photo" ? "choose them from your proofing gallery after the shoot" : "ask for it after the shoot"}.</p>`).join("")}
               </div>
               <div id="bookExtrasWrap" class="bk-extras">
                 ${bkoptGet().addons.some((a) => !a.each) ? `<fieldset class="bk-addons" id="bookAddons">
                   <legend>Add to your package <span class="tm-opt">optional</span></legend>
                   ${bkoptGet().addons.filter((a) => !a.each).map((a) => `<label class="check-line bk-addon"><input type="checkbox" id="b_addon_${esc(a.id)}" value="${esc(a.id)}" /><span>${esc(a.label)}</span><strong>+₹${a.price.toLocaleString("en-IN")}</strong></label>`).join("")}
                 </fieldset>` : ""}
                 <label class="field"><span>Something else you need delivered? <span class="field-opt">(optional)</span></span>
                   <textarea id="b_other_deliverables" rows="2" maxlength="400" placeholder="For example a short reel, prints, or faster delivery. The studio quotes anything extra by email before it is billed."></textarea>
                 </label>
               </div>

               <div class="field-row" style="margin-top: 10px;">
                 <label class="field" id="b_discount_field" style="grid-column: 1 / -1;">
                   <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                     <span style="font-weight: 700; color: var(--ink);">Promo code (optional)</span>
                     <span id="discountCodeStatus" style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; display: none;"></span>
                   </div>
                   <div style="display: flex; gap: 8px;">
                     <input id="b_discount_code" type="text" aria-label="Promo code" autocomplete="off" placeholder="Enter Promo Code" style="text-transform: uppercase; font-family: var(--mono-font); font-weight: 700; flex: 1; padding: 10px; border: 1px solid var(--line); border-radius: 6px;" />
                     <button type="button" id="btnApplyDiscountCode" style="background: var(--accent); color: #ffffff; border: none; padding: 0 18px; border-radius: 6px; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; cursor: pointer; white-space: nowrap;">Apply Code</button>
                   </div>
                 </label>
               </div>
               <div id="discountSavingsBadge" style="display: none; margin-top: 6px; font-family: var(--mono-font); font-size: var(--font-xs); color: #059669; font-weight: 700;"></div>

`;
    const quoteBlock = `
               <!-- Starts HIDDEN and is shown only once updateFields has
                    confirmed a price actually applies (it runs unconditionally
                    when the form is wired, so a paying client still sees it).
                    Defaulting to visible meant every failure mode — a throw
                    earlier in updateFields, a lookup returning null, a
                    re-render — showed a package rate and payment milestones to
                    someone invited to shoot for free. Wrong in the expensive
                    direction; hidden-by-default fails the safe way. -->
               <div id="finalPriceSummaryBox" style="display: none; background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 14px; padding: 18px 20px; margin-top: 18px; margin-bottom: 28px; box-shadow: var(--shadow-sm);">
                  <div style="font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
                    <span>Your quote</span>
                    <span id="calcDiscountTag" style="font-size: var(--font-xs); color: #059669; background: rgba(5,150,105,0.2); padding: 3px 10px; border-radius: 12px; font-weight: 700; display: none;"></span>
                  </div>
                  <!-- Itemised as a stacked list rather than one wrapping row:
                       every charge gets its own line, and the total sits at the
                       foot where a quote is read from. Add-on lines appear only
                       when they apply. -->
                  <div style="font-family: var(--mono-font); font-size: var(--font-sm); border-bottom: 1px solid var(--line); padding-bottom: 12px; margin-bottom: 12px;">
                    <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 5px 0;">
                      <span id="summaryPackageLabel" style="color: var(--ink-soft);">Package Base Rate</span>
                      <span id="summaryOriginalPrice" style="font-weight: 700; color: var(--ink); white-space: nowrap;">₹${getAdminPackages()[0].price.toLocaleString('en-IN')}</span>
                    </div>
                    <!-- A different length of session and any extra deliverables ticked, one line each (filled by updateFields). -->
                    <div id="summaryExtras"></div>
                    <div id="summaryHomeStudioWrap" style="display: none; justify-content: space-between; align-items: baseline; gap: 12px; padding: 5px 0;">
                      <span style="color: var(--ink-soft);"><span id="summaryHomeStudioLabel">${esc(studioText("Home Studio Rental (Sector 46, Noida)"))}</span></span>
                      <span id="summaryHomeStudioAmount" style="font-weight: 700; color: var(--ink); white-space: nowrap;">+₹0</span>
                    </div>
                    <!-- A test shoot longer than the hours included (studio only). -->
                    <div id="summaryExtraHoursWrap" style="display: none; justify-content: space-between; align-items: baseline; gap: 12px; padding: 5px 0;">
                      <span id="summaryExtraHoursLabel" style="color: var(--ink-soft);">Extra hours</span>
                      <span id="summaryExtraHoursAmount" style="font-weight: 700; color: var(--ink); white-space: nowrap;">+₹0</span>
                    </div>
                    <div id="summaryDiscountWrap" style="display: none; justify-content: space-between; align-items: baseline; gap: 12px; padding: 5px 0;">
                      <span id="summaryDiscountLabel" style="color: #059669; font-weight: 700;">Promo Savings:</span>
                      <span id="summarySavingsAmount" style="font-weight: 700; color: #059669; white-space: nowrap;">-₹0</span>
                    </div>
                    <!-- Only when more than one saving stacks up. A waived
                         rental is worth more than the discount that carried it,
                         and adding them up is the only place the client (and
                         the studio's own record) sees what the booking was
                         really worth. -->
                    <div id="summaryTotalSavingsWrap" style="display: none; justify-content: space-between; align-items: baseline; gap: 12px; padding: 8px 0 2px; margin-top: 6px; border-top: 1px solid rgba(5,150,105,0.3);">
                      <span style="color: #059669; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; font-size: var(--font-xs);">Total savings</span>
                      <span id="summaryTotalSavingsAmount" style="font-weight: 800; color: #059669; white-space: nowrap; font-family: var(--mono-font);">₹0</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 10px 0 2px; margin-top: 8px; border-top: 1px solid var(--line-2);">
                      <span style="color: var(--ink); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; font-size: var(--font-xs);">Total payable</span>
                      <span id="summaryFinalAmount" style="font-size: var(--font-md); font-weight: 800; color: var(--accent-text); font-family: var(--mono-font); white-space: nowrap;">₹${getAdminPackages()[0].price.toLocaleString('en-IN')} INR</span>
                    </div>
                    <!-- What the package includes sits UNDER the total, not
                         inside that row: as a third flex child beside "Total
                         payable" and the amount it was squeezed into a ~75px
                         column eleven lines tall, and its widest word set a
                         minimum width that made the whole booking page wider
                         than any phone screen (Sep 2026 audit). -->
                    <div id="summaryIncluded" class="quote-included" hidden></div>
                    <!-- Only when the client has handed studio+lighting booking
                         over to the photographer: the actual venue and lighting
                         cost is not known yet, so the total above will change
                         once those are booked and billed at actuals. Hidden the
                         rest of the time so it never implies a change that
                         isn't coming. -->
                    <div id="summaryArrangerNote" style="display: none; margin-top: 8px; padding: 8px 10px; background: rgba(217,119,6,0.12); border: 1px solid rgba(217,119,6,0.35); border-radius: 6px; font-size: var(--font-xs); color: #d97706; font-family: inherit;">Since the photographer is arranging the studio &amp; lighting, this total does not yet include the venue and equipment. They are quoted in advance once the venue is confirmed and are payable in full together with your 50% advance.</div>
                  </div>
                  <!-- Milestone Itemized Breakdown. Reads the studio's global
                       2-step (50/50) or 3-step (50/30/20) setting — the same
                       switch that drives the flowchart below — so the live
                       numbers the client sees always match the milestones the
                       contract they are about to sign describes. -->
                  <div id="summaryMilestoneBreakdown" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; font-size: var(--font-xs);">
                    <div style="background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;">
                      <span id="summaryAdvanceLabel" style="color: var(--ink-soft); display: block; font-size: var(--font-xs); text-transform: uppercase;">Step 1 · 50% Advance Retainer (Before Shoot Day)</span>
                      <strong id="summaryAdvanceAmount" style="color: var(--accent-text); font-size: var(--font-sm); font-family: var(--mono-font);">₹${Math.round(getAdminPackages()[0].price / 2).toLocaleString('en-IN')} INR</strong>
                      <small class="bk-move">Moves to a new date if you reschedule at least 24 hours ahead.</small>
                    </div>
                    <div style="background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;">
                      <span id="summaryStep2Label" style="color: var(--ink-soft); display: block; font-size: var(--font-xs); text-transform: uppercase;">Step 2 · 50% Wrap Balance (Prior to Deliverables)</span>
                      <strong id="summaryBalanceAmount" style="color: #059669; font-size: var(--font-sm); font-family: var(--mono-font);">₹${(getAdminPackages()[0].price - Math.round(getAdminPackages()[0].price / 2)).toLocaleString('en-IN')} INR</strong>
                    </div>
                    <div id="summaryStep3Wrap" style="display: none; background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;">
                      <span id="summaryStep3Label" style="color: var(--ink-soft); display: block; font-size: var(--font-xs); text-transform: uppercase;">Step 3 · 20% Final Deliverables</span>
                      <strong id="summaryStep3Amount" style="color: var(--warn-text); font-size: var(--font-sm); font-family: var(--mono-font);">₹0</strong>
                    </div>
                    <div id="summaryStep4Wrap" style="display: none; background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px;">
                      <span id="summaryStep4Label" style="color: var(--ink-soft); display: block; font-size: var(--font-xs); text-transform: uppercase;">Step 4 · 10% After Delivery of the Clicks</span>
                      <strong id="summaryStep4Amount" style="color: var(--warn-text); font-size: var(--font-sm); font-family: var(--mono-font);">₹0</strong>
                    </div>
                  </div>
                  <!-- Collaboration bookings carry no package fee, so the only
                       amount owed is the studio rental. It reserves the space,
                       so it is due in full up front rather than split in two —
                       the 50/50 grid above is hidden for these. -->
                  <div id="summaryNothingToPay" style="display: none; background: rgba(5,150,105,0.12); border: 1px solid rgba(5,150,105,0.35); border-radius: 6px; padding: 8px 12px; font-size: var(--font-xs); color: #2F6B4F; line-height: 1.5;">
                    <strong>Nothing to pay for this collaboration.</strong> The studio is covering the venue for this session — the figure above is what it would otherwise have cost.
                  </div>
                  <div id="summaryReservationCard" style="display: none; background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; font-size: var(--font-xs);">
                    <span style="color: var(--ink-soft); display: block; font-size: var(--font-xs); text-transform: uppercase;">${esc(studioText("Home studio rental · paid in full up front"))}</span>
                    <strong id="summaryReservationAmount" style="color: var(--accent-text); font-size: var(--font-sm); font-family: var(--mono-font);">₹0</strong>
                    <span style="color: var(--ink-soft); display: block; margin-top: 4px; line-height: 1.5;">Payable <strong style="color: var(--ink);">in full</strong> before the shoot day to reserve the home studio. Moves to a new date if you reschedule at least 24 hours ahead; otherwise it is kept.</span>
                  </div>
                </div>

`;
    const policiesBlock = `
               <div class="book-policies" style="background: var(--bone); border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: 10px; padding: 16px 18px; margin-bottom: 20px;">
                 <div class="bk-terms-h" id="bookPoliciesToggle">Studio policies &amp; terms</div>
                 <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 6px; line-height: 1.4;">Still photography only · studio rental quoted separately · travel beyond 20 km (10 km for test shoots) at actuals · full gallery buyout available</div>
                 <div id="bookPoliciesDetail" style="margin-top: 12px;">
                 <ul style="list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px;">
                   <li style="display: flex; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);">
                      <span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">📷</span>
                      <span><strong style="color: var(--ink);">Still Photography Specialisation:</strong> Rates &amp; studio packages are <strong style="color: var(--ink);">strictly dedicated to Still Photography creation</strong>. Video / Reels coverage is excluded from standard packages. Clients may hire an external videographer or request studio assistance to source a freelance videographer for the session.</span>
                    </li>
<li style="display: flex; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);">
                     <span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">🏢</span>
                     <span id="policyStudioRental"><strong style="color: var(--ink);">Studio Rental:</strong> Package rates cover photography creation, light design &amp; master retouched deliverables. If a dedicated indoor studio venue/space is required, applicable studio rental fees are <strong style="color: var(--ink);">quoted separately in advance</strong>, or the client may directly book their preferred studio space for the production.</span>
                   </li>
                   <li style="display: flex; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);">
                     <span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">🚗</span>
                     <span id="policyTravel"><strong style="color: var(--ink);">Travel &amp; Accommodation:</strong> Shoots requiring travel beyond <strong style="color: var(--ink);">20 km</strong> from the studio base (${esc(getStudio().area)}) incur paid travel and, where an overnight stay is needed, accommodation — billed <strong style="color: var(--ink);">at actuals (at cost)</strong>.</span>
                   </li>
                   <li style="display: flex; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);">
                     <span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">📸</span>
                     <span><strong style="color: var(--ink);">Full Unedited Gallery Buyout:</strong> Packages include a proofing gallery to select contracted retouches. If the client requests the complete full unedited image gallery or additional retouched master clicks beyond the package limit, extra gallery buyout charges apply.</span>
                   </li>
                   <li id="policyLateArrival" style="display: none; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);"><span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">⏰</span><span id="policyLateArrivalText"></span></li>
                   <li style="display: flex; gap: 10px; align-items: flex-start; font-size: var(--font-xs); line-height: 1.55; color: var(--ink-soft);">
                     <span aria-hidden="true" style="flex: 0 0 20px; font-size: var(--font-sm); line-height: 1.4;">🔒</span>
                     <span><strong style="color: var(--ink);">Camera &amp; Media Protection:</strong> Please don't handle the studio's equipment or delete anything from its cameras or cards. RAW files and raw video footage aren't shared, unless we both confirm it by email with the charges and usage rights.</span>
                   </li>
                 </ul>
                 </div>
               </div>

`;
    const briefFieldset = `
             <fieldset id="bookBriefFs" class="bk-step">
               <legend class="bk-legend">The brief</legend>
               <div class="bk-step-head" aria-hidden="true"><h2>The brief</h2><small>optional</small></div>
                <div class="field" style="display: flex; flex-direction: column; gap: 4px;">
                  <span>Moodboard, references or brief — as links</span>
                  <span class="field-hint">Put files in a shared Google Drive or Dropbox folder, or a Pinterest board, and paste the link. Files can’t be sent through this form.</span>
                  <div id="b_links_container">
                    <div class="link-input-row">
                      <input class="b_moodboard_input" type="url" aria-label="Moodboard link" placeholder="Pinterest board, Dropbox, or Google Drive URL" />
                    </div>
                  </div>
                  <button type="button" id="b_add_link_btn" style="background:none; border:1px dashed var(--line); padding:6px 12px; border-radius:6px; font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; cursor:pointer; color:var(--ink-soft); align-self:flex-start; margin-top:4px;">+ Add another reference link</button>
                </div>


                <label class="field"><span>Project Concept &amp; Detailed Brief</span><textarea id="b_concept" rows="4" maxlength="3000" placeholder="Describe the mood, location style, styling ideas, and deliverables you have in mind..."></textarea></label>
              </fieldset>

`;
    const paymentBlock = `
              <!-- Payment Terms & Milestone Flowchart -->
              <fieldset id="paymentTermsFieldset" style="border: 1px solid var(--line); border-radius: 12px; padding: 24px; background: var(--paper); margin-top: 24px;">
                <legend style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent-text); padding: 0 10px;">Payment terms &amp; milestones</legend>
                
                <div style="margin-bottom: 18px;">
                  <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">To reserve studio dates and ensure smooth delivery, studio productions follow structured milestone payments as detailed below:</p>
                </div>

                <!-- Flowchart 2-Step (Default) -->
                <div id="flowchart2Step" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;">
                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 18px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); text-transform: uppercase; margin-bottom: 6px;">STEP 1 · 50% ADVANCE RETAINER</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">Before the shoot day</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid before the shoot day to hold the date. <strong>Moves to a new date if you reschedule at least 24 hours ahead; otherwise it is kept.</strong></p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 18px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--ok-text); text-transform: uppercase; margin-bottom: 6px;">STEP 2 · 50% FINAL BALANCE</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">After the shoot · before any file is delivered</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid after the shoot, before the final files are sent.</p>
                  </div>
                </div>

                <!-- Flowchart 3-Step (3-Tier Milestone) -->
                <div id="flowchart3Step" style="display: none; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px;">
                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); text-transform: uppercase; margin-bottom: 6px;">STEP 1 · 50% ADVANCE RETAINER</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">Before the shoot day</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid before the shoot day to hold the date and the crew. <strong>Moves to a new date if you reschedule at least 24 hours ahead; otherwise it is kept.</strong></p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--warn-text); text-transform: uppercase; margin-bottom: 6px;">STEP 2 · 30% REVIEW MILESTONE</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">After the shoot · proofing gallery</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid after shoot wrap, before receiving the proofing gallery to select retouches. <strong style="color: var(--danger-text);">(Non-refundable)</strong></p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--ok-text); text-transform: uppercase; margin-bottom: 6px;">STEP 3 · 20% FINAL DELIVERABLES</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">Before any file is delivered</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid upon final approval, prior to receiving any downloadable or high-resolution retouched master file.</p>
                  </div>
                </div>
                <!-- Flowchart 4-Step (4-Tier Milestone: the last 20% split into two 10% legs) -->
                <div id="flowchart4Step" style="display: none; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px;">
                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); text-transform: uppercase; margin-bottom: 6px;">STEP 1 · 50% ADVANCE RETAINER</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">Before the shoot day</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid before the shoot day to hold the date and the crew. <strong>Moves to a new date if you reschedule at least 24 hours ahead; otherwise it is kept.</strong></p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--warn-text); text-transform: uppercase; margin-bottom: 6px;">STEP 2 · 30% REVIEW MILESTONE</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">After the shoot · proofing gallery</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid after shoot wrap, before receiving the proofing gallery to select retouches. <strong style="color: var(--danger-text);">(Non-refundable)</strong></p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--ok-text); text-transform: uppercase; margin-bottom: 6px;">STEP 3 · 10% ON FINALISING THE CLICKS</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">Once the selection of clicks is finalised</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid once the final selection of clicks from the proofing gallery is confirmed.</p>
                  </div>

                  <div style="background: var(--bone); border: 1px solid var(--line); border-radius: 10px; padding: 16px; position: relative;">
                    <div style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--ok-text); text-transform: uppercase; margin-bottom: 6px;">STEP 4 · 10% AFTER DELIVERY</div>
                    <p style="margin: 0 0 6px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">After the retouched clicks are delivered</p>
                    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0; line-height: 1.5;">Paid after the retouched master files have been delivered.</p>
                  </div>
                </div>
              </fieldset>
 
`;
    const termsModalBlock = `
             <!-- TFP Liability Release Terms Modal -->
             <div id="termsModal" class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="termsModalTitle" style="display: none; position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.6); backdrop-filter: blur(8px); align-items: center; justify-content: center; padding: 20px;">
               <div class="modal-content" style="background: var(--paper); border: 1px solid var(--line); border-radius: 12px; max-width: 680px; width: 100%; max-height: 85vh; display: flex; flex-direction: column; box-shadow: 0 20px 40px rgba(0,0,0,0.15); overflow: hidden; animation: modalFadeIn 0.3s ease;">
                 <div style="padding: 20px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; background: var(--bone);">
                   <h3 id="termsModalTitle" style="margin: 0; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink);">Studio Production &amp; Liability Release</h3>
                   <span id="termsModalTag" style="font-family: var(--mono-font); font-size: var(--font-xs); background: var(--accent); padding: 4px 8px; border-radius: 4px; color: #fff; font-weight: 700;">CONTRACT (ACTIVE)</span>
                 </div>
                 <div id="termsScrollArea" tabindex="0" style="padding: 24px; overflow-y: auto; font-size: var(--font-sm); line-height: 1.6; color: var(--ink); display: flex; flex-direction: column; gap: 20px; text-align: left;">
                   <p id="termsModalSubtitle" style="margin: 0; font-family: var(--mono-font); font-size: var(--font-xs); color: var(--accent-text); text-transform: uppercase; letter-spacing: 0.05em;">TFP Collaboration, Model Release &amp; Digital Consent Terms</p>
                   
                   <div id="termsIntroGrid" style="background: var(--bone); border: 1px solid var(--line); border-radius: 6px; padding: 14px; font-size: var(--font-xs); display: grid; grid-template-columns: 1fr 1fr; gap: 10px 20px;">
                     <div><strong>Studio:</strong> Prateek Saxena (nerdyphotographer.in), <span id="termsStudioArea">${esc(getStudio().area)}</span></div>
                     <div><strong id="termsPartnerLabel">Model:</strong> <span id="terms_partner_name">[Your Name]</span></div>
                     <div><strong>Business Handle:</strong> @nerdyphotographer.in</div>
                     <div><strong>Agreement:</strong> by the tick-box below, recorded in your confirmation email</div>
                     <div><strong>Production Status:</strong> <span id="termsProductionStatus">Test shoot (collaboration)</span></div>
                     <div><strong>Location:</strong> <span id="termsLocation">Studio Production Space</span></div>
                     <div id="termsHoursWrap" style="grid-column: 1 / -1;" hidden><strong>Session length:</strong> <span id="termsHours"></span></div>
                     <div id="termsEachWrap" style="grid-column: 1 / -1;" hidden><strong>After the shoot, if you ask:</strong> <span id="termsEach"></span></div>
                   </div>
 
                   <!-- The clauses. Filled by openTermsModal from the contract
                        that window.ACTIVE_CONTRACTS points at, so what a client
                        reads here is the document they are signed onto. This
                        used to be sixty lines of hand-written HTML that fell
                        three versions behind without anyone noticing. -->
                   <div id="termsBody" style="display: flex; flex-direction: column; gap: 18px;"></div>

                   <!-- The contract a page at a time (the owner, Sep 29 2026:
                        "page 1 page 2 rather than 1 big"); see showTermsPage. -->
                   <div id="termsPager" class="ct-pager" hidden>
                     <button type="button" class="btn btn-ghost" id="termsPrevBtn">← Previous page</button>
                     <span id="termsPageNo" class="ct-pager-no" aria-live="polite"></span>
                     <button type="button" class="btn btn-dark" id="termsNextBtn">Next page →</button>
                   </div>

                   <!-- Checkbox Agreement Block -->
                   <div id="termsAgreeBlock" style="margin-top: 15px; border-top: 1px dashed var(--line); padding-top: 15px;">
                     <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; background: var(--bone); border: 1.5px solid var(--accent); border-radius: 8px; padding: 14px;">
                       <input type="checkbox" id="termsAgreeCheckbox" style="width: 20px; height: 20px; margin-top: 2px; accent-color: var(--accent-text); cursor: pointer;" />
                       <span style="font-size: var(--font-xs); color: var(--ink); line-height: 1.5; font-weight: 600;">
                         I have read, understood, and agree to the <strong id="termsAgreeVersionLabel">Studio Terms &amp; Conditions</strong>, including permission for the studio to show the photographs in its portfolio.
                       </span>
                     </label>
                   </div>
                 </div>
                  <div style="padding: 16px 20px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 10px; background: var(--bone);">
                    <div id="customContractOptionWrap" style="display: none; background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 12px; text-align: left;">
                      <label style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft); display: block;">Specify Your Custom Contract / Agency MSA Details (Optional):
                        <input type="text" id="customContractNotesInput" aria-label="Custom contract notes" placeholder="e.g. Client Agency MSA provided via Email / Custom Brand Terms" style="width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; font-family: inherit; margin-top: 4px;" />
                      </label>
                    </div>
                    <div style="display: flex; gap: 8px; justify-content: space-between; align-items: center; flex-wrap: wrap;">
                      <button type="button" class="btn btn-ghost" id="termsDeclineBtn" style="font-size: var(--font-xs); height: auto; padding: 9px 14px;">✕ Decline</button>
                      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <button type="button" class="btn btn-ghost" id="termsCustomBtn" style="font-size: var(--font-xs); height: auto; padding: 9px 14px; border: 1px solid var(--accent); color: var(--accent-text); font-weight: 700;">📝 Request Custom Contract</button>
                        <button type="button" class="btn btn-dark" id="termsAcceptBtn" style="font-size: var(--font-xs); height: auto; padding: 9px 18px;">✅ Agree &amp; Continue</button>
                      </div>
                    </div>
                  </div>
                 </div>
               </div>

`;
    const gearBlock = `
            <div id="gearProtectionCallout" style="background: rgba(178,34,34,0.05); border: 1px solid rgba(178,34,34,0.3); border-radius: 10px; padding: 18px; margin-bottom: 20px; text-align: left;">
             <div style="display: flex; align-items: center; gap: 8px; font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--danger-text); margin-bottom: 10px;">
               Camera &amp; memory cards (contract clause 5)
             </div>
             <p style="font-size: var(--font-xs); color: var(--ink); margin: 0 0 8px; line-height: 1.5; font-weight: 500;">
               Please don't handle the studio's cameras, cards or tethering, or delete anything from them. The equipment belongs to the studio. RAW files and raw video footage aren't shared, unless we both confirm it by email with the charges and usage rights.
             </p>
             <p style="font-size: var(--font-xs); color: var(--ink); margin: 0; line-height: 1.5; font-weight: 500;">
               The studio makes the final choice of which frames are culled and retouched, within what your package includes.
             </p>
           </div>

           <div id="bookingPolicyOuter" style="background: var(--bone); border: 1px solid var(--line); border-radius: 8px; padding: 14px; margin-bottom: 24px; text-align: left;">
             <!-- #bookingPolicyNotice's innerHTML is fully replaced by
                  updateFields() on load and on every shoot-type change (see
                  the TFP / Commercial branch there) — so the toggle and its
                  state live on this outer wrapper instead, which JS never
                  touches, rather than inside the div JS overwrites. -->
             <div class="bk-terms-h" id="bookingPolicyToggle">Booking &amp; production terms</div>
             <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 6px; line-height: 1.4;">Retainer &amp; cancellation terms, usage licensing, and call-time policy for this booking.</div>
             <div id="bookingPolicyNoticeWrap" style="margin-top: 10px;">
               <div id="bookingPolicyNotice" style="font-size: var(--font-xs); line-height: 1.5; color: var(--ink-soft);">
                  <span style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 6px;">Booking &amp; Collaboration Policy</span>
                  Submission of a booking inquiry or TFP collaboration request does not constitute a confirmed session or a commitment to shoot. All inquiries are subject to schedule availability, creative brief alignment, and final studio review. <strong>Note: If a dedicated studio space is booked for the shoot, applicable studio rental charges will apply.</strong> Collaboration requests (TFP/Test Shoots) are selective and accepted at the sole discretion of the studio. Inquiries that are not explicitly approved by the studio will be considered inactive.
               </div>
             </div>
           </div>

`;
    const sendBlock = `
            <label class="check-line" id="p_paperwork_line" hidden><input type="checkbox" id="p_paperwork" /><span>We issue our own purchase order or contract</span></label>
            <button type="submit" class="btn btn-dark btn-block" id="bookSubmitBtn">Submit Booking Request</button>`;
    const stickyBlock = `
            <!-- Pinned total + submit while the form is on screen; mirrors
                 #summaryFinalAmount / #bookSubmitBtn and just clicks the real
                 button, so validation and the terms flow stay untouched.
                 Shown/hidden by wireBook (fixed, not sticky — see the note on
                 .upload-sticky-bar). -->
            <div class="upload-sticky-bar book-sticky-bar is-hidden" id="bookStickyBar" aria-live="polite">
              <div class="sticky-total" id="bookStickyTotal" style="display: none;"><small>Total payable</small><strong id="bookStickyAmount" style="font-family: var(--mono-font);">—</strong></div>
              <span class="sticky-note" id="bookStickyNote">Ready when you are</span>
              <div class="sticky-actions">
                <button type="button" class="btn btn-dark sticky-publish" id="bookStickySubmit">Submit booking request</button>
              </div>
            </div>
`;
    const privacyBlock = `
            <p style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 15px; text-align: center; line-height: 1.4;">For a package or test shoot you'll see the terms and agree to them before anything is sent. How your details are handled: <a href="/privacy/" data-link style="text-decoration: underline; color: var(--accent-text);">privacy</a>. For test shoots, read our online <a href="#tfp-terms" id="tfpTermsTrigger" style="text-decoration: underline; color: var(--accent-text); font-weight: 600;">Studio Production &amp; Liability Release</a>.</p>`;

    return `${pageTop}
             <fieldset id="bookPackageFs" class="bk-step">
               <legend class="bk-legend" id="bkPackageLegend">Choose a package</legend>
               <div class="bk-step-head" aria-hidden="true"><h2 id="bkPackageTitle">Choose a package</h2></div>
               ${codeBlock}${lockedCard}${packageBlock}
               <p class="bk-still" id="stillOnlyNote">Still photography only · RAW files aren't shared.</p>
             </fieldset>
             <fieldset id="bookShootFs" class="bk-step">
               <legend class="bk-legend" id="bkWhereLegend">Where and when</legend>
               <div class="bk-step-head" aria-hidden="true"><h2 id="bkWhereTitle">Where and when</h2></div>
               ${productionBlock}${venueBlock}${typeRowStart}${typeRowEnd}${timeBlock}
             </fieldset>
             ${briefFieldset}
             ${termsModalBlock}
            </div>
            <div class="book-aside">
              ${figure("standard", picModels, "Your shoot<br />starts here.")}
              ${figure("production", picCampaigns, "Your campaign<br />starts here.")}
              <div class="bk-send">
                ${quoteBlock}
                ${sendBlock}
                ${privacyBlock}
              </div>
              <details class="bk-terms" id="bkTerms">
                <summary><span>Terms, in one place</span><small>Studio policies · payment steps · cameras and memory cards · cancellation · licensing</small></summary>
                ${policiesBlock}${paymentBlock}${gearBlock}
              </details>
            </div>
            ${stickyBlock}
          </form>
        </div>
      </section>
    `;
  }

  /* ============================================================
     §13 · VIEW WIRING — event handlers per view
     ============================================================ */
    /* The booking form's wiring (wireBook) is its own file, fetched when a page with a booking form is shown: 257 KB the other
     pages have no use for (v619). Same pattern as contracts.js, same version as the rest of the site. */
  let bookFormLoad = null;
  function loadBookForm() {
    if (window.WPS_BOOK_FORM) return Promise.resolve(window.WPS_BOOK_FORM);
    if (!bookFormLoad) {
      bookFormLoad = new Promise((resolve, reject) => {
        const t = document.createElement("script");
        const v = (document.querySelector('script[src*="app.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "";
        t.src = `/book-form.js${v ? `?v=${v}` : ""}`;
        t.onload = () => { if (window.WPS_BOOK_FORM) resolve(window.WPS_BOOK_FORM); else { bookFormLoad = null; reject(new Error("book-form.js loaded without WPS_BOOK_FORM")); } };
        t.onerror = () => { bookFormLoad = null; reject(new Error("book-form.js failed to load")); };
        document.head.appendChild(t);
      });
    }
    return bookFormLoad;
  }
  window.loadBookForm = loadBookForm;

  function wireBook() {
    const form = $("#bookingForm");
    if (!form) return;
    /* The form's wiring is in book-form.js (v619) and is fetched now. Until it arrives Send must not do the browser's own
       thing (reload the page with the fields in the address): the wiring takes this holder off as it takes over. */
    const hold = (ev) => ev.preventDefault();
    form.addEventListener("submit", hold);
    loadBookForm().then(() => {
      form.removeEventListener("submit", hold);
      window.WPS_BOOK_FORM({ $, addCalBooking, esc, generateContractNumber, getAdminPackages, getAdminTfpPackage, getCalDateKey, getCalDateStatus, getHomeStudioRate, getPackageScheduleKey, getProductionSchedule, getStudio, HOME_STUDIO_AREA, HOME_STUDIO_NAME, isAdmin, isStudioVenue, loadContracts, PACKAGE_SCHEDULES, prefersReduced, pricesArePublished, saveLocalContractAudit, setContractEmailStatus, splitPackageMilestones, studioLabel, studioText, testShootFullMessage, testShootMonthKey, testShootSpots, testShootSpotsLine, toast, toggleCalDateBlock });
    }).catch(() => { toast("The booking form didn't finish loading. Reload the page and try again."); });
  }

  // One share affordance for both card layouts. Prefers the OS share sheet,
  // because this is mostly pressed on a phone to send a model their own
  // card over WhatsApp, and falls back to the clipboard and then to a
  // prompt — clipboard access needs a secure context and can be refused,
  // and the old handler's only answer to that was "Failed to copy link".
  function wireShareButton(btn, album) {
    if (!btn || !album) return;
    // Start the "is the album's own page live?" check as soon as a finger or
    // pointer heads for the button, so the answer is in hand by the click.
    // A model card has a page of its own, an album has its album page; either
    // previews with that subject's name and face where a /share/ link shows
    // the same generic card for everything.
    const own = modelPathFor(album) || albumPathFor(album);
    const warm = () => { albumPageIsLive(own); };
    if (own) {
      btn.addEventListener("pointerenter", warm, { once: true });
      btn.addEventListener("touchstart", warm, { once: true, passive: true });
      btn.addEventListener("focus", warm, { once: true });
    }
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      let url = shareUrlFor(album);
      if (own) {
        // Capped: the share sheet must open while the tap still counts as one.
        const live = await Promise.race([albumPageIsLive(own), new Promise((r) => setTimeout(() => r(false), 1200))]);
        if (live) url = modelPathFor(album) ? `${window.location.origin}${own}` : albumShareUrlFor(album);
      }
      const title = getTalentCleanName(album.isCompCard ? album.talent : (album.title || "Album"));
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch (err) {
          // AbortError means the sheet opened and was dismissed on purpose;
          // anything else means it never opened, so fall through.
          if (err && err.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        toast("Link copied to clipboard");
      } catch {
        prompt("Copy this album link:", url);
      }
    });
  }

  // Full-bleed work blocks (Albums, Categories, the Comp Cards blocks): open the
  // lightbox, share, and the admin edit / hide / delete buttons. `root` is the
  // view, or the slot on the model portfolio service page the blocks are painted into.
  function wireWorkBlocks(root) {
    root.querySelectorAll(".work-block").forEach((block) => {
      const s = CURRENT_VIEW_SHOOTS.find((x) => x.id === block.dataset.shoot) || SHOOTS.find((x) => x.id === block.dataset.shoot);
      if (!s) return;
      // The viewer shows what the card shows: every photo tagged to the model.
      // buildCompCardDisplayList already decided which photos belong to this
      // card, and re-filtering them here by Usage is what used to hide a
      // model's portfolio-only work behind the comp-card page (and vice versa).
      const list = s.photos.map((p) => ({ ...p, shoot: s }));
      const open = () => openLb(list, 0);
      if (s.isCompCard) {
        block.querySelectorAll(".comp-card-thumb").forEach(thumb => {
          thumb.addEventListener("click", () => {
            const idx = parseInt(thumb.dataset.index, 10) || 0;
            openLb(list, idx);
          });
        });
      } else {
        block.querySelector(".work-media")?.addEventListener("click", open);
      }
      block.querySelector(".work-open")?.addEventListener("click", open);
      wireShareButton(block.querySelector(".work-share"), s);
      
      // edit buttons click handler
      block.querySelectorAll(".work-edit").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const targetId = btn.dataset.id || s.id;
          history.pushState(null, "", `/upload?edit=${targetId}`);
          render();
        });
      });

      // The "Hide Card" button that sat here was removed (v442): it said the
      // card was hidden, but only changed this page in memory and wrote a
      // storage key nothing reads, so the card stayed public. Hiding a model's
      // card is the "Show on Comp cards" switch in Upload (Edit details),
      // which saves and publishes.

      // delete button click handler
      block.querySelector(".work-delete")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (confirm(deleteAlbumQuestion(s.title))) {
          await delShoot(s.id);
          await loadShoots();
          toast(`Deleted "${s.title}".`);
          render(); // re-render view
          await publishToLiveSite(SHOOTS, { deletedIds: [s.id] });
        }
      });

      // view diagram button click handler
      block.querySelectorAll(".view-diagram-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const wrap = block.querySelector(".diagram-img-wrap");
          if (wrap) {
            const visible = wrap.style.display === "block";
            wrap.style.display = visible ? "none" : "block";
            btn.textContent = visible ? "View Lighting Diagram" : "Hide Lighting Diagram";
          }
        });
      });
    });
  }

  // Page numbers under a list: ← 1 2 3 →. Items stay in the DOM and only the
  // current page's are visible, so their wiring binds once. setItems() pages a
  // filtered subset instead (the A–Z bar, the client filter buttons) and hides
  // everything outside it. With a single page there is no bar.
  function makePager(list, per, items) {
    const every = items;
    let shown = items, current = 1;
    const nav = document.createElement("nav");
    nav.className = "pager";
    nav.setAttribute("aria-label", "Pages");
    list.insertAdjacentElement("afterend", nav);
    const show = (n, scroll) => {
      const pages = Math.max(1, Math.ceil(shown.length / per));
      current = Math.min(Math.max(1, n), pages);
      shown.forEach((el, i) => {
        const on = Math.floor(i / per) + 1 === current;
        el.hidden = !on;
        if (on) el.classList.add("in");
      });
      nav.hidden = pages < 2;
      nav.innerHTML = pages < 2 ? "" : `
          <button type="button" class="pager-arrow" data-go="${current - 1}" ${current === 1 ? "disabled" : ""} aria-label="Previous page">←</button>
          ${Array.from({ length: pages }, (_, i) => `<button type="button" data-go="${i + 1}" ${i + 1 === current ? 'aria-current="page"' : ""}>${i + 1}</button>`).join("")}
          <button type="button" class="pager-arrow" data-go="${current + 1}" ${current === pages ? "disabled" : ""} aria-label="Next page">→</button>`;
      if (scroll) {
        const top = list.getBoundingClientRect().top + window.scrollY - 110;
        window.scrollTo({ top, behavior: "smooth" });
      }
    };
    nav.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-go]");
      if (!btn || btn.disabled) return;
      show(parseInt(btn.dataset.go, 10), true);
    });
    show(1, false);
    return {
      setItems(subset) {
        every.forEach((el) => { if (!subset.includes(el)) el.hidden = true; });
        shown = subset;
        show(1, false);
      }
    };
  }

  // The A–Z bar above a model list. With a pager, the letter pages its matches.
  function wireAlphaFilter(root, pager) {
    const alphaBtns = root.querySelectorAll(".alpha-btn");
    if (alphaBtns.length) {
      alphaBtns.forEach(btn => {
        btn.addEventListener("click", () => {
          alphaBtns.forEach(b => { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); });
          btn.classList.add("active");
          btn.setAttribute("aria-pressed", "true");
          
          const filterVal = btn.dataset.alpha;
          const blocks = root.querySelectorAll(".work-block");
          if (pager) {
            pager.setItems([...blocks].filter((block) => filterVal === "ALL" || getTalentCleanName(block.dataset.talent || "").trim().charAt(0).toUpperCase() === filterVal));
            return;
          }
          blocks.forEach(block => {
            const talent = getTalentCleanName(block.dataset.talent || "");
            const firstChar = talent.trim().charAt(0).toUpperCase();
            if (filterVal === "ALL" || firstChar === filterVal) {
              block.style.display = "";
            } else {
              block.style.display = "none";
            }
          });
        });
      });
    }
  }
  const alphaFilterBarHtml = (list) => `
        <div class="alpha-filter-bar container reveal">
          <button class="alpha-btn active" data-alpha="ALL" aria-pressed="true">ALL</button>
          ${"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(char => {
            const hasMatches = list.some(s => getTalentCleanName(s.talent).trim().charAt(0).toUpperCase() === char);
            return `<button class="alpha-btn" data-alpha="${char}" aria-pressed="false"${!hasMatches ? " disabled" : ""} aria-label="Models whose name starts with ${char}">${char}</button>`;
          }).join("")}
        </div>
      `;

  // The model portfolio service page shows the Comp Cards page's blocks — same
  // list, same rules, same A–Z bar — in the slot the deploy leaves for them.
  // The plain album cards the deploy writes there stay as what crawlers and
  // visitors without JavaScript read. Runs on every paint of a static page, so
  // a data refresh repaints the cards too.
  function paintServiceCompCards() {
    const slot = view.querySelector("[data-comp-cards]");
    if (!slot) return;
    const list = buildCompCardDisplayList(cardShoots().filter((s) => qualifiesAsCompCard(s)), "type", "Comp Cards", compCardContext());
    if (!list.length) return;
    const firstPaint = !slot.dataset.painted;
    CURRENT_VIEW_SHOOTS = list;
    slot.innerHTML = `${alphaFilterBarHtml(list)}<div class="work-list">${list.map(fullBleedBlock).join("")}</div>`;
    slot.dataset.painted = "1";
    const section = slot.closest("section");
    const eyebrow = section && section.querySelector(".section-head .eyebrow");
    if (eyebrow) eyebrow.textContent = `The work · ${list.length} model${list.length === 1 ? "" : "s"}`;
    wireWorkBlocks(slot);
    const cardList = slot.querySelector(".work-list");
    wireAlphaFilter(slot, makePager(cardList, 5, [...cardList.querySelectorAll(".work-block")]));
    // Arrived from an old Comp Cards link: land on the cards, not the page top.
    if (firstPaint && location.hash === "#comp-cards" && section) {
      const header = document.querySelector(".site-header");
      window.scrollTo({ top: Math.max(0, section.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0)), behavior: "auto" });
    }
  }

  // "Judge it by the pictures" on the What I shoot pages, a page at a time: 12
  // photos, in a fresh random order on each visit so the same frames don't
  // always lead, or 5 albums. (The comp cards are paged where they are painted.)
  // Runs on every paint of a static page; a list already paged is left alone,
  // so a data refresh neither reshuffles nor resets what is on screen. The HTML
  // itself keeps the deploy's order and every item, for crawlers.
  function pageServiceWork() {
    view.querySelectorAll(".svc-photos:not([data-paged])").forEach((grid) => {
      grid.dataset.paged = "1";
      const tiles = shuffleArray([...grid.querySelectorAll(".svc-photo")]);
      tiles.forEach((tile) => grid.appendChild(tile));
      makePager(grid, 12, tiles);
    });
    view.querySelectorAll(".svc-cards:not([data-paged])").forEach((cards) => {
      cards.dataset.paged = "1";
      cards._pager = makePager(cards, 5, [...cards.querySelectorAll(".pr-card")]);
    });
  }

  function wireView(key) {
    if (key === "testimonials") wireTestimonials();
    if (key === "") wireTestimonialForm();   // the short form on the home page
    if (key === "portfolio-book") {
      const root = view.querySelector("#studioBookRoot");
      // The builder borrows the book's storage and limits from admin.js, so
      // that has to be in hand first — without it the builder would quietly
      // make empty books instead of failing.
      const startBuilder = window.WPS_ADMIN?.loadBookBuilder;
      if (root && startBuilder) startBuilder()
        .then((SB) => { if (root.isConnected) SB.mount(root); })
        .catch((err) => { root.innerHTML = `<p class="pp-error">The builder could not load (${esc(err.message)}). Use “Load fresh version” and try again.</p>`; });
      else if (root) root.innerHTML = `<p class="pp-error">The studio screens have not loaded. Use “Load fresh version” and try again.</p>`;
    }
    // Inline live-page editing (Admin mode): edit title/desc/season/location in
    // place; save to IndexedDB on blur/Enter and sync to the repo.
    view.querySelectorAll(".inline-edit").forEach((el) => {
      const original = () => el.dataset.original ?? (el.dataset.original = el.textContent);
      original();
      el.addEventListener("focus", () => { if (el.textContent.trim() === "Add a description…" || el.textContent.trim() === "—") el.textContent = ""; });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); el.blur(); }
        if (e.key === "Escape") { el.textContent = el.dataset.original || ""; el.blur(); }
      });
      el.addEventListener("blur", async () => {
        const id = el.dataset.shoot, field = el.dataset.field;
        let value = el.textContent.replace(/\s+/g, " ").trim();
        const s = SHOOTS.find((x) => x.id === id);
        if (!s) return;
        if (value === (el.dataset.original || "").trim()) return; // unchanged
        if (!value && (field === "season" || field === "location")) value = "—";
        s[field] = value;
        s.updatedAt = Date.now();
        markUnpublished("albums");
        el.dataset.original = el.textContent;
        try {
          await putShoot(s);
          await loadShoots();
          toast(`Updated ${field}.`);
          publishToLiveSite(SHOOTS);
        } catch (err) {
          console.error("Inline edit save failed:", err);
          toast("Couldn't save that change.");
        }
      });
    });

    // Album page: every frame opens the lightbox at that frame.
    view.querySelectorAll(".album-page-grid").forEach((grid) => {
      const s = SHOOTS.find((x) => x.id === grid.dataset.shoot);
      if (!s) return;
      const list = s.photos.map((p) => ({ ...p, shoot: s }));
      grid.querySelectorAll(".album-page-photo").forEach((btn) => {
        btn.addEventListener("click", () => openLb(list, parseInt(btn.dataset.index, 10) || 0));
      });
      wireShareButton(view.querySelector(".album-page-actions .work-share"), s);
    });

    // noth.in full-bleed work cards → open the shoot in the lightbox.
    // Page numbers under any card list that asks for them (data-paginate="N").
    view.querySelectorAll("[data-paginate]").forEach((list) => {
      const per = Math.max(1, parseInt(list.dataset.paginate, 10) || 6);
      makePager(list, per, Array.from(list.children).filter(el => el.classList.contains("noth-work")));
    });
    view.querySelectorAll(".noth-work").forEach((card) => {
      const s = CURRENT_VIEW_SHOOTS.find((x) => x.id === card.dataset.shoot) || SHOOTS.find((x) => x.id === card.dataset.shoot);
      if (!s) return;
      // As above: the card's own photos, unfiltered.
      const list = s.photos.map((p) => ({ ...p, shoot: s }));
      const media = card.querySelector(".noth-work-media");
      const cta = card.querySelector(".noth-work-cta");
      const open = () => openLb(list, 0);
      media?.addEventListener("click", open);
      cta?.addEventListener("click", open);

      wireShareButton(card.querySelector(".work-share"), s);

      // Wire admin edit & delete buttons
      card.querySelectorAll(".work-edit").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          history.pushState(null, "", `/upload?edit=${s.id}`);
          render();
        });
      });
      card.querySelector(".work-delete")?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (confirm(deleteAlbumQuestion(s.title || s.talent))) {
          await delShoot(s.id);
          await loadShoots();
          toast(`Deleted "${s.title || s.talent}".`);
          render();
          await publishToLiveSite(SHOOTS, { deletedIds: [s.id] });
        }
      });

      // Dynamic padding: if the cover's orientation clashes with the 16:9 frame,
      // contain the image (show it whole) over a blurred fill instead of cropping.
      const img = media?.querySelector("img");
      if (img) {
        const evaluateFit = () => {
          const nw = img.naturalWidth, nh = img.naturalHeight;
          if (!nw || !nh) return;
          const imgRatio = nw / nh;
          // A landscape cover claims two columns and a 3:2 frame; everything
          // else keeps the portrait cell. Set before measuring the frame below,
          // since it changes the frame's own shape.
          // Nothing is known about a photo until it has loaded — data.js stores
          // no dimensions — so the tile starts portrait, which is right for 94%
          // of this library, and only the rare wide cover reflows.
          const card = media.closest(".noth-work");
          if (card) card.classList.toggle("is-landscape", imgRatio > 1.05);
          // A tile that is not laid out yet measures zero, and a 16/9 guess
          // off the back of that reads as a mismatch against every portrait,
          // switching the blurred fill on for no reason.
          if (!media.clientWidth || !media.clientHeight) return;
          const frameRatio = media.clientWidth / media.clientHeight;
          // Whatever is left over after the frame has adapted: a cover whose
          // shape still cannot be matched is contained over the blurred fill
          // rather than cropped.
          const mismatch = Math.abs(imgRatio - frameRatio) / frameRatio > 0.35;
          media.classList.toggle("fit-contain", mismatch);
          if (mismatch) {
            const isPortrait = imgRatio < 1;
            media.classList.toggle("fit-portrait", isPortrait);
            media.classList.toggle("fit-landscape", !isPortrait);
          } else {
            media.classList.remove("fit-portrait", "fit-landscape");
          }
        };
        if (img.complete) evaluateFit();
        img.addEventListener("load", evaluateFit, { once: true });
      }
    });

    wireWorkBlocks(view);

    // specialty thumb click interactions
    view.querySelectorAll(".specialty-thumb-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const kind = btn.dataset.kind;
        const val = btn.dataset.val;
        const clickedSrc = btn.dataset.src;
        
        // The comp-card and portfolio tiles advertise a page; no album has
        // "Comp Cards" as its type, so building a lightbox list from
        // s[kind] === val came out empty and the thumbnail was a dead click.
        // Open the page it advertises instead.
        if (kind === "type") {
          history.pushState(null, "", `/categories?kind=type&val=${encodeURIComponent(val)}`);
          render();
          return;
        }
        let shoots = SHOOTS.filter(s => s[kind] === val);
        
        const isCc = val === "Selective Collaboration (TFP)" && isCurrentlyCompCardView();
        const list = shoots.flatMap(s => (s.photos || []).filter(p => !isCc || usableOnCompCard(p)).map(p => ({ ...p, shoot: s })));
        const idx = list.findIndex(p => photoSrc(p) === clickedSrc);
        openLb(list, idx >= 0 ? idx : 0);
      });
    });

    wireAlphaFilter(view);

    if (key === "upload") {
      const editId = new URLSearchParams(location.search).get("edit");
      window.WPS_ADMIN?.wireUpload?.(editId);
    }
    if (key === "book") wireBook();
    if (key === "calendar") window.WPS_ADMIN?.wireCalendar?.();
    // animate hero counts
    view.querySelectorAll("[data-count]").forEach((el) => animateCount(el, parseInt(el.textContent, 10) || 0));
  }

  /* ============================================================
     §14 · ROUTER
     ============================================================ */
  /* The studio's four screens are built in admin.js and put themselves in
     here when it loads (WPS_ADMIN_API.setRoutes). Naming them directly would
     be a ReferenceError while this object is built — at boot, for every
     visitor — and that takes the whole application down, not just the route.
     Until they arrive the keys hold this placeholder, so an admin whose
     admin.js failed to arrive gets a sentence about it rather than a 404. */
  const ADMIN_SCREEN_PENDING = () => `
    <section class="page-head">
      <div class="container">
        <h1 class="kinetic-h1">Studio screen</h1>
        <p class="page-sub reveal">The studio's own screens have not loaded yet. If this stays, use “Load fresh version” in the menu and try again.</p>
      </div>
    </section>`;
  const ROUTES = { "": viewHome, "portfolio-book": ADMIN_SCREEN_PENDING, "albums": viewAlbums, "categories": viewCategories, "studio": viewStudio, "upload": ADMIN_SCREEN_PENDING, "book": viewBook, "calendar": ADMIN_SCREEN_PENDING, "contracts": ADMIN_SCREEN_PENDING, "testimonials": viewTestimonials, "workshop-attended": viewWorkshopAttended };

  /* ---- STATIC PAGES ---------------------------------------------------------
     The service pages (/services/…) and the licensing terms (/licence/) are
     written as plain HTML at deploy by
     .github/scripts/build-seo.mjs: the page's content is already inside
     <main id="view" data-static-path="…"> when it arrives, which is what lets
     every crawler read it. The app keeps that HTML rather than painting over
     it, and fetches it when a visitor gets there by an in-app link instead. */
  const STATIC_PAGES = new Map(); // "/services/x" → { html, title, desc }, or null when there is no such page
  const staticPathOf = (pathname) => "/" + String(pathname).replace(/\/index\.html$/, "").replace(/^\/+|\/+$/g, "");
  function readStaticMain(mainEl) {
    const path = mainEl && mainEl.dataset.staticPath;
    if (!path || !mainEl.innerHTML.trim()) return null;
    return { path, html: mainEl.innerHTML, title: mainEl.dataset.title || "", desc: mainEl.dataset.desc || "" };
  }
  function captureStaticPage() {
    const page = readStaticMain(view);
    if (!page) return;
    STATIC_PAGES.set(page.path, page);
    view.dataset.showing = page.path;
  }
  async function fetchStaticPage(path) {
    try {
      const res = await fetch(`${path}/`, { headers: { Accept: "text/html" } });
      const doc = res.ok ? new DOMParser().parseFromString(await res.text(), "text/html") : null;
      const page = doc ? readStaticMain(doc.getElementById("view")) : null;
      // Only a page that says it is this path: the 404 shell and the SPA
      // fallback both answer with HTML too.
      if (res.ok || res.status === 404) { STATIC_PAGES.set(path, page && page.path === path ? page : null); return; }
    } catch { /* offline, or a hiccup */ }
    // No answer is not "no such page". false = could not load this time; the
    // next visit to the address tries again (null would be remembered all session).
    STATIC_PAGES.set(path, false);
  }
  // What a /services/ address shows when its page cannot be had — the build
  // step failed (it is continue-on-error), or the network dropped. The home-page
  // cards and the menu lead here, so it must never be a dead end.
  function viewServiceFallback(staticPath) {
    const slug = staticPath.replace(/^\/services\/?/, "");
    const live = liveServiceLinks();
    const one = live.find((v) => v.slug === slug);
    // A service with no work has no page, so there is nothing to stand in for.
    if ((slug && !one) || !live.length) return "";
    const list = one ? [one] : live;
    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">Services</p>
          <h1 class="kinetic-h1">${esc(one ? one.title : "What I shoot")}</h1>
          <p class="page-sub reveal">${esc(one ? one.blurb : "Model portfolios and comp cards, fashion and editorial, fitness and sports, and brand campaigns — in Noida and across Delhi NCR.")}</p>
          <div class="hero-actions" style="margin-top: 22px;">
            <a href="/book/" data-link class="btn btn-dark">Book a shoot →</a>
            <a href="/albums/" data-link class="btn btn-ghost">See the work</a>
          </div>
        </div>
      </section>
      ${one ? "" : `
      <section class="section container">
        <h2 class="visually-hidden">The kinds of shoot</h2>
        <div class="services-grid">
          ${list.map((v) => `
          <a href="/services/${v.slug}/" data-link class="service-card" style="display: block; text-decoration: none; color: inherit;">
            <div class="service-kicker">${esc(v.kicker)}</div>
            <h3>${esc(v.title)}</h3>
            <p>${esc(v.blurb)}</p>
          </a>`).join("")}
        </div>
      </section>`}`;
  }

  // One polite live region for route changes: a screen reader reads the new
  // page's title, the way a full page load would have announced it.
  let routeAnnouncer = null;
  function announceRoute(title) {
    if (!routeAnnouncer) {
      routeAnnouncer = document.createElement("p");
      routeAnnouncer.className = "sr-only";
      routeAnnouncer.setAttribute("role", "status");
      routeAnnouncer.setAttribute("aria-live", "polite");
      document.body.appendChild(routeAnnouncer);
    }
    const name = String(title || "").split("—")[0].split("|")[0].trim() || "Page";
    // Re-setting the same text does not re-announce, so clear it first.
    routeAnnouncer.textContent = "";
    setTimeout(() => { routeAnnouncer.textContent = `${name} — page loaded`; }, 60);
  }

  let renderSeq = 0;
  function render(opts) {
    // Also the popstate handler, so opts may be an Event: only a literal
    // { afterFetch: true } from fetchStaticPage's callback counts.
    const afterFetch = !!(opts && opts.afterFetch === true);
    let raw = location.pathname;
    raw = raw.replace(/\/index\.html$/, "").replace(/^\//, "").replace(/\/$/, "");
    const parts = raw.split("/").filter(Boolean);
    const key = parts[0] || "";
    // The studio space a client picked belongs to the booking page alone; every other page speaks of the studio as it is.
    if (key !== "book") window.__bookingSpaceId = "";

    // Both prefixes are built at deploy by build-seo.mjs. /licence/ is the
    // address every photograph names as its terms (the `license` property in
    // its ImageObject), so it has to resolve to the real page rather than be
    // painted over with a 404 the way an unknown route is.
    const staticPath = (key === "services" || key === "licence" || key === "privacy") ? staticPathOf(location.pathname) : "";
    if (staticPath && !afterFetch && (!STATIC_PAGES.has(staticPath) || STATIC_PAGES.get(staticPath) === false)) {
      // Not in hand yet (or it failed to load last time): fetch it, then come
      // back through here — unless the visitor has already moved on. afterFetch
      // stops a failed fetch from asking again in a loop.
      fetchStaticPage(staticPath).then(() => { if (staticPathOf(location.pathname) === staticPath) render({ afterFetch: true }); });
      return;
    }
    
    const params = new URLSearchParams(location.search);
    const qKind = params.get("kind");
    const qVal = params.get("val");
    const kind = parts[1] || qKind;
    const val = parts[2] || qVal;
    
    // One measurement per view. This used to call config() on every render on
    // top of the one in the page's head, so a single landing was counted twice
    // (Sep 2026 audit); the head no longer configures anything, and a view is
    // recorded as a page_view event rather than by re-configuring the tag.
    // Logged in paint(), once the new page's title is set: here it carried
    // the title of the page just left (Sep 2026 audit, G3).
    // A render of the page already on screen (fresh data arriving, say) is
    // neither a new view to count nor a reason to move focus.
    const here = location.pathname + location.search;
    const firstRender = lastRenderPath === null;
    const moved = !firstRender && lastRenderPath !== here;
    lastRenderPath = here;
    
    const header = $(".site-header");
    if (header) {
      if (key === "") {
        header.classList.remove("header-light");
      } else {
        header.classList.add("header-light");
      }
    }
    
    // Every redirect here replaces the address rather than adding one: with
    // pushState, Back returned to the studio's address and bounced forward
    // again, so a visitor could not leave (Sep 2026 audit, V7).
    // Redirect non-admins trying to access upload page
    if (key === "upload" && !isAdmin()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // Redirect non-admins trying to access the calendar page
    if (key === "calendar" && !isAdmin()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // The portfolio book is the studio's own tool.
    if (key === "portfolio-book" && !isAdmin()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // Redirect non-admins trying to access the contracts vault
    if (key === "contracts" && !isAdmin()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // The Studio page is admin-only while it is rethought. replaceState, not
    // pushState: Back from the home page would otherwise land here and bounce again.
    if (key === "studio" && !studioPageOpen()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // Redirect to home if trying to access workshop-attended and not authorized
    if (key === "workshop-attended" && !isAdmin() && !shouldShowWorkshopsToAll()) {
      history.replaceState(null, "", "/");
      render();
      return;
    }

    // The Comp Cards page moved onto the model portfolio service page, and the
    // Model Portfolio page was folded into the same cards (one card per model,
    // carrying both PDFs). All of those old addresses land there — for as long
    // as that page exists; until then the old pages stay.
    if (key === "categories" && kind === "type" && compCardsHref() !== OLD_COMP_CARDS_HREF) {
      let wanted = val || "";
      try { wanted = decodeURIComponent(wanted); } catch { /* literal */ }
      if (["Comp Cards", "Model Portfolio", "Selective Collaboration (TFP)", "Test Shoot"].includes(wanted.replace(/\+/g, " "))) {
        history.replaceState(null, "", compCardsHref());
        render();
        return;
      }
    }

    // The Categories main page (genre / brand / type tiles) is retired: What I
    // shoot does that browsing now. Its address lands there. The filtered views
    // under it (/categories?kind=…) stay, except the model ones just above.
    if (key === "categories" && !kind && !val) {
      history.replaceState(null, "", liveServiceLinks().length ? "/services/" : "/albums/");
      render();
      return;
    }

    if (key === "categories" && val === "Workshop Attended") {
      const allowed = isAdmin() || shouldShowWorkshopsToAll();
      history.replaceState(null, "", allowed ? "/workshop-attended" : "/");
      render();
      return;
    }

    const NOT_FOUND_VIEW = () => `
      <section class="hero hero-mono hero-404">
        <div class="hero-bg" aria-hidden="true"></div>
        <div class="container hero-inner">
          <div class="hero-topline">
            <span class="hero-topline-l">Error 404</span>
            <span class="hero-topline-r">Page not found</span>
          </div>
          <h1 class="hero-wordmark hero-wordmark-nerdy notfound-mark" aria-label="404 — page not found">
            <span class="wm-letter" style="--i:0">4</span><span class="wm-letter" style="--i:1">0</span><span class="wm-letter" style="--i:2">4</span>
          </h1>
          <div class="hero-mono-foot">
            <p class="hero-mono-tagline">This frame doesn't exist — but the archive does.</p>
            <div class="hero-actions">
              <a href="/" data-link class="btn btn-dark">Back home →</a>
              <a href="/albums/" data-link class="btn btn-ghost">Browse albums</a>
            </div>
          </div>
        </div>
      </section>`;
    const fn = ROUTES[key] || NOT_FOUND_VIEW;

    // A static page that is already on screen — it arrived as HTML, or this is
    // a re-render after a data refresh. Painting the same HTML again would only
    // flicker, reload its pictures and snap shut whichever FAQ was open.
    const keep = !!staticPath && view.dataset.showing === staticPath;
    // Paints are delayed, "keep" paints are not: without a sequence number an
    // older pending paint could land after a newer one (tap Book, then Back
    // within 180ms) and leave the booking page under a service address.
    const seq = ++renderSeq;
    if (!keep) { view.classList.add("leaving"); view.dataset.showing = ""; }
    const paint = () => {
      if (seq !== renderSeq) return;
      let html;
      if (keep) {
        html = null;
      } else if (key === "categories") {
        html = viewCategories(kind, val);
      } else if (key === "share" || key === "models") {
        // ?a= is what share links carry now; parts[1] is the older
        // /share/<album> path form, still handed out in links already sent.
        // /models/<slug>/ is a model's own page, read through sharedAlbumSegment.
        html = viewSharedAlbum(key === "models" ? sharedAlbumSegment() : (params.get("a") || parts[1] || ""));
      } else if (key === "albums" && parts[1]) {
        html = viewAlbumPage(parts[1]);
      } else if (staticPath) {
        const page = STATIC_PAGES.get(staticPath);
        html = page ? page.html : (viewServiceFallback(staticPath) || NOT_FOUND_VIEW());
      } else {
        html = fn();
      }
      if (!keep) {
        view.innerHTML = html;
        startHeroSlideshow(view);
        startTestimonialRotor(view);
        view.dataset.showing = staticPath && STATIC_PAGES.get(staticPath) ? staticPath : "";
      }
      // Inject a lightweight "back" link at the top of every inner page's
      // header so visitors can return home without opening the Menu overlay.
      // Skipped on the home hero (key === "") and the 404 (no .page-head).
      if (key) {
        const phContainer = view.querySelector(".page-head .container");
        if (phContainer && !phContainer.querySelector(".page-back-link")) {
          // Back to where this page sits, not all the way home: from one shoot
          // page to the list of shoots, from one album to the albums.
          let backHref = "/", backLabel = "Back to home";
          if (key === "services" && parts[1] && liveServiceLinks().length) { backHref = "/services/"; backLabel = "What I shoot"; }
          else if (key === "albums" && parts[1]) { backHref = "/albums/"; backLabel = "All albums"; }
          else if (key === "models" && parts[1]) { backHref = compCardsHref(); backLabel = "All models"; }
          const back = document.createElement("a");
          back.href = backHref;
          back.setAttribute("data-link", "");
          back.className = "page-back-link reveal";
          back.innerHTML = `<span aria-hidden="true">←</span> ${esc(backLabel)}`;
          phContainer.insertBefore(back, phContainer.firstChild);
        }
      }
      view.classList.remove("leaving");
      if (!keep) {
        // Going back should put the visitor where they were, not at the top of
        // a list they had scrolled a long way down (Sep 2026 audit). The
        // browser's own restoration cannot help here: the page is rebuilt by
        // script after the navigation, so the position is remembered per
        // history entry and reapplied once this paint has settled.
        const remembered = (history.state && typeof history.state.wpsScrollY === "number") ? history.state.wpsScrollY : 0;
        window.scrollTo({ top: 0, behavior: "auto" });
        if (remembered > 0) {
          const settle = () => window.scrollTo({ top: remembered, behavior: "auto" });
          requestAnimationFrame(() => { settle(); setTimeout(settle, 120); setTimeout(settle, 380); });
        }
        if (typeof smoothScroll !== "undefined" && smoothScroll.enabled) smoothScroll.reset();
        wireView(key);
      }
      if (staticPath) { paintServiceCompCards(); pageServiceWork(); }
      initReveal();
      // Arriving on a new page used to leave focus on whatever was clicked and
      // announce nothing, so a screen-reader user had no idea the page had
      // changed and a keyboard user restarted from the top of the document.
      // #view has tabindex="-1", so it can take focus without joining the tab
      // order; a route that only scrolls (a link to a section of this page)
      // keeps its place.
      setActiveNav(key);
      syncServicesNavLink();
      syncTestimonialsNavLink();

      applyRouteSeo(key, parts, params, staticPath);
      if ((firstRender || moved) && typeof gtag === "function" && !isAdmin()) {
        gtag("event", "page_view", { page_path: location.pathname, page_title: document.title });
      }
      // After applyRouteSeo, which is what sets the new page's title: announcing
      // before it read out the page just left. #view has tabindex="-1" in every
      // shell, so it can take focus without joining the tab order; a render that
      // only scrolls to a section keeps the visitor where they are.
      // Not on the first page of a visit: focus moved into the page, so the
      // menu was ~48 Tab presses away from the home page (G7). Nothing has
      // changed yet for anyone to be told about.
      if (!keep && moved) {
        announceRoute(document.title);
        try { view.focus({ preventScroll: true }); } catch (e) {}
      }
      updateImageSchema();
    };
    if (prefersReduced || keep) paint(); else setTimeout(paint, 180);
  }

  /* What a search engine reads about the page on screen: title, description,
     canonical address and whether to index it. Google indexes the page as it
     stands AFTER this has run, so whatever is set here wins over the HTML the
     page arrived with — a vague title here quietly replaces a good one there.
     Canonicals end in "/" because that is the address GitHub Pages answers
     200 on; the bare form is a 301 to it. */
  function applyRouteSeo(key, parts, params, staticPath) {
    const ORIGIN = "https://www.nerdyphotographer.in";
    /* A page built at deploy arrives with the title and description written
       for it, and they were better than the ones below: the home title
       became a 97-character list and every album's own description a
       template (Sep 2026 audit, G3). On that page they are kept; the app's
       own apply only once the visitor moves elsewhere. Not on Testimonials:
       its shell always says "Client Testimonials & Reviews", the same words
       as below, and only the app knows whether any are published — with
       none, the tab must invite the first (Oct 2026, test-testimonials). */
    if (BUILT_SEO && key !== "testimonials" && location.pathname === BUILT_SEO.path && !location.search) {
      document.title = BUILT_SEO.title;
      const d = document.querySelector('meta[name="description"]');
      if (d && BUILT_SEO.desc) d.setAttribute("content", BUILT_SEO.desc);
      return;
    }
    const cfg = window.STUDIO_CONFIG || { studioName: "nerdyphotographer.in" };
    const brand = cfg.studioName;
    let title = `Model Portfolio & Fashion Photographer in Noida`;
    let desc = `Model portfolios and comp cards, fashion, editorial and fitness photoshoots for men and women by ${brand} in Noida & Delhi NCR.`;
    let path = "/";
    let index = true;

    if (key === "albums" && parts[1]) {
      const album = CURRENT_VIEW_SHOOTS[0];
      if (album) {
        const name = getTalentCleanName(album.title || album.talent) || "Album";
        const place = albumPlace(album);
        const season = (album.season || "").replace(/^—$/, "");
        title = `${name} — ${album.activity ? `${album.activity} ` : ""}photoshoot${place ? ` in ${place}` : ""} | ${brand}`;
        desc = album.description || `${album.activity || "Studio"} photography featuring ${name}${place ? `, shot in ${place}` : ""}${season ? ` in ${season}` : ""} by ${brand} — ${album.photos.length} photograph${album.photos.length === 1 ? "" : "s"}.`;
        path = albumPathFor(album) || `/albums/${parts[1]}/`;
        index = album.isPublic !== false;
      } else {
        title = `Album not found — ${brand}`;
        path = `/albums/${parts[1]}/`;
        index = false;
      }
    } else if (key === "work" || key === "albums") {
      title = `Photoshoot Albums — Fashion, Portrait & Fitness, Noida`;
      desc = `Browse the complete photoshoot album archive of ${brand} — fashion, beauty, editorial, sports, and fitness photography in Noida & Delhi NCR.`;
      path = "/albums/";
    } else if (key === "categories") {
      const kind = parts[1] || params.get("kind");
      const rawVal = parts[2] || params.get("val");
      if (kind && rawVal && !isKnownCategory(kind, rawVal)) {
        title = `Page not found — ${brand}`;
        path = "/categories/";
        index = false;
      } else if (kind && rawVal) {
        let rawCatName = rawVal;
        try { rawCatName = decodeURIComponent(rawVal); } catch { /* literal */ }
        const catName = rawCatName === "Selective Collaboration (TFP)" ? "Model Portfolio (Comp Cards)" : rawCatName;
        title = `${catName} photography in Noida & Delhi NCR — ${brand}`;
        desc = `${catName}: photoshoots from the archive of ${brand}, a photography studio in Noida working across Delhi NCR.`;
        path = `/categories/?kind=${encodeURIComponent(kind)}&val=${encodeURIComponent(rawCatName)}`;
      } else {
        title = `Photography Categories — Fashion, Fitness & More | ${brand}`;
        desc = `Explore creative photoshoots categorised by activity (genre), brand, or production type.`;
        path = "/categories/";
      }
      // These filtered views are a way of browsing, not pages meant to rank.
      // "Fashion photography in Noida & Delhi NCR" here competed with the
      // What I shoot page of nearly the same name that links to it, and an
      // empty one ("0 master albums… Nothing here yet") was indexable too
      // (Sep 2026 audit). The service pages and the album pages are the ones
      // to find; this view is still followed, so it passes on to them.
      index = false;
    } else if (key === "share" || key === "models") {
      const shared = CURRENT_VIEW_SHOOTS[0];
      path = key === "models" ? location.pathname : `/share/${location.search}`;
      if (shared) {
        const sharedName = getTalentCleanName(shared.isCompCard ? shared.talent : (shared.title || "Album"));
        title = `${sharedName}${shared.isCompCard ? " — Comp Card" : ""} — ${brand}`;
        desc = shared.description || `${sharedName} — photographed by ${brand}, Noida & Delhi NCR.`;
        // The album's own page is the one to index; this is a second door to it.
        path = albumPathFor(shared) || path;
      }
      // Never indexed itself: a share link is a door to the album's own page,
      // and without an album it is an empty page (Sep 2026 audit, G14). The
      // models' pages are real pages and stay indexable.
      if (!shared) { title = `Album not found — ${brand}`; desc = `This link doesn't match any published album on ${brand}.`; }
      if (key === "share" || !shared) index = false;
    } else if (key === "studio") {
      title = `About the Studio | ${brand}`;
      desc = `Learn about our creative process, vision, philosophy, and tools behind the photography craft. Noida, India.`;
      path = "/studio/";
      index = window.STUDIO_CONFIG?.studioPagePublic !== false;
    } else if (key === "book") {
      title = `Book a Photoshoot in Noida & Delhi NCR — Instant Quote`;
      desc = `Book a model portfolio, fashion or fitness shoot in Noida & Delhi NCR — see the packages, get an instant quote and send your brief.`;
      path = "/book/";
    } else if (key === "testimonials") {
      // With nothing published the page is the form, and it says so in the
      // tab as well — the studio sends this address to a client to write the
      // first one, and "Client Testimonials & Reviews" over an empty page
      // would be a promise it cannot keep.
      const written = getAllTestimonials().length > 0;
      title = written ? `Client Testimonials & Reviews | ${brand}` : `Write a testimonial | ${brand}`;
      desc = written
        ? `Read reviews and testimonials from models, brands, and creative collaborators who have worked with me in Noida & Delhi NCR.`
        : `Worked with ${brand}? Write a testimonial — it goes straight to the studio.`;
      path = "/testimonials/";
      index = written; // an empty page is not worth a place in search results
    } else if (staticPath) {
      const page = STATIC_PAGES.get(staticPath);
      path = `${staticPath}/`;
      if (page) { title = page.title || title; desc = page.desc || desc; }
      // The stand-in shown when the real page could not be had is not for indexing.
      else { title = viewServiceFallback(staticPath) ? `What I shoot — ${brand}` : `Page not found — ${brand}`; index = false; }
    } else if (key === "workshop-attended") {
      // Named, so a link to it previews as what it is. Same words as the page
      // the deploy writes for this address (build-seo.mjs), which is noindex too.
      title = `Workshops attended | ${brand}`;
      desc = "Photography workshops attended by the nerdyphotographer.in studio in Noida, and the techniques learned at each one.";
      path = "/workshop-attended/";
      index = false;
    } else if (key !== "") {
      // Admin screens and the 404.
      title = ROUTES[key] ? `${brand} — The Creative Studio` : `Page not found — ${brand}`;
      path = location.pathname;
      index = false;
    }

    // The same room a search result has as the pages built at deploy
    // (fitTitle / fitDesc in build-seo.mjs, Sep 2026 audit G10).
    if (title.length > 60) title = title.replace(/\s*[|—-]\s*nerdyphotographer\.in\s*$/i, "");
    if (desc.length > 155) {
      const cut = desc.slice(0, 155), stop = cut.lastIndexOf(". ");
      desc = stop > 80 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:—–-]+$/, "") + "…";
    }
    document.title = title;
    const setAttr = (sel, attr, value) => { const el = document.querySelector(sel); if (el) el.setAttribute(attr, value); };
    setAttr('meta[name="description"]', "content", desc);
    setAttr('link[rel="canonical"]', "href", ORIGIN + path);
    setAttr('meta[property="og:url"]', "content", ORIGIN + path);
    setAttr('meta[property="og:title"]', "content", title);
    setAttr('meta[property="og:description"]', "content", desc);
    let robots = document.querySelector('meta[name="robots"]');
    if (index) { if (robots) robots.remove(); }
    else {
      if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
      robots.content = "noindex, follow";
    }
  }

  // Inject/refresh ImageGallery + ImageObject structured data for the shoots in
  // the current view, so the photography surfaces in Google Images / rich results.
  function updateImageSchema() {
    const ORIGIN = "https://www.nerdyphotographer.in";
    const abs = (u) => u ? (u.startsWith("http") ? u : `${ORIGIN}/${u.replace(/^\//, "")}`) : "";
    const shoots = (CURRENT_VIEW_SHOOTS && CURRENT_VIEW_SHOOTS.length ? CURRENT_VIEW_SHOOTS : SHOOTS).slice(0, 12);
    const images = [];
    for (const s of shoots) {
      if (!s.photos) continue;
      for (const p of s.photos) {
        const url = abs(p.url);
        if (!url) continue; // only real published files (not base64)
        images.push({
          "@type": "ImageObject",
          "contentUrl": url,
          "name": s.title || getTalentCleanName(s.talent) || "Photoshoot",
          "caption": p.caption || altFor(s),
          "creditText": "nerdyphotographer.in",
          "creator": { "@type": "Person", "@id": `${ORIGIN}/#prateek-saxena`, "name": (window.STUDIO_CONFIG && window.STUDIO_CONFIG.photographerName) || "Prateek Saxena" }
        });
        if (images.length >= 30) break;
      }
      if (images.length >= 30) break;
    }
    let el = document.getElementById("wps-image-schema");
    // An album's own page: the deploy already wrote a fuller block under this
    // same id (album name, canonical address, every frame, licensing fields).
    // Write that same shape here — the generic one below would replace it with
    // less, and Google reads the page as it stands after this has run.
    const onAlbumPage = /^\/albums\/[^/]+\/?$/.test(location.pathname) && CURRENT_VIEW_SHOOTS.length === 1 && albumPathFor(CURRENT_VIEW_SHOOTS[0]);
    if (onAlbumPage) {
      const s = CURRENT_VIEW_SHOOTS[0];
      const name = getTalentCleanName(s.title || s.talent) || "Untitled";
      const frames = (s.photos || []).filter((p) => p && p.url);
      if (!el) { el = document.createElement("script"); el.type = "application/ld+json"; el.id = "wps-image-schema"; document.head.appendChild(el); }
      el.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "ImageGallery",
        "name": `${name} — ${s.activity ? `${s.activity} ` : ""}photoshoot`,
        "description": document.querySelector('meta[name="description"]')?.content || "",
        "url": ORIGIN + albumPathFor(s),
        ...(s.date ? { "dateCreated": s.date } : {}),
        "creator": { "@id": `${ORIGIN}/#identity` },
        "image": frames.map((p, i) => ({
          "@type": "ImageObject",
          "contentUrl": abs(p.url),
          "name": `${name} — frame ${i + 1}`,
          "caption": p.caption || altFor(s, i + 1),
          "creditText": "nerdyphotographer.in",
          "copyrightNotice": "© nerdyphotographer.in",
          "creator": { "@type": "Person", "@id": `${ORIGIN}/#prateek-saxena`, "name": (window.STUDIO_CONFIG && window.STUDIO_CONFIG.photographerName) || "Prateek Saxena", "url": `${ORIGIN}/` },
          "acquireLicensePage": `${ORIGIN}/licence/#how-to-license-a-photograph`
        }))
      }).replace(/</g, "\\u003c");
      return;
    }
    if (!images.length) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("script"); el.type = "application/ld+json"; el.id = "wps-image-schema"; document.head.appendChild(el); }
    el.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "ImageGallery",
      "name": `${window.STUDIO_CONFIG?.studioName || "nerdyphotographer.in"} — photography archive`,
      "url": location.href,
      "image": images
    });
  }

  // "What I shoot" is in the menu while at least one of its pages exists: the
  // deploy writes a page only once it has work, so the link would otherwise
  // lead to a 404.
  function syncServicesNavLink() {
    const pages = liveServiceLinks();
    const live = pages.length > 0;
    const li = document.getElementById("navServicesLi");
    if (li) li.style.display = live ? "" : "none";
    // "Model portfolio" goes to the models' cards, so it needs their page.
    const modelsLi = document.getElementById("navModelsLi");
    if (modelsLi) modelsLi.style.display = pages.some((v) => `/services/${v.slug}/` === COMP_CARDS_PAGE) ? "" : "none";
    document.querySelectorAll('.footer-nav a[href="/services/"]').forEach((a) => { a.style.display = live ? "" : "none"; });
  }

  /* "Testimonials" is in the menu once there is a testimonial to read, and
     the studio always sees it. This is the whole of the user's "live only
     after the first one arrives": until then the page exists at its address
     (so it can be sent to a client to write the first one) but is not offered
     to anyone browsing, and build-seo.mjs keeps it out of search by the same
     count. Both the menu and the footer, on every shell. */
  function syncTestimonialsNavLink() {
    const live = isAdmin() || getAllTestimonials().length > 0;
    document.querySelectorAll('a[href="/testimonials/"]').forEach((a) => {
      const holder = a.closest(".nav-links li") || a;
      holder.style.display = live ? "" : "none";
    });
  }

  /* The home slideshow: the next photo is fetched only when its turn comes,
     then crossfaded in. Paused while the tab is hidden; still for anyone who
     asks their device for reduced motion; stops when the page changes. */
  let heroSlideTimer = null;
  function startHeroSlideshow(root) {
    clearInterval(heroSlideTimer); heroSlideTimer = null;
    const wrap = root && root.querySelector(".hero-slides");
    if (!wrap || prefersReduced) return;
    const slides = [...wrap.querySelectorAll(".hero-slide")];
    if (slides.length < 2) return;
    let at = 0;
    // Each change jumps to a random other photo, not the next in a list (the
    // owner: "random, not in sequence"); the one after is fetched ahead.
    const pickOther = (i) => { if (slides.length < 2) return i; let j = i; while (j === i) j = Math.floor(Math.random() * slides.length); return j; };
    let upcoming = pickOther(0);
    const ms = Math.max(3, Math.min(30, Number(wrap.dataset.seconds) || 5)) * 1000;
    const load = (img) => new Promise((res) => {
      if (img.getAttribute("src")) return res();
      img.addEventListener("load", res, { once: true }); img.addEventListener("error", res, { once: true });
      img.src = img.dataset.src;
    });
    heroSlideTimer = setInterval(async () => {
      if (!document.contains(wrap)) { clearInterval(heroSlideTimer); heroSlideTimer = null; return; }
      if (document.hidden) return;
      const next = upcoming;
      await load(slides[next]);
      slides[at].classList.remove("is-on"); slides[next].classList.add("is-on"); at = next;
      upcoming = pickOther(at); load(slides[upcoming]);
    }, ms);
  }

  /* The home page's testimonials turn the way the photos do (the owner: "multiple testimonials should come ... it can
     change as well ... like images get slideshow"). A few are on show at once, as many as fit the screen, and every
     few seconds the next few fade in. It waits while someone is reading (the pointer or the keyboard is on it) or the
     tab is hidden, is still for anyone who asks their device for less motion, and puts back a plain grid when there
     are no more testimonials than fit. The dots under it show where it is and let anyone move it by hand. */
  const TM_ROTATE_SECONDS = 8;
  let tmRotorTimer = null;
  function startTestimonialRotor(root) {
    clearInterval(tmRotorTimer); tmRotorTimer = null;
    const rotor = root && root.querySelector("#tmRotor");
    if (!rotor || rotor.dataset.ready === "1") return;
    const grid = rotor.querySelector(".tm-grid");
    const cards = grid ? [...grid.querySelectorAll(":scope > .tm-card")] : [];
    if (cards.length < 2) return;
    rotor.dataset.ready = "1";
    // Asked for less motion: nothing turns, so show the first few as the page always did.
    if (prefersReduced) { cards.slice(5).forEach((c) => c.remove()); return; }
    const perView = () => (window.innerWidth >= 1000 ? 3 : window.innerWidth >= 640 ? 2 : 1);
    let k = 0, at = 0, slides = [], dots = [];
    // The strip is as tall as the turn on show (and grows or shrinks smoothly to the next), so a short one is not left
    // standing in the room a long one needs.
    const fit = () => { const stage = rotor.querySelector(".tm-stage"), sl = slides[at]; if (stage && sl) stage.style.height = `${sl.offsetHeight}px`; };
    const show = (i) => {
      if (!slides.length) return;
      at = (i + slides.length) % slides.length;
      slides.forEach((sl, j) => { const on = j === at; sl.classList.toggle("is-on", on); sl.setAttribute("aria-hidden", on ? "false" : "true"); });
      dots.forEach((d, j) => { if (j === at) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
      fit();
    };
    const build = () => {
      k = perView();
      rotor.querySelectorAll(".tm-clone").forEach((n) => n.remove());
      if (cards.length <= k) { // all of them fit: a plain grid, nothing to turn
        slides = []; dots = [];
        rotor.replaceChildren(grid); grid.replaceChildren(...cards);
        return;
      }
      const groups = [];
      for (let i = 0; i < cards.length; i += k) {
        const group = cards.slice(i, i + k);
        // The last few are filled out from the first, so every turn shows the same number.
        for (let j = 0; group.length < k; j++) { const c = cards[j].cloneNode(true); c.classList.add("tm-clone"); group.push(c); }
        groups.push(group);
      }
      const stage = document.createElement("div");
      stage.className = "tm-stage";
      stage.style.setProperty("--k", String(k));
      slides = groups.map((group) => { const sl = document.createElement("div"); sl.className = "tm-slide"; sl.append(...group); stage.append(sl); return sl; });
      const nav = document.createElement("div");
      nav.className = "tm-dots";
      dots = slides.map((_, j) => { const d = document.createElement("button"); d.type = "button"; d.className = "tm-dot"; d.setAttribute("aria-label", `Show testimonials ${j + 1} of ${slides.length}`); d.addEventListener("click", (e) => { show(j); if (e.detail > 0) d.blur(); }); nav.append(d); return d; });
      rotor.replaceChildren(stage, nav);
      show(Math.min(at, slides.length - 1));
    };
    build();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    let lastK = k, resizing = 0;
    window.addEventListener("resize", function onResize() {
      if (!document.contains(rotor)) { window.removeEventListener("resize", onResize); return; }
      clearTimeout(resizing);
      resizing = setTimeout(() => { if (perView() !== lastK) { lastK = perView(); at = 0; build(); } else fit(); }, 200);
    });
    const ms = TM_ROTATE_SECONDS * 1000;
    tmRotorTimer = setInterval(() => {
      if (!document.contains(rotor)) { clearInterval(tmRotorTimer); tmRotorTimer = null; return; }
      if (document.hidden || slides.length < 2) return;
      // Still while someone is reading it.
      if (rotor.matches(":hover") || rotor.contains(document.activeElement)) return;
      show(at + 1);
    }, ms);
  }

  function setActiveNav(key) {
    overlay.querySelectorAll(".nav-links a").forEach((a) => {
      // "/albums" and "/services/" against the route key "albums": strip the
      // slashes and anything after the first segment, or nothing ever matched
      // (Sep 2026 audit, V6).
      const h = (a.getAttribute("href") || "").replace(/^#?\/?/, "").split(/[/?#]/)[0];
      const on = h === key;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }

  /* ============================================================
     §15 · ANIMATION, SCROLL & LOADER
     ============================================================ */
  function animateCount(el, target) {
    target = Math.max(0, target | 0);
    if (prefersReduced) { el.textContent = target; return; }
    const t0 = performance.now(), dur = 800;
    (function step(now) {
      const p = Math.min((now - t0) / dur, 1);
      el.textContent = Math.max(0, Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  function initReveal() {
    const items = view.querySelectorAll(".reveal, .reveal-stagger, .kinetic-word, .kinetic-h1");
    if (prefersReduced || !("IntersectionObserver" in window)) { items.forEach((el) => el.classList.add("in")); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0, rootMargin: "100px 0px 100px 0px" });
    items.forEach((el) => io.observe(el));

    const sweep = () => items.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight + 300) el.classList.add("in");
    });
    sweep();
    setTimeout(sweep, 300);
    setTimeout(sweep, 1000);
  }

  // The footer lives outside the SPA view mount, so it needs its own persistent
  // reveal observer (set up once at boot, survives navigations). A generous
  // rootMargin means bottom-of-page elements still trigger, and a safety timer
  // guarantees footer content can never stay stuck invisible.
  // The photo grids and filter buttons on the "What I shoot" pages. Those pages
  // arrive as finished HTML from build-seo.mjs and are kept rather than
  // repainted, so wireView never runs for them — both work by delegation.
  // A tile's photo, read off the tile itself. The grids are built at deploy from
  // the published albums, and this browser's copy of an album can differ: the
  // studio's own device keeps its saved copy, which wins over data.js (see
  // loadShoots), and a returning visitor can hold a data.js older than the
  // page. A photo missing from that copy used to send the click to the whole
  // album instead of opening the photo (reported for one of Prachi's frames,
  // Sep 19 2026). The tile carries the photo's addresses, so it never has to.
  function photoFromTile(el) {
    const img = el.querySelector("img");
    if (!img) return null;
    const sized = (w) => ((img.getAttribute("srcset") || "").split(",").map((c) => c.trim().split(/\s+/)).find((c) => c[1] === w) || [""])[0];
    const url = sized("1600w") || img.getAttribute("src") || "";
    return url ? { id: el.dataset.photo, url, small: sized("480w"), medium: sized("960w") } : null;
  }
  // The album a tile belongs to, when this browser doesn't know it at all: just
  // enough for the viewer's panel to name it and link to it.
  function albumFromTile(el) {
    const slug = ((el.getAttribute("href") || "").match(/\/albums\/([^/?#]+)/) || [])[1] || "";
    const name = decodeURIComponent(slug).split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
    return { id: el.dataset.shoot || "", title: name, talent: name, photos: [] };
  }

  function initServiceGrids() {
    // The filter buttons are hidden without JavaScript; the class the built
    // pages set in <head> is missing from pages the build does not touch.
    document.documentElement.classList.add("js");
    document.addEventListener("click", (e) => {
      const tile = e.target.closest(".svc-photo");
      if (tile) {
        // A new tab or window is the visitor's call: let the link open the album.
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const list = [];
        let at = -1;
        tile.closest(".svc-photos").querySelectorAll(".svc-photo").forEach((el) => {
          const s = SHOOTS.find((x) => x.id === el.dataset.shoot);
          const p = (s && (s.photos || []).find((x) => x.id === el.dataset.photo)) || photoFromTile(el);
          if (!p) return;
          if (el === tile) at = list.length;
          list.push({ ...p, shoot: s || albumFromTile(el), gridLook: el.dataset.look || "", albumHref: el.getAttribute("href") });
        });
        // A tile with no picture in it: the link still opens its album.
        if (at < 0) return;
        e.preventDefault();
        openLb(list, at);
        return;
      }
      const chip = e.target.closest(".svc-chip");
      if (!chip) return;
      const want = chip.dataset.client;
      const section = chip.closest("section") || document;
      section.querySelectorAll(".svc-chip").forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      const cardsEl = section.querySelector(".svc-cards");
      if (!cardsEl) return;
      const cards = [...cardsEl.querySelectorAll(".pr-card")];
      const matches = cards.filter((card) => !want || (card.dataset.clients || "").split(" ").includes(want));
      if (cardsEl._pager) cardsEl._pager.setItems(matches);
      else cards.forEach((card) => { card.hidden = !matches.includes(card); });
    });
  }

  function initFooterReveal() {
    const footer = $(".site-footer"); if (!footer) return;
    const items = [...footer.querySelectorAll(".reveal, .reveal-stagger")];
    const revealAll = () => items.forEach((el) => el.classList.add("in"));
    if (prefersReduced || !("IntersectionObserver" in window)) { revealAll(); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { threshold: 0, rootMargin: "0px 0px 120px 0px" });
    items.forEach((el) => io.observe(el));
    // Safety net: if anything is still hidden shortly after it's on-screen, show it.
    // getBoundingClientRect forces a synchronous layout, so running it straight
    // off the scroll event meant a forced layout on every scroll tick. Coalesced
    // into one rAF frame, and unhooked once everything has been revealed —
    // after that the sweep has nothing left to do.
    let sweepQueued = false;
    const sweep = () => {
      sweepQueued = false;
      let pending = 0;
      items.forEach((el) => {
        if (el.classList.contains("in")) return;
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight + 200) el.classList.add("in");
        else pending++;
      });
      if (!pending) window.removeEventListener("scroll", onScroll);
    };
    const onScroll = () => {
      if (sweepQueued) return;
      sweepQueued = true;
      requestAnimationFrame(sweep);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    setTimeout(sweep, 1200);
  }

  // (The noth.in-style "View" hover cursor was removed by request —
  //  portfolio imagery no longer shows a follower badge.)

  /* ---------------- Scrolling ----------------
     Native scrolling is used (trackpads/modern browsers are already smooth and
     JS wheel-hijacking makes them feel laggy). Smoothness for anchor jumps comes
     from CSS `scroll-behavior: smooth`. This shim keeps the old API as a no-op. */
  const smoothScroll = { enabled: false, reset() {}, to(y) { window.scrollTo({ top: y, behavior: prefersReduced ? "auto" : "smooth" }); } };

  function initHeaderScroll() {
    const header = $(".site-header");
    window.addEventListener("scroll", () => header.classList.toggle("scrolled", window.scrollY > 8), { passive: true });
  }

  function dismissLoader() {
    const l = $("#loader"); if (!l) return;
    // Show the full loader only once per session; on later loads dismiss fast.
    let seen = false;
    try { seen = sessionStorage.getItem("wps-loaded") === "1"; sessionStorage.setItem("wps-loaded", "1"); } catch {}
    // A page that arrived from the deploy already has its words on screen, so
    // there is nothing to cover; the intro is for the app's own first paint.
    const prerendered = !!document.querySelector(".prerender, [data-static-path]");
    const w = prefersReduced || seen || prerendered ? 0 : 600;

    // noth.in-style numeric counter 000 -> 100 that runs while the bar fills.
    const countEl = $("#loaderCount");
    if (countEl) {
      if (w === 0) {
        countEl.textContent = "100";
      } else {
        const t0 = performance.now();
        (function tick(now) {
          const p = Math.min(1, (now - t0) / w);
          // Ease-out so it races then settles, like noth.in's counter.
          const eased = 1 - Math.pow(1 - p, 2);
          countEl.textContent = String(Math.round(eased * 100)).padStart(3, "0");
          if (p < 1) requestAnimationFrame(tick);
        })(t0);
      }
    }

    setTimeout(() => l.classList.add("done"), w);
    setTimeout(() => l.remove(), w + (prefersReduced || seen ? 100 : 900));
  }

  /* ============================================================
     §16 · COMP CARDS & PORTFOLIO PDFs (the buttons; the machinery is in pdf-tools.js)
     ============================================================ */
  /* What stays here is everything the page needs BEFORE anyone presses a
     button: which photos may go on a comp card or in a portfolio PDF, whether
     the studio is selling, the mailto fallback, the orientation toggle and
     the studio's own settings form. The print sheet, the A4 PDF writer and
     the pose-picking builder — about 150 KB that most visitors never use —
     moved to pdf-tools.js and arrive on the first click. */

  // Fetched on the first press of "Export comp card PDF" or "Make portfolio
  // PDF", memoised, and reset on failure so a second press retries rather
  // than resolving a promise that never will. Same version as the rest of the
  // site: scraped off the app.js tag rather than written down, because a
  // pinned literal is exactly the drift the cache-buster exists to prevent.
  let pdfToolsLoad = null;
  function loadPdfTools() {
    if (window.WPS_PDF) return Promise.resolve(window.WPS_PDF);
    if (!pdfToolsLoad) {
      pdfToolsLoad = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        const v = (document.querySelector('script[src*="app.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "";
        s.src = `/pdf-tools.js${v ? `?v=${v}` : ""}`;
        s.onload = () => {
          if (window.WPS_PDF) { resolve(window.WPS_PDF); return; }
          pdfToolsLoad = null;
          reject(new Error("pdf-tools.js loaded without WPS_PDF"));
        };
        s.onerror = () => { pdfToolsLoad = null; reject(new Error("pdf-tools.js failed to load")); };
        document.head.appendChild(s);
      });
    }
    return pdfToolsLoad;
  }
  // A press must never look ignored while the file is on its way, and must
  // say so plainly if it never arrives.
  function withPdfTools(run) {
    if (window.WPS_PDF) { run(window.WPS_PDF); return; }
    toast("Getting the PDF tools ready…");
    loadPdfTools().then(run).catch((err) => {
      console.error("pdf-tools.js failed to load:", err);
      toast("Couldn't load the PDF tools. Check your connection and try again.");
    });
  }
  window.printCompCard = (shootId, orientation = "auto") => withPdfTools((pdf) => pdf.printCompCard(shootId, orientation));
  window.printModelPortfolio = (shootId) => withPdfTools((pdf) => pdf.printModelPortfolio(shootId));
  window.triggerCompCardDownload = (shootId, orientation) => withPdfTools((pdf) => pdf.triggerCompCardDownload(shootId, orientation));

  /* What pdf-tools.js borrows from this closure. Same bargain as
     WPS_BOOK_API and WPS_ADMIN_API: one object of bindings handed across, so
     the machinery can be a separate file without a second copy of anything.
     Nothing on it writes to this scope. */
  window.WPS_PDF_API = {
    // Live: SHOOTS is reassigned by loadShoots on every load and publish.
    shoots: () => SHOOTS,
    SOCIAL_LABEL, chestLabelOf, compCardPdfPhotos, esc, getTalentCleanName, isAdmin,
    modelTypeLabel, modelTypesOf, photoSrc, portfolioPdfMailLink,
    portfolioPdfPhotos, portfolioPdfSalesOpen, prefersReduced, showRep, shuffleArray,
    slugify, socialPrintText, toast, trapTabKey, visibleAgencyLinks, visibleModelLinks,
    // Every link, before the album's switches: a PDF may answer for itself (v587).
    printModelLinks, agencyLinksOf,
  };

  // Every social we have for the model: the album's Instagram / Kavyar
  // fields first, then whatever sits in the model's own credit, in a fixed
  // order and without repeats.
  function printModelLinks(shoot) {
    const links = [];
    const add = (l) => { if (l && !links.some(x => x.url.toLowerCase() === l.url.toLowerCase())) links.push(l); };
    if (shoot.instagram) {
      compCardOwnHandles(shoot, shoot.instagram.split(",").map(x => x.trim()).filter(Boolean), isIgHandle).forEach(h => add(classifySocial(h)));
    }
    if (shoot.kavyar) {
      compCardOwnHandles(shoot, shoot.kavyar.split(",").map(x => x.trim()).filter(Boolean), isKavyarHandle).forEach(h => add(classifySocial(h)));
    }
    socialsFromCredit(shoot.talent).forEach(add);
    return links.sort((a, b) => SOCIAL_ORDER.indexOf(a.kind) - SOCIAL_ORDER.indexOf(b.kind));
  }
  // The model's links a surface may show: Instagram, other socials and an
  // email in the credit each answer to their own switch.
  function visibleAgencyLinks(shoot, surface) {
    const what = { instagram: "AgencyInstagram", kavyar: "AgencyKavyar", linkedin: "AgencyLinkedin", behance: "AgencyBehance", website: "AgencyWebsite", email: "AgencyEmail" };
    return agencyLinksOf(shoot).filter(l => showRep(shoot, what[l.kind] || "AgencyWebsite", surface));
  }
  function visibleModelLinks(shoot, surface) {
    const what = { instagram: "ModelInstagram", kavyar: "ModelKavyar", linkedin: "ModelLinkedin", behance: "ModelBehance", website: "ModelWebsite", email: "Email" };
    return printModelLinks(shoot).filter(l => showRep(shoot, what[l.kind] || "ModelWebsite", surface));
  }

  // What a client may put in the PDF: the model's photos marked for portfolio
  // use (usage "portfolio" or "both", or unset on legacy photos), with or
  // without a pose tag. A photo with no pose prints without its tag.
  //
  // Since the merge the card carries every photo tagged to the model, whatever
  // its Usage, so this is the filter that keeps a comp-only or album-only
  // photo out of the PDF.
  function portfolioPdfPhotos(shoot) {
    return (shoot.photos || []).filter(usableInPortfolio);
  }

  // What the comp card PDF may print: every photo allowed on a comp card, from
  // every album that names this model — group shoots and brand jobs included,
  // not just the album in hand. The panel counts with this and printCompCard
  // shuffles the same pool, so the box appears exactly when the export has
  // something to print.
  function compCardPdfPhotos(shoot) {
    const key = shoot.modelKey || modelKeyOf(shoot.talent || shoot.title);
    let photos = [];
    if (key) {
      photos = cardShoots().flatMap((s) => {
        if (!s || s.type === "Workshop Attended") return [];
        // An album that says who is in it answers frame by frame, and only if
        // the studio has said its photographs may travel to the models' own
        // cards — a client's campaign is the client's until it does.
        if (Array.isArray(s.modelKeys)) {
          if (!feedsModelCards(s)) return [];
          return (s.photos || []).filter((p) => usableOnCompCard(p) && photoModelKeys(p, s).includes(key));
        }
        // An album from before models could be tagged answers the way it
        // always has: it names the model somewhere in its credit line, so
        // every comp-card photo in it counts. Nothing published before this
        // feature loses a photograph from its pool.
        if (!String(s.talent || "").split(",").some((t) => modelKeyOf(t) === key)) return [];
        return (s.photos || []).filter(usableOnCompCard);
      });
    }
    // Falls back to this album's own allowed photos (a synthetic card whose
    // model has no name to match on), but never to the album's FULL list: that
    // used to mean a model whose every photo was kept off comp cards got a
    // card built from exactly those photos — the filter undone at the last step.
    return photos.length ? photos : (shoot.photos || []).filter(usableOnCompCard);
  }

  // Clients can buy only once the studio has switched it on, and only with
  // somewhere for the money to go (or nothing to pay).
  function portfolioPdfSalesOpen() {
    const s = getPortfolioPdfSettings();
    return s.enabled && (s.price === 0 || !!s.upiId);
  }

  // Until clients can pay on the site, they ask the studio for a PDF by
  // email: a mailto link naming the model in the subject, or "" when the
  // studio has no email set.
  function portfolioPdfMailLink(modelName, body) {
    const to = (window.STUDIO_CONFIG && window.STUDIO_CONFIG.email) || "";
    if (!to) return "";
    const href = `mailto:${to}?subject=${encodeURIComponent(`Portfolio PDF: ${modelName}`)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
    return `<a class="pp-mail" href="${esc(href)}">${esc(to)}</a>`;
  }

  window.saveAdminPortfolioPdfSettings = async () => {
    const priceEl = document.getElementById("portfolioPdfPriceInput");
    const upiEl = document.getElementById("portfolioPdfUpiInput");
    const status = document.getElementById("portfolioPdfSaveStatus");
    const say = (text, tone) => { if (status) { status.textContent = text; status.dataset.tone = tone; } };
    const current = getPortfolioPdfSettings();
    // A blank price box means "leave it as it was", as with the rental rates:
    // clearing it by accident must not make the PDF free.
    const price = priceEl && priceEl.value.trim() !== "" ? Number(priceEl.value) : current.price;
    if (!Number.isInteger(price) || price < 0) { toast("Enter the price in whole rupees: 0 or more."); if (priceEl) priceEl.focus(); return; }
    const upiId = upiEl ? upiEl.value.trim() : current.upiId;
    if (upiId && !UPI_ID_RE.test(upiId)) { toast("That isn't a UPI ID. It should look like yourname@okaxis."); if (upiEl) upiEl.focus(); return; }
    const enabledEl = document.getElementById("portfolioPdfEnabledInput");
    const showSwitch = (on) => {
      if (enabledEl) enabledEl.checked = on;
      const label = document.getElementById("portfolioPdfEnabledLabel");
      if (label) label.textContent = on ? "On" : "Off";
    };
    const enabled = enabledEl ? enabledEl.checked : current.enabled;
    // Switched on with a price and nowhere to pay, clients would get a button
    // that leads nowhere. Refuse the whole save and put the switch back.
    if (enabled && price > 0 && !upiId) {
      showSwitch(current.enabled);
      toast("A paid PDF needs your UPI ID. Add it, or set the price to 0, then switch it on.");
      const pdfBody = document.getElementById("adminPdfBody");
      if (pdfBody) pdfBody.style.display = "block";
      if (upiEl) upiEl.focus();
      return;
    }
    const type = (typeof window.readPdfTypeEditor === "function" && window.readPdfTypeEditor()) || current.type;
    const border = (typeof window.readPdfBorderEditor === "function" && window.readPdfBorderEditor()) || current.border;
    localStorage.setItem("wps_portfolio_pdf", JSON.stringify({ enabled, price, upiId, type, border }));
    stampSetting("wps_portfolio_pdf");
    showSwitch(enabled);
    updateAdminBtn();
    // Kept here as it is changed; the Publish now bar puts it on the site, like every other setting (Dec 2026).
    const salesLine = !enabled ? "Off: clients take watermarked PNGs and email you to buy the PDF." : price === 0 ? "On: free for everyone." : `On: clients pay ₹${price}.`;
    say(`Saved on this computer. Press Publish now to show it on the site. ${salesLine}`, "ok");
  };

  // Keyed by shoot id rather than one global value — a single global meant
  // picking Landscape for one model leaked into whatever model was opened
  // next (or even the same model's next photo), with the toggle still
  // visually showing Portrait while actually exporting landscape.
  window.compCardOrientationByShoot = window.compCardOrientationByShoot || {};
  window.setCompCardOrientation = (orient, inputEl, shootId) => {
    if (shootId) window.compCardOrientationByShoot[shootId] = orient;
    const parent = inputEl ? inputEl.closest("#compCardOrientGroup") : document.getElementById("compCardOrientGroup");
    if (parent) {
      parent.querySelectorAll(".orient-radio-label").forEach(lbl => {
        lbl.style.background = "transparent";
        lbl.style.color = "var(--ink-soft)";
        lbl.classList.remove("active");
      });
      const targetLabel = inputEl ? inputEl.closest("label") : null;
      if (targetLabel) {
        targetLabel.style.background = "var(--ink)";
        targetLabel.style.color = "var(--paper)";
        targetLabel.classList.add("active");
      }
    }
  };

  // Auto-trigger Comp Card print preview when opening via magic email link.
  // Waits for boot() to actually finish loading shoots (bootReady) rather
  // than guessing a fixed delay — on a slow connection/IndexedDB, a blind
  // 800ms timeout could fire before SHOOTS was populated, silently no-op'ing
  // printCompCard (shoot lookup fails).
  (function checkMagicDownloadLink() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("downloadCompCard") === "1") {
      const shootId = params.get("shootId");
      const orientation = params.get("orientation") || "portrait";
      if (shootId) {
        bootReady.then(() => {
          // One more frame so the just-painted view/sidebar settle before
          // the print pipeline measures it.
          setTimeout(() => window.printCompCard(shootId, orientation), 50);
        });
      }
    }
  })();

  // User-facing "hard refresh" — clears the service-worker caches and
  // unregisters the worker, then reloads with a cache-busting query so the
  // browser fetches the freshest bundle. Fixes "I'm seeing an old version"
  // without asking visitors to dig through DevTools.
  window.clearSiteCacheAndReload = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (window.caches && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) {
      /* best-effort — reload regardless */
    }
    // Cache-bust the document itself so the shell HTML is refetched too.
    const url = new URL(location.href);
    url.searchParams.set("fresh", Date.now().toString());
    location.replace(url.toString());
  };

  /* ============================================================
     §17 · BOOT
     ============================================================ */
  // GitHub Pages caches data.js for ~10 minutes, so visitors can see a stale
  // portfolio right after a sync. Refetch it bypassing the cache and re-render
  // if the published shoots changed. Local (IndexedDB) shoots take precedence.
  async function refreshPublishedData() {
    try {
      // Absolute path: from a nested route such as /book a relative "data.js"
      // resolved to /book/data.js, which the SPA fallback answered with the
      // index page, so the refresh silently never found any albums.
      /* The copy the page loaded is asked again at the SAME address, with the
         browser told to check it rather than reuse it: an unchanged file
         answers "not modified" with no body. A new address on every visit
         downloaded the whole file a second time, every page load (Sep 2026
         audit, G13). */
      const tag = document.querySelector('script[src*="data.js"]');
      const url = navigator.serviceWorker && navigator.serviceWorker.controller ? "/data.js" : ((tag && tag.getAttribute("src")) || "/data.js");
      const res = await fetch(url, { cache: navigator.serviceWorker && navigator.serviceWorker.controller ? "no-store" : "no-cache" });
      if (!res.ok) return;
      const text = await res.text();
      const fresh = parseShootsFromDataJs(text);
      // A background refresh must never blank a page that is already showing
      // albums — an empty parse here is far more likely a parser/network
      // regression than a portfolio someone intentionally emptied, and the
      // genuinely-empty case corrects itself on the next full page load.
      if (!fresh || !fresh.length || !usingDemo) return;
      const freshDeleted = parseDeletedIdsFromDataJs(text);
      if (JSON.stringify(fresh) === JSON.stringify(window.WPS_DATA.DEMO_SHOOTS) &&
          JSON.stringify(freshDeleted) === JSON.stringify(window.WPS_DATA.DELETED_IDS || [])) return;
      window.WPS_DATA.DEMO_SHOOTS = fresh;
      window.WPS_DATA.DELETED_IDS = freshDeleted;
      // The people those albums tag. Without this the refresh would leave a
      // newly-published model's card with no measurements and no agency until
      // the visitor reloaded the whole page. Unreadable means keep what we
      // have, the same bargain the albums above strike.
      try {
        const freshModels = parseObjectAfterKey(text, '"MODELS"');
        if (freshModels && Array.isArray(freshModels.items)) {
          window.WPS_DATA.MODELS = freshModels;
          window.MODELS = freshModels.items;
        }
      } catch (e) { /* keep the models we already have */ }
      await loadShoots();
      // The new data is in memory either way. Only the repaint is held back
      // while someone has words in the testimonial form: repainting would
      // empty it, and a few minutes of writing is not worth a fresher grid.
      const writing = ["#tm_name", "#tm_email", "#tm_quote"].some((id) => (view.querySelector(id)?.value || "").trim());
      if (!writing) render();
    } catch { /* offline or unparsable — keep what we have */ }
  }

  function initRouting() {
    // Where this entry was scrolled to, written onto it before any navigation
    // replaces it. history.scrollRestoration is left alone: it cannot restore
    // a position on a page that does not exist until script rebuilds it.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const rememberScroll = () => {
      try { history.replaceState({ ...(history.state || {}), wpsScrollY: window.scrollY }, ""); } catch (e) {}
    };
    let scrollTick = null;
    window.addEventListener("scroll", () => {
      if (scrollTick) return;
      scrollTick = setTimeout(() => { scrollTick = null; rememberScroll(); }, 250);
    }, { passive: true });
    window.addEventListener("popstate", () => {
      // Our own step-back after closing the photo by hand: the page underneath
      // never changed, so there is nothing to repaint.
      if (lbClosingByHand) { lbClosingByHand = false; return; }
      // Back with a photo open means "close the photo", not "leave the page".
      if (!lb.hidden) { closeLb(true); return; }
      render();
    });
    document.addEventListener("click", (e) => {
      const link = e.target.closest("[data-link]");
      if (link) {
        const href = link.getAttribute("href");
        // !href.includes("://") alone would also swallow mailto:/tel:/sms:
        // links (no "://") tagged with data-link, pushState-ing them as an
        // internal route instead of letting the browser open the mail/phone
        // app — hence the explicit scheme exclusion.
        if (href && !/^(mailto|tel|sms):/i.test(href) && (href.startsWith("/") || !href.includes("://"))) {
          e.preventDefault();
          // A link to a section of the page already open (the model page's
          // "See the models" → #comp-cards) re-renders to the same view, which
          // paints nothing and would leave the reader where they were: scroll
          // to the section instead. The first-paint handler covers arriving
          // from another page.
          const [path, hash] = href.split("#");
          const samePage = hash && (!path || path.replace(/\/?$/, "/") === location.pathname.replace(/\/?$/, "/"));
          rememberScroll();          // so Back returns to this spot
          history.pushState(null, "", href);
          if (samePage) {
            const target = document.getElementById(hash);
            const header = document.querySelector(".site-header");
            if (target) {
              window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0)), behavior: "smooth" });
              return;
            }
          }
          render();
        }
      }
    });
  }

  function initBranding() {
    const cfg = window.STUDIO_CONFIG;
    if (!cfg) return;
    document.title = `${cfg.studioName} — The Creative Studio`;
    const loaderLbl = $("#loaderLabel");
    if (loaderLbl) loaderLbl.textContent = `${cfg.studioShortName} ${cfg.studioSubName}`;
    const headerBrandText = $("#headerBrandText");
    if (headerBrandText) headerBrandText.innerHTML = `<span style="text-transform: lowercase; font-weight: 800; font-size: var(--font-sm); letter-spacing: 0.02em;">${esc(cfg.studioName)}</span>`;
    const footerBrandText = $("#footerBrandText");
    if (footerBrandText) footerBrandText.innerHTML = `${esc(cfg.studioShortName)}<span class="brand-sub">${esc(cfg.studioSubName)}</span>`;
    const footerTagline = $("#footerTagline");
    if (footerTagline) footerTagline.textContent = cfg.tagline;
    const footerNotice = $("#footerNotice");
    if (footerNotice) footerNotice.textContent = `The Creative Studio of ${cfg.studioName}`;
    const navStudioDesc = $("#navStudioDesc");
    if (navStudioDesc) navStudioDesc.innerHTML = `The Creative Studio of<br />${esc(cfg.studioName)}`;
    const navEmail = $("#navEmail");
    if (navEmail) {
      navEmail.href = `mailto:${cfg.email}`;
      navEmail.textContent = cfg.email;
    }
    const navSocials = $("#navSocials");
    if (navSocials) {
      const links = [];
      if (cfg.instagram) {
        links.push(`<a href="${cfg.instagram}" target="_blank" rel="noopener" aria-label="Instagram"><svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg></a>`);
      }
      if (cfg.kavyar) {
        links.push(`<a href="${cfg.kavyar}" target="_blank" rel="noopener" aria-label="Kavyar"><svg viewBox="0 0 24 24" style="stroke-width: 2.5;"><line x1="6" y1="4" x2="6" y2="20"></line><line x1="18" y1="4" x2="6" y2="12"></line><line x1="6" y1="12" x2="18" y2="20"></line></svg></a>`);
      }
      navSocials.innerHTML = links.join("");
    }

    // "Upload" and "Calendar & Bookings" — the studio's own screens. They used
    // to sit in all nine shells' HTML, so every visitor's page, and every
    // search engine reading it, carried a link to them even though only the
    // studio can use them (site audit Sep 2026). Built here instead, like
    // "Portfolio book" below, so they exist only once someone is looking at the
    // page. The visibility block reads these ids and shows them in admin mode.
    const adminNavList = document.querySelector(".nav-links");
    if (adminNavList) {
      const addAdminLi = (id, href, label, before) => {
        if (document.getElementById(id)) return;
        const li = document.createElement("li");
        li.id = id;
        li.style.display = "none";
        const a = document.createElement("a");
        a.href = href;
        a.setAttribute("data-link", "");
        a.textContent = label;
        li.appendChild(a);
        if (before) before.before(li); else adminNavList.appendChild(li);
      };
      // Upload goes where it always sat, above "Book a shoot"; the calendar last.
      addAdminLi("navUploadLi", "/upload", "Upload", document.getElementById("navBookLi"));
      addAdminLi("navCalendarLi", "/calendar", "Calendar & Bookings", null);

      // The way back in. Until this existed the only route was three quick
      // taps on the footer line, which is not something you can be expected
      // to remember. Pressing it asks for the passcode; pressing it while
      // signed in signs you out, the same as the button in the admin block.
      if (!document.getElementById("navSignInLi")) {
        const li = document.createElement("li");
        li.id = "navSignInLi";
        li.className = "nav-signin";
        const b = document.createElement("button");
        b.type = "button";
        b.id = "menuAdminBtn";
        b.innerHTML = '<span id="menuAdminBtnText">Admin</span>';
        b.addEventListener("click", () => {
          if (typeof window.__wpsSignIn === "function") window.__wpsSignIn();
        });
        li.appendChild(b);
        adminNavList.appendChild(li);
      }
    }

    // "Portfolio book" — the studio's own tool, so it shows only in admin mode
    // (see the nav visibility block, which reads its id).
    const bookNavList = document.querySelector(".nav-links");
    if (bookNavList && !document.getElementById("navBookBuilderLi")) {
      const li = document.createElement("li");
      li.id = "navBookBuilderLi";
      li.style.display = "none";
      li.innerHTML = `<a href="/portfolio-book" data-link>Portfolio book</a>`;
      const uploadLi = document.getElementById("navUploadLi");
      if (uploadLi) uploadLi.after(li); else bookNavList.appendChild(li);
    }

    // "What I shoot" in the menu — added here rather than in each page's HTML,
    // for the same reason as the block below: there are nine shells and they
    // drift. This runs before the albums load, so it goes in hidden and
    // syncServicesNavLink shows it on the first paint. Checking for pages here
    // left it out for good on every page opened directly (Book, Albums, the
    // portfolio book) — only the home page, which has it in its HTML, kept it.
    //
    // "Model portfolio" comes with it (v440): it goes straight to the models'
    // cards, which sit on one of the What I shoot pages. The entry was taken
    // out in v415, when its own page was retired, and the studio asked for it
    // back: it is what models and agencies look for by name. It no longer
    // points at a page that only redirects, which was the reason it went.
    const navList = document.querySelector(".nav-links");
    if (navList) {
      const navItem = (id, href, label) => {
        const li = document.createElement("li");
        li.id = id;
        li.style.display = "none";
        li.innerHTML = `<a href="${href}" data-link>${label}</a>`;
        return li;
      };
      // Straight after Home and above Albums: what I shoot, then the models,
      // then the archive. Placed even when the shell already has the item, so
      // a shell in the old order (Albums first) is put right as well.
      const homeLi = [...navList.children].find((el) => el.querySelector("a")?.getAttribute("href") === "/");
      const servicesLi = document.getElementById("navServicesLi") || navItem("navServicesLi", "/services/", "What I shoot");
      const modelsLi = document.getElementById("navModelsLi") || navItem("navModelsLi", `${COMP_CARDS_PAGE}#comp-cards`, "Model portfolio");
      if (homeLi) homeLi.after(servicesLi); else navList.prepend(servicesLi);
      servicesLi.after(modelsLi);
      // Testimonials sits at the end of the reading items, above "Book a
      // shoot": it is what someone checks last, just before deciding. Added
      // here rather than into all nine shells, and shown or hidden by
      // syncTestimonialsNavLink once the shoots are loaded.
      if (!document.getElementById("navTestimonialsLi")) {
        const tmLi = navItem("navTestimonialsLi", "/testimonials/", "Testimonials");
        const bookLi = document.getElementById("navBookLi");
        if (bookLi) bookLi.before(tmLi); else navList.appendChild(tmLi);
      }
      // ...and in the footer's column, next to the other reading links.
      const footerNav = document.querySelector(".footer-nav");
      if (footerNav && !footerNav.querySelector('a[href="/testimonials/"]')) {
        const a = document.createElement("a");
        a.href = "/testimonials/";
        a.dataset.link = "";
        a.textContent = "Testimonials";
        a.style.display = "none";
        const bookA = footerNav.querySelector('a[href="/book/"]');
        if (bookA) bookA.before(a); else footerNav.appendChild(a);
      }
    }

    // "Load fresh" utility — injected once into the nav-meta so it appears on
    // every route without touching each per-route index.html shell. Lets any
    // visitor clear a stale cached bundle without opening DevTools.
    const navMeta = document.querySelector(".nav-meta");
    // The studio's only: every visitor saw "Trouble loading?" in the menu as
    // well as the footer's "Load fresh version" (Sep 2026 audit, V16).
    if (isAdmin() && navMeta && !document.getElementById("clearCacheBlock")) {
      const block = document.createElement("div");
      block.id = "clearCacheBlock";
      block.innerHTML = `
        <p class="nav-meta-label">Trouble loading?</p>
        <button id="clearCacheBtn" type="button" title="Clear cached files and reload the latest version" style="background:none; border:1px solid currentColor; color:inherit; font-family:inherit; font-size: var(--font-xs); font-weight:700; padding:6px 12px; border-radius:100px; cursor:pointer; text-transform:uppercase; letter-spacing:0.1em; transition:all 0.3s; outline:none;">↻ Load Fresh Version</button>`;
      navMeta.appendChild(block);
      const ccBtn = document.getElementById("clearCacheBtn");
      if (ccBtn) {
        ccBtn.addEventListener("click", () => {
          ccBtn.textContent = "↻ Refreshing…";
          ccBtn.disabled = true;
          window.clearSiteCacheAndReload();
        });
      }
    }

    // Footer email link (mailto) — mirrors nav email.
    const footerEmail = $("#footerEmail");
    if (footerEmail && cfg.email) {
      footerEmail.href = `mailto:${cfg.email}`;
      footerEmail.dataset.email = cfg.email;
      footerEmail.title = cfg.email;
    }
    // Footer social icons — reuse the same set as the nav.
    const footerSocials = $("#footerSocials");
    if (footerSocials) {
      const fl = [];
      if (cfg.instagram) fl.push(`<a href="${cfg.instagram}" target="_blank" rel="noopener" aria-label="Instagram">Instagram</a>`);
      if (cfg.kavyar) fl.push(`<a href="${cfg.kavyar}" target="_blank" rel="noopener" aria-label="Kavyar">Kavyar</a>`);
      fl.push(`<a href="${cfg.email ? `mailto:${cfg.email}` : '#'}" aria-label="Email">Email</a>`);
      footerSocials.innerHTML = fl.join("");
    }

    // Always-visible "Load fresh version" link in the footer (the nav-meta copy
    // is only reachable with the menu open). Clears cache + hard reload.
    const footerMeta = document.querySelector(".footer-meta");
    if (footerMeta && !document.getElementById("footerClearCache")) {
      const p = document.createElement("p");
      p.innerHTML = `<a href="#" id="footerClearCache" title="Clear cached files and reload the latest version" style="font-size: var(--font-xs);">↻ Load fresh version</a>`;
      footerMeta.appendChild(p);
      document.getElementById("footerClearCache")?.addEventListener("click", (e) => {
        e.preventDefault();
        window.clearSiteCacheAndReload();
      });
    }

    // Hide duplicate pre-footer CTA banner on /book and /upload pages
    const footerCta = $(".footer-cta");
    if (footerCta) {
      if (location.pathname === "/book" || location.pathname === "/upload") {
        footerCta.style.display = "none";
      } else {
        footerCta.style.display = "";
      }
    }
  }

  /* Google's tag is 172 KB and was fetched from the top of every page's head,
     ahead of the site's own three scripts and sharing a slow connection with
     them. Nothing on the page needs it to render, so it is fetched once the
     page has been drawn and the browser is otherwise idle. The stub in the
     head keeps queueing calls in the meantime, and gtag.js replays that queue
     when it arrives, so nothing measured before it loads is lost. */
  let analyticsRequested = false;
  function loadAnalyticsWhenIdle() {
    if (analyticsRequested) return;
    // Not in the studio's own admin mode: a third-party script has no business
    // on the page that holds the GitHub token (Sep 2026 audit, S5).
    if (isAdmin()) return;
    analyticsRequested = true;
    const start = () => {
      try {
        const sc = document.createElement("script");
        sc.async = true;
        sc.src = "https://www.googletagmanager.com/gtag/js?id=G-S0Q7T5Y2J4";
        document.head.appendChild(sc);
        if (typeof gtag === "function") {
          // The path only: a query can carry an invite code (?invite=…) or a
          // share key, which is nobody's business but the visitor's (S6).
          gtag("config", "G-S0Q7T5Y2J4", { page_path: location.pathname });
        }
      } catch (e) { /* analytics must never break the site */ }
    };
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 4000 });
    else setTimeout(start, 1500);
  }

  /* What admin.js borrows from this closure. Same bargain as WPS_BOOK_API
     above: one object of bindings handed across, so the studio's half can be
     a separate file without a second copy of anything. It is built here, at
     the end, because some of these are only initialised further down.
     Nothing on it writes to this scope — the admin half reads it. */
  window.WPS_ADMIN_API = {
    // Live: SHOOTS is reassigned by loadShoots on every load and publish.
    shoots: () => SHOOTS,
    setRoutes: (map) => { Object.assign(ROUTES, map); },
    // The book builder draws with the page engine in pdf-tools.js, so
    // loadBookBuilder fetches that first (see WPS_BOOK_API above).
    loadPdfTools: () => loadPdfTools(),
    // The studio's testimonials panel is built in admin.js and mounted onto
    // the public page, so it needs the page's own vocabulary for them.
    TESTIMONIAL_KINDS, TESTIMONIAL_LIMITS, getAllTestimonials, starRow, testimonialKindLabel, syncTestimonialsNavLink,
    $, ACTIVITIES, BRANDS, CHEST_LABELS, SIZE_LABELS, CLIENTS, LOOKS, MODEL_TYPES_MAX, MODEL_TYPE_MAXLEN,
    REP_SURFACES, REP_SWITCHES, TYPES, addCalBooking, albumClients, backfillPublishedOnlyFields, mergeAlbumCopies, chestLabelOf, classifySocial,
    cleanIgHandle, createHoldFromContract, esc, escJs, extractPalette, followAlbumText, getCalDateKey, getCalDateStatus,
    getContractEmailStatuses, getLocalContractAudits, getTalentCleanName, igHandleFromCredit, isAdmin, isDecidableHold, isSigImage, kineticH1,
    legacyClientOf, loadShoots, localTombstones, lookByKey, lookLabel, modelTypeLabel, modelTypeOptions, modelTypesOf,
    // Who is in an album and in a frame. The panel tags people with exactly
    // the functions the pages read those tags back with, so what the studio
    // ticks and what a visitor sees can never drift apart.
    albumModelKeys, feedsModelCards, modelKeyOf, modelNameFromKey, modelRoster, photoModelKeys, slugify,
    normalizeModelType, parseDeletedIdsFromDataJs, parseIgHandle, parseKavyarLink, parseObjectAfterKey, parseShootsFromDataJs, parseValueAfterKey, photoSrc,
    putShoot, readAsDataURL, removeCalBooking, render, repSwitchValues, resize, webPhoto, isPhotoFile, refusedPhotosText, saveCalendarSettings, showRep,
    showsOnModelPage, siteFromCredit, socialsFromCredit, syncCalendarWithAudits, syncCalendarWithShoots, toast, toggleCalDateBlock, uid,
    updateCalBooking, view, wireView,
    // The "Where it shows" preview (v635): the viewer, the comp card builder and the visibility rules themselves.
    asVisitor, renderLbSidebar, buildCompCardDisplayList, qualifiesAsCompCard, cardShoots, visibleModelLinks, visibleAgencyLinks, statText,
    // Per-person choices (v636).
    CREW_ROLES,
  };

  (async function boot() {
    // Order matters: admin URL params must apply before anything calls
    // isAdmin() or loadShoots(); chrome wiring must precede first render.
    // Every one of these is INSIDE the try: they were above it, so a throw in
    // any of them skipped the finally below and left the loader covering the
    // page for good (a blocked-storage browser did exactly that).
    try {
      applyAdminUrlParams();
      // Before initStudioSettingsControls, updateAdminBtn and the first
      // render, all of which paint admin chrome: isAdmin() can already be
      // true on a cold reload (it reads sessionStorage), and a tab that
      // painted as a visitor first and corrected itself afterwards is exactly
      // the flash this ordering avoids. A failure here is reported and left
      // at that — it must not reach boot's catch, which replaces the page.
      if (isAdmin()) {
        try { await loadAdmin(); }
        catch (err) { console.error("admin.js failed to load:", err); }
      }
      initLightbox();
      initImageErrorHandling();
      initNav();
      initAdminControls();
      initThemeControls();
      // The studio-links editor is wired in admin.js. For a visitor the only
      // thing that function ever did was hide its button, which is done here
      // so a visitor never needs the file.
      if (!isAdmin()) $("#studioSettingsBtn")?.setAttribute("hidden", "");
      window.WPS_ADMIN?.initStudioSettings?.();
      initHeaderScroll();
      initRouting();
      initServiceGrids();
      $("#year").textContent = new Date().getFullYear();
      initBranding();
      updateAdminBtn();
      captureStaticPage();
      await loadShoots();
      render();
      initFooterReveal();
      refreshPublishedData();
    } catch (err) {
      // Never leave the user on a blank page under the loader.
      console.error("boot failed:", err);
      view.innerHTML = `<section class="page-head"><div class="container"><h1>Something went wrong.</h1><p class="page-sub">Try reloading.</p></div></section>`;
    } finally {
      // The view has been rendered by this point, so the page is ready to look
      // at. This used to wait for window "load" — every photo, font and script
      // — which on mobile data kept a finished page hidden behind the loader
      // for five to ten seconds, and on the deploy-built pages hid text that
      // had been on screen since 1.9s (Sep 2026 audit).
      dismissLoader();
      loadAnalyticsWhenIdle();
      // Hard safety: never let the loader trap the page.
      setTimeout(dismissLoader, 2500);
      resolveBootReady();
    }
  })();
})();

// Register Service Worker for PWA Offline Caching
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    // No ?v= here on purpose. It was hardcoded to 267 and silently missed
    // eight version bumps, because a pinned literal is exactly the drift this
    // whole cache-buster scheme exists to prevent. Browsers revalidate the
    // service-worker script on their own; the version lives inside sw.js.
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

/* One-time auto-update for returning visitors.
   Friends kept landing on an old build: their browser still held a cached HTML
   document that asked for an older app.js?v=, so bumping the version could
   never reach them — the stale page never requested the new file.
   The page knows which build it came from (the ?v= on its own <script>). sw.js
   is fetched with cache:"no-store" to find out which build is actually live. On
   a mismatch the visitor is sent to the same URL with a cache-busting
   parameter, which forces a genuinely fresh document rather than the cached one
   a plain reload would return. The parameter is stripped from the address bar
   on arrival, and the sessionStorage guard is keyed to the live version, so
   this can never loop. */
(function autoUpdateStaleVisitors() {
  try {
    const params = new URLSearchParams(location.search);
    // The version this page was already reloaded to, read before the parameter
    // is tidied away. It is the only record that survives the reload itself:
    // the sessionStorage flag below does not when a browser blocks storage and
    // the in-memory stand-in starts empty on every load — which turned a stale
    // tab into an endless reload loop (found while testing v448).
    const arrivedAt = params.get("_v");
    if (params.has("_v") || params.has("fresh")) {
      const clean = new URL(location.href);
      clean.searchParams.delete("_v");
      clean.searchParams.delete("fresh");
      history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
    }
    const tag = document.querySelector('script[src*="app.js"]');
    const loaded = tag && (String(tag.getAttribute("src")).match(/[?&]v=(\d+)/) || [])[1];
    if (!loaded) return;

    // The beacon URL is made unique per check. cache:"no-store" only bypasses
    // the BROWSER cache; sw.js is served with max-age=14400, and Cloudflare
    // does not honour a client's no-cache header, so the plain URL could hand
    // back a version number up to four hours old — the check would then report
    // "you are current" to a visitor who was not. A URL nothing has seen before
    // cannot be served from any cache, browser or edge.
    const beacon = () => fetch(`/sw.js?cb=${Date.now()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : ""))
      .then((txt) => (String(txt).match(/ASSET_VERSION\s*=\s*"(\d+)"/) || [])[1] || "");

    // Work a visitor would lose. A reload throws away an unsent booking, an
    // unsent testimonial and a staged upload queue, and this fires whenever a
    // tab is returned to — on a day with 25 releases it will land on someone
    // mid-sentence (Sep 2026 audit). The new build can wait until they are done.
    const hasWorkInProgress = () => {
      const typedInto = (el) => el && !el.disabled && String(el.value || "").trim() !== "";
      const anyTyped = [...document.querySelectorAll("form input, form textarea, form select")]
        .some((el) => {
          if (el.type === "hidden" || el.type === "submit" || el.type === "button") return false;
          if (el.type === "checkbox" || el.type === "radio") return el.checked && !el.defaultChecked;
          return typedInto(el) && el.value !== el.defaultValue;
        });
      if (anyTyped) return true;
      // The booking's own success panel counts as in progress too: it may be
      // holding the "one last step" fallback the client still has to send.
      const success = document.getElementById("bookSuccess");
      if (success && !success.hidden) return true;
      // Photos staged in the admin's Upload queue but not published yet.
      // Looked for grids that no longer exist, and so held only by accident
      // (Sep 2026 audit, A17): the staging grid's tiles carry .thumb-remove,
      // and admin.js flags photos that have not been published.
      if ((window.__uploadDirty && /^\/upload/.test(location.pathname)) || document.querySelector(".upload-grid .thumb-remove")) return true;
      const modal = document.getElementById("termsModal");
      return !!(modal && modal.style.display === "flex");
    };

    const checkOnce = () => beacon()
      .then((live) => {
        if (!live || live === loaded) return;
        if (arrivedAt === live) return;              // this hop has already happened
        if (sessionStorage.getItem("wps-updated-to") === live) return;
        // Without storage that outlives a reload there is no way to remember
        // having tried, beyond the one hop above; a second attempt would loop.
        if (window.__wpsStorageIsMemoryOnly && arrivedAt) return;
        if (hasWorkInProgress()) return;    // try again next time they switch back
        sessionStorage.setItem("wps-updated-to", live);
        // Drop the service worker's precache too, so its offline fallback
        // cannot hand back the build we are trying to leave behind.
        const dropCaches = (window.caches && caches.keys)
          ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {})
          : Promise.resolve();
        dropCaches.then(() => {
          const next = new URL(location.href);
          next.searchParams.set("_v", live);
          location.replace(next.toString());
        });
      })
      .catch(() => {});

    checkOnce();

    // A tab left open for hours never reloads, so it would sit on whatever
    // build it started with. Re-check when the visitor comes back to it,
    // throttled to once a minute so switching tabs is not a stream of requests.
    let lastCheck = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      checkOnce();
    });
  } catch (e) {}
})();


// The menu index spans were removed from index.html; a cached copy of the
// page can still carry them, so strip any that arrive.
document.querySelectorAll(".nav-idx").forEach(el => el.remove());

/* The two studio pop-ups that had no way out for a keyboard or a screen reader:
   the contract Review window and the contract PDF generator. They carried no
   dialog role, took no focus and ignored Escape (Dec 2026 audit). Only these
   two are handled here; every other window already closes itself. */
(() => {
  const IDS = ["contractArchiveModal", "pdfContractGeneratorModal"];
  const opener = new Map();   // pop-up → the control that opened it, to give focus back
  const shown = (m) => !!m && m.isConnected && getComputedStyle(m).display !== "none" && getComputedStyle(m).visibility !== "hidden";
  const closeButton = (m) => [...m.querySelectorAll("button, [role=button]")].find((b) =>
    /^(✕|×|x|close|cancel|done|close vault viewer)$/i.test((b.textContent || "").trim()) || /close/i.test(b.getAttribute("aria-label") || ""));
  const prepare = (m) => {
    if (m.dataset.dialogReady) return;
    m.dataset.dialogReady = "1";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    if (!m.getAttribute("aria-label")) {
      const h = m.querySelector("h1, h2, h3, h4");
      m.setAttribute("aria-label", (h && h.textContent.trim()) || "Pop-up window");
    }
    opener.set(m, document.activeElement);
    const x = closeButton(m);
    if (x) { if (!x.getAttribute("aria-label")) x.setAttribute("aria-label", "Close"); try { x.focus({ preventScroll: true }); } catch { /* not focusable yet */ } }
  };
  const scan = (root) => {
    if (!root || root.nodeType !== 1) return;
    if (IDS.includes(root.id)) prepare(root);
    if (root.querySelectorAll) IDS.forEach((id) => { const m = root.querySelector("#" + id); if (m) prepare(m); });
  };
  const watch = () => {
    new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach(scan);
        r.removedNodes.forEach((n) => {
          if (n.nodeType !== 1 || !opener.has(n)) return;
          const back = opener.get(n); opener.delete(n);
          try { if (back && back.isConnected) back.focus({ preventScroll: true }); } catch { /* gone */ }
        });
      }
    }).observe(document.body, { childList: true, subtree: true });
    IDS.forEach((id) => scan(document.getElementById(id)));
  };
  if (document.body) watch(); else document.addEventListener("DOMContentLoaded", watch, { once: true });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    const top = IDS.map((id) => document.getElementById(id)).filter(shown).pop();
    if (!top) return;
    const x = closeButton(top);
    if (x) { e.preventDefault(); x.click(); }
  });
})();
