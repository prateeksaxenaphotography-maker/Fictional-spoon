/* How the studio settings will read, for the Calendar page's preview: the
   name on the booking page and the contract's own sentences, through the same
   studioText() the booking page uses. */
window.studioPreviewHtml = function (st) {
  const e = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const T = (x) => window.studioText(x, st);
  const rule = T("Where the session takes place at the photographer's home studio in Sector 46, Noida, attendance is capped at 3 people in total, and that 3 counts the photographer as well as the Participant and every crew member or guest the Participant brings.");
  const finish = T("A delay notified on the shoot day may be accommodated where the set is still free and the session can still finish within booked daylight hours, and by 7:00 PM at the home studio.");
  const rider = T("Home studio sessions take place at the photographer's private residence: attendance is capped at 3 people in total, and the full address is shared once your booking is confirmed.").replace("Home studio sessions take place at the " + window.studioName(st) + " in", "Sessions take place at the " + window.studioName(st) + " in");
  return `<strong>On the booking page:</strong> ${e(window.studioLabel(st))}<br><strong>The contract will say:</strong> “${e(rule)}”<br>“${e(finish)}”<br><strong>Before they book:</strong> “${e(rider)}”`;
};
/* ============================================================
   nerdyphotographer.in — admin (the studio's own half of the app)

   Everything here used to sit in app.js, which every visitor downloads.
   None of it is any use to a visitor: the promo and invite code editors,
   the package editor, the contract archive and its PDF generator, the
   /calendar, /contracts and /upload screens, publishing to the repository,
   and the loader for the portfolio-book builder. app.js fetches this file
   the moment admin mode is turned on (loadAdmin), the same way it already
   fetched book-builder.js, so a visitor is spared roughly a third of the
   application's bytes.

   TWO PARTS, exactly as they sat in app.js:
   1. Plain top-level code. A classic script shares the global lexical
      scope, so `const` and `function` declared here and in app.js still
      see each other — these moved unchanged.
   2. An IIFE holding the code that lived inside app.js's own IIFE. That
      closure is not shared, so app.js hands over the bindings it reads
      through window.WPS_ADMIN_API. The admin half only ever READ that
      scope (the one exception, the upload form's `staged` queue, travels
      with the upload code), so accessors are enough.

   Loaded by app.js only, never from a page. It must not be referenced from
   any HTML file: a <script> tag would put it back on every visitor's first
   paint, which is the whole point of the split.
   ============================================================ */

/* "Booking page pictures": the picture beside the booking form, for models, for campaigns, or one for both. The
   choice and the photographs live in app.js (getBookPictures, bookPhotoById, bookPhotoChoices); this draws them. */
const bpEsc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function bookPicsHtml() {
  const set = window.getBookPictures();
  const slots = set.same
    ? [["campaigns", "Both sides of the booking page"]]
    : [["models", "Portfolio and small projects"], ["campaigns", "Campaigns and productions"]];
  const slot = ([key, label]) => {
    const id = set[key] || window.BOOK_PICTURE_DEFAULTS[key];
    const pic = id === "none" ? null : window.bookPhotoById(id);
    const words = id === "none" ? "No picture" : "That photo is no longer on the site";
    return `<div class="bp-slot">
      <div class="bp-thumb">${pic ? `<img src="${bpEsc(pic.src)}" style="object-position: ${bpEsc(pic.pos)};" alt="">` : `<span>${words}</span>`}</div>
      <div><strong>${label}</strong>
        <div class="bp-actions">
          <button type="button" class="admin-cal-btn" data-act="open" data-key="${key}">Change picture</button>
          <button type="button" class="admin-cal-btn" data-act="none" data-key="${key}">No picture</button>
        </div>
      </div>
      <div class="bp-grid" id="bookPicsGrid_${key}" hidden></div>
    </div>`;
  };
  return `<label class="check-line"><input type="checkbox" id="bookPicsSame"${set.same ? " checked" : ""} /><span>Use the same picture for both</span></label>
    <div class="bp-slots">${slots.map(slot).join("")}</div>
    <div class="bp-foot"><span>Pick from any photo in your public albums. Saved on this computer as you choose; press Publish now to show it.</span></div>`;
}
function bookPicsChoices(key) {
  return window.bookPhotoChoices().map((c) => `<button type="button" data-act="pick" data-key="${key}" data-id="${bpEsc(c.id)}" title="${bpEsc(c.album)}"><img src="${bpEsc(c.src)}" loading="lazy" alt="Photo from ${bpEsc(c.album)}"></button>`).join("");
}

// A code edit is kept on this device the moment it is made, so it can outlive
// the page — and so must the fact that it has not been published. Without the
// flag a reload painted "all changes saved to live site" over an edit no
// client had received. Cleared only when a publish actually succeeds.
const UNPUBLISHED_CODES_KEY = "wps_codes_unpublished";
function markCodesUnpublished() {
  try { localStorage.setItem(UNPUBLISHED_CODES_KEY, "1"); } catch (e) {}
}
window.markCodesUnpublished = markCodesUnpublished;
window.codesAreUnpublished = function() {
  try { return localStorage.getItem(UNPUBLISHED_CODES_KEY) === "1"; } catch (e) { return false; }
};


/* ---- who asked for a test shoot (v591) ---- */

// A test shoot always has someone behind it who asked for it — the owner:
// "there will always be a model or designer or brand or make up person who
// might have requested it". The same words as the booking form's "You are".
window.TEST_SHOOT_ROLES = [["Model", "Model / talent"], ["MUA", "Make-up artist"], ["Stylist", "Stylist / wardrobe"], ["Designer", "Fashion designer"], ["Brand", "Brand"], ["Agency", "Agency"], ["Other", "Other"]];
window.isTestShootType = (t) => /TFP|test shoot/i.test(String(t || ""));
// The one-tap Test shoot mark used to save "Test Shoot Client" when no name was
// typed: a stand-in, not a person, so it reads as what it is.
window.isStandInName = (n) => /^(Test Shoot Client|Test shoot)$/i.test(String(n || "").trim());
window.bookingWho = (b) => {
  if (!b) return "—";
  const name = window.isStandInName(b.name) ? "Test shoot" : (b.name || (b.status === "busy" ? "Busy" : "—"));
  const role = (window.TEST_SHOOT_ROLES.find(([v]) => v === b.requesterRole) || [])[1];
  return role && (window.isTestShootType(b.type) || b.status === "meeting") ? `${name} · ${role}` : name;
};
// The studio's own days: a workshop, an assisting day, a meeting (v592). No contract.
window.isInternalEntry = (b) => !!b && ["workshop", "assisting", "meeting", "busy", "pencil"].includes(b.status);
/* Private notes on days (v597): "31st is Comic Con". The studio's own memory,
   kept in this browser ONLY, under its own key. It is deliberately not part of
   CALENDAR_SETTINGS or any booking: everything in those is published to a
   public file, and a note must never reach a client or a non-admin visitor.
   Nothing here blocks the day for clients (use Block for that). */
const PRIVATE_NOTES_KEY = "wps_private_day_notes";
window.privateNotes = () => {
  try {
    const o = JSON.parse(localStorage.getItem(PRIVATE_NOTES_KEY) || "{}");
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch (e) { return {}; }
};
window.privateNotesFor = (dateKey) => {
  const l = window.privateNotes()[dateKey];
  return Array.isArray(l) ? l.filter((n) => n && n.id && n.text) : [];
};
window.savePrivateNotes = (all) => {
  const clean = {};
  Object.keys(all || {}).forEach((k) => { const l = (all[k] || []).filter((n) => n && n.id && n.text); if (l.length) clean[k] = l; });
  try { localStorage.setItem(PRIVATE_NOTES_KEY, JSON.stringify(clean)); return true; } catch (e) { return false; }
};
window.addPrivateNote = (dateKey, text) => {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!dateKey || !t) return false;
  const all = window.privateNotes();
  all[dateKey] = [...window.privateNotesFor(dateKey), { id: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, at: Date.now() }];
  return window.savePrivateNotes(all);
};
window.removePrivateNote = (dateKey, id) => {
  const all = window.privateNotes();
  all[dateKey] = window.privateNotesFor(dateKey).filter((n) => n.id !== id);
  return window.savePrivateNotes(all);
};
// When and where, for the entries that have them: "11:00–12:30 · At the studio".
window.bookingWhenWhere = (b) => {
  if (!b) return "";
  const time = b.timeFrom ? (b.timeTo ? `${b.timeFrom}–${b.timeTo}` : b.timeFrom) : "";
  const where = b.status === "meeting"
    ? ({ studio: "At the studio", theirs: b.place ? `At their place · ${b.place}` : "At their place", call: "Call" })[b.meetWhere || "studio"]
    : (b.place || "");
  return [time, where, b.host ? `run by ${b.host}` : "", b.fee ? `fee ${b.fee}` : ""].filter(Boolean).join(" · ");
};
window.testShootRoleOptions = (selected) => `<option value="">Choose…</option>` + window.TEST_SHOOT_ROLES.map(([v, label]) => `<option value="${v}"${v === selected ? " selected" : ""}>${label}</option>`).join("");


/* ---- the dates a code works between ---- */

// One block shared by the promo and the invite creator forms, told apart by
// the id prefix ("newPromo" / "newInvite"). The end is a choice rather than a
// bare date box because "no end date" is the usual answer and an empty date
// input does not say so: it reads as a field someone forgot to fill in.
window.codeDatesFieldsHtml = function(prefix) {
  return `
    <div class="cx-section cx-dates">
      <h4>When it works</h4>
      <div class="cx-inline is-wrap">
        <label class="cx-field"><span class="cx-label">Starts</span><input type="date" id="${prefix}StartDate" /></label>
        <label class="cx-field"><span class="cx-label">Ends</span>
          <select id="${prefix}Ends" onchange="window.syncCodeEndsField('${prefix}')">
            <option value="open">When I switch it off</option>
            <option value="date">On a date</option>
          </select></label>
        <label class="cx-field" id="${prefix}EndDateWrap" style="display: none;"><span class="cx-label">Last day it works</span><input type="date" id="${prefix}EndDate" /></label>
      </div>
      <p class="cx-hint">A blank start means it works straight away. Dates are checked on the day the client books, not the day of the shoot, and both days count — a code ending on the 31st works all day on the 31st.</p>
    </div>
    <div class="cx-section cx-dates">
      <h4>Which shoot dates it allows</h4>
      <div class="cx-inline is-wrap">
        <label class="cx-field"><span class="cx-label">Shoot dates</span>
          <select id="${prefix}ShootMode" onchange="window.syncCodeShootField('${prefix}')">
            <option value="any">Any date</option>
            <option value="between">Only certain dates</option>
          </select></label>
        <label class="cx-field" id="${prefix}ShootFromWrap" style="display: none;"><span class="cx-label">From</span><input type="date" id="${prefix}ShootFrom" /></label>
        <label class="cx-field" id="${prefix}ShootToWrap" style="display: none;"><span class="cx-label">Until</span><input type="date" id="${prefix}ShootTo" /></label>
      </div>
      <p class="cx-hint">The days a client with this code may book their shoot on. Other days are greyed out in their date picker, with a note of the dates that are allowed. Fill in one end or both; both days count. This is separate from when the code itself works, above: a code can stop being usable on 30 October and still allow a shoot on 25 December. You are never held to it when you book as admin.</p>
      ${prefix === "newInvite" ? `<label class="cx-check" id="${prefix}AgreedWrap" style="display: none;"><input type="checkbox" id="${prefix}Agreed" /><span><b>Agreed by email</b> — you and this person agreed the date, so they can book it even if that month's test shoots are full. Use it only for a date you have agreed.</span></label>` : ""}
    
    </div>`;
};

window.syncCodeShootField = function(prefix) {
  const mode = document.getElementById(prefix + "ShootMode");
  const on = mode && mode.value === "between";
  ["ShootFromWrap", "ShootToWrap", "AgreedWrap"].forEach((id) => { const w = document.getElementById(prefix + id); if (w) w.style.display = on ? "" : "none"; });
  // "Agreed by email" only means anything with shoot dates set: hiding it clears it.
  const agreed = document.getElementById(prefix + "Agreed");
  if (agreed && !on) agreed.checked = false;
};

window.syncCodeEndsField = function(prefix) {
  const sel = document.getElementById(prefix + "Ends");
  const wrap = document.getElementById(prefix + "EndDateWrap");
  if (sel && wrap) wrap.style.display = sel.value === "date" ? "" : "none";
};

window.fillCodeDatesFields = function(prefix, entry) {
  const start = window.cleanCodeDate(entry && entry.startDate);
  const end = window.cleanCodeDate(entry && entry.endDate);
  const startEl = document.getElementById(prefix + "StartDate");
  const endsEl = document.getElementById(prefix + "Ends");
  const endEl = document.getElementById(prefix + "EndDate");
  if (startEl) startEl.value = start;
  if (endsEl) endsEl.value = end ? "date" : "open";
  if (endEl) endEl.value = end;
  window.syncCodeEndsField(prefix);
  const from = window.cleanCodeDate(entry && entry.shootFrom), to = window.cleanCodeDate(entry && entry.shootTo);
  const modeEl = document.getElementById(prefix + "ShootMode"), fromEl = document.getElementById(prefix + "ShootFrom"), toEl = document.getElementById(prefix + "ShootTo");
  if (modeEl) modeEl.value = from || to ? "between" : "any";
  if (fromEl) fromEl.value = from;
  if (toEl) toEl.value = to;
  const agreedEl = document.getElementById(prefix + "Agreed");
  if (agreedEl) agreedEl.checked = !!(entry && entry.allowFullMonth === true && (from || to));
  window.syncCodeShootField(prefix);
};

// { startDate, endDate } with "" for "not set", or null when the form was
// refused (the reason has already been shown).
window.readCodeDatesFields = function(prefix) {
  const startDate = window.cleanCodeDate(document.getElementById(prefix + "StartDate")?.value);
  const endsOnDate = document.getElementById(prefix + "Ends")?.value === "date";
  const endDate = endsOnDate ? window.cleanCodeDate(document.getElementById(prefix + "EndDate")?.value) : "";
  if (endsOnDate && !endDate) {
    alert("Pick the last day this code should work — or change Ends to \"When I switch it off\".");
    return null;
  }
  if (startDate && endDate && endDate < startDate) {
    alert(`The end date (${window.formatCodeDate(endDate)}) is before the start date (${window.formatCodeDate(startDate)}), so this code would never work.`);
    return null;
  }
  if (endDate && endDate < window.codeTodayKey()
      && !confirm(`${window.formatCodeDate(endDate)} has already passed, so nobody will be able to use this code. Save it anyway?`)) {
    return null;
  }
  // Which shoot dates it allows (v608). "Any date" writes nothing.
  let shootFrom = "", shootTo = "";
  if (document.getElementById(prefix + "ShootMode")?.value === "between") {
    shootFrom = window.cleanCodeDate(document.getElementById(prefix + "ShootFrom")?.value);
    shootTo = window.cleanCodeDate(document.getElementById(prefix + "ShootTo")?.value);
    if (!shootFrom && !shootTo) {
      alert("Pick the first day, the last day, or both for the shoot dates — or change it to \"Any date\".");
      return null;
    }
    if (shootFrom && shootTo && shootTo < shootFrom) {
      alert(`The last shoot date (${window.formatCodeDate(shootTo)}) is before the first (${window.formatCodeDate(shootFrom)}), so no date would be allowed.`);
      return null;
    }
    if (shootTo && shootTo < window.codeTodayKey()
        && !confirm(`${window.formatCodeDate(shootTo)} has already passed, so nobody could book a date with this code. Save it anyway?`)) {
      return null;
    }
  }
  // A place agreed by email (v613): only with shoot dates, only on an invite code.
  const allowFullMonth = !!(shootFrom || shootTo) && !!document.getElementById(prefix + "Agreed")?.checked;
  return { startDate, endDate, shootFrom, shootTo, allowFullMonth };
};

// The allowed shoot dates in words, for a code's card and the sentence under its form. Empty for any date.
window.codeShootLine = function(entry) {
  const words = window.shootWindowWords(entry);
  return words ? `Shoots ${words}` : "";
};

// The dates in words, for the line under a code on its card. Empty when the
// code carries no dates, which is most of them.
window.codeDatesLine = function(entry) {
  const start = window.cleanCodeDate(entry && entry.startDate);
  const end = window.cleanCodeDate(entry && entry.endDate);
  if (start && end) return `Works ${window.formatCodeDate(start)} – ${window.formatCodeDate(end)}`;
  if (start) return `Works from ${window.formatCodeDate(start)}, until you switch it off`;
  if (end) return `Works until ${window.formatCodeDate(end)}`;
  return "";
};

// The state badge on a code's card. A live code gets none — the card stays as
// quiet as it was — so a badge always means "clients cannot use this today".
window.codeStatusBadgeHtml = function(entry) {
  const st = window.codeStatus(entry);
  const pill = (cls, text, title) => `<span class="cx-live is-${cls}" title="${title}">${text}</span>`;
  if (st === "off") return pill("off", "OFF", "Switched off — clients cannot use this code");
  if (st === "early") return pill("early", "NOT STARTED", "Clients cannot use this code until its start date");
  if (st === "ended") return pill("ended", "ENDED", "Past its end date — clients cannot use this code. Edit it to set a new end date.");
  return "";
};


/* ---- what a code looks like on the live site ---- */

// The one place a code on this computer is turned into what the live site
// holds for it: its fingerprint instead of its name, and the name taken out
// of its label, or the label would give it away (Sep 2026 audit, B10). The
// publish writes this and the live badge on each code compares against it,
// so the two cannot disagree about what "the same code" means.
window.publishedPromoEntry = function(k, v) {
  if (window.isCodeFingerprint(k)) return [k, v];
  const label = (v && typeof v.label === "string") ? v.label.replace(new RegExp("\\s*\\(" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\)\\s*$", "i"), "") : v && v.label;
  return [window.codeFingerprint(k), { ...v, ...(label !== undefined ? { label } : {}) }];
};
window.publishedInviteEntry = (c) => (c && typeof c === "object")
  ? { ...c, code: window.isCodeFingerprint(c.code) ? c.code : window.codeFingerprint(c.code) }
  : c;

// Codes deleted (or renamed) on this computer that may still be live, by
// fingerprint, with the name they had here — so the panel can say "you
// removed this, it still works until you publish" and put it back by its
// own name. Nothing here is ever published.
const CODES_REMOVED_KEY = "wps_codes_removed_here";
window.codesRemovedHere = function() {
  try {
    const v = JSON.parse(localStorage.getItem(CODES_REMOVED_KEY) || "null");
    return { promo: (v && v.promo) || {}, invite: (v && v.invite) || {} };
  } catch (e) { return { promo: {}, invite: {} }; }
};
window.setCodeRemovedHere = function(kind, code, removed) {
  if (!code) return;
  const fp = (window.isCodeFingerprint(code) ? String(code) : window.codeFingerprint(code)).toLowerCase();
  const all = window.codesRemovedHere();
  if (removed) all[kind][fp] = window.isCodeFingerprint(code) ? "" : String(code);
  else delete all[kind][fp];
  try { localStorage.setItem(CODES_REMOVED_KEY, JSON.stringify(all)); } catch (e) {}
};


/* The free-extras tick boxes on a code's form (Dec 2026): put to match a code when its form opens, and read back as the
   list of extra ids when it is saved. Only an extra the studio still offers has a box, so one it has deleted since
   drops off the code the next time that code is saved. */
window.fillFreeExtrasBoxes = function(prefix, entry) {
  const ids = window.cleanFreeExtras(entry && entry.freeExtras);
  document.querySelectorAll(`input[data-free-extra][id^="${prefix}Free_"]`).forEach((box) => { box.checked = ids.includes(box.dataset.freeExtra); });
};
window.readFreeExtrasBoxes = function(prefix) {
  return window.cleanFreeExtras([...document.querySelectorAll(`input[data-free-extra][id^="${prefix}Free_"]`)].filter((b) => b.checked).map((b) => b.dataset.freeExtra));
};
// The ticked extras' names, for the sentence under a form.
window.freeExtrasBoxNames = function(prefix) {
  const offered = window.bkoptGet ? window.bkoptGet().addons : [];
  return window.readFreeExtrasBoxes(prefix).map((id) => (offered.find((a) => a.id === id) || {}).label).filter(Boolean);
};


/* ---- Your studio: one space, or several (Dec 2026) ----
   The first space is the studio as it has always been. More can be added, each with its own name, area, room size and
   hours, and its own cost. An added space starts CLOSED: it is kept on this computer and shown to no client until it is
   ticked open and published ("i dont have a studio space so i dont want to make it live as of now for clients to
   book"). A cost counts only once its own tick is on, and then it stands in for the studio fee at that space. */
window.yourStudioSpaceHtml = function (sp, index) {
  const e = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const t24 = (s) => { const m = /^(\d{1,2}):(\d\d) (AM|PM)$/.exec(s || ""); if (!m) return ""; let h = +m[1] % 12; if (m[3] === "PM") h += 12; return `${String(h).padStart(2, "0")}:${m[2]}`; };
  const main = index === 0;
  const first = window.getStudioRoot();
  const hoursOf = (sp.sameHours && !main) ? first : sp;
  const num = (v) => (v === null || v === undefined ? "" : v);
  const note = "font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.45;";
  const kindControl = main
    ? `<div role="radiogroup" aria-label="What the studio is" style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px;">${[["home", "A home studio", "Your home. The contract says it is a private residence, and the full address is shared only once a booking is confirmed."], ["own", "A studio space of your own", "Named below in place of “home studio”. The private-residence lines are left out."]].map(([k, title, text]) => `<label class="studio-kind" style="flex: 1 1 220px; display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; background: var(--bone);"><input type="radio" class="sp-kind" name="spKind_main" value="${k}" ${sp.kind === k ? "checked" : ""} style="margin-top: 3px;" /><span><strong style="display: block; font-size: var(--font-sm);">${title}</strong><span style="${note}">${text}</span></span></label>`).join("")}</div>`
    : `<label class="field" style="margin: 0 0 12px; max-width: 360px;"><span>What it is</span><select class="sp-kind"><option value="own" ${sp.kind === "own" ? "selected" : ""}>A studio space of your own</option><option value="home" ${sp.kind === "home" ? "selected" : ""}>A home studio</option></select></label>`;
  const status = main ? `<span class="sp-badge" style="${note} font-weight: 700;">Open to clients</span>`
    : `<span class="sp-badge" style="${note} font-weight: 700; color: ${sp.open ? "#059669" : "#b45309"};">${sp.open ? "Open to clients" : "Closed — clients cannot see this"}</span>`;
  return `<div class="studio-space" data-space="${e(main ? "main" : sp.id)}" style="${main ? "" : "margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line);"}">
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px;">
      <strong style="font-size: var(--font-sm);">${main ? "The studio" : `Another space`}</strong>
      <span style="display: flex; align-items: center; gap: 12px;">${status}${main ? "" : `<button type="button" class="admin-cal-btn sp-remove" style="padding: 4px 10px;">Remove</button>`}</span>
    </div>
    ${kindControl}
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 14px; align-items: end;">
      <label class="field" style="margin: 0;"><span>Its name</span><input type="text" class="sp-name" maxlength="60" value="${e(sp.name)}" placeholder="${sp.kind === "own" || !main ? "e.g. nerdyphotographer.in studio" : "Home studio"}" /></label>
      <label class="field" style="margin: 0;"><span>Area shown on the site</span><input type="text" class="sp-area" maxlength="80" value="${e(sp.area)}" placeholder="e.g. Sector 46, Noida" /></label>
      <label class="field" style="margin: 0;"><span>People the room holds, you included</span><input type="number" class="sp-cap" min="2" max="50" step="1" value="${sp.capacity}" /></label>
    </div>
    ${main ? "" : `<label style="display: flex; gap: 8px; align-items: center; margin: 12px 0 0; font-size: var(--font-sm); cursor: pointer;"><input type="checkbox" class="sp-same" ${sp.sameHours ? "checked" : ""} /> Same hours as the first space</label>`}
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 14px; align-items: end; margin-top: 10px;">
      <label class="field" style="margin: 0;"><span>Sessions start from <span style="font-weight: 400; margin-left: 6px;">(optional)</span></span><input type="time" class="sp-start" value="${t24(hoursOf.startBy)}" ${!main && sp.sameHours ? "disabled" : ""} style="height: 42px; box-sizing: border-box;" /></label>
      <label class="field" style="margin: 0;"><span>Sessions finish by</span><input type="time" class="sp-finish" value="${t24(hoursOf.finishBy) || "19:00"}" ${!main && sp.sameHours ? "disabled" : ""} style="height: 42px; box-sizing: border-box;" /></label>
    </div>
    <p style="${note} margin: 6px 0 0;">${main ? "The area only — never a street or flat number. The full address goes to a client once their booking is confirmed. " : ""}On the booking page a client cannot choose a session that begins before the start time or ends after the finish time. Leave the start empty for no earliest time.</p>
    ${main ? `<p style="${note} margin: 8px 0 0;">The studio fee for this space is set under <strong>Prices &amp; codes</strong>.</p>` : `
    <div style="margin-top: 12px; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--bone);">
      <strong style="font-size: var(--font-sm);">Its own cost</strong>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px 14px; align-items: end; margin-top: 8px;">
        <label class="field" style="margin: 0;"><span>For paid shoots (₹)</span><input type="number" class="sp-cost" min="0" step="500" value="${num(sp.cost)}" placeholder="e.g. 3000" /></label>
        <label class="field" style="margin: 0;"><span>For test shoots (₹)</span><input type="number" class="sp-cost-tfp" min="0" step="500" value="${num(sp.costTfp)}" placeholder="blank = same" /></label>
      </div>
      <label style="display: flex; gap: 8px; align-items: flex-start; margin: 10px 0 0; font-size: var(--font-sm); cursor: pointer;"><input type="checkbox" class="sp-showcost" ${sp.showCost ? "checked" : ""} style="margin-top: 3px;" /> <span>Use this cost and show it on the booking page<br><span style="${note}">Ticked, the cost replaces the studio fee at this space (a package's own studio fee still comes first). Not ticked, the cost is only kept here. A test shoot is paid in full before the shoot day.</span></span></label>
    </div>
    <label style="display: flex; gap: 8px; align-items: flex-start; margin: 14px 0 0; font-size: var(--font-sm); cursor: pointer; font-weight: 700;"><input type="checkbox" class="sp-open" ${sp.open ? "checked" : ""} style="margin-top: 3px;" /> <span>Open to clients on the booking page<br><span style="${note} font-weight: 400;">Off: this space stays on this computer and nothing about it is published. Clients see it only once this is ticked, saved and published.</span></span></label>`}
    <div class="sp-preview" aria-live="polite" style="margin-top: 12px; padding: 12px 14px; border-radius: 10px; background: var(--paper); border: 1px dashed var(--line); font-size: var(--font-xs); line-height: 1.55;">${window.yourStudioPreview(sp, hoursOf)}</div>
  </div>`;
};
window.yourStudioPreview = function (sp, hoursOf) {
  const e = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const st = { kind: sp.kind, name: sp.name, area: sp.area || window.STUDIO_DEFAULTS.area, capacity: sp.capacity, startBy: hoursOf.startBy || "", finishBy: hoursOf.finishBy || "7:00 PM", more: [] };
  return `${window.studioPreviewHtml(st)}<br><strong>Hours:</strong> ${e(st.startBy ? `${st.startBy} – ${st.finishBy}` : `no earliest time, finish by ${st.finishBy}`)}`;
};
window.yourStudioHtml = function () {
  const root = window.getStudioRoot();
  const spaces = [root, ...root.more, ...window.getStudioDrafts()];
  const room = spaces.length - 1 < window.MAX_MORE_SPACES;
  return `<div class="admin-panel-head">Your studio</div>
    <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 8px 0 12px;">Where a shoot happens when a client chooses the studio. Its name and area appear on the booking page, in the quote and in the contract a client agrees to. Contracts already agreed keep the words they were agreed with. You can add more spaces; each keeps its own hours and cost, and stays hidden from clients until you open it.</p>
    <div id="studioSpaces">${spaces.map((sp, i) => window.yourStudioSpaceHtml(sp, i)).join("")}</div>
    <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 16px;">
      <button type="button" class="admin-cal-btn" id="spacesAddBtn" ${room ? "" : "disabled"}>+ Add another space</button>
      <button type="button" class="admin-cal-btn" id="spacesSaveBtn" style="font-weight: 800;">Save studio details</button>
      <span id="spacesSaved" role="status" aria-live="polite" style="font-size: var(--font-xs); color: var(--ink-soft);">Then publish to put it on the site.</span>
    </div>`;
};
// Reads the spaces on screen into { first, more[], drafts[] }, or a sentence saying what is wrong.
window.readYourStudio = function () {
  const host = document.getElementById("your-studio");
  if (!host) return { error: "The studio form is not on this page." };
  const to12 = (v) => { const m = /^(\d{1,2}):(\d\d)$/.exec(v || ""); if (!m) return ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`; };
  const money = (el) => { const raw = ((el && el.value) || "").trim(); if (raw === "") return { v: null }; const n = Number(raw); return Number.isFinite(n) && n >= 0 ? { v: Math.round(n) } : { bad: true }; };
  const blocks = [...host.querySelectorAll(".studio-space")];
  const q = (b, s) => b.querySelector(s);
  const mainBlock = blocks.find((b) => b.dataset.space === "main");
  const prev = window.getStudioRoot();
  const first = {
    kind: (q(mainBlock, ".sp-kind:checked") || {}).value === "own" ? "own" : "home",
    name: q(mainBlock, ".sp-name").value,
    area: q(mainBlock, ".sp-area").value,
    capacity: q(mainBlock, ".sp-cap").value,
    startBy: to12(q(mainBlock, ".sp-start").value),
    finishBy: to12(q(mainBlock, ".sp-finish").value) || prev.finishBy
  };
  const firstClean = window.cleanStudio({ ...first, more: [] });
  const more = [], drafts = [], labels = new Set([window.studioLabel(firstClean).toLowerCase()]);
  let n = 0;
  for (const b of blocks.filter((x) => x !== mainBlock)) {
    n++;
    const nm = q(b, ".sp-name").value.trim();
    const open = q(b, ".sp-open").checked, showCost = q(b, ".sp-showcost").checked;
    const cost = money(q(b, ".sp-cost")), costTfp = money(q(b, ".sp-cost-tfp"));
    if (cost.bad || costTfp.bad) return { error: `Space ${n + 1}: a cost must be a number, or empty.` };
    if (showCost && cost.v === null) return { error: `Space ${n + 1}: type its cost for paid shoots, or untick “Use this cost and show it”.` };
    if (open && !nm) return { error: `Space ${n + 1}: give it a name before opening it to clients.` };
    const sameHours = q(b, ".sp-same").checked;
    const sp = window.cleanSpace({
      id: b.dataset.space, kind: q(b, ".sp-kind").value, name: nm, area: q(b, ".sp-area").value, capacity: q(b, ".sp-cap").value,
      sameHours, startBy: sameHours ? "" : to12(q(b, ".sp-start").value), finishBy: sameHours ? "" : to12(q(b, ".sp-finish").value),
      cost: cost.v, costTfp: costTfp.v, showCost, open
    });
    if (nm) {
      const label = window.studioLabel(sp).toLowerCase();
      if (labels.has(label)) return { error: `Space ${n + 1}: another space already has the name and area “${window.studioLabel(sp)}”. Change one of them.` };
      labels.add(label);
    }
    (open ? more : drafts).push(sp);
  }
  return { first, more, drafts };
};
window.saveYourStudio = function () {
  const say = (t, ok) => { const el = document.getElementById("spacesSaved"); if (el) { el.textContent = t; el.style.color = ok ? "#059669" : "#b45309"; } if (window.toast) window.toast(t); };
  const r = window.readYourStudio();
  if (r.error) { say(r.error, false); return false; }
  const next = window.cleanStudio({ ...r.first, more: r.more });
  try {
    localStorage.setItem("wps_studio", JSON.stringify(next));
    localStorage.setItem("wps_studio_drafts", JSON.stringify(r.drafts));
  } catch (err) { say("Not saved: this browser's storage for the site is full.", false); return false; }
  window.stampSetting("wps_studio");
  const nOpen = next.more.length, nClosed = r.drafts.length;
  const msg = `✓ Saved on this computer. ${nOpen ? `${nOpen} extra space${nOpen === 1 ? " is" : "s are"} open to clients once you press Publish now. ` : "Press Publish now to show a change on the site. "}${nClosed ? `${nClosed} closed space${nClosed === 1 ? " stays" : "s stay"} on this computer only and ${nClosed === 1 ? "is" : "are"} never published.` : ""}`.trim();
  const host = document.getElementById("your-studio");
  if (host) host.innerHTML = window.yourStudioHtml();
  say(msg, true);
  return true;
};
window.wireYourStudio = function () {
  const host = document.getElementById("your-studio");
  if (!host || host.dataset.wired === "1") return;
  host.dataset.wired = "1";
  const to12 = (v) => { const m = /^(\d{1,2}):(\d\d)$/.exec(v || ""); if (!m) return ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`; };
  const repaint = (b) => {
    if (!b) return;
    const q = (s) => b.querySelector(s), main = b.dataset.space === "main";
    const mainBlock = host.querySelector('.studio-space[data-space="main"]');
    const same = main ? false : q(".sp-same").checked;
    // "Same hours": the fields show, and follow, the first space's.
    if (!main) {
      const from = same ? mainBlock : b;
      if (same) { q(".sp-start").value = mainBlock.querySelector(".sp-start").value; q(".sp-finish").value = mainBlock.querySelector(".sp-finish").value; }
      q(".sp-start").disabled = same; q(".sp-finish").disabled = same;
      const open = q(".sp-open").checked, badge = q(".sp-badge");
      if (badge) { badge.textContent = open ? "Open to clients" : "Closed — clients cannot see this"; badge.style.color = open ? "#059669" : "#b45309"; }
    }
    const kindEl = main ? q(".sp-kind:checked") : q(".sp-kind");
    const st = { kind: kindEl && kindEl.value === "own" ? "own" : "home", name: q(".sp-name").value.trim(), area: q(".sp-area").value.trim(), capacity: Number(q(".sp-cap").value) || 3, startBy: to12(q(".sp-start").value), finishBy: to12(q(".sp-finish").value) };
    const clean = window.cleanStudio({ ...st, more: [] });
    const box = q(".sp-preview");
    if (box && clean) box.innerHTML = window.yourStudioPreview(clean, { startBy: st.startBy, finishBy: st.finishBy || clean.finishBy });
    if (main) host.querySelectorAll('.studio-space:not([data-space="main"])').forEach((x) => { if (x !== b && x.querySelector(".sp-same").checked) repaint(x); });
  };
  host.addEventListener("input", (e) => repaint(e.target.closest(".studio-space")));
  host.addEventListener("change", (e) => repaint(e.target.closest(".studio-space")));
  host.addEventListener("click", (e) => {
    if (e.target.closest("#spacesSaveBtn")) { window.saveYourStudio(); return; }
    if (e.target.closest("#spacesAddBtn")) {
      const list = host.querySelector("#studioSpaces");
      if (list.querySelectorAll(".studio-space").length - 1 >= window.MAX_MORE_SPACES) return;
      const fresh = window.cleanSpace({ kind: "own", name: "", area: window.getStudioRoot().area, capacity: 3, sameHours: true, open: false });
      list.insertAdjacentHTML("beforeend", window.yourStudioSpaceHtml(fresh, 1));
      const added = list.lastElementChild;
      if (list.querySelectorAll(".studio-space").length - 1 >= window.MAX_MORE_SPACES) host.querySelector("#spacesAddBtn").disabled = true;
      const say = document.getElementById("spacesSaved"); if (say) { say.textContent = "New space added below. It stays closed to clients. Press Save studio details to keep it."; say.style.color = "#b45309"; }
      added.querySelector(".sp-name")?.focus();
      return;
    }
    const rm = e.target.closest(".sp-remove");
    if (rm) {
      const b = rm.closest(".studio-space"), nm = (b.querySelector(".sp-name").value || "this space").trim();
      if (!confirm(`Remove ${nm}? It goes when you press Save studio details.`)) return;
      b.remove();
      const add = host.querySelector("#spacesAddBtn"); if (add) add.disabled = false;
      const say = document.getElementById("spacesSaved"); if (say) { say.textContent = "Removed. Press Save studio details to keep the change."; say.style.color = "#b45309"; }
    }
  });
};


/* ---- promo CRUD ---- */

window.addNewAdminPromoCode = function() {
  window.openPromoCodeModal();
};

window.editAdminPromoCode = function(codeKey) {
  window.openPromoCodeModal(codeKey);
};

// Same promise persistAdminInviteCodes makes for invites. A promo edit used to
// live in memory until Save & push live was pressed, so a reload — or simply
// not finding the button — lost it without a word.
window.persistAdminPromoCodes = function() {
  try {
    if (!window.adminDraftPromoCodes || typeof window.adminDraftPromoCodes !== "object") return false;
    localStorage.setItem("wps_custom_promo_codes", JSON.stringify(window.adminDraftPromoCodes));
    stampSetting("wps_custom_promo_codes");
    return true;
  } catch (e) {
    return false;
  }
};

window.toggleAdminPromoActive = function(codeName) {
  const codes = window.getAdminPromoCodes();
  const entry = codes[codeName];
  if (!entry) return;
  const nowOn = !window.promoCodeIsActive(entry);
  codes[codeName] = { ...entry, active: nowOn };
  window.adminDraftPromoCodes = { ...codes };
  window.persistAdminPromoCodes();
  markCodesUnpublished();
  if (typeof toast === "function") toast(`🎟️ '${codeName}' ${nowOn ? "switched on" : "switched off"}. Press "Publish now" to make it live.`);
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
};

window.deleteAdminPromoCode = function(codeName) {
  if (confirm(`Remove promo code '${codeName}' from draft?`)) {
    const currentCodes = window.getAdminPromoCodes();
    delete currentCodes[codeName];
    window.setCodeRemovedHere("promo", codeName, true);
    window.adminDraftPromoCodes = { ...currentCodes };
    window.persistAdminPromoCodes();
    markCodesUnpublished();
    if (typeof toast === "function") toast(`🗑️ Promo code '${codeName}' removed. Press "Publish now" to make it live.`);
    if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  }
};

// Opens the inline promo-code creator form (rendered hidden inside the admin
// promo grid) in "create" or "edit" mode. codeKey naming an existing code →
// edit that code with fields prefilled (rename allowed). These open/save
// functions were referenced by every Add/Edit button but never existed, so
// all promo & invite CRUD buttons threw TypeErrors and did nothing.
window.openPromoCodeModal = function(codeKey) {
  const form = document.getElementById("promoCreatorForm");
  if (!form) { alert("Open the Calendar admin page to manage promo codes."); return; }
  const codes = window.getAdminPromoCodes();
  const editing = codeKey && codes[codeKey] ? codeKey : null;
  window._editingPromoKey = editing;

  const title = document.getElementById("promoCreatorFormTitle");
  const nameEl = document.getElementById("newPromoName");
  const typeEl = document.getElementById("newPromoType");
  const valEl = document.getElementById("newPromoVal");
  const descEl = document.getElementById("newPromoDesc");
  /* A code made on another device is held here as its fingerprint (the
     readable code never leaves the device it was made on). Its name can't be
     shown or changed, but everything else about it can be edited — the form
     used to refuse the fingerprint as "not a code", so no such code could be
     edited or published at all (Sep 29 2026, P0). */
  const fp = !!(editing && window.isCodeFingerprint(editing));
  if (title) title.textContent = editing ? `Edit promo code — ${fp ? "made on another device" : editing}` : "New promo code";
  const entry = editing ? codes[editing] : null;
  if (nameEl) { nameEl.value = fp ? window.codeForDisplay(editing) : (editing || ""); nameEl.readOnly = fp; nameEl.title = fp ? "Made on another device: its name can only be seen there. Everything else here can be changed." : ""; }
  // 'in' rather than truthiness: a home-studio-only code can legitimately
  // store a package value of 0, which || would treat the same as "absent"
  // and blank out on reopen — then reject the next save as not-a-number.
  if (typeEl) typeEl.value = entry && ('flat' in entry) ? "flat" : "pct";
  if (valEl) valEl.value = entry ? String((('flat' in entry) ? entry.flat : entry.pct) ?? "") : "";
  if (descEl) descEl.value = entry ? (entry.label || "") : "";
  const promoDelivEl = document.getElementById("newPromoDeliverables");
  if (promoDelivEl) promoDelivEl.value = entry ? (entry.deliverables || "") : "";
  window.fillFreeExtrasBoxes("newPromo", entry);
  // Carry the existing add-on rule into the form; without this, editing a code
  // to fix a typo would quietly demote it to package-only.
  const addonsEl = document.getElementById("newPromoIncludeAddons");
  if (addonsEl) addonsEl.checked = !!(entry && entry.includeAddons);
  const hsTypeEl = document.getElementById("newPromoHomeStudioType");
  const hsValEl = document.getElementById("newPromoHomeStudioVal");
  const hsDiscount = window.getPromoHomeStudioDiscount(entry);
  if (hsTypeEl) hsTypeEl.value = hsDiscount.type;
  if (hsValEl) hsValEl.value = (hsDiscount.type === "flat" || hsDiscount.type === "pct" || hsDiscount.type === "fixed") ? (hsDiscount.value ?? "") : "";
  // Without this, reopening a switched-off code to fix a typo would quietly
  // switch it back on.
  const activeEl = document.getElementById("newPromoActive");
  if (activeEl) activeEl.checked = entry ? window.promoCodeIsActive(entry) : true;
  window.fillCodeDatesFields("newPromo", entry);
  if (typeof window.togglePromoHomeStudioValField === "function") window.togglePromoHomeStudioValField();
  if (typeof window.paintPromoFormSummary === "function") window.paintPromoFormSummary();

  form.style.display = "block";
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  if (nameEl) nameEl.focus();
};


/* The per-line type editor in the Portfolio PDF panel. Rows are generated from
   window.PDF_TYPE_ROLES — the same list pdf-tools.js draws from — so a role
   added there appears here with no second edit. */
const pdfEsc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
window.renderPdfTypeEditor = function(host) {
  host = host || document.getElementById("pdfTypeRows");
  if (!host || !window.PDF_TYPE_ROLES) return;
  const cur = (window.getPortfolioPdfSettings() || {}).type || window.defaultPdfType();
  const fams = window.PDF_TYPE_FAMILIES || {};
  const cell = "padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--paper); color: var(--ink); font-size: var(--font-xs); font-family: inherit;";
  const swatch = "width: 34px; height: 30px; padding: 0; border: 1px solid var(--line); border-radius: 6px; background: none; cursor: pointer;";
  /* Every row has the same columns in the same order — typeface, weight,
     align, size, panel, colour — with an empty cell where a line has no such
     control. Rows used to carry only their own controls and each found its
     own layout, so the columns wandered from row to row and some rows wrapped
     a colour swatch onto a line of its own (the owner, Sep 25 2026). */
  const blank = '<span class="pdf-type-blank" aria-hidden="true"></span>';
  const head = `<div class="pdf-type-row pdf-type-head" aria-hidden="true"><span></span><span>Typeface</span><span>Weight</span><span>Line up</span><span>Size mm</span><span>Panel</span><span>Colour</span></div>`;
  host.innerHTML = head + window.PDF_TYPE_ROLES.map((r) => {
    const v = cur[r.key] || {};
    const isAuto = v.color === "auto";
    return `<div class="pdf-type-row" data-role="${pdfEsc(r.key)}"${r.aligns ? ' data-aligns="1"' : ""}${r.fills ? ' data-fills="1"' : ""}>
      <div class="pdf-type-what">
        <strong style="font-size: var(--font-xs); color: var(--ink);">${pdfEsc(r.label)}</strong>
        ${r.note ? `<span style="display: block; font-size: var(--font-xs); color: var(--ink-soft);">${pdfEsc(r.note)}</span>` : ""}
      </div>
      <select data-f="family" style="${cell}" aria-label="Typeface for ${pdfEsc(r.label)}">
        ${Object.entries(fams).map(([k, f]) => `<option value="${pdfEsc(k)}"${v.family === k ? " selected" : ""}>${pdfEsc(f.label)}</option>`).join("")}
      </select>
      <select data-f="weight" style="${cell}" aria-label="Weight for ${pdfEsc(r.label)}">
        ${(window.PDF_TYPE_WEIGHTS || []).map((w) => `<option value="${w}"${Number(v.weight) === w ? " selected" : ""}>${w === 400 ? "Regular" : w === 500 ? "Medium" : w === 600 ? "Semibold" : w === 700 ? "Bold" : "Heavy"}</option>`).join("")}
      </select>
      ${r.aligns ? `<select data-f="align" style="${cell}" aria-label="How ${pdfEsc(r.label)} line up in their cell">
        ${[["left", "Left"], ["centre", "Centre"], ["right", "Right"]].map(([k, lbl]) => `<option value="${k}"${(v.align || "left") === k ? " selected" : ""}>${lbl}</option>`).join("")}
      </select>` : blank}
      ${r.sized
        ? `<input type="number" data-f="size" min="1" max="20" step="0.1" value="${v.size != null ? v.size : ""}" style="${cell}" aria-label="Size in millimetres for ${pdfEsc(r.label)}" />`
        : `<span class="pdf-type-fitted">fitted</span>`}
      ${r.fills ? `<span class="pdf-type-colour">
        <select data-f="fillmode" style="${cell}" aria-label="The panel behind ${pdfEsc(r.label)}">
          <option value="auto"${(v.fill || "auto") === "auto" ? " selected" : ""}>Auto</option>
          <option value="none"${v.fill === "none" ? " selected" : ""}>None</option>
          <option value="custom"${v.fill && v.fill !== "auto" && v.fill !== "none" ? " selected" : ""}>Pick</option>
        </select>
        <input type="color" data-f="fill" value="${pdfEsc(v.fill && v.fill !== "auto" && v.fill !== "none" ? v.fill : "#ffffff")}"${(!v.fill || v.fill === "auto" || v.fill === "none") ? " disabled" : ""} style="${swatch}" aria-label="Panel colour behind ${pdfEsc(r.label)}" />
      </span>` : blank}
      <span class="pdf-type-colour">
        <input type="color" data-f="color" value="${pdfEsc(isAuto ? "#000000" : (v.color || "#000000"))}" ${isAuto ? "disabled" : ""} style="${swatch}" aria-label="Colour for ${pdfEsc(r.label)}" />
        ${r.adaptive ? `<label class="pdf-type-auto" title="On the cover this line sits over a photograph, so the PDF picks a colour that stays readable."><input type="checkbox" data-f="auto"${isAuto ? " checked" : ""} /> auto</label>` : ""}
      </span>
    </div>`;
  }).join("");
  // The panel's own swatch is only live when the studio picks a colour.
  host.querySelectorAll('select[data-f="fillmode"]').forEach((sel) => {
    sel.addEventListener("change", () => {
      const sw = sel.closest(".pdf-type-row").querySelector('input[data-f="fill"]');
      if (sw) sw.disabled = sel.value !== "custom";
    });
  });
  host.querySelectorAll('input[data-f="auto"]').forEach((box) => {
    box.addEventListener("change", () => {
      const swatch = box.closest(".pdf-type-row").querySelector('input[data-f="color"]');
      if (swatch) swatch.disabled = box.checked;
    });
  });
};

/* A frame just inside the edge of every page. Off by default — the pages are
   designed to run to the paper — so this row sits apart from the type rows. */
window.renderPdfBorderEditor = function(host) {
  host = host || document.getElementById("pdfBorderRow");
  if (!host) return;
  const b = (window.getPortfolioPdfSettings() || {}).border || window.DEFAULT_PDF_BORDER || {};
  const cell = "padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--paper); color: var(--ink); font-size: var(--font-xs); font-family: inherit;";
  // Two rows on the same columns as the type rows above them.
  host.innerHTML = `<div class="pdf-type-row">
    <div class="pdf-type-what">
      <strong style="font-size: var(--font-xs); color: var(--ink);">A border round the page</strong>
      <span style="display: block; font-size: var(--font-xs); color: var(--ink-soft);">Thickness and how far in, in millimetres</span>
    </div>
    <label class="pdf-type-check"><input type="checkbox" id="pdfBorderOn"${b.on ? " checked" : ""} /> Draw it</label>
    <label class="pdf-type-num"><span>Thickness</span><input type="number" id="pdfBorderWidth" min="0.1" max="4" step="0.1" value="${b.width}" style="${cell}" aria-label="Border thickness in millimetres" /></label>
    <label class="pdf-type-num"><span>In from edge</span><input type="number" id="pdfBorderInset" min="0" max="20" step="0.5" value="${b.inset}" style="${cell}" aria-label="How far in from the edge, in millimetres" /></label>
    <span class="pdf-type-blank" aria-hidden="true"></span>
    <span class="pdf-type-blank" aria-hidden="true"></span>
    <span class="pdf-type-colour"><input type="color" id="pdfBorderColor" value="${pdfEsc(b.color || "#141416")}" style="width: 34px; height: 30px; padding: 0; border: 1px solid var(--line); border-radius: 6px; background: none; cursor: pointer;" aria-label="Border colour" /></span>
  </div>
  <div class="pdf-type-row">
    <div class="pdf-type-what">
      <strong style="font-size: var(--font-xs); color: var(--ink);">A line round each photo</strong>
      <span style="display: block; font-size: var(--font-xs); color: var(--ink-soft);">A hairline that gives a photo shot on white an edge against the paper</span>
    </div>
    <label class="pdf-type-check"><input type="checkbox" id="pdfPhotoLines"${b.photoLines === false ? "" : " checked"} /> Draw it</label>
  </div>`;
};

window.readPdfBorderEditor = function(host) {
  host = host || document.getElementById("pdfBorderRow");
  const on = host && host.querySelector("#pdfBorderOn");
  if (!on) return null;
  const num = (id, fallback) => { const el = host.querySelector("#" + id); const n = el ? Number(el.value) : NaN; return Number.isFinite(n) ? n : fallback; };
  const d = window.DEFAULT_PDF_BORDER || { width: 0.5, inset: 6, color: "#141416" };
  const lines = host.querySelector("#pdfPhotoLines");
  return {
    on: on.checked,
    ...(lines && !lines.checked ? { photoLines: false } : {}),
    width: num("pdfBorderWidth", d.width),
    inset: num("pdfBorderInset", d.inset),
    color: (host.querySelector("#pdfBorderColor") || {}).value || d.color
  };
};

// What the rows currently say, in the shape getPortfolioPdfSettings stores.
window.readPdfTypeEditor = function(host) {
  host = host || document.getElementById("pdfTypeRows");
  if (!host || !host.children.length) return null;
  const out = {};
  host.querySelectorAll(".pdf-type-row").forEach((row) => {
    const get = (f) => row.querySelector(`[data-f="${f}"]`);
    const auto = get("auto");
    const size = get("size");
    const t = {
      family: get("family") ? get("family").value : undefined,
      weight: get("weight") ? Number(get("weight").value) : undefined,
      color: auto && auto.checked ? "auto" : (get("color") ? get("color").value : undefined)
    };
    if (size && size.value.trim() !== "") t.size = Number(size.value);
    const align = get("align");
    if (align) t.align = align.value;
    const mode = get("fillmode");
    if (mode) t.fill = mode.value === "custom" ? (get("fill") ? get("fill").value : "#ffffff") : mode.value;
    out[row.dataset.role] = t;
  });
  return out;
};

// Returns true once the code is saved, so "Save & push live" can tell a saved
// form from a refused one.
window.saveNewPromoCodeFromForm = function() {
  const fpKey = window._editingPromoKey && window.isCodeFingerprint(window._editingPromoKey) ? window._editingPromoKey : null;
  const name = fpKey || (document.getElementById("newPromoName")?.value || "").trim().toUpperCase();
  const type = document.getElementById("newPromoType")?.value === "flat" ? "flat" : "pct";
  const val = Math.round(Number(document.getElementById("newPromoVal")?.value));
  const desc = (document.getElementById("newPromoDesc")?.value || "").trim();
  // This code's own deliverables, in place of the package's (v588). Written only when set.
  const deliverables = window.cleanDeliverables(document.getElementById("newPromoDeliverables")?.value);
  // The extra deliverables this code gives free (Dec 2026). Written only when some are ticked.
  const freeExtras = window.readFreeExtrasBoxes("newPromo");
  const hsType = document.getElementById("newPromoHomeStudioType")?.value || "none";

  if (!fpKey && !/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(name)) {
    alert("Enter a promo code of 2–24 letters, numbers, dashes or underscores (e.g. SUMMER30).");
    return;
  }
  // A code that exists only to compensate the home studio rental has nothing
  // to say here, so a package value of 0 is allowed — but only when the home
  // studio discount below actually does something, or the code would be a
  // pure no-op that saves the client nothing at all.
  if (!Number.isFinite(val) || val < 0 || (type === "pct" && val > 100)) {
    alert(type === "pct" ? "Percentage must be between 0 and 100." : "Flat discount must be ₹0 or more.");
    return;
  }
  if (val === 0 && hsType === "none" && !freeExtras.length) {
    alert("This code would do nothing — enter a package discount above 0, set a Home Studio Rental Discount below, or tick an extra deliverable to give free.");
    return;
  }
  // Read before anything below touches the draft: a refused date must leave
  // the list exactly as it was, including the old name of a code being renamed.
  const dates = window.readCodeDatesFields("newPromo");
  if (!dates) return;

  const codes = window.getAdminPromoCodes();
  const editing = window._editingPromoKey;
  if (!editing && codes[name] && !confirm(`Promo code '${name}' already exists. Overwrite it?`)) return;

  const tag = fpKey ? "" : ` (${name})`;
  const label = desc ||
    (val === 0
      ? `${hsType === "none" ? "Free Extras Only" : "Home Studio Discount Only"}${tag}`
      : (type === "flat" ? `Flat ₹${val.toLocaleString("en-IN")} Off${tag}` : `${val}% Off${tag}`));
  // Per-code choice: does this discount also come off add-ons (the home studio
  // rental), or only the package rate? Off by default, so a rental the studio
  // actually pays for is never discounted unless that is the intent.
  const includeAddons = !!document.getElementById("newPromoIncludeAddons")?.checked;
  // Independent of includeAddons above: this is a dedicated discount on the
  // home studio rental itself (free / flat ₹ / %), separate from whatever the
  // code takes off the package rate.
  let homeStudioDiscount = { type: "none" };
  if (hsType === "free") {
    homeStudioDiscount = { type: "free" };
  } else if (hsType === "flat" || hsType === "pct" || hsType === "fixed") {
    const hsVal = Math.round(Number(document.getElementById("newPromoHomeStudioVal")?.value));
    // A fixed price of zero is meaningful — the room is free — so only the two
    // discount types have to be above zero.
    const bad = !Number.isFinite(hsVal) || hsVal < 0
      || (hsType !== "fixed" && hsVal <= 0)
      || (hsType === "pct" && hsVal > 100);
    if (bad) {
      alert(hsType === "pct" ? "Home studio % off must be between 1 and 100."
        : hsType === "fixed" ? "Enter what the client should pay for the home studio, in rupees (0 or more)."
        : "Home studio flat discount must be a positive amount in rupees.");
      return;
    }
    homeStudioDiscount = { type: hsType, value: hsVal };
  }
  const active = document.getElementById("newPromoActive") ? !!document.getElementById("newPromoActive").checked : true;
  // Written only when set, so a code with no dates stays the shape it was.
  const dateFields = { ...(dates.startDate ? { startDate: dates.startDate } : {}), ...(dates.endDate ? { endDate: dates.endDate } : {}),
    ...(dates.shootFrom ? { shootFrom: dates.shootFrom } : {}), ...(dates.shootTo ? { shootTo: dates.shootTo } : {}) };
  // Renamed while editing. Done here, after every check above has passed: it
  // used to run first, so a rename refused for a bad home studio value had
  // already dropped the old code from the draft.
  if (editing && editing !== name) { delete codes[editing]; window.setCodeRemovedHere("promo", editing, true); }
  window.setCodeRemovedHere("promo", name, false);
  const extraFields = { ...(deliverables ? { deliverables } : {}), ...(freeExtras.length ? { freeExtras } : {}) };
  codes[name] = type === "flat"
    ? { flat: val, label, includeAddons, homeStudioDiscount, active, ...dateFields, ...extraFields }
    : { pct: val, label, includeAddons, homeStudioDiscount, active, ...dateFields, ...extraFields };
  window.adminDraftPromoCodes = { ...codes };
  window._editingPromoKey = null;

  window.persistAdminPromoCodes();
  markCodesUnpublished();
  if (typeof toast === "function") toast(`🎟️ Promo code ${fpKey ? "" : `'${name}' `}${editing ? "updated" : "added"}. Press "Publish now" to make it live.`);
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  return true;
};

// Shows the value input only for the two discount types that need a number —
// "free" and "none" have nothing to type in.
window.togglePromoHomeStudioValField = function() {
  const typeEl = document.getElementById("newPromoHomeStudioType");
  const valEl = document.getElementById("newPromoHomeStudioVal");
  if (!typeEl || !valEl) return;
  const needsVal = typeEl.value === "flat" || typeEl.value === "pct" || typeEl.value === "fixed";
  valEl.style.display = needsVal ? "" : "none";
  valEl.placeholder = typeEl.value === "pct" ? "e.g. 10"
    : typeEl.value === "fixed" ? "client pays e.g. 1500"
    : "e.g. 500";
  window.paintPromoRentalHint();
};

/* What the client actually pays for the rental with this code, said under
   the box as it is typed. The studio set a code's rental price to ₹3,000
   while the standard rate for paid shoots was ₹2,000, and the quote said
   ₹2,000 with no word why (Sep 29 2026). A set price now counts either way,
   above or below the standard rate. */
window.paintPromoRentalHint = function() {
  const hint = document.getElementById("newPromoHomeStudioHint");
  if (!hint) return;
  const type = (document.getElementById("newPromoHomeStudioType") || {}).value || "none";
  const raw = (document.getElementById("newPromoHomeStudioVal") || {}).value;
  const val = Math.round(Number(raw));
  const rate = typeof window.getHomeStudioRate === "function" ? window.getHomeStudioRate(false) : 0;
  const inr = (n) => `₹${Math.max(0, Math.round(n)).toLocaleString("en-IN")}`;
  let text = `Your standard home studio rental for paid shoots is ${inr(rate)} (Package rates panel; a package with its own studio fee there uses that instead).`, warn = false;
  if (type !== "none" && (type === "free" || (raw !== "" && Number.isFinite(val)))) {
    const off = window.applyPromoHomeStudioDiscount({ homeStudioDiscount: type === "free" ? { type } : { type, value: val } }, rate);
    text += ` With this code the client pays ${inr(rate - off.amount)} for it.`;
    // A price above the standard rate raises the rental (owner, Sep 29 2026: the shoot itself is discounted);
    // below it, the booking page calls it a home studio discount and gives the percentage.
    if (type === "fixed" && val > rate) text += ` That is ${inr(val - rate)} more than the standard rate — the quote shows the rental as ${inr(val)}, with no discount mentioned.`;
    else if (off.pct) text += ` The booking page shows this as a ${off.pct}% home studio discount.`;
  }
  hint.textContent = text;
  hint.style.color = warn ? "#d97706" : "var(--ink-soft)";
  hint.style.fontWeight = warn ? "700" : "";
};

// Same idea as togglePromoHomeStudioValField, for the invite code form's
// own home studio discount widget.
window.toggleInviteHomeStudioValField = function() {
  const typeEl = document.getElementById("newInviteHomeStudioType");
  const valEl = document.getElementById("newInviteHomeStudioVal");
  if (!typeEl || !valEl) return;
  const needsVal = typeEl.value === "flat" || typeEl.value === "pct";
  valEl.style.display = needsVal ? "" : "none";
  valEl.placeholder = typeEl.value === "pct" ? "e.g. 10" : "e.g. 500";
};


/* ---- invite CRUD ---- */

// Write the invite-code list straight to storage. A button labelled "Save
// Invite Code" that only updates an in-memory draft, and needs a second,
// separate "Save & Push Live" click elsewhere on the page to actually persist,
// loses the code on any reload or navigation — which read as "new invites don't
// save". Adding and deleting now persist on the spot. Returns false when
// storage refuses (private browsing, quota), so callers can say so honestly
// instead of claiming a save that did not happen.
window.persistAdminInviteCodes = function() {
  try {
    if (!Array.isArray(window.adminDraftInviteCodes)) return false;
    localStorage.setItem("wps_custom_invite_codes", JSON.stringify(window.adminDraftInviteCodes));
    stampSetting("wps_custom_invite_codes");
    return true;
  } catch (e) {
    return false;
  }
};

window.addNewAdminInviteCode = function() {
  window.openInviteCodeModal();
};

window.editAdminInviteCode = function(targetCodeStr) {
  window.openInviteCodeModal(targetCodeStr);
};

// The same switch a promo code has: off keeps the code and everything set on
// it, and anyone typing it is told it is not recognised. Stored the way
// getAdminInviteCodes keeps it — `active: false` when off, nothing when on.
window.toggleAdminInviteActive = function(codeStr) {
  const list = window.getAdminInviteCodes();
  const target = (codeStr || "").trim().toUpperCase();
  const idx = list.findIndex(x => x.code === target);
  if (idx === -1) return;
  const nowOn = list[idx].active === false;
  const { active, ...rest } = list[idx];
  list[idx] = nowOn ? rest : { ...rest, active: false };
  window.adminDraftInviteCodes = [...list];
  window.persistAdminInviteCodes();
  // Stored on this device either way; clients only see it once it is pushed.
  markCodesUnpublished();
  if (typeof toast === "function") toast(`🔑 '${target}' ${nowOn ? "switched on" : "switched off"}. Press "Publish now" to make it live.`);
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
};

window.generateRandomAdminInviteCode = function() {
  const prefixes = ["VIP", "NERDY", "MODEL", "STUDIO", "TALENT", "SHOOT"];
  const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const generated = `${randomPrefix}-${randomNum}`;
  window.openInviteCodeModal(generated);
};

window.deleteAdminInviteCode = function(codeToDelete) {
  const current = window.getAdminInviteCodes();
  if (current.length <= 1) {
    alert("Keep at least one invite code switched on.");
    return;
  }
  const getItemCodeStr = (item) => (typeof item === "object" ? (item.code || "") : String(item)).trim().toUpperCase();
  const targetUpper = (codeToDelete || "").trim().toUpperCase();
  
  if (confirm(`Remove invite code '${targetUpper}' from draft?`)) {
    const updated = current.filter(x => getItemCodeStr(x) !== targetUpper);
    window.adminDraftInviteCodes = [...updated];
    window.setCodeRemovedHere("invite", targetUpper, true);
    const persisted = window.persistAdminInviteCodes();
    // Deleted here, still live for clients until it is pushed — same as a save.
    markCodesUnpublished();
    if (typeof toast === "function") {
      toast(persisted
        ? `🗑️ Invite code '${targetUpper}' deleted. Press "Publish now" to make it live.`
        : `⚠️ '${targetUpper}' removed but not stored on this device — press "Publish now".`);
    }
    if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  }
};

// Opens the inline invite-code creator form. A code already on the list →
// edit mode; a fresh value (e.g. from the random generator) prefills the
// form as a new code; no argument → blank "add" form.
window.openInviteCodeModal = function(codeStr) {
  const form = document.getElementById("inviteCreatorForm");
  if (!form) { alert("Open the Calendar admin page to manage invite codes."); return; }
  const list = window.getAdminInviteCodes();
  const target = (codeStr || "").trim().toUpperCase();
  const existing = target ? list.find(x => x.code === target) : null;
  window._editingInviteCode = existing ? existing.code : null;

  const title = document.getElementById("inviteCreatorFormTitle");
  const codeEl = document.getElementById("newInviteCode");
  const descEl = document.getElementById("newInviteDesc");
  const locationEl = document.getElementById("newInviteLocation");
  // Made on another device: edited like any other, but its name stays hidden (see openPromoCodeModal).
  const fp = !!(existing && window.isCodeFingerprint(existing.code));
  if (title) title.textContent = existing ? `Edit invite code — ${fp ? "made on another device" : existing.code}` : "New invite code";
  if (codeEl) { codeEl.value = fp ? window.codeForDisplay(existing.code) : (existing ? existing.code : target); codeEl.readOnly = fp; codeEl.title = fp ? "Made on another device: its name can only be seen there. Everything else here can be changed." : ""; }
  if (descEl) descEl.value = existing ? (existing.desc || "") : "";
  if (locationEl) locationEl.value = existing ? (existing.location || "") : "";
  const inviteDelivEl = document.getElementById("newInviteDeliverables");
  if (inviteDelivEl) inviteDelivEl.value = existing ? (existing.deliverables || "") : "";
  const inviteSessionEl = document.getElementById("newInviteSession");
  if (inviteSessionEl) inviteSessionEl.value = existing ? window.cleanInviteSession(existing.session) : "";
  const inviteHoursEl = document.getElementById("newInviteHours");
  if (inviteHoursEl) inviteHoursEl.value = (existing && window.cleanTfpHours(existing.hours)) || "";
  window.fillFreeExtrasBoxes("newInvite", existing);
  // Blank cost box means complimentary, which is what most invites are.
  const costEl = document.getElementById("newInviteVenueCost");
  if (costEl) costEl.value = (existing && existing.venueCost !== null && existing.venueCost !== undefined) ? String(existing.venueCost) : "";
  const hsTypeEl = document.getElementById("newInviteHomeStudioType");
  const hsValEl = document.getElementById("newInviteHomeStudioVal");
  const hsDiscount = window.getPromoHomeStudioDiscount(existing);
  if (hsTypeEl) hsTypeEl.value = hsDiscount.type;
  if (hsValEl) hsValEl.value = (hsDiscount.type === "flat" || hsDiscount.type === "pct") ? (hsDiscount.value || "") : "";
  // Without this, reopening a switched-off code to fix a typo would quietly
  // switch it back on.
  const activeEl = document.getElementById("newInviteActive");
  if (activeEl) activeEl.checked = existing ? existing.active !== false : true;
  window.fillCodeDatesFields("newInvite", existing);
  if (typeof window.toggleInviteHomeStudioValField === "function") window.toggleInviteHomeStudioValField();
  if (typeof window.syncInviteWaiveVisibility === "function") window.syncInviteWaiveVisibility();
  if (typeof window.paintInviteFormSummary === "function") window.paintInviteFormSummary();
  // A code made elsewhere keeps its name: nothing to make up.
  { const sug = document.getElementById("newInviteSuggest"); if (sug) sug.hidden = !!fp; }

  form.style.display = "block";
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  if (codeEl) codeEl.focus();
};

// The cost box only applies to a code that supplies its own venue. With no
// address the talent picks, and the studio's standard home studio rate governs
// instead — so the box is swapped for a line saying exactly that.
window.syncInviteWaiveVisibility = function() {
  const hasVenue = !!(document.getElementById("newInviteLocation")?.value || "").trim();
  const row = document.getElementById("newInviteWaiveRow");
  const note = document.getElementById("newInviteVenueNote");
  if (row) row.style.display = hasVenue ? "" : "none";
  if (note) note.style.display = hasVenue ? "none" : "block";
};

/* What a code will do, in one sentence under its form, rewritten as it is
   filled in (v589). Read straight off the form's own boxes, so it says what
   Save would keep — the studio sees "Clients who type SUMMER30 get 30% off
   the package and a free home studio rental" before pressing it. */
const codeFormEsc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const codeFormVal = (id) => ((document.getElementById(id) || {}).value || "").trim();
const codeFormInr = (n) => `₹${Math.max(0, Math.round(Number(n) || 0)).toLocaleString("en-IN")}`;
const codeFormDates = (prefix) => (window.codeDatesLine({
  startDate: codeFormVal(prefix + "StartDate"),
  endDate: codeFormVal(prefix + "Ends") === "date" ? codeFormVal(prefix + "EndDate") : ""
}) || "Works straight away, until you switch it off") + (() => {
  if (codeFormVal(prefix + "ShootMode") !== "between") return "";
  const line = window.codeShootLine({ shootFrom: codeFormVal(prefix + "ShootFrom"), shootTo: codeFormVal(prefix + "ShootTo") });
  const agreed = prefix === "newInvite" && document.getElementById(prefix + "Agreed")?.checked;
  return line ? `. ${line.replace("Shoots ", "Clients can book shoots ")}${agreed ? ", even if that month is full" : ""}` : "";
})();
const codeFormName = (id, fallback) => {
  const el = document.getElementById(id);
  return el && !el.readOnly && codeFormVal(id) ? codeFormVal(id).toUpperCase() : fallback;
};
window.paintPromoFormSummary = function() {
  const el = document.getElementById("promoFormSummary");
  if (!el) return;
  const val = Number(codeFormVal("newPromoVal")) || 0;
  const pct = codeFormVal("newPromoType") !== "flat";
  const pkg = val > 0
    ? (pct ? `${val}% off the package${document.getElementById("newPromoIncludeAddons")?.checked ? " and the home studio rental" : ""}` : `${codeFormInr(val)} off the package`)
    : "";
  const hs = codeFormVal("newPromoHomeStudioType"), hv = codeFormVal("newPromoHomeStudioVal");
  const rent = hs === "free" ? "a free home studio rental"
    : hs === "flat" && hv ? `${codeFormInr(hv)} off the home studio rental`
    : hs === "pct" && hv ? `${Number(hv)}% off the home studio rental`
    : hs === "fixed" && hv !== "" ? `the home studio rental at ${codeFormInr(hv)}`
    : "";
  const freeNames = window.freeExtrasBoxNames("newPromo");
  const free = freeNames.length ? `${freeNames.join(" and ")} free` : "";
  const gets = [pkg, rent, free].filter(Boolean).join(" and ");
  const dl = codeFormVal("newPromoDeliverables");
  const on = document.getElementById("newPromoActive")?.checked !== false;
  el.innerHTML = `Clients who type <b>${codeFormEsc(codeFormName("newPromoName", "this code"))}</b> get ${gets ? codeFormEsc(gets) : "nothing off yet"}${dl ? `, with ${codeFormEsc(dl)} as their deliverables` : ""}. ${codeFormEsc(codeFormDates("newPromo"))}.${on ? "" : " <b>Switched off for now.</b>"}`;
};
window.paintInviteFormSummary = function() {
  const el = document.getElementById("inviteFormSummary");
  if (!el) return;
  const loc = codeFormVal("newInviteLocation"), cost = codeFormVal("newInviteVenueCost");
  const venue = loc ? `at ${loc}, ${Number(cost) > 0 ? `for ${codeFormInr(cost)}` : "complimentary"}` : "at a venue they choose";
  const hs = codeFormVal("newInviteHomeStudioType"), hv = codeFormVal("newInviteHomeStudioVal");
  const rent = hs === "free" ? " The home studio rental is free."
    : hs === "flat" && hv ? ` ${codeFormInr(hv)} off the home studio rental.`
    : hs === "pct" && hv ? ` ${Number(hv)}% off the home studio rental.`
    : "";
  const dl = codeFormVal("newInviteDeliverables") || ((typeof window.getAdminTfpPackage === "function" && window.getAdminTfpPackage()) || {}).specs || "";
  const on = document.getElementById("newInviteActive")?.checked !== false;
  const sess = (window.BKOPT_SESSIONS || []).find((s) => s.key === codeFormVal("newInviteSession"));
  const own = window.cleanTfpHours(codeFormVal("newInviteHours"));
  const sessWords = (sess ? ` The session is fixed as a ${sess.name.toLowerCase()}${sess.key === "full" ? "" : ", so only that half of the date is held"}.` : " It holds half a date unless booked longer.")
    + (own ? ` It includes ${own} hours.` : "");
  const freeNames = window.freeExtrasBoxNames("newInvite");
  // Said the way the booking page words it: the line, then each free extra added, and the "no RAW files" note dropped.
  const getsLine = freeNames.length
    ? [dl.replace(/\s*\((No RAW files delivered|RAW files not included)\)\s*$/i, ""), ...freeNames].filter(Boolean).join(" + ")
    : dl;
  el.innerHTML = `Talent who type <b>${codeFormEsc(codeFormName("newInviteCode", "this code"))}</b> can book a test shoot ${codeFormEsc(venue)}.${codeFormEsc(rent)}${codeFormEsc(sessWords)}${getsLine ? ` They get ${codeFormEsc(getsLine)}.` : ""} ${codeFormEsc(codeFormDates("newInvite"))}.${on ? "" : " <b>Switched off for now.</b>"}`;
};
// "Make one up", inside the invite form: a code in the studio's own style,
// put in the box rather than reopening the form (v589).
window.suggestInviteCode = function() {
  const el = document.getElementById("newInviteCode");
  if (!el || el.readOnly) return;
  const prefixes = ["VIP", "NERDY", "MODEL", "STUDIO", "TALENT", "SHOOT"];
  const taken = new Set((window.getAdminInviteCodes() || []).map((c) => String(typeof c === "object" ? c.code : c).toUpperCase()));
  let code = "";
  for (let i = 0; i < 20 && (!code || taken.has(code)); i++) code = `${prefixes[Math.floor(Math.random() * prefixes.length)]}-${Math.floor(1000 + Math.random() * 9000)}`;
  el.value = code;
  el.focus();
  window.paintInviteFormSummary();
};
// Cancel and × on both forms: put the form away and forget which code it had open.
window.closeCodeForm = function(id) {
  const form = document.getElementById(id);
  if (form) form.style.display = "none";
  if (id === "promoCreatorForm") window._editingPromoKey = null;
  if (id === "inviteCreatorForm") window._editingInviteCode = null;
};

// Returns true once the code is saved (see saveNewPromoCodeFromForm).
window.saveInviteCodeFromForm = function() {
  const fpCode = window._editingInviteCode && window.isCodeFingerprint(window._editingInviteCode) ? window._editingInviteCode : null;
  const code = fpCode || (document.getElementById("newInviteCode")?.value || "").trim().toUpperCase();
  const desc = (document.getElementById("newInviteDesc")?.value || "").trim() || "Photographer direct unlock code";
  const location = (document.getElementById("newInviteLocation")?.value || "").trim();
  // Only a code that supplies a venue carries a venue cost; without one the
  // standard home studio rate applies and this field is not even shown.
  const costRaw = (document.getElementById("newInviteVenueCost")?.value || "").trim();
  let venueCost = null;
  if (location && costRaw !== "") {
    const n = parseInt(costRaw, 10);
    if (isNaN(n) || n < 0) {
      alert("Venue cost must be a whole number in ₹ (or leave it blank if the venue is free).");
      return;
    }
    venueCost = n;
  }

  if (!fpCode && !/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(code)) {
    alert("Enter an invite code of 2–24 letters, numbers, dashes or underscores (e.g. VIP-2431).");
    return;
  }

  // Same shape as a promo code's home studio discount, and validated the
  // same way — a code that can never resolve to a real deduction is refused
  // up front rather than silently saved as a no-op.
  const hsType = document.getElementById("newInviteHomeStudioType")?.value || "none";
  let homeStudioDiscount = { type: "none" };
  if (hsType === "free") {
    homeStudioDiscount = { type: "free" };
  } else if (hsType === "flat" || hsType === "pct") {
    const hsVal = Math.round(Number(document.getElementById("newInviteHomeStudioVal")?.value));
    if (!Number.isFinite(hsVal) || hsVal <= 0 || (hsType === "pct" && hsVal > 100)) {
      alert(hsType === "pct" ? "Home studio % off must be between 1 and 100." : "Home studio flat discount must be a positive amount in ₹.");
      return;
    }
    homeStudioDiscount = { type: hsType, value: hsVal };
  }

  const dates = window.readCodeDatesFields("newInvite");
  if (!dates) return;
  const isOn = document.getElementById("newInviteActive") ? !!document.getElementById("newInviteActive").checked : true;

  const list = window.getAdminInviteCodes();
  const editing = window._editingInviteCode;
  if (list.some(x => x.code === code && x.code !== editing)) {
    alert(`Invite code '${code}' already exists.`);
    return;
  }

  // This invite's own deliverables, in place of the test-shoot default (v588). Written only when set.
  const deliverables = window.cleanDeliverables(document.getElementById("newInviteDeliverables")?.value);
  // The session this invite fixes and the extras it gives free (Dec 2026). Each is written only when set.
  const session = window.cleanInviteSession(document.getElementById("newInviteSession")?.value);
  const freeExtras = window.readFreeExtrasBoxes("newInvite");
  // Hours this invite includes, where they differ from the test-shoot setting. Blank follows the setting.
  const hoursRaw = (document.getElementById("newInviteHours")?.value || "").trim();
  const hours = window.cleanTfpHours(hoursRaw);
  if (hoursRaw !== "" && !hours) {
    alert("Hours included must be from 4 to 12 (or leave it blank to use your test-shoot setting).");
    return;
  }
  const entry = {
    code, desc, location, venueCost, homeStudioDiscount,
    ...(deliverables ? { deliverables } : {}),
    ...(session ? { session } : {}),
    ...(hours ? { hours } : {}),
    ...(freeExtras.length ? { freeExtras } : {}),
    ...(isOn ? {} : { active: false }),
    ...(dates.startDate ? { startDate: dates.startDate } : {}),
    ...(dates.endDate ? { endDate: dates.endDate } : {}),
    ...(dates.shootFrom ? { shootFrom: dates.shootFrom } : {}),
    ...(dates.shootTo ? { shootTo: dates.shootTo } : {}),
    ...(dates.allowFullMonth ? { allowFullMonth: true } : {})
  };
  if (editing) {
    const idx = list.findIndex(x => x.code === editing);
    if (idx !== -1) list[idx] = entry;
    else list.push(entry);
    if (editing !== code) window.setCodeRemovedHere("invite", editing, true);
  } else {
    list.push(entry);
  }
  window.setCodeRemovedHere("invite", code, false);
  window.adminDraftInviteCodes = [...list];
  window._editingInviteCode = null;

  const persisted = window.persistAdminInviteCodes();
  // Kept on this device straight away, but a client's browser reads the
  // published list — so the badge asks for the push either way. Saying only
  // "saved" here is how an end date could sit unpublished while the code
  // carried on working for everyone.
  markCodesUnpublished();
  if (typeof toast === "function") {
    const shown = fpCode ? "The code" : `Invite code '${code}'`;
    toast(persisted
      ? `🔑 ${shown} ${editing ? "updated" : "saved"}. Press "Publish now" to make it live.`
      : `⚠️ ${shown} ${editing ? "updated" : "added"} but could not be stored on this device — press "Publish now".`);
  }
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  return true;
};

/* A code typed into the promo or invite form and not yet saved with the
   form's own button was left out: "Save & push live" published the codes as
   they were, said it had, and the new code never reached the site (Sep 29
   2026, P0 — the 09:33 publish re-stamped the codes and changed nothing).
   An open form with something in it is saved first. Returns "" when all is
   saved, or which form could not be (its own alert says why). */
window.flushOpenCodeForms = function() {
  const isOpen = (id) => { const f = document.getElementById(id); return !!f && f.style.display === "block"; };
  const typed = (id) => ((document.getElementById(id) || {}).value || "").trim();
  // Saving one form redraws the panels, which wipes what is typed in the
  // other: so every open form is read first, and put back if it was wiped.
  const snap = (formId) => { const vals = {}; document.getElementById(formId).querySelectorAll("input[id], select[id], textarea[id]").forEach((el) => { vals[el.id] = el.type === "checkbox" ? el.checked : el.value; }); return vals; };
  const restore = (vals) => Object.entries(vals).forEach(([id, v]) => { const el = document.getElementById(id); if (!el) return; if (el.type === "checkbox") el.checked = !!v; else el.value = v; });
  const jobs = [];
  if (isOpen("promoCreatorForm") && (typed("newPromoName") || window._editingPromoKey)) {
    jobs.push({ kind: "promo", form: "promoCreatorForm", editing: window._editingPromoKey, vals: snap("promoCreatorForm"), open: (k) => window.openPromoCodeModal(k || undefined), save: () => window.saveNewPromoCodeFromForm() });
  }
  if (isOpen("inviteCreatorForm") && (typed("newInviteCode") || window._editingInviteCode)) {
    jobs.push({ kind: "invite", form: "inviteCreatorForm", editing: window._editingInviteCode, vals: snap("inviteCreatorForm"), open: (k) => window.openInviteCodeModal(k || ""), save: () => window.saveInviteCodeFromForm() });
  }
  for (const j of jobs) {
    if (!isOpen(j.form)) { j.open(j.editing); restore(j.vals); }
    if (j.save() !== true) return j.kind;
  }
  return "";
};


/* ---- studio-book storage schema ---- */
// The studio portfolio book (book-builder.js): every saved version, published
// with the albums so it opens on any device and survives a cleared browser.
// Shape: { versions: [ { id, name, style, colourway, orientation, title,
// subtitle, cover, pages, texts, updatedAt } ], deleted: [ids] }.
//
// Merged PER BOOK by updatedAt, never "this device's copy wins": a phone that
// last opened the builder a month ago must not overwrite the book edited on
// the laptop since. A deleted book is remembered by id so an old copy
// elsewhere cannot bring it back — the same lesson as album tombstones.
const STUDIO_BOOK_STYLES = ["elegant", "modern", "vogue", "lookbook", "noir", "swiss", "pinboard", "dossier", "poster", "atelier", "gazette"];
// The seven added after Lookbook. A release that doesn't know one turns the
// book back into Modern, so a book in one carries schema mark 5.
const STUDIO_BOOK_NEWER_STYLES = ["noir", "swiss", "pinboard", "dossier", "poster", "atelier", "gazette"];
// versions/tombstones are generous on purpose: a cap that trimmed a list would
// silently delete the book or the deletion it cut. The builder refuses a new
// book at `versions` rather than letting the clean-up drop one.
const STUDIO_BOOK_LIMITS = {
  // pages: no limit (Sep 2026, the studio's ask). `Infinity` keeps slice() a no-op.
  versions: 200, pages: Infinity, text: 1200, deleted: 2000,
  /* A book made FOR someone — a brand, a client, a talent (Sep 26 2026). It
     is kept on this computer only and never published: the owner's answer
     to "can these books ever go on the site?" was no. `credit` is where the
     studio's own credit goes: absent = a line on the last page, "none" =
     nowhere at all, not even the PDF's details (a contract can forbid it). */
  // A moodboard or plan (v575): kept on this computer, never published, whoever it is for.
  plans: ["moodboard", "pitch", "shoot", "calendar", "misc"],
  // roles … statValue: a talent not on the studio's list (v575), whose details live in the book alone.
  madeFor: { kinds: ["brand", "client", "talent"], credits: ["none"], name: 60, email: 120, site: 120, instagram: 40, modelKey: 160, logo: 40, roles: 80, phone: 30, stats: 10, statLabel: 24, statValue: 40 },
  pageTypes: ["photos", "spread", "about", "services", "contact", "divider", "story", "note", "quote", "letter", "feature", "article", "ways", "process", "free", "end", "look", "contents", "more"],
  // The cover's layout: absent means the style's own; "custom" is a cover
  // arranged like an Anything page (book.coverPage). The end page is the
  // book's back cover or a closing page; its three lines are 40 characters.
  coverLayouts: ["photo", "framed", "poster", "custom"],
  endLayouts: ["back", "closing"],
  endLine: 40,
  // A look (a lookbook page): up to four lines under its name, 60 characters each.
  lookLines: 4,
  lookLine: 60,
  fits: ["fill", "whole", "width", "height"],
  // Paper a book prints on; absent means A4. Where a writing page's photo sits;
  // absent means the page shape's usual place.
  papers: ["a4", "b5", "a5", "letter", "ig45", "square", "story", "a3", "a2", "in1218", "sq12", "desk86", "a6", "custom"],
  /* How much air sits between photographs, as a multiple of the style's own
     gutter. Absent means the style's number, so a book made before the studio
     could ask is stored exactly as it was. */
  spacings: ["none", "narrow", "medium", "wide"],
  // A page's own spacing (photos pages) and numbers (photos and Anything
  // pages), Sep 25 2026. The builder refuses to open without this list, so it
  // never writes fields an older copy of this file would strip.
  pageLook: ["gap", "nums"],
  /* A magazine's master settings (Sep 2026): one formatting per kind of text
     for the whole book (book.typeset[role], the same keys as one text's
     formatting, no lists or columns), the small line at the top of every
     page (book.runHead), and the baseline grid (book.baseline: true). */
  typeRoles: ["head", "intro", "body", "label", "quote", "caption"],
  runHeads: ["title", "section", "both"],
  /* The colour of the chip carrying a photograph's plate number. A book colour
     or #rrggbb; absent means the style's own accent, and photoNums: false
     means no number at all. */
  plateColours: ["paper", "white", "ink", "soft", "accent", "deep", "rule"],
  photoAt: { story: ["top", "bottom", "left", "right"], note: ["top", "bottom", "left", "right"], quote: ["top", "bottom", "left", "right"], feature: ["left", "right"], article: ["left", "right"] },
  // Bands round a full-page photo (absent = the style's usual foot band).
  borders: ["none", "top", "bottom", "left", "right", "all"],
  borderWidths: ["narrow", "broad"],
  // Per-text formatting on writing pages and captions: an open-source font,
  // a colour (a book colour or #rrggbb) and an alignment. Absent = the style's.
  fonts: ["fraunces", "archivo", "inter", "outfit", "playfair", "cormorant", "baskerville", "bodoni", "dmserif", "sourcesans", "jost", "manrope", "spacegrotesk", "oswald", "plexmono"],
  colors: ["ink", "soft", "accent", "paper", "white", "deep"],
  // A paragraph (or a whole flowing text) can be a list, and can run in two
  // or three columns. A photos page divides its photographs into two rows
  // however the studio says ("2+2", "3+1", "1+4"…), or puts two side by side
  // ("2across"). "3top" and "3bottom" are what older books carry. This list
  // held only those two, so every other choice the builder offers was
  // dropped on save and the page went back to Auto (Sep 2026 audit, K1).
  lists: ["bullet", "number"],
  columns: [2, 3],
  photoRows: ["3top", "3bottom", "2across", "1+1", "1+2", "2+1", "1+3", "2+2", "3+1", "1+4", "2+3", "3+2", "4+1", "1+5", "2+4", "3+3", "4+2", "5+1"],
  aligns: ["left", "center", "right", "justify"],
  // A flowing text (a story, a letter, the words about a photo, About the
  // studio) can format each paragraph on its own; this many at most.
  paras: 60,
  // Lines a contact page can leave off.
  contactRows: ["email", "whatsapp", "instagram", "website", "book", "studio", "qr"],
  // Texts that can be formatted outside the writing pages: the cover's own two
  // lines (stored on the book as coverStyle), a chapter page and About.
  formatFields: { cover: ["title", "subtitle"], divider: ["heading", "line"], about: ["about"], ways: ["kicker", "heading", "intro"], process: ["kicker", "heading", "intro", "note"] },
  // The two "how we work" pages: four ways side by side, or one way step by
  // step. Their rows are lists, so they have their own caps.
  leads: ["you", "together", "studio"],
  workWays: ["execute", "pitch", "lead", "test"],
  // A watermark across every page of a sample: the words, and how strong.
  markStrengths: ["light", "medium", "strong"],
  /* An "Anything page": things the studio places itself. Every position and
     size is a fraction of the A4 design frame, so the page prints the same on
     any paper and in either shape. A little outside 0-1 is allowed, so a
     photograph can run off the edge. */
  blockKinds: ["text", "photo", "shape", "line", "cal", "tbl"],
  // A table (v609): up to this many rows and columns, a cell this long.
  tblRows: 80, tblCols: 8, tblCell: 160,
  blockRoles: ["head", "intro", "body", "kicker", "quote"],
  // Sep 2026: an Anything page holds as much as a magazine page (was 12 / 6 / 600).
  blockMax: 60, blockPhotoMax: 30, blockText: 2000,
  thicks: ["hair", "narrow", "medium", "broad", "heavy"],
  // A line: how it runs ("h", across, writes nothing), its arrowheads, and
  // what it is drawn with ("pen" writes nothing). A line drawn by hand keeps
  // up to 200 points, each a fraction of its own box.
  linePaths: ["v", "d", "u", "curve", "wave", "free"],
  lineEnds: ["end", "start", "both"],
  lineTips: ["pencil", "brush", "marker", "nib", "taper", "sumi", "bristle"],
  linePoints: 200,
  shapes: ["round", "chamfer", "ellipse", "triangle", "diamond", "star", "parallelogram", "g:heart", "g:sparkle", "g:burst", "g:badge", "g:ring", "g:flower", "g:sun", "g:moon", "g:leaf", "g:arrow", "g:curve", "g:speech", "g:quotes", "g:camera", "g:film", "g:frame", "g:focus", "g:pin", "g:mail", "g:phone", "g:check", "g:plus", "g:stroke", "g:woman", "g:man", "g:shapedwoman", "g:shapedman"],   // a plain box writes nothing; g: = a drawing (v565)
  cornerMax: 0.5,   // corners: a share of the shorter side, 0 to this; the old words small/medium/large still read
  fills: ["ink", "soft", "accent", "paper", "white", "deep", "rule"],
  /* How new the shapes in a book are. A book is marked with the highest one
     it needs, and the mark is never taken off, so a browser tab running an
     older release — which would quietly drop a page kind it doesn't know —
     shows up in CI as a book whose mark went backwards, whatever its
     updatedAt says. 1 = Anything pages; 2 = a cover layout or an end page;
     3 = a look; 4 = the Lookbook style; 5 = one of the seven styles after it. */
  schema: 5,
  // Every style a book can be in; the builder refuses to run under a release that lacks one.
  styles: STUDIO_BOOK_STYLES,
  // The cover's own lines. Empty means "as the style has always drawn it".
  coverText: { label: 32, mast: 18, tagline: 24, foot: 40, place: 40 },
  coverLine: 24,          // one of the cover's inside lines, three a side
  // Lines the book draws for itself that can be written over: a page's small
  // label and heading, the credit under a photo, the closing line on What I
  // shoot, the words under the QR code, and the name in the running foot.
  pageText: { label: 32, heading: 60, note: 90, credit: 60, qrLabel: 24 },
  serviceItem: { kicker: 28, title: 40, blurb: 120 },
  contactRow: { label: 24, value: 60 },
  footText: 40,
  wayItem: { name: 56, forWho: 80, text: 150 },
  stepItem: { title: 36, text: 130 },
  // Writing pages: the most characters each field may hold. Each cap is what
  // the narrowest style and page shape can print, measured, so ordinary prose
  // at the cap never gets cut when the style or shape changes. book-builder.js
  // uses these as the inputs' maxlength, and validate-data.mjs holds the same
  // numbers (a test compares them).
  fields: {
    // A story, letter or article can run on over "Story continued" pages (Sep 2026), so its body holds a long read.
    story: { kicker: 32, headline: 52, intro: 150, body: 20000 },
    note: { title: 40, note: 300, detail: 90 },
    quote: { quote: 220, name: 40, role: 48 },
    letter: { kicker: 32, heading: 52, body: 20000, signName: 40, signLine: 48 },
    feature: { kicker: 32, headline: 52, sub1: 40, text1: 360, sub2: 40, text2: 360 },
    article: { kicker: 32, headline: 52, intro: 150, body: 20000, caption: 90 },
    contents: { heading: 60 },
    ways: { kicker: 32, heading: 52, intro: 160 },
    process: { kicker: 32, heading: 52, intro: 160, note: 120 },
    photos: { caption: 90 },
    end: { text: 160, note: 60 },
    look: { title: 40 }
  }
};
// One text's formatting: an open-source font, a colour, an alignment, a size,
// a weight and italic. Anything else, or a value the app doesn't know, goes.
function cleanOneFormat(f) {
  if (!f || typeof f !== "object") return null;
  const one = {};
  // One of the studio's own fonts (v565), kept on its computer: `own_<id>`.
  if (STUDIO_BOOK_LIMITS.fonts.includes(f.font) || /^own_[a-z0-9]{4,24}$/.test(String(f.font || ""))) one.font = f.font;
  if (STUDIO_BOOK_LIMITS.colors.includes(f.color) || /^#[0-9a-f]{6}$/i.test(String(f.color || ""))) one.color = String(f.color).toLowerCase();
  if (STUDIO_BOOK_LIMITS.aligns.includes(f.align)) one.align = f.align;
  if (typeof f.size === "number" && isFinite(f.size) && Math.abs(f.size - 1) > 0.001) one.size = Math.round(Math.min(1.6, Math.max(0.6, f.size)) * 100) / 100;
  if (["light", "regular", "bold"].includes(f.weight)) one.weight = f.weight;
  if (f.italic === true) one.italic = true;
  if (STUDIO_BOOK_LIMITS.lists.includes(f.list)) one.list = f.list;
  if (STUDIO_BOOK_LIMITS.columns.includes(f.columns)) one.columns = f.columns;
  return Object.keys(one).length ? one : null;
}
// One text's formatting, and each of its paragraphs.
function cleanFormatDeep(f) {
  const one = cleanOneFormat(f) || {};
  const paras = {};
  if (f && f.paras && typeof f.paras === "object" && !Array.isArray(f.paras)) {
    for (const [at, p] of Object.entries(f.paras)) {
      if (!/^[1-9][0-9]{0,2}$/.test(at) || Number(at) > STUDIO_BOOK_LIMITS.paras) continue;
      const c = cleanOneFormat(p);
      if (c) paras[at] = c;
    }
  }
  if (Object.keys(paras).length) one.paras = paras;
  return Object.keys(one).length ? one : null;
}
function cleanBookFormatting(from, allowed) {
  if (!from || typeof from !== "object") return null;
  const style = {};
  for (const [k, f] of Object.entries(from)) {
    if (!allowed.includes(k) || !f || typeof f !== "object") continue;
    // A flowing text can also format each of its paragraphs, numbered from 1.
    const one = cleanFormatDeep(f);
    if (one) style[k] = one;
  }
  return Object.keys(style).length ? style : null;
}
function cleanStudioPortfolios(o) {
  if (!o || typeof o !== "object" || !Array.isArray(o.versions)) return null;
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  // Words are sliced by UTF-16 unit, so an emoji at the limit could be cut in
  // half; a lone leading surrogate left at the end is dropped.
  const strU = (v, max) => str(v, max).replace(/[\uD800-\uDBFF]$/, "");
  const num = (v, lo, hi, d) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  // `fit` (how a photo meets its box) is written only when chosen, so books
  // saved before it existed store exactly as they did.
  const shot = (x) => {
    if (!(x && typeof x === "object" && typeof x.id === "string" && x.id)) return null;
    const out = { id: x.id.slice(0, 120), x: num(x.x, 0, 1, 0.5), y: num(x.y, 0, 1, 0.35), zoom: num(x.zoom, 1, 3, 1) };
    if (STUDIO_BOOK_LIMITS.fits.includes(x.fit)) out.fit = x.fit;
    // Opacity is kept only when the photo is faded; fully visible is the default.
    if (typeof x.opacity === "number" && isFinite(x.opacity) && x.opacity < 1) out.opacity = Math.round(num(x.opacity, 0.1, 1, 1) * 100) / 100;
    // Mirrored left to right (h), top to bottom (v), or both; written only when flipped.
    if (["h", "v", "hv"].includes(x.flip)) out.flip = x.flip;
    // Adjusted (v561): each -100…100 (vignette 0…100), written only when moved; black and white a switch.
    if (x.adj && typeof x.adj === "object") {
      const a = {};
      for (const [k, lo] of [["br", -100], ["ct", -100], ["sa", -100], ["wm", -100], ["vg", 0]]) { const v = Math.round(num(x.adj[k], lo, 100, 0)); if (v) a[k] = v; }
      if (x.adj.bw === true) a.bw = true;
      if (Object.keys(a).length) out.adj = a;
    }
    return out;
  };
  const PAGE_TYPES = STUDIO_BOOK_LIMITS.pageTypes;
  const FIELDS = STUDIO_BOOK_LIMITS.fields;
  // The things placed on an Anything page (or a cover from scratch), in the
  // order they are drawn — the last one is on top. Each is rebuilt from a
  // whitelist, and every number is clamped and rounded, so nothing hand-edited
  // can put a block far off the paper or a text past its cap.
  const cleanBlocks = (list) => {
    const L2 = STUDIO_BOOK_LIMITS;
    const frac = (v, lo, hi, d) => Math.round(num(v, lo, hi, d) * 10000) / 10000;
    let photos = 0;
    return (Array.isArray(list) ? list : []).map((x) => {
      if (!x || typeof x !== "object" || !L2.blockKinds.includes(x.k)) return null;
      if (x.k === "photo" && ++photos > L2.blockPhotoMax) return null;
      const one = { k: x.k, x: frac(x.x, -0.3, 1.3, 0), y: frac(x.y, -0.3, 1.3, 0), w: frac(x.w, 0.01, 1.6, 0.3) };
      if (x.k !== "line" || (L2.linePaths.includes(x.path) && x.path !== "h")) one.h = frac(x.h, 0.01, 1.6, 0.2);
      const turn = Math.round(num(x.r, -180, 180, 0) * 10) / 10;
      if (turn) one.r = turn;
      // Grouped, locked or hidden (v559): named here or the cleaner would drop them.
      if (typeof x.g === "string" && /^[a-z0-9]{1,12}$/i.test(x.g)) one.g = x.g;
      if (x.lock === true) one.lock = true;
      if (x.hide === true) one.hide = true;
      // A design grid's box (v643): measured from the page, so drawn exactly there. On a very wide page it sits further outside the A4 frame.
      if (x.ex === 1) {
        one.ex = 1; one.x = frac(x.x, -3, 4, 0); one.y = frac(x.y, -3, 4, 0); one.w = frac(x.w, 0.01, 6, 0.3);
        if (one.h !== undefined) one.h = frac(x.h, 0.01, 6, 0.2);
      }
      // Effects (v561): a shadow, an outline (words and shapes), a blend.
      const colourOk = (c) => L2.fills.includes(c) || /^#[0-9a-f]{6}$/i.test(String(c || ""));
      if (x.shadow && typeof x.shadow === "object") {
        const r2 = (v) => Math.round(v * 100) / 100;
        const sh = { d: r2(num(x.shadow.d, 0, 20, 2)), b: r2(num(x.shadow.b, 0, 20, 2)), o: r2(num(x.shadow.o, 0.05, 1, 0.4)), a: Math.round(num(x.shadow.a, 0, 359, 45)) };
        if (colourOk(x.shadow.c)) sh.c = String(x.shadow.c).toLowerCase();
        one.shadow = sh;
      }
      if ((x.k === "text" || x.k === "shape") && x.outline && typeof x.outline === "object") {
        const ol = { w: Math.round(num(x.outline.w, 0.1, 3, 0.3) * 100) / 100 };
        if (colourOk(x.outline.c)) ol.c = String(x.outline.c).toLowerCase();
        one.outline = ol;
      }
      if (["multiply", "screen", "overlay", "soft-light", "darken", "lighten", "color", "luminosity"].includes(x.blend)) one.blend = x.blend;
      // A month (v580): which (0–12 after the calendar's first), small or not, its name, its numbers' colour.
      if (x.k === "cal") {
        one.m = Math.round(num(x.m, 0, 12, 0));
        if (x.look === "mini" || x.look === "habits") one.look = x.look;
        if (x.title === false) one.title = false;
        if (colourOk(x.color)) one.color = String(x.color).toLowerCase();
      }
      // A table (v609): columns (name, relative width, right-aligned, "qr"), rows of cells, how it looks, and what it adds up.
      if (x.k === "tbl") {
        const cols = (Array.isArray(x.cols) ? x.cols : []).slice(0, L2.tblCols).map((c) => {
          const o = { h: strU(c && c.h, 40), w: Math.round(num(c && c.w, 0.2, 20, 1) * 100) / 100 };
          if (c && c.a === "r") o.a = "r";
          if (c && c.f === "qr") o.f = "qr";
          if (c && ["name", "role", "what", "version", "date", "number"].includes(c.v)) o.v = c.v;   // what the Vault fills this column with
          return o;
        });
        one.cols = cols.length ? cols : [{ h: "", w: 1 }];
        one.rows = (Array.isArray(x.rows) ? x.rows : []).slice(0, L2.tblRows).map((r) => (Array.isArray(r) ? r : []).slice(0, L2.tblCols).map((v) => strU(v, L2.tblCell)));
        if (x.look === "grid" || x.look === "plain") one.look = x.look;
        if (typeof x.size === "number" && isFinite(x.size) && Math.abs(x.size - 1) > 0.04) one.size = Math.round(num(x.size, 0.7, 1.5, 1) * 100) / 100;
        if (colourOk(x.color)) one.color = String(x.color).toLowerCase();
        if (x.sum && typeof x.sum === "object" && !Array.isArray(x.sum)) {
          const sm = { col: Math.round(num(x.sum.col, 0, one.cols.length - 1, 0)), cur: strU(x.sum.cur, 3) };
          for (const k of ["contingency", "gst"]) { const v = Math.round(num(x.sum[k], 0, 100, 0)); if (v > 0) sm[k] = v; }
          one.sum = sm;
        }
      }
      if (x.k === "text") {
        one.t = strU(x.t, L2.blockText);
        if (L2.blockRoles.includes(x.role)) one.role = x.role;
        if (x.fit === "cut") one.fit = "cut";
        const st = cleanFormatDeep(x.style);
        if (st) one.style = st;
      }
      if (x.k === "photo") {
        const p2 = shot(x.p);
        if (p2) one.p = p2;
        if (L2.fills.includes(x.edge)) one.edge = x.edge;
        if (L2.thicks.includes(x.edgeWidth)) one.edgeWidth = x.edgeWidth;
      }
      if (x.k === "text" && (L2.fills.includes(x.fill) || /^#[0-9a-f]{6}$/i.test(String(x.fill || "")))) {
        // A shape with words in it.
        one.fill = String(x.fill).toLowerCase();
        if (typeof x.o === "number" && isFinite(x.o) && x.o < 1) one.o = Math.round(num(x.o, 0.05, 1, 1) * 100) / 100;
      }
      if ((x.k === "shape" || x.k === "text" || x.k === "photo") && L2.shapes.includes(x.shape)) one.shape = x.shape;
      if (x.k === "shape" || x.k === "text" || x.k === "photo") {
        // Corners as a number; the old words still mean what they did.
        const legacy = { small: 0.1, medium: 0.18, large: 0.3 };
        const c = typeof x.corner === "number" && isFinite(x.corner) ? x.corner : legacy[x.corner];
        if (typeof c === "number") one.corner = Math.round(num(c, 0, L2.cornerMax, 0) * 100) / 100;
      }
      if (x.k === "shape" || x.k === "line") {
        const key = x.k === "shape" ? "fill" : "color";
        if (L2.fills.includes(x[key]) || /^#[0-9a-f]{6}$/i.test(String(x[key] || ""))) one[key] = String(x[key]).toLowerCase();
        if (typeof x.o === "number" && isFinite(x.o) && x.o < 1) one.o = Math.round(num(x.o, 0.05, 1, 1) * 100) / 100;
        if (x.k === "line" && L2.thicks.includes(x.thick)) one.thick = x.thick;
        // An exact width, in millimetres, from a fifth of one to twelve.
        if (x.k === "line" && typeof x.width === "number" && isFinite(x.width)) one.width = Math.round(num(x.width, 0.2, 12, 0.8) * 10) / 10;
        if (x.k === "line") {
          if (L2.linePaths.includes(x.path)) one.path = x.path;
          if (L2.lineEnds.includes(x.ends)) one.ends = x.ends;
          if (L2.lineTips.includes(x.tip)) one.tip = x.tip;
          if ((one.path === "curve" || one.path === "wave") && typeof x.bend === "number" && isFinite(x.bend)) { const bd = Math.round(num(x.bend, -1, 1, 0.5) * 100) / 100; if (Math.abs(bd - 0.5) > 0.001) one.bend = bd; }
          // A wavy line: how many waves (one writes nothing), and how rounded (fully rounded writes nothing).
          if (one.path === "wave" && typeof x.waves === "number" && isFinite(x.waves)) { const n = Math.round(num(x.waves, 1, 8, 1)); if (n > 1) one.waves = n; }
          if (one.path === "wave" && typeof x.soft === "number" && isFinite(x.soft)) { const sv = Math.round(num(x.soft, 0, 1, 1) * 100) / 100; if (sv < 0.999) one.soft = sv; }
          if (one.path === "free") {
            const pts = (Array.isArray(x.pts) ? x.pts : []).filter((q) => Array.isArray(q) && q.length === 2 && typeof q[0] === "number" && typeof q[1] === "number").slice(0, L2.linePoints).map((q) => [Math.round(num(q[0], 0, 1, 0) * 1000) / 1000, Math.round(num(q[1], 0, 1, 0) * 1000) / 1000]);
            if (pts.length >= 2) one.pts = pts; else delete one.path;
          }
        }
      }
      return one;
    }).filter(Boolean).slice(0, L2.blockMax);
  };
  const versions = o.versions.slice(0, STUDIO_BOOK_LIMITS.versions).map((v) => {
    if (!v || typeof v !== "object" || typeof v.id !== "string" || !v.id) return null;
    const pages = (Array.isArray(v.pages) ? v.pages : []).slice(0, STUDIO_BOOK_LIMITS.pages).map((pg) => {
      if (!pg || !PAGE_TYPES.includes(pg.type)) return null;
      const out = { type: pg.type };
      // Left out of the client copy (v577). Named here or it vanishes on save.
      if (pg.teamOnly === true) out.teamOnly = true;
      if (pg.type === "photos") {
        out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 6);
        // Written only when there is one, so every book saved before captions
        // existed stores exactly as it did.
        const caption = strU(pg.caption, FIELDS.photos.caption);
        if (caption) out.caption = caption;
        if (STUDIO_BOOK_LIMITS.photoRows.includes(pg.rows)) out.rows = pg.rows;
        if (STUDIO_BOOK_LIMITS.spacings.includes(pg.gap)) out.gap = pg.gap;
      }
      if ((pg.type === "photos" || pg.type === "free") && typeof pg.nums === "boolean") out.nums = pg.nums;
      if (pg.type === "spread" || pg.type === "article") out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 1);
      if (pg.type === "photos" || pg.type === "spread" || pg.type === "article") {
        if (STUDIO_BOOK_LIMITS.borders.includes(pg.border)) out.border = pg.border;
        if (STUDIO_BOOK_LIMITS.borderWidths.includes(pg.borderWidth)) out.borderWidth = pg.borderWidth;
      }
      if (pg.type === "divider") { out.heading = str(pg.heading, 60); out.line = str(pg.line, 160); }
      // An Anything page: the things the studio placed, in the order they are
      // drawn — the last one is on top. Each is rebuilt from a whitelist, and
      // every number is clamped and rounded, so nothing hand-edited can put a
      // block far off the paper or a text past its cap.
      // Any page can have its own colour behind everything; absent means the
      // book's, and failing that the style's.
      if (STUDIO_BOOK_LIMITS.fills.includes(pg.bg) || /^#[0-9a-f]{6}$/i.test(String(pg.bg || ""))) out.bg = String(pg.bg).toLowerCase();
      if (pg.type === "free") {
        out.blocks = cleanBlocks(pg.blocks);
        // The template's name, shown in the page list (v611). Named here or it vanishes on save.
        const nm = strU(pg.name, 40).trim();
        if (nm) out.name = nm;
      }
      if (pg.type === "look") {
        out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 2);
        const lines = (Array.isArray(pg.lines) ? pg.lines : []).slice(0, STUDIO_BOOK_LIMITS.lookLines).map((x) => str(x, STUDIO_BOOK_LIMITS.lookLine));
        while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
        if (lines.length) out.lines = lines;
      }
      if (pg.type === "end") {
        out.layout = STUDIO_BOOK_LIMITS.endLayouts.includes(pg.layout) ? pg.layout : "closing";
        if (out.layout === "closing") out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 1);
        else {
          // The three lines under the name; empty means the studio's own.
          const lines = (Array.isArray(pg.lines) ? pg.lines : []).slice(0, 3).map((x) => str(x, STUDIO_BOOK_LIMITS.endLine));
          while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
          if (lines.length) out.lines = lines;
          if (pg.noLines === true) out.noLines = true;
        }
      }
      if (pg.type === "ways") {
        out.items = (Array.isArray(pg.items) ? pg.items : []).slice(0, 4).map((it) => {
          const one = { name: strU(it && it.name, STUDIO_BOOK_LIMITS.wayItem.name), forWho: strU(it && it.forWho, STUDIO_BOOK_LIMITS.wayItem.forWho), text: strU(it && it.text, STUDIO_BOOK_LIMITS.wayItem.text), lead: STUDIO_BOOK_LIMITS.leads.includes(it && it.lead) ? it.lead : "together" };
          if (it && it.liked === true) one.liked = true;
          return one;
        });
      }
      if (pg.type === "process") {
        if (STUDIO_BOOK_LIMITS.workWays.includes(pg.way)) out.way = pg.way;
        out.steps = (Array.isArray(pg.steps) ? pg.steps : []).slice(0, 6).map((st) => ({
          who: STUDIO_BOOK_LIMITS.leads.includes(st && st.who) ? st.who : "together",
          title: strU(st && st.title, STUDIO_BOOK_LIMITS.stepItem.title),
          text: strU(st && st.text, STUDIO_BOOK_LIMITS.stepItem.text)
        }));
      }
      if (pg.type === "contact" && Array.isArray(pg.hide)) {
        const hide = [...new Set(pg.hide.filter((k) => STUDIO_BOOK_LIMITS.contactRows.includes(k)))];
        if (hide.length) out.hide = hide;
      }
      // Every line a page draws for itself can be written over. Each is kept
      // only when it has been typed, so a book saved before this stores as it did.
      const PT = STUDIO_BOOK_LIMITS.pageText;
      const over = (k, max) => { const val = strU(pg[k], max); if (val.trim()) out[k] = val; };
      if (["about", "services", "contact"].includes(pg.type)) { over("label", PT.label); over("heading", PT.heading); }
      if (pg.type === "look") over("label", PT.label);
      if (pg.type === "services") {
        over("note", PT.note);
        if (pg.items && typeof pg.items === "object" && !Array.isArray(pg.items)) {
          const items = {};
          for (const [slug, o] of Object.entries(pg.items).slice(0, 20)) {
            if (typeof slug !== "string" || !slug || slug.length > 60 || !o || typeof o !== "object") continue;
            const one = {};
            for (const [k, max] of Object.entries(STUDIO_BOOK_LIMITS.serviceItem)) { const val = strU(o[k], max); if (val.trim()) one[k] = val; }
            if (Object.keys(one).length) items[slug] = one;
          }
          if (Object.keys(items).length) out.items = items;
        }
        if (Array.isArray(pg.hide)) {
          const hide = [...new Set(pg.hide.filter((k) => typeof k === "string" && k && k.length <= 60))].slice(0, 20);
          if (hide.length) out.hide = hide;
        }
      }
      if (pg.type === "contact") {
        over("qrLabel", PT.qrLabel);
        if (pg.rows && typeof pg.rows === "object" && !Array.isArray(pg.rows)) {
          const rows = {};
          for (const key of STUDIO_BOOK_LIMITS.contactRows) {
            const o = pg.rows[key];
            if (!o || typeof o !== "object") continue;
            const one = {};
            for (const [k, max] of Object.entries(STUDIO_BOOK_LIMITS.contactRow)) { const val = strU(o[k], max); if (val.trim()) one[k] = val; }
            if (Object.keys(one).length) rows[key] = one;
          }
          if (Object.keys(rows).length) out.rows = rows;
        }
      }
      if (["photos", "spread", "article", "story", "note", "quote", "feature", "look"].includes(pg.type)) over("credit", PT.credit);
      if (pg.type === "story" || pg.type === "note" || pg.type === "quote") out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 1);
      if (pg.type === "feature") out.photos = (Array.isArray(pg.photos) ? pg.photos : []).map(shot).filter(Boolean).slice(0, 2);
      if ((STUDIO_BOOK_LIMITS.photoAt[pg.type] || []).includes(pg.photoAt)) out.photoAt = pg.photoAt;
      // Stored exactly as typed, line breaks included; tidying happens only
      // when a page is laid out, never under the cursor.
      if (FIELDS[pg.type] && pg.type !== "photos") for (const [k, max] of Object.entries(FIELDS[pg.type])) out[k] = strU(pg[k], max);
      const styleKeys = [...Object.keys(FIELDS[pg.type] || {}), ...(STUDIO_BOOK_LIMITS.formatFields[pg.type] || [])];
      if (styleKeys.length) {
        const style = cleanBookFormatting(pg.style, styleKeys);
        if (style) out.style = style;
      }
      return out;
    }).filter(Boolean);
    const t = v.texts && typeof v.texts === "object" ? v.texts : {};
    return {
      id: v.id.slice(0, 40), name: str(v.name, 80) || "Untitled book",
      style: STUDIO_BOOK_STYLES.includes(v.style) ? v.style : "modern",
      ...(STUDIO_BOOK_LIMITS.papers.includes(v.paper) && v.paper !== "a4" && (v.paper !== "custom" || (v.paperW >= 30 && v.paperW <= 1500 && v.paperH >= 30 && v.paperH <= 1500)) ? { paper: v.paper } : {}),
      // A size of the studio's own (v581), in mm.
      ...(v.paper === "custom" && v.paperW >= 30 && v.paperW <= 1500 && v.paperH >= 30 && v.paperH <= 1500 ? { paperW: Math.round(v.paperW * 10) / 10, paperH: Math.round(v.paperH * 10) / 10 } : {}),
      /* Named here or it would be dropped: this normaliser keeps only the
         fields it lists, which is how a new setting silently vanishes on the
         next reload. "medium" is the style's own, so it is not stored. */
      ...(STUDIO_BOOK_LIMITS.spacings.includes(v.spacing) && v.spacing !== "medium" ? { spacing: v.spacing } : {}),
      colourway: str(v.colourway, 40) || "terracotta",
      orientation: v.orientation === "landscape" ? "landscape" : "portrait",
      title: str(v.title, 80), subtitle: str(v.subtitle, 120),
      cover: shot(v.cover),
      // The book's mark of how new its shapes are: the highest it has ever
      // carried, never lowered here, so an older tab dropping what it cannot
      // read shows up as the mark going backwards.
      ...(() => {
        const need = pages.some((pg) => pg.type === "contents" || pg.type === "more") ? 6 : STUDIO_BOOK_NEWER_STYLES.includes(v.style) ? 5 : v.style === "lookbook" ? 4 : pages.some((pg) => pg.type === "look") ? 3 : (STUDIO_BOOK_LIMITS.coverLayouts.includes(v.coverLayout) || pages.some((pg) => pg.type === "end")) ? 2 : pages.some((pg) => pg.type === "free") ? 1 : 0;
        const mark = Math.max(need, num(v.schema, 0, 99, 0));
        return mark ? { schema: mark } : {};
      })(),
      // The running foot: the studio's name unless the book gives its own, and
      // page numbers unless they are switched off.
      ...(str(v.footText, STUDIO_BOOK_LIMITS.footText).trim() ? { footText: str(v.footText, STUDIO_BOOK_LIMITS.footText) } : {}),
      // One colour behind every page (the cover keeps its own), unless a page says otherwise.
      ...(STUDIO_BOOK_LIMITS.fills.includes(v.bg) || /^#[0-9a-f]{6}$/i.test(String(v.bg || "")) ? { bg: String(v.bg).toLowerCase() } : {}),
      ...(v.showPageNumbers === false ? { showPageNumbers: false } : {}),
      // The style's coloured bar down the left edge, taken off (v558). Absent = the style's own.
      ...(v.edgeBar === false ? { edgeBar: false } : {}),
      /* The small plate number on each photograph of a grid, and the colour of
         its chip. Named here or the cleaner would drop them on the next
         reload. Absent means on, in the style's own accent, so a book made
         before the studio could ask is stored exactly as it was. */
      ...(typeof v.photoNums === "boolean" ? { photoNums: v.photoNums } : {}),
      ...(v.photoLines === false || v.photoLines === "on" ? { photoLines: v.photoLines } : {}),
      ...(() => {
        const src = v.typeset && typeof v.typeset === "object" && !Array.isArray(v.typeset) ? v.typeset : {};
        const ts = {};
        for (const r of STUDIO_BOOK_LIMITS.typeRoles) {
          const one = cleanOneFormat(src[r]);
          if (!one) continue;
          delete one.list; delete one.columns;
          if (Object.keys(one).length) ts[r] = one;
        }
        return Object.keys(ts).length ? { typeset: ts } : {};
      })(),
      ...(STUDIO_BOOK_LIMITS.runHeads.includes(v.runHead) ? { runHead: v.runHead } : {}),
      ...(v.baseline === true ? { baseline: true } : {}),
      ...(STUDIO_BOOK_LIMITS.plateColours.includes(v.photoNumColour) || /^#[0-9a-f]{6}$/i.test(String(v.photoNumColour || "")) ? { photoNumColour: String(v.photoNumColour).toLowerCase() } : {}),
      // The cover taken off (v644): written only then, and the cover's design is kept below to put back.
      ...(v.noCover === true ? { noCover: true } : {}),
      // The cover's layout, and the cover itself when it is arranged from scratch.
      ...(STUDIO_BOOK_LIMITS.coverLayouts.includes(v.coverLayout) ? { coverLayout: v.coverLayout } : {}),
      ...(v.coverLayout === "custom" ? { coverPage: (() => {
        const cp = v.coverPage && typeof v.coverPage === "object" ? v.coverPage : {};
        const out = { blocks: cleanBlocks(cp.blocks) };
        if (STUDIO_BOOK_LIMITS.fills.includes(cp.bg) || /^#[0-9a-f]{6}$/i.test(String(cp.bg || ""))) out.bg = String(cp.bg).toLowerCase();
        return out;
      })() } : {}),
      ...(cleanBookFormatting(v.coverStyle, STUDIO_BOOK_LIMITS.formatFields.cover) ? { coverStyle: cleanBookFormatting(v.coverStyle, STUDIO_BOOK_LIMITS.formatFields.cover) } : {}),
      ...(() => {
        const t = v.coverText && typeof v.coverText === "object" ? v.coverText : {};
        const out = {};
        for (const [k, max] of Object.entries(STUDIO_BOOK_LIMITS.coverText)) { const val = str(t[k], max); if (val.trim()) out[k] = val; }
        // The three lines each side of the cover's inside block.
        for (const side of ["left", "right"]) {
          const lines = (Array.isArray(t[side]) ? t[side] : []).slice(0, 3).map((x) => str(x, STUDIO_BOOK_LIMITS.coverLine));
          while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
          if (lines.length) out[side] = lines;
        }
        if (t.showCounts === false) out.showCounts = false;
        return Object.keys(out).length ? { coverText: out } : {};
      })(),
      ...(() => {
        const w = v.watermark && typeof v.watermark === "object" ? v.watermark : {};
        const out = {};
        const text = str(w.text, 40);
        if (text.trim()) out.text = text;
        if (STUDIO_BOOK_LIMITS.markStrengths.includes(w.strength) && w.strength !== "medium") out.strength = w.strength;
        return Object.keys(out).length ? { watermark: out } : {};
      })(),
      ...cleanMadeFor(v.madeFor),
      // Named here or a moodboard would lose its section on the next save (v575).
      ...(STUDIO_BOOK_LIMITS.plans.includes(v.plan) ? { plan: v.plan } : {}),
      // A calendar's year, first month, week, faint days, holidays and the studio's dates (v580).
      ...(v.calendar && typeof v.calendar === "object" ? (() => {
        const c = v.calendar, out = { year: Math.round(num(c.year, 1900, 2200, new Date().getFullYear())) };
        const st = Math.round(num(c.start, 0, 11, 0)); if (st) out.start = st;
        if (c.week === 1) out.week = 1;
        if (c.ghost === false) out.ghost = false;
        if (c.fixed === false) out.fixed = false;
        // Week numbers and a habit tracker's habits (v581).
        if (c.weekNo === "num" || c.weekNo === "roman") out.weekNo = c.weekNo;
        const hb = (Array.isArray(c.habits) ? c.habits : []).filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 30));
        if (hb.some((x) => x.trim())) out.habits = hb;
        const hr = Math.round(num(c.habitRows, 4, 20, 8)); if (hr !== 8) out.habitRows = hr;
        const d = (Array.isArray(c.dates) ? c.dates : []).filter((x) => x && typeof x.d === "string" && /^(\d{4}-)?\d{2}-\d{2}$/.test(x.d)).slice(0, 100).map((x) => ({ d: x.d, t: typeof x.t === "string" ? x.t.slice(0, 30) : "" }));
        if (d.length) out.dates = d;
        return { calendar: out };
      })() : {}),
      // Started as a lookbook (v579): its section on the Books screen, whatever style it wears.
      ...(v.kind === "lookbook" ? { kind: "lookbook" } : {}),
      pages,
      texts: { about: str(t.about, STUDIO_BOOK_LIMITS.text), phone: str(t.phone, 24), showPrices: t.showPrices === true },
      updatedAt: num(v.updatedAt, 0, 8.64e15, 0)
    };
  }).filter(Boolean);
  // Newest tombstones kept, if ever over the cap: keeping the oldest would drop
  // the deletion just made and let the published copy bring the book back.
  const deleted = (Array.isArray(o.deleted) ? o.deleted : []).filter((x) => typeof x === "string" && x).slice(-STUDIO_BOOK_LIMITS.deleted);
  return { versions, deleted };
}
// `live` is the copy just fetched from GitHub when publishing; it joins the
// same per-book merge as this device's drafts and the copy the page loaded.
// A book holding anything older code doesn't know (a writing page, a caption,
// a photo placement) is also kept under a second key. A tab still running an
// older app.js cleans every book it saves with the old rules, which drop
// those from books it never opened while leaving their updatedAt alone. The
// copy here is read first, so on that equal updatedAt the complete copy wins.
// Older code never touches it.
// Each time the stored shape grows, the copy moves to a new key: code that
// knows the previous shape still writes the previous key (stripping only what
// it doesn't know), so the newest key is read first and wins ties.
const STUDIO_BOOK_WORDS_KEY = "wps_studio_portfolios_words_v11";
// Older keys: code that knows only an older shape keeps rewriting the key it
// knows, so every growth of the shape gets a new one, read before the old.
const STUDIO_BOOK_WORDS_OLD = ["wps_studio_portfolios_words_v10", "wps_studio_portfolios_words_v9", "wps_studio_portfolios_words_v8", "wps_studio_portfolios_words_v7", "wps_studio_portfolios_words_v6", "wps_studio_portfolios_words_v5", "wps_studio_portfolios_words_v4", "wps_studio_portfolios_words_v3", "wps_studio_portfolios_words_v2", "wps_studio_portfolios_words"];
const studioBookHasWords = (v) => v.style === "lookbook" || STUDIO_BOOK_NEWER_STYLES.includes(v.style) || !!v.paper || !!v.coverStyle || !!v.watermark || !!v.coverText || !!v.schema || !!v.footText || !!v.bg || v.showPageNumbers === false || typeof v.photoNums === "boolean" || v.photoLines === false || v.photoLines === "on" || !!v.photoNumColour || !!v.coverLayout || !!v.coverPage || !!(v.cover && (v.cover.fit || v.cover.opacity || v.cover.adj)) || (v.pages || []).some((pg) =>
  (STUDIO_BOOK_LIMITS.fields[pg.type] && (pg.type !== "photos" || pg.caption)) || (pg.blocks || []).length || pg.bg || pg.items || pg.steps || pg.rows || pg.gap || typeof pg.nums === "boolean" || pg.credit || pg.label || pg.heading || pg.photoAt || pg.border || pg.borderWidth || pg.style || pg.hide || (pg.photos || []).some((s) => s.fit || s.opacity || s.adj));
/* Who a book is made for, when it is not the studio's own. Named here or
   the cleaner would drop it — and a book that lost it would look like the
   studio's own and be published. That is why privacy does NOT rest on this
   field: see isBookForOthers and the shelf below. */
function cleanMadeFor(m) {
  const M = STUDIO_BOOK_LIMITS.madeFor;
  if (!m || typeof m !== "object" || !M.kinds.includes(m.kind)) return {};
  const s = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  const out = { kind: m.kind };
  for (const k of ["name", "email", "site", "instagram"]) { const v = s(m[k], M[k]); if (v) out[k] = v; }
  if (m.kind === "talent") {
    const v = s(m.modelKey, M.modelKey);
    if (v) out.modelKey = v;
    else {
      // Not on the studio's list: what was typed for them (v575). Named here or it vanishes on save.
      const r = s(m.roles, M.roles); if (r) out.roles = r;
      const ph = s(m.phone, M.phone); if (ph) out.phone = ph;
      const st = (Array.isArray(m.stats) ? m.stats : []).map((c) => ({ label: s(c && c.label, M.statLabel), value: s(c && c.value, M.statValue) })).filter((c) => c.label && c.value).slice(0, M.stats);
      if (st.length) out.stats = st;
    }
  }
  else if (/^lg_[a-z0-9]{4,36}$/.test(String(m.logo || ""))) out.logo = m.logo;
  if (M.credits.includes(m.credit)) out.credit = m.credit;
  return { madeFor: out };
}
/* A book made for someone else lives on "the shelf": its own key on this
   computer, which nothing that publishes ever reads. Its id starts "bf", so
   even a copy that somehow lost `madeFor` is still known for what it is. */
const BOOKS_FOR_OTHERS_KEY = "wps_books_for_others";
/* A whole copy of each book as this build saved it (v581). An older copy of the site — a tab left open from before a
   release — re-saves every book through its own cleaner, which drops what it doesn't know: on Oct 1 2026 a v579 tab
   turned a new calendar into an empty A4 magazine. Older builds never touch this key, so a book they rewrote without
   editing it (its updatedAt unchanged) is put back from here as it is read, and a book a newer build saved is never
   written down by an older one. Each page also leaves its build number behind, so an older tab can say it is one. */
const SITE_BUILD = Number((String((document.querySelector('script[src*="app.js?v="]') || { getAttribute: () => "" }).getAttribute("src")).match(/[?&]v=(\d+)/) || [])[1]) || 0;
try { if (SITE_BUILD > (Number(localStorage.getItem("wps_build_seen")) || 0)) localStorage.setItem("wps_build_seen", String(SITE_BUILD)); } catch (e) { /* private window */ }
window.siteBuildIsStale = () => { try { return SITE_BUILD > 0 && (Number(localStorage.getItem("wps_build_seen")) || 0) > SITE_BUILD; } catch (e) { return false; } };
const wholeKey = (key) => `${key}_whole`;
function readWhole(key) { try { const w = JSON.parse(localStorage.getItem(wholeKey(key)) || "null"); return w && typeof w === "object" && !Array.isArray(w) ? w : {}; } catch (e) { return {}; } }
// Reading: a book an older build rewrote but didn't edit comes back as this build (or an older one of ours) saved it.
function mendBooks(key, versions) {
  const whole = readWhole(key);
  return (versions || []).map((v) => { const w = v && whole[v.id]; return w && w.by <= SITE_BUILD && w.at === v.updatedAt && w.v && w.v.id === v.id ? w.v : v; });
}
// Saving: what goes down for each book, and the whole copy to write after it.
function wholeFor(key, versions) {
  const was = readWhole(key), next = {};
  const out = versions.map((v) => {
    const w = was[v.id];
    // A newer build saved this book and this one hasn't changed it: its book stands, whole.
    if (w && w.by > SITE_BUILD && w.at === v.updatedAt && w.v && w.v.id === v.id) { next[v.id] = w; return w.v; }
    next[v.id] = { by: SITE_BUILD, at: v.updatedAt, v };
    return v;
  });
  return { versions: out, whole: next };
}
// The main copy first; if the browser is full, the whole copy (only a safety net) makes way for it.
function putBooks(key, state, whole) {
  const json = JSON.stringify(state);
  try { localStorage.setItem(key, json); } catch (e) { try { localStorage.removeItem(wholeKey(key)); localStorage.setItem(key, json); } catch (e2) { return false; } }
  try { localStorage.setItem(wholeKey(key), JSON.stringify(whole)); } catch (e) { try { localStorage.removeItem(wholeKey(key)); } catch (e2) { /* nothing more to do */ } }
  return true;
}
const isBookForOthers = (v) => !!(v && (v.madeFor || /^bf/.test(String(v.id || ""))));
function getBooksForOthers() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOOKS_FOR_OTHERS_KEY) || "null");
    if (raw && Array.isArray(raw.versions)) raw.versions = mendBooks(BOOKS_FOR_OTHERS_KEY, raw.versions);
    const got = cleanStudioPortfolios(raw);
    if (got) return { versions: got.versions.filter(isBookForOthers), deleted: got.deleted };
  } catch (e) {}
  return { versions: [], deleted: [] };
}
function saveBooksForOthers(state) {
  // Never markUnpublished: there is nothing to publish.
  const clean = cleanStudioPortfolios(state);
  if (!clean) return false;
  const w = wholeFor(BOOKS_FOR_OTHERS_KEY, clean.versions.filter(isBookForOthers));
  clean.versions = w.versions;
  return putBooks(BOOKS_FOR_OTHERS_KEY, clean, w.whole);
}
window.getBooksForOthers = getBooksForOthers;
window.saveBooksForOthers = saveBooksForOthers;
window.isBookForOthers = isBookForOthers;
function getStudioPortfolios(live) {
  let local = null, published = null, remote = null, words = null;
  const older = [];
  try { local = cleanStudioPortfolios(JSON.parse(localStorage.getItem("wps_studio_portfolios") || "null")); } catch (e) {}
  try { words = cleanStudioPortfolios(JSON.parse(localStorage.getItem(STUDIO_BOOK_WORDS_KEY) || "null")); } catch (e) {}
  for (const key of STUDIO_BOOK_WORDS_OLD) { try { const got = cleanStudioPortfolios(JSON.parse(localStorage.getItem(key) || "null")); if (got) older.push(got); } catch (e) {} }
  try { published = cleanStudioPortfolios(window.WPS_DATA && window.WPS_DATA.STUDIO_PORTFOLIOS); } catch (e) {}
  try { remote = live ? cleanStudioPortfolios(live) : null; } catch (e) {}
  const deleted = [...new Set([...((local && local.deleted) || []), ...((published && published.deleted) || []), ...((remote && remote.deleted) || [])])];
  const byId = new Map();
  for (const v of [...((words && words.versions) || []), ...older.flatMap((o) => o.versions), ...((remote && remote.versions) || []), ...((published && published.versions) || []), ...((local && local.versions) || [])]) {
    const have = byId.get(v.id);
    if (!have || v.updatedAt > have.updatedAt) byId.set(v.id, v);
  }
  // A book made for someone else is never one of these, wherever it came from.
  // A book an older build rewrote but didn't edit, whichever copy it was read from, comes back whole (v581).
  const mended = mendBooks("wps_studio_portfolios", [...byId.values()]).map((v) => (byId.get(v.id) === v ? v : ((cleanStudioPortfolios({ versions: [v], deleted: [] }) || { versions: [] }).versions[0] || byId.get(v.id))));
  const versions = mended.filter((v) => !deleted.includes(v.id) && !isBookForOthers(v)).sort((a, b) => b.updatedAt - a.updatedAt);
  return { versions, deleted };
}
function saveStudioPortfolios(state) {
  if (typeof window.markUnpublished === "function") window.markUnpublished("books");
  const clean = cleanStudioPortfolios(state);
  if (!clean) return false;
  const w = wholeFor("wps_studio_portfolios", clean.versions.filter((v) => !isBookForOthers(v)));
  clean.versions = w.versions;
  if (!putBooks("wps_studio_portfolios", clean, w.whole)) return false;
  /* One safety copy, under the newest key. The same copy used to be written
     under all eight older keys as well — ten copies of the library per save,
     so six books with hand-drawn lines filled the browser's 5 MB, which the
     calendar and the portfolio drafts share (Sep 2026 audit, K7). The older
     keys are only read now (a tab from before could still have written one),
     and each is cleared once this copy is safely down. */
  try {
    const copy = JSON.stringify({ versions: clean.versions.filter(studioBookHasWords), deleted: [] });
    localStorage.setItem(STUDIO_BOOK_WORDS_KEY, copy);
    for (const key of STUDIO_BOOK_WORDS_OLD) { try { localStorage.removeItem(key); } catch (e) {} }
  } catch (e) { /* the main copy is saved; this is a safety net */ }
  return true;
}
window.cleanStudioPortfolios = cleanStudioPortfolios;
window.getStudioPortfolios = getStudioPortfolios;
window.saveStudioPortfolios = saveStudioPortfolios;
window.STUDIO_BOOK_LIMITS = STUDIO_BOOK_LIMITS;


/* ---- testimonials -------------------------------------------------------
   What people have written about working with the studio, and the only store
   of them. They arrive as email (the form on /testimonials has nowhere else
   to send them — there is no server), so putting one on the site is the
   studio typing it in here and publishing. That is also the moderation: a
   stranger cannot write onto the page, only into the inbox.

   Shape published in data.js: { items: [...], deleted: [...] }, merged by id
   with newest-updatedAt winning, exactly as MODEL_PDFS and STUDIO_PORTFOLIOS
   are. Two devices can both add one without either losing the other's, and a
   deletion is durable rather than being undone by the next device to publish.

   The documentation a writer attached — a letterhead, an email, a screenshot
   — is deliberately NOT here. It sits in the studio's Gmail, where the signed
   contracts sit, because this repository is public and a client's paperwork
   is not ours to publish. All that crosses is `verified`: the studio saw it.

   TRAP, the same one the invite codes have: this normaliser drops any field
   it does not name. A new field on a testimonial must be added here too, or
   it will vanish the next time the page is reloaded. */
const TESTIMONIAL_STORE_LIMITS = { quote: 900, name: 60, role: 80, shoot: 80, kindOther: 60, items: 200 };
function cleanTestimonials(state) {
  if (!state || typeof state !== "object") return { items: [], deleted: [] };
  const str = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x).slice(0, 400) : []);
  const KINDS = ["model", "brand", "workshop", "other"];
  const items = (Array.isArray(state.items) ? state.items : []).map((t) => {
    if (!t || typeof t !== "object" || typeof t.id !== "string" || !t.id) return null;
    const quote = str(t.quote, TESTIMONIAL_STORE_LIMITS.quote);
    if (!quote) return null; // a testimonial with no words is not one
    const rating = Math.round(Number(t.rating) || 0);
    return {
      id: t.id,
      quote,
      by: str(t.by, TESTIMONIAL_STORE_LIMITS.name) || "Anonymous",
      role: str(t.role, TESTIMONIAL_STORE_LIMITS.role),
      kind: KINDS.includes(t.kind) ? t.kind : "",
      // What an "Other" does ("Stylist"), when the studio or the writer said.
      kindOther: KINDS.includes(t.kind) && t.kind === "other" ? str(t.kindOther, TESTIMONIAL_STORE_LIMITS.kindOther) : "",
      // Out of five, and 0 means "not rated" rather than "rated nothing".
      rating: rating >= 1 && rating <= 5 ? rating : 0,
      // Free text on purpose ("March 2026", "after the Goa shoot"): it is a
      // caption under a name, not a date anything sorts or compares by.
      dateLabel: str(t.dateLabel, 40),
      shoot: str(t.shoot, TESTIMONIAL_STORE_LIMITS.shoot),
      shootId: str(t.shootId, 80),
      verified: t.verified === true,
      // A client who allowed the words but not the name or the project: the
      // card says "A private client" and never names a shoot.
      confidential: t.confidential === true,
      onHome: t.onHome !== false,
      updatedAt: Number(t.updatedAt) || 0
    };
  }).filter(Boolean).slice(0, TESTIMONIAL_STORE_LIMITS.items);
  return { items, deleted: ids(state.deleted) };
}
/* The merged list: what is live, what another device published while this one
   was not looking, and what has been typed in here since. Newest wins per id,
   and anything deleted anywhere stays deleted. */
function getTestimonials(live) {
  let local = null, published = null, remote = null;
  try { local = cleanTestimonials(JSON.parse(localStorage.getItem("wps_testimonials") || "null")); } catch (e) {}
  try { published = cleanTestimonials(window.WPS_DATA && window.WPS_DATA.TESTIMONIALS); } catch (e) {}
  try { remote = live ? cleanTestimonials(live) : null; } catch (e) {}
  const deleted = [...new Set([
    ...((local && local.deleted) || []),
    ...((published && published.deleted) || []),
    ...((remote && remote.deleted) || [])
  ])];
  const byId = new Map();
  for (const t of [...((remote && remote.items) || []), ...((published && published.items) || []), ...((local && local.items) || [])]) {
    const have = byId.get(t.id);
    if (!have || t.updatedAt >= have.updatedAt) byId.set(t.id, t);
  }
  const items = [...byId.values()].filter((t) => !deleted.includes(t.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  return { items, deleted };
}
function saveTestimonials(state) {
  if (typeof window.markUnpublished === "function") window.markUnpublished("testimonials");
  const clean = cleanTestimonials(state);
  try { localStorage.setItem("wps_testimonials", JSON.stringify(clean)); } catch (e) { return false; }
  return true;
}
window.cleanTestimonials = cleanTestimonials;
window.getTestimonials = getTestimonials;
window.saveTestimonials = saveTestimonials;
window.TESTIMONIAL_STORE_LIMITS = TESTIMONIAL_STORE_LIMITS;

/* ---- the people the studio photographs ----------------------------------
   One record per model, holding what belongs to the person rather than to any
   one shoot: their name, their own social handles, their measurements, the
   agency representing them. Albums and individual photographs point at a
   record by `key` — a slug of the name — so the same model tagged on a test
   shoot in March and on a brand's campaign in September is one person with
   one card, however their name happened to be typed the second time.

   Why this exists at all: a comp card used to be assembled by grouping albums
   on the raw text of the "Model / talent" credit. That works while every
   album is one model's test shoot and breaks the moment it is not — a brand's
   day with six models has one credit line naming all six, belongs to the
   client, and has frames with two models in one picture. See the model-tagging
   note in app.js for how photographs are dealt out to the people in them.

   An album still carries its own copy of these fields, and still answers for
   a model with no record here (see `sources` in buildCompCardDisplayList), so
   nothing published before this existed changed shape or behaviour.

   TRAP, the same one the testimonials and invite codes have: this normaliser
   drops any field it does not name. A new field on a model must be added here
   too, or it will vanish the next time the page is reloaded. The per-surface
   visibility switches are matched by shape rather than listed, so adding one
   to REP_SWITCHES in app.js needs no change here. */
const MODEL_STORE_LIMITS = { name: 80, credit: 300, stat: 40, email: 120, items: 400 };
function cleanModels(state) {
  if (!state || typeof state !== "object") return { items: [], deleted: [] };
  const list = Array.isArray(state) ? state : (Array.isArray(state.items) ? state.items : []);
  const str = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x).slice(0, 400) : []);
  const items = list.map((m) => {
    if (!m || typeof m !== "object") return null;
    const key = str(m.key, 120);
    const name = str(m.name, MODEL_STORE_LIMITS.name);
    // A record with no key cannot be pointed at, and one with no name has
    // nothing to print on a card. Either way it is not a model.
    if (!key || !name) return null;
    const out = {
      key,
      name,
      // The credit line as it is typed everywhere else on the site —
      // "Name (@handle; site.com)" — because that is the form the comp card,
      // the lightbox and the PDFs already know how to read handles out of.
      talent: str(m.talent, MODEL_STORE_LIMITS.credit) || name,
      height: str(m.height, MODEL_STORE_LIMITS.stat),
      chest: str(m.chest, MODEL_STORE_LIMITS.stat),
      chestLabel: str(m.chestLabel, 20),
      waist: str(m.waist, MODEL_STORE_LIMITS.stat),
      hips: str(m.hips, MODEL_STORE_LIMITS.stat),
      shoes: str(m.shoes, MODEL_STORE_LIMITS.stat),
      modelHair: str(m.modelHair, MODEL_STORE_LIMITS.stat),
      modelEyes: str(m.modelEyes, MODEL_STORE_LIMITS.stat),
      modelSize: str(m.modelSize, 8),
      agencyCredit: str(m.agencyCredit, MODEL_STORE_LIMITS.credit),
      agency: str(m.agency, MODEL_STORE_LIMITS.name),
      agencyHandle: str(m.agencyHandle, 120),
      agencySite: str(m.agencySite, 200),
      agencyLinks: (Array.isArray(m.agencyLinks) ? m.agencyLinks : []).slice(0, 8)
        .map((l) => (l && typeof l === "object" ? { kind: str(l.kind, 20), label: str(l.label, 120), url: str(l.url, 300) } : null))
        .filter((l) => l && l.url),
      modelEmail: str(m.modelEmail, MODEL_STORE_LIMITS.email),
      modelTypes: (Array.isArray(m.modelTypes) ? m.modelTypes : []).slice(0, 4).map((t) => str(t, 40)).filter(Boolean),
      updatedAt: Number(m.updatedAt) || 0
    };
    // Under 18: written only when ticked, so every record from before stays as it was.
    if (m.under18 === true) out.under18 = true;
    if (typeof m.showStatsOnCompCard === "boolean") out.showStatsOnCompCard = m.showStatsOnCompCard;
    if (typeof m.showStatsOnModelPortfolio === "boolean") out.showStatsOnModelPortfolio = m.showStatsOnModelPortfolio;
    // Matched by shape, not by a list that would have to be kept in step with
    // REP_SWITCHES × REP_SURFACES in app.js.
    Object.keys(m).forEach((k) => {
      if (/^show[A-Za-z]+On(CompCard|Home|Pdf)$/.test(k) && typeof m[k] === "boolean") out[k] = m[k];
    });
    if (m.socialsChosen === true) out.socialsChosen = true;   // v585: its switches were chosen, not the form's first ticks
    return out;
  }).filter(Boolean);
  // One record per key: a duplicate key would give the model two cards, which
  // is the exact failure this registry exists to prevent.
  const byKey = new Map();
  for (const m of items) {
    const have = byKey.get(m.key);
    if (!have || m.updatedAt >= have.updatedAt) byKey.set(m.key, m);
  }
  return { items: [...byKey.values()].slice(0, MODEL_STORE_LIMITS.items), deleted: ids(state.deleted) };
}
/* The merged list: what is live, what another device published while this one
   was not looking, and what has been typed in here since. Newest wins per key,
   and anyone deleted anywhere stays deleted. */
function getModels(live) {
  let local = null, published = null, remote = null;
  try { local = cleanModels(JSON.parse(localStorage.getItem("wps_models") || "null")); } catch (e) {}
  try { published = cleanModels(window.WPS_DATA && window.WPS_DATA.MODELS); } catch (e) {}
  try { remote = live ? cleanModels(live) : null; } catch (e) {}
  const deleted = [...new Set([
    ...((local && local.deleted) || []),
    ...((published && published.deleted) || []),
    ...((remote && remote.deleted) || [])
  ])];
  const byKey = new Map();
  for (const m of [...((remote && remote.items) || []), ...((published && published.items) || []), ...((local && local.items) || [])]) {
    const have = byKey.get(m.key);
    if (!have || m.updatedAt >= have.updatedAt) byKey.set(m.key, m);
  }
  const items = [...byKey.values()].filter((m) => !deleted.includes(m.key))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return { items, deleted };
}
function saveModels(state) {
  if (typeof window.markUnpublished === "function") window.markUnpublished("models");
  const clean = cleanModels(state);
  try { localStorage.setItem("wps_models", JSON.stringify(clean)); } catch (e) { return false; }
  // The live list a visitor's page reads is the published one; this keeps the
  // admin's own pages showing what was just typed without a reload.
  try { if (window.WPS_DATA) window.MODELS = clean.items; } catch (e) {}
  return true;
}
window.cleanModels = cleanModels;
window.getModels = getModels;
window.saveModels = saveModels;
window.MODEL_STORE_LIMITS = MODEL_STORE_LIMITS;


/* ---- saved model-portfolio PDFs ----------------------------------------
   An arrangement the studio built for a model: which photos, in what order,
   the layout, the cover and any nudge given to a photo. Saved by name so it
   can be reopened months later and sent again, with or without the watermark.

   What is stored is the ARRANGEMENT, not the finished file. Three reasons:
   a PDF is about a megabyte and this repository is public, so the file would
   be downloadable by anyone who guessed its address; the arrangement is a few
   hundred bytes of ids; and reopening it draws from the photos and the type
   settings as they are TODAY, so a saved portfolio improves when the work
   does rather than going stale. Both downloads are then a press away, as they
   already are for a PDF made from scratch.

   Shape mirrors STUDIO_PORTFOLIOS above — versions by id, a deleted list, and
   newest-updatedAt wins — so publishing from two devices merges rather than
   one silently replacing the other. */
const MODEL_PDF_LIMITS = { perModel: 12, name: 60 };
function cleanModelPdfs(state) {
  if (!state || typeof state !== "object") return { versions: [], deleted: [] };
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x).slice(0, 60) : []);
  const versions = (Array.isArray(state.versions) ? state.versions : []).map((v) => {
    if (!v || typeof v !== "object" || typeof v.id !== "string" || !v.id) return null;
    const sp = v.spec && typeof v.spec === "object" ? v.spec : {};
    const adjust = {};
    if (sp.adjust && typeof sp.adjust === "object") {
      for (const [k, a] of Object.entries(sp.adjust).slice(0, 60)) {
        if (!a || typeof a !== "object") continue;
        const num = (n, lo, hi) => { const x = Number(n); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0; };
        adjust[k] = { x: num(a.x, -1, 1), y: num(a.y, -1, 1), zoom: Math.min(4, Math.max(1, Number(a.zoom) || 1)) };
      }
    }
    return {
      id: v.id,
      shootId: typeof v.shootId === "string" ? v.shootId : "",
      // The model it belongs to (from Models), so editing the Instagram link
      // inside their card's name no longer hides their saved portfolios.
      // Named here or this normaliser drops it (Sep 26 2026).
      ...(typeof v.modelKey === "string" && v.modelKey.trim() ? { modelKey: v.modelKey.trim().slice(0, 160) } : {}),
      name: String(v.name || "").slice(0, MODEL_PDF_LIMITS.name),
      updatedAt: Number(v.updatedAt) || 0,
      spec: {
        pages: [2, 3].includes(sp.pages) ? sp.pages : 1,
        count: Math.min(18, Math.max(1, Number(sp.count) || 5)),
        // The client's own answer for each page, one to six a page. `count`
        // and the older `firstPage` are kept so an arrangement saved before
        // this still reopens as the PDF it was saved as.
        perPage: (Array.isArray(sp.perPage) ? sp.perPage : []).slice(0, 3)
          .map((n) => Math.min(6, Math.max(1, Number(n) || 1))),
        // Photo id → 1 or 2 places across, where the client overruled the page.
        span: (() => {
          const out = {};
          if (sp.span && typeof sp.span === "object") {
            for (const [k, v] of Object.entries(sp.span).slice(0, 60)) {
              if (typeof k === "string" && k && (Number(v) === 1 || Number(v) === 2)) out[k] = Number(v);
            }
          }
          return out;
        })(),
        firstPage: Math.min(6, Math.max(0, Number(sp.firstPage) || 0)),
        picks: ids(sp.picks),
        cleared: ids(sp.cleared),
        lead: typeof sp.lead === "string" ? sp.lead : "",
        cover: sp.cover === true,
        coverId: typeof sp.coverId === "string" ? sp.coverId : "",
        coverStyle: ["full", "framed", "split", "split-wide"].includes(sp.coverStyle) ? sp.coverStyle : "full",
        // Whether pose tags print at all. Named here because this normaliser
        // drops any field it does not name — the same gate that lost
        // `split-wide` above for a month. `!== false` rather than `=== true`
        // so an arrangement saved before the switch existed reopens the way it
        // was saved, with tags wanted.
        // Pose labels, per page since v495. A scalar is an arrangement saved
        // when the switch governed the whole PDF, and is widened on load; the
        // absent case must still mean ON, which is why this tests !== false
        // rather than === true.
        tags: Array.isArray(sp.tags)
          ? sp.tags.slice(0, 3).map((v) => v !== false)
          : sp.tags !== false,
        tagPlace: ["in", "below", "above"].includes(sp.tagPlace) ? sp.tagPlace : "in",
        tagAlign: ["left", "center", "right"].includes(sp.tagAlign) ? sp.tagAlign : "left",
        layout: sp.layout === "equal" ? "equal" : "lead",
        /* EVERYTHING the builder decides per page had been falling through
           this gate, which keeps only the fields it names: the per-page
           layouts, the per-page columns, where each page's big photograph
           sits, and the three alignment choices were all saved by the builder
           and thrown away here. The studio changed a saved arrangement,
           pressed Update, reopened it and found the change gone — which is
           why Update read as a button that does nothing (Sep 24 2026). The
           same gate that lost `split-wide` for a month.

           Absent still means the old default in every case, so an
           arrangement saved before any of this reopens exactly as it was. */
        layouts: (Array.isArray(sp.layouts) ? sp.layouts : []).slice(0, 3)
          .map((x) => (x === "equal" ? "equal" : "lead")),
        cols: (Array.isArray(sp.cols) ? sp.cols : []).slice(0, 3)
          .map((n) => (Number(n) === 2 || Number(n) === 3 ? Number(n) : 0)),
        bigAt: (Array.isArray(sp.bigAt) ? sp.bigAt : []).slice(0, 3)
          .map((x) => (["top", "bottom", "left", "right"].includes(x) ? x : "")),
        detailsAlign: ["left", "centre", "right"].includes(sp.detailsAlign) ? sp.detailsAlign : "left",
        ...(["left", "centre", "right"].includes(sp.statsAlign) ? { statsAlign: sp.statsAlign } : {}),
        ...(["left", "centre", "right"].includes(sp.contactAlign) ? { contactAlign: sp.contactAlign } : {}),
        /* The name on the pages after the cover (Dec 2026): whether it prints, and which side it lines up to. Named here or
           this normaliser drops them and the studio finds both back where they were on reopening. Absent means on, at the
           left, as every PDF has had it; off is written only when it is off. */
        ...(sp.nameOn === false ? { nameOn: false } : {}),
        ...(["left", "centre", "right"].includes(sp.nameAlign) ? { nameAlign: sp.nameAlign } : {}),
        /* Which contact details this PDF shows where the studio overruled the
           album (v587). Named here or this normaliser drops it, and the studio
           would find the switch back where it was on reopening. Kinds and
           true/false only — the details themselves never come here: this file
           is public. Absent means "as the album has them". */
        ...(() => {
          const out = {};
          if (sp.contactOn && typeof sp.contactOn === "object") {
            for (const [k, x] of Object.entries(sp.contactOn).slice(0, 24)) {
              if (/^[a-z][a-z0-9-]{0,30}$/.test(k) && typeof x === "boolean") out[k] = x;
            }
          }
          return Object.keys(out).length ? { contactOn: out } : {};
        })(),
        /* Which measurements this PDF shows where the studio overruled the album, and whether it carries the studio's
           branding (v620). Named here or this normaliser drops them and the studio finds both back where they were on
           reopening. Kinds and true/false only; branding is written only when it is OFF, so an old arrangement and a
           PDF that kept it read the same. */
        ...(() => {
          const out = {};
          if (sp.statsOn && typeof sp.statsOn === "object") {
            for (const [k, x] of Object.entries(sp.statsOn).slice(0, 12)) {
              if (["height", "chest", "waist", "hips", "shoes", "hair", "eyes", "size"].includes(k) && typeof x === "boolean") out[k] = x;
            }
          }
          return Object.keys(out).length ? { statsOn: out } : {};
        })(),
        ...(sp.branding === false ? { branding: false } : {}),
        // How much air between the photographs. Absent means "medium".
        ...(["none", "narrow", "wide"].includes(sp.spacing) ? { spacing: sp.spacing } : {}),
        order: ids(sp.order),
        fewerOnTop: sp.fewerOnTop === true,
        adjust
      }
    };
  }).filter(Boolean);
  return { versions, deleted: ids(state.deleted) };
}
function getModelPdfs(live) {
  let local = null, published = null, remote = null;
  try { local = cleanModelPdfs(JSON.parse(localStorage.getItem("wps_model_pdfs") || "null")); } catch (e) {}
  try { published = cleanModelPdfs(window.WPS_DATA && window.WPS_DATA.MODEL_PDFS); } catch (e) {}
  try { remote = live ? cleanModelPdfs(live) : null; } catch (e) {}
  const deleted = [...new Set([...((local && local.deleted) || []), ...((published && published.deleted) || []), ...((remote && remote.deleted) || [])])];
  const byId = new Map();
  for (const v of [...((remote && remote.versions) || []), ...((published && published.versions) || []), ...((local && local.versions) || [])]) {
    const have = byId.get(v.id);
    if (!have || v.updatedAt > have.updatedAt) byId.set(v.id, v);
  }
  const versions = [...byId.values()].filter((v) => !deleted.includes(v.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  return { versions, deleted };
}
function saveModelPdfs(state) {
  if (typeof window.markUnpublished === "function") window.markUnpublished("model portfolios");
  const clean = cleanModelPdfs(state);
  try { localStorage.setItem("wps_model_pdfs", JSON.stringify(clean)); } catch (e) { return false; }
  return true;
}
window.cleanModelPdfs = cleanModelPdfs;
window.getModelPdfs = getModelPdfs;
window.saveModelPdfs = saveModelPdfs;
window.MODEL_PDF_LIMITS = MODEL_PDF_LIMITS;


/* ---- contract archive text ----
   Moved to contracts.js so the booking page can render the real document
   instead of a hand-written copy that drifted three versions behind.
   app.js loads it on demand; everything here still reads
   window.WPS_CONTRACT_ARCHIVE exactly as before. */



/* ---- package-editor CRUD ---- */
/* Prices save as they are typed (commitPrices in wireCalendar) and go to the
   site with the one "Publish now" bar. Codes are dated only when a code itself
   changes (persistAdminPromoCodes / persistAdminInviteCodes): publishing a
   price from one device must never outdate a code published from another
   (Sep 29 2026). */
window.resetAdminCustomPackages = function() {
  /* Named for what it does: it drops this device's price edits and shows
     the live prices. It said "reset to default values", which it never did
     (Sep 2026 audit, A14). */
  if (confirm("Drop the price changes on this device and use the prices that are live on the site?")) {
    localStorage.removeItem("wps_custom_packages");
    localStorage.removeItem("wps_tfp_package");
    localStorage.removeItem("wps_at_wps_custom_packages");
    localStorage.removeItem("wps_at_wps_tfp_package");
    alert("This device now shows the live prices.");
    if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  }
};

window.addNewAdminPackageRow = function() {
  const pkgs = getAdminPackages();
  if (pkgs.length >= 15) {
    alert("Maximum 15 package tiers allowed!");
    return;
  }
  const nextNum = pkgs.length + 1;
  const lastPrice = pkgs.length ? pkgs[pkgs.length - 1].price : 10000;
  pkgs.push({
    id: `pkg_${nextNum}`,
    name: `Custom Package Tier #${nextNum}`,
    price: lastPrice + 10000,
    specs: "Custom Proofing & Master Retouched Deliverables"
  });
  localStorage.setItem("wps_custom_packages", JSON.stringify(pkgs));
  stampSetting("wps_custom_packages");
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  if (typeof toast === "function") toast(`➕ Package ${nextNum} added. Set its name and price, then press "Publish now".`);
};

// Test shoots are gated behind an invite code, so the shareable link
// carries the primary code: the form verifies it on load and switches
// itself to the collaboration type.
window.copyTfpBookingLink = function() {
  const code = (typeof window.getAdminInviteCode === "function" ? window.getAdminInviteCode() : "NERDYBRAND");
  const url = `https://www.nerdyphotographer.in/book?invite=${encodeURIComponent(code)}`;
  navigator.clipboard.writeText(url).then(() => {
    if (typeof toast === "function") toast(`Test shoot link copied: ${url}`);
    else alert(`Test shoot link: ${url}`);
  }).catch(() => {
    alert(`Test shoot link: ${url}`);
  });
};

window.copyPackageBookingLink = function(price) {
  const url = `https://www.nerdyphotographer.in/book?package=${price}`;
  navigator.clipboard.writeText(url).then(() => {
    if (typeof toast === "function") toast(`🔗 Shareable Booking Link copied: ${url}`);
    else alert(`Shareable Link: ${url}`);
  }).catch(() => {
    alert(`Shareable Link: ${url}`);
  });
};

window.deleteAdminPackageRow = function(index) {
  const pkgs = getAdminPackages();
  if (pkgs.length <= 1) {
    alert("Minimum 1 package tier must remain!");
    return;
  }
  const pkgName = pkgs[index]?.name || `Tier #${index + 1}`;
  if (confirm(`Delete Package Tier #${index + 1} (${pkgName})?`)) {
    pkgs.splice(index, 1);
    localStorage.setItem("wps_custom_packages", JSON.stringify(pkgs));
    stampSetting("wps_custom_packages");
    if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
    if (typeof toast === "function") toast("🗑️ Package removed.");
  }
};

window.moveAdminPackageRow = function(index, dir) {
  const pkgs = getAdminPackages();
  const targetIndex = index + dir;
  if (targetIndex < 0 || targetIndex >= pkgs.length) return;
  
  const temp = pkgs[index];
  pkgs[index] = pkgs[targetIndex];
  pkgs[targetIndex] = temp;
  
  localStorage.setItem("wps_custom_packages", JSON.stringify(pkgs));
  stampSetting("wps_custom_packages");
  if (typeof renderAdminPackagesEditor === "function") renderAdminPackagesEditor();
  if (typeof toast === "function") toast("↕️ Packages reordered.");
};


/* ============================================================
   The half that lived inside app.js's IIFE.
   ============================================================ */
(() => {
  "use strict";
  const A = window.WPS_ADMIN_API;
  if (!A) {
    console.error("admin.js loaded without WPS_ADMIN_API — app.js is older than this file, or did not finish. Reload with “Load fresh version”.");
    return;
  }
  const {
    $, ACTIVITIES, BRANDS, CHEST_LABELS, SIZE_LABELS, CLIENTS, LOOKS,
    MODEL_TYPES_MAX, MODEL_TYPE_MAXLEN, REP_SURFACES, REP_SWITCHES, TYPES, addCalBooking,
    albumClients, backfillPublishedOnlyFields, mergeAlbumCopies, chestLabelOf, classifySocial, cleanIgHandle, createHoldFromContract,
    esc, escJs, extractPalette, followAlbumText, getCalDateKey, getCalDateStatus,
    getContractEmailStatuses, getLocalContractAudits, getTalentCleanName, igHandleFromCredit, isAdmin, isDecidableHold,
    isSigImage, kineticH1, legacyClientOf, loadShoots, localTombstones, lookByKey,
    albumModelKeys, feedsModelCards, modelKeyOf, modelNameFromKey, modelRoster, photoModelKeys, slugify,
    lookLabel, modelTypeLabel, modelTypeOptions, modelTypesOf, normalizeModelType, parseDeletedIdsFromDataJs,
    parseIgHandle, parseKavyarLink, parseObjectAfterKey, parseShootsFromDataJs, parseValueAfterKey, photoSrc,
    putShoot, readAsDataURL, removeCalBooking, render, repSwitchValues, resize, webPhoto, isPhotoFile, refusedPhotosText,
    saveCalendarSettings, showRep, showsOnModelPage, siteFromCredit, socialsFromCredit, syncCalendarWithAudits,
    syncCalendarWithShoots, toast, toggleCalDateBlock, uid, updateCalBooking, view,
    wireView,
    // The "Where it shows" preview (v635).
    asVisitor, renderLbSidebar, buildCompCardDisplayList, qualifiesAsCompCard, cardShoots, visibleModelLinks, visibleAgencyLinks, statText,
    // Per-person choices (v636).
    CREW_ROLES,
  } = A;
  // SHOOTS is reassigned on every load, so it is read live rather than
  // captured once: a snapshot here would leave the studio editing the album
  // list as it was when admin mode was switched on.
  const shootsNow = A.shoots;

  /* ---- contract-version selects ---- */
  // Contract version <select>s used to hard-code every version, so each new
  // release meant editing three lists that only grew. They are built from the
  // archive instead: the two active versions up front (plus the one an older
  // booking already carries), everything else behind "Older versions…".
  const contractVersionLabel = (key) => {
    const num = (key.match(/V(\d+\.\d+)/) || [])[1] || key;
    if (/COMMERCIAL/.test(key)) return `Commercial contract V${num}`;
    if (/TFP/.test(key)) return `Test shoot / TFP release V${num}`;
    return `Studio terms V${num}`;
  };
  const contractVersionKeys = () => Object.keys(window.WPS_CONTRACT_ARCHIVE || {}).sort((a, b) => {
    const kind = (k) => /COMMERCIAL/.test(k) ? 0 : /TFP/.test(k) ? 1 : 2;
    const num = (k) => parseFloat((k.match(/V(\d+\.\d+)/) || [])[1] || 0);
    return kind(a) - kind(b) || num(b) - num(a);
  });
  /* The Contract Vault's cards, one per version in the archive (WPS_CONTRACT_ARCHIVE),
     so a new version appears here the moment contracts.js has it. These were
     written out by hand, and stopped at V3.7 while the contracts went on to
     V4.2. Active versions first, then each kind newest to oldest. */
  const vaultCardsHtml = () => {
    const A = window.WPS_CONTRACT_ARCHIVE || {};
    const act = [window.ACTIVE_CONTRACTS.commercial, window.ACTIVE_CONTRACTS.tfp];
    const keys = contractVersionKeys().sort((a, b) => (act.includes(b) ? 1 : 0) - (act.includes(a) ? 1 : 0));
    return keys.map((k) => {
      const c = A[k] || {};
      const isAct = act.includes(k), tfp = /TFP/.test(k), com = /COMMERCIAL/.test(k);
      const tone = tfp ? "#059669" : "var(--accent)";
      const kindLabel = com ? "COMMERCIAL" : tfp ? "TFP / TEST SHOOT" : "STUDIO TERMS";
      const num = (k.match(/V(\d+\.\d+)/) || [])[0] || k;
      const tag = `${num} ${kindLabel} (${isAct ? "ACTIVE" : "ARCHIVED"})`;
      const tagStyle = isAct
        ? `background: ${tone}; color: #fff;`
        : "background: var(--bone); border: 1px solid var(--line); color: var(--ink-soft);";
      const cardStyle = isAct ? `border: 1.5px solid ${tone}; box-shadow: var(--shadow-sm);` : "border: 1px solid var(--line);";
      const btn = isAct ? ` primary" style="font-size: var(--font-xs); flex: 1; font-weight: 700;${tfp ? " background: #059669; border-color: #059669;" : ""}` : `" style="font-size: var(--font-xs); flex: 1;`;
      return `
          <div style="background: var(--paper); ${cardStyle} border-radius: 12px; padding: 20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap: 8px; flex-wrap: wrap;">
              <span style="font-family: var(--mono-font); font-size: var(--font-xs); ${tagStyle} padding: 3px 8px; border-radius: 4px; font-weight: 700;">${esc(tag)}</span>
              <span style="font-size: var(--font-xs); color: var(--ink-soft); font-family: var(--mono-font);">${esc(c.effectiveDate || "")}</span>
            </div>
            <h3 style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; margin: 12px 0 6px;">${esc(c.title || k)}</h3>
            <p style="font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.5; margin-bottom: 16px; display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden;">${esc(c.summary || "")}</p>
            <div style="display: flex; gap: 8px;"><button type="button" class="admin-cal-btn${btn}" onclick="window.openContractArchiveModal('${esc(k)}')">👁 Review</button><button type="button" class="admin-cal-btn" style="font-size: var(--font-xs);" onclick="window.openPdfContractGenerator('', '', '${esc(k)}')">📄 Print PDF</button></div>
          </div>`;
    }).join("");
  };
  const contractVersionOptionsHtml = ({ selected = "", pending = false, custom = true, expanded = false } = {}) => {
    const active = [window.ACTIVE_CONTRACTS.commercial, window.ACTIVE_CONTRACTS.tfp];
    const all = contractVersionKeys();
    const keys = expanded ? all : all.filter(k => active.includes(k) || k === selected);
    const opt = (v, label) => `<option value="${esc(v)}"${v === selected ? " selected" : ""}>${esc(label)}</option>`;
    let html = "";
    if (pending) html += opt("Pending Agreement", "Pending agreement · not signed yet");
    // Some bookings need no contract at all (the owner, Oct 2026: "this should have an option not required").
    if (pending) html += opt("Not Required", "Not required · no contract for this booking");
    html += keys.map(k => opt(k, `${contractVersionLabel(k)} ${active.includes(k) ? "(active)" : "(archived)"}`)).join("");
    if (custom) html += opt("Custom Contract", "Custom contract / MSA");
    if (!expanded && keys.length < all.length) html += `<option value="__older__">Older versions…</option>`;
    return html;
  };
  // Picking "Older versions…" swaps the full list in and restores the value
  // that was selected before, so the pick itself never becomes the answer.
  document.addEventListener("change", (e) => {
    const sel = e.target;
    if (!(sel instanceof HTMLSelectElement) || !sel.dataset.contractSelect) return;
    if (sel.value !== "__older__") { sel.dataset.prevValue = sel.value; return; }
    const prev = sel.dataset.prevValue || "";
    sel.innerHTML = contractVersionOptionsHtml({ selected: prev, pending: sel.dataset.pending === "1", custom: sel.dataset.custom !== "0", expanded: true });
    sel.value = prev && Array.from(sel.options).some(o => o.value === prev) ? prev : sel.options[0].value;
  }, true);

  /* ---- GitHub api helpers ---- */
  const GH_REPO = "prateeksaxenaphotography-maker/Fictional-spoon";
  const GH_BRANCH = "main";
  const GH_API = `https://api.github.com/repos/${GH_REPO}`;

  // A credential GitHub has rejected is cleared wherever it is discovered, not
  // only in ghApi. fetchRemoteData runs before any ghApi call and used to throw
  // on 401 while leaving the dead token in storage: the sync then aborted, the
  // prompt never reappeared (it only shows when nothing is stored), and every
  // subsequent publish dead-ended on the same error with no way to enter a new
  // token short of clearing localStorage by hand.
  function clearRejectedToken(reason = "401") {
    localStorage.removeItem("wps-github-pat");
    localStorage.removeItem("wps-github-pat-at");
    return explains(new Error(`GitHub rejected the token (${reason}). It was cleared — you'll be asked for a new one on the next publish.`));
  }

  // GitHub answers a token that CAN'T touch this repo (wrong scope, a
  // fine-grained token never given access, SSO not authorized for the
  // token's org) with 403 rather than 401 -- but 403 also covers rate
  // limiting, which says nothing about the token's validity and must not
  // clear it. GitHub sets X-RateLimit-Remaining on every response, success
  // or not, so remaining === "0" is what tells the two apart. Any 403 that
  // isn't a rate limit is treated exactly like a 401: cleared and reprompted,
  // otherwise a bad token just gets silently retried forever with no way
  // back to the prompt short of clearing localStorage by hand.
  function checkAuthFailure(res) {
    if (res.status === 401) throw clearRejectedToken("401");
    if (res.status === 403 && res.headers.get("X-RateLimit-Remaining") !== "0") {
      throw clearRejectedToken("403 — insufficient permissions or SSO not authorized");
    }
  }

  // Marks an error whose message already tells the studio exactly what went
  // wrong and what to do about it, so the catch below shows it verbatim rather
  // than burying it under the generic "check the token and connection" hint.
  // A flag rather than a regex over the message text: the previous /401|abort/
  // match silently downgraded any new message that happened not to contain
  // those words.
  function explains(err) {
    err.userFacing = true;
    return err;
  }

  /* Every call to GitHub goes through here.

     Never from the browser's cache: GitHub marks its answers reusable for 60
     seconds, so "save, spot a typo, save again" read the state from before
     the first save and failed with advice about the token (Sep 2026 audit,
     A10).

     A "slow down" is waited out, not blamed on the token. GitHub's secondary
     limit — easily reached by the ~90 uploads of a 30-photo album — answers
     403 with the ordinary quota still left, which checkAuthFailure read as a
     bad token and deleted (A9). It is told apart by its Retry-After header or
     its message, and waited out up to three times; a wait longer than a
     minute and a half is reported instead, with the token kept. */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function slowDownFor(res) {
    if (res.status !== 403 && res.status !== 429) return 0;
    const after = Number(res.headers.get("Retry-After"));
    if (after > 0) return after * 1000;
    if (res.headers.get("X-RateLimit-Remaining") === "0") {
      const reset = Number(res.headers.get("X-RateLimit-Reset")) * 1000;
      return reset > Date.now() ? reset - Date.now() + 1000 : 60000;
    }
    if (res.status === 429) return 60000;
    try {
      const body = await res.clone().text();
      if (/rate limit|abuse/i.test(body)) return 60000;
    } catch (e) { /* unreadable: not a rate limit we can prove */ }
    return 0;
  }
  async function ghFetch(url, init = {}) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { cache: "no-store", ...init });
      const wait = await slowDownFor(res);
      if (wait) {
        if (wait > 90000 || attempt >= 3) {
          throw explains(new Error(`GitHub asked to slow down (too many uploads in a short time). Nothing was published and your token is fine — wait ${Math.ceil(wait / 60000)} minute${wait > 60000 ? "s" : ""} and publish again.`));
        }
        if (typeof toast === "function") toast(`GitHub asked to slow down — waiting ${Math.ceil(wait / 1000)} seconds, then carrying on…`);
        await sleep(wait);
        continue;
      }
      checkAuthFailure(res);
      return res;
    }
  }

  async function ghApi(pat, path, opts = {}) {
    const res = await ghFetch(`${GH_API}${path}`, {
      ...opts,
      headers: {
        "Authorization": `token ${pat}`,
        "Accept": "application/vnd.github+json",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!res.ok) {
      const err = new Error(`GitHub ${opts.method || "GET"} ${path} failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  /* ---- remote data + publish ---- */

  // Throws (rather than returning null) on any failure short of a genuine
  // "file doesn't exist yet" 404 — syncToGitHub's merge treats a null/empty
  // result as "nothing published remotely" and would otherwise publish a
  // local-only view of the world on a network hiccup, silently wiping out
  // shoots that only exist on other devices.
  async function fetchRemoteData(pat, ref = GH_BRANCH) {
    const res = await ghFetch(`${GH_API}/contents/data.js?ref=${ref}`, {
      headers: { "Authorization": `token ${pat}`, "Accept": "application/vnd.github.raw+json" },
    });
    // 404 is ambiguous, and reading it as "nothing published yet" is only safe
    // for one of the two things it can mean. A repo with no data.js answers
    // 404 — but so does a repo this token cannot see, because GitHub hides a
    // private repo's existence rather than admitting a permission failure. A
    // token scoped to the wrong repository therefore looked exactly like a
    // fresh one, and the empty list it returned would let the merge below
    // publish this device's view over the top of every other device's shoots.
    // So the repo itself is checked, and only a demonstrably reachable one is
    // allowed to be genuinely empty.
    if (res.status === 404) {
      const repoRes = await ghFetch(GH_API, {
        headers: { "Authorization": `token ${pat}`, "Accept": "application/vnd.github+json" },
      });
      if (!repoRes.ok) {
        throw explains(new Error(`This token cannot reach ${GH_REPO} (GitHub ${repoRes.status}) — check it grants Contents read & write on that repository. Nothing was published.`));
      }
      return { shoots: [], deletedIds: [], studioPortfolios: null, modelPdfs: null }; // repo reachable, data.js genuinely not published yet
    }
    if (!res.ok) throw new Error(`Could not read the published data.js (GitHub ${res.status}) — aborting to avoid overwriting other devices' shoots.`);
    const text = await res.text();
    const parsed = parseShootsFromDataJs(text);
    if (parsed === null) throw new Error("Could not parse the published data.js — aborting to avoid overwriting other devices' shoots.");
    // Saved portfolio books are merged with what is LIVE, not with the copy
    // this page loaded: a tab opened this morning must not publish over a book
    // edited on another device since, or bring back one deleted there. Same
    // rule as the albums above — unreadable means stop, not "none published".
    const books = parseObjectAfterKey(text, '"STUDIO_PORTFOLIOS"');
    if (books === null) throw new Error("Could not read the saved portfolio books in the published data.js — aborting so no book is overwritten.");
    // The settings that are not merged per item (prices, codes, rates) come
    // back whole, with the stamps saying when each was last changed, so the
    // publish can keep a newer copy made on another device.
    const settings = {};
    const stamps = parseObjectAfterKey(text, '"SETTINGS_AT"') || {};
    ["PACKAGES", "TFP_PACKAGE", "INVITE_CODES", "PROMO_CODES", "PORTFOLIO_PDF", "HOME_STUDIO_RATE", "HOME_STUDIO_RATE_TFP", "MEASURE_UNITS", "HOME_SLIDESHOW", "BOOK_PICTURES", "STUDIO"].forEach((k) => {
      const v = parseValueAfterKey(text, `"${k}"`);
      if (v !== undefined) settings[k] = v;
    });
    const modelPdfs = parseObjectAfterKey(text, '"MODEL_PDFS"');
    if (modelPdfs === null) throw new Error("Could not read the saved model portfolios in the published data.js — aborting so none is overwritten.");
    // Same rule as the books and the model portfolios: unreadable means stop,
    // not "none published". A testimonial is somebody's words about the
    // studio, given once; publishing over the top of them because this file
    // could not be parsed is not a mistake that can be undone by asking again.
    // A file that predates testimonials has no key at all, and that IS "none":
    // parseObjectAfterKey returns undefined for a missing key and null for one
    // it could not read.
    const testimonials = parseObjectAfterKey(text, '"TESTIMONIALS"');
    if (testimonials === null) throw new Error("Could not read the published testimonials in data.js — aborting so none is overwritten.");
    // The people the studio photographs. Same rule again: a file that predates
    // the list has no key and that IS "none", but a key this cannot read means
    // stop — republishing without it would strip every model's measurements
    // and agency from every comp card at once.
    const models = parseObjectAfterKey(text, '"MODELS"');
    if (models === null) throw new Error("Could not read the published models in data.js — aborting so none is overwritten.");
    // The live calendar, so a publish merges with it date by date rather
    // than sending this device's copy over the top (Sep 2026 audit, A3).
    const calendar = parseObjectAfterKey(text, '"CALENDAR_SETTINGS"');
    if (calendar === null) throw new Error("Could not read the published calendar in data.js — aborting so no blocked date is undone.");
    return { shoots: parsed, deletedIds: parseDeletedIdsFromDataJs(text), studioPortfolios: books || null, modelPdfs: modelPdfs || null, testimonials: testimonials || null, models: models || null, settings, stamps, calendar: calendar || null };
  }

  const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

  // Which build this page runs (the ?v= on its own app.js) against the build
  // that's live (sw.js's ASSET_VERSION, fetched past every cache). Returns
  // null when current, or when the live build can't be read: a failed check
  // must not stop the studio publishing.
  async function staleBuildCheck() {
    try {
      const tag = document.querySelector('script[src*="app.js"]');
      const loaded = Number((String(tag && tag.getAttribute("src")).match(/[?&]v=(\d+)/) || [])[1]);
      const res = await fetch(`/sw.js?cb=${Date.now()}`, { cache: "no-store" });
      const live = Number((String(res.ok ? await res.text() : "").match(/ASSET_VERSION\s*=\s*"(\d+)"/) || [])[1]);
      return loaded && live && live > loaded ? { loaded, live } : null;
    } catch (e) {
      return null;
    }
  }

    /* Measurements are typed as given, with the unit picked beside them, and
       stored with that unit ("180 cm", "5'11"", "38 in") so statText can show
       them in the studio's chosen style anywhere (Sep 2026, the owner). */
    const UNIT_CHOICES = { height: [["ftin", "ft / in"], ["cm", "cm"]], chest: [["in", "in"], ["cm", "cm"]], waist: [["in", "in"], ["cm", "cm"]], hips: [["in", "in"], ["cm", "cm"]] };
    const SHOE_SYSTEMS = ["UK", "US", "EU", "Other"];
    const statIn = (kind) => kind === "height" ? readHeight((document.getElementById("f_height_unit") || { closest: () => null }).closest(".height-group")) : composeMeasure(kind, (document.getElementById("f_" + kind) || {}).value, (document.getElementById("f_" + kind + "_unit") || {}).value);
    const shoeIn = () => composeShoe((document.getElementById("f_shoes_sys") || {}).value || "UK", (document.getElementById("f_shoes") || {}).value);
    const guessUnit = (kind, raw) => {
      const s = String(raw || "").toLowerCase();
      if (!s.trim()) return window.getMeasureUnits() === "metric" ? "cm" : (kind === "height" ? "ftin" : "in");
      if (/cm/.test(s)) return "cm";
      const n = parseFloat(s.replace(/[^\d.]/g, " ").trim()) || 0;
      if (kind === "height") return (/['’]|ft|feet/.test(s) || n < 100) ? "ftin" : "cm";
      return (/inch|\bin\b|"/.test(s) || n < 60) ? "in" : "cm";
    };
    const bareValue = (kind, raw) => String(raw || "").replace(/\s*(cm|inches|inch|in|")\s*$/i, "").trim();
    const composeMeasure = (kind, value, unit) => {
      const v = String(value || "").trim();
      if (!v) return "";
      if (unit === "cm") return /cm/i.test(v) ? v : `${v} cm`;
      if (kind === "height") {
        if (/['’]|ft|feet/i.test(v)) return v;
        const p = v.match(/^(\d)(?:[.\s]+(\d{1,2}))?$/);
        return p ? `${p[1]}'${p[2] || 0}"` : v;
      }
      return /inch|\bin\b|"/i.test(v) ? v : `${v} in`;
    };
    const splitShoe = (raw) => {
      const s = String(raw || "").trim();
      const m = s.match(/(?<![a-z])(uk|us|eur?)(?![a-z])/i);
      if (!m) return { sys: s ? "Other" : "UK", size: s };
      return { sys: m[1].toUpperCase() === "EUR" ? "EU" : m[1].toUpperCase(), size: s.replace(m[0], "").replace(/^[\s:·-]+|[\s:·-]+$/g, "").trim() };
    };
    /* Height as the owner asked (Sep 2026): feet and inches get a box each, so
       nobody has to type 5'11" into one; centimetres get one box. The unit
       picker shows the right boxes. */
    const heightParts = (raw) => {
      const s = String(raw || "").replace(/[’′]/g, "'").trim();
      const unit = guessUnit("height", raw);
      if (unit === "cm") return { unit, cm: (s.match(/\d+(?:\.\d+)?/) || [""])[0], ft: "", inch: "" };
      const m = s.match(/(\d)\s*(?:'|ft|feet|foot|\.|\s)\s*(\d{1,2})?/i) || s.match(/^(\d)$/);
      if (m) return { unit, cm: "", ft: m[1], inch: m[2] || "" };
      const cms = typeof window.measureToCm === "function" ? window.measureToCm("height", raw) : null;
      if (!cms) return { unit, cm: "", ft: "", inch: "" };
      const tot = Math.round(cms[0] / 2.54);
      return { unit, cm: "", ft: String(Math.floor(tot / 12)), inch: String(tot % 12) };
    };
    const heightGroup = (ids, raw) => {
      const h = heightParts(raw), ft = h.unit === "ftin";
      const box = "min-width: 0;";
      return `<span class="height-group" style="display: flex; gap: 6px; align-items: center;">
        <input ${ids.ft} type="text" inputmode="numeric" maxlength="1" placeholder="ft" aria-label="Feet" value="${esc(h.ft)}" style="${box} flex: 0 0 56px;"${ft ? "" : " hidden"} />
        <input ${ids.inch} type="text" inputmode="decimal" maxlength="4" placeholder="in" aria-label="Inches" value="${esc(h.inch)}" style="${box} flex: 0 0 64px;"${ft ? "" : " hidden"} />
        <input ${ids.cm} type="text" inputmode="decimal" maxlength="5" placeholder="cm" aria-label="Centimetres" value="${esc(h.cm)}" style="${box} flex: 1 1 auto;"${ft ? " hidden" : ""} />
        <select ${ids.unit} class="height-unit" aria-label="Unit" style="flex: 0 0 84px;"><option value="ftin"${ft ? " selected" : ""}>ft / in</option><option value="cm"${ft ? "" : " selected"}>cm</option></select>
      </span>`;
    };
    // Show the boxes that match the picked unit.
    document.addEventListener("change", (e) => {
      const sel = e.target && e.target.closest && e.target.closest(".height-unit");
      if (!sel) return;
      const g = sel.closest(".height-group"); if (!g) return;
      const [ftEl, inEl, cmEl] = g.querySelectorAll("input");
      const ft = sel.value === "ftin";
      ftEl.hidden = !ft; inEl.hidden = !ft; cmEl.hidden = ft;
      (ft ? ftEl : cmEl).focus();
    });
    const readHeight = (g) => {
      if (!g) return "";
      const [ftEl, inEl, cmEl] = g.querySelectorAll("input");
      const unit = g.querySelector(".height-unit").value;
      if (unit === "cm") { const v = String(cmEl.value || "").trim(); return v ? `${v} cm` : ""; }
      const f = String(ftEl.value || "").trim(), i = String(inEl.value || "").trim();
      return f ? `${f}'${i || 0}"` : "";
    };
    const composeShoe = (sys, size) => { const v = String(size || "").trim(); return !v ? "" : sys === "Other" ? v : `${sys} ${v}`; };
    const unitSelect = (kind, attrs, raw) => `<select ${attrs} aria-label="Unit" style="flex: 0 0 84px;">${UNIT_CHOICES[kind].map(([v, l]) => `<option value="${v}"${guessUnit(kind, raw) === v ? " selected" : ""}>${l}</option>`).join("")}</select>`;
    const shoeSelect = (attrs, raw) => `<select ${attrs} aria-label="Shoe size system" style="flex: 0 0 84px;">${SHOE_SYSTEMS.map((v) => `<option${splitShoe(raw).sys === v ? " selected" : ""}>${v}</option>`).join("")}</select>`;
    const measureUnitsChooser = (id) => `<label class="field" style="margin: 0;"><span>Show measurements on comp cards &amp; model portfolio in</span>
      <select id="${id}" class="measure-units-choice"><option value="imperial"${window.getMeasureUnits() === "imperial" ? " selected" : ""}>ft / in (height) and inches</option><option value="metric"${window.getMeasureUnits() === "metric" ? " selected" : ""}>cm</option></select></label>`;
    /* Booking page pictures: choose, remove, or use one for both. Kept on this device until a publish. */
    const saveBookPics = (next, said) => {
      try { localStorage.setItem("wps_book_pictures", JSON.stringify(next)); } catch (err) { toast("Not saved: this browser's storage for the site is full."); return; }
      if (typeof window.stampSetting === "function") window.stampSetting("wps_book_pictures");
      const body = document.getElementById("bookPicsBody");
      if (body) body.innerHTML = bookPicsHtml();
      toast(`${said} Press “Publish now” to show it on the booking page.`);
    };
    document.addEventListener("change", (e) => {
      if (!e.target || e.target.id !== "bookPicsSame") return;
      saveBookPics({ ...window.getBookPictures(), same: e.target.checked }, e.target.checked ? "One picture for both." : "Two pictures again.");
    });
    document.addEventListener("click", async (e) => {
      const t = e.target && e.target.closest && e.target.closest("#booking-pictures button");
      if (!t) return;
      const key = t.dataset.key;
      if (t.dataset.act === "open") {
        const grid = document.getElementById(`bookPicsGrid_${key}`);
        if (!grid) return;
        const opening = grid.hidden;
        document.querySelectorAll("#booking-pictures .bp-grid").forEach((g) => { g.hidden = true; g.innerHTML = ""; });
        if (opening) { grid.innerHTML = bookPicsChoices(key); grid.hidden = false; }
      } else if (t.dataset.act === "pick") {
        saveBookPics({ ...window.getBookPictures(), [key]: t.dataset.id }, "Picture chosen.");
      } else if (t.dataset.act === "none") {
        saveBookPics({ ...window.getBookPictures(), [key]: "none" }, "No picture there.");
      }
    });
    document.addEventListener("change", (e) => {
      if (!e.target || e.target.id !== "homeSlideSecondsInput") return;
      const n = Math.max(3, Math.min(30, Math.round(Number(e.target.value) || 5)));
      e.target.value = n;
      try { localStorage.setItem("wps_home_slideshow", JSON.stringify({ seconds: n })); } catch (err) {}
      if (typeof window.stampSetting === "function") window.stampSetting("wps_home_slideshow");
      toast(`Home page photos will change every ${n} seconds. Publish to show it on the site.`);
    });
    /* Your studio: what the form says, a preview that follows it, and Save. */
    const studioFromForm = () => {
      const kind = (document.querySelector('input[name="studioKind"]:checked') || {}).value === "own" ? "own" : "home";
      const [h, m] = String(document.getElementById("studioFinishInput")?.value || "19:00").split(":").map(Number);
      const finishBy = `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
      return window.cleanStudio({ kind, name: document.getElementById("studioNameInput")?.value, area: document.getElementById("studioAreaInput")?.value, capacity: document.getElementById("studioCapacityInput")?.value, finishBy });
    };
    const paintStudioPreview = () => {
      const box = document.getElementById("studioPreview"); if (!box) return;
      const st = studioFromForm();
      const nm = document.getElementById("studioNameInput"); if (nm) nm.placeholder = st.kind === "own" ? "nerdyphotographer.in studio" : "Home studio";
      box.innerHTML = window.studioPreviewHtml(st);
    };
    document.addEventListener("input", (e) => { if (e.target && e.target.closest && e.target.closest("#your-studio")) paintStudioPreview(); });
    document.addEventListener("change", (e) => { if (e.target && e.target.closest && e.target.closest("#your-studio")) paintStudioPreview(); });
    document.addEventListener("click", (e) => {
      if (!e.target || !e.target.closest || !e.target.closest("#studioSaveBtn")) return;
      const st = studioFromForm();
      try { localStorage.setItem("wps_studio", JSON.stringify(st)); } catch (err) { toast("Not saved: this browser's storage for the site is full."); return; }
      if (typeof window.stampSetting === "function") window.stampSetting("wps_studio");
      paintStudioPreview();
      toast(`Saved: ${window.studioLabel(st)}. Publish to put it on the booking page and in new contracts.`);
    });
    // One listener for every copy of the chooser (album form, model details).
    document.addEventListener("change", (e) => {
      const sel = e.target && e.target.closest && e.target.closest(".measure-units-choice");
      if (!sel) return;
      try { localStorage.setItem("wps_measure_units", JSON.stringify({ display: sel.value })); } catch (err) {}
      if (typeof window.stampSetting === "function") window.stampSetting("wps_measure_units");
      document.querySelectorAll(".measure-units-choice").forEach((o) => { o.value = sel.value; });
      toast(`Measurements will show in ${sel.value === "metric" ? "centimetres" : "feet and inches, and inches"}. Publish to show it on the site.`);
    });

  /* The token was typed into the browser's own prompt box, in plain view of
     anyone looking at the screen (Sep 2026 audit, A18). A small form of the
     site's own now, with the characters hidden unless "Show" is ticked.
     Resolves the token, or null when cancelled. */
  function askForToken(why = "It publishes this change for everyone.", button = "Publish") {
    return new Promise((resolve) => {
      const back = document.createElement("div");
      back.className = "token-ask";
      back.innerHTML = `
        <form class="token-ask-box" role="dialog" aria-modal="true" aria-labelledby="tokenAskTitle">
          <h2 id="tokenAskTitle">Paste your GitHub token</h2>
          <p>${why} Use a fine-grained token for this one repository, with Contents: read &amp; write and an expiry date. This device forgets it after 30 days.</p>
          <label for="tokenAskInput">GitHub token</label>
          <input id="tokenAskInput" type="password" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="github_pat_…" />
          <label class="token-ask-show"><input type="checkbox" id="tokenAskShow" /> Show</label>
          <div class="token-ask-acts"><button type="button" class="btn btn-ghost" data-token-cancel>Cancel</button><button type="submit" class="btn btn-dark">${button}</button></div>
        </form>`;
      const input = back.querySelector("#tokenAskInput");
      const done = (v) => { back.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
      const onKey = (e) => { if (e.key === "Escape") done(null); };
      back.querySelector("#tokenAskShow").addEventListener("change", (e) => { input.type = e.target.checked ? "text" : "password"; });
      back.querySelector("[data-token-cancel]").addEventListener("click", () => done(null));
      back.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim(); if (v) done(v); else input.focus(); });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(back);
      input.focus();
    });
  }

  /* The GitHub token as syncToGitHub reads it — remembered for 30 days, asked for when it is not there — for the private
     copy of books (v618), which writes its own files to the repository and so needs the same key. Returns null if none
     is given. */
  async function githubToken(why, button) {
    let pat = localStorage.getItem("wps-github-pat");
    if (pat) {
      const at = Number(localStorage.getItem("wps-github-pat-at")) || 0;
      if (!at) localStorage.setItem("wps-github-pat-at", String(Date.now()));
      else if (Date.now() - at > 30 * 86400000) { localStorage.removeItem("wps-github-pat"); localStorage.removeItem("wps-github-pat-at"); pat = null; }
    }
    if (!pat && why !== false) {
      pat = await askForToken(why, button);
      if (pat) { pat = pat.trim(); localStorage.setItem("wps-github-pat", pat); localStorage.setItem("wps-github-pat-at", String(Date.now())); }
    }
    return pat || null;
  }
  // One file's bytes straight from the repository (never from the site's cache), as the token sees them.
  async function githubRaw(pat, path, ref = GH_BRANCH) {
    return ghFetch(`${GH_API}/contents/${path}?ref=${ref}`, { headers: { "Authorization": `token ${pat}`, "Accept": "application/vnd.github.raw+json" } });
  }
  async function syncToGitHub(shootsList, { deletedIds = [], attempt = 0 } = {}) {
    /* The token used to stay in this browser for ever. It is now forgotten
       30 days after it was entered, and asked for again (Sep 2026 audit, S5,
       the owner's choice over asking every session). A token saved before
       this starts its 30 days now. */
    const PAT_DAYS = 30;
    let pat = localStorage.getItem("wps-github-pat");
    if (pat) {
      const at = Number(localStorage.getItem("wps-github-pat-at")) || 0;
      if (!at) localStorage.setItem("wps-github-pat-at", String(Date.now()));
      else if (Date.now() - at > PAT_DAYS * 86400000) {
        localStorage.removeItem("wps-github-pat");
        localStorage.removeItem("wps-github-pat-at");
        pat = null;
        toast("Your GitHub token is over 30 days old, so it was forgotten. Paste it again to publish.");
      }
    }
    if (!pat) {
      pat = await askForToken();
      if (pat) {
        pat = pat.trim();
        localStorage.setItem("wps-github-pat", pat);
        localStorage.setItem("wps-github-pat-at", String(Date.now()));
      } else {
        toast("Not published — no token was given. Your changes are saved on this device.");
        return;
      }
    }
    try {
      // A tab left open across a release keeps running the old code, and an
      // old publish step drops fields the new one writes. On 2026-09-14 a tab
      // from before v370 wiped every pose tag and the portfolio PDF settings,
      // twice in four minutes. So only the live build may publish.
      const stale = await staleBuildCheck();
      if (stale) {
        toast("This page is out of date, so nothing was published.");
        if (confirm(`A newer version of the site is live (v${stale.live}; this page is v${stale.loaded}).\n\nYour changes are saved on this device, but publishing from an out-of-date page can undo parts of the live site, so nothing was published.\n\nReload now, then publish again?`)) {
          try { sessionStorage.setItem("wps-reloaded-to-publish", "1"); } catch (e) {}
          const next = new URL(location.href);
          next.searchParams.set("_v", String(stale.live));
          location.replace(next.toString());
        }
        return false;
      }

      toast(attempt ? "Another device published a moment ago — merging with it…" : "Syncing portfolio to GitHub…");

      /* The branch is read FIRST, and everything below is built on that one
         commit: data.js is read from it and the new commit is made on top of
         it. data.js used to be read, then the photos uploaded (minutes, on a
         phone), then the commit placed on whatever the branch had become —
         so a publish from the other device in between was quietly reverted
         (Sep 2026 audit, A5). Now GitHub refuses to move the branch if it has
         moved since, and the whole merge runs again against the new state. */
      const startRef = await ghApi(pat, `/git/ref/heads/${GH_BRANCH}`);
      const baseSha = startRef.object.sha;

      // Merge with the published shoots: the newer copy of each album wins
      // (mergeAlbumCopies); shoots that only exist remotely (added from another
      // device) survive; deletes propagate.
      const remote = await fetchRemoteData(pat, baseSha); // throws -> caught below, sync aborts, nothing published
      // Deletions are permanent across devices: union this call's deletions
      // with this device's stored tombstones and the ones already published
      // in data.js. Without the published set, a deletion only held for the
      // one sync that carried it — any other device whose IndexedDB still
      // had the album would innocently publish it right back.
      const removed = new Set([...deletedIds, ...localTombstones(), ...remote.deletedIds]);
      const merged = new Map();
      remote.shoots.forEach((s) => { if (s && s.id && !s.demo && !removed.has(s.id)) merged.set(s.id, s); });
      shootsList.forEach((s) => {
        if (!s || !s.id || s.demo || removed.has(s.id)) return;
        const live = merged.get(s.id);
        merged.set(s.id, live ? mergeAlbumCopies(s, live) : s);
      });
      const shoots = [...merged.values()];

      // Local wins wholesale above, which is right for everything a device can
      // actually edit — but the 480/960px variant paths are not edited, they
      // are generated at upload. A device whose local copy has lost them (an
      // older build dropped them through the edit form) would therefore
      // republish the album without them and unpublish working files for
      // everyone. Backfill from the published copy: additive only, never
      // overwriting a path the local record already has.
      const remoteById = new Map(remote.shoots.map((s) => [s && s.id, s]));
      for (const s of shoots) {
        const r = remoteById.get(s.id);
        if (!r) continue;
        // ...and the same additive rule for fields that may only exist in the
        // published copy, so publishing from a device whose record predates
        // them cannot clear them for every visitor.
        backfillPublishedOnlyFields(s, r);
        if (!Array.isArray(r.photos)) continue;
        const rPhotos = new Map(r.photos.map((p) => [p && p.id, p]));
        for (const p of s.photos || []) {
          const rp = rPhotos.get(p.id);
          if (!rp || rp.url !== p.url) continue; // different file — its variants aren't ours
          if (!p.small && rp.small) p.small = rp.small;
          if (!p.medium && rp.medium) p.medium = rp.medium;
          // Pose and usage by the same additive rule, but only where this
          // device never had the field at all. An empty angle is a deliberate
          // "Unspecified" from the edit form, and that must still publish.
          if (p.angle === undefined && rp.angle) p.angle = rp.angle;
          if (p.usage === undefined && rp.usage) p.usage = rp.usage;
          if (p.polaroid === undefined && rp.polaroid === true) p.polaroid = true;
          if (p.look === undefined && rp.look) p.look = rp.look;
          // Who is in the frame, by the same additive rule. An empty array is
          // a deliberate "nobody is tagged here yet" and still publishes.
          if (p.models === undefined && Array.isArray(rp.models)) p.models = rp.models;
        }
      }

      /* A photo deleted on another device takes its files with it (the
         unused-file cleanup further down). This device may still hold the
         album as it was, and local wins above, so it would publish the photo
         again pointing at files that no longer exist. CI's missing-file check
         then fails, the deploy is skipped, and every later publish from here
         fails the same way: the site silently stops updating while this panel
         said "Sync complete!" (Sep 2026 audit, A2). So every file the publish
         would point at must be on the branch. A photo whose file is gone is
         dropped, here and on this device, which is what the other device
         asked for; a missing 480/960 variant is dropped on its own, because
         the photo still shows from its full-size file. */
      /* Two guards on the guard itself (v516). The reads skip the browser
         cache: GitHub marks them reusable for 60 seconds, so a second publish
         inside a minute would read the tree from BEFORE the first one and
         find none of the photos it had just uploaded. And a real deletion on
         another device is a handful of photos, while a bad tree read is
         wholesale — so a check that would take out more than 10 photos, or a
         fifth of the site, publishes nothing instead of trusting itself. */
      const droppedPhotos = [];
      let fileCheck = null;
      try {
        const headCommit = await ghApi(pat, `/git/commits/${baseSha}`);
        const headTree = await ghApi(pat, `/git/trees/${headCommit.tree.sha}?recursive=1`);
        if (headTree.truncated) {
          console.warn("Publish: the repository listing was truncated, so photo files were not checked this time.");
        } else {
          const onBranch = new Set((headTree.tree || []).filter((t) => t && t.type === "blob").map((t) => t.path));
          fileCheck = (u) => !u || /^data:/.test(u) || onBranch.has(String(u).replace(/^\//, ""));
        }
      } catch (err) {
        // The check guards the deploy; failing to run it must not cost the
        // studio a publish. CI still catches a dangling path, as before.
        console.warn("Publish: could not check that every photo file exists —", err.message);
      }
      if (fileCheck) {
        let total = 0;
        const gone = new Set();
        for (const s of shoots) for (const p of s.photos || []) {
          total++;
          if (p && p.url && !fileCheck(p.url)) gone.add(p); // no url yet: this publish uploads it
        }
        if (gone.size > 10 || (gone.size && gone.size > total * 0.2)) {
          throw explains(new Error(`Sync aborted: ${gone.size} of ${total} photos look missing from the site, which is far more than a deletion on another device would explain. Nothing was published — wait a minute and publish again.`));
        }
        for (const s of shoots) {
          if (!Array.isArray(s.photos)) continue;
          s.photos = s.photos.filter((p) => {
            if (gone.has(p)) { droppedPhotos.push(s.title || s.id); return false; }
            if (p && !fileCheck(p.small)) delete p.small;
            if (p && !fileCheck(p.medium)) delete p.medium;
            return true;
          });
        }
      }
      if (droppedPhotos.length) console.info(`Publish: left out ${droppedPhotos.length} photo(s) whose files were deleted elsewhere:`, droppedPhotos);

      // Upload any photo still stored as base64 to photos/<shoot>/<photo>.<ext>.
      // Also generate 480px + 960px variants for responsive srcset (mobile perf).
      const photoEntries = [];
      const commitBlob = async (path, base64) => {
        const blob = await ghApi(pat, "/git/blobs", {
          method: "POST",
          body: JSON.stringify({ content: base64, encoding: "base64" }),
        });
        photoEntries.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      };
      // Uploaded paths are staged here, keyed by the photo object itself, and
      // are NOT written onto that object until the commit is actually on the
      // branch. p.url doubles as the "already uploaded, skip it" marker, so
      // stamping it the moment a blob was created meant an interrupted publish
      // (an expired token, a dropped connection) left photos permanently
      // marked as uploaded — while their blobs, never referenced by any
      // commit, were garbage-collected by GitHub. Every later publish then
      // skipped them and wrote dangling paths into data.js, which is how
      // Sumitt Verma's album came to reference three images that did not
      // exist. Nothing here mutates local state; see the apply step after the
      // ref update below.
      const pendingPaths = new Map(); // photo object -> { url, small?, medium? }
      for (const s of shoots) {
        for (const p of s.photos || []) {
          if (p.url || !p.dataUrl) continue;
          const m = p.dataUrl.match(/^data:(image\/[a-z.+-]+);base64,/);
          if (!m) continue; // not a base64 image (e.g. demo SVG) — leave inline
          const dir = `photos/${s.id}`;
          const fullPath = `${dir}/${p.id}.${MIME_EXT[m[1]] || "jpg"}`;
          await commitBlob(fullPath, p.dataUrl.slice(m[0].length));
          const paths = { url: fullPath };
          // Responsive variants (JPEG). Skip a variant if it doesn't shrink.
          try {
            for (const [w, key] of [[480, "small"], [960, "medium"]]) {
              const variant = await resize(p.dataUrl, w, 0.8);
              const vm = variant.match(/^data:(image\/[a-z.+-]+);base64,/);
              if (variant !== p.dataUrl && vm) {
                const vPath = `${dir}/${p.id}@${w}.jpg`;
                await commitBlob(vPath, variant.slice(vm[0].length));
                paths[key] = vPath;
              }
            }
          } catch (err) { console.warn("variant gen failed for", p.id, err); }
          pendingPaths.set(p, paths);
          toast(`Uploading photos… (${photoEntries.length})`);
        }
      }

      /* An album's PDF and its lighting diagram were written into data.js as
         text: a 3 MB PDF grew the file every visitor downloads on every page
         from 0.14 MB to 4.3 MB, and the visitor's "Download PDF" link was
         emptied by the link filter, which refuses data: addresses (Sep 2026
         audit, A6). They are uploaded as files beside the album's photos now,
         named by their content so a re-publish finds the same file. A private
         diagram is never uploaded: the repository is public. */
      const pendingDocs = new Map(); // album -> { pdfUrl?, lightingDiagram? }
      const contentName = async (b64) => {
        try {
          const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(b64));
          return [...new Uint8Array(d)].slice(0, 6).map((x) => x.toString(16).padStart(2, "0")).join("");
        } catch (e) { return Date.now().toString(36); }
      };
      for (const s of shoots) {
        const docs = {};
        for (const [field, stem] of [["pdfUrl", "album"], ["lightingDiagram", "lighting"]]) {
          const v = s[field];
          if (typeof v !== "string" || !v.startsWith("data:")) continue;
          if (field === "lightingDiagram" && s.lightingDiagramVisibility === "private") continue;
          const m = v.match(/^data:([a-z]+\/[a-z0-9.+-]+);base64,/i);
          if (!m) continue;
          const ext = m[1] === "application/pdf" ? "pdf" : (MIME_EXT[m[1]] || "jpg");
          const b64 = v.slice(m[0].length);
          const path = `photos/${s.id}/${stem}-${await contentName(b64)}.${ext}`;
          await commitBlob(path, b64);
          docs[field] = path;
        }
        if (Object.keys(docs).length) pendingDocs.set(s, docs);
      }

      // Published copy references photo files instead of inline base64. Paths
      // come from pendingPaths for anything uploaded in this run, and from
      // p.url for anything already published in an earlier one.
      const published = shoots.map((s) => ({
        ...s,
        ...(pendingDocs.get(s) || {}),
        photos: (s.photos || []).map((p) => {
          const fresh = pendingPaths.get(p) || {};
          const url = fresh.url || p.url;
          const small = fresh.small || p.small;
          const medium = fresh.medium || p.medium;
          return url
          ? {
              id: p.id, url, objectPosition: p.objectPosition || "center",
              ...(p.excludeFromCompCard ? { excludeFromCompCard: true } : {}),
              // Pose and usage decide which photos the Model Portfolio page and
              // its PDF may use. They were missing from this field list, so a
              // pose tagged in Upload stayed on the studio's device and no
              // visitor ever saw one: the portfolio PDF had nothing to offer.
              ...(p.angle ? { angle: p.angle } : {}),
              ...(p.usage ? { usage: p.usage } : {}),
              // A Polaroid is left out of the album and kept on the cards and
              // PDFs. Missing from this list it would stay on the studio's
              // device and every visitor would see it in the album.
              ...(p.polaroid === true ? { polaroid: true } : {}),
              // The kind of work a photo was tagged as puts it on that page's grid.
              ...(p.look ? { look: p.look } : {}),
              // Who is in this frame. This is what sends one photograph to two
              // models' comp cards, so leaving it out of this list would have
              // repeated the pose-and-usage bug: tagged on the studio's device,
              // invisible to every visitor.
              ...(Array.isArray(p.models) && p.models.length ? { models: p.models } : {}),
              ...(small ? { small } : {}),
              ...(medium ? { medium } : {}),
              ...(p.caption ? { caption: p.caption } : {}),
              // On the home page slideshow (v527).
              ...(p.onHome ? { onHome: true } : {}),
              ...(p.onHome && typeof p.homeFocalX === "number" ? { homeFocalX: p.homeFocalX, homeFocalY: p.homeFocalY } : {}),
              ...(typeof p.focalX === "number" ? { focalX: p.focalX, focalY: p.focalY } : {})
            }
          : p;
        }),
      }));
      /* A "show" switch only decided whether a value was drawn; the value
         itself went into data.js, a public file, either way — a model's email
         with every switch off could be read there (Sep 2026 audit, S8). What
         no switch shows now stays on this device. This device's own copy is
         untouched, so ticking a switch later publishes it again. */
      /* A model marked under 18 has no measurements and no email in the
         public file — on their record, or on any album they are tagged in
         (Sep 2026 audit, P9). This device keeps its own copy. */
      const minorKeys = new Set(((typeof window.getModels === "function" ? window.getModels(remote.models) : { items: [] }).items || [])
        .filter((m) => m && m.under18 === true).map((m) => m.key));
      const MINOR_STRIP = ["height", "chest", "waist", "hips", "shoes", "modelHair", "modelEyes", "modelSize", "modelEmail"];
      const publicOnly = (rec) => {
        if (!rec || typeof rec !== "object") return rec;
        const out = { ...rec };
        const isMinor = (rec.key && minorKeys.has(rec.key)) || (Array.isArray(rec.modelKeys) && rec.modelKeys.some((k) => minorKeys.has(k)));
        if (isMinor) MINOR_STRIP.forEach((f) => { if (out[f]) out[f] = ""; });
        if (out.modelEmail && !(out.showEmailOnPdf || out.showEmailOnCompCard || out.showEmailOnHome)) out.modelEmail = "";
        if (out.lightingDiagram && out.lightingDiagramVisibility === "private") out.lightingDiagram = "";
        return out;
      };
      // A booking record holds everything the client typed: their name, email,
      // phone, the shoot notes, the location, the money and the contract
      // number. All of it was being written into data.js, which is a plain file
      // on a public site and in a public repo — a stranger could read the
      // studio's client list (found in the Sep 2026 audit). A visitor's page
      // only ever asks "is this date taken, and how" (getCalDateStatus), so
      // that is all that leaves the device now.
      //
      // The studio's own copy of each booking stays in this browser's
      // localStorage and in the signed-contract emails. That does mean a
      // second device shows a date as taken without the client's name on it.
      const publicCalendarSettings = (settings) => {
        const src = settings || {};
        const dates = src.bookedDates || {};
        const safeDates = {};
        Object.keys(dates).forEach((key) => {
          const list = Array.isArray(dates[key]) ? dates[key] : [dates[key]];
          // A penciled-in day stays on this device: clients still see the day as open.
          const kept = list.filter((b) => b && b.status !== "pencil").map((b) => ({
            id: b.id,
            // Worked out here rather than published as a name for the reader to
            // pattern-match ("Anticipated…", "Hold…"), which is why the name
            // used to have to travel.
            isTentative: b.status !== "meeting" && !!(b.isTentative || b.status === "tentative"
              || /anticipated|tentative|hold/i.test(`${b.name || ""} ${b.type || ""}`)),
            // The kind of day it is, and nothing about who booked it. A meeting
            // is published as "busy" and no more (the owner: "it should just
            // show busy to them").
            ...(b.status ? { status: b.status === "meeting" ? "busy" : b.status } : {}),
            ...(b.type && b.status !== "meeting" ? { type: b.type } : {}),
            ...(b.contractVersion && b.status !== "meeting" ? { contractVersion: b.contractVersion } : {}),
            // How much of the day it takes: "am", "pm" or "full". All a visitor is told about the session, so a half-day
            // booking leaves the other half open to ask for. Worked out here from the session the studio's copy holds.
            part: window.bookingDayPart ? window.bookingDayPart(b) : "full",
            // The album this day belongs to, when it came from one. Not personal
            // (the album is on the site), and syncCalendarWithShoots matches on
            // it: without it a second device cannot tell the published entry
            // from the one it derives itself, and books the day twice.
            ...(b.shootId ? { shootId: b.shootId } : {}),
            // When it last changed, so a status set on one device is not
            // undone by another's older copy (mergeCalendarSettings).
            ...(b.updatedAt ? { updatedAt: b.updatedAt } : {})
          }));
          if (kept.length) safeDates[key] = kept;
        });
        return { ...src, bookedDates: safeDates };
      };
      // Regenerate data.js in EXACTLY the committed format — same keys
      // (CALENDAR_SETTINGS included) and same trailing alias lines. The
      // parser and this generator must always agree on the file shape:
      // format drift between hand commits and auto-syncs is what previously
      // made parseShootsFromDataJs read a full portfolio as empty and let a
      // sync wipe albums published from other devices.
      /* The calendar goes out merged with the live one: each blocked or
         opened date by whichever device changed it last, bookings by the
         union of both (mergeCalendarSettings in app.js). This device's copy
         alone used to be published, so a date blocked on the other device
         reopened with any publish from this one (Sep 2026 audit, A3). */
      const publishAt = Date.now();
      // The codes as this publish sends them, so the code panel can tell
      // "published, the site is rebuilding" from "never sent".
      let codesSent = null;
      const calendarOut = (() => {
        const mine = (window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS) || {};
        const cal = (remote.calendar && typeof window.mergeCalendarSettings === "function") ? window.mergeCalendarSettings(remote.calendar, mine) : mine;
        return { ...cal, updatedAt: publishAt, syncedAt: publishAt };
      })();
      const fileContent = `/* ============================================================
   nerdyphotographer.in — published portfolio data
   Auto-synced by the Admin Panel. Photo files live under photos/.
   ============================================================ */
window.WPS_DATA = ${JSON.stringify({ ACTIVITIES, TYPES, BRANDS, DEMO_SHOOTS: published.map(publicOnly), DELETED_IDS: [...removed].sort(), CALENDAR_SETTINGS: publicCalendarSettings(calendarOut),
        // Invite codes, promo codes and package rates used to live only in the
        // admin device's localStorage, which no visitor can read: a code
        // created in the panel worked for the studio and was rejected as
        // invalid for every client, and price edits never reached the booking
        // form. Publishing them here is what makes them real for everyone.
        ...(() => {
          // Prices, codes and rates are not merged item by item the way albums
          // and books are, so the publishing device's copy simply replaced the
          // live one: a price edited on the phone came back to the laptop's
          // older value the next time the laptop published anything. Each
          // setting now carries a stamp, and the newer side wins.
          const mine = {
            // Published as fingerprints: the readable codes stay on this device
            // (Sep 2026 audit, B10). A code's own name is also taken out of its
            // label, or the label would give it away.
            INVITE_CODES: (typeof window.getAdminInviteCodes === "function" ? window.getAdminInviteCodes() : []).map(window.publishedInviteEntry),
            PROMO_CODES: Object.fromEntries(Object.entries(typeof window.getAdminPromoCodes === "function" ? window.getAdminPromoCodes() : {})
              .map(([k, v]) => window.publishedPromoEntry(k, v))),
            PACKAGES: (typeof window.getAdminPackages === "function" ? window.getAdminPackages() : []),
            TFP_PACKAGE: (typeof window.getAdminTfpPackage === "function" ? window.getAdminTfpPackage() : null),
            HOME_STUDIO_RATE: (typeof window.getHomeStudioRate === "function" ? window.getHomeStudioRate() : 3000),
            PORTFOLIO_PDF: (typeof window.getPortfolioPdfSettings === "function" ? window.getPortfolioPdfSettings() : null),
            HOME_SLIDESHOW: { seconds: (typeof window.getHomeSlideSeconds === "function" ? window.getHomeSlideSeconds() : 5) },
            BOOK_PICTURES: (typeof window.getBookPictures === "function" ? window.getBookPictures() : null),
            // What and where the studio is (Oct 2026): the booking page and new contracts read it.
            // The whole studio with its spaces, never the one space the booking page happens to be showing.
            STUDIO: (typeof window.getStudioRoot === "function" ? window.getStudioRoot() : null),
            MEASURE_UNITS: { display: (typeof window.getMeasureUnits === "function" ? window.getMeasureUnits() : "imperial") },
            HOME_STUDIO_RATE_TFP: (function() {
              try {
                const v = localStorage.getItem("wps_home_studio_rate_tfp");
                if (v === "same") return null;
                if (v !== null && v !== "") {
                  const n = parseInt(v, 10);
                  if (!isNaN(n) && n >= 0) return n;
                }
                const pub = window.WPS_DATA && window.WPS_DATA.HOME_STUDIO_RATE_TFP;
                return (typeof pub === "number" && pub >= 0) ? pub : null;
              } catch (e) { return null; }
            })()
          };
          const liveVals = (remote && remote.settings) || {};
          const liveAt = (remote && remote.stamps) || {};
          const mineAt = (typeof window.localSettingStamps === "function") ? window.localSettingStamps() : {};
          const out = {}, keptAt = {};
          Object.keys(mine).forEach((k) => {
            const theirs = liveAt[k] || 0, ours = mineAt[k] || 0;
            const takeLive = theirs > ours && liveVals[k] !== undefined;
            out[k] = takeLive ? liveVals[k] : mine[k];
            keptAt[k] = takeLive ? theirs : ours;
            if (takeLive) console.info(`Publish: keeping the newer ${k} from the live site (changed on another device).`);
          });
          out.SETTINGS_AT = keptAt;
          codesSent = { promo: out.PROMO_CODES, invite: out.INVITE_CODES };
          return out;
        })(),
        // Saved studio portfolio books (book-builder.js), merged per book with
        // this device's drafts AND the live copy just fetched, never only the
        // copy this page happened to load.
        // What people have written about the studio, merged the same way as
        // the books below: per testimonial, against the copy just fetched, so
        // one device publishing never drops what another added.
        TESTIMONIALS: (typeof window.getTestimonials === "function" ? window.getTestimonials(remote.testimonials) : { items: [], deleted: [] }),
        // Who the studio photographs, merged per model the same way, so a
        // model added on the phone is not dropped by the next publish from
        // the laptop. Albums and photographs reference these by `key`.
        MODELS: (() => {
          const m = (typeof window.getModels === "function" ? window.getModels(remote.models) : { items: [], deleted: [] });
          return { ...m, items: (m.items || []).map(publicOnly) };
        })(),
        MODEL_PDFS: (typeof window.getModelPdfs === "function" ? window.getModelPdfs(remote.modelPdfs) : { versions: [], deleted: [] }),
        STUDIO_PORTFOLIOS: (() => {
          const bs = typeof window.getStudioPortfolios === "function" ? window.getStudioPortfolios(remote.studioPortfolios) : { versions: [], deleted: [] };
          // A book made for someone else never goes into the public file.
          return { ...bs, versions: (bs.versions || []).filter((v) => !isBookForOthers(v)) };
        })(),
        }, null, 2)};

// Explicit Global Aliases for Data Safety
window.ACTIVITIES = window.WPS_DATA.ACTIVITIES || [];
window.TYPES = window.WPS_DATA.TYPES || [];
window.BRANDS = window.WPS_DATA.BRANDS || [];
window.DEMO_SHOOTS = window.WPS_DATA.DEMO_SHOOTS || [];
window.SHOOTS = window.WPS_DATA.DEMO_SHOOTS || [];
window.MODELS = (window.WPS_DATA.MODELS && window.WPS_DATA.MODELS.items) || [];
`;

      // Round-trip self-test before anything is committed: the very parser
      // this app (and every visitor's background refresh) uses to read
      // data.js must get back exactly the albums being published. If it
      // can't, the file format has drifted — abort rather than publish a
      // portfolio the site itself would read as empty.
      const roundTrip = parseShootsFromDataJs(fileContent);
      if (!roundTrip || roundTrip.length !== published.length) {
        throw new Error(`Sync aborted before publishing: regenerated data.js failed its own read-back check (parsed ${roundTrip ? roundTrip.length : "nothing"}, expected ${published.length} albums). Nothing was changed.`);
      }
      // Independent shrink check: never publish fewer albums than are live
      // unless each missing one was explicitly deleted this session.
      const keptRemote = remote.shoots.filter(s => s && s.id && !s.demo && !removed.has(s.id)).length;
      if (published.length < keptRemote) {
        throw new Error(`Sync aborted: it would silently remove ${keptRemote - published.length} published album(s) that were not explicitly deleted. Nothing was changed.`);
      }
      /* Books made for a brand, a client or a talent are kept on this
         computer and never published (the owner's decision, Sep 26 2026):
         their names, words and phone numbers would otherwise sit in a public
         file, and in its history, for good. The store and the line above
         already leave them out; this reads the file about to be committed,
         so a future bug that let one through stops HERE, before GitHub —
         CI would only see it once it was already public. */
      {
        const shelf = getBooksForOthers();
        const shelfIds = new Set(shelf.versions.map((v) => v.id));
        const books = parseObjectAfterKey(fileContent, '"STUDIO_PORTFOLIOS"');
        const list = books && Array.isArray(books.versions) ? books.versions : null;
        const leak = /"madeFor"\s*:/.test(fileContent)
          || (list ? list.some((v) => v && (v.madeFor || /^bf/.test(String(v.id || "")) || shelfIds.has(v.id))) || /"lg_[a-z0-9]{4,}"/.test(JSON.stringify(books)) : books !== undefined);
        if (leak) throw new Error("Sync aborted before publishing: a book made for a brand, a client or a talent was about to go into the site's public file. Nothing was changed.");
      }
      // The same guard for testimonials. They are somebody's words, given
      // once and usually not recoverable by asking again, so the only way the
      // count may fall is a deletion this session recorded in `deleted`.
      try {
        const liveT = cleanTestimonials(remote.testimonials);
        // Read back out of the file about to be committed, not out of the
        // variable that wrote it: this is the round-trip check as well as the
        // count check, so a key the generator mangled is caught here too.
        const mineT = cleanTestimonials(parseObjectAfterKey(fileContent, '"TESTIMONIALS"'));
        const goneT = new Set(mineT.deleted);
        const keptT = liveT.items.filter((t) => !goneT.has(t.id)).length;
        if (mineT.items.length < keptT) {
          throw new Error(`Sync aborted: it would silently remove ${keptT - mineT.items.length} published testimonial(s) that were not deleted here. Nothing was changed.`);
        }
      } catch (err) {
        if (/Sync aborted/.test(err.message)) throw err;
        console.warn("Publish: could not check the testimonial count —", err.message);
      }

      // One atomic commit: photo blobs + regenerated data.js + the files no
      // album uses any more.
      const baseCommit = await ghApi(pat, `/git/commits/${baseSha}`);

      /* Deleting an album or a photo used to take it off the pages and leave
         the file itself on the site for ever, at the same address and in the
         public repo — 132 such files had built up by Sep 2026, including every
         photo of four deleted albums. A model asking to be taken down was not
         actually taken down. So a publish now also removes the picture files
         that nothing published points at.

         The list it compares against is the MERGED one being published (this
         device's albums plus every album live on the site), which is the same
         list that decides what stays on the site at all — so a file can only
         be dropped when no album anywhere refers to it. Two more guards: the
         album count checks above have already run, and a publish that somehow
         referenced nothing at all deletes nothing. */
      let removedFiles = [];
      try {
        const referenced = new Set();
        published.forEach((s) => (s.photos || []).forEach((p) => {
          [p && p.url, p && p.small, p && p.medium].forEach((u) => {
            if (u) referenced.add(String(u).replace(/^\//, ""));
          });
        }));
        // An album's own PDF and diagram files live in its folder too.
        const albumFile = (u) => { if (typeof u === "string" && /^\/?photos\//.test(u)) referenced.add(u.replace(/^\//, "")); };
        published.forEach((s) => { albumFile(s.pdfUrl); albumFile(s.lightingDiagram); });
        remote.shoots.forEach((r) => { if (r && r.id && !removed.has(r.id)) { albumFile(r.pdfUrl); albumFile(r.lightingDiagram); } });
        if (referenced.size) {
          const treeNow = await ghApi(pat, `/git/trees/${baseCommit.tree.sha}?recursive=1`);
          // Only files inside an album's own folder — photos/<albumId>/<file>.
          // Anything else under photos/ belongs to the site rather than to an
          // album, and no album will ever "reference" it: photos/og/ holds the
          // wide crops that WhatsApp and Google show for a link, and the first
          // publish after they were added deleted all ten of them (d3ddcb7,
          // Sep 2026). A folder this code does not own is not its to tidy.
          const tracked = (treeNow.tree || []).filter((t) =>
            t && t.type === "blob" && /^photos\/[^/]+\/[^/]+$/.test(t.path) && !/^photos\/og\//.test(t.path));
          // A photo added by THIS publish is not in the base tree yet, so it
          // can never be caught here.
          // And a file the live site uses is only ever let go when its photo
          // was removed on purpose — its album deleted, or the photo recorded
          // in removedPhotoIds. Anything else the live copy points at stays,
          // whatever this device's copy says (Sep 2026 audit, A1).
          const byIdNow = new Map(shoots.map((s) => [s.id, s]));
          remote.shoots.forEach((r) => {
            if (!r || !r.id || removed.has(r.id)) return;
            const mine = byIdNow.get(r.id);
            const gonePhotos = new Set([...((mine && mine.removedPhotoIds) || []), ...(r.removedPhotoIds || [])]);
            (r.photos || []).forEach((p) => {
              if (!p || gonePhotos.has(String(p.id).split("-")[0])) return;
              [p.url, p.small, p.medium].forEach((u) => { if (u) referenced.add(String(u).replace(/^\//, "")); });
            });
          });
          removedFiles = tracked.filter((t) => !referenced.has(t.path)).map((t) => t.path);
          if (treeNow.truncated) {
            console.warn("Publish: the repository listing was truncated, so unused photo files were left alone this time.");
            removedFiles = [];
          }
        }
      } catch (err) {
        // Housekeeping must never cost the studio a publish.
        console.warn("Publish: could not work out which photo files are unused —", err.message);
        removedFiles = [];
      }
      if (removedFiles.length) console.info(`Publish: removing ${removedFiles.length} photo file(s) no album uses any more.`);

      const tree = await ghApi(pat, "/git/trees", {
        method: "POST",
        body: JSON.stringify({
          base_tree: baseCommit.tree.sha,
          tree: [
            ...photoEntries,
            { path: "data.js", mode: "100644", type: "blob", content: fileContent },
            // sha: null is how the tree API says "this path is gone".
            ...removedFiles.map((path) => ({ path, mode: "100644", type: "blob", sha: null })),
          ],
        }),
      });
      const commit = await ghApi(pat, "/git/commits", {
        method: "POST",
        body: JSON.stringify({ message: `Auto-sync portfolio data from Admin Panel${removedFiles.length ? ` (and ${removedFiles.length} unused photo file${removedFiles.length === 1 ? "" : "s"} removed)` : ""}`, tree: tree.sha, parents: [baseSha] }),
      });
      try {
        await ghApi(pat, `/git/refs/heads/${GH_BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
      } catch (err) {
        // 422: the branch moved while this publish was being built. Nothing
        // local has changed yet (see the apply step below), so it is simply
        // done again against what is live now.
        if (err.status === 422 && attempt < 2) return syncToGitHub(shootsList, { deletedIds, attempt: attempt + 1 });
        if (err.status === 422) throw explains(new Error("NOT published — another device kept publishing at the same moment. Your changes are saved on this device; publish again in a minute."));
        throw err;
      }

      // The branch now points at a commit that contains these blobs, so the
      // paths are finally real — only now is it safe to mark these photos as
      // uploaded. Everything above this line is side-effect free with respect
      // to local state: if any step threw, the catch runs, these assignments
      // never happen, the photos keep their base64 and simply upload again on
      // the next publish.
      for (const [photo, paths] of pendingPaths) Object.assign(photo, paths);
      for (const [album, docs] of pendingDocs) Object.assign(album, docs);
      // Everything marked before this publish began is on the branch now.
      if (typeof window.clearUnpublished === "function") window.clearUnpublished(publishAt);
      if (codesSent) {
        try { localStorage.setItem("wps_codes_pushed", JSON.stringify({ at: Date.now(), ...codesSent })); } catch (e) {}
        // Every code on this device went out as it is here (the live list did
        // not win), so none is waiting any more, whichever button started the
        // publish. Only the codes panel's own button used to say so, and a
        // device still "waiting" never takes a newer list from the site.
        try {
          const sig = (idx) => sameJson(Object.fromEntries(Object.entries(idx).map(([fp, e]) => [fp, e.json])));
          if (["promo", "invite"].every((kind) => sig(codesHere(kind)) === sig(codeIndex(kind, codesSent[kind])))) localStorage.removeItem(UNPUBLISHED_CODES_KEY);
        } catch (e) {}
        if (typeof window.checkCodesLive === "function") window.checkCodesLive(true);
      }
      watchDeploy(pat, commit.sha);

      // Bring this browser up to date with the merged result (photo URLs,
      // shoots that only existed on the other device, and the full published
      // tombstone list so this session's merges retire remotely-deleted
      // albums immediately).
      try {
        if (window.WPS_DATA) window.WPS_DATA.DELETED_IDS = [...removed].sort();
        // This device now holds the calendar as published, with its own
        // bookings' private details still on them.
        if (window.WPS_DATA) { window.WPS_DATA.CALENDAR_SETTINGS = calendarOut; saveCalendarSettings(); }
        for (const s of shoots) await putShoot(s);
        await loadShoots();
        render();
      } catch {}

      if (droppedPhotos.length) {
        const albums = [...new Set(droppedPhotos)].join(", ");
        const n = droppedPhotos.length;
        toast(`Sync complete. ${n} photo${n === 1 ? " was" : "s were"} already deleted on another device and ${n === 1 ? "has" : "have"} been removed here too (${albums}).`);
      } else {
        toast("Published. The site is rebuilding — the line at the bottom of the screen says when it is live.");
      }
      return true;
    } catch (e) {
      console.error(e);
      // Abort-guard messages ("Sync aborted…", "…aborting to avoid
      // overwriting…") explain exactly why nothing was published — show them
      // verbatim instead of the generic connection hint.
      toast(e.message && (e.userFacing || /401|abort/i.test(e.message)) ? e.message : "GitHub sync failed — changes are saved locally. Check the token and connection, then publish again.");
      return false;
    }
  }

  /* ---- what is live ----
     One line, always in the same corner, that says whether this device holds
     changes the site does not have yet — and after a publish, whether the
     site actually rebuilt with them. "Sync complete!" used to be the last
     word, said the moment GitHub took the commit; if the site's automatic
     check then failed, the change never went live and only a GitHub email
     said so (Sep 2026 audit, A11 and A13). */
  let deployWatch = null; // { state: "building" | "live" | "failed" | "sent", url?, at }
  const KIND_WORDS = { albums: "albums", calendar: "the calendar", settings: "prices & settings", books: "portfolio books", testimonials: "testimonials", models: "models", "model portfolios": "model portfolios" };
  function paintPublishState() {
    let bar = document.getElementById("publishStateBar");
    if (!isAdmin()) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "publishStateBar";
      bar.className = "publish-state";
      bar.setAttribute("role", "status");
      bar.setAttribute("aria-live", "polite");
      document.body.appendChild(bar);
      bar.addEventListener("click", async (e) => {
        if (e.target.closest(".publish-state-go")) {
          const unsaved = typeof window.flushOpenCodeForms === "function" ? window.flushOpenCodeForms() : "";
          if (unsaved) { if (typeof toast === "function") toast(`Not published: the ${unsaved} code in the open form isn't saved yet — fix what it says, then publish again.`); return; }
          e.target.disabled = true; e.target.textContent = "Publishing…";
          await syncToGitHub(shootsNow());
          paintPublishState();
        } else if (e.target.closest(".publish-state-x")) {
          deployWatch = null; paintPublishState();
        }
      });
    }
    const st = (typeof window.unpublishedState === "function") ? window.unpublishedState() : { kinds: [] };
    const kinds = (st.kinds || []).map((k) => KIND_WORDS[k] || k);
    let html = "";
    if (kinds.length) {
      html = `<span class="publish-state-dot is-pending" aria-hidden="true"></span><span>Not live yet: ${esc(kinds.join(", "))} changed on this device.</span><button type="button" class="publish-state-go">Publish now</button>`;
    } else if (deployWatch && deployWatch.state === "building") {
      html = `<span class="publish-state-dot is-building" aria-hidden="true"></span><span>Published — the site is rebuilding (about 2 minutes)…</span>`;
    } else if (deployWatch && deployWatch.state === "live") {
      html = `<span class="publish-state-dot is-live" aria-hidden="true"></span><span>Live on the site.</span><button type="button" class="publish-state-x" aria-label="Close">×</button>`;
    } else if (deployWatch && deployWatch.state === "sent") {
      html = `<span class="publish-state-dot is-building" aria-hidden="true"></span><span>Published — visitors see it within a few minutes.</span><button type="button" class="publish-state-x" aria-label="Close">×</button>`;
    } else if (deployWatch && deployWatch.state === "failed") {
      html = `<span class="publish-state-dot is-failed" aria-hidden="true"></span><span>NOT live — the site's automatic check refused this publish, so visitors still see the previous version.${deployWatch.url ? ` <a href="${esc(deployWatch.url)}" target="_blank" rel="noopener">See why ↗</a>` : ""}</span><button type="button" class="publish-state-x" aria-label="Close">×</button>`;
    }
    bar.hidden = !html;
    if (html && bar.innerHTML !== html) bar.innerHTML = html;
  }
  window.addEventListener("wps-unpublished", paintPublishState);
  window.addEventListener("storage", (e) => { if (e.key === "wps_unpublished") paintPublishState(); });
  /* Back from the out-of-date reload above. The reload is where it used to
     end: nothing said the publish had not happened, so the changes sat on
     this computer while the studio believed them live (Sep 29 2026). */
  try {
    if (sessionStorage.getItem("wps-reloaded-to-publish")) {
      sessionStorage.removeItem("wps-reloaded-to-publish");
      setTimeout(() => {
        paintPublishState();
        if (typeof toast === "function") toast("This page is now the newest version and your changes are still here — nothing is live yet. Press Publish now at the bottom of the screen (or Save & push live) to publish them.");
      }, 1500);
    }
  } catch (e) {}

  /* After GitHub takes a publish, the site's own workflows check it and
     build it. Their result is read back here, so "live" means live. A token
     that may not read Actions (a Contents-only one) simply gets the plain
     "within a few minutes". */
  async function watchDeploy(pat, sha) {
    deployWatch = { state: "building", at: Date.now() };
    paintPublishState();
    const until = Date.now() + 8 * 60000;
    while (Date.now() < until) {
      await sleep(20000);
      let runs;
      try {
        const res = await ghFetch(`${GH_API}/actions/runs?head_sha=${sha}&per_page=20`, { headers: { "Authorization": `token ${pat}`, "Accept": "application/vnd.github+json" } });
        if (!res.ok) { deployWatch = { state: "sent" }; paintPublishState(); return; }
        runs = ((await res.json()).workflow_runs || []).filter((r) => r && !/legacy/i.test(r.name || ""));
      } catch (e) { deployWatch = { state: "sent" }; paintPublishState(); return; }
      const failed = runs.find((r) => r.status === "completed" && r.conclusion === "failure");
      if (failed) { deployWatch = { state: "failed", url: failed.html_url }; paintPublishState(); toast("NOT live — the site's automatic check refused the last publish. The line at the bottom of the screen links to the reason."); return; }
      const deploy = runs.find((r) => /pages|deploy/i.test(`${r.name} ${r.path || ""}`));
      if (deploy && deploy.status === "completed" && deploy.conclusion === "success") {
        deployWatch = { state: "live" }; paintPublishState();
        setTimeout(() => { if (deployWatch && deployWatch.state === "live") { deployWatch = null; paintPublishState(); } }, 15000);
        return;
      }
    }
    deployWatch = { state: "sent" }; paintPublishState();
  }

  /* ---- admin banner & reminders ---- */
  function getUpcomingBookings() {
    const settings = window.WPS_DATA?.CALENDAR_SETTINGS || {};
    const booked = settings.bookedDates || {};
    const now = new Date();
    now.setHours(0,0,0,0);
    const todayKey = getCalDateKey(now);

    const upcoming = [];
    Object.keys(booked).forEach(dKey => {
      if (dKey >= todayKey) {
        const parts = dKey.split("-").map(Number);
        const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
        const diffMs = dObj - now;
        const diffDays = Math.round(diffMs / 86400000);
        
        (booked[dKey] || []).forEach(b => {
          upcoming.push({
            dateKey: dKey,
            dateObj: dObj,
            diffDays: diffDays,
            dayLabel: diffDays === 0 ? "TODAY" : diffDays === 1 ? "TOMORROW" : `In ${diffDays} days`,
            ...b
          });
        });
      }
    });

    upcoming.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return upcoming;
  }

  // The fixed header sits below the fixed admin banner by exactly the
  // banner's height. That height changes when the banner wraps (narrower
  // window, fonts arriving, zoom), so it is tracked live rather than
  // measured once; otherwise a strip of page shows between the two.
  let adminBannerObserver = null;
  function syncAdminBannerOffset() {
    const banner = document.getElementById("adminStickyReminderBar");
    const h = banner && banner.style.display !== "none" ? banner.offsetHeight : 0;
    const hdr = document.querySelector(".site-header");
    if (hdr) hdr.style.top = h ? h + "px" : "";
    if (h) document.documentElement.style.setProperty("--admin-banner-h", h + "px");
    else document.documentElement.style.removeProperty("--admin-banner-h");
  }
  function watchAdminBanner(banner) {
    if (adminBannerObserver || !("ResizeObserver" in window)) return;
    adminBannerObserver = new ResizeObserver(() => syncAdminBannerOffset());
    adminBannerObserver.observe(banner);
    window.addEventListener("resize", syncAdminBannerOffset);
  }
  function updateAdminReminders() {
    paintPublishState();
    const active = isAdmin();
    let banner = $("#adminStickyReminderBar");

    if (!active) {
      if (banner) banner.style.display = "none";
      syncAdminBannerOffset();
      const pillWrap = $("#adminHeaderPillWrap");
      if (pillWrap) pillWrap.style.display = "none";
      return;
    }

    const upcoming = getUpcomingBookings();
    // Birthdays, anniversaries and milestones that have reached their reminder
    // (v631): they share this banner, so they are seen on every admin screen.
    const dueDates = remDueList();

    // 1. Sticky Banner
    if (upcoming.length || dueDates.length) {
      const nextShoot = upcoming[0] || null;
      if (!banner) {
        banner = document.createElement("div");
        banner.id = "adminStickyReminderBar";
        banner.className = "admin-sticky-reminder";
        document.body.insertBefore(banner, document.body.firstChild);
      }
      banner.style.display = "flex";
      const firstDue = dueDates[0] || null;
      const dueLabel = firstDue ? (dueDates.length === 1 ? `${remIcon(firstDue)} ${esc(remTitle(firstDue))} · ${esc(firstDue.whenText)}` : `🎂 ${dueDates.length} dates coming up`) : "";
      banner.innerHTML = `
        <div class="reminder-text">
          ${nextShoot ? `<span class="reminder-badge">${esc(nextShoot.dayLabel)}</span>
          <!-- Split so the phone layout can keep just the badge + name on one
               line and drop the rest (it is one tap away behind Details);
               at full width the banner wrapped to three lines and took a
               fifth of every admin screen. -->
          <span class="reminder-main"><strong>${esc(nextShoot.name)}</strong></span>
          <span class="reminder-detail">· ${esc(nextShoot.dateKey)} · ${esc(nextShoot.type || "Shoot")} · ⏱️ ${esc(nextShoot.duration || "Full Day")}${nextShoot.phone ? ` · 📞 ${esc(nextShoot.phone)}` : ""}</span>`
          : `<span class="reminder-badge">${esc(firstDue.whenText.toUpperCase())}</span>
          <span class="reminder-main"><strong>${esc(remTitle(firstDue))}</strong></span>
          <span class="reminder-detail">${dueDates.length > 1 ? `· and ${dueDates.length - 1} more` : ""}</span>`}
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          ${nextShoot ? `<button type="button" class="reminder-btn" id="viewNextShootBtn">👁 Details</button>` : ""}
          ${firstDue ? `<a href="/calendar" data-link class="reminder-btn" id="viewDueDatesBtn" title="Birthdays, anniversaries and milestones coming up">${nextShoot ? dueLabel : "Open"}</a>` : ""}
          <button type="button" class="reminder-btn" id="dismissReminderBtn" title="Dismiss banner">&times;</button>
        </div>
      `;

      // Push site-header below the banner so it doesn't block the nav
      requestAnimationFrame(syncAdminBannerOffset);
      watchAdminBanner(banner);

      banner.querySelector("#viewNextShootBtn")?.addEventListener("click", () => {
        if (typeof window.openDateAdminModal === "function") {
          window.openDateAdminModal(nextShoot.dateKey);
        } else {
          location.href = "/calendar";
        }
      });
      banner.querySelector("#dismissReminderBtn")?.addEventListener("click", () => {
        banner.style.display = "none";
        syncAdminBannerOffset();
      });
      // On the Calendar page the link just opens the Dates tab; from any other
      // screen it goes to the calendar and asks for that tab once.
      banner.querySelector("#viewDueDatesBtn")?.addEventListener("click", (e) => {
        if (typeof window.rememberShowTab === "function" && document.getElementById("remPane")) {
          e.preventDefault(); e.stopPropagation();
          window.rememberShowTab("dates");
          document.getElementById("remPane").scrollIntoView({ block: "start", behavior: "smooth" });
        } else {
          try { sessionStorage.setItem("wps-cal-tab-once", "dates"); } catch (err) { /* private mode: the calendar opens on Shoots */ }
        }
      });
    } else if (banner) {
      banner.style.display = "none";
      syncAdminBannerOffset();
    }

    // 2. Header Dropdown Widget in navAdminSec
    const adminSec = $("#navAdminSec");
    if (adminSec) {
      let pillWrap = $("#adminHeaderPillWrap");
      if (!pillWrap) {
        pillWrap = document.createElement("div");
        pillWrap.id = "adminHeaderPillWrap";
        pillWrap.className = "admin-header-pill-wrap";
        pillWrap.style.marginTop = "8px";
        adminSec.appendChild(pillWrap);
      }
      pillWrap.style.display = "block";
      pillWrap.innerHTML = `
        <div class="admin-header-pill" id="adminHeaderPill">
          <span>📅 Upcoming Shoots</span>
          <span class="count-badge">${upcoming.length}</span>
        </div>
        <div class="admin-shoots-dropdown" id="adminShootsDropdown">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 6px;">
            <strong style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm);">Upcoming Shoots (${upcoming.length})</strong>
            <div style="display: flex; gap: 12px; align-items: center;">
              <a href="/calendar" data-link style="font-family: var(--mono-font); font-size: var(--font-xs); color: var(--accent-text); font-weight: 700; text-decoration: none;">View Full Calendar &rarr;</a>
              <a href="/contracts" data-link style="font-family: var(--mono-font); font-size: var(--font-xs); color: #059669; font-weight: 700; text-decoration: none;">✅ Contracts &rarr;</a>
            </div>
          </div>
          ${upcoming.length ? upcoming.slice(0, 5).map(b => `
            <div style="padding: 8px; background: var(--bone); border-radius: 6px; border: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center;">
              <div>
                <div style="font-family: var(--mono-font); font-size: var(--font-xs); color: var(--accent-text); font-weight: 700;">📅 ${esc(b.dateKey)} (${esc(b.dayLabel)})</div>
                <strong style="font-size: var(--font-xs); color: var(--ink);">${esc(b.name)}</strong>
                <div style="font-size: var(--font-xs); color: var(--ink-soft);">${esc(b.type)} · ⏱️ ${esc(b.duration || "Full Day")} ${b.phone ? `· 📞 ${esc(b.phone)}` : ""}</div>
              </div>
              <button type="button" class="admin-cal-btn" onclick="if (typeof window.openDateAdminModal === 'function') window.openDateAdminModal('${b.dateKey}');" style="font-size: var(--font-xs); padding: 3px 6px;">Details</button>
            </div>
          `).join("") : `
            <div style="font-size: var(--font-xs); color: var(--ink-soft); text-align: center; padding: 12px;">No upcoming client shoots scheduled.</div>
          `}
        </div>
      `;

      const pill = pillWrap.querySelector("#adminHeaderPill");
      const dropdown = pillWrap.querySelector("#adminShootsDropdown");
      if (pill && dropdown) {
        pill.addEventListener("click", (e) => {
          e.stopPropagation();
          dropdown.classList.toggle("open");
        });
        document.addEventListener("click", (e) => {
          if (!pillWrap.contains(e.target)) dropdown.classList.remove("open");
        });
      }
    }
  }


  /* ---- studio settings modal ---- */
  let studioSettingsWired = false;
  function initStudioSettingsControls() {
    if (studioSettingsWired) return;
    studioSettingsWired = true;
    // Belt as well as braces: the button is hidden for visitors above, and the
    // editor refuses to open for one even if the button is reached some other
    // way.
    const modal = $("#studioSettingsModal");
    const btn = $("#studioSettingsBtn");
    if (btn && !isAdmin()) btn.setAttribute("hidden", "");
    const closeBtn = $("#studioSettingsClose");
    const saveBtn = $("#studioSettingsSave");
    const instagramInput = $("#studio_instagram_input");
    const kavyarInput = $("#studio_kavyar_input");
    const instagramVerify = $("#studio_instagram_verify");
    const kavyarVerify = $("#studio_kavyar_verify");

    if (!btn) return;

    function updateVerifyLinks() {
      const inst = instagramInput?.value.trim() || "";
      const kav = kavyarInput?.value.trim() || "";

      if (inst) {
        const url = inst.startsWith("http") ? inst : "https://instagram.com/" + inst;
        instagramVerify.innerHTML = `<a href="${esc(url)}" target="_blank" rel="noopener" style="color:var(--accent-text); font-weight:600; text-decoration:underline;">Test Instagram ↗</a>`;
      } else {
        instagramVerify.innerHTML = "";
      }

      if (kav) {
        const url = kav.startsWith("http") ? kav : "https://" + kav;
        kavyarVerify.innerHTML = `<a href="${esc(url)}" target="_blank" rel="noopener" style="color:var(--accent-text); font-weight:600; text-decoration:underline;">Test Kavyar ↗</a>`;
      } else {
        kavyarVerify.innerHTML = "";
      }
    }

    btn.addEventListener("click", () => {
      instagramInput.value = STUDIO_CONFIG.instagram || "";
      kavyarInput.value = STUDIO_CONFIG.kavyar || "";
      updateVerifyLinks();
      modal.style.display = "flex";
    });

    closeBtn?.addEventListener("click", () => {
      modal.style.display = "none";
    });

    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.style.display = "none";
    });

    instagramInput?.addEventListener("input", updateVerifyLinks);
    kavyarInput?.addEventListener("input", updateVerifyLinks);

    saveBtn?.addEventListener("click", async () => {
      const inst = instagramInput?.value.trim() || "";
      const kav = kavyarInput?.value.trim() || "";

      if (!inst || !kav) {
        toast("Both Instagram and Kavyar links are required.");
        return;
      }

      STUDIO_CONFIG.instagram = inst;
      STUDIO_CONFIG.kavyar = kav;
      toast("Studio links updated.");
      modal.style.display = "none";
      render();
    });
  }


  /* ---- contracts + calendar views + wiring ---- */

  /* ============================================================
     § ADMIN CALENDAR & BOOKING MANAGEMENT PAGE (/calendar)
     ============================================================ */

  /* ============================================================
     § ADMIN CONTRACT VAULT PAGE (/contracts)
     ============================================================ */
  function viewContracts() {
    // Gather all bookings that have an agreed contract. Read the live calendar
    // store (persisted as "wps-calendar-settings") — an older version read a
    // "wps-cal-bookings" key that nothing ever wrote, so the vault always came
    // up empty. Reading the in-memory store rather than localStorage directly
    // also picks up anything signed earlier in this same session.
    //
    // The match is deliberately broad: bookings signed through the contract
    // pipeline carry `agreedContract`/`sigDataUrl`, while ones entered by hand
    // in the admin panel only ever get `agreedToTerms`/`contractVersion`.
    // Testing just one pair hides half the roster.
    let allSigned = [];
    try {
      const allBookings = window.WPS_DATA?.CALENDAR_SETTINGS?.bookedDates || {}; // { dateKey: [booking, ...] }
      Object.entries(allBookings).forEach(([dateKey, bookings]) => {
        (bookings || []).forEach(b => {
          const signed = b.agreedContract || b.sigDataUrl || b.agreedToTerms ||
            (b.contractVersion && b.contractVersion !== "Pending Agreement" && b.contractVersion !== "Not Required");
          if (signed) {
            allSigned.push({ ...b, dateKey });
          }
        });
      });
      // newest first
      allSigned.sort((a, b) => (b.dateKey || "").localeCompare(a.dateKey || ""));
    } catch (e) { /* ignore */ }

    const emailStatuses = getContractEmailStatuses();
    const emailBadge = (contractNumber) => {
      const st = contractNumber && emailStatuses[contractNumber] && emailStatuses[contractNumber].status;
      if (st === "sent") return `<div style="font-family: var(--mono-font); font-size: var(--font-xs); color: #059669; font-weight: 700;">📧 Contract PDF emailed (studio + client copy)</div>`;
      if (st === "failed") return `<div style="font-family: var(--mono-font); font-size: var(--font-xs); color: #dc2626; font-weight: 700;">⚠️ Contract email FAILED — no PDF copy was delivered</div>`;
      return "";
    };

    const rows = allSigned.length ? allSigned.map(b => `
      <div style="background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px;">
          <div>
            <div style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">${esc(b.name || '—')}</div>
            <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 2px;">
              📅 ${esc(b.dateKey || '—')} &nbsp;·&nbsp; ${esc(b.type || '—')}
              ${b.email ? `&nbsp;·&nbsp; ✉️ ${esc(b.email)}` : ''}
              ${b.phone ? `&nbsp;·&nbsp; 📞 ${esc(b.phone)}` : ''}
            </div>
            ${b.contractNumber ? `<div style="margin-top: 6px; font-family: var(--mono-font); font-size: var(--font-xs); color: var(--accent-text); font-weight: 700;">Contract #: ${esc(b.contractNumber)}</div>` : ''}
          </div>
          <button type="button" class="admin-cal-btn" onclick="window.openPdfContractGenerator('${esc(b.dateKey)}', '${esc(b.id || '')}')" style="border-color: var(--accent-text); color: var(--accent-text); font-size: var(--font-xs); padding: 4px 10px; font-weight: 700; white-space: nowrap;">📄 Generate PDF</button>
        </div>
        ${b.agreedContract ? `<div style="font-family: var(--mono-font); font-size: var(--font-xs); color: #059669; font-weight: 700;">✅ ${esc(b.agreedContract)}</div>` : ''}
        ${emailBadge(b.contractNumber)}
        ${isSigImage(b.sigDataUrl) ? `
          <div>
            <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-bottom: 4px; font-weight: 600;">Digital Signature:</div>
            <img src="${b.sigDataUrl}" style="max-height: 48px; max-width: 220px; border-bottom: 1.5px solid var(--line); display: block; background: var(--bone); padding: 4px;" alt="Client signature" />
          </div>
        ` : (b.agreementMethod === "checkbox"
            ? '<div style="font-size: var(--font-xs); color: var(--accent-text); font-weight: 700;">\u2713 Agreed via checkbox \u2014 Studio Terms V3.3 accepted</div>'
            : '<div style="font-size: var(--font-xs); color: var(--ink-soft); font-style: italic;">No digital signature captured (email/DM consent)</div>')}
      </div>
    `).join('') : `
      <div style="text-align: center; padding: 48px 20px; color: var(--ink-soft); font-size: var(--font-sm);">
        <div style="font-size: 2.4rem; margin-bottom: 12px;">📭</div>
        <div style="font-weight: 700; margin-bottom: 6px;">No signed contracts yet</div>
        <div style="font-size: var(--font-xs);">Agreed bookings will appear here automatically after a client signs and submits.</div>
      </div>
    `;

    return `
      <section class="page-head">
        <div class="container">
          <p class="eyebrow reveal">🔒 Admin · Contract Vault</p>
          ${kineticH1("Signed Contracts", "kinetic-h1-wide")}
          <p class="page-sub reveal" style="max-width: 600px; line-height: 1.6; opacity: 1 !important; visibility: visible !important; transform: none !important;">All bookings where a client has digitally agreed to studio contract terms. Signature images, contract references, and PDF generation are available per record.</p>
        </div>
      </section>
      <section class="section container" style="max-width: 900px; margin: 0 auto; border-bottom: 1px solid var(--line); padding-bottom: 36px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 20px;">
          <div>
            <p class="eyebrow" style="margin-bottom: 4px; color: var(--accent-text);">Legal Compliance &amp; Version Control</p>
            <h2 style="font-family: 'Archivo', sans-serif; font-size: var(--font-md); font-weight: 700; margin: 0;">📜 Studio Contract &amp; Terms Vault</h2>
          </div>
          <span style="font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--accent-text); background: var(--accent-soft); padding: 4px 10px; border-radius: 4px; border: 1px solid var(--accent);">${contractVersionKeys().length} contract versions preserved</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;">
          ${vaultCardsHtml()}
        </div>
      </section>
      <section class="section container" style="max-width: 900px; margin: 0 auto; padding-top: 36px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 10px;">
          <span style="font-family: var(--mono-font); font-size: var(--font-xs); color: var(--ink-soft); font-weight: 700;">${allSigned.length} SIGNED RECORD${allSigned.length !== 1 ? 'S' : ''}</span>
          <a href="/calendar" data-link class="admin-cal-btn" style="font-size: var(--font-xs); font-weight: 700;">← Back to Calendar</a>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          ${rows}
        </div>
      </section>
      <section class="section container" style="max-width: 900px; margin: 0 auto; padding-top: 20px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 10px;">
          <div>
            <p class="eyebrow" style="margin: 0 0 6px; color: var(--accent-text);">Contract Audit Trail</p>
            <h3 style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; margin: 0;">Audit Records — this browser</h3>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px;">
          ${getLocalContractAudits().length ? getLocalContractAudits().map(a => `
            <div style="background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display:flex; justify-content: space-between; align-items:flex-start; gap: 8px; flex-wrap: wrap;">
                <div>
                  <div style="font-family: 'Archivo', sans-serif; font-size: var(--font-sm); font-weight: 700; color: var(--ink);">${esc(a.clientName || 'Unknown')}</div>
                  <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 2px;">${esc(a.contractVersion || '—')} · ${esc(a.date || '—')}</div>
                </div>
                ${a.contractNumber ? `<span style="font-family: var(--mono-font); font-size: var(--font-xs); color: var(--accent-text); font-weight: 700;">${esc(a.contractNumber)}</span>` : ''}
              </div>
              <div style="font-size: var(--font-xs); color: var(--ink-soft);">${a.clientEmail ? `✉️ ${esc(a.clientEmail)}` : ''} ${a.phone ? `· 📞 ${esc(a.phone)}` : ''}</div>
              <div style="font-size: var(--font-xs); color: var(--ink-soft);">Signed: ${a.sigCaptured ? 'Yes' : 'No'} · Recorded: ${new Date(a.timestamp || '').toLocaleString() || 'Unknown'}</div>
              ${emailBadge(a.contractNumber)}
              <div style="font-size: var(--font-xs); color: var(--ink-soft);">Notes: ${esc(a.notes || 'No notes')}</div>
            </div>
          `).join('') : `
            <div style="text-align: center; padding: 28px 18px; color: var(--ink-soft); font-size: var(--font-sm); background: var(--bone); border: 1px dashed var(--line); border-radius: 10px;">
              <div style="font-size: 2rem; margin-bottom: 12px;">🧾</div>
              <div style="font-weight: 700; margin-bottom: 6px;">No local audit records yet</div>
              <div style="font-size: var(--font-xs);">Signed contract acceptances are stored locally after record creation. They remain visible here once a client completes the booking request.</div>
            </div>
          `}
        </div>
      </section>
    `;
  }

  // window.loadServerContractRecords lived here: it prompted for the admin
  // passcode and sent it in the query string to the never-deployed Render
  // host, so it could only ever fail. Removed in v443 with the rest of that
  // backend. The signed contracts themselves are in the studio's Gmail.

  /* ============================================================
     § ADMIN CALENDAR & BOOKING MANAGEMENT PAGE (/calendar)
     ============================================================ */
  /* Client details of a booking live only in this browser: the published
     calendar carries the date's kind and nothing about who booked it, by
     design. Safari clears a site's storage after seven days without a
     visit, and a new phone starts empty (Sep 2026 audit, A12). So the
     browser is asked to keep this site's data, and the studio can take a
     copy as a spreadsheet — reminded once a month. */
  const BOOKINGS_EXPORTED_KEY = "wps_bookings_exported_at";
  function bookingsWithDetails() {
    const out = [];
    const booked = (window.WPS_DATA && window.WPS_DATA.CALENDAR_SETTINGS && window.WPS_DATA.CALENDAR_SETTINGS.bookedDates) || {};
    Object.keys(booked).sort().forEach((d) => (booked[d] || []).forEach((b) => { if (b && (b.email || b.phone || (b.name && !/^anticipated client hold$/i.test(b.name)))) out.push({ date: d, b }); }));
    return out;
  }
  function bookingBackupNote() {
    const n = bookingsWithDetails().length;
    if (!n) return "";
    const at = Number(localStorage.getItem(BOOKINGS_EXPORTED_KEY)) || 0;
    const days = at ? Math.floor((Date.now() - at) / 86400000) : null;
    const due = days === null || days >= 30;
    return `<div class="container"><p class="admin-sub" id="bookingBackupNote" style="margin-top: 10px; ${due ? "color: #b45309; font-weight: 600;" : ""}">${due
      ? `The client details of ${n} booking${n === 1 ? "" : "s"} are kept only in this browser${days === null ? " and have never been exported" : ` — last exported ${days} days ago`}. Press “Export bookings (CSV)” and keep the file somewhere safe.`
      : `Client details are kept only in this browser. Last exported ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}.`}</p></div>`;
  }
  function exportBookingsCsv() {
    const rows = bookingsWithDetails();
    const cols = [["Date", (r) => r.date], ["Client", (r) => r.b.name], ["Email", (r) => r.b.email], ["Phone", (r) => r.b.phone], ["Type", (r) => r.b.type], ["Status", (r) => r.b.status], ["Duration", (r) => r.b.duration], ["Location", (r) => r.b.location], ["Budget", (r) => r.b.budget], ["Final payable (₹)", (r) => r.b.finalPayable || ""], ["Home studio fee (₹)", (r) => r.b.homeStudioFee || ""], ["Contract version", (r) => r.b.contractVersion], ["Contract number", (r) => r.b.contractNumber], ["Notes", (r) => r.b.notes], ["Links", (r) => (r.b.links || []).join(" ")], ["Created", (r) => r.b.createdAt ? new Date(r.b.createdAt).toISOString().slice(0, 10) : ""]];
    // A cell starting with = + - @ is a formula to a spreadsheet; the quote
    // keeps a client's own words as words.
    const cell = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = "\ufeff" + [cols.map(([h]) => cell(h)).join(","), ...rows.map((r) => cols.map(([, f]) => cell(f(r))).join(","))].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    try { localStorage.setItem(BOOKINGS_EXPORTED_KEY, String(Date.now())); } catch (e) {}
    toast(`Exported ${rows.length} booking${rows.length === 1 ? "" : "s"}. Keep the file somewhere safe — it holds clients' phone numbers and emails.`);
    const note = document.getElementById("bookingBackupNote");
    if (note) note.closest(".container").outerHTML = bookingBackupNote();
  }
  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then((yes) => yes || navigator.storage.persist()).catch(() => {});
    }
  } catch (e) { /* older browsers: nothing to ask */ }

  /* ---- Dates to remember (v631) ---------------------------------------
     Birthdays, anniversaries and milestones, for clients, models and the
     studio itself, with a reminder before each one (a week by default).

     PRIVATE ON PURPOSE. The site's repository is public, so a client's
     birthday must never reach it: these live only in this browser's
     localStorage, are never part of WPS_DATA, and are never published. The
     Export button is the backup, and the Import button the way to a second
     computer.

     There is no server, so a reminder can only reach the studio in two ways:
     on screen (the strip on the Calendar page and the admin banner, whenever
     the site is open) and in the phone's own calendar, through the .ics file
     (which repeats every year and carries an alert before and on the day). */
  const REM_KEY = "wps-remember-dates";
  const REM_KINDS = {
    birthday: { label: "Birthday", icon: "🎂", color: "#B23A5A" },
    anniversary: { label: "Anniversary", icon: "💍", color: "#6B5BD2" },
    milestone: { label: "Milestone", icon: "🏁", color: "#2A8C82" },
    other: { label: "Custom", icon: "⭐", color: "#6B7280" }
  };
  const REM_WHO = {
    client: { label: "Client", plural: "Clients", color: "#2C6BB5" },
    model: { label: "Model", plural: "Models", color: "#B7791F" },
    me: { label: "Me & studio", plural: "Me & studio", color: "#555555" }
  };
  const REM_LEADS = [[0, "On the day"], [1, "1 day before"], [3, "3 days before"], [7, "1 week before"], [14, "2 weeks before"], [30, "1 month before"]];
  const REM_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const remPad = (n) => String(n).padStart(2, "0");
  const remYmd = (d) => `${d.getFullYear()}-${remPad(d.getMonth() + 1)}-${remPad(d.getDate())}`;
  const remToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const remLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const remDaysIn = (y, m) => new Date(y, m, 0).getDate();
  const remId = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const remLeadLabel = (n) => (REM_LEADS.find(([d]) => d === Number(n)) || REM_LEADS[3])[1];
  // A "Custom" date (kind "other", the key older records already use) carries
  // the studio's own words and an icon; the three named kinds keep theirs.
  const REM_ICONS = ["⭐", "🎉", "📌", "🔔", "📷", "🎁", "❤️", "🏆", "🎓", "✈️"];
  const remKindLabel = (x) => x.kind === "other" ? (x.label || "Custom") : REM_KINDS[x.kind].label;
  const remIcon = (x) => x.kind === "other" && x.icon ? x.icon : REM_KINDS[x.kind].icon;

  // One stored record, made safe: whatever is in storage, or in a file the
  // studio imports, only ever comes out in this shape.
  function remClean(raw) {
    if (!raw || typeof raw !== "object") return null;
    const name = String(raw.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
    const month = Math.round(Number(raw.month)), day = Math.round(Number(raw.day));
    if (!name || !(month >= 1 && month <= 12) || !(day >= 1 && day <= remDaysIn(2024, month))) return null;
    let year = raw.year === null || raw.year === undefined || raw.year === "" ? null : Math.round(Number(raw.year));
    if (year !== null && !(year >= 1900 && year <= 2100)) year = null;
    if (year !== null && day > remDaysIn(year, month)) return null;
    let repeat = raw.repeat !== false;
    if (!repeat && year === null) repeat = true;
    const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
    const lead = REM_LEADS.some(([n]) => n === Number(raw.lead)) ? Number(raw.lead) : 7;
    const kind = REM_KINDS[raw.kind] ? raw.kind : "other";
    return {
      id: /^[A-Za-z0-9_-]{4,40}$/.test(String(raw.id || "")) ? String(raw.id) : remId(),
      name,
      kind,
      label: kind === "other" ? String(raw.label || "").replace(/\s+/g, " ").trim().slice(0, 40) : "",
      icon: kind === "other" && REM_ICONS.includes(raw.icon) ? raw.icon : "",
      who: REM_WHO[raw.who] ? raw.who : "client",
      month, day, year, repeat, lead,
      note: String(raw.note || "").trim().slice(0, 300),
      done: (Array.isArray(raw.done) ? raw.done : []).map(String).filter((s) => ymdRe.test(s)).slice(-6),
      snoozeUntil: ymdRe.test(String(raw.snoozeUntil || "")) ? String(raw.snoozeUntil) : ""
    };
  }
  function remRead() {
    try {
      const raw = JSON.parse(localStorage.getItem(REM_KEY) || "null");
      return (raw && Array.isArray(raw.items) ? raw.items : []).map(remClean).filter(Boolean);
    } catch (e) { return []; }
  }
  function remWrite(items) {
    try { localStorage.setItem(REM_KEY, JSON.stringify({ v: 1, items })); return true; }
    catch (e) { toast("Not saved: this browser has no room left, or is blocking storage."); return false; }
  }

  // The date of a record in year y (29 February is the 28th in a common year).
  function remOn(it, y) {
    return new Date(y, it.month - 1, it.month === 2 && it.day === 29 && !remLeap(y) ? 28 : it.day);
  }
  // The next time it falls on or after `from`; null for a one-off that has gone by.
  function remNext(it, from) {
    if (!it.repeat) { const d = new Date(it.year, it.month - 1, it.day); return d >= from ? d : null; }
    let d = remOn(it, from.getFullYear());
    if (d < from) d = remOn(it, from.getFullYear() + 1);
    return d;
  }
  function remInfo(it, today) {
    const next = remNext(it, today);
    const out = Object.assign({}, it, { next, days: null, occ: "", due: false, snoozed: false, whenText: "past", dateText: "", yearsText: "" });
    if (!it.repeat) out.yearsText = "one-off";
    else if (it.year && next) {
      const n = next.getFullYear() - it.year;
      out.yearsText = n > 0 ? (it.kind === "birthday" ? `turns ${n}` : `${n} year${n === 1 ? "" : "s"}`) : "";
    } else out.yearsText = (it.kind === "birthday" || it.kind === "anniversary") ? "year not added" : "every year";
    if (!next) return out;
    out.days = Math.round((next - today) / 86400000);
    out.occ = remYmd(next);
    out.whenText = out.days === 0 ? "today" : out.days === 1 ? "tomorrow" : `in ${out.days} days`;
    out.snoozed = !!it.snoozeUntil && remYmd(today) < it.snoozeUntil;
    out.due = out.days <= it.lead && !it.done.includes(out.occ) && !out.snoozed;
    out.dateText = next.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    return out;
  }
  function remTitle(x) {
    if (x.kind === "birthday") return `${x.name}’s birthday`;
    if (x.kind === "anniversary") return x.who === "me" ? `${x.name} anniversary` : `${x.name}’s anniversary`;
    if (x.kind === "other" && x.label) return `${x.name} — ${x.label}`;
    return x.name;
  }
  function remAll() {
    const t = remToday();
    return remRead().map((it) => remInfo(it, t)).sort((a, b) => ((a.days === null) - (b.days === null)) || (a.days - b.days) || a.name.localeCompare(b.name));
  }
  const remDueList = () => remAll().filter((x) => x.due);

  // What sits on a day of the month grid (one read of storage per paint).
  function remMarks(dateKey, items) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey || "");
    if (!m || !items || !items.length) return "";
    const y = +m[1], mo = +m[2], d = +m[3];
    return items.filter((it) => it.repeat
      ? (remOn(it, y).getMonth() + 1 === mo && remOn(it, y).getDate() === d)
      : (it.year === y && it.month === mo && it.day === d))
      .map((it) => `<div class="rem-mark" style="color: ${REM_KINDS[it.kind].color};" title="${esc(remTitle(it))} · private, only you see this">${remIcon(it)} ${esc(it.name)}</div>`).join("");
  }

  // A message the studio can edit, copy and send. No age is ever mentioned.
  function remMessage(x) {
    const sign = "\n\n— nerdyphotographer.in";
    if (x.kind === "birthday") return `Happy birthday, ${x.name}! 🎂\nWishing you a wonderful year ahead, with lots to celebrate.${sign}`;
    if (x.kind === "anniversary") return x.who === "me"
      ? `${x.name} anniversary${/year/.test(x.yearsText) ? " — " + x.yearsText : ""}! 🎉\nThank you for being part of the journey.${sign}`
      : `Happy anniversary, ${x.name}! 💍\nWishing you many more happy years together.${sign}`;
    if (x.kind === "milestone") return `${x.name} — a milestone worth celebrating! 🎉\nThank you for being part of it.${sign}`;
    return `${x.label ? `${x.name} — ${x.label}` : x.name} ${remIcon(x)}${sign}`;
  }

  // The phone calendar file. Repeating dates carry RRULE YEARLY so one import
  // covers every year; each event has an alert before (at 9 am) and on the
  // morning of the day (9 am).
  const remIcsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  function remIcsFold(line) {
    const enc = new TextEncoder();
    let out = "", cur = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (cur + n > 75) { out += "\r\n "; cur = 1; }
      out += ch; cur += n;
    }
    return out;
  }
  function remIcs(list) {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ymdc = (d) => `${d.getFullYear()}${remPad(d.getMonth() + 1)}${remPad(d.getDate())}`;
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nerdyphotographer.in//Dates to remember//EN", "CALSCALE:GREGORIAN"];
    list.filter((x) => x.next).forEach((x) => {
      const summary = `${remIcon(x)} ${remTitle(x)}`;
      const end = new Date(x.next); end.setDate(end.getDate() + 1);
      L.push("BEGIN:VEVENT", `UID:${x.id}@dates.nerdyphotographer.in`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymdc(x.next)}`, `DTEND;VALUE=DATE:${ymdc(end)}`);
      if (x.repeat) L.push(x.month === 2 && x.day === 29 ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY");
      L.push(`SUMMARY:${remIcsEsc(summary)}`);
      if (x.note) L.push(`DESCRIPTION:${remIcsEsc(x.note)}`);
      L.push("TRANSP:TRANSPARENT");
      if (x.lead > 0) L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${remIcsEsc(`${summary} — in ${x.lead === 1 ? "1 day" : x.lead + " days"}`)}`, `TRIGGER:-P${x.lead - 1 > 0 ? (x.lead - 1) + "D" : ""}T15H`, "END:VALARM");
      L.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${remIcsEsc(`${summary} — today`)}`, "TRIGGER:PT9H", "END:VALARM", "END:VEVENT");
    });
    L.push("END:VCALENDAR");
    return L.map(remIcsFold).join("\r\n") + "\r\n";
  }
  function remDownload(name, text, type) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type }));
      const a = document.createElement("a");
      a.href = url; a.download = name; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (e) { toast("This browser would not make the file."); return false; }
  }
  const remSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "date";

  // The next year a one-off with no year given will happen in.
  function remFillYear(month, day) {
    const t = remToday();
    let y = t.getFullYear();
    for (let i = 0; i < 9; i++, y++) if (day <= remDaysIn(y, month) && new Date(y, month - 1, day) >= t) return y;
    return t.getFullYear();
  }

  // "28 Nov", "28 Nov 1996", "Nov 28", "28/11", "28/11/1996", "1996-11-28".
  function remParseDate(s) {
    s = String(s || "").trim().replace(/\s+/g, " ");
    let m, day, month, year = null;
    const monthOf = (w) => { w = String(w).toLowerCase(); if (w.length < 3) return 0; const i = REM_MONTHS.findIndex((n) => n.toLowerCase().startsWith(w)); return i + 1; };
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { year = +m[1]; month = +m[2]; day = +m[3]; }
    else if ((m = /^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}))?$/.exec(s))) { day = +m[1]; month = +m[2]; year = m[3] ? +m[3] : null; }
    else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[ -]([A-Za-z]{3,9})\.?(?:,?[ -](\d{4}))?$/.exec(s))) { day = +m[1]; month = monthOf(m[2]); year = m[3] ? +m[3] : null; }
    else if ((m = /^([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/.exec(s))) { month = monthOf(m[1]); day = +m[2]; year = m[3] ? +m[3] : null; }
    else return null;
    if (!(month >= 1 && month <= 12) || !(day >= 1)) return null;
    if (year !== null && !(year >= 1900 && year <= 2100)) return null;
    if (day > remDaysIn(year || 2024, month)) return null;
    return { day, month, year };
  }
  // One pasted line: name, date, then any of a kind word, "client" / "model" / "me", or a note.
  function remParseLine(line) {
    // The date is the first piece after the name that reads as one, so a name
    // with a comma in it ("10,000 followers") still works, and so does a date
    // written "November 28, 1996".
    const raw = line.split(/\t|,/), parts = raw.map((p) => p.trim());
    let at = -1, span = 1, dt = null;
    for (let i = 1; i < parts.length; i++) {
      dt = remParseDate(parts[i]);
      if (dt) { at = i; break; }
      if (/^\d{4}$/.test(parts[i + 1] || "") && /[A-Za-z]/.test(parts[i])) { dt = remParseDate(`${parts[i]}, ${parts[i + 1]}`); if (dt) { at = i; span = 2; break; } }
    }
    const name = (at > 0 ? raw.slice(0, at) : raw.slice(0, 1)).join(",").trim();
    if (!name) return { ok: false, why: "no name" };
    if (parts.length < 2 || !parts[1]) return { ok: false, why: "no date" };
    if (!dt) return { ok: false, why: `date not understood (try 28 Nov or 28/11)` };
    let kind = "", who = "", label = "";
    const notes = [];
    parts.slice(at + span).filter(Boolean).forEach((p) => {
      const w = p.toLowerCase();
      const cm = /^custom\s*[:=-]\s*(.+)$/i.exec(p);   // "custom: Wedding day" is a custom kind with its own name
      if (cm) { if (!kind) { kind = "other"; label = cm[1].trim().slice(0, 40); } }
      else if (/birth|bday|b'day/.test(w)) kind = kind || "birthday";
      else if (/anniv/.test(w)) kind = kind || "anniversary";
      else if (/mile|stone/.test(w)) kind = kind || "milestone";
      else if (/^client/.test(w)) who = who || "client";
      else if (/^model/.test(w)) who = who || "model";
      else if (/^(me|mine|my|studio|own)\b/.test(w)) who = who || "me";
      else notes.push(p);
    });
    kind = kind || "birthday";
    who = who || (kind === "milestone" ? "me" : "client");
    const repeat = kind !== "milestone";
    const year = !repeat && dt.year === null ? remFillYear(dt.month, dt.day) : dt.year;
    return { ok: true, rec: { name, kind, label, who, month: dt.month, day: dt.day, year, repeat, lead: 7, note: notes.join(", ") } };
  }

  // A small window over the page (the message and the pasted list).
  function remModal(titleHtml, bodyHtml) {
    const prev = document.activeElement;
    const ov = document.createElement("div");
    ov.className = "rem-modal-overlay";
    ov.innerHTML = `<div class="rem-modal" role="dialog" aria-modal="true" aria-labelledby="remModalTitle"><h3 id="remModalTitle" class="rem-modal-title">${titleHtml}</h3>${bodyHtml}</div>`;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    function close() { ov.remove(); document.removeEventListener("keydown", onKey); if (prev && prev.focus) try { prev.focus(); } catch (e) { /* gone */ } }
    document.addEventListener("keydown", onKey);
    ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    return { ov, close };
  }

  const remBtn = (act, label, title) => `<button type="button" class="admin-cal-btn rem-btn" data-rem="${act}"${title ? ` title="${esc(title)}" aria-label="${esc(title)}"` : ""}>${label}</button>`;
  // Done and Snooze belong to a reminder that is due. In the list they sit under
  // the "reminder due" words, so every row's own buttons are the same width and
  // the columns line up from one row to the next.
  const remDueActs = (x) => x.due ? remBtn("done", "✓ Done", x.repeat ? "Done for this year. It comes back next year." : "Done. This clears the reminder.") + (x.days > 0 ? remBtn("snooze", "Snooze", "Hide this until tomorrow") : "") : "";
  function remActs(x, strip) {
    return (strip ? remDueActs(x) : "")
      + remBtn("message", "💬 Message", "A message you can edit, copy and send")
      + (strip ? "" : remBtn("ics", "📅", "Add this date to my phone calendar") + remBtn("edit", "Edit", `Edit ${x.name}`) + remBtn("delete", "Delete", `Delete ${x.name}`));
  }
  function remStripHtml(due) {
    if (!due.length) return "";
    return `<div class="rem-strip" role="region" aria-label="Dates coming up">
      <div class="rem-strip-icon" aria-hidden="true">⏰</div>
      <div class="rem-strip-body">
        <div class="rem-strip-title">Coming up</div>
        ${due.map((x) => `<div class="rem-strip-row" data-id="${esc(x.id)}">
          <div class="rem-strip-text"><strong>${remIcon(x)} ${esc(remTitle(x))}</strong> · ${esc(x.dateText)} · <strong>${esc(x.whenText)}</strong>${/^(turns|\d)/.test(x.yearsText) ? ` · ${esc(x.yearsText)}` : ""}</div>
          <div class="rem-acts">${remActs(x, true)}</div>
        </div>`).join("")}
      </div></div>`;
  }
  function remRowHtml(x) {
    const k = REM_KINDS[x.kind], w = REM_WHO[x.who];
    const dateText = `${x.day} ${REM_MONTHS[x.month - 1].slice(0, 3)}${!x.repeat ? ` ${x.year}` : ""}`;
    return `<div class="rem-row${x.due ? " is-due" : ""}${x.days === null ? " is-past" : ""}" data-id="${esc(x.id)}">
      <div class="rem-ic" aria-hidden="true">${remIcon(x)}</div>
      <div class="rem-name"><strong>${esc(x.name)}</strong>${x.note ? `<div class="rem-sub">${esc(x.note)}</div>` : ""}</div>
      <div class="rem-pills"><span class="rem-pill" style="background: ${k.color};">${esc(remKindLabel(x))}</span><span class="rem-pill" style="background: ${w.color};">${esc(w.label)}</span></div>
      <div class="rem-date">${esc(dateText)}<div class="rem-sub">${esc(x.yearsText)}</div></div>
      <div class="rem-when${x.due ? " due" : ""}">${esc(x.whenText)}${x.due ? " · reminder due" : x.snoozed ? " · snoozed" : ""}${x.days === null ? "" : `<div class="rem-sub">remind ${esc(remLeadLabel(x.lead).toLowerCase())}</div>`}${x.due ? `<div class="rem-acts rem-due-acts">${remDueActs(x)}</div>` : ""}</div>
      <div class="rem-acts">${remActs(x, false)}</div>
    </div>`;
  }
  function remPaneHtml() {
    const opt = (v, t, sel) => `<option value="${v}"${sel ? " selected" : ""}>${esc(t)}</option>`;
    return `
      <div class="admin-cal-card rem-card">
        <div class="rem-eyebrow" id="remFormTitle">Add a date to remember</div>
        <form id="remForm" novalidate>
          <div class="rem-grid rem-grid-5">
            <label class="rem-field">Name<input id="remName" type="text" maxlength="80" autocomplete="off" placeholder="e.g. Sample client, Studio" /></label>
            <label class="rem-field">For<select id="remWho">${Object.keys(REM_WHO).map((k) => opt(k, REM_WHO[k].label)).join("")}</select></label>
            <label class="rem-field">Kind<select id="remKind">${Object.keys(REM_KINDS).map((k) => opt(k, REM_KINDS[k].label)).join("")}</select></label>
            <div class="rem-field" role="group" aria-label="Day and month"><span>Day and month</span>
              <div class="rem-dm"><select id="remDay" aria-label="Day">${Array.from({ length: 31 }, (_, i) => opt(i + 1, i + 1)).join("")}</select><select id="remMonth" aria-label="Month">${REM_MONTHS.map((m, i) => opt(i + 1, m)).join("")}</select></div>
            </div>
            <label class="rem-field">Year (optional)<input id="remYear" type="number" inputmode="numeric" min="1900" max="2100" placeholder="1996" /></label>
          </div>
          <div class="rem-grid rem-grid-custom" id="remCustomWrap" hidden>
            <label class="rem-field">What is it called?<input id="remLabel" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Wedding day, Renewal, First shoot together" /></label>
            <label class="rem-field">Icon<select id="remIcon"><option value="">⭐ Star (default)</option>${REM_ICONS.filter((i) => i !== "⭐").map((i) => `<option value="${i}">${i}</option>`).join("")}</select></label>
          </div>
          <div class="rem-grid rem-grid-3">
            <label class="rem-field">Remind me<select id="remLead">${REM_LEADS.map(([n, t]) => opt(n, t, n === 7)).join("")}</select></label>
            <label class="rem-field">Note (optional)<input id="remNote" type="text" maxlength="300" autocomplete="off" placeholder="e.g. likes red roses, send a message" /></label>
            <label class="rem-check"><input id="remRepeat" type="checkbox" checked /> Repeats every year</label>
          </div>
          <div class="rem-formfoot">
            <button type="submit" class="admin-cal-btn primary" id="remSave">Save date</button>
            <button type="button" class="admin-cal-btn" id="remCancel" hidden>Cancel</button>
            <span class="rem-hint" id="remHint" role="status" aria-live="polite"></span>
          </div>
        </form>
      </div>
      <div class="admin-cal-card rem-card rem-listcard">
        <div class="rem-listhead">
          <div class="admin-roster-title" style="margin: 0;">Your dates · next first</div>
          <div class="rem-tools">
            <button type="button" class="admin-cal-btn rem-btn" id="remIcsAll" title="Download one file with every date, to open in Google or iPhone Calendar">📅 Add all to my phone calendar (.ics)</button>
            <button type="button" class="admin-cal-btn rem-btn" id="remPaste">Paste a list</button>
            <button type="button" class="admin-cal-btn rem-btn" id="remExport">Export backup</button>
            <button type="button" class="admin-cal-btn rem-btn" id="remImportBtn">Import backup</button>
            <input type="file" id="remImport" accept=".json,application/json" hidden />
          </div>
        </div>
        <div class="rem-chips" id="remChips" role="group" aria-label="Show"></div>
        <div id="remList"></div>
        <div class="rem-foot">🔒 Kept on this computer only. These dates are never published to the website. Use Export backup to keep a copy.</div>
      </div>`;
  }

  function wireRememberDates(repaintGrid) {
    const tabs = $("#remTabs"), pane = $("#remPane"), shoots = $("#calShootsPane"), stripHost = $("#remStrip");
    if (!tabs || !pane || !shoots || !stripHost) return;
    pane.innerHTML = remPaneHtml();
    const f = (id) => document.getElementById(id);
    let filter = "all", editingId = "", repeatTouched = false;

    const showTab = (name) => {
      const dates = name === "dates";
      shoots.hidden = dates; pane.hidden = !dates;
      tabs.querySelectorAll("[data-rem-tab]").forEach((b) => { const on = b.dataset.remTab === (dates ? "dates" : "shoots"); b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    };
    window.rememberShowTab = showTab;
    tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-rem-tab]"); if (b) showTab(b.dataset.remTab); });

    const paintStrip = () => { stripHost.innerHTML = remStripHtml(remDueList()); };
    const paintTabs = () => {
      const n = remDueList().length, badge = f("remTabBadge");
      if (badge) { badge.textContent = String(n); badge.hidden = !n; }
    };
    const paintList = () => {
      const all = remAll();
      const counts = { all: all.length, client: 0, model: 0, me: 0 };
      all.forEach((x) => { counts[x.who]++; });
      f("remChips").innerHTML = [["all", "All"], ["client", REM_WHO.client.plural], ["model", REM_WHO.model.plural], ["me", REM_WHO.me.plural]]
        .map(([k, t]) => `<button type="button" class="rem-chip${filter === k ? " on" : ""}" data-rem-filter="${k}" aria-pressed="${filter === k}">${esc(t)} ${counts[k]}</button>`).join("");
      const shown = all.filter((x) => filter === "all" || x.who === filter);
      f("remList").innerHTML = shown.length ? shown.map(remRowHtml).join("") : `<div class="rem-empty">${all.length ? "Nothing under this filter." : "No dates yet. Add the first one above, or use Paste a list."}</div>`;
    };
    const repaint = () => {
      paintStrip(); paintTabs(); paintList();
      if (typeof repaintGrid === "function") repaintGrid();
      updateAdminReminders();
    };

    const hint = (msg, bad) => { const h = f("remHint"); if (h) { h.textContent = msg; h.classList.toggle("bad", !!bad); } };
    const leadHint = () => { hint(`Shows on this screen ${remLeadLabel(f("remLead").value).toLowerCase()}, and in your phone calendar if you add it there.`, false); };
    const setDefaults = () => { if (!repeatTouched) f("remRepeat").checked = f("remKind").value !== "milestone"; };
    // The "what is it called?" row and the icon belong to a Custom date only.
    const syncCustom = () => { f("remCustomWrap").hidden = f("remKind").value !== "other"; };
    const resetForm = () => {
      editingId = ""; repeatTouched = false;
      f("remForm").reset();
      f("remRepeat").checked = true;
      syncCustom();
      f("remFormTitle").textContent = "Add a date to remember";
      f("remSave").textContent = "Save date";
      f("remCancel").hidden = true;
      leadHint();
    };
    f("remKind").addEventListener("change", () => { setDefaults(); syncCustom(); if (f("remKind").value === "other") f("remLabel").focus(); });
    f("remRepeat").addEventListener("change", () => { repeatTouched = true; });
    f("remLead").addEventListener("change", leadHint);
    f("remCancel").addEventListener("click", resetForm);
    leadHint();

    f("remForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = f("remName").value.replace(/\s+/g, " ").trim();
      const month = Number(f("remMonth").value), day = Number(f("remDay").value);
      const yRaw = f("remYear").value.trim();
      let year = yRaw === "" ? null : Number(yRaw);
      const repeat = f("remRepeat").checked;
      if (!name) { hint("Type a name first.", true); f("remName").focus(); return; }
      if (year !== null && !(Number.isInteger(year) && year >= 1900 && year <= 2100)) { hint("The year should be four digits, like 1996. Or leave it empty.", true); f("remYear").focus(); return; }
      if (day > remDaysIn(year || 2024, month)) { hint(`${REM_MONTHS[month - 1]}${year ? " " + year : ""} has only ${remDaysIn(year || 2024, month)} days.`, true); f("remDay").focus(); return; }
      if (!repeat && year === null) year = remFillYear(month, day);   // a one-off with no year: the next time that day comes round
      const items = remRead();
      const old = editingId ? items.find((i) => i.id === editingId) : null;
      const rec = remClean({ id: old ? old.id : undefined, name, kind: f("remKind").value, label: f("remLabel").value, icon: f("remIcon").value, who: f("remWho").value, month, day, year, repeat, lead: Number(f("remLead").value), note: f("remNote").value, done: old ? old.done : [] });
      if (!rec) { hint("That date does not look right.", true); return; }
      const next = old ? items.map((i) => (i.id === old.id ? rec : i)) : items.concat(rec);
      if (!remWrite(next)) return;
      resetForm();
      toast(old ? "Saved." : `Saved. It will show ${remLeadLabel(rec.lead).toLowerCase()}.`);
      repaint();
    });

    const startEdit = (x) => {
      editingId = x.id; repeatTouched = true;
      f("remName").value = x.name; f("remWho").value = x.who; f("remKind").value = x.kind;
      f("remLabel").value = x.label || ""; f("remIcon").value = x.icon || ""; syncCustom();
      f("remDay").value = x.day; f("remMonth").value = x.month; f("remYear").value = x.year || "";
      f("remLead").value = x.lead; f("remNote").value = x.note; f("remRepeat").checked = x.repeat;
      f("remFormTitle").textContent = `Editing ${x.name}`;
      f("remSave").textContent = "Save changes";
      f("remCancel").hidden = false;
      leadHint();
      f("remName").scrollIntoView({ block: "center", behavior: "smooth" });
      f("remName").focus();
    };

    const openMessage = (x) => {
      const { ov, close } = remModal(`💬 Message for ${esc(remTitle(x))}`, `
        <p class="rem-sub" style="margin: 0 0 10px;">Edit it if you like, then copy it into WhatsApp, Instagram or email. The site sends nothing itself.</p>
        <textarea id="remMsgText" rows="6" aria-label="Message">${esc(remMessage(x))}</textarea>
        ${x.note ? `<p class="rem-sub" style="margin: 8px 0 0;">Your note: ${esc(x.note)}</p>` : ""}
        <div class="rem-modal-foot"><button type="button" class="admin-cal-btn primary" id="remMsgCopy">Copy message</button><button type="button" class="admin-cal-btn" id="remMsgClose">Close</button></div>`);
      const ta = ov.querySelector("#remMsgText");
      ov.querySelector("#remMsgClose").addEventListener("click", close);
      ov.querySelector("#remMsgCopy").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(ta.value); toast("Copied. Paste it into WhatsApp, Instagram or email."); }
        catch (err) {
          ta.focus(); ta.select();
          let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { /* nothing */ }
          toast(ok ? "Copied. Paste it into WhatsApp, Instagram or email." : "Select the text and copy it by hand.");
        }
      });
      ta.focus();
    };

    const openPaste = () => {
      const { ov, close } = remModal("Paste a list", `
        <p class="rem-sub" style="margin: 0 0 10px;">One date per line: name, date, then the kind (birthday, anniversary or milestone) and who it is for (client, model or me), if you like. The year is optional.</p>
        <textarea id="remPasteText" rows="7" class="rem-mono" aria-label="Dates to add" placeholder="Sample client, 28 Nov 1996, birthday, client&#10;Sample model, 14/12, birthday, model&#10;Studio, 30 Nov 2021, anniversary"></textarea>
        <div id="remPasteView" class="rem-pastecheck" aria-live="polite"></div>
        <div class="rem-modal-foot"><button type="button" class="admin-cal-btn primary" id="remPasteAdd" disabled>Add dates</button><button type="button" class="admin-cal-btn" id="remPasteClose">Close</button></div>`);
      const ta = ov.querySelector("#remPasteText"), view = ov.querySelector("#remPasteView"), add = ov.querySelector("#remPasteAdd");
      let good = [];
      const check = () => {
        const lines = ta.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const have = new Set(remRead().map((i) => `${i.name.toLowerCase()}|${i.kind}|${i.month}|${i.day}`));
        good = []; const bad = []; let dup = 0;
        lines.forEach((line, i) => {
          const r = remParseLine(line);
          if (!r.ok) { bad.push(`Line ${i + 1}: “${line}” — ${r.why}`); return; }
          const key = `${r.rec.name.toLowerCase()}|${r.rec.kind}|${r.rec.month}|${r.rec.day}`;
          if (have.has(key)) { dup++; return; }
          have.add(key); good.push(r.rec);
        });
        view.innerHTML = lines.length ? `<div class="ok">✓ ${good.length} understood</div>${dup ? `<div class="rem-sub">${dup} already in your list, skipped</div>` : ""}${bad.length ? `<div class="bad">✕ ${bad.length} not understood</div>${bad.slice(0, 6).map((b) => `<div class="rem-sub">${esc(b)}</div>`).join("")}` : ""}` : "";
        add.disabled = !good.length;
        add.textContent = good.length ? `Add ${good.length} date${good.length === 1 ? "" : "s"}` : "Add dates";
      };
      ta.addEventListener("input", check);
      ov.querySelector("#remPasteClose").addEventListener("click", close);
      add.addEventListener("click", () => {
        const items = remRead().concat(good.map((r) => remClean(r)).filter(Boolean));
        if (!remWrite(items)) return;
        toast(`Added ${good.length} date${good.length === 1 ? "" : "s"}.`);
        close(); repaint();
      });
      ta.focus();
    };

    const onAct = (e) => {
      const b = e.target.closest("[data-rem]");
      if (!b) return;
      const row = b.closest("[data-id]");
      const x = row ? remAll().find((y) => y.id === row.dataset.id) : null;
      if (!x) return;
      const act = b.dataset.rem;
      if (act === "message") return openMessage(x);
      if (act === "edit") return startEdit(x);
      if (act === "ics") { if (!x.next) { toast("That date has already gone by."); return; } if (remDownload(`date-to-remember-${remSlug(x.name)}.ics`, remIcs([x]), "text/calendar;charset=utf-8")) toast("File saved. Open it to add this date to your phone calendar."); return; }
      if (act === "delete") {
        if (!confirm(`Delete ${x.name} (${remKindLabel(x).toLowerCase()}) from your dates?`)) return;
        if (remWrite(remRead().filter((i) => i.id !== x.id))) { toast("Deleted."); repaint(); }
        return;
      }
      const items = remRead(), it = items.find((i) => i.id === x.id);
      if (!it) return;
      if (act === "done") { it.done = it.done.concat(x.occ).slice(-6); it.snoozeUntil = ""; if (remWrite(items)) { toast(x.repeat ? "Done. It comes back next year." : "Done."); repaint(); } }
      else if (act === "snooze") { const t = remToday(); t.setDate(t.getDate() + 1); it.snoozeUntil = remYmd(t); if (remWrite(items)) { toast("Hidden until tomorrow."); repaint(); } }
    };
    stripHost.addEventListener("click", onAct);
    f("remList").addEventListener("click", onAct);
    f("remChips").addEventListener("click", (e) => { const b = e.target.closest("[data-rem-filter]"); if (b) { filter = b.dataset.remFilter; paintList(); } });

    f("remIcsAll").addEventListener("click", () => {
      const list = remAll().filter((x) => x.next);
      if (!list.length) { toast("Nothing to add yet."); return; }
      if (remDownload("dates-to-remember.ics", remIcs(list), "text/calendar;charset=utf-8")) toast(`${list.length} date${list.length === 1 ? "" : "s"} saved in a file. Open it to add them to your phone calendar.`);
    });
    f("remPaste").addEventListener("click", openPaste);
    f("remExport").addEventListener("click", () => {
      const items = remRead();
      if (!items.length) { toast("Nothing to back up yet."); return; }
      if (remDownload("dates-to-remember-backup.json", JSON.stringify({ v: 1, exportedAt: new Date().toISOString(), items }, null, 2), "application/json")) toast("Backup saved. Keep it somewhere safe: it has names in it.");
    });
    f("remImportBtn").addEventListener("click", () => f("remImport").click());
    f("remImport").addEventListener("change", () => {
      const file = f("remImport").files && f("remImport").files[0];
      f("remImport").value = "";
      if (!file) return;
      const rd = new FileReader();
      rd.onerror = () => toast("That file could not be read.");
      rd.onload = () => {
        let data;
        try { data = JSON.parse(String(rd.result || "")); } catch (e) { toast("That is not a backup file from this page."); return; }
        const incoming = (Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : [])).map(remClean).filter(Boolean);
        if (!incoming.length) { toast("No dates found in that file."); return; }
        const items = remRead(); let added = 0, updated = 0;
        incoming.forEach((r) => { const i = items.findIndex((x) => x.id === r.id); if (i >= 0) { items[i] = r; updated++; } else { items.push(r); added++; } });
        if (!remWrite(items)) return;
        toast(`Imported: ${added} added${updated ? `, ${updated} updated` : ""}.`);
        repaint();
      };
      rd.readAsText(file);
    });

    paintStrip(); paintTabs(); paintList();
    let once = ""; try { once = sessionStorage.getItem("wps-cal-tab-once") || ""; sessionStorage.removeItem("wps-cal-tab-once"); } catch (e) { /* private mode */ }
    showTab(once === "dates" ? "dates" : "shoots");
  }

  /* The studio's admin screen in four tabs (Dec 2026, the owner: "remove redundance and enhace the UI and UX"): the
     calendar, prices and codes, the booking page, and the studio and site. Everything that was on the one long page is
     on one of them, and there is one Publish button: the bar at the bottom of the screen. */
  function viewCalendar() {
    const studioWord = window.studioName ? window.studioName() : "Home studio";
    const tab = (key, label) => `<button type="button" class="studio-tab" role="tab" id="studioTab_${key}" data-studio-tab="${key}" aria-controls="studioPane_${key}" aria-selected="false">${label}</button>`;
    const seg = (items) => `<div class="admin-cal-seg">${items.map(([id, label]) => `<button type="button" id="${id}" class="admin-cal-btn">${label}</button>`).join("")}</div>`;
    const codesRow = (kind, title, note) => `<div class="codes-row"><div><strong>${title}</strong><span>${note}</span></div><div class="codes-acts"><button type="button" class="admin-cal-btn" data-code-add="${kind}">Add</button><button type="button" class="admin-cal-btn" data-code-open="${kind}" aria-expanded="false" aria-controls="admin${kind}Body">Open</button></div></div>`;
    const codesBody = (kind, title, note) => `<div id="admin${kind}Body" class="studio-card cx-body" hidden>
          <h3 class="admin-roster-title">${title}</h3>
          <div class="cx-status"><span class="cx-status-note">${note}</span></div>
          <div id="admin${kind}CodesGrid" class="cx-grid"></div>
        </div>`;

    const calendarPane = `
        <!-- Two tabs (v631): Shoots is the calendar; Dates to remember is the
             studio's private list of birthdays, anniversaries and milestones.
             The strip above both says what is coming up, so a reminder is seen
             whichever tab is open. -->
        <div class="rem-tabs" id="remTabs" role="tablist" aria-label="Calendar sections">
          <button type="button" class="admin-cal-btn rem-tab on" role="tab" id="remTabShoots" data-rem-tab="shoots" aria-selected="true" aria-controls="calShootsPane">Shoots</button>
          <button type="button" class="admin-cal-btn rem-tab" role="tab" id="remTabDates" data-rem-tab="dates" aria-selected="false" aria-controls="remPane">Dates to remember<span class="rem-badge" id="remTabBadge" hidden></span></button>
        </div>
        <div id="remStrip"></div>
        <div id="calShootsPane" role="tabpanel" aria-labelledby="remTabShoots">
        <div class="studio-cal">
        <div class="admin-cal-card">
        <div class="admin-calendar-header">
          <div class="admin-cal-nav">
            <button type="button" class="admin-cal-btn" id="adminCalPrev" aria-label="Previous month">‹</button>
            <h2 class="admin-cal-title" id="adminCalMonthTitle">Loading...</h2>
            <button type="button" class="admin-cal-btn" id="adminCalNext" aria-label="Next month">›</button>
            <button type="button" class="admin-cal-btn" id="adminCalToday">Today</button>
          </div>
          <div class="cal-key">
            <span><i style="background: #2F6B4F;"></i>Open</span>
            <span><i style="background: #A9AAB1;"></i>Closed</span>
            <span><i style="background: #D24E1A;"></i>Booked</span>
            <span><i style="background: #2C6BB5;"></i>Test shoot</span>
            <button type="button" class="linkish" id="calKeyAll" aria-expanded="false" aria-controls="calLegendAll">All colours</button>
          </div>
        </div>

        <div class="admin-cal-legend" id="calLegendAll" hidden>
          <span><i style="background: #2F6B4F;"></i>Open</span>
          <span><i style="background: #A9AAB1;"></i>Blocked (weekdays by default)</span>
          <span><i style="background: #D24E1A;"></i>Booked</span>
          <span><i style="background: #2C6BB5;"></i>Test shoot</span>
          <span><i style="background: #6B5BD2;"></i>Held (awaiting contract)</span>
          <span><i style="background: transparent; box-shadow: inset 0 0 0 2px #6B7280;"></i>Penciled in (open to others)</span>
          <span><i style="background: #B7791F;"></i>Workshop</span>
          <span><i style="background: #B23A5A;"></i>Assisting</span>
          <span><i style="background: #2A8C82;"></i>Meeting (shown as busy)</span>
          <span>🎂 Date to remember</span>
        </div>

        <div id="adminCalGridContainer"></div>
        <div class="cal-foot">
          <span>Weekends open, weekdays closed, unless you change a day.</span>
          <button type="button" class="admin-cal-btn" id="adminCalResetBtn">Reset rules</button>
        </div>
        </div>

        <div class="studio-side">
        <div id="adminRosterWrap" class="studio-card">
          <div class="admin-roster-head">
            <h3 class="admin-roster-title">Upcoming</h3>
            <span id="rosterCountBadge" class="studio-count"></span>
          </div>
          <div id="bookingRosterGrid" class="booking-list"></div>
        </div>
        <!-- Test shoots per month (v607). A month's confirmed test shoots on the
             published calendar use up its places; a client asking for one in a
             full month is told, and pointed at the next month with room. The
             studio is never held to it. -->
        <div class="studio-card" id="test-shoot-limits">
          <h3 class="admin-roster-title">Test-shoot places</h3>
          <div class="ts-most">
            <label for="tsLimitDefault">Most months</label>
            <span class="ts-step">
              <button type="button" class="admin-cal-btn" id="tsLimitDown" aria-label="One test shoot fewer">−</button>
              <input type="number" id="tsLimitDefault" min="0" max="99" step="1" placeholder="∞" />
              <button type="button" class="admin-cal-btn" id="tsLimitUp" aria-label="One test shoot more">+</button>
            </span>
          </div>
          <p class="studio-note">Empty means no limit. 0 means none.</p>
          <div id="tsLimitOverview"></div>
          <details class="ts-more">
            <summary>Set a different number for one month</summary>
            <div id="tsLimitMonths"></div>
            <div class="ts-add">
              <label class="field"><span>Month</span><input type="month" id="tsLimitMonthNew" /></label>
              <label class="field"><span>Test shoots</span><input type="number" id="tsLimitMonthNewN" min="0" max="99" step="1" /></label>
              <button type="button" class="admin-cal-btn" id="tsLimitAddBtn">Set this month</button>
            </div>
            <p class="studio-note">Once a month is full, a client asking for a test shoot in it is told so and pointed to the next month with room. Only <strong>confirmed</strong> test shoots on your published calendar use up a place — a hold doesn't. You can always add one more yourself; the limit is only for clients. A client whose date you agreed with them by email can still book a full month: give them an invite code for that date with <strong>Agreed by email</strong> switched on. Add each test shoot you accept to the calendar, because a client's request only counts once it is there and published.</p>
          </details>
          <p id="tsLimitStatus" role="status" aria-live="polite"></p>
        </div>
        </div>
        </div>
        </div>
        <div id="remPane" role="tabpanel" aria-labelledby="remTabDates" hidden></div>`;

    const pricesPane = `
        <div class="studio-card" id="studio-prices">
          <div class="studio-card-head">
            <div>
              <h3 class="admin-roster-title">Packages &amp; ${esc(studioWord.toLowerCase())} prices</h3>
              <p class="studio-note">Changes are saved on this computer as you make them. Publish when you are ready.</p>
            </div>
            <label class="pk-default">Default ${esc(studioWord.toLowerCase())} price <span class="pk-money"><span>₹</span><input type="number" id="homeStudioRateInput" min="0" step="500" value="${getHomeStudioRate()}" /></span></label>
          </div>
          <p id="pricesSaved" class="pk-saved" role="status" aria-live="polite"></p>
          <div id="adminPackagesEditorGrid" class="pk-table"></div>
          <div class="pk-foot">
            <button type="button" class="admin-cal-btn" id="pkAddBtn">+ Add package</button>
            <button type="button" class="admin-cal-btn" id="pkLiveBtn" title="Drop this device's price changes and use the live prices">Use live prices</button>
            <span class="studio-note">⋯ holds: share link · move up or down · delete. An invite code that locks a venue carries its own price.</span>
          </div>
        </div>
        <div class="studio-two">
          <div class="studio-card" id="payment-terms">
            <h3 class="admin-roster-title">Payment terms</h3>
            <div class="terms-row admin-cal-terms"><span>Packages</span>${seg([["adminPay5050Btn", "50 / 50"], ["adminPay503020Btn", "50 / 30 / 20"], ["adminPay50301010Btn", "50 / 30 / 10 / 10"]])}</div>
            <div class="terms-row admin-cal-terms"><span>Campaign / production</span>${seg([["adminProd503020Btn", "50 / 30 / 20"], ["adminProd50301010Btn", "50 / 30 / 10 / 10"]])}</div>
          </div>
          <div class="studio-card" id="studio-codes">
            <h3 class="admin-roster-title">Codes</h3>
            ${codesRow("Promo", "Promo codes", "Discounts, can also change the studio price")}
            ${codesRow("Invite", "Invite codes", "Unlock test shoots")}
          </div>
        </div>
        ${codesBody("Promo", "Promo codes", "Saved on this computer as you go. Clients get a change once you press <b>Publish now</b>.")}
        <!-- Invite codes are a different tool from promo codes — they unlock the
             test-shoot form rather than discount a package — so they keep their
             own list. -->
        ${codesBody("Invite", "Invite codes", "An invite code unlocks the test-shoot form. Saved on this computer as you go; talent get a change once you press <b>Publish now</b>.")}`;

    const yourStudioPane = `
        <!-- Your studio (Oct 2026, the owner: "in future i might change my home …
             eventually i will buy my small studio space"). What it is, its name,
             the area shown on the site, the room limit and the finishing time —
             read by the booking page, the quote, the policies, the contract box
             and the booking emails through studioText(). Saved here, published
             with the rates. A contract already agreed keeps its own words. -->
        <div class="admin-panel" id="your-studio">${window.yourStudioHtml()}</div>`;

    const slideshowPane = `
        <!-- Home page slideshow (v527): the photos are ticked "Slideshow" ("Home"
             until v642) on their tiles in the album form; this sets how long
             each stays up. -->
        <div class="admin-panel" id="home-slideshow">
          <div class="admin-panel-head">Home page slideshow</div>
          <div style="margin-top: 10px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <label for="homeSlideSecondsInput" style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft); text-transform: uppercase;">Seconds per photo</label>
            <input type="number" id="homeSlideSecondsInput" min="3" max="30" step="1" value="${window.getHomeSlideSeconds()}" style="width: 90px; padding: 8px 10px;" />
            <span style="font-size: var(--font-xs); color: var(--ink-soft);">${(() => { const n = (window.SHOOTS || window.WPS_DATA?.DEMO_SHOOTS || []).reduce((c, s) => c + (s.photos || []).filter((p) => p.onHome).length, 0); return n ? `${n} photo${n === 1 ? "" : "s"} ticked “Slideshow”.` : "No photos ticked yet — tick “Slideshow” on photos in an album; until then the newest album’s cover shows."; })()}</span>
          </div>
          <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 8px 0 0;">Between 3 and 30. Publish to show a change on the site.</p>
        </div>`;

    const bookPicsPane = `
        <!-- The pictures beside the booking form (the owner, Nov 2026): one for models, one for campaigns, or one for both. -->
        <div class="admin-panel" id="booking-pictures">
          <div class="admin-panel-head">Booking page pictures</div>
          <div id="bookPicsBody">${bookPicsHtml()}</div>
        </div>`;

    const pdfPane = `
        <!-- What a client pays to download the portfolio PDF they build on the
             Model Portfolio page, and the UPI ID it's paid to. Published with
             the rates, since visitors can only read data.js. The on/off switch
             is on the header line, so it shows while the panel is folded: tucked
             inside the body, the studio couldn't find it. -->
        <div class="admin-panel" id="portfolio-pdf">
          <div class="admin-panel-head" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; cursor: pointer; user-select: none;" onclick="const b=document.getElementById('adminPdfBody');const a=document.getElementById('adminPdfArrow');const open=b.style.display!=='none';b.style.display=open?'none':'block';a.textContent=open?'▼':'▲';">
            <span style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">Portfolio PDF for clients
              <label class="pp-switch" onclick="event.stopPropagation()"><input type="checkbox" id="portfolioPdfEnabledInput" aria-label="Portfolio PDF for clients" ${getPortfolioPdfSettings().enabled ? "checked" : ""} onchange="window.saveAdminPortfolioPdfSettings()" /><span class="pp-switch-track" aria-hidden="true"></span><span id="portfolioPdfEnabledLabel">${getPortfolioPdfSettings().enabled ? "On" : "Off"}</span></label>
            </span>
            <div style="display: flex; gap: 8px; align-items: center;">
              <span id="adminPdfArrow" style="font-size: var(--font-xs); color: var(--ink-soft); font-weight: 700;">▼</span>
            </div>
          </div>
          <div id="adminPdfBody" style="display: none; margin-top: 12px;">
            <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 0 0 12px 0;">Everyone can open Model Portfolio, pick a model's photos and preview a 1 to 3 page PDF, and download the pages as watermarked images for free. <strong>Off:</strong> only you can download the PDF; clients see this price and your email address, to ask you for one. <strong>On:</strong> clients pay this amount to your UPI ID to download, and each payment unlocks one PDF. Set the price to <strong>0</strong> to make downloads free.</p>
            <div style="display: flex; align-items: flex-end; gap: 18px; flex-wrap: wrap;">
              <div>
                <span style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft); display: block; margin-bottom: 4px; text-transform: uppercase;">Price per PDF</span>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-weight: 800; color: #059669; font-size: var(--font-sm);">₹</span>
                  <input type="number" id="portfolioPdfPriceInput" min="0" step="10" value="${getPortfolioPdfSettings().price}" style="width: 140px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 6px; font-family: inherit; font-size: var(--font-xs); font-weight: 800; color: #059669; background: var(--bone);" />
                </div>
              </div>
              <div style="flex: 1 1 220px;">
                <span style="font-size: var(--font-xs); font-weight: 700; color: var(--ink-soft); display: block; margin-bottom: 4px; text-transform: uppercase;">Your UPI ID</span>
                <input type="text" id="portfolioPdfUpiInput" value="${esc(getPortfolioPdfSettings().upiId)}" placeholder="yourname@okaxis" autocomplete="off" autocapitalize="none" spellcheck="false" style="width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid var(--line); border-radius: 6px; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: var(--ink); background: var(--bone);" />
              </div>
            </div>
            <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 10px 0 0 0;">Every client who buys sees this UPI ID, and it's public in the site's code, so use one that isn't your phone number. Each sale emails you the client's UPI reference number: check the money reached your bank. Two emails with the same number are one payment entered twice.</p>
            <details class="pdf-type" style="margin-top: 16px;">
              <summary style="cursor: pointer; font-size: var(--font-xs); font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--accent-text);">How each line looks</summary>
              <p style="font-size: var(--font-xs); color: var(--ink-soft); margin: 8px 0 12px;">Every line of the PDF, in the order you meet it on the page. Sizes are millimetres on A4. Only the four typefaces the site already loads are offered — adding another would slow every visitor's first page down, and the PDF can only draw a typeface the site has loaded.</p>
              <div class="pdf-type-host"><div id="pdfTypeRows"></div><div id="pdfBorderRow"></div></div>
              <button type="button" class="admin-cal-btn" id="pdfTypeReset" style="margin-top: 10px; font-size: var(--font-xs);">↺ Put every line back to the original</button>
            </details>
            <span id="portfolioPdfSaveStatus" class="admin-pdf-status" aria-live="polite"></span>
          </div>
        </div>

`;

    return `
      <section class="page-head admin-page-head">
        <div class="container admin-title-row">
          <div>
            <h1 class="admin-h1">Studio admin</h1>
            <p class="admin-sub" data-studio-only="calendar">Weekends are open to clients, weekdays are closed. Tap a day to block it, hold it, or add a booking.</p>
          </div>
          <!-- Publishing is the "Publish now" bar at the bottom of every studio
               screen, which appears whenever something has not gone live (the
               owner, Oct 2026: "if it's not required then remove it"). -->
          <div class="admin-title-actions" data-studio-only="calendar">
            <button type="button" class="admin-cal-btn primary" id="adminCalNewBookingBtn">+ Add booking</button>
            <button type="button" class="admin-cal-btn" id="adminCalExportBtn" title="Save every booking's client details to a spreadsheet file">Export bookings (CSV)</button>
          </div>
        </div>
        <div data-studio-only="calendar">${bookingBackupNote()}</div>
      </section>
      <section class="section container admin-calendar-wrap">
        <div class="studio-tabs" role="tablist" aria-label="Studio admin sections">
          ${tab("calendar", "Calendar")}${tab("prices", "Prices &amp; codes")}${tab("booking-page", "Booking page")}${tab("studio", "Studio &amp; site")}
        </div>
        <div id="studioPane_calendar" role="tabpanel" aria-labelledby="studioTab_calendar">${calendarPane}</div>
        <div id="studioPane_prices" role="tabpanel" aria-labelledby="studioTab_prices" hidden>${pricesPane}</div>
        <div id="studioPane_booking-page" role="tabpanel" aria-labelledby="studioTab_booking-page" hidden>${bookPicsPane}</div>
        <div id="studioPane_studio" role="tabpanel" aria-labelledby="studioTab_studio" hidden>${yourStudioPane}${slideshowPane}${pdfPane}</div>

        <div style="margin-top: 32px; border-top: 1px solid var(--line); padding-top: 20px; text-align: center;">
          <a href="/contracts" data-link class="admin-cal-btn">Contract vault &rarr;</a>
        </div>
      </section>
      <div id="dateAdminModalContainer"></div>
      <div id="codeAdminModalContainer"></div>
    `;
  }

  // The contract PDF generator, printer and archive viewer are used by the
  // contract vault page as well as the calendar, so they live at module
  // scope: defined inside wireCalendar they did not exist on a direct load of
  // /contracts and every Review / Print button there was dead.
  window.openPdfContractGenerator = function(dKey, bookingId, preselectedVersion) {
    const settings = window.WPS_DATA?.CALENDAR_SETTINGS || {};
    const bookings = (settings.bookedDates && settings.bookedDates[dKey]) || [];
    const defaults = {
      name: "",
      email: "",
      phone: "",
      type: "Fashion Editorial",
      duration: "Full Day",
      status: "confirmed",
      location: window.studioLabel(),
      // The first published package, as quoted: the old literal promised
      // "50 proofs + 8 retouched" for ₹10,000, a tier that never existed
      // (Sep 2026 audit, B39).
      package: (() => {
        const p = (typeof getAdminPackages === "function" && getAdminPackages()[0]) || null;
        return p ? `₹${Number(p.price).toLocaleString("en-IN")} ${p.name} — ${p.specs}` : "";
      })(),
      notes: "",
      contractVersion: preselectedVersion || window.ACTIVE_CONTRACTS.commercial
    };
    // bookingId may be a plain object of typed details (day modal's "Draft
    // contract PDF"): no calendar entry exists, so seed the form from it. A
    // test-shoot type with no explicit version lets the TFP release preselect.
    let b;
    // Set only when this contract is being printed for an entry that is
    // already on the calendar: that date is spoken for, so the generator does
    // not offer to hold it a second time.
    let existingBooking = null;
    if (bookingId && typeof bookingId === "object") {
      b = Object.assign({}, defaults, bookingId);
      if (!bookingId.contractVersion && /test|tfp/i.test(b.type || "")) b.contractVersion = "";
    } else {
      existingBooking = bookings.find(x => x.id === bookingId || x.name === bookingId) || null;
      b = existingBooking || defaults;
    }

    let modal = document.getElementById("pdfContractGeneratorModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "pdfContractGeneratorModal";
      modal.className = "modal-overlay";
      modal.style.cssText = "position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.65); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 20px;";
      document.body.appendChild(modal);
    }
    // Cancel and × hide the overlay rather than removing it, so a second open
    // has to unhide it — without this the generator came up invisible every
    // time after the first, and the click looked like it did nothing.
    modal.style.display = "flex";

    const dVal = dKey || (new Date()).toISOString().split("T")[0];
    const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
    const parsePrice = (s) => { const m = String(s || "").replace(/,/g, "").match(/₹\s*(\d+)/); return m ? Number(m[1]) : null; };
    const packages = ((typeof getAdminPackages === "function" && getAdminPackages()) || []).filter((p) => p && p.name);
    const tfpPkg = (typeof getAdminTfpPackage === "function" && getAdminTfpPackage()) || {};
    const tfpSpecs = String(tfpPkg.specs || "").replace(/\s*\((No RAW files delivered|RAW files not included)\)\s*$/i, "").trim() || "Full proof gallery + 8 retouched photos";
    const pkgValue = (p) => `₹${Number(p.price).toLocaleString("en-IN")} (${p.name})`;
    const promoCodes = (typeof window.getAdminPromoCodes === "function" && window.getAdminPromoCodes()) || {};
    // Invite codes, for a test shoot's deliverables (v590): a booking made with one reopens with it.
    const inviteCodes = ((typeof window.getAdminInviteCodes === "function" && window.getAdminInviteCodes()) || []).filter((c) => c && typeof c === "object" && c.code);
    const initialInvite = (() => {
      const typed = b.inviteMeta && b.inviteMeta.code;
      const hit = typed ? inviteCodes.find((c) => window.codeMatches(c.code, typed)) : null;
      return hit ? hit.code : "";
    })();
    const inviteLabel = (c) => window.isCodeFingerprint(c.code) ? `${c.desc || "Invite code"} (made on another device)` : c.code;
    const describePromo = (e) => {
      const hs = window.getPromoHomeStudioDiscount(e), parts = [];
      if (Number(e.flat) > 0) parts.push(`flat ${inr(e.flat)} off ${e.includeAddons ? "package + rental" : "the package"}`);
      else if (Number(e.pct) > 0) parts.push(`${e.pct}% off ${e.includeAddons ? "package + rental" : "the package"}`);
      if (hs.type === "free") parts.push("home studio rental waived");
      else if (hs.type === "flat") parts.push(`${inr(hs.value)} off the rental`);
      else if (hs.type === "pct") parts.push(`${hs.value}% off the rental`);
      else if (hs.type === "fixed") parts.push(`home studio rental set to ${inr(hs.value)}`);
      return parts.join(" · ") || "no discount";
    };
    // A booking that arrived with a promo code reopens with it; one with a
    // recorded saving but no live code reopens as a custom discount.
    const initialPromo = (b.promoMeta && b.promoMeta.code && promoCodes[String(b.promoMeta.code).toUpperCase()]) ? String(b.promoMeta.code).toUpperCase() : "";
    const initialCustomDiscount = (!initialPromo && b.promoMeta && Number(b.promoMeta.savings) > 0) ? { value: Number(b.promoMeta.savings), reason: String(b.promoMeta.tag || b.promoMeta.code || "Discount") } : null;

    // What the form opens on. The booking kind drives the contract document,
    // the payment terms and the deliverables, so the three can no longer be
    // left contradicting each other (a test shoot printed with 3-tier paid
    // milestones and the commercial contract).
    const bookingBudget = String(b.budget || "").trim();
    const initialKind = ((b.type && /test|tfp/i.test(b.type)) || /tfp|test/i.test(String(b.contractVersion || "")) || /Collab \/ TFP/i.test(bookingBudget)) ? "tfp" : "paid";
    const initialLocation = String(b.location || "").trim();
    const initialVenue = (/home studio/i.test(initialLocation) || Number(b.homeStudioFee) > 0) ? "home" : (initialLocation ? "outdoor" : "home");
    const budgetPrice = parsePrice(bookingBudget);
    const initialPkg = packages.find((p) => pkgValue(p) === bookingBudget) || packages.find((p) => budgetPrice !== null && Number(p.price) === budgetPrice) || packages[0] || null;
    const initialCustomName = (!initialPkg && bookingBudget && !/Collab \/ TFP/i.test(bookingBudget)) ? bookingBudget : "₹15,000 Commercial Retainer";
    const initialRental = (b.homeStudioFee !== undefined && b.homeStudioFee !== null && b.homeStudioFee !== "") ? Math.max(0, Number(b.homeStudioFee) || 0) : null;
    const initialSchedule = (b.financials && PACKAGE_SCHEDULES[b.financials.scheduleKey]) ? b.financials.scheduleKey : getPackageScheduleKey();
    const genSelected = (() => {
      const raw = String(b.contractVersion || "").trim();
      if (raw === "Custom Contract") return raw;
      const fallback = initialKind === "tfp" ? window.ACTIVE_CONTRACTS.tfp : window.ACTIVE_CONTRACTS.commercial;
      if (!raw || raw === "Pending Agreement" || raw === "Not Required") return fallback;
      const r = window.resolveContractArchive(raw);
      return r ? r.version : fallback;
    })();
    const durationOpt = (value, label, on) => `<option value="${esc(value)}"${on ? " selected" : ""}>${label}</option>`;
    // The draft defaults carry a generic "Full Day"; only a duration the
    // booking itself states should pin the select, so a test-shoot draft can
    // open on the half day the cap allows.
    const dur = (bookingId && typeof bookingId === "object") ? String(bookingId.duration || "") : String((existingBooking && existingBooking.duration) || "");
    // Custom call & wrap times, in the same shape the booking page records
    // ("Custom — 11:00 AM to 3:00 PM (4 hours)"), so a booking made on the
    // site and a contract drafted here describe a window the same way.
    const format12 = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };
    const parse12 = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})\s*([AP]M)/i); if (!m) return ""; let h = Number(m[1]) % 12; if (/PM/i.test(m[3])) h += 12; return `${String(h).padStart(2, "0")}:${m[2]}`; };
    const storedCustom = dur.match(/Custom — (\d{1,2}:\d{2} [AP]M) to (\d{1,2}:\d{2} [AP]M)/i);
    const initialStart = storedCustom ? parse12(storedCustom[1]) : "10:30";
    const initialEnd = storedCustom ? parse12(storedCustom[2]) : (initialKind === "tfp" ? "14:30" : "17:30");

    modal.innerHTML = `
      <div class="modal-content pdfgen" style="background: var(--paper); border: 1px solid var(--line); border-radius: 14px; max-width: 760px; width: 100%; max-height: 92vh; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.35); overflow: hidden; color: var(--ink);">
        <div class="pdfgen-head">
          <div>
            <h3>📄 Contract &amp; agreement PDF</h3>
            <div class="pdfgen-hint">For bookings that arrive by DM, email or phone. Print the A4 PDF, send it with the approval message, and the client's reply is the signature.</div>
          </div>
          <button type="button" id="closePdfGenModal" aria-label="Close">✕</button>
        </div>

        <div class="pdfgen-body">
          <section class="pdfgen-card">
            <h4>Client</h4>
            <div class="pdfgen-grid">
              <label class="pdfgen-field">Client name *<input type="text" id="pdf_clientName" value="${esc(b.name || '')}" placeholder="e.g. Rahul Sharma / Model Name" /></label>
              <label class="pdfgen-field">Instagram / handle / website<input type="text" id="pdf_instagram" value="${esc(b.instagram || b.handle || '')}" placeholder="e.g. @handle or website.com" /></label>
              <label class="pdfgen-field">Email<input type="email" id="pdf_email" value="${esc(b.email || '')}" placeholder="client@example.com" /></label>
              <label class="pdfgen-field">Phone<input type="tel" id="pdf_phone" value="${esc(b.phone || '')}" placeholder="+91 98765-43210" /></label>
            </div>
          </section>

          <section class="pdfgen-card">
            <h4>Shoot</h4>
            <div class="pdfgen-grid">
              <label class="pdfgen-field"><span id="pdf_dateLabel">Shoot date / timeline *</span><input type="text" id="pdf_date" value="${esc(dVal)}" placeholder="YYYY-MM-DD or Mid-August" /></label>
              <label class="pdfgen-field">Session<select id="pdf_duration">
                ${durationOpt("Full Day (10:30 AM – 5:30 PM)", "Full Day Shoot (10:30 AM – 5:30 PM · 7 Hours)", dur.includes("Full Day") || (!dur && initialKind !== "tfp"))}
                ${durationOpt("Half Day Morning (10:30 AM – 2:30 PM)", "Half Day Morning (10:30 AM – 2:30 PM · 4 Hours)", dur.includes("Morning") || (!dur && initialKind === "tfp"))}
                ${durationOpt("Half Day Afternoon (1:30 PM – 5:30 PM)", "Half Day Afternoon (1:30 PM – 5:30 PM · 4 Hours)", dur.includes("Afternoon"))}
                ${durationOpt("Flexible / Photographer Choice", "Flexible / Photographer Choice (Photographer Recommends Best Time)", dur.includes("Flexible"))}
                ${durationOpt("Custom Timings (Specify Call & Wrap Time)", "Custom Timings (Specify Call &amp; Wrap Time)", dur.includes("Custom"))}
              </select></label>
            </div>
            <div class="pdfgen-grid" id="pdf_customTimeWrap" style="display: none;">
              <label class="pdfgen-field">Call time<input type="time" id="pdf_timeStart" value="${esc(initialStart)}" /></label>
              <label class="pdfgen-field">Wrap time<input type="time" id="pdf_timeEnd" value="${esc(initialEnd)}" /><span class="pdfgen-hint" id="pdf_customTimeBadge"></span></label>
            </div>
            <label class="pdfgen-check"><input type="checkbox" id="pdf_dateTba" /><span><strong>Date to be decided.</strong> The PDF prints <strong>To be agreed</strong> as the shoot date, the same words the booking page uses, and the date is fixed with the client by email. Anything typed in the date box is printed as their preferred dates. Nothing is held on the calendar.</span></label>
            <div class="pdfgen-field">Venue
              <div class="pdfgen-seg" role="radiogroup" aria-label="Venue">
                <label><input type="radio" name="pdf_venue" value="home" /><span>Home studio</span></label>
                <label><input type="radio" name="pdf_venue" value="commercial" /><span>Commercial studio</span></label>
                <label><input type="radio" name="pdf_venue" value="outdoor" /><span>Outdoor / client venue</span></label>
              </div>
            </div>
            <div class="pdfgen-grid">
              <label class="pdfgen-field">Location address *<input type="text" id="pdf_location" value="${esc(initialLocation || window.studioLabel())}" placeholder="Venue name and address" /></label>
              <label class="pdfgen-field" id="pdf_rentalWrap">Home studio rental (₹)<input type="number" id="pdf_rental" min="0" step="100" inputmode="numeric" /><span class="pdfgen-hint" id="pdf_rentalHint"></span></label>
            </div>
            <label class="pdfgen-check"><input type="checkbox" id="pdf_venueByStudio" ${b.venueByStudio ? 'checked' : ''} /><span><strong>Venue provided by the studio — no rental billed.</strong> Ticked automatically for bookings that came in on an invite code carrying a location; tick it by hand when you are supplying the space for free.</span></label>
            ${existingBooking ? "" : `
            <label class="pdfgen-check"><input type="checkbox" id="pdf_holdDate" checked /><span><strong>\u{1F4C5} Hold this date on the calendar when I print.</strong> It goes in as a <strong>Hold</strong> — the public sees the day as taken, nothing is confirmed — with <strong>Accept</strong> and <strong>Reject</strong> waiting on it in the calendar and roster for when the client replies. Needs the shoot date above to be a plain YYYY-MM-DD.</span></label>`}
          </section>

          <section class="pdfgen-card">
            <h4>Agreement</h4>
            <div class="pdfgen-field">Booking kind
              <div class="pdfgen-seg" role="radiogroup" aria-label="Booking kind">
                <label><input type="radio" name="pdf_kind" value="paid" /><span>Paid shoot</span></label>
                <label><input type="radio" name="pdf_kind" value="tfp" /><span>Test shoot / TFP</span></label>
              </div>
              <span class="pdfgen-hint" id="pdf_kindHint"></span>
            </div>
            <div class="pdfgen-grid">
              <label class="pdfgen-field" id="pdf_packageWrap">Package &amp; deliverables *<select id="pdf_packageSelect">
                ${packages.map((p) => `<option value="${esc(pkgValue(p))}"${initialPkg === p ? " selected" : ""}>₹${Number(p.price).toLocaleString("en-IN")} · ${esc(p.name)}${p.specs ? ` (${esc(p.specs)})` : ""}</option>`).join("")}
                <option value="custom"${!initialPkg ? " selected" : ""}>✏️ Custom package / bespoke deliverables</option>
              </select><span class="pdfgen-hint" id="pdf_deliverablesHint"></span></label>
              <div class="pdfgen-field" id="pdf_tfpPackageWrap">Invite code <span class="pdfgen-hint" style="display:inline;">— sets the deliverables when it has its own</span>
                <select id="pdf_invite" aria-label="Invite code the test shoot was booked with">
                  <option value="">No invite code — your test-shoot default</option>
                  ${inviteCodes.map((c) => `<option value="${esc(c.code)}"${initialInvite === c.code ? " selected" : ""}>${esc(inviteLabel(c))}${c.deliverables ? ` · own deliverables` : ""}</option>`).join("")}
                </select>
                <div class="pdfgen-static" id="pdf_tfpDeliverables">Test shoot / TFP · ${esc(tfpSpecs)}. No shoot fee.</div>
              </div>
              <label class="pdfgen-field">Contract document *<select id="pdf_contractVersion" data-contract-select="1" data-custom="1" data-prev-value="${esc(genSelected)}">${contractVersionOptionsHtml({ selected: genSelected })}</select></label>
              <label class="pdfgen-field" id="pdf_scheduleWrap">Payment milestones<select id="pdf_paymentMilestones">
                ${["5050", "503020", "50301010"].map((k) => `<option value="${k}"${initialSchedule === k ? " selected" : ""}>${esc(PACKAGE_SCHEDULES[k].label)} · ${esc(PACKAGE_SCHEDULES[k].contract.replace(/ \(.*$/, ""))}</option>`).join("")}
              </select></label>
            </div>

            <div class="pdfgen-grid" id="pdf_discountRow">
              <label class="pdfgen-field">Discount<select id="pdf_discount">
                <option value="">None</option>
                ${Object.keys(promoCodes).map((code) => `<option value="${esc(code)}"${initialPromo === code ? " selected" : ""}>${esc(code)} · ${esc(describePromo(promoCodes[code]))}${promoCodes[code].deliverables ? " · own deliverables" : ""}</option>`).join("")}
                <option value="custom"${initialCustomDiscount ? " selected" : ""}>✏️ Custom discount…</option>
              </select></label>
              <div class="pdfgen-field" id="pdf_customDiscountWrap" style="display: none;">Custom discount
                <div style="display: flex; gap: 8px;">
                  <input type="number" id="pdf_discountValue" min="0" inputmode="numeric" placeholder="Amount" value="${initialCustomDiscount ? esc(String(initialCustomDiscount.value)) : ""}" />
                  <select id="pdf_discountType" style="width: auto; flex: 0 0 auto;"><option value="flat">₹ off</option><option value="pct">% off</option></select>
                </div>
                <input type="text" id="pdf_discountReason" placeholder="Reason, printed on the contract — e.g. Returning client" value="${initialCustomDiscount ? esc(initialCustomDiscount.reason) : ""}" />
              </div>
            </div>

            <div id="pdf_customPackage_wrap" class="pdfgen-card" style="background: var(--bone); display: none;">
              <h4>Custom package</h4>
              <div class="pdfgen-grid">
                <label class="pdfgen-field">Package name &amp; price (₹ figure drives the split)<input type="text" id="pdf_customPkgName" value="${esc(initialCustomName)}" placeholder="e.g. ₹15,000 Custom Brand Retainer" /></label>
                <label class="pdfgen-field">Retouched master clicks included<input type="text" id="pdf_customRetouchedCount" value="8 Master Retouched Clicks" placeholder="e.g. 10 Retouched Master Clicks" /></label>
                <label class="pdfgen-field">Unedited gallery download<select id="pdf_customDownloadPermission">
                  <option value="Proofing View Only (Download Restricted to Billed Retouched Clicks)" selected>Proofing view only (download restricted to contracted retouched clicks)</option>
                  <option value="Full Unedited Gallery Download Included">Full unedited high-res gallery download included</option>
                </select></label>
                <label class="pdfgen-field">Revisions<select id="pdf_customRevisions">
                  <option value="1 Round of Minor Revisions (Within 7 Days)" selected>1 round of minor revisions (within 7 days)</option>
                  <option value="2 Rounds of Minor Revisions (Within 14 Days)">2 rounds of minor revisions (within 14 days)</option>
                  <option value="No Revisions Included (Extra Revisions Billed at ₹1,500/image)">No revisions included (billed at ₹1,500/image)</option>
                </select></label>
                <label class="pdfgen-field">Cloud archival window<select id="pdf_customCloudRetention">
                  <option value="3 Months Cloud Retention (Standard Test Shoot / TFP)">3 months (test shoots / TFP)</option>
                  <option value="6 Months Cloud Retention (Standard Paid Commercial Shoot)" selected>6 months (paid commercial shoots)</option>
                  <option value="12 Months Extended Archival (1 Year)">12 months extended archival</option>
                  <option value="1 Month Cloud Retention (30 Days Express)">1 month (30 days)</option>
                  <option value="custom">✏️ Custom expiry / months</option>
                </select></label>
                <label class="pdfgen-field" id="pdf_customCloudRetentionWrap" style="display: none;">Custom retention<input type="text" id="pdf_customCloudRetentionInput" value="2 Months (Expiry: Oct 15, 2026)" placeholder="e.g. 2 Months / Expiry: Oct 15, 2026" /></label>
              </div>
            </div>

            <div class="pdfgen-summary" id="pdf_paySummary" aria-live="polite"></div>
          </section>

          <section class="pdfgen-card">
            <h4>Notes</h4>
            <label class="pdfgen-field">Production notes &amp; call time<textarea id="pdf_notes" rows="2" placeholder="e.g. Call time 9:00 AM, 3 wardrobe changes, client brings own outfits.">${esc(b.notes || '')}</textarea></label>
          </section>
        </div>

        <div class="pdfgen-foot">
          <button type="button" class="admin-cal-btn" id="copyApprovalMsgBtn">📋 Copy approval message</button>
          <div>
            <button type="button" class="admin-cal-btn" id="cancelPdfGenBtn">Cancel</button>
            <button type="button" class="admin-cal-btn primary" id="triggerPrintPdfBtn">🖨️ Print / save as A4 PDF</button>
          </div>
        </div>
      </div>
    `;

    const q = (id) => document.getElementById(id);
    const kindOf = () => (document.querySelector('input[name="pdf_kind"]:checked') || {}).value || "paid";
    const venueOf = () => (document.querySelector('input[name="pdf_venue"]:checked') || {}).value || "home";
    const setRadio = (name, v) => { const r = document.querySelector(`input[name="${name}"][value="${v}"]`); if (r) r.checked = true; };
    setRadio("pdf_kind", initialKind);
    setRadio("pdf_venue", initialVenue);
    const locEl = q("pdf_location");
    if (initialVenue === "home" && (!initialLocation || initialLocation === HOME_STUDIO_NAME || initialLocation === window.studioLabel())) locEl.dataset.auto = "1";
    // The package's own studio fee when it has one (v624), else the standard rate for the kind of shoot.
    const chosenPackage = (kind) => { const sel = q("pdf_packageSelect"); return kind === "tfp" || !sel || sel.value === "custom" ? null : (packages.find((p) => pkgValue(p) === sel.value) || null); };
    const rateFor = (kind) => window.getHomeStudioRateFor(chosenPackage(kind), kind === "tfp");
    let rentalTouched = initialRental !== null;
    q("pdf_rental").value = initialRental !== null ? initialRental : rateFor(initialKind);

    const customMinutes = () => { const [sh, sm] = (q("pdf_timeStart").value || "10:30").split(":").map(Number); const [eh, em] = (q("pdf_timeEnd").value || "17:30").split(":").map(Number); let d = (eh * 60 + em) - (sh * 60 + sm); if (d < 0) d += 24 * 60; return d; };
    const isCustomSession = () => /^Custom/.test(q("pdf_duration").value);
    const sessionLabel = () => isCustomSession()
      ? `Custom — ${format12(q("pdf_timeStart").value || "10:30")} to ${format12(q("pdf_timeEnd").value || "17:30")} (${(customMinutes() / 60).toFixed(1).replace(".0", "")} hours)`
      : q("pdf_duration").value;
    const currentRental = () => (venueOf() === "home" && !q("pdf_venueByStudio").checked) ? Math.max(0, Number(q("pdf_rental").value) || 0) : 0;
    const currentPackagePrice = () => { const sel = q("pdf_packageSelect"); return sel.value === "custom" ? parsePrice(q("pdf_customPkgName").value) : parsePrice(sel.value); };
    /* The deliverables this contract states, by the booking page's rule
       (window.bookingDeliverables): a test shoot's are its invite code's own
       line or the default; a paid shoot's, its package's or the promo code's
       chosen under Discount. Contracts V4.1 say the deliverables are the ones
       stated in the booking, so the PDF has to state them (v590). */
    const pdfDeliverables = () => {
      const plain = (line) => String(line || "").replace(/\s*\((No RAW files delivered|RAW files not included)\)\s*$/i, "").trim();
      if (kindOf() === "tfp") {
        const inv = inviteCodes.find((c) => c.code === q("pdf_invite").value) || null;
        const disc = currentDiscount();
        const d = window.bookingDeliverables({ tfp: true, invite: inv, promo: disc.source === "promo" ? disc.entry : null });
        return { line: plain(d.line) || tfpSpecs, from: d.from };
      }
      const sel = q("pdf_packageSelect");
      if (sel.value === "custom") return { line: "", from: "custom" };
      const disc = currentDiscount();
      const d = window.bookingDeliverables({ tfp: false, promo: disc.source === "promo" ? disc.entry : null, pkg: packages.find((p) => pkgValue(p) === sel.value) || null });
      return { line: d.line, from: d.from };
    };
    const currentPackageLabel = () => {
      if (kindOf() === "tfp") return `Test Shoot / TFP · ${pdfDeliverables().line}`;
      const sel = q("pdf_packageSelect");
      if (sel.value !== "custom") { const dl = pdfDeliverables().line; return dl ? `${sel.value} — ${dl}` : sel.value; }
      const cloud = q("pdf_customCloudRetention").value === "custom" ? q("pdf_customCloudRetentionInput").value.trim() : q("pdf_customCloudRetention").value;
      return `${q("pdf_customPkgName").value.trim()} — ${q("pdf_customRetouchedCount").value.trim()} (${q("pdf_customDownloadPermission").value}; ${q("pdf_customRevisions").value}; ${cloud})`;
    };
    // The discount in play: one of the studio's promo codes (applied exactly
    // as the booking page applies it) or a custom amount with a reason that
    // is printed on the contract.
    const currentDiscount = () => {
      const pick = q("pdf_discount").value;
      if (!pick) return { source: "none" };
      if (pick === "custom") {
        const value = Math.max(0, Number(q("pdf_discountValue").value) || 0);
        const type = q("pdf_discountType").value === "pct" ? "pct" : "flat";
        const reason = q("pdf_discountReason").value.trim();
        if (!value) return { source: "none" };
        return { source: "custom", value: type === "pct" ? Math.min(100, value) : value, type, reason, label: `${reason || "Discount"} · ${type === "pct" ? `${Math.min(100, value)}% off` : `${inr(value)} off`}` };
      }
      const entry = promoCodes[pick];
      if (!entry) return { source: "none" };
      return { source: "promo", code: pick, entry, label: `${pick} · ${describePromo(entry)}` };
    };
    // Same arithmetic as the booking page's quote card, so a contract printed
    // here and a booking made on the site never disagree about the split.
    const computeMoney = () => {
      const kind = kindOf(), listRental = currentRental(), key = q("pdf_paymentMilestones").value, disc = currentDiscount();
      let rental = listRental, rentalOff = 0;
      // rentalOff is a saving, so a code that sets the room above the standard rate raises the rental and saves nothing on it.
      if (disc.source === "promo") { const r = window.applyPromoHomeStudioDiscount(disc.entry, listRental); rentalOff = Math.max(0, r.amount); rental = Math.max(0, listRental - r.amount); }
      if (kind === "tfp") {
        // A collaboration has no package, so a custom discount can only be
        // taken off the rental; a promo code's package part does nothing here.
        if (disc.source === "custom") { rentalOff = Math.min(listRental, disc.type === "pct" ? Math.round(listRental * disc.value / 100) : disc.value); rental = listRental - rentalOff; }
        const label = disc.source === "none" ? "" : (rentalOff > 0 ? disc.label : `${disc.label} (no effect on a test shoot)`);
        return { kind, listRental, rental, rentalOff, price: 0, savings: 0, total: rental, key: "tfp", legs: rental > 0 ? [rental] : [], discountLabel: label, discount: disc };
      }
      const price = currentPackagePrice();
      if (price === null) return { kind, listRental, rental, rentalOff, price: null, savings: 0, total: null, key, legs: [], discountLabel: disc.source === "none" ? "" : disc.label, discount: disc };
      let savings = 0;
      if (disc.source === "promo") {
        const e = disc.entry, base = e.includeAddons ? price + rental : price;
        savings = e.flat ? Number(e.flat) : (e.pct ? Math.round(base * Number(e.pct) / 100) : 0);
        savings = Math.min(savings, base);
      } else if (disc.source === "custom") {
        savings = Math.min(price, disc.type === "pct" ? Math.round(price * disc.value / 100) : disc.value);
      }
      const total = Math.max(0, price + rental - savings);
      const legs = splitPackageMilestones(total - rental, rental, key);
      const label = disc.source === "none" ? "" : ((savings > 0 || rentalOff > 0) ? disc.label : `${disc.label} (no effect)`);
      return { kind, listRental, rental, rentalOff, price, savings, total, key, legs, discountLabel: label, discount: disc };
    };
    const legLabels = (key, rental) => [`Advance retainer${rental > 0 ? " + studio rental" : ""}`].concat(PACKAGE_SCHEDULES[key].quoteSteps.map((s) => s.replace(/^Step \d · /, "")));
    const rentalPhrase = (m) => m.rental > 0
      ? `home studio rental ${inr(m.rental)}${m.rentalOff > 0 ? ` (${inr(m.listRental)} less ${inr(m.rentalOff)})` : ""}`
      : (m.rentalOff > 0 && m.listRental > 0 ? `home studio rental waived (normally ${inr(m.listRental)})` : "");
    const paySummaryText = () => {
      const m = computeMoney(), free = q("pdf_venueByStudio").checked;
      const discNote = m.discountLabel ? ` Discount: ${m.discountLabel}.` : "";
      if (m.kind === "tfp") {
        if (free) return "Payment: nothing is payable — the venue is provided by the studio and a test shoot carries no shoot fee.";
        if (m.rental > 0) return `Payment: no shoot fee. Home studio rental ${inr(m.rental)}${m.rentalOff > 0 ? ` (${inr(m.listRental)} less ${inr(m.rentalOff)})` : ""} is payable in full at least 48 hours before the shoot (non-refundable once paid).${discNote}`;
        if (m.rentalOff > 0 && m.listRental > 0) return `Payment: nothing is payable — no shoot fee on a test shoot, and the home studio rental (normally ${inr(m.listRental)}) is waived.${discNote}`;
        return "Payment: nothing is payable to the studio — no shoot fee on a test shoot.";
      }
      if (m.price === null) return `Payment terms: ${PACKAGE_SCHEDULES[m.key].contract}.`;
      const labels = legLabels(m.key, m.rental).map((l) => l.toLowerCase());
      const rp = rentalPhrase(m);
      return `Payment: total ${inr(m.total)} (package ${inr(m.price)}${m.savings > 0 ? ` less ${inr(m.savings)} discount` : ""}${rp ? ` + ${rp}` : ""}) — ` + m.legs.map((a, i) => `${inr(a)} ${labels[i] || "milestone " + (i + 1)}`).join(" · ") + `.${discNote}`;
    };
    const render = () => {
      const kind = kindOf(), venue = venueOf(), free = q("pdf_venueByStudio").checked;
      q("pdf_packageWrap").style.display = kind === "paid" ? "" : "none";
      q("pdf_tfpPackageWrap").style.display = kind === "tfp" ? "" : "none";
      {
        const dl = pdfDeliverables();
        q("pdf_tfpDeliverables").textContent = `Test shoot / TFP · ${dl.line}${dl.from === "invite" ? " (set on the invite code)" : dl.from === "promo" ? " (set on the promo code under Discount)" : ""}. No shoot fee.`;
        q("pdf_deliverablesHint").textContent = kind === "paid" && dl.line ? `Deliverables on this contract: ${dl.line}${dl.from === "promo" ? " — set by the promo code under Discount" : ""}` : "";
      }
      q("pdf_scheduleWrap").style.display = kind === "paid" ? "" : "none";
      q("pdf_customPackage_wrap").style.display = (kind === "paid" && q("pdf_packageSelect").value === "custom") ? "" : "none";
      q("pdf_customCloudRetentionWrap").style.display = q("pdf_customCloudRetention").value === "custom" ? "" : "none";
      q("pdf_customTimeWrap").style.display = isCustomSession() ? "" : "none";
      if (isCustomSession()) {
        const mins = customMinutes(), hrs = (mins / 60).toFixed(1).replace(".0", "");
        q("pdf_customTimeBadge").textContent = (kind === "tfp" && mins > 5 * 60)
          ? `⚠️ ${hrs} hours — test shoots run to 5 hours at most.`
          : `⏱️ ${hrs} hours · ${format12(q("pdf_timeStart").value || "10:30")} – ${format12(q("pdf_timeEnd").value || "17:30")}`;
      }
      q("pdf_rentalWrap").style.display = (venue === "home" && !free) ? "" : "none";
      q("pdf_rentalHint").textContent = `Studio ${kind === "tfp" ? "rate for test shoots" : (window.packageStudioFee(chosenPackage(kind)) !== null ? "fee for this package" : "rate for paid shoots")}: ${inr(rateFor(kind))}. Change it for a special rate, or use a discount below.`;
      // A test shoot with nothing to pay has nothing to discount.
      q("pdf_discountRow").style.display = (kind === "paid" || (venue === "home" && !free)) ? "" : "none";
      q("pdf_customDiscountWrap").style.display = q("pdf_discount").value === "custom" ? "" : "none";
      q("pdf_kindHint").textContent = kind === "tfp"
        ? "No shoot fee. The test shoot release is selected and the only amount is the home studio rental, if any."
        : "Package rate plus any home studio rental, split on the studio's milestone schedule.";
      const m = computeMoney(), box = q("pdf_paySummary");
      const discLine = m.discountLabel ? `<div>Discount: <strong>${esc(m.discountLabel)}</strong></div>` : "";
      if (kind === "tfp") {
        box.innerHTML = free
          ? `<div><strong>Nothing payable.</strong> Venue provided by the studio; a test shoot carries no shoot fee.</div>`
          : m.rental > 0
            ? `<div class="pdfgen-total">${inr(m.rental)}</div><div>Home studio rental${m.rentalOff > 0 ? ` (${inr(m.listRental)} less ${inr(m.rentalOff)})` : ""}, <strong>payable in full at least 48 hours before the shoot</strong> and non-refundable once paid. No shoot fee.</div>${discLine}`
            : (m.rentalOff > 0 && m.listRental > 0)
              ? `<div><strong>Nothing payable.</strong> No shoot fee, and the home studio rental (normally ${inr(m.listRental)}) is waived.</div>${discLine}`
              : venue === "commercial"
                ? `<div><strong>No shoot fee.</strong> Studio rental, if any, is quoted separately in advance and payable before shoot day.</div>`
                : `<div><strong>Nothing payable.</strong> No shoot fee on a test shoot, and no studio rental at this venue.</div>`;
      } else if (m.price === null) {
        box.innerHTML = `<div><strong>No ₹ amount in the package name</strong>, so the split cannot be shown. Terms: ${esc(PACKAGE_SCHEDULES[m.key].contract)}.</div>`;
      } else {
        const labels = legLabels(m.key, m.rental), rp = rentalPhrase(m);
        box.innerHTML = `<div class="pdfgen-total">${inr(m.total)}</div>` +
          `<div>Package ${inr(m.price)}${m.savings > 0 ? ` − ${inr(m.savings)} discount` : ""}${rp ? ` + ${rp}${m.rental > 0 ? " (paid in full with the advance)" : ""}` : ""} · ${esc(PACKAGE_SCHEDULES[m.key].label)}</div>` + discLine +
          `<div class="pdfgen-legs">${m.legs.map((a, i) => `<div class="pdfgen-leg"><b>${esc(labels[i] || "Milestone " + (i + 1))}</b><strong>${inr(a)}</strong></div>`).join("")}</div>`;
      }
    };
    const onKindChange = () => {
      const kind = kindOf(), ver = q("pdf_contractVersion");
      // The document follows the kind unless the operator has gone custom.
      if (ver && ver.value !== "Custom Contract") {
        const target = kind === "tfp" ? window.ACTIVE_CONTRACTS.tfp : window.ACTIVE_CONTRACTS.commercial;
        if (!Array.from(ver.options).some((o) => o.value === target)) ver.innerHTML = contractVersionOptionsHtml({ selected: target });
        ver.value = target;
        ver.dataset.prevValue = target;
      }
      if (!rentalTouched) q("pdf_rental").value = rateFor(kind);
      const durSel = q("pdf_duration");
      if (kind === "tfp" && durSel && /^Full Day/.test(durSel.value)) durSel.value = "Half Day Morning (10:30 AM – 2:30 PM)";
      if (kind === "tfp" && isCustomSession() && customMinutes() > 5 * 60) { q("pdf_timeStart").value = "10:30"; q("pdf_timeEnd").value = "14:30"; }
      render();
    };
    const onVenueChange = () => {
      const v = venueOf();
      if (v === "home") {
        if (!locEl.value.trim() || locEl.dataset.auto === "1") { locEl.value = window.studioLabel(); locEl.dataset.auto = "1"; }
      } else if (locEl.dataset.auto === "1" || /home studio/i.test(locEl.value)) {
        locEl.value = ""; locEl.dataset.auto = "";
      }
      locEl.placeholder = v === "home" ? window.studioLabel() : (v === "commercial" ? "Studio name and address" : "Venue or area");
      render();
    };
    document.querySelectorAll('input[name="pdf_kind"]').forEach((r) => r.addEventListener("change", onKindChange));
    document.querySelectorAll('input[name="pdf_venue"]').forEach((r) => r.addEventListener("change", onVenueChange));
    locEl.addEventListener("input", () => { locEl.dataset.auto = ""; });
    q("pdf_rental").addEventListener("input", () => { rentalTouched = true; render(); });
    // A package with its own studio fee brings it in (v624), unless the studio has typed a rental itself.
    q("pdf_packageSelect")?.addEventListener("change", () => { if (!rentalTouched && kindOf() === "paid") q("pdf_rental").value = rateFor("paid"); render(); });
    ["pdf_venueByStudio", "pdf_packageSelect", "pdf_paymentMilestones", "pdf_customCloudRetention", "pdf_discount", "pdf_discountType", "pdf_duration", "pdf_invite"].forEach((id) => q(id)?.addEventListener("change", render));
    ["pdf_customPkgName", "pdf_customRetouchedCount", "pdf_customCloudRetentionInput", "pdf_discountValue", "pdf_discountReason", "pdf_timeStart", "pdf_timeEnd"].forEach((id) => q(id)?.addEventListener("input", render));
    render();

    /* "Date to be decided": ticked, the PDF prints "To be agreed" — the words the
       booking page records and contracts V4.3 refer to — and whatever is typed in
       the date box becomes the client's preferred dates. A date still to be fixed
       cannot be held on the calendar, so the hold tick is switched off with it. */
    const dateEl = q("pdf_date"), tbaEl = q("pdf_dateTba"), holdEl = q("pdf_holdDate");
    let dateBeforeTba = dateEl.value, holdBeforeTba = holdEl ? holdEl.checked : false;
    const shootDateText = () => {
      const typed = dateEl.value.trim();
      return !tbaEl.checked ? typed : (typed ? `To be agreed (preferred: ${typed})` : "To be agreed");
    };
    tbaEl.addEventListener("change", () => {
      const on = tbaEl.checked;
      q("pdf_dateLabel").textContent = on ? "Dates you would like (optional)" : "Shoot date / timeline *";
      dateEl.placeholder = on ? "e.g. Mid-December, weekdays only" : "YYYY-MM-DD or Mid-August";
      if (on) {
        dateBeforeTba = dateEl.value;
        if (dateEl.value.trim() === dVal) dateEl.value = "";
      } else if (!dateEl.value.trim()) {
        dateEl.value = dateBeforeTba;
      }
      if (holdEl) {
        if (on) holdBeforeTba = holdEl.checked;
        holdEl.checked = on ? false : holdBeforeTba;
        holdEl.disabled = on;
      }
    });

    $("#closePdfGenModal")?.addEventListener("click", () => modal.style.display = "none");
    $("#cancelPdfGenBtn")?.addEventListener("click", () => modal.style.display = "none");

    $("#copyApprovalMsgBtn")?.addEventListener("click", () => {
      const name = $("#pdf_clientName").value.trim() || "Client";
      const date = tbaEl.checked ? "a date to be agreed" : ($("#pdf_date").value.trim() || "scheduled date");
      const ver = $("#pdf_contractVersion").value;
      const docName = kindOf() === "tfp" ? "Test Shoot Agreement & Model Release" : "Studio Booking Contract & Production Agreement";
      const msg = `Hi ${name}! Please find attached your ${docName} for ${date}.\n\n${paySummaryText()}\n\nPlease review the PDF document and reply to this email / DM with: "I approve and agree to Studio Contract Terms ${ver} for ${date}" to confirm your session.\n\nStudio Operations · nerdyphotographer.in`;
      navigator.clipboard.writeText(msg).then(() => {
        toast("📋 Approval message copied to clipboard! Paste it into IG DM or Gmail when sending the PDF.");
      }).catch(() => {
        toast("Copy failed, please copy manually.");
      });
    });

    $("#triggerPrintPdfBtn")?.addEventListener("click", () => {
      const kind = kindOf(), m = computeMoney(), pkgLabel = currentPackageLabel();
      // Hold the date before printing: printContractPdf hands the browser off
      // to a print window, and anything queued after that is easy to miss.
      if (!tbaEl.checked && $("#pdf_holdDate")?.checked) {
        createHoldFromContract({
          date: $("#pdf_date").value.trim(),
          clientName: $("#pdf_clientName").value.trim(),
          email: $("#pdf_email").value.trim(),
          phone: $("#pdf_phone").value.trim(),
          type: kind === "tfp" ? "Selective Collaboration (TFP)" : ((b.type && !/test|tfp/i.test(b.type)) ? b.type : "Client Shoot"),
          duration: sessionLabel(),
          location: $("#pdf_location").value.trim(),
          venueByStudio: !!$("#pdf_venueByStudio")?.checked,
          notes: $("#pdf_notes").value.trim(),
          budget: kind === "tfp" ? "Collab / TFP (No Budget)" : pkgLabel,
          homeStudioFee: m.rental,
          finalPayable: m.total === null ? 0 : m.total,
          promoMeta: (m.savings > 0 || m.rentalOff > 0) ? { code: m.discount.source === "promo" ? m.discount.code : "CUSTOM", tag: m.discountLabel, savings: m.savings + m.rentalOff } : null,
          financials: m.total === null ? null : { basePrice: m.price, homeStudioFee: m.rental, homeStudioListPrice: m.listRental, savings: m.savings, finalPayable: m.total, advanceRetainer: m.legs[0] || 0, wrapBalance: Math.max(0, m.total - (m.legs[0] || 0)), scheduleKey: m.key },
          contractVersion: $("#pdf_contractVersion").value
        });
      }
      window.printContractPdf({
        clientName: $("#pdf_clientName").value.trim(),
        instagram: $("#pdf_instagram").value.trim(),
        email: $("#pdf_email").value.trim(),
        phone: $("#pdf_phone").value.trim(),
        date: shootDateText(),
        dateToBeAgreed: tbaEl.checked,
        duration: sessionLabel(),
        location: $("#pdf_location").value.trim(),
        studioProvidedByPhotographer: !!$("#pdf_venueByStudio")?.checked,
        contractVersion: $("#pdf_contractVersion").value,
        package: pkgLabel,
        tfpSpecs: kind === "tfp" ? pdfDeliverables().line : tfpSpecs,
        paymentMilestones: kind === "tfp" ? "tfp" : $("#pdf_paymentMilestones").value,
        homeStudioFee: m.rental,
        homeStudioListPrice: m.listRental,
        rentalDiscountAmount: m.rentalOff,
        packagePrice: m.price,
        discountAmount: m.savings,
        discountLabel: m.discountLabel,
        notes: $("#pdf_notes").value.trim(),
        sigDataUrl: b.sigDataUrl || "",
        agreementMethod: b.agreementMethod || "",
        agreedContract: b.agreedContract || ""
      });
    });
  };

  window.printContractPdf = function(data) {
    const cVer = data.contractVersion || "";
    const archiveObj = String(cVer).trim() === "Custom Contract"
      ? {
          version: "Custom Contract",
          title: "Custom Client Contract / Master Services Agreement (MSA)",
          fullText: `1. MASTER SERVICES AGREEMENT (MSA) SCOPE\nThis production session is executed under the Client / Brand Provided Master Services Agreement (MSA) or custom contract agreed upon between the Studio and the Client.\n\n2. PRODUCTION BRIEF & DELIVERABLE SPECIFICATIONS\nSpecific shoot dates, locations, deliverable asset counts, retouched image limits, and payment milestone terms are governed by the Production Brief summary table above.\n\n3. UNAUTHORIZED CAMERA OPERATION & DATA PROTECTION\nAll studio camera bodies, memory cards, tethering systems, and raw captures remain confidential studio property. Participants are strictly prohibited from handling equipment or deleting media from studio cards.`
        }
      : window.resolveContractArchive(cVer);
    const contractText = archiveObj ? archiveObj.fullText : "";
    // Read off the document that was actually resolved rather than the raw
    // string, so a booking stored as "TFP-LIABILITY-RELEASE-V3.4" still prints
    // with test-shoot milestones instead of a paid client's 50/50 split.
    const isTfp = (data.paymentMilestones === "tfp" || /-TFP$/.test(String(archiveObj && archiveObj.version || "")));
    // Studio clause: photographer-provided (locked invite) vs rental at actuals
    // (client pays). This used to fall back to `window._lockedLocationFromInvite`,
    // which is set by the PUBLIC booking form and then persists for the whole
    // session — so opening /book, typing a venue-carrying code, and later
    // generating a PDF for an unrelated booking produced a contract promising a
    // free venue (at that other address) for a shoot nobody agreed it for.
    // The flag now comes from the booking record being printed, or the operator.
    const studioByPhotographer = !!data.studioProvidedByPhotographer;
    const studioLocation = data.location || "";
    // A home-studio booking carries the residence rider wherever the venue is
    // described, so the printed contract says the same as the screen the client
    // signed on rather than only the money half of it.
    const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
    // The home studio rental the generator (or the booking record) carries.
    // The printed contract used to know only "venue provided" or "quoted
    // separately", so a test shoot at the home studio printed without the
    // one amount the talent actually owes.
    const rentalFee = Math.max(0, Number(data.homeStudioFee) || 0);
    const rentalList = Math.max(rentalFee, Number(data.homeStudioListPrice) || 0);
    const rentalOff = Math.max(0, Number(data.rentalDiscountAmount) || 0);
    const rentalWaived = rentalFee === 0 && rentalOff > 0 && rentalList > 0;
    const discountAmt = Math.max(0, Number(data.discountAmount) || 0);
    const discountLabel = String(data.discountLabel || "").trim();
    const discountNote = discountLabel ? ` (${esc(discountLabel)})` : "";
    const tfpSpecs = String(data.tfpSpecs || (typeof getAdminTfpPackage === "function" && getAdminTfpPackage().specs) || "Full proof gallery + 8 retouched photos").replace(/\s*\((No RAW files delivered|RAW files not included)\)\s*$/i, "");
    const tfpPaymentHtml = studioByPhotographer
      ? `No shoot fee applies to this collaboration. The venue is provided by the Studio — <strong>nothing is payable</strong> for this session.`
      : rentalFee > 0
        ? window.studioText(`No shoot fee applies to this collaboration. A fixed home studio rental of <strong>${inr(rentalFee)}</strong>${rentalOff > 0 ? ` (${inr(rentalList)} less a ${inr(rentalOff)} discount${discountNote})` : ""} applies for use of the photographer's home studio in ${esc(HOME_STUDIO_AREA)}, <strong>payable in full at least 48 hours before the shoot day</strong> to reserve the space, and non-refundable once paid. No other fee is payable to the Studio.`)
        : rentalWaived
          ? `No shoot fee applies to this collaboration. The home studio rental (normally ${inr(rentalList)}) is waived${discountNote} — <strong>nothing is payable</strong> for this session.`
          : `No shoot fee applies to this collaboration. Any dedicated studio rental is quoted separately in advance and payable in full before shoot day; otherwise nothing is payable to the Studio.`;
    const paidSchedule = PACKAGE_SCHEDULES[data.paymentMilestones] || PACKAGE_SCHEDULES["5050"];
    const paidScheduleKey = PACKAGE_SCHEDULES[data.paymentMilestones] ? data.paymentMilestones : "5050";
    const pkgPrice = Number(data.packagePrice) || 0;
    const paidAmountsHtml = pkgPrice > 0
      ? (() => {
          const net = Math.max(0, pkgPrice - discountAmt);
          const legs = splitPackageMilestones(net, rentalFee, paidScheduleKey);
          const labels = [`Advance retainer${rentalFee > 0 ? " (incl. studio rental)" : ""}`].concat(paidSchedule.quoteSteps.map((s) => s.replace(/^Step \d · /, "")));
          const rentalPart = rentalFee > 0
            ? ` + home studio rental ${inr(rentalFee)}${rentalOff > 0 ? ` (${inr(rentalList)} less ${inr(rentalOff)})` : ""}`
            : (rentalWaived ? ` + home studio rental waived (normally ${inr(rentalList)})` : "");
          return `<br/><strong>💰 Amounts:</strong> Package ${inr(pkgPrice)}${discountAmt > 0 ? ` − discount ${inr(discountAmt)}${discountNote} = ${inr(net)}` : ""}${rentalPart} = <strong>${inr(net + rentalFee)}</strong> · ` + legs.map((a, i) => `${esc(labels[i] || "Milestone " + (i + 1))} ${inr(a)}`).join(" · ");
        })()
      : "";
    const homeStudioRiderHtml = ((studioByPhotographer || rentalFee > 0 || rentalWaived) && window.isStudioVenue(studioLocation))
      ? window.studioText(` Attendance is limited to a maximum of 3 people in total — the photographer, the Participant, and any crew they bring (hair &amp; make-up, stylist, assistants or guests all count towards this limit); the session runs within booked daylight hours and concludes by <strong>7:00 PM</strong>; the full address is shared on booking confirmation; guests may not attend unaccompanied.`)
      : ``;
    const studioClauseTfp = studioByPhotographer
      ? `Studio venue for this session is provided by the photographer${studioLocation ? ` at <strong>${esc(studioLocation)}</strong>` : ""} at no additional rental charge to the talent.${homeStudioRiderHtml}`
      : rentalFee > 0
        ? window.studioText(`This session takes place at the photographer's home studio${studioLocation ? ` at <strong>${esc(studioLocation)}</strong>` : ` in ${esc(HOME_STUDIO_AREA)}`}; the fixed home studio rental under Payment is the only venue charge.${homeStudioRiderHtml}`)
        : rentalWaived
          ? window.studioText(`This session takes place at the photographer's home studio${studioLocation ? ` at <strong>${esc(studioLocation)}</strong>` : ` in ${esc(HOME_STUDIO_AREA)}`}; the rental is waived (see Payment).${homeStudioRiderHtml}`)
          : `If a dedicated indoor studio venue/space is required, applicable venue rental fees are quoted separately in advance.`;

    const innerHtml = `
      <div style="font-family: 'Inter', system-ui, -apple-system, sans-serif; color: #111; padding: 20px; max-width: 800px; margin: 0 auto; background: #fff; line-height: 1.5;">
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 14px; margin-bottom: 18px;">
          <div>
            <div style="font-family: 'Archivo', sans-serif; font-size: 22px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #000;">NERDYPHOTOGRAPHER.IN</div>
            <div style="font-size: 11px; color: #555; text-transform: uppercase; letter-spacing: 0.1em; margin-top: 2px;">Fashion, Fitness &amp; Commercial Photography Studio</div>
            <div style="font-size: 11px; color: #555; margin-top: 2px;">Web: www.nerdyphotographer.in · Email: ${window.STUDIO_CONFIG?.email || "prateeksaxenaphotography@gmail.com"}</div>
          </div>
          <div style="text-align: right;">
            <div style="font-family: monospace; font-size: 11px; font-weight: 700; background: #f0f0f0; border: 1px solid #ccc; padding: 4px 10px; border-radius: 4px;">REF: NP-CONTRACT-${esc(cVer)}-${esc(data.dateToBeAgreed ? 'TBA' : (data.date || 'BLANK'))}</div>
            <div style="font-size: 10px; color: #666; margin-top: 4px;">Issued: ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
          </div>
        </div>

        <h2 style="font-family: 'Archivo', sans-serif; font-size: 17px; font-weight: 800; text-transform: uppercase; margin: 0 0 14px; text-align: center; letter-spacing: 0.05em;">
          ${isTfp ? 'Time-For-Print (TFP) Production &amp; Model Release Agreement' : 'Studio Shoot Booking Contract &amp; Production Agreement'}
        </h2>

        <!-- Production Brief Table with Blank Pen-Fill Line Support -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; border: 1px solid #ddd;">
          <tbody>
            <tr style="background: #f9f9f9;">
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd; width: 25%;">Client / Participant:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd; width: 25%;">${data.clientName ? esc(data.clientName) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 90%; height: 14px;">&nbsp;</span>'}</td>
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd; width: 25%;">Instagram / Contact:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd; width: 25%;">${(data.instagram || data.email) ? esc(data.instagram || data.email) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 90%; height: 14px;">&nbsp;</span>'}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd;">Scheduled Date:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd;">${data.date ? esc(data.date) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 90%; height: 14px;">&nbsp;</span>'}</td>
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd;">Session Duration:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd;">${data.duration ? esc(data.duration) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 90%; height: 14px;">&nbsp;</span>'}</td>
            </tr>
            <tr style="background: #f9f9f9;">
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd;">Shoot Location:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd;" colspan="3">${data.location ? esc(data.location) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 95%; height: 14px;">&nbsp;</span>'}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd;">Package &amp; Deliverables:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd;" colspan="3">${data.package ? esc(data.package) : '<span style="border-bottom: 1.5px solid #000; display: inline-block; width: 95%; height: 14px;">&nbsp;</span>'}</td>
            </tr>
            <tr style="background: #f9f9f9;">
              <td style="padding: 8px 12px; font-weight: 700; border: 1px solid #ddd;">Production Notes:</td>
              <td style="padding: 8px 12px; border: 1px solid #ddd;" colspan="3">${data.notes ? esc(data.notes) : '<span style="border-bottom: 1.5px dashed #999; display: block; width: 98%; height: 16px;">&nbsp;</span>'}</td>
            </tr>
          </tbody>
        </table>

        <!-- Payment & Rental Policy Box -->
        <div style="background: #fafafa; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 14px; margin-bottom: 18px; font-size: 11px; line-height: 1.4;">
          ${isTfp ? `
            <strong>📸 TFP Test Shoot Terms:</strong> This session is structured for mutual portfolio growth. Deliverables include ${esc(tfpSpecs)}. RAW format files are strictly confidential studio property and are excluded. ${studioClauseTfp}<br/>
            <strong>💳 Payment:</strong> ${tfpPaymentHtml}
          ` : `
            <strong>💳 Payment Milestones:</strong> ${paidSchedule.pdf}${paidAmountsHtml}<br/>
            <strong>🏢 Studio Venue Rental Policy:</strong> ${studioByPhotographer
              ? `The venue for this session${studioLocation ? ` (<strong>${esc(studioLocation)}</strong>)` : ''} is arranged and paid for by the Studio — <strong>no venue rental is billed to the client</strong>.${homeStudioRiderHtml}`
              : rentalFee > 0
                ? window.studioText(`This session takes place at the Studio's home studio in ${esc(HOME_STUDIO_AREA)}. A fixed home studio rental of <strong>${inr(rentalFee)}</strong>${rentalOff > 0 ? ` (${inr(rentalList)} less a ${inr(rentalOff)} discount${discountNote})` : ""} applies, is itemised above and is payable in full together with the advance retainer; nothing further is charged for the venue.${homeStudioRiderHtml}`)
                : rentalWaived
                  ? window.studioText(`This session takes place at the Studio's home studio in ${esc(HOME_STUDIO_AREA)}. The home studio rental (normally ${inr(rentalList)}) is waived${discountNote}; nothing is charged for the venue.${homeStudioRiderHtml}`)
                  : `Dedicated indoor studio venue rentals are <strong>quoted separately in advance</strong>, or the client may directly book their preferred studio space for the session.`}
          `}
        </div>

        <!-- Contract Terms Text -->
        <div style="margin-bottom: 20px;">
          <h3 style="font-family: 'Archivo', sans-serif; font-size: 13px; font-weight: 800; text-transform: uppercase; border-bottom: 1px solid #111; padding-bottom: 4px; margin: 0 0 8px;">
            Terms &amp; Conditions (Contract Version ${esc(cVer)})
          </h3>
          <div style="font-size: 10px; line-height: 1.5; color: #222; text-align: justify; white-space: pre-wrap;">${esc(contractText)}</div>
        </div>

        <!-- Digital & Physical Pen Signature Acceptance Block -->
        <div style="border: 2px dashed #111; border-radius: 8px; padding: 12px; background: #fff; page-break-inside: avoid;">
          <div style="font-family: 'Archivo', sans-serif; font-size: 12px; font-weight: 800; text-transform: uppercase; color: #000; margin-bottom: 4px; text-align: center;">
            ✍️ Digital Approval Code OR Physical Pen Signature
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 8px; font-size: 10px; align-items: start;">
            <div>
              <strong>Method A — Digital Approval (DM / Email):</strong><br/>
              Reply to <strong>${window.STUDIO_CONFIG?.email || "prateeksaxenaphotography@gmail.com"}</strong> or DM <strong>@nerdyphotographer.in</strong>:<br/>
              <div style="font-family: monospace; font-size: 9px; font-weight: 700; background: #f4f4f4; border: 1px solid #ccc; padding: 5px; border-radius: 4px; margin-top: 4px;">"I approve Studio Contract Terms ${esc(cVer)}"</div>
            </div>
            <div style="border-left: 1px solid #ddd; padding-left: 12px;">
              ${isSigImage(data.sigDataUrl) ? `
                <strong>Client Digital Signature (Drawn at Booking):</strong><br/>
                <img src="${data.sigDataUrl}" style="max-width: 200px; max-height: 56px; display: block; margin-top: 8px; border-bottom: 1.5px solid #000;" alt="Client Signature" />
                <div style="margin-top: 4px; font-size: 9px; color: #444;">${esc(data.clientName || "")} · Agreed ${new Date().toLocaleDateString("en-IN")} · ${esc(data.agreedContract || cVer)}</div>
              ` : data.agreementMethod === "checkbox" ? `
                <strong>Digital Acceptance (Checkbox Confirmation):</strong><br/>
                <div style="margin-top: 8px;">${esc(data.clientName || "")} confirmed acceptance of the Studio Terms &amp; Conditions (V3.3) and Model Release by ticking the agreement box on the booking form.</div>
                <div style="margin-top: 4px; font-size: 9px; color: #444;">Recorded electronically at the time of booking \u00b7 no handwritten signature was requested.</div>
              ` : `
                <strong>Method B — Physical Pen Signature:</strong><br/>
                <div style="margin-top: 10px;">Client Sign: <span style="border-bottom: 1.5px solid #000; display: inline-block; width: 130px; height: 12px;">&nbsp;</span></div>
                <div style="margin-top: 6px;">Date: <span style="border-bottom: 1.5px solid #000; display: inline-block; width: 130px; height: 12px;">&nbsp;</span></div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;

    // Create isolated printing iframe
    let printIframe = document.getElementById("wpsPrintIframe");
    if (printIframe) printIframe.remove();

    printIframe = document.createElement("iframe");
    printIframe.id = "wpsPrintIframe";
    printIframe.style.cssText = "position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; opacity: 0; pointer-events: none;";
    document.body.appendChild(printIframe);

    const doc = printIframe.contentWindow.document;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>nerdyphotographer.in contract ${cVer}</title>
        <meta name="color-scheme" content="light">
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
        <style>
          :root { color-scheme: light !important; }
          @page { size: A4 portrait; margin: 12mm 15mm; }
          @media print {
            :root, html, body {
              color-scheme: light !important;
              background-color: #ffffff !important;
              background: #ffffff !important;
              color: #000000 !important;
            }
          }
          html, body {
            color-scheme: light !important;
            font-family: 'Inter', system-ui, -apple-system, sans-serif;
            color: #111111 !important;
            margin: 0;
            padding: 0;
            background-color: #ffffff !important;
            background: #ffffff !important;
            line-height: 1.5;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          * {
            color-scheme: light !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          h1, h2, h3, h4 { font-family: 'Archivo', sans-serif; color: #000000 !important; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; border: 1px solid #dddddd; background: #ffffff !important; color: #111111 !important; }
          td, th { padding: 8px 12px; border: 1px solid #dddddd; color: #111111 !important; }
        </style>
      </head>
      <body>
        ${innerHtml}
      </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      printIframe.contentWindow.focus();
      printIframe.contentWindow.print();
      setTimeout(() => {
        if (printIframe && printIframe.parentNode) {
          printIframe.parentNode.removeChild(printIframe);
        }
      }, 3000);
    }, 400);
  };

  window.openContractArchiveModal = function(ver) {
      const contract = window.WPS_CONTRACT_ARCHIVE[ver] || window.WPS_CONTRACT_ARCHIVE["V3.2"];
      let modal = document.getElementById("contractArchiveModal");
      if (!modal) {
        modal = document.createElement("div");
        modal.id = "contractArchiveModal";
        modal.className = "modal-overlay";
        modal.style.cssText = "position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.6); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 20px;";
        document.body.appendChild(modal);
      }

      modal.innerHTML = `
        <div class="modal-content" style="background: var(--paper); border: 1px solid var(--line); border-radius: 14px; max-width: 720px; width: 100%; max-height: 85vh; display: flex; flex-direction: column; box-shadow: var(--shadow); overflow: hidden; animation: modalFadeIn 0.3s ease;">
          <div style="padding: 20px 24px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; background: var(--bone);">
            <div>
              <h3 style="margin: 0; font-family: 'Archivo', sans-serif; font-size: var(--font-md); font-weight: 700; color: var(--ink);">${esc(contract.title)}</h3>
              <div style="font-size: var(--font-xs); color: var(--ink-soft); margin-top: 2px; font-family: var(--mono-font);">Effective: <strong>${esc(contract.effectiveDate)}</strong> · Status: <span style="color: var(--accent-text); font-weight:700;">${esc(contract.status)}</span></div>
            </div>
            <button type="button" onclick="document.getElementById('contractArchiveModal').style.display='none'" style="background:none; border:none; font-size: var(--font-md); color: var(--ink-soft); cursor:pointer;">✕</button>
          </div>
          <div style="padding: 24px; overflow-y: auto; font-size: var(--font-sm); line-height: 1.6; color: var(--ink); text-align: left;">
            <div style="background: var(--bone); border: 1px solid var(--line); padding: 12px 16px; border-radius: 8px; font-size: var(--font-xs); margin-bottom: 20px; color: var(--ink);">
              <strong>Vault Archive Summary:</strong> ${esc(contract.summary)}
            </div>
            <pre style="white-space: pre-wrap; font-family: inherit; font-size: var(--font-sm); line-height: 1.6; margin: 0; color: var(--ink);">${esc(contract.fullText)}</pre>
          </div>
          <div style="padding: 16px 24px; border-top: 1px solid var(--line); background: var(--bone); display: flex; justify-content: space-between; align-items: center;">
            <button type="button" class="admin-cal-btn" onclick="document.getElementById('contractArchiveModal').style.display='none'; window.openPdfContractGenerator('', '', '${esc(contract.version)}');" style="border-color: var(--accent-text); color: var(--accent-text); font-weight: 700;">🖨️ Print PDF of ${esc(contract.version)}</button>
            <button type="button" class="admin-cal-btn primary" onclick="document.getElementById('contractArchiveModal').style.display='none'">Close Vault Viewer</button>
          </div>
        </div>
      `;
      modal.style.display = "flex";
    };


  /* ---- which codes are live ----
     The studio, Sep 29 2026: "can we have indicator on codes in admin panel
     showing which are live and which are not, which are there only in local
     — its being confusing". A code lives on this computer until it is
     published, and the only sign was one NOT LIVE YET line for the whole
     panel, so a code that never went out looked exactly like one that had
     (that morning a new code sat unsent through three publishes). Each card
     now says what the live site holds for it, read from the site's own
     data.js — what a client's booking form gets — not from the copy this
     page loaded. Codes the site has and this computer does not are shown
     too: Save & push live from here would take them off the site. */
  const codeLive = { at: 0, busy: false, failed: false, promo: null, invite: null, stale: null, timer: 0 };
  const lowFp = (s) => String(s || "").toLowerCase();
  // The same value whatever order its keys were written in.
  const sameJson = (v) => JSON.stringify(v, (k, val) => (val && typeof val === "object" && !Array.isArray(val))
    ? Object.keys(val).sort().reduce((o, key) => { o[key] = val[key]; return o; }, {}) : val);
  // { fingerprint: { json, value } } for the promo map or the invite list.
  const codeIndex = (kind, src) => {
    const out = {};
    if (kind === "promo") {
      Object.entries(src && typeof src === "object" && !Array.isArray(src) ? src : {})
        .forEach(([k, v]) => { out[lowFp(k)] = { json: sameJson(v), value: v }; });
    } else {
      (Array.isArray(src) ? src : []).forEach((c) => {
        if (c && typeof c === "object" && c.code) out[lowFp(c.code)] = { json: sameJson({ ...c, code: lowFp(c.code) }), value: c };
      });
    }
    return out;
  };
  // This computer's codes as a publish would send them.
  const codesHere = (kind) => kind === "promo"
    ? codeIndex("promo", Object.fromEntries(Object.entries(window.getAdminPromoCodes() || {}).map(([k, v]) => window.publishedPromoEntry(k, v))))
    : codeIndex("invite", (window.getAdminInviteCodes() || []).map(window.publishedInviteEntry));
  // What the last publish from here sent, for 20 minutes: long enough for the
  // site to rebuild, short enough that one which never landed stops being
  // called "going live".
  const codesPushed = () => {
    try {
      const p = JSON.parse(localStorage.getItem("wps_codes_pushed") || "null");
      return p && Date.now() - (Number(p.at) || 0) < 20 * 60000 ? p : null;
    } catch (e) { return null; }
  };
  function codeLiveState(kind, fp, json) {
    const live = codeLive[kind];
    if (!live) return codeLive.failed ? "unknown" : "checking";
    if (live[fp] && live[fp].json === json) return "live";
    const sent = codesPushed();
    const sentHere = sent ? codeIndex(kind, sent[kind])[fp] : null;
    if (sentHere && sentHere.json === json) return "going";
    return live[fp] ? "changed" : "new";
  }
  const LIVE_LOOK = {
    live: ["✓ LIVE", "rgba(5,150,105,0.12)", "#059669", "Clients can use this code on the booking page now."],
    going: ["⏳ GOING LIVE", "rgba(37,99,235,0.12)", "#2563eb", "Published — the site is rebuilding. Clients can use it in about 2 minutes, and this turns to LIVE by itself."],
    new: ["ONLY ON THIS COMPUTER — NOT LIVE", "rgba(217,119,6,0.14)", "#d97706", "Clients who type this code are told it is not recognised. Press Publish now to publish it."],
    changed: ["EDITED HERE — NOT LIVE YET", "rgba(217,119,6,0.14)", "#d97706", "Clients still get the version on the site. Press Publish now to publish this one."],
    checking: ["Checking the site…", "rgba(120,120,120,0.14)", "var(--ink-soft)", "Looking at what the live site holds for this code."]
  };
  const LIVE_NOTES = {
    new: "Clients can't use this code yet — press Publish now.",
    changed: "Clients still get the old version — press Publish now to send this one."
  };
  const livePill = (state) => {
    const look = LIVE_LOOK[state];
    return look ? `<span data-live-state="${state}" class="cx-live is-${state}" title="${esc(look[3])}">${look[0]}</span>` : "";
  };
  const clockNow = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  function paintCodeLive() {
    const removed = window.codesRemovedHere();
    ["promo", "invite"].forEach((kind) => {
      const here = codesHere(kind);
      const counts = { live: 0, going: 0, new: 0, changed: 0 };
      Object.entries(here).forEach(([fp, { json }]) => {
        const st = codeLiveState(kind, fp, json);
        if (st in counts) counts[st]++;
        document.querySelectorAll(`.code-live-slot[data-kind="${kind}"][data-fp="${fp}"]`).forEach((el) => { el.innerHTML = livePill(st); });
        document.querySelectorAll(`.code-live-note[data-kind="${kind}"][data-fp="${fp}"]`).forEach((el) => { el.textContent = LIVE_NOTES[st] || ""; el.hidden = !LIVE_NOTES[st]; });
      });
      const live = codeLive[kind];
      const ghosts = live ? Object.keys(live).filter((fp) => !here[fp]) : [];
      // Removed here and gone from the site as well: nothing left to say.
      if (live) Object.keys(removed[kind]).forEach((fp) => { if (!live[fp] || here[fp]) window.setCodeRemovedHere(kind, fp, false); });

      const ghostBox = document.getElementById(`${kind}LiveGhosts`);
      if (ghostBox) {
        ghostBox.innerHTML = ghosts.map((fp) => {
          const v = live[fp].value || {};
          const nameHere = removed[kind][fp];
          const wasRemoved = nameHere !== undefined;
          const what = kind === "promo"
            ? [v.flat ? `Flat ₹${Number(v.flat).toLocaleString("en-IN")} off` : v.pct ? `${v.pct}% off` : (window.cleanFreeExtras(v.freeExtras).length ? "Free extras" : "Home studio only"), v.label].filter(Boolean).join(" — ")
            : (v.desc || "Invite code");
          const why = wasRemoved
            ? "You removed it on this computer, but clients can still use it until you press Publish now."
            : "Clients can use it, but it isn't in this computer's list (it was made or changed on another device). Publishing from here would take it off the site — press Keep itto stop that.";
          return `
            <article class="code-live-ghost cx-card is-ghost">
              <div class="cx-card-head">
                <span class="cx-headline">${esc(what)}</span>
                <span class="cx-badges"><span class="cx-live is-warn">${wasRemoved ? "REMOVED HERE — STILL LIVE" : "LIVE — NOT ON THIS COMPUTER"}</span></span>
              </div>
              <div class="cx-code">${nameHere ? `<code>${esc(nameHere)}</code>` : `<span class="cx-code-hidden">Name only on the device that made it</span>`}</div>
              <p class="cx-live-note">${why}</p>
              <div class="cx-card-foot"><span></span><button type="button" class="cx-btn tiny" onclick="window.keepLiveCode('${kind}', '${fp}')">${wasRemoved ? "↩ Put it back" : "Keep it"}</button></div>
            </article>`;
        }).join("");
      }

      const sum = document.getElementById(`${kind}LiveSummary`);
      if (!sum) return;
      let html;
      if (!live) {
        html = codeLive.failed
          ? `Couldn't reach the live site to check which of these clients can use. <button type="button" onclick="window.checkCodesLive(true)" class="cx-btn tiny">↻ Check again</button>`
          : "Checking which of these clients can use…";
      } else {
        const parts = [];
        if (counts.live) parts.push(`<b class="cx-ok">${counts.live} live</b>`);
        if (counts.going) parts.push(`<b class="cx-info">${counts.going} going live</b>`);
        if (counts.new) parts.push(`<b class="cx-warn">${counts.new} only on this computer</b>`);
        if (counts.changed) parts.push(`<b class="cx-warn">${counts.changed} edited here, not live yet</b>`);
        if (ghosts.length) parts.push(`<b class="cx-warn">${ghosts.length} live but not on this computer</b>`);
        html = `On the live site: ${parts.join(" · ") || "no codes yet"} <span style="white-space: nowrap;">— checked ${clockNow(codeLive.at)} <button type="button" onclick="window.checkCodesLive(true)" class="cx-btn tiny">↻ Check again</button></span>`;
      }
      if (codeLive.stale) {
        html = `<div style="color: #d97706; font-weight: 700; margin-bottom: 4px;">⚠️ This page is out of date (v${codeLive.stale.loaded}; the site is on v${codeLive.stale.live}), and an out-of-date page is not allowed to publish. Your codes are saved on this computer. <button type="button" onclick="window.reloadToLatestBuild(${Number(codeLive.stale.live)})" class="cx-btn tiny">Reload now</button></div>` + html;
      }
      sum.innerHTML = html;
    });
  }

  async function checkCodesLive(force) {
    if (codeLive.busy) return;
    if (!force && codeLive.at && Date.now() - codeLive.at < 30000) { paintCodeLive(); return; }
    codeLive.busy = true;
    try {
      // A URL nothing has seen before, so no cache between here and the site
      // can hand back an older file (sw.js leaves these out of its own cache).
      const res = await fetch(`/data.js?live=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`data.js ${res.status}`);
      const text = await res.text();
      if (!/window\.WPS_DATA\s*=/.test(text)) throw new Error("not data.js");
      codeLive.promo = codeIndex("promo", parseValueAfterKey(text, '"PROMO_CODES"'));
      codeLive.invite = codeIndex("invite", parseValueAfterKey(text, '"INVITE_CODES"'));
      codeLive.failed = false;
    } catch (e) {
      codeLive.promo = codeLive.invite = null;
      codeLive.failed = true;
    }
    codeLive.stale = await staleBuildCheck();
    codeLive.at = Date.now();
    codeLive.busy = false;
    paintCodeLive();
    // While a publish is rebuilding the site, look again every 20 seconds,
    // so GOING LIVE turns to LIVE without anyone pressing anything.
    clearTimeout(codeLive.timer);
    if (document.querySelector('.code-live-slot [data-live-state="going"]')) {
      codeLive.timer = setTimeout(() => { if (document.getElementById("adminPromoCodesGrid")) checkCodesLive(true); }, 20000);
    }
  }
  window.checkCodesLive = checkCodesLive;
  window.paintCodeLive = paintCodeLive;

  // Adds a code the site has back to this computer's list, exactly as it is
  // live — by its own name when it was removed here. Written straight to
  // storage without the setting's date: nothing changed that the site does
  // not already have, so there is nothing to publish.
  window.keepLiveCode = function(kind, fp) {
    const entry = codeLive[kind] && codeLive[kind][fp];
    if (!entry) return;
    const name = window.codesRemovedHere()[kind][fp] || "";
    try {
      if (kind === "promo") {
        const codes = window.getAdminPromoCodes();
        codes[name || fp] = { ...entry.value };
        window.adminDraftPromoCodes = { ...codes };
        localStorage.setItem("wps_custom_promo_codes", JSON.stringify(window.adminDraftPromoCodes));
      } else {
        window.adminDraftInviteCodes = [...window.getAdminInviteCodes(), { ...entry.value, code: name || entry.value.code }];
        localStorage.setItem("wps_custom_invite_codes", JSON.stringify(window.getAdminInviteCodes()));
      }
    } catch (e) {
      if (typeof toast === "function") toast("This computer's storage is full, so the code could not be kept here.");
      return;
    }
    window.setCodeRemovedHere(kind, fp, false);
    if (typeof toast === "function") toast(`${name ? `'${name}'` : "The code"} is back on this computer's list, as it is on the site.`);
    if (typeof window.renderAdminPackagesEditor === "function") window.renderAdminPackagesEditor();
  };

  // The same hop the out-of-date publish makes: a fresh address, so no cache
  // hands back the old page.
  window.reloadToLatestBuild = function(live) {
    const next = new URL(location.href);
    next.searchParams.set("_v", String(live || Date.now()));
    location.replace(next.toString());
  };


  function wireCalendar() {
    function renderAdminPackagesEditor() {
      const promoGrid = $("#adminPromoCodesGrid");
      if (promoGrid) {
        const codes = getAdminPromoCodes();
        const activeInviteCode = typeof window.getAdminInviteCode === "function" ? window.getAdminInviteCode() : "NERDYBRAND";

        /* Promo and invite codes, redrawn (v589, the owner: "can you enhance UX
           Promo codes and Invite codes"). One calm card for both kinds: what
           the code gives as its headline, the code itself with a Copy, the
           studio's note, the facts that are set (and only those), and an
           On/Off switch with Edit and Delete beneath. A code made on another
           device can't show its name here — codes are published as
           fingerprints — so its card leans on what it gives and its note
           instead of a row of dots. The forms ask in plain words, in the
           order a code is thought about, and say in one sentence what the
           code will do before it is saved. Every id, handler and live badge
           is the one it was. */
        const codeLine = (stored, kindWord, extra = "") => window.isCodeFingerprint(stored)
          ? `<div class="cx-code"><span class="cx-code-hidden" title="Codes are published as fingerprints, so only the computer that made this one can show its name. Everything else about it can be changed here.">Name only on the device that made it</span>${extra}</div>`
          : `<div class="cx-code"><code>${esc(stored)}</code><button type="button" class="cx-copy" onclick="navigator.clipboard.writeText('${escJs(stored)}').then(() => { if (typeof toast === 'function') toast('Copied ${escJs(stored)}'); }).catch(() => {});" title="Copy this ${esc(kindWord)}">Copy</button>${extra}</div>`;
        const facts = (rows) => {
          const shown = rows.filter((r) => r && r[1]);
          return shown.length ? `<dl class="cx-facts">${shown.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : "";
        };
        const switchBtn = (on, onclick, what) => `<button type="button" role="switch" aria-checked="${on}" class="cx-switch" onclick="${onclick}" title="${on ? `Switch this ${what} off. It keeps everything set on it.` : `Switch this ${what} back on.`}"><span class="cx-switch-track" aria-hidden="true"></span><span class="cx-switch-text">${on ? "On" : "Off"}</span></button>`;
        const rentalWords = (d) => d.type === "free" ? "Free"
          : d.type === "flat" ? `₹${Number(d.value || 0).toLocaleString("en-IN")} off`
          : d.type === "pct" ? `${d.value}% off`
          : d.type === "fixed" ? `Set to ₹${Number(d.value || 0).toLocaleString("en-IN")}`
          : "";
        const cardFoot = (isOn, kind, codeStr) => `
              <div class="cx-card-foot">
                ${switchBtn(isOn, `window.toggleAdmin${kind}Active('${escJs(codeStr)}')`, kind === "Promo" ? "code" : "invite")}
                <span class="cx-foot-actions">
                  <button type="button" class="cx-link" onclick="window.editAdmin${kind}Code('${escJs(codeStr)}')">Edit</button>
                  <button type="button" class="cx-link is-danger" onclick="window.deleteAdmin${kind}Code('${escJs(codeStr)}')">Delete</button>
                </span>
              </div>`;

        /* Extras a code gives free, ticked from the studio's own list (Calendar → Booking page tab). Each box carries the
           extra's id, which is what the code stores: renaming or repricing an extra does not unhook it, and one the
           studio has deleted simply stops being given. */
        const offeredExtras = (window.bkoptGet ? window.bkoptGet().addons : []);
        const freeExtrasHtml = (prefix, what) => `
            <div class="cx-section">
              <h4>Extra deliverables, free <em>optional</em></h4>
              ${offeredExtras.length
                ? offeredExtras.map((a) => `<label class="cx-check"><input type="checkbox" id="${prefix}Free_${esc(a.id)}" data-free-extra="${esc(a.id)}" /><span>${esc(a.label)} <em>— ₹${Number(a.price).toLocaleString("en-IN")}</em></span></label>`).join("")
                : `<p class="cx-hint">You have not added any extra deliverables yet. Add them on this page, Booking page tab, and you can give them free here.</p>`}
              <p class="cx-hint">${esc(what)}</p>
            </div>`;
        // What a code's card says about its free extras and (invites) its fixed session.
        const freeExtrasWords = (c) => {
          const ids = window.cleanFreeExtras(c && c.freeExtras);
          if (!ids.length) return "";
          const found = window.codeFreeExtras(c).map((a) => a.label), gone = ids.length - found.length;
          return found.join(", ") + (gone ? `${found.length ? " · " : ""}${gone} no longer offered` : "");
        };
        const sessionWords = (c) => {
          const s = (window.BKOPT_SESSIONS || []).find((x) => x.key === (c && c.session));
          return s ? `${s.name} (${(s.label.match(/\(([^)]+)\)/) || [])[1] || ""})` : "";
        };

        const creatorFormHtml = `
          <div id="promoCreatorForm" class="cx-form" style="display: none;" oninput="window.paintPromoFormSummary && window.paintPromoFormSummary()" onchange="window.paintPromoFormSummary && window.paintPromoFormSummary()">
            <div class="cx-form-head">
              <h3 id="promoCreatorFormTitle">New promo code</h3>
              <button type="button" class="cx-x" aria-label="Close without saving" onclick="window.closeCodeForm('promoCreatorForm')">×</button>
            </div>
            <div class="cx-row">
              <label class="cx-field"><span class="cx-label">Code clients type</span>
                <input type="text" id="newPromoName" class="cx-mono" maxlength="24" autocomplete="off" spellcheck="false" placeholder="e.g. SUMMER30" /></label>
              <label class="cx-field"><span class="cx-label">Note <em>for you — clients never see it</em></span>
                <input type="text" id="newPromoDesc" placeholder="e.g. Summer shoots, for Instagram followers" /></label>
            </div>
            <div class="cx-section">
              <h4>Off the package</h4>
              <div class="cx-inline">
                <select id="newPromoType" aria-label="Kind of discount"><option value="pct">% off</option><option value="flat">₹ off</option></select>
                <input type="number" id="newPromoVal" min="0" inputmode="numeric" aria-label="How much off the package" placeholder="e.g. 30" />
              </div>
              <p class="cx-hint">0 makes a code that only changes the home studio rental.</p>
              <label class="cx-check"><input type="checkbox" id="newPromoIncludeAddons" /><span>Take the % off the home studio rental too <em>— a ₹ code saves the same either way</em></span></label>
            </div>
            <div class="cx-section">
              <h4>Home studio rental</h4>
              <div class="cx-inline">
                <select id="newPromoHomeStudioType" onchange="window.togglePromoHomeStudioValField()" aria-label="The home studio rental with this code">
                  <option value="none">As usual</option>
                  <option value="free">Free</option>
                  <option value="flat">₹ off</option>
                  <option value="pct">% off</option>
                  <option value="fixed">Set the price</option>
                </select>
                <input type="number" id="newPromoHomeStudioVal" min="0" inputmode="numeric" oninput="window.paintPromoRentalHint()" aria-label="Rental amount" placeholder="e.g. 500" style="display: none;" />
              </div>
              <div id="newPromoHomeStudioHint" class="cx-hint"></div>
            </div>
            <div class="cx-section">
              <h4><label for="newPromoDeliverables">Deliverables</label> <em>optional</em></h4>
              <input type="text" id="newPromoDeliverables" maxlength="200" placeholder="e.g. 25 proofs + 6 retouched photos" />
              <p class="cx-hint">Blank: each package keeps its own. Filled: replaces the deliverables of whichever package the client picks, on their quote and in their signed record.</p>
            </div>
            ${freeExtrasHtml("newPromo", "Ticked extras are added to the client's booking at no charge, and their quote, email and signed record say they came free with this code. The code's % or ₹ off still comes off the package and the extras that are not free.")}
            ${window.codeDatesFieldsHtml("newPromo")}
            <label class="cx-check cx-on"><input type="checkbox" id="newPromoActive" checked /><span><b>Switched on</b> — clients can use it. Switch it off to pause it; it keeps everything set here.</span></label>
            <p class="cx-sum" id="promoFormSummary" aria-live="polite"></p>
            <div class="cx-form-foot">
              <button type="button" class="cx-btn" onclick="window.closeCodeForm('promoCreatorForm')">Cancel</button>
              <button type="button" class="cx-btn primary" onclick="window.saveNewPromoCodeFromForm()">Save promo code</button>
            </div>
          </div>
        `;

        const tfpDefault = ((typeof getAdminTfpPackage === "function" && getAdminTfpPackage()) || {}).specs || "";
        const homeRate = (typeof getHomeStudioRate === "function" ? getHomeStudioRate() : 3000);
        const inviteFormHtml = `
          <div id="inviteCreatorForm" class="cx-form" style="display: none;" oninput="window.paintInviteFormSummary && window.paintInviteFormSummary()" onchange="window.paintInviteFormSummary && window.paintInviteFormSummary()">
            <div class="cx-form-head">
              <h3 id="inviteCreatorFormTitle">New invite code</h3>
              <button type="button" class="cx-x" aria-label="Close without saving" onclick="window.closeCodeForm('inviteCreatorForm')">×</button>
            </div>
            <div class="cx-row">
              <label class="cx-field"><span class="cx-label">Code talent type</span>
                <span class="cx-with-btn"><input type="text" id="newInviteCode" class="cx-mono" maxlength="24" autocomplete="off" spellcheck="false" placeholder="e.g. VIP-2431" /><button type="button" class="cx-btn small" id="newInviteSuggest" onclick="window.suggestInviteCode()">Make one up</button></span></label>
              <label class="cx-field"><span class="cx-label">Note <em>for you — talent never see it</em></span>
                <input type="text" id="newInviteDesc" placeholder="e.g. Agency models, October" /></label>
            </div>
            <div class="cx-section">
              <h4><label for="newInviteLocation">Venue</label></h4>
              <input type="text" id="newInviteLocation" placeholder="Blank lets the talent choose — or e.g. ${esc(window.studioLabel())}" oninput="window.syncInviteWaiveVisibility && window.syncInviteWaiveVisibility()" />
              <div id="newInviteWaiveRow" style="display: none;">
                <label class="cx-field cx-gap"><span class="cx-label">What the venue costs them <em>blank = complimentary</em></span>
                  <input type="number" min="0" inputmode="numeric" id="newInviteVenueCost" placeholder="Blank = complimentary" /></label>
                <p class="cx-hint">You chose the venue, so you set its cost. An amount is billed as its own line in their quote, payable in full before the shoot.</p>
              </div>
              <p id="newInviteVenueNote" class="cx-hint">No venue set, so the talent chooses. At your home studio they pay your standard rate (now ₹${homeRate.toLocaleString("en-IN")}).</p>
            </div>
            <div class="cx-section">
              <h4>Home studio rental</h4>
              <div class="cx-inline">
                <select id="newInviteHomeStudioType" onchange="window.toggleInviteHomeStudioValField()" aria-label="The home studio rental with this code">
                  <option value="none">As usual</option>
                  <option value="free">Free</option>
                  <option value="flat">₹ off</option>
                  <option value="pct">% off</option>
                </select>
                <input type="number" id="newInviteHomeStudioVal" min="0" inputmode="numeric" aria-label="Rental amount" placeholder="e.g. 500" style="display: none;" />
              </div>
              <p class="cx-hint">Only when the booking carries a home studio rental — your standard rate, or the venue cost above.</p>
            </div>
            <div class="cx-section">
              <h4><label for="newInviteSession">Session</label> <em>optional</em></h4>
              <select id="newInviteSession" aria-label="The session this code fixes">
                <option value="">The talent chooses — a half day, the morning unless they pick the afternoon</option>
                ${(window.BKOPT_SESSIONS || []).map((s) => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join("")}
              </select>
              <p class="cx-hint">Fixes the session for talent who book with this code: they see it locked. The calendar holds only that part of the date, so a morning or afternoon leaves the other half open to clients. A full day includes its hours.</p>
            </div>
            <div class="cx-section">
              <h4><label for="newInviteHours">Hours included</label> <em>optional</em></h4>
              <input type="number" id="newInviteHours" min="4" max="12" step="0.5" inputmode="decimal" placeholder="Blank = ${esc(String(getAdminTfpPackage().hours))}" />
              <p class="cx-hint">Blank: your test-shoot setting (${esc(String(getAdminTfpPackage().hours))} hours). Longer than this is possible at your studio only, at ₹${getAdminTfpPackage().extraHourRate.toLocaleString("en-IN")} for each extra hour, even when this code makes the rental free.</p>
            </div>
            <div class="cx-section">
              <h4><label for="newInviteDeliverables">Deliverables</label> <em>optional</em></h4>
              <input type="text" id="newInviteDeliverables" maxlength="200" placeholder="e.g. Full proof gallery + 5 retouched photos" />
              <p class="cx-hint">Blank: your test-shoot default (${esc(tfpDefault)}). Filled: talent booking with this code see this instead, and it is named in their signed record.</p>
            </div>
            ${freeExtrasHtml("newInvite", "Ticked extras are added to what talent get with this code and named in their signed record. A test shoot has no prices, so they simply extend its deliverables.")}
            ${window.codeDatesFieldsHtml("newInvite")}
            <label class="cx-check cx-on"><input type="checkbox" id="newInviteActive" checked /><span><b>Switched on</b> — invited talent can use it. Switch it off to pause it; it keeps everything set here.</span></label>
            <p class="cx-sum" id="inviteFormSummary" aria-live="polite"></p>
            <div class="cx-form-foot">
              <button type="button" class="cx-btn" onclick="window.closeCodeForm('inviteCreatorForm')">Cancel</button>
              <button type="button" class="cx-btn primary" onclick="window.saveInviteCodeFromForm()">Save invite code</button>
            </div>
          </div>
        `;

        const allInviteCodes = typeof window.getAdminInviteCodes === "function" ? window.getAdminInviteCodes() : [{ code: activeInviteCode, desc: 'Default Code' }];
        const inviteItemsHtml = allInviteCodes.map((itemObj) => {
          const o = typeof itemObj === 'object' && itemObj ? itemObj : { code: String(itemObj) };
          const codeStr = o.code;
          // Off and ended are dimmed; a code waiting for its start date is not
          // — it is set up and healthy, it just has not begun.
          const state = window.codeStatus(o);
          const isOn = o.active !== false;
          const fp = lowFp(window.publishedInviteEntry(o).code);
          const venueCost = o.location ? (Number(o.venueCost) > 0 ? `₹${Number(o.venueCost).toLocaleString("en-IN")}` : "Complimentary") : "";
          return `
            <article class="cx-card${state === "off" || state === "ended" ? " is-dim" : ""}">
              <div class="cx-card-head">
                <span class="cx-headline">${esc(o.desc || "Invite code")}</span>
                <span class="cx-badges">${window.codeStatusBadgeHtml(o)}<span class="code-live-slot" data-kind="invite" data-fp="${fp}"></span></span>
              </div>
              ${codeLine(codeStr, "invite code", codeStr === activeInviteCode ? `<span class="cx-tag" title="The code the studio's share links carry">Share-link code</span>` : "")}
              ${facts([["Venue", o.location || "The talent chooses"], ["Venue cost", venueCost], ["Rental", rentalWords(window.getPromoHomeStudioDiscount(o))], ["Dates", window.codeDatesLine(o)], ["Shoot dates", window.codeShootLine(o).replace(/^Shoots /, "")], ["If the month is full", o.allowFullMonth === true ? "Can still book it: agreed by email" : ""], ["Session", sessionWords(o)], ["Hours included", o.hours ? String(o.hours) : ""], ["Deliverables", o.deliverables || ""], ["Free extras", freeExtrasWords(o)]])}
              <div class="code-live-note cx-live-note" data-kind="invite" data-fp="${fp}" hidden></div>
              ${cardFoot(isOn, "Invite", codeStr)}
            </article>`;
        }).join("");

        const codeCardsHtml = Object.keys(codes).map((codeKey) => {
          const item = codes[codeKey] || {};
          // A package value of 0 means this code exists only to compensate
          // the home studio rental — "0% off" would misstate that as a
          // discount the code does not actually give.
          const hasPackageDiscount = !!(item.flat || item.pct);
          const givesExtras = window.cleanFreeExtras(item.freeExtras).length > 0;
          const givesRental = window.getPromoHomeStudioDiscount(item).type !== "none";
          const headline = !hasPackageDiscount ? (givesExtras ? (givesRental ? "Free extras and home studio rental" : "Free extras only") : "Home studio rental only")
            : (item.flat ? `₹${Number(item.flat).toLocaleString("en-IN")} off` : `${item.pct}% off`);
          const state = window.codeStatus(item);
          const fp = lowFp(window.publishedPromoEntry(codeKey, item)[0]);
          return `
            <article class="cx-card${state === "off" || state === "ended" ? " is-dim" : ""}">
              <div class="cx-card-head">
                <span class="cx-headline">${esc(headline)}</span>
                <span class="cx-badges">${window.codeStatusBadgeHtml(item)}<span class="code-live-slot" data-kind="promo" data-fp="${fp}"></span></span>
              </div>
              ${codeLine(codeKey, "promo code")}
              ${item.label ? `<p class="cx-note">${esc(item.label)}</p>` : ""}
              ${facts([["Comes off", hasPackageDiscount ? (item.includeAddons ? "The package and the rental" : "The package") : ""], ["Rental", rentalWords(window.getPromoHomeStudioDiscount(item))], ["Dates", window.codeDatesLine(item)], ["Shoot dates", window.codeShootLine(item).replace(/^Shoots /, "")], ["Deliverables", item.deliverables || ""], ["Free extras", freeExtrasWords(item)]])}
              <div class="code-live-note cx-live-note" data-kind="promo" data-fp="${fp}" hidden></div>
              ${cardFoot(window.promoCodeIsActive(item), "Promo", codeKey)}
            </article>`;
        }).join("");

        promoGrid.innerHTML = creatorFormHtml
          + `<div id="promoLiveSummary" class="code-live-summary cx-summary"></div>`
          + (codeCardsHtml || `<p class="cx-empty">No promo codes yet. Press <b>Add promo code</b> above to make the first one.</p>`)
          + `<div id="promoLiveGhosts" style="display: contents;"></div>`;
        const inviteGrid = $("#adminInviteCodesGrid");
        if (inviteGrid) inviteGrid.innerHTML = inviteFormHtml
          + `<div id="inviteLiveSummary" class="code-live-summary cx-summary"></div>`
          + (inviteItemsHtml || `<p class="cx-empty">No invite codes yet. Press <b>Add invite code</b> above to make the first one.</p>`)
          + `<div id="inviteLiveGhosts" style="display: contents;"></div>`;
        // Each code's LIVE / NOT LIVE badge: at once from what is known, then
        // from the live site itself.
        paintCodeLive();
        checkCodesLive();
      }

      renderPriceTable();
    }

    /* Packages and their studio prices, in one table (Dec 2026, the owner: "for each deliverable i can set individual
       home studio prices"). Every change is kept on this device as it is made, and only what actually changed is
       written and dated, so a price left alone never beats a newer one made on another device. It goes live with
       Publish now. */
    const rupee = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
    // The test-shoot studio price in force: this device's choice, else the published one, else the default above.
    function tfpFeeState() {
      const asFee = (n) => ({ mode: n === 0 ? "included" : "own", fee: n });
      try {
        const saved = localStorage.getItem("wps_home_studio_rate_tfp");
        if (saved === "same") return { mode: "default" };
        if (saved !== null && saved !== "") { const n = parseInt(saved, 10); if (!isNaN(n) && n >= 0) return asFee(n); }
      } catch (e) {}
      const pub = window.WPS_DATA && window.WPS_DATA.HOME_STUDIO_RATE_TFP;
      return typeof pub === "number" && pub >= 0 ? asFee(pub) : { mode: "default" };
    }
    function renderPriceTable() {
      const grid = $("#adminPackagesEditorGrid");
      if (!grid) return;
      const studioWord = window.studioName ? window.studioName() : "Home studio";
      const pkgs = getAdminPackages();
      const std = getHomeStudioRate(false);
      const tfp = getAdminTfpPackage(), tfpFee = tfpFeeState();
      const cell = (cls, label, inner) => `<label class="pk-c ${cls}"><span class="pk-lbl">${label}</span>${inner}</label>`;
      const studioCell = (mode, fee, who, cls, id) => `<div class="pk-c pk-studio" data-mode="${mode}">
          <span class="pk-lbl">${esc(studioWord)} price</span>
          <div class="pk-seg" role="group" aria-label="${esc(studioWord)} price for ${esc(who)}">
            ${[["default", "Default"], ["own", "Own price"], ["included", "Included"]].map(([k, l]) => `<button type="button" data-fee="${k}" aria-pressed="${k === mode}">${l}</button>`).join("")}
          </div>
          <span class="pk-money"><span>₹</span><input type="number" min="0" step="500"${id ? ` id="${id}"` : ""}${cls ? ` class="${cls}"` : ""} value="${fee}"${mode === "own" ? "" : " disabled"} aria-label="${esc(studioWord)} price in rupees for ${esc(who)}" /></span>
        </div>`;
      const menu = (who, items) => `<details class="pk-menu"><summary aria-label="More for ${esc(who)}">⋯</summary><div>${items}</div></details>`;
      // A price for 4 hours and one for 8, and which of the two the package usually runs.
      const priceCell = (p) => {
        const usual = window.packageHours(p);
        const box = (h) => `<label class="pk-money"><span>${h} hrs ₹</span><input type="number" min="1" step="1" class="pkg-edit-price${h}" value="${esc(String(window.packagePriceFor(p, h)))}" aria-label="${h} hour price in rupees for ${esc(p.name)}" /></label>`;
        return `<div class="pk-c pk-price" data-hours="${usual}">
          <span class="pk-lbl">Price</span>
          ${box(4)}
          ${box(8)}
          <div class="pk-usual"><span>Usually</span><span class="pk-hrs" role="group" aria-label="Usual length of ${esc(p.name)}">${[4, 8].map((h) => `<button type="button" data-hrs="${h}" aria-pressed="${h === usual}">${h} hrs</button>`).join("")}</span></div>
        </div>`;
      };
      grid.innerHTML = `<div class="pk-row pk-head" aria-hidden="true"><span>Package</span><span>What they get</span><span>Price: 4 or 8 hours</span><span>${esc(studioWord)} price</span><span>Delivery</span><span></span></div>`
        + pkgs.map((p, idx) => {
          const own = window.packageStudioFee(p);
          const mode = own === null ? "default" : own === 0 ? "included" : "own";
          return `<div class="admin-pkg-editor-row pk-row" data-idx="${idx}">
            ${cell("pk-name", "Package", `<textarea class="pkg-edit-name" rows="2">${esc(p.name)}</textarea>`)}
            ${cell("pk-specs", "What they get", `<textarea class="pkg-edit-specs" rows="2">${esc(p.specs)}</textarea>`)}
            ${priceCell(p)}
            ${studioCell(mode, own === null ? std : own, p.name, "pkg-edit-studiofee", "")}
            ${cell("pk-delivery", "Delivery", `<input type="text" class="pkg-edit-delivery" value="${esc(p.delivery || "")}" placeholder="—" title="Optional, shown on the quote · e.g. 10 working days" />`)}
            ${menu(p.name, `<button type="button" data-pk="link">Copy share link</button>
              <button type="button" data-pk="up"${idx === 0 ? " disabled" : ""}>Move up</button>
              <button type="button" data-pk="down"${idx === pkgs.length - 1 ? " disabled" : ""}>Move down</button>
              <button type="button" data-pk="delete" class="is-danger">Delete</button>`)}
          </div>`;
        }).join("")
        /* The test-shoot row: no shoot fee and no reorder or delete, there is exactly one. Its deliverables line feeds
           the booking form's test-shoot notices, the terms window and the quote. */
        + `<div class="admin-pkg-editor-row admin-pkg-editor-row--tfp pk-row">
            ${cell("pk-name", "Test shoot", `<textarea id="tfpPkgName" rows="2">${esc(tfp.name)}</textarea>`)}
            ${cell("pk-specs", "What they get", `<textarea id="tfpPkgSpecs" rows="2">${esc(tfp.specs)}</textarea>`)}
            <div class="pk-c pk-price"><span class="pk-lbl">Price</span><span class="pk-nofee">No fee</span></div>
            ${studioCell(tfpFee.mode, tfpFee.mode === "default" ? std : tfpFee.fee, "test shoots", "", "homeStudioRateTfpInput")}
            ${cell("pk-delivery", "Delivery", `<input type="text" id="tfpPkgDelivery" value="${esc(tfp.delivery || "")}" placeholder="—" title="Optional, shown on the quote · e.g. 14 working days" />`)}
            ${menu("test shoots", `<button type="button" data-pk="tfp-link">Copy share link</button>`)}
            <div class="pk-hours">
              <label>Hours included<span class="pk-money"><input type="number" id="tfpPkgHours" min="4" max="12" step="0.5" inputmode="decimal" value="${esc(String(tfp.hours))}" /></span></label>
              <label>Extra hour<span class="pk-money"><span>₹</span><input type="number" id="tfpPkgExtraRate" min="0" step="100" inputmode="numeric" value="${esc(String(tfp.extraHourRate))}" /></span></label>
              <small>Longer shoots can be booked at your studio only. Each extra hour, or part of one, is paid up front.</small>
            </div>
          </div>`;
      grid.querySelectorAll(".pk-hrs button").forEach((b) => {
        b.onclick = () => {
          b.closest(".pk-price").dataset.hours = b.dataset.hrs;
          b.parentElement.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
          commitPrices();
        };
      });
    }
    // Keeps what was typed or picked in the table. A box left empty or unreadable goes back to what it was.
    function commitPrices() {
      const grid = $("#adminPackagesEditorGrid");
      if (!grid || !grid.firstElementChild) return;
      const line = (el) => String((el && el.value) || "").replace(/\s*[\r\n]+\s*/g, " ").trim();
      const keep = (name, value) => { try { localStorage.setItem(name, value); stampSetting(name); return true; } catch (e) { toast("Not saved: this browser's storage for the site is full."); return false; } };
      const kept = [];
      let changed = false, packagesChanged = false;
      const before = getAdminPackages();
      const updated = [...grid.querySelectorAll(".admin-pkg-editor-row:not(.admin-pkg-editor-row--tfp)")].map((row, i) => {
        const old = before[i] || {};
        const q = (s) => row.querySelector(s);
        const name = line(q(".pkg-edit-name")) || old.name;
        const specs = line(q(".pkg-edit-specs")) || old.specs;
        q(".pkg-edit-name").value = name;
        q(".pkg-edit-specs").value = specs;
        const priceAt = (h) => {
          const el = q(`.pkg-edit-price${h}`), typed = Number(el.value);
          if (Number.isInteger(typed) && typed > 0) return typed;
          const was = window.packagePriceFor(old, h);
          el.value = was;
          kept.push(`${name}: ${h} hrs price kept at ${rupee(was)}`);
          return was;
        };
        const four = priceAt(4), eight = priceAt(8);
        const hours = q(".pk-price").dataset.hours === "4" ? 4 : 8;
        const price = hours === 4 ? four : eight, altPrice = hours === 4 ? eight : four;
        if (eight < four) kept.push(`Check ${name}: 8 hrs is cheaper than 4 hrs`);
        const delivery = line(q(".pkg-edit-delivery"));
        const mode = q(".pk-studio").dataset.mode;
        const was = window.packageStudioFee(old);
        let fee = null;
        if (mode === "included") fee = 0;
        else if (mode === "own") {
          const f = window.packageStudioFee({ studioFee: line(q(".pkg-edit-studiofee")) });
          fee = f !== null ? f : (was !== null ? was : getHomeStudioRate(false));
          q(".pkg-edit-studiofee").value = fee;
        }
        if (name !== old.name || specs !== old.specs || hours !== window.packageHours(old) || four !== window.packagePriceFor(old, 4) || eight !== window.packagePriceFor(old, 8) || delivery !== (old.delivery || "") || fee !== was) packagesChanged = true;
        const next = { ...old, id: `pkg_${i + 1}`, name, price, hours, altPrice, specs };
        delete next.studioFee;
        delete next.delivery;
        if (fee !== null) next.studioFee = fee;
        if (delivery) next.delivery = delivery;
        return next;
      });
      if (packagesChanged && updated.length === before.length && keep("wps_custom_packages", JSON.stringify(updated))) changed = true;

      const cur = getAdminTfpPackage();
      const tfpName = line($("#tfpPkgName")) || cur.name, tfpSpecs = line($("#tfpPkgSpecs")) || cur.specs, tfpDelivery = line($("#tfpPkgDelivery"));
      $("#tfpPkgName").value = tfpName;
      $("#tfpPkgSpecs").value = tfpSpecs;
      // Hours included and the extra-hour price; a box left empty or out of range goes back to what it was.
      const hoursEl = $("#tfpPkgHours"), extraEl = $("#tfpPkgExtraRate");
      const typedHours = hoursEl ? window.cleanTfpHours(hoursEl.value) : cur.hours;
      const typedRate = extraEl ? window.cleanExtraHourRate(extraEl.value.trim()) : cur.extraHourRate;
      const tfpHours = typedHours || cur.hours, tfpRate = typedRate ?? cur.extraHourRate;
      if (!typedHours) kept.push(`Hours included kept at ${tfpHours} (4 to 12)`);
      if (typedRate === null) kept.push(`Extra hour kept at ${rupee(tfpRate)}`);
      if (hoursEl) hoursEl.value = tfpHours;
      if (extraEl) extraEl.value = tfpRate;
      if (tfpName !== cur.name || tfpSpecs !== cur.specs || tfpDelivery !== (cur.delivery || "") || tfpHours !== cur.hours || tfpRate !== cur.extraHourRate) {
        if (keep("wps_tfp_package", JSON.stringify({ ...cur, name: tfpName, specs: tfpSpecs, delivery: tfpDelivery, hours: tfpHours, extraHourRate: tfpRate }))) changed = true;
      }

      // The default studio price. Empty is "leave it as it was", not zero: clearing it by accident must not make the studio free.
      const rateEl = $("#homeStudioRateInput");
      if (rateEl) {
        const raw = rateEl.value.trim(), n = Number(raw), now = getHomeStudioRate(false);
        if (raw !== "" && Number.isInteger(n) && n >= 0) { if (n !== now && keep("wps_home_studio_rate", String(n))) changed = true; }
        else { rateEl.value = now; kept.push(`Default price kept at ${rupee(now)}`); }
      }

      const tfpInput = $("#homeStudioRateTfpInput");
      if (tfpInput) {
        const mode = tfpInput.closest(".pk-studio").dataset.mode, was = tfpFeeState();
        if (mode === "default") { if (was.mode !== "default" && keep("wps_home_studio_rate_tfp", "same")) changed = true; }
        else {
          let n = mode === "included" ? 0 : window.packageStudioFee({ studioFee: tfpInput.value.trim() });
          if (n === null) n = was.mode === "default" ? getHomeStudioRate(false) : was.fee;
          tfpInput.value = n;
          if ((was.mode === "default" || was.fee !== n) && keep("wps_home_studio_rate_tfp", String(n))) changed = true;
        }
      }

      const std = getHomeStudioRate(false);
      grid.querySelectorAll(".pk-studio").forEach((c) => {
        const input = c.querySelector("input");
        if (c.dataset.mode === "default") input.value = std;
        else if (c.dataset.mode === "included") input.value = 0;
      });
      const said = $("#pricesSaved");
      if (said && (kept.length || changed)) said.textContent = [changed ? "✓ Saved on this computer. Press Publish now to show it on the site." : "", ...kept].filter(Boolean).join(" · ");
    }
    // The global add/edit/delete handlers for promo & invite codes guard on
    // `typeof renderAdminPackagesEditor === "function"` to repaint this grid;
    // without this export the guard never passed and every mutation looked
    // like a silent no-op (the draft changed but the screen didn't).
    window.renderAdminPackagesEditor = renderAdminPackagesEditor;

    let calYear = new Date().getFullYear();
    let calMonth = new Date().getMonth();

    const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

    function renderAdminGrid() {
      // The monthly test-shoot figures follow whatever was just added or removed.
      if (typeof window.paintTestShootLimits === "function") window.paintTestShootLimits();
      syncCalendarWithAudits();
      const container = $("#adminCalGridContainer");
      const title = $("#adminCalMonthTitle");
      if (!container || !title) return;

      title.textContent = `${MONTHS[calMonth]} ${calYear}`;

      window.jumpToCalMonth = function(yr, mo) {
        calYear = yr;
        calMonth = mo;
        renderAdminGrid();
      };

      const settings = window.WPS_DATA.CALENDAR_SETTINGS || {};
      const jumpBar = $("#adminCalMonthJumpBar");
      if (jumpBar) {
        const bookedKeys = Object.keys(settings.bookedDates || {});
        const monthSet = new Set();
        const now = new Date();
        monthSet.add(`${now.getFullYear()}-${now.getMonth()}`);
        bookedKeys.forEach(k => {
          const parts = k.split("-").map(Number);
          if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            monthSet.add(`${parts[0]}-${parts[1] - 1}`);
          }
        });
        const activeMonths = Array.from(monthSet).map(str => {
          const [yr, mo] = str.split("-").map(Number);
          return { yr, mo, label: `${MONTHS[mo].slice(0,3)} ${yr}` };
        }).sort((a, b) => (a.yr * 12 + a.mo) - (b.yr * 12 + b.mo));

        jumpBar.innerHTML = activeMonths.map(m => `
          <button type="button" class="admin-cal-btn" style="padding: 3px 8px; font-size: var(--font-xs); font-family: var(--mono-font); ${calYear === m.yr && calMonth === m.mo ? 'background: var(--accent); color: #fff; font-weight: 700; border-color: var(--accent-text);' : ''}" onclick="window.jumpToCalMonth(${m.yr}, ${m.mo})">${m.label}</button>
        `).join("");
      }

      const firstDay = new Date(calYear, calMonth, 1).getDay();
      const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
      const today = new Date();
      today.setHours(0,0,0,0);

      const remItems = remRead();   // the studio's private dates, read once for the whole month
      let html = `<div class="admin-cal-grid">`;
      DAYS.forEach(d => {
        html += `<div class="admin-cal-day-label">${d}</div>`;
      });

      for (let i = 0; i < firstDay; i++) {
        html += `<div class="admin-cal-day day-empty"></div>`;
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(calYear, calMonth, day);
        const status = getCalDateStatus(d);
        const isPast = d < today;

        const dayClasses = ["admin-cal-day"];
        if (isPast) dayClasses.push("day-past");
        if (d.getTime() === today.getTime()) dayClasses.push("day-today");
        
        if (status.hasWorkshop && !status.hasConfirmedBooking) {
          dayClasses.push("day-workshop");
        } else if (status.hasAssisting && !status.hasConfirmedBooking) {
          dayClasses.push("day-assisting");
        } else if (status.isBusyOnly) {
          dayClasses.push("day-meeting");
        } else if (status.hasTestShoot && status.hasConfirmedBooking) {
          dayClasses.push("day-testshoot");
        } else if (status.hasConfirmedBooking) {
          dayClasses.push("day-booked");
        } else if (status.isTentativeOnly) {
          dayClasses.push("day-tentative");
        } else if (status.hasPencil) {
          dayClasses.push("day-pencil");
        } else if (status.isBlocked) {
          dayClasses.push("day-blocked");
        } else {
          dayClasses.push("day-open");
        }
        // One half of the day taken by a half-day booking: the other half is still free (marked in the corner).
        const halfWord = status.isHalfBooked ? window.dayPartWord(status.takenAm ? "am" : "pm") : "";
        const halfFree = status.isHalfBooked ? window.dayPartWord(status.freePart) : "";
        if (status.isHalfBooked) dayClasses.push("day-half", status.takenAm ? "day-half-am" : "day-half-pm");
        const halfTag = status.isHalfBooked ? `<span class="admin-cal-half">${status.takenAm ? "AM" : "PM"} only</span>` : "";

        html += `
          <div class="${dayClasses.join(" ")}" data-date="${status.key}"${status.isHalfBooked ? ` title="${esc(`The ${halfWord} is booked. The ${halfFree} is free for a half day.`)}"` : ""}>
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
              <span class="admin-cal-num">${day}</span>
              ${status.hasWorkshop && !status.hasConfirmedBooking ? `<span class="admin-cal-badge badge-workshop">Workshop</span>` :
                status.hasAssisting && !status.hasConfirmedBooking ? `<span class="admin-cal-badge badge-assisting">Assisting</span>` :
                status.isBusyOnly ? `<span class="admin-cal-badge badge-meeting">${status.hasMeeting ? "Meeting" : "Busy"}${status.bookings.length > 1 ? ` · ${status.bookings.length}` : ""}</span>` :
                status.hasTestShoot && status.hasConfirmedBooking ? `<span class="admin-cal-badge badge-testshoot">Test shoot${status.bookings.length > 1 ? ` · ${status.bookings.length}` : ""}</span>` :
                status.hasConfirmedBooking ? `<span class="admin-cal-badge badge-booked">Booked${status.bookings.length > 1 ? ` · ${status.bookings.length}` : ""}</span>` :
                status.isTentativeOnly ? `<span class="admin-cal-badge badge-tentative">Hold${status.bookings.length > 1 ? ` · ${status.bookings.length}` : ""}</span>` :
                status.hasPencil ? `<span class="admin-cal-badge badge-pencil">Penciled${status.bookings.length > 1 ? ` · ${status.bookings.length}` : ""}</span>` :
                status.isBlocked ? `<span class="admin-cal-badge badge-blocked">${status.isDefaultBlockedWeekday ? "Weekday Blocked" : "Custom Blocked"}</span>` :
                `<span class="admin-cal-badge badge-open">Open</span>`
              }
            </div>
            <div>
              ${window.privateNotesFor(status.key).map((n) => `<div class="admin-cal-note" title="Private note — only you see this: ${esc(n.text)}">📝 ${esc(n.text)}</div>`).join("")}
              ${halfTag}
              ${status.bookings.map(b => { const bp = window.bookingDayPart(b); const tag = bp === "full" ? "" : ` · ${bp === "am" ? "AM" : "PM"}`; return `<div class="admin-cal-client-item" title="${esc(window.bookingWho(b))} - ${esc(b.type)}${bp === "full" ? "" : ` (${window.dayPartWord(bp)})`}">${esc(window.bookingWho(b))}${tag}</div>`; }).join("")}
              ${remMarks(status.key, remItems)}
            </div>
          </div>
        `;
      }

      html += `</div>`;
      container.innerHTML = html;

      container.querySelectorAll(".admin-cal-day[data-date]").forEach(cell => {
        cell.addEventListener("click", () => {
          openDateAdminModal(cell.dataset.date);
        });
      });

      renderRoster();
    }

    function renderRoster() {
      const rosterGrid = $("#bookingRosterGrid");
      const countBadge = $("#rosterCountBadge");
      if (!rosterGrid) return;

      const settings = window.WPS_DATA.CALENDAR_SETTINGS || {};
      const allBookings = [];

      Object.keys(settings.bookedDates || {}).forEach(dKey => {
        const list = settings.bookedDates[dKey] || [];
        list.forEach(b => {
          allBookings.push({ dateKey: dKey, ...b });
        });
      });

      // Calculate today's YYYY-MM-DD
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const todayKey = `${yyyy}-${mm}-${dd}`;

      // Separate into Upcoming (today onwards) vs Past (before today)
      const upcomingBookings = allBookings.filter(b => b.dateKey >= todayKey).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      const pastBookings = allBookings.filter(b => b.dateKey < todayKey).sort((a, b) => b.dateKey.localeCompare(a.dateKey));

      if (countBadge) {
        countBadge.textContent = upcomingBookings.length ? `${upcomingBookings.length} booked` : "";
      }

      const renderBookingCardHtml = (b, isPast = false) => {
        const isNonContract = window.isInternalEntry(b) || (b.type === "Assisting Photographer" || b.type === "Workshop Attended" || (b.title && (b.title.includes("Assisting") || b.title.includes("Workshop"))));
        const v = b.contractVersion || (b.agreedToTerms ? "V3.2" : "Pending Agreement");
        const viewTermsBtn = ` <button type="button" class="linkish" onclick="window.openContractArchiveModal('${esc(v)}')">View terms ↗</button>`;
        // agreedToTerms is only explicitly false on a record that was created
        // with terms sent but unsigned — a contract-generated hold. Older
        // records simply don't carry the field, and keep the "Agreed" wording.
        const awaitingApproval = b.agreedToTerms === false && v !== "Pending Agreement" && v !== "Custom Contract" && v !== "Not Required";
        const contractLine = isNonContract
          ? `<span>${esc(window.bookingWhenWhere(b) || "Your own day")} · no contract</span>`
          : v === "Not Required" ? `<span>No contract needed</span>`
          : v === "Pending Agreement" ? `<span style="color: #B7791F; font-weight: 600;">Agreement pending</span>`
          : v === "Custom Contract" ? `<span>Custom contract / MSA</span>`
          : awaitingApproval ? `<span class="contract-sent-note">Contract sent · ${esc(v)} · awaiting client approval</span>${viewTermsBtn}`
          : `<span><strong>Agreed:</strong> ${esc(v)}</span>${viewTermsBtn}`;
        const statusPill = b.status === "workshop" ? `<span class="roster-pill roster-pill-workshop">Workshop</span>` : b.status === "assisting" ? `<span class="roster-pill roster-pill-assisting">Assisting</span>` : (b.status === "meeting" || b.status === "busy") ? `<span class="roster-pill roster-pill-meeting">Meeting</span>` : b.status === "pencil" ? `<span class="roster-pill roster-pill-pencil" title="Day is still open to others">Penciled in</span>` : (b.isTentative || b.status === "tentative") ? `<span class="roster-pill roster-pill-hold">Held</span>` : `<span class="roster-pill roster-pill-confirmed">Confirmed</span>`;
        const links = (b.links && b.links.length) ? `<div><strong>Reference links:</strong> ${b.links.map(l => `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-text); word-break: break-all;">${esc(l)} ↗</a>`).join(" · ")}</div>` : "";
        const atts = (b.attachments && b.attachments.length) ? `<div><strong>Attachments:</strong> ${b.attachments.map(att => `<a href="${esc(att.dataUrl)}" download="${esc(att.name)}" target="_blank" style="color: var(--accent-text);">${esc(att.name)} (${Math.round(att.size/1024)} KB)</a>`).join(" · ")}</div>` : "";
        const hasMore = !!(b.email || b.phone || links || atts);
        return `
        <div class="booking-row${isPast ? " is-past" : ""}">
          <span class="br-date">${esc(b.dateKey)}</span>
          <div class="br-main">
            <div class="br-name">${esc(window.bookingWho(b))}</div>
            <div class="br-sub">${esc(b.type || "General Shoot")}${b.notes ? ` · <em>${esc(b.notes)}</em>` : ""}</div>
            <div class="br-sub br-contract">${contractLine}</div>
          </div>
          <span>${statusPill}</span>
          <span class="br-sub">${esc(b.duration || "Full Day")}</span>
          <div class="br-actions">
            ${b.status === "pencil" && !isPast ? `<button type="button" class="linkish hold-accept" title="Take the day off the market until the contract is signed" onclick="window.holdPenciled('${b.dateKey}', '${b.id}')">Hold the day</button>` : ""}
            ${isDecidableHold(b) && !isPast ? `<button type="button" class="linkish hold-accept" onclick="window.acceptHoldBooking('${b.dateKey}', '${b.id}')">✓ Accept</button><button type="button" class="linkish hold-reject" onclick="window.rejectHoldBooking('${b.dateKey}', '${b.id}')">✕ Reject</button>` : ""}
            <button type="button" class="linkish" onclick="window.openEditBookingModal('${b.dateKey}', '${b.id}')">Edit</button>
            <!-- It said "Cancel", and pressing it opened a confirm box whose
                 own buttons are OK and Cancel. Pressing Cancel there does
                 nothing, so the studio pressed Cancel, then Cancel, and
                 reported a button that would not delete the booking (Sep 24
                 2026). It says what it does, and the day modal's word for the
                 same action ("Remove") no longer disagrees with it. -->
            <button type="button" class="linkish muted" onclick="window.removeBookingFromRoster('${b.dateKey}', '${b.id}')" title="Take this booking off the calendar">Delete</button>
            ${hasMore ? `<button type="button" class="linkish muted" onclick="this.closest('.booking-row').classList.toggle('is-open')">Details</button>` : ""}
          </div>
          ${hasMore ? `<div class="br-more">${b.email ? `<div><strong>Email:</strong> ${esc(b.email)}</div>` : ""}${b.phone ? `<div><strong>Phone:</strong> ${esc(b.phone)}</div>` : ""}${links}${atts}</div>` : ""}
        </div>`;
      };

      if (!upcomingBookings.length) {
        rosterGrid.innerHTML = `<p class="studio-note" style="padding: 4px 18px 8px;">Nothing booked from today on.</p>`;
      } else {
        rosterGrid.innerHTML = upcomingBookings.map(b => renderBookingCardHtml(b, false)).join("");
      }

      // Render Past Completed Bookings Archive if any exist
      let pastArchiveSection = document.getElementById("pastBookingsArchiveSec");
      if (!pastArchiveSection) {
        pastArchiveSection = document.createElement("div");
        pastArchiveSection.id = "pastBookingsArchiveSec";
        pastArchiveSection.style.cssText = "margin-top: 8px; border-top: 1px solid var(--line); padding-top: 8px;";
        rosterGrid.parentNode.appendChild(pastArchiveSection);
      }

      if (pastBookings.length) {
        pastArchiveSection.innerHTML = `
          <details style="width: 100%;">
            <summary style="color: var(--ink-soft); cursor: pointer; padding: 6px 0; user-select: none;">
              Past shoots (${pastBookings.length})
            </summary>
            <div class="booking-roster-grid" style="margin-top: 16px;">
              ${pastBookings.map(b => renderBookingCardHtml(b, true)).join("")}
            </div>
          </details>
        `;
      } else {
        pastArchiveSection.innerHTML = "";
      }
    }
    window.removeBookingFromRoster = (dKey, bId) => {
      /* "Are you sure you want to remove…" is answered OK / Cancel, and the
         button that opened it used to say Cancel too. Worded so that the
         answer the studio wants is obviously OK. */
      if (confirm(`Delete the booking on ${dKey}? Press OK to delete it. The day goes back on sale.`)) {
        /* It used to say "Booking removed" whatever happened. On a device
           whose storage was full the row went away, the message said it was
           gone, and the next load brought it straight back — which is what
           "why am I not able to delete the booking" looked like from the
           other side (Sep 24 2026). saveCalendarSettings names the reason. */
        const kept = removeCalBooking(dKey, bId);
        if (kept) toast("Booking removed.");
        renderRoster();
        renderAdminGrid();
        updateAdminReminders();
      }
    };

    // Redraw every admin view of the calendar at once. Exposed on window
    // because the contract generator lives at module scope, outside this
    // closure, and its hold has to show up without a page reload.
    window.refreshAdminCalendarViews = () => {
      renderAdminGrid();
      renderRoster();
      updateAdminReminders();
    };

    const findBooking = (dKey, bId) => {
      const settings = window.WPS_DATA?.CALENDAR_SETTINGS || {};
      return ((settings.bookedDates && settings.bookedDates[dKey]) || [])
        .find(x => x.id === bId || x.name === bId) || null;
    };
    const closeDayModal = () => {
      const mc = document.getElementById("dateAdminModalContainer");
      if (mc) mc.innerHTML = "";
    };

    // A hold placed when a contract went out is a question, not a booking.
    // Accept answers yes: it becomes the confirmed shoot on that date, on the
    // contract version that was sent. Reject answers no and hands the day back
    // to the public. Either way the change is device-local until you publish.
    window.acceptHoldBooking = (dKey, bId) => {
      const b = findBooking(dKey, bId);
      if (!b) return;
      const noContract = b.contractVersion === "Not Required";
      const ver = b.contractVersion && b.contractVersion !== "Pending Agreement" && !noContract ? b.contractVersion : "";
      if (!confirm(`Accept ${b.name} for ${dKey}?\n\nThe hold becomes a confirmed shoot${ver ? `, agreed on ${ver}` : noContract ? " (no contract needed)" : ""}.`)) return;
      updateCalBooking(dKey, bId, { status: "confirmed", isTentative: false, agreedToTerms: !noContract });
      toast(`\u2713 ${b.name} confirmed for ${dKey}. Press Publish now (bottom of the screen) to show it live.`);
      closeDayModal();
      window.refreshAdminCalendarViews();
    };

    // Penciled in -> held: the day now looks taken to visitors, until the contract is signed.
    window.holdPenciled = (dKey, bId) => {
      const b = findBooking(dKey, bId);
      if (!b) return;
      if (!confirm(`Hold ${dKey} for ${b.name}?\n\nThe day will look taken to visitors once you press Publish now, until the contract is signed.`)) return;
      updateCalBooking(dKey, bId, { status: "tentative", isTentative: true, contractVersion: "Pending Agreement", agreedToTerms: false });
      toast(`${dKey} is now held for ${b.name}. Press Publish now (bottom of the screen) to show it as taken.`);
      closeDayModal();
      window.refreshAdminCalendarViews();
    };

    window.rejectHoldBooking = (dKey, bId) => {
      const b = findBooking(dKey, bId);
      if (!b) return;
      if (!confirm(`Reject the hold for ${b.name} on ${dKey}?\n\nThe hold is removed and ${dKey} goes back to being open for anyone to book. The contract PDF you already sent is not affected.`)) return;
      removeCalBooking(dKey, bId);
      toast(`Hold for ${b.name} on ${dKey} rejected \u2014 the date is open again. Press Publish now (bottom of the screen) to release it live.`);
      closeDayModal();
      window.refreshAdminCalendarViews();
    };



    


    window.openEditBookingModal = (dKey, bookingId) => {
      const settings = window.WPS_DATA.CALENDAR_SETTINGS || {};
      const list = settings.bookedDates?.[dKey] || [];
      let b = list.find(x => (x.id && x.id === bookingId) || (!x.id && x.name === bookingId));
      if (!b && list.length === 1) b = list[0];
      if (!b) {
        toast("Unable to find target booking to edit.");
        return;
      }

      const modalContainer = $("#dateAdminModalContainer");
      if (!modalContainer) return;

      const ebSelected = (() => {
        const raw = String(b.contractVersion || "").trim();
        if (raw === "Custom Contract" || raw === "Not Required") return raw;
        if (raw === "Pending Agreement" || (!raw && !b.agreedToTerms)) return "Pending Agreement";
        // The one-tap Test shoot mark stamped the archived V3.7 on bookings nobody
        // signed (until v591). Shown as what it is, so saving cannot record a signature.
        if (raw === "V3.7-TFP" && b.agreedToTerms !== true) return "Pending Agreement";
        if (!raw) return window.ACTIVE_CONTRACTS.commercial;
        const r = window.resolveContractArchive(raw);
        return r ? r.version : "Pending Agreement";
      })();
      /* One form for every kind of entry, shaped by what it is (v592). The owner:
         "For workshop and assisting the UI/UX is not correct it needs to
         change" — "I dont know how it should look so you can build it
         yourself"; and of studio visits: "sometime people come to just visit
         studio and talk about there vision … or expect me to be going there
         place … they will need some time". A client booking asks what it
         always did; a test shoot asks who requested it; a workshop, an
         assisting day and a meeting ask what they are — what, who, where,
         when — and never for a contract. Changing the kind reshapes the form
         where it stands. */
      const kindOf = (bk) => bk.status === "workshop" ? "workshop" : bk.status === "assisting" ? "assisting"
        : (bk.status === "meeting" || bk.status === "busy") ? "meeting"
        : bk.status === "pencil" ? "pencil"
        : (bk.isTentative || bk.status === "tentative") ? "hold" : window.isTestShootType(bk.type) ? "test" : "booking";
      const kind0 = kindOf(b);
      // A one-tap mark's stand-in name is not a name: the box opens empty so the real one is typed.
      const STAND_IN = { booking: ["Client Booking"], test: ["Test Shoot Client", "Test shoot"], hold: ["Anticipated Client Hold"], pencil: ["Someone interested"], workshop: ["Workshop Day"], assisting: ["Assisting Work"], meeting: ["Meeting"] };
      const nameShown = (STAND_IN[kind0] || []).some((s) => s.toLowerCase() === String(b.name || "").trim().toLowerCase()) ? "" : (b.name || "");
      const dateTitle = (() => { const [y, m, d] = dKey.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" }); })();
      const KINDS = [["booking", "Client booking"], ["test", "Test shoot"], ["pencil", "Penciled in — they say they will book; day stays open to others"], ["hold", "Held — day looks taken until the contract is signed"], ["workshop", "Workshop — you are away learning"], ["assisting", "Assisting another photographer"], ["meeting", "Meeting or studio visit"]];
      const dur = (v, label) => `<option value="${v}"${(b.duration || "Full Day") === v ? " selected" : ""}>${label}</option>`;
      /* A booking made on the booking page records its session in the page's own words ("Half Day Morning (10:30 AM –
         2:30 PM)", "Flexible / Photographer Choice", custom hours), which none of the four options below equal. The
         box then opened on "Full day", and saving without touching it turned a half day into a full one — which now
         takes the whole date. Such a session is kept, and offered as it was booked. */
      const durKnown = ["Full Day", "Half Day (Morning)", "Half Day (Afternoon)", "Half Day (Flexible)"].includes(b.duration || "Full Day");
      const durAsBooked = durKnown ? "" : `<option value="${esc(b.duration)}" selected>As booked · ${esc(b.duration)}</option>`;
      const where0 = b.meetWhere || "studio";
      modalContainer.innerHTML = `
        <div class="date-admin-modal-overlay" id="editBookingOverlay">
          <div class="date-admin-modal dam" role="dialog" aria-modal="true" aria-labelledby="ebTitle">
            <button type="button" id="closeEditModal" class="dam-close" aria-label="Close">&times;</button>
            <header class="dam-head">
              <p class="eyebrow" id="ebEyebrow">Edit</p>
              <h2 class="dam-title" id="ebTitle">${esc(dateTitle)}</h2>
            </header>
            <section class="dam-section">
              <form id="editBookingForm" class="dam-form">
                <label class="dam-field"><span>What it is</span>
                  <select id="eb_kind">${KINDS.map(([v, l]) => `<option value="${v}"${v === kind0 ? " selected" : ""}>${l}</option>`).join("")}</select>
                </label>
                <div class="dam-row">
                  <label class="dam-field"><span id="eb_nameLabel">Name</span><input type="text" id="eb_name" value="${esc(nameShown)}" /></label>
                  <label class="dam-field"><span>Date</span><input type="date" id="eb_date" value="${esc(dKey)}" required /></label>
                </div>
                <label class="dam-field" data-kinds="test meeting"><span>Their role</span><select id="eb_requesterRole">${window.testShootRoleOptions(b.requesterRole || "")}</select></label>
                <label class="dam-field" data-kinds="workshop"><span>Run by <em>optional</em></span><input type="text" id="eb_host" value="${esc(b.host || "")}" placeholder="Who is teaching or organising it" /></label>
                <label class="dam-field" data-kinds="meeting"><span>Where</span>
                  <select id="eb_meetWhere">
                    <option value="studio"${where0 === "studio" ? " selected" : ""}>At the studio — they come to you</option>
                    <option value="theirs"${where0 === "theirs" ? " selected" : ""}>At their place — you go to them</option>
                    <option value="call"${where0 === "call" ? " selected" : ""}>Phone or video call</option>
                  </select>
                </label>
                <label class="dam-field" data-kinds="workshop assisting meeting-theirs"><span id="eb_placeLabel">Where</span><input type="text" id="eb_place" value="${esc(b.place || "")}" /></label>
                <div class="dam-row" data-kinds="workshop assisting meeting">
                  <label class="dam-field"><span id="eb_timeFromLabel">From</span><input type="time" id="eb_timeFrom" value="${esc(b.timeFrom || "")}" /></label>
                  <label class="dam-field"><span id="eb_timeToLabel">To</span><input type="time" id="eb_timeTo" value="${esc(b.timeTo || "")}" /></label>
                </div>
                <div class="dam-row" data-kinds="booking test hold pencil">
                  <label class="dam-field"><span>Project type</span><input type="text" id="eb_type" value="${esc(b.type || "Shoot")}" /></label>
                  <label class="dam-field"><span>Duration</span><select id="eb_duration">${durAsBooked}${dur("Full Day", "Full day")}${dur("Half Day (Morning)", "Half day · morning (9 AM – 1 PM)")}${dur("Half Day (Afternoon)", "Half day · afternoon (2 PM – 6 PM)")}${dur("Half Day (Flexible)", "Half day · flexible hours")}</select></label>
                </div>
                <p class="dam-hint" data-kinds="booking test hold pencil">A booking, hold or test shoot shows visitors the whole date as booked, even for a half day; only you see which half is taken. A test shoot is a morning unless you pick the afternoon here (or set it to a full day).</p>
                <div class="dam-row" data-kinds="booking test hold pencil assisting meeting">
                  <label class="dam-field"><span id="eb_emailLabel">Email</span><input type="email" id="eb_email" value="${esc(b.email || "")}" /></label>
                  <label class="dam-field"><span id="eb_phoneLabel">Phone</span><input type="tel" id="eb_phone" value="${esc(b.phone || "")}" /></label>
                </div>
                <label class="dam-field" data-kinds="assisting"><span>Fee <em>for your records</em></span><input type="text" id="eb_fee" value="${esc(b.fee || "")}" placeholder="e.g. ₹5,000" /></label>
                <label class="dam-field" data-kinds="booking test hold"><span>Contract</span>
                  <select id="eb_contractVersion" data-contract-select="1" data-pending="1" data-custom="1" data-prev-value="${esc(ebSelected)}">${contractVersionOptionsHtml({ selected: ebSelected, pending: true, custom: true })}</select>
                </label>
                <p class="dam-hint" data-kinds="meeting">Clients see this day as <b>busy</b> — nothing about the meeting is shown to them.</p>
                <label class="dam-field" data-kinds="booking test hold workshop meeting"><span id="eb_linksLabel">Reference links <em>one per line</em></span><textarea id="eb_links" rows="2">${esc((b.links || []).join("\n"))}</textarea></label>
                <label class="dam-field"><span id="eb_notesLabel">Notes</span><textarea id="eb_notes" rows="3">${esc(b.notes || "")}</textarea></label>
                <div class="dam-actions">
                  <button type="submit" class="admin-cal-btn primary">Save changes</button>
                  <button type="button" id="cancelEditBtn" class="admin-cal-btn dam-cancel">Cancel</button>
                </div>
              </form>
            </section>
          </div>
        </div>
      `;

      // The words and the fields for the kind chosen.
      const LABELS = {
        booking: { eyebrow: "Edit booking", name: "Client / model name", ph: "Name or brand", req: true, notes: "Notes / concepts" },
        test: { eyebrow: "Edit test shoot", name: "Requested by", ph: "Model, designer, brand or make-up artist", req: true, notes: "Notes / concepts" },
        hold: { eyebrow: "Edit hold", name: "Held for", ph: "Who you are holding the day for (optional)", req: false, notes: "Notes" },
        pencil: { eyebrow: "Edit penciled-in day", name: "Penciled in for", ph: "Who says they will book", req: false, notes: "Notes" },
        workshop: { eyebrow: "Edit workshop", name: "Workshop", ph: "e.g. Lighting masterclass", req: true, place: "Where it is held", from: "Starts", to: "Ends", links: "Link — registration or details", notes: "Notes" },
        assisting: { eyebrow: "Edit assisting day", name: "Assisting", ph: "The photographer you are assisting", req: true, place: "Where the shoot is", from: "Call time", to: "Wrap", email: "Their email", phone: "Their phone", notes: "Notes — brief, call sheet, what to bring" },
        meeting: { eyebrow: "Edit meeting", name: "Meeting with", ph: "Who you are meeting", req: true, place: "Their address", from: "From", to: "To", notes: "What they want to talk about" }
      };
      const shapeForm = () => {
        const k = $("#eb_kind").value, L = LABELS[k] || LABELS.booking;
        const theirs = k === "meeting" && $("#eb_meetWhere").value === "theirs";
        document.querySelectorAll("#editBookingForm [data-kinds]").forEach((el) => {
          const ks = el.dataset.kinds.split(" ");
          el.hidden = !(ks.includes(k) || (theirs && ks.includes("meeting-theirs")));
        });
        $("#ebEyebrow").textContent = L.eyebrow;
        $("#eb_nameLabel").textContent = L.name + (L.req ? " *" : "");
        $("#eb_name").placeholder = L.ph;
        $("#eb_name").required = !!L.req;
        $("#eb_placeLabel").textContent = L.place || "Where";
        $("#eb_timeFromLabel").textContent = L.from || "From";
        $("#eb_timeToLabel").textContent = L.to || "To";
        $("#eb_emailLabel").textContent = L.email || "Email";
        $("#eb_phoneLabel").textContent = L.phone || "Phone";
        $("#eb_notesLabel").textContent = L.notes;
        $("#eb_linksLabel").innerHTML = L.links ? esc(L.links) : "Reference links <em>one per line</em>";
      };
      $("#eb_kind")?.addEventListener("change", shapeForm);
      $("#eb_meetWhere")?.addEventListener("change", shapeForm);
      shapeForm();

      $("#closeEditModal")?.addEventListener("click", () => modalContainer.innerHTML = "");
      $("#cancelEditBtn")?.addEventListener("click", () => modalContainer.innerHTML = "");
      $("#editBookingOverlay")?.addEventListener("click", (e) => {
        if (e.target.id === "editBookingOverlay") modalContainer.innerHTML = "";
      });

      $("#editBookingForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const k = $("#eb_kind").value;
        const val = (id) => (($(`#${id}`) || {}).value || "").trim();
        // A field on show is saved as it reads; one the kind hides keeps what it held.
        const shown = (id) => { const el = $(`#${id}`); return !!el && !el.closest("[hidden]"); };
        const pick = (id) => (shown(id) ? val(id) : undefined);
        const STAND = { booking: "Client Booking", test: "Test shoot", hold: "Anticipated Client Hold", pencil: "Someone interested", workshop: "Workshop Day", assisting: "Assisting Work", meeting: "Meeting" };
        const name = val("eb_name") || STAND[k];
        let type = val("eb_type") || b.type || "Shoot";
        if (k === "test" && !window.isTestShootType(type)) type = "Selective Collaboration (TFP)";
        if ((k === "booking" || k === "hold") && window.isTestShootType(type) && kind0 === "test") type = "Shoot";
        if (k === "workshop") type = "Workshop Attended";
        if (k === "assisting") type = "Assisting Photographer";
        if (k === "meeting") type = "Meeting";
        const status = k === "hold" ? "tentative" : (k === "booking" || k === "test") ? "confirmed" : k;
        // Workshops, assisting days and meetings are the studio's own: no contract.
        const internal = k === "workshop" || k === "assisting" || k === "meeting" || k === "pencil";
        const contractVersion = internal ? "Not Required" : $("#eb_contractVersion").value;
        const agreedToTerms = contractVersion !== "Pending Agreement" && contractVersion !== "Not Required";
        const theirs = k === "meeting" && $("#eb_meetWhere").value === "theirs";
        const targetId = b.id || bookingId || name;
        updateCalBooking(dKey, targetId, {
          newDateKey: val("eb_date") || dKey, name,
          requesterRole: pick("eb_requesterRole"),
          email: pick("eb_email"), phone: pick("eb_phone"),
          type, duration: shown("eb_duration") ? $("#eb_duration").value : undefined,
          isTentative: k === "hold", status,
          links: shown("eb_links") ? $("#eb_links").value.split("\n").map((s) => s.trim()).filter(Boolean) : undefined,
          notes: val("eb_notes"), contractVersion, agreedToTerms,
          place: k === "meeting" && !theirs ? "" : pick("eb_place"),
          timeFrom: pick("eb_timeFrom"), timeTo: pick("eb_timeTo"),
          host: pick("eb_host"), fee: pick("eb_fee"),
          meetWhere: k === "meeting" ? $("#eb_meetWhere").value : undefined
        });
        toast(k === "meeting" ? "Meeting saved. Clients see the day as busy." : k === "pencil" ? "Saved. Only you see this; the day stays open to others." : "Saved.");
        modalContainer.innerHTML = "";
        renderAdminGrid();
        renderRoster();
        updateAdminReminders();
      });
    };

    function openDateAdminModal(dKey) {
      const parts = dKey.split("-").map(Number);
      const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
      const status = getCalDateStatus(dateObj);

      const modalContainer = $("#dateAdminModalContainer");
      if (!modalContainer) return;

      const dateLabel = dateObj.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
      const statusPill = status.isHalfBooked
        ? `<span class="roster-pill roster-pill-hold">Half booked · ${window.dayPartWord(status.takenAm ? "am" : "pm")} taken, ${window.dayPartWord(status.freePart)} free</span>`
        : status.isBooked
        ? `<span class="roster-pill roster-pill-confirmed">Booked · ${status.bookings.length} slot${status.bookings.length > 1 ? "s" : ""}</span>`
        : status.isBlocked
          ? `<span class="roster-pill roster-pill-neutral">Blocked · ${status.isDefaultBlockedWeekday ? "weekday default" : "custom"}</span>`
          : `<span class="roster-pill roster-pill-open">Open for booking</span>`;
      const blockLabel = status.isDefaultBlockedWeekday
        ? (status.isManuallyOpened ? "Re-block weekday" : "Open weekday for clients")
        : (status.isCustomBlocked ? "Unblock weekend date" : "Block weekend date");
      const pillFor = (b) => {
        const st = b.status || (b.isTentative ? "tentative" : "confirmed");
        if (st === "pencil") return '<span class="roster-pill roster-pill-pencil" title="Day is still open to others">Penciled in</span>';
        if (st === "tentative") return '<span class="roster-pill roster-pill-hold">Held</span>';
        if (st === "workshop") return '<span class="roster-pill roster-pill-workshop">Workshop</span>';
        if (st === "assisting") return '<span class="roster-pill roster-pill-assisting">Assisting</span>';
        if (st === "meeting" || st === "busy") return '<span class="roster-pill roster-pill-meeting">Meeting</span>';
        if (/test|tfp/i.test(b.type || "")) return '<span class="roster-pill roster-pill-test">Test shoot</span>';
        return '<span class="roster-pill roster-pill-confirmed">Booked</span>';
      };
      const bookingRow = (b) => `
        <div class="dam-booking">
          <div class="dam-booking-main">
            <div class="dam-booking-name">${esc(window.bookingWho(b))} ${pillFor(b)}</div>
            <div class="dam-booking-sub">${window.isInternalEntry(b) ? esc(window.bookingWhenWhere(b) || (b.status === "meeting" ? "Time and place not set yet" : b.type || "")) : `${esc(b.type || "")}${b.duration ? " · " + esc(b.duration) : ""}`}${b.phone ? " · " + esc(b.phone) : ""}${b.email ? " · " + esc(b.email) : ""}</div>
            ${b.notes ? `<div class="dam-booking-sub"><em>${esc(b.notes)}</em></div>` : ""}
            ${window.isInternalEntry(b) ? "" : b.contractVersion === "Not Required" ? `<div class="dam-booking-sub">No contract needed</div>` : b.agreedContract
              ? `<div class="dam-booking-ok">Contract agreed · ${esc(b.agreedContract)}</div>`
              : isDecidableHold(b)
                ? `<div class="dam-booking-sub contract-sent-note">Contract sent · ${esc(b.contractVersion)} · awaiting approval</div>`
                : `<div class="dam-booking-sub">Contract · ${esc(b.contractVersion || "Pending agreement")}</div>`}
            ${isSigImage(b.sigDataUrl) ? `<img class="dam-booking-sig" src="${b.sigDataUrl}" alt="" title="Client digital signature captured at booking" />` : ""}
            ${b.links && b.links.length ? b.links.map(l => `<a class="dam-booking-link" href="${esc(l)}" target="_blank" rel="noopener noreferrer">${esc(l)} ↗</a>`).join("") : ""}
            ${b.attachments && b.attachments.length ? `<div>${b.attachments.map(att => `<a class="dam-att" href="${esc(att.dataUrl)}" download="${esc(att.name)}" target="_blank">${esc(att.name)}</a>`).join("")}</div>` : ""}
          </div>
          <div class="dam-booking-actions">
            ${b.status === "pencil" ? `<button type="button" class="linkish hold-accept" title="Take the day off the market until the contract is signed" onclick="window.holdPenciled('${dKey}', '${b.id}')">Hold the day</button>` : ""}
            ${isDecidableHold(b) ? `<button type="button" class="linkish hold-accept" onclick="window.acceptHoldBooking('${dKey}', '${b.id}')">✓ Accept</button><button type="button" class="linkish hold-reject" onclick="window.rejectHoldBooking('${dKey}', '${b.id}')">✕ Reject</button>` : ""}
            ${window.isInternalEntry(b) ? "" : `<button type="button" class="linkish" onclick="document.getElementById('closeAdminModal')?.click(); window.openPdfContractGenerator('${dKey}', '${b.id}')">Contract PDF</button>`}
            <button type="button" class="linkish" onclick="window.openEditBookingModal('${dKey}', '${b.id}')">Edit</button>
            <button type="button" class="linkish muted" onclick="window.removeBookingFromRoster('${dKey}', '${b.id}'); document.getElementById('closeAdminModal')?.click();" title="Take this booking off the calendar">Delete</button>
          </div>
        </div>`;

      modalContainer.innerHTML = `
        <div class="date-admin-modal-overlay" id="adminModalOverlay">
          <div class="date-admin-modal dam" role="dialog" aria-modal="true" aria-labelledby="damTitle">
            <button type="button" id="closeAdminModal" class="dam-close" aria-label="Close">&times;</button>
            <header class="dam-head">
              <p class="eyebrow">Manage day</p>
              <h2 class="dam-title" id="damTitle">${dateLabel}</h2>
              <div class="dam-status">${statusPill}</div>
            </header>

            <section class="dam-section" id="damNotes">
              <div class="dam-section-head"><h3>Private note</h3><span class="dam-hint">Just for you, on this device. Never shown to clients or visitors, and it does not block the day.</span></div>
              <div id="damNoteList"></div>
              <div class="dam-row" style="align-items: flex-end;">
                <label class="dam-field"><span>Remind me</span><input type="text" id="m_privateNote" maxlength="200" placeholder="e.g. Comic Con — I am away" /></label>
                <button type="button" class="dam-chip" id="addPrivateNoteBtn" style="flex: 0 0 auto;">Add note</button>
              </div>
            </section>

            <section class="dam-section">
              ${(() => {
                // The monthly test-shoot limit (v607) is for clients only; here it is a fact worth knowing, never a stop.
                const sp = window.testShootSpots(String(dKey).slice(0, 7));
                if (!sp) return "";
                const name = window.testShootMonthName(sp.monthKey);
                return `<p class="dam-limit" style="margin: 0 0 12px; padding: 8px 12px; border-radius: 8px; background: ${sp.full ? "rgba(220,38,38,0.08)" : "var(--bone)"}; border: 1px solid ${sp.full ? "rgba(220,38,38,0.3)" : "var(--line)"}; font-size: var(--font-xs); line-height: 1.5;">Test shoots in ${esc(name)}: <strong>${sp.used} of ${sp.limit}</strong> confirmed${sp.full ? " — full for clients. You can still add one here; the limit is only for them." : ` — ${sp.left} place${sp.left === 1 ? "" : "s"} left.`}</p>`;
              })()}
              <div class="dam-section-head"><h3>Mark this day</h3><span class="dam-hint">One tap. Client shoot, Workshop, Assisting and Meeting then open their details; Hold and Test shoot use the name and notes below if typed.</span></div>
              <div class="dam-chips">
                <button type="button" class="dam-chip chip-block" id="toggleBlockBtn">${blockLabel}</button>
                <button type="button" class="dam-chip chip-pencil" id="quickPencilBtn" title="They say they will book. Only you see it; the day stays open to everyone else.">Pencil in</button>
                <button type="button" class="dam-chip chip-hold" id="quickHoldBtn" title="The day is taken for them until the contract is signed. Visitors see it as taken.">Hold</button>
                <button type="button" class="dam-chip chip-booking" id="quickClientBtn" title="A client has booked. The day is taken for them, and visitors see it as booked.">Client shoot</button>
                <button type="button" class="dam-chip chip-test" id="quickTestShootBtn">Test shoot</button>
                <button type="button" class="dam-chip chip-workshop" id="quickWorkshopBtn">Workshop</button>
                <button type="button" class="dam-chip chip-assisting" id="quickAssistingBtn">Assisting</button>
                <button type="button" class="dam-chip chip-meeting" id="quickMeetingBtn" title="Someone visiting the studio to talk — or you visiting them. Clients see the day as busy.">Meeting</button>
              </div>
            </section>

            <section class="dam-section">
              <div class="dam-section-head"><h3>Add a booking</h3><span class="dam-hint">Leave the name blank to hold the date.</span></div>
              <form id="modalAddBookingForm" class="dam-form">
                <div class="dam-row">
                  <label class="dam-field"><span id="m_nameLabel">Client / model</span><input type="text" id="m_clientName" placeholder="Name or brand" /></label>
                  <label class="dam-field"><span>Status</span>
                    <select id="m_clientStatus">
                      <option value="confirmed">Confirmed booking</option>
                      <option value="tentative">Anticipated hold (shows as taken)</option>
                      <option value="workshop">Workshop attended</option>
                      <option value="assisting">Assisting another photographer</option>
                    </select>
                  </label>
                </div>
                <div class="dam-row">
                  <label class="dam-field"><span>Email</span><input type="email" id="m_clientEmail" placeholder="name@example.com" /></label>
                  <label class="dam-field"><span>Phone</span><input type="tel" id="m_clientPhone" placeholder="98765 43210" /></label>
                </div>
                <div class="dam-row">
                  <label class="dam-field"><span>Project type</span>
                    <select id="m_clientType">
                      <option value="Fashion Editorial">Fashion Editorial</option>
                      <option value="Fitness &amp; Athletic">Fitness &amp; Athletic</option>
                      <option value="Sports Action">Sports Action</option>
                      <option value="Commercial Campaign">Commercial Campaign</option>
                      <option value="Portfolio">Portfolio</option>
                      <option value="Selective Collaboration (TFP)">Test shoot / TFP</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label class="dam-field"><span>Duration</span>
                    <select id="m_clientDuration">
                      <option value="Full Day">Full day</option>
                      <option value="Half Day (Morning)">Half day · morning (9 AM – 1 PM)</option>
                      <option value="Half Day (Afternoon)">Half day · afternoon (2 PM – 6 PM)</option>
                      <option value="Half Day (Flexible)">Half day · flexible hours</option>
                    </select>
                  </label>
                </div>
                <p class="dam-hint">A booking, hold or test shoot shows visitors the whole date as booked, even for a half day; only you see which half is taken. A test shoot is a morning unless you pick the afternoon.</p>
                <div class="dam-row" id="m_roleRow" hidden>
                  <label class="dam-field"><span>Their role</span><select id="m_requesterRole">${window.testShootRoleOptions("")}</select></label>
                </div>
                <label class="dam-field"><span>Contract</span>
                  <select id="m_clientContractVersion" data-contract-select="1" data-pending="1" data-custom="1" data-prev-value="Pending Agreement">${contractVersionOptionsHtml({ selected: "Pending Agreement", pending: true })}</select>
                </label>
                <label class="dam-field"><span>Reference link</span><input type="url" id="m_clientLinks" placeholder="Drive, Pinterest, moodboard…" /></label>
                <label class="dam-field"><span>Notes</span><textarea id="m_clientNotes" rows="2" placeholder="Call time, wardrobe, anything to remember"></textarea></label>
                <div class="dam-actions">
                  <button type="submit" class="admin-cal-btn primary">Add booking</button>
                  <button type="button" class="admin-cal-btn" id="draftContractBtn" title="Prepare an A4 contract PDF from the details above, without adding a booking">Draft contract PDF</button>
                  <!-- The way out without adding anything, as × at the top does (the owner, Oct 8 2026: "there should be a cancel button"). -->
                  <button type="button" class="admin-cal-btn dam-cancel" id="damCancelBtn" onclick="document.getElementById('closeAdminModal')?.click()">Cancel</button>
                </div>
              </form>
            </section>

            ${status.bookings.length ? `
              <section class="dam-section">
                <div class="dam-section-head"><h3>On this day</h3><span class="dam-hint">${status.bookings.length} booking${status.bookings.length > 1 ? "s" : ""}</span></div>
                <div class="dam-list">${status.bookings.map(bookingRow).join("")}</div>
              </section>
            ` : ""}
          </div>
        </div>
      `;

      $("#closeAdminModal")?.addEventListener("click", () => modalContainer.innerHTML = "");
      // A contract for someone who never booked online: whatever is typed in
      // the form seeds the PDF generator, nothing is added to the calendar.
      $("#draftContractBtn")?.addEventListener("click", () => {
        const typed = {
          name: $("#m_clientName").value.trim(),
          email: $("#m_clientEmail").value.trim(),
          phone: $("#m_clientPhone")?.value.trim() || "",
          type: $("#m_clientType").value,
          duration: $("#m_clientDuration")?.value || "Full Day",
          status: $("#m_clientStatus")?.value || "confirmed",
          notes: $("#m_clientNotes").value.trim()
        };
        const ver = $("#m_clientContractVersion")?.value;
        if (ver && ver !== "Pending Agreement" && ver !== "Custom Contract" && ver !== "Not Required") typed.contractVersion = ver;
        modalContainer.innerHTML = "";
        window.openPdfContractGenerator(dKey, typed);
      });
      $("#adminModalOverlay")?.addEventListener("click", (e) => {
        if (e.target.id === "adminModalOverlay") modalContainer.innerHTML = "";
      });

      $("#toggleBlockBtn")?.addEventListener("click", () => {
        toggleCalDateBlock(dKey);
        toast(`Availability updated for ${dKey}.`);
        modalContainer.innerHTML = "";
        renderAdminGrid();
      });

      $("#quickPencilBtn")?.addEventListener("click", () => {
        markThenDetail({ name: $("#m_clientName").value.trim() || "Someone interested", type: $("#m_clientType").value.trim() || "Shoot", notes: $("#m_clientNotes").value.trim(), status: "pencil", isTentative: false, agreedToTerms: false, email: $("#m_clientEmail").value.trim(), phone: ($("#m_clientPhone")?.value || "").trim() }, `${dKey} penciled in — add who it is. Only you see it; the day stays open to others.`);
      });

      $("#quickHoldBtn")?.addEventListener("click", () => {
        markThenDetail({ name: $("#m_clientName").value.trim() || "Anticipated Client Hold", type: $("#m_clientType").value.trim() || "Tentative Hold", notes: $("#m_clientNotes").value.trim(), isTentative: true, status: "tentative", contractVersion: "Pending Agreement", agreedToTerms: false, email: $("#m_clientEmail").value.trim(), phone: ($("#m_clientPhone")?.value || "").trim() }, `${dKey} held — visitors see it as taken until you release it. Add who it is.`);
      });

      /* A client has booked (Dec 2026, the owner: "shouldn't it have blocked for a client"): the day is taken for them,
         as a confirmed booking whose contract is still to be agreed, and visitors see it as booked. Only the form's
         session, project type, name and contact are used if typed; the name is asked for next. A test-shoot type
         picked in the form makes a test shoot, which has its own chip, so it is not carried over. */
      $("#quickClientBtn")?.addEventListener("click", () => {
        const typed = $("#m_clientType").value.trim();
        markThenDetail({
          name: $("#m_clientName").value.trim() || "Client Booking",
          type: !typed || window.isTestShootType(typed) ? "Shoot" : typed,
          duration: $("#m_clientDuration")?.value || "Full Day",
          notes: $("#m_clientNotes").value.trim(),
          isTentative: false, status: "confirmed", contractVersion: "Pending Agreement", agreedToTerms: false,
          email: $("#m_clientEmail").value.trim(), phone: ($("#m_clientPhone")?.value || "").trim()
        }, `${dKey} booked for a client. Visitors see it as taken. Add who it is.`);
      });

      /* The studio's own days (v592): one tap marks the day, then its own form
         opens for the details — what, who, where, when — with no contract
         asked for. Closing it keeps the mark. */
      const paintNotes = () => {
        const box = $("#damNoteList");
        if (!box) return;
        box.innerHTML = window.privateNotesFor(dKey).map((n) => `
          <div class="dam-private-note"><span>📝 ${esc(n.text)}</span><button type="button" class="linkish" data-note="${esc(n.id)}" aria-label="Delete this note">Delete</button></div>`).join("");
        box.querySelectorAll("[data-note]").forEach((btn) => btn.addEventListener("click", () => {
          window.removePrivateNote(dKey, btn.dataset.note);
          paintNotes(); renderAdminGrid();
        }));
      };
      const addNote = () => {
        const inp = $("#m_privateNote");
        if (!inp || !inp.value.trim()) { inp?.focus(); return; }
        if (!window.addPrivateNote(dKey, inp.value)) { toast("Could not save the note — this browser is out of storage."); return; }
        inp.value = "";
        paintNotes(); renderAdminGrid();
      };
      $("#addPrivateNoteBtn")?.addEventListener("click", addNote);
      $("#m_privateNote")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addNote(); } });
      paintNotes();

      const markThenDetail = (entry, said) => {
        const nb = addCalBooking(dKey, { isTentative: false, contractVersion: "Not Required", agreedToTerms: false, ...entry });
        toast(said);
        renderAdminGrid();
        renderRoster();
        updateAdminReminders();
        window.openEditBookingModal(dKey, nb.id);
      };
      $("#quickWorkshopBtn")?.addEventListener("click", () => {
        markThenDetail({ name: $("#m_clientName").value.trim() || "Workshop Day", type: "Workshop Attended", notes: $("#m_clientNotes").value.trim(), status: "workshop" }, `Workshop marked for ${dKey} — add its details.`);
      });
      $("#quickAssistingBtn")?.addEventListener("click", () => {
        markThenDetail({ name: $("#m_clientName").value.trim() || "Assisting Work", type: "Assisting Photographer", notes: $("#m_clientNotes").value.trim(), status: "assisting" }, `Assisting day marked for ${dKey} — add its details.`);
      });
      $("#quickMeetingBtn")?.addEventListener("click", () => {
        markThenDetail({ name: $("#m_clientName").value.trim() || "Meeting", type: "Meeting", notes: $("#m_clientNotes").value.trim(), status: "meeting", meetWhere: "studio", email: $("#m_clientEmail").value.trim(), phone: ($("#m_clientPhone")?.value || "").trim() }, `Meeting marked for ${dKey} — clients see the day as busy.`);
      });

      // A test shoot's person is whoever asked for it: the label says so, and their role is asked.
      const syncWhoFields = () => {
        const tfp = window.isTestShootType($("#m_clientType")?.value);
        const lab = $("#m_nameLabel"), box = $("#m_clientName"), row = $("#m_roleRow");
        if (lab) lab.textContent = tfp ? "Requested by" : "Client / model";
        if (box) box.placeholder = tfp ? "Model, designer, brand or make-up artist" : "Name or brand";
        if (row) row.hidden = !tfp;
        // A test shoot holds half a date: the session offered is the morning until you pick otherwise, and goes back to a
        // full day if the type is changed away again without the session having been touched.
        const dur = $("#m_clientDuration");
        if (dur) {
          if (tfp && dur.value === "Full Day") { dur.value = "Half Day (Morning)"; dur.dataset.auto = "1"; }
          else if (!tfp && dur.dataset.auto === "1" && dur.value === "Half Day (Morning)") { dur.value = "Full Day"; delete dur.dataset.auto; }
        }
      };
      $("#m_clientDuration")?.addEventListener("change", (e) => { delete e.currentTarget.dataset.auto; });
      $("#m_clientType")?.addEventListener("change", syncWhoFields);
      syncWhoFields();

      $("#quickTestShootBtn")?.addEventListener("click", () => {
        // No name typed: "Test shoot", not a made-up client. And no contract is
        // signed by tapping — it used to stamp the archived V3.7 on every one (v591).
        const clientName = $("#m_clientName").value.trim() || "Test shoot";
        const notes = $("#m_clientNotes").value.trim() || "Booked for Test Shoot / TFP Collaboration.";
        addCalBooking(dKey, { name: clientName, requesterRole: $("#m_requesterRole")?.value || "", type: "Selective Collaboration (TFP)", notes: notes, isTentative: false, status: "confirmed", contractVersion: "Pending Agreement", agreedToTerms: false });
        toast(`📸 Test Shoot marked for ${dKey}! (Appears as Test Shoot in Blue)`);
        modalContainer.innerHTML = "";
        renderAdminGrid();
        renderRoster();
        updateAdminReminders();
      });

      $("#modalAddBookingForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const rawName = $("#m_clientName").value.trim();
        const email = $("#m_clientEmail").value.trim();
        const phone = $("#m_clientPhone")?.value.trim() || "";
        const type = $("#m_clientType").value.trim() || "General Shoot";
        const duration = $("#m_clientDuration")?.value || "Full Day";
        const statusVal = $("#m_clientStatus")?.value || "confirmed";
        const isTentative = (statusVal === "tentative");
        const isWorkshop = (statusVal === "workshop");
        const isAssisting = (statusVal === "assisting");
        const isTestShoot = window.isTestShootType(type);
        const name = rawName || (isWorkshop ? "Workshop Day" : isAssisting ? "Assisting Work" : isTentative ? "Anticipated Client Hold" : isTestShoot ? "Test shoot" : "Client Booking");
        const rawLink = $("#m_clientLinks").value.trim();
        const notes = $("#m_clientNotes").value.trim();
        const contractVersion = $("#m_clientContractVersion")?.value || "Pending Agreement";
        const agreedToTerms = contractVersion !== "Pending Agreement" && contractVersion !== "Not Required";

        const links = rawLink ? [rawLink] : [];
        addCalBooking(dKey, { name, requesterRole: isTestShoot ? ($("#m_requesterRole")?.value || "") : "", email, phone, type, duration, isTentative, status: statusVal, links, notes, contractVersion, agreedToTerms });
        toast(isWorkshop ? `Workshop day marked for ${dKey}.` : isAssisting ? `Assisting work marked for ${dKey}.` : isTentative ? `${dKey} held for ${name} — visitors see it as taken.` : `Booking confirmed for ${name} on ${dKey}.`);
        modalContainer.innerHTML = "";
        renderAdminGrid();
        renderRoster();
        updateAdminReminders();
      });
    }

    $("#adminCalPrev")?.addEventListener("click", () => {
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      renderAdminGrid();
    });
    $("#adminCalNext")?.addEventListener("click", () => {
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
      renderAdminGrid();
    });
    $("#adminCalToday")?.addEventListener("click", () => {
      calYear = new Date().getFullYear();
      calMonth = new Date().getMonth();
      renderAdminGrid();
    });
    $("#adminCalNewBookingBtn")?.addEventListener("click", () => {
      const targetDate = prompt("Enter booking date (YYYY-MM-DD):", getCalDateKey(new Date()));
      if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())) {
        openDateAdminModal(targetDate.trim());
      }
    });
    $("#adminCalExportBtn")?.addEventListener("click", exportBookingsCsv);
    $("#adminCalResetBtn")?.addEventListener("click", () => {
      const blockedAhead = Object.keys((window.WPS_DATA.CALENDAR_SETTINGS || {}).customBlockedDates || {}).filter((d) => d >= getCalDateKey(new Date())).length;
      if (confirm(`Clear every date you have blocked or opened by hand? Weekdays go back to closed and weekends to open.${blockedAhead ? `\n\nThis also reopens ${blockedAhead} weekend${blockedAhead === 1 ? "" : "s"} you blocked from today on.` : ""}`)) {
        // Every date it clears counts as changed now, so the reset reaches
        // the other devices instead of losing to their older copies.
        const cal = window.WPS_DATA.CALENDAR_SETTINGS;
        const now = Date.now();
        cal.dateStamps = cal.dateStamps || {};
        Object.keys({ ...(cal.customBlockedDates || {}), ...(cal.customOpenedDates || {}) }).forEach((d) => { cal.dateStamps[d] = now; });
        cal.customBlockedDates = {};
        cal.customOpenedDates = {};
        markUnpublished("calendar");
        // Said only when it was kept (saveCalendarSettings says why if not).
        if (saveCalendarSettings()) toast("Every hand-set date cleared on this device. Publish to show it on the site.");
        renderAdminGrid();
      }
    });

    // Publishing the calendar is the only way a booking taken on this device
    // becomes visible to visitors: data.js is what every browser reads, and
    // saveCalendarSettings() only writes this device's localStorage.
    // One button per schedule in PACKAGE_SCHEDULES; the choice is saved with
    // the calendar settings and published with them.
    const payBtns = [[$("#adminPay5050Btn"), "5050"], [$("#adminPay503020Btn"), "503020"], [$("#adminPay50301010Btn"), "50301010"]];
    const updateAdminPayBtns = () => {
      const on = getPackageScheduleKey();
      payBtns.forEach(([b, key]) => {
        if (!b) return;
        b.classList.toggle("is-on", on === key);
        b.setAttribute("aria-pressed", String(on === key));
      });
    };
    updateAdminPayBtns();
    payBtns.forEach(([b, key]) => {
      if (!b) return;
      b.addEventListener("click", () => {
        window.WPS_DATA.CALENDAR_SETTINGS.paymentScheduleType = key;
        markUnpublished("calendar");
        saveCalendarSettings();
        updateAdminPayBtns();
        toast(`Default Studio Payment Terms set to ${PACKAGE_SCHEDULES[key].label}. Publish to show it on the site.`);
      });
    });

    // Campaign / production payment schedule — a separate switch from the
    // package terms above, because a production brief carries no package:
    // its figures are quoted on the proposal, and this only decides which
    // split the brief form shows and the enquiry email records.
    const prodScheduleBtns = [[$("#adminProd503020Btn"), "503020"], [$("#adminProd50301010Btn"), "50301010"]];
    const updateAdminProdBtns = () => {
      const on = getProductionSchedule().key;
      prodScheduleBtns.forEach(([b, key]) => {
        if (!b) return;
        b.classList.toggle("is-on", on === key);
        b.setAttribute("aria-pressed", String(on === key));
      });
    };
    updateAdminProdBtns();
    prodScheduleBtns.forEach(([b, key]) => {
      if (!b) return;
      b.addEventListener("click", () => {
        window.WPS_DATA.CALENDAR_SETTINGS.productionScheduleType = key;
        markUnpublished("calendar");
        saveCalendarSettings();
        updateAdminProdBtns();
        toast(`Campaign / production payment terms set to ${PRODUCTION_SCHEDULES[key].label}. Publish to show it on the site.`);
      });
    });

    // Test shoots per month (v607): the panel in Settings. Every change is
    // stamped (at) so the newer side wins when two devices disagree, kept on this
    // computer, and goes live with the next calendar publish.
    {
      const longMonth = (k) => { const m = /^(\d{4})-(\d{2})$/.exec(k || ""); return m ? new Date(+m[1], +m[2] - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : k; };
      const num = (v) => { const n = Number(v); return String(v).trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 99 ? n : null; };
      const read = () => {
        const l = window.WPS_DATA.CALENDAR_SETTINGS.testShootLimits;
        return { default: l && Number.isInteger(l.default) ? l.default : null, months: Object.fromEntries(Object.entries((l && l.months) || {}).filter(([k, v]) => /^\d{4}-\d{2}$/.test(k) && Number.isInteger(v))) };
      };
      // The line under the panel says whether the last change is kept: green once saved, amber while an edit is waiting for Update.
      const say = (text, saved) => { const el = $("#tsLimitStatus"); if (el) { el.textContent = text; el.style.color = saved ? "#059669" : "#b45309"; } };
      const write = (next, said) => {
        window.WPS_DATA.CALENDAR_SETTINGS.testShootLimits = { default: next.default, months: next.months, at: Date.now() };
        markUnpublished("calendar");
        const kept = saveCalendarSettings();
        paint();
        if (kept && said) say(`✓ ${said} Saved on this computer. Press Publish now to show it on the site.`, true);
      };
      const paint = () => {
        const cur = read();
        const def = $("#tsLimitDefault");
        if (def && document.activeElement !== def) def.value = cur.default === null ? "" : String(cur.default);
        const list = $("#tsLimitMonths");
        if (list) {
          const keys = Object.keys(cur.months).sort();
          list.innerHTML = keys.length ? keys.map((k) => `<div class="ts-row">
              <span>${esc(longMonth(k))}</span>
              <input type="number" class="ts-month-n" data-month="${esc(k)}" min="0" max="99" step="1" value="${cur.months[k]}" aria-label="Test shoots in ${esc(longMonth(k))}" />
              <button type="button" class="linkish muted ts-month-x" data-month="${esc(k)}" aria-label="Use the usual number for ${esc(longMonth(k))}">Remove</button>
            </div>`).join("") : `<p class="studio-note">None yet: every month uses the number above.</p>`;
          const saveRow = (k) => {
            const inp = list.querySelector(`.ts-month-n[data-month="${k}"]`); if (!inp) return;
            const n = num(inp.value), now = read();
            if (n === null) { toast("Type a whole number from 0 to 99 for that month."); say("Not saved yet — use a whole number from 0 to 99.", false); return; }
            now.months[k] = n; write(now, `${longMonth(k)} set to ${n}.`);
          };
          list.querySelectorAll(".ts-month-n").forEach((inp) => inp.addEventListener("change", () => saveRow(inp.dataset.month)));
          list.querySelectorAll(".ts-month-x").forEach((b) => b.addEventListener("click", () => {
            const now = read(); delete now.months[b.dataset.month]; write(now, `${longMonth(b.dataset.month)} goes back to the usual number.`);
          }));
        }
        const ov = $("#tsLimitOverview");
        if (ov) {
          const base = new Date(); base.setDate(1);
          const rows = [];
          for (let i = 0; i < 3; i++) {
            const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
            const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
            const used = window.confirmedTestShootsIn(k), sp = window.testShootSpots(k);
            // A dot per place, filled when taken; the words say the same for a long list or no limit.
            const what = !sp ? `${used} confirmed`
              : sp.limit === 0 ? `none planned${used ? ` · ${used} added by you` : ""}`
              : sp.limit > 8 ? `${used} of ${sp.limit}`
              : `<span class="ts-dots" role="img" aria-label="${used} of ${sp.limit} places taken">${"●".repeat(Math.min(used, sp.limit))}${"○".repeat(Math.max(0, sp.limit - used))}</span>${used > sp.limit ? ` +${used - sp.limit} by you` : ""}${sp.full ? ` <strong class="ts-full">full</strong>` : ""}`;
            rows.push(`<div class="ts-row"><span>${esc(d.toLocaleDateString("en-IN", { month: "long" }))}</span><span>${what}</span></div>`);
          }
          ov.innerHTML = rows.join("");
        }
      };
      const saveDefault = () => {
        const raw = ($("#tsLimitDefault")?.value || "").trim(), n = num(raw), now = read();
        if (raw !== "" && n === null) { toast("Use a whole number from 0 to 99, or leave it empty for no limit."); say("Not saved yet — use a whole number from 0 to 99, or leave it empty.", false); return; }
        if (n === now.default) return;
        now.default = n; write(now, n === null ? "No limit on most months." : `Most months: ${n} test shoot${n === 1 ? "" : "s"}.`);
      };
      // − and +: from "no limit", either one starts at 1.
      const stepDefault = (by) => {
        const now = read();
        const n = now.default === null ? 1 : Math.max(0, Math.min(99, now.default + by));
        if (n === now.default) return;
        now.default = n; write(now, `Most months: ${n} test shoot${n === 1 ? "" : "s"}.`);
      };
      $("#tsLimitDefault")?.addEventListener("change", saveDefault);
      $("#tsLimitDown")?.addEventListener("click", () => stepDefault(-1));
      $("#tsLimitUp")?.addEventListener("click", () => stepDefault(1));
      $("#tsLimitAddBtn")?.addEventListener("click", () => {
        const k = ($("#tsLimitMonthNew")?.value || "").trim(); const n = num($("#tsLimitMonthNewN")?.value ?? "");
        if (!/^\d{4}-\d{2}$/.test(k)) { toast("Pick the month first."); return; }
        if (n === null) { toast("Type how many test shoots that month — a whole number from 0 to 99."); return; }
        const now = read(); now.months[k] = n; write(now, `${longMonth(k)} set to ${n}.`);
        $("#tsLimitMonthNew").value = ""; $("#tsLimitMonthNewN").value = "";
      });
      paint();
      window.paintTestShootLimits = paint;
    }

    /* What the booking page offers (the owner, Dec 2026: "customize desired project type, session duration — full and
       half day — and deliverables"): the project types a client can pick, whether each of the three session lengths is
       offered and what it adds to or takes off a paid booking, and the extra deliverables a client may tick. Kept in
       CALENDAR_SETTINGS.bookingOptions (bkoptClean, in app.js, says what a valid one is) with the same stamp and the
       same newer-wins merge as the monthly test-shoot limits above: kept on this computer as it is changed, live with the
       next publish. Only the CHANGES are stored, so with nothing changed the booking page is exactly what it was.
       The card is added to the Booking page tab here, in code, so it needs nothing in the page's own markup. */
    {
      const pane = document.getElementById("studioPane_booking-page");
      if (pane && window.bkoptGet) {
        document.getElementById("bookOptsCard")?.remove();
        const card = document.createElement("section");
        card.id = "bookOptsCard";
        card.className = "studio-card bko";
        card.setAttribute("aria-labelledby", "bookOptsTitle");
        pane.appendChild(card);
        const LIM = window.BKOPT_LIMITS;
        // The line under the card says whether the last change is kept: green once saved, amber while something is wrong.
        const say = (text, saved) => { const el = $("#bkoStatus"); if (el) { el.textContent = text; el.style.color = saved ? "#059669" : "#b45309"; } };
        // A refusal is said twice: in a pop-up, and on the line under the card so it is still there after the pop-up goes
        // (otherwise the line keeps the last green "added" and looks as if the refused change had been kept).
        const refuse = (text) => { toast(text); say(text, false); };
        const commit = (next, said) => {
          window.WPS_DATA.CALENDAR_SETTINGS.bookingOptions = window.bkoptClean({ ...next, at: Date.now() });
          markUnpublished("calendar");
          const kept = saveCalendarSettings();
          paint();
          if (kept && said) say(`✓ ${said} Saved on this computer. Press Publish now to show it on the site.`, true);
        };
        // What is on screen, read back into the stored shape (the cleaner makes it safe).
        const read = () => {
          const types = { hidden: [], labels: {}, custom: [] };
          card.querySelectorAll("[data-bko-type]").forEach((row) => {
            const v = row.dataset.bkoType, on = row.querySelector("input[type=checkbox]"), name = (row.querySelector("input[type=text]").value || "").trim();
            const def = (window.BKOPT_TYPES.find(([k]) => k === v) || [])[1] || "";
            if (!on.disabled && !on.checked) types.hidden.push(v);
            if (name && name !== def) types.labels[v] = name;
          });
          card.querySelectorAll("[data-bko-custom]").forEach((row) => { const t = (row.querySelector("input").value || "").trim(); if (t) types.custom.push(t); });
          const sessions = { adjust: {}, hidden: [] };
          card.querySelectorAll("[data-bko-session]").forEach((row) => {
            const k = row.dataset.bkoSession, raw = (row.querySelector("input[type=number]").value || "").trim();
            if (!row.querySelector("input[type=checkbox]").checked) sessions.hidden.push(k);
            sessions.adjust[k] = raw === "" ? 0 : Number(raw);
          });
          const addons = [...card.querySelectorAll("[data-bko-addon]")].map((row) => ({ id: row.dataset.bkoAddon, label: row.querySelector("input[type=text]").value, price: row.querySelector("input[type=number]").value, each: row.querySelector("input[type=checkbox]").checked }));
          return { types, sessions, addons };
        };
        // Something typed that would be thrown away on save is said out loud instead, and nothing is saved until it is put right.
        const problem = () => {
          for (const row of card.querySelectorAll("[data-bko-custom]")) if (!(row.querySelector("input").value || "").trim()) return "Type the project type, or press Remove.";
          for (const row of card.querySelectorAll("[data-bko-session]")) {
            const raw = (row.querySelector("input[type=number]").value || "").trim();
            if (raw !== "" && (!Number.isFinite(Number(raw)) || Math.abs(Number(raw)) > LIM.money)) return `Use a whole number of rupees for the price change (up to ${LIM.money.toLocaleString("en-IN")}), or leave it empty for no change.`;
          }
          for (const row of card.querySelectorAll("[data-bko-addon]")) {
            const label = (row.querySelector("input[type=text]").value || "").trim(), price = Number(row.querySelector("input[type=number]").value);
            if (!label) return "Give the extra a name, or press Remove.";
            if (!Number.isFinite(price) || price <= 0 || price > LIM.money) return `Give “${label}” a price above ₹0 (up to ${LIM.money.toLocaleString("en-IN")}).`;
          }
          return "";
        };
        const typeRow = ([v, d]) => {
          const o = window.bkoptGet(), locked = window.BKOPT_LOCKED_TYPES.includes(v), name = o.types.labels[v] || d, on = !o.types.hidden.includes(v);
          return `<div class="bko-row" data-bko-type="${esc(v)}">
            <label class="bko-on"><input type="checkbox"${on ? " checked" : ""}${locked ? " disabled" : ""} aria-label="Offer ${esc(d)}" /><span>${locked ? "Always on" : "Offer"}</span></label>
            <input type="text" class="bko-input" value="${esc(name)}" maxlength="${LIM.typeLabel}" aria-label="Wording for ${esc(d)}" />
            ${name !== d ? `<small class="bko-std">standard: ${esc(d)}</small>` : ""}
          </div>`;
        };
        const paint = () => {
          const o = window.bkoptGet();
          const sessRow = (s) => {
            const a = o.sessions.adjust[s.key] || 0;
            return `<div class="bko-row" data-bko-session="${s.key}">
              <label class="bko-on"><input type="checkbox"${o.sessions.hidden.includes(s.key) ? "" : " checked"} aria-label="Offer ${esc(s.name)}" /><span>${esc(s.label)}</span></label>
              <label class="bko-money"><span>Price change ₹</span><input type="number" class="bko-input bko-num" step="100" value="${a || ""}" placeholder="0" aria-label="Price change for ${esc(s.name)}, in rupees" /></label>
            </div>`;
          };
          const addonRow = (a) => `<div class="bko-row" data-bko-addon="${esc(a.id)}">
            <input type="text" class="bko-input" value="${esc(a.label)}" maxlength="${LIM.addonLabel}" aria-label="Name of the extra" />
            <label class="bko-money"><span>₹</span><input type="number" class="bko-input bko-num" min="1" step="100" value="${a.price}" aria-label="Price of ${esc(a.label)}, in rupees" /></label>
            <label class="bko-on bko-each"><input type="checkbox"${a.each ? " checked" : ""} aria-label="${esc(a.label)}: charged ${window.addonUnit(a.label)} after the shoot, with nothing to tick at booking" /><span>Charged ${window.addonUnit(a.label)}, after the shoot (nothing to tick)</span></label>
            <button type="button" class="linkish muted" data-bko-del="addon">Remove</button>
          </div>`;
          card.innerHTML = `
            <h3 id="bookOptsTitle">What the booking page offers</h3>
            <p class="studio-note">Choose the project types, the session lengths and the extra deliverables a client sees. A price change here moves the quote, the 50/50 payment split, the emailed summary and the contract with it. Nothing here touches test shoots or campaign briefs.</p>

            <h4 class="bko-h">Desired project type</h4>
            <p class="studio-note">Tick the ones to offer and reword any you like. Test shoot and Other stay on (Other lets a client describe the project in their own words).</p>
            ${window.BKOPT_TYPES.map(typeRow).join("")}
            ${o.types.custom.map((c) => `<div class="bko-row" data-bko-custom="1"><span class="bko-tag">Yours</span><input type="text" class="bko-input" value="${esc(c)}" maxlength="${LIM.typeLabel}" aria-label="Your own project type" /><button type="button" class="linkish muted" data-bko-del="custom">Remove</button></div>`).join("")}
            <div class="bko-row bko-new">
              <input type="text" id="bkoNewType" class="bko-input" maxlength="${LIM.typeLabel}" placeholder="Add a project type of your own" aria-label="A project type to add" />
              <button type="button" class="admin-cal-btn" id="bkoAddType">Add</button>
            </div>

            <h4 class="bko-h">Full day and half day</h4>
            <p class="studio-note">The times stay as they are. Choose whether each is offered, and what it adds to (or, with a minus sign, takes off) the package price of a paid booking. Leave it empty for the package price as listed. “Flexible” and a custom call time carry no change.</p>
            ${window.BKOPT_SESSIONS.map(sessRow).join("")}

            <h4 class="bko-h">Extra deliverables</h4>
            <p class="studio-note">Things a client can add to their package, each with its price. They are added to the quote and named in the email and the contract. Where clients only know after the shoot how many they want, tick “after the shoot”: the booking page and contract then state the price, with nothing to tick. A client can also type something else they want, which you quote by email.</p>
            ${o.addons.length ? o.addons.map(addonRow).join("") : `<p class="studio-note">None yet. Add one below, for example “10 more retouched photos”.</p>`}
            <div class="bko-row bko-new">
              <input type="text" id="bkoNewAddonLabel" class="bko-input" maxlength="${LIM.addonLabel}" placeholder="Add an extra, e.g. 10 more retouched photos" aria-label="An extra deliverable to add" />
              <label class="bko-money"><span>₹</span><input type="number" id="bkoNewAddonPrice" class="bko-input bko-num" min="1" step="100" placeholder="Price" aria-label="Its price, in rupees" /></label>
              <button type="button" class="admin-cal-btn" id="bkoAddAddon">Add</button>
            </div>

            <div class="bko-foot">
              <span id="bkoStatus" role="status">Saved on this computer as you change it. Press Publish now to show it on the site.</span>
              <button type="button" class="linkish muted" id="bkoReset">Put everything back to standard</button>
            </div>`;
        };
        // One set of listeners on the card: it is painted again after every change.
        card.addEventListener("change", (e) => {
          if (!e.target.matches("input") || e.target.closest(".bko-new")) return;
          const bad = problem();
          if (bad) { toast(bad); say(`Not saved yet — ${bad}`, false); return; }
          commit(read(), "Kept.");
        });
        card.addEventListener("click", (e) => {
          const del = e.target.closest("[data-bko-del]");
          if (del) { del.closest(".bko-row").remove(); const bad = problem(); if (bad) { paint(); refuse(bad); return; } commit(read(), "Removed."); return; }
          if (e.target.closest("#bkoAddType")) {
            const t = ($("#bkoNewType")?.value || "").replace(/\s+/g, " ").trim();
            if (!t) { refuse("Type the project type to add first."); return; }
            if (window.bkoptTypeList().some((x) => x.label.toLowerCase() === t.toLowerCase() || x.value.toLowerCase() === t.toLowerCase())) { refuse("That one is already on the list."); return; }
            if (window.bkoptGet().types.custom.length >= LIM.custom) { refuse(`Up to ${LIM.custom} of your own project types.`); return; }
            const bad = problem(); if (bad) { refuse(bad); return; }
            const cur = read(); cur.types.custom.push(t); commit(cur, `“${t}” added.`);
            return;
          }
          if (e.target.closest("#bkoAddAddon")) {
            const label = ($("#bkoNewAddonLabel")?.value || "").replace(/\s+/g, " ").trim(), price = Number($("#bkoNewAddonPrice")?.value);
            if (!label) { refuse("Type what the extra is first."); return; }
            if (!Number.isFinite(price) || price <= 0 || price > LIM.money) { refuse("Give it a price above ₹0."); return; }
            if (window.bkoptGet().addons.length >= LIM.addons) { refuse(`Up to ${LIM.addons} extras.`); return; }
            const bad = problem(); if (bad) { refuse(bad); return; }
            const cur = read(); cur.addons.push({ label, price }); commit(cur, `“${label}” added at ₹${price.toLocaleString("en-IN")}.`);
            return;
          }
          if (e.target.closest("#bkoReset")) {
            if (!confirm("Put the project types, session lengths and extra deliverables back to the standard ones? Anything you have set here is lost.")) return;
            commit({}, "Back to the standard lists.");
          }
        });
        card.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" || !e.target.matches("input")) return;
          e.preventDefault();
          const add = e.target.closest(".bko-new")?.querySelector("button");
          if (add) add.click(); else e.target.blur();
        });
        paint();
      }
    }

    renderAdminPackagesEditor();
    renderAdminGrid();
    renderRoster();
    wireRememberDates(() => renderAdminGrid());
    // The per-line type rows, and the way back if a choice turns out wrong.
    if (typeof window.renderPdfTypeEditor === "function") window.renderPdfTypeEditor();
    if (typeof window.renderPdfBorderEditor === "function") window.renderPdfBorderEditor();
    document.getElementById("pdfTypeReset")?.addEventListener("click", () => {
      if (!confirm("Put every line of the PDF back to how it started? Anything you have set here is lost.")) return;
      const cur = getPortfolioPdfSettings();
      localStorage.setItem("wps_portfolio_pdf", JSON.stringify({ ...cur, type: window.defaultPdfType(), border: { ...window.DEFAULT_PDF_BORDER } }));
      stampSetting("wps_portfolio_pdf");
      window.renderPdfTypeEditor();
      window.renderPdfBorderEditor();
      toast("Every line is back to the original. Press Publish now to use it on the site.");
    });

    /* The four tabs. The one in use is kept in the address (#prices, #booking-page, #studio), so a repaint or a
       reload comes back to it. */
    const TAB_KEYS = ["calendar", "prices", "booking-page", "studio"];
    const showStudioTab = (key) => {
      TAB_KEYS.forEach((k) => {
        const pane = document.getElementById(`studioPane_${k}`), btn = document.getElementById(`studioTab_${k}`);
        if (pane) pane.hidden = k !== key;
        if (btn) { btn.classList.toggle("is-on", k === key); btn.setAttribute("aria-selected", String(k === key)); }
      });
      document.querySelectorAll("[data-studio-only]").forEach((el) => { el.hidden = el.dataset.studioOnly !== key; });
    };
    document.querySelectorAll("[data-studio-tab]").forEach((b) => b.addEventListener("click", () => {
      commitPrices();
      const key = b.dataset.studioTab;
      try { history.replaceState(history.state, "", location.pathname + location.search + (key === "calendar" ? "" : `#${key}`)); } catch (e) {}
      showStudioTab(key);
    }));
    const hashKey = location.hash === "#portfolio-pdf" ? "studio" : location.hash.slice(1);
    showStudioTab(TAB_KEYS.includes(hashKey) ? hashKey : "calendar");
    window.wireYourStudio?.();

    $("#calKeyAll")?.addEventListener("click", (e) => {
      const all = $("#calLegendAll"); if (!all) return;
      all.hidden = !all.hidden;
      e.currentTarget.setAttribute("aria-expanded", String(!all.hidden));
      e.currentTarget.textContent = all.hidden ? "All colours" : "Fewer colours";
    });

    // Promo and invite codes: each list opens under the two cards.
    const openCodes = (kind, open) => {
      const body = document.getElementById(`admin${kind}Body`), btn = document.querySelector(`[data-code-open="${kind}"]`);
      if (body) body.hidden = !open;
      if (btn) { btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? "Close" : "Open"; }
      if (open && body) body.scrollIntoView({ block: "nearest" });
    };
    document.querySelectorAll("[data-code-open]").forEach((b) => b.addEventListener("click", () => openCodes(b.dataset.codeOpen, b.getAttribute("aria-expanded") !== "true")));
    document.querySelectorAll("[data-code-add]").forEach((b) => b.addEventListener("click", () => {
      openCodes(b.dataset.codeAdd, true);
      window[`addNewAdmin${b.dataset.codeAdd}Code`]();
    }));

    // The price table: kept as it is changed.
    const prices = $("#studio-prices");
    prices?.addEventListener("change", (e) => { if (e.target.matches("input, textarea")) commitPrices(); });
    prices?.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input, textarea")) { e.preventDefault(); e.target.blur(); } });
    prices?.addEventListener("click", (e) => {
      const fee = e.target.closest(".pk-seg button");
      if (fee) {
        const cell = fee.closest(".pk-studio"), input = cell.querySelector("input");
        cell.dataset.mode = fee.dataset.fee;
        cell.querySelectorAll(".pk-seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === fee)));
        input.disabled = fee.dataset.fee !== "own";
        if (fee.dataset.fee === "own" && !(Number(input.value) > 0)) input.value = getHomeStudioRate(false);
        commitPrices();
        if (fee.dataset.fee === "own") { input.focus(); input.select(); }
        return;
      }
      const act = e.target.closest("[data-pk]");
      if (act) {
        commitPrices();
        act.closest("details").open = false;
        const row = act.closest(".pk-row"), idx = Number(row.dataset.idx), what = act.dataset.pk;
        if (what === "link") window.copyPackageBookingLink(getAdminPackages()[idx].price);
        else if (what === "tfp-link") window.copyTfpBookingLink();
        else if (what === "up") window.moveAdminPackageRow(idx, -1);
        else if (what === "down") window.moveAdminPackageRow(idx, 1);
        else if (what === "delete") window.deleteAdminPackageRow(idx);
        return;
      }
      // One ⋯ menu open at a time.
      const menu = e.target.closest(".pk-menu");
      prices.querySelectorAll(".pk-menu[open]").forEach((d) => { if (d !== menu) d.open = false; });
    });
    $("#pkAddBtn")?.addEventListener("click", () => { commitPrices(); window.addNewAdminPackageRow(); });
    $("#pkLiveBtn")?.addEventListener("click", () => window.resetAdminCustomPackages());

    // The Portfolio PDF's price, UPI ID and lettering are kept as they are changed, like everything else here.
    $("#adminPdfBody")?.addEventListener("change", () => window.saveAdminPortfolioPdfSettings());

    // Arriving from the link in a Model Portfolio lightbox: unfold the
    // Portfolio PDF panel and bring it into view.
    if (location.hash === "#portfolio-pdf") {
      const pdfBody = document.getElementById("adminPdfBody");
      const pdfArrow = document.getElementById("adminPdfArrow");
      if (pdfBody) pdfBody.style.display = "block";
      if (pdfArrow) pdfArrow.textContent = "▲";
      document.getElementById("portfolio-pdf")?.scrollIntoView({ block: "start" });
    }
  }


  /* ---- upload view ---- */
  /* ---------- Upload view (rich, grouped form) ---------- */
  let staged = []; // {id,dataUrl,name}
  /* ---- Full-size originals (v633) --------------------------------------
     The website keeps every photo at 1600 px on its long edge (resize() in
     app.js: lighter pages, and no camera body, lens or GPS left in the file),
     so the camera original never reaches it. The studio asked to download a
     photo at FULL size as admin, from any computer, so the original is kept
     twice, both times privately:

       - on this computer: IndexedDB "wps-originals", written the moment an
         album is saved;
       - online: a PRIVATE GitHub repository of the studio's own (never the
         site's public one), filled after a publish or by the Back up button,
         so another computer can fetch it with the token it publishes with.

     A photo is keyed by the stable part of its id (before the first "-"),
     which it keeps for life. Photos uploaded before this existed have no
     original: "Find my originals" matches a folder of the studio's files to
     them with the portfolio book's own matcher (book-builder.js).

     NEVER the public repository: origEnsureRepo refuses anything that is not
     private, and the site's own repo by name. These calls do not go through
     ghFetch on purpose: it deletes the saved publishing token on a 403, and a
     token that merely cannot reach the private storage must not log the
     studio out of publishing. */
  const ORIG_DB = "wps-originals", ORIG_STORE = "files";
  const ORIG_KEEP_KEY = "wps-keep-originals";          // "0" = off; on unless switched off
  const ORIG_REPO_KEY = "wps-originals-repo";           // "owner/name", once the storage is set up on this computer
  const ORIG_REPO_NAME = "nerdyphotographer-originals";
  const ORIG_MAX_ONLINE = 60 * 1024 * 1024;             // GitHub's contents API takes up to 100 MB; base64 adds a third
  const origKeyOf = (photoId) => String(photoId || "").split("-")[0];
  const origKeyOk = (k) => /^[A-Za-z0-9_]{3,40}$/.test(String(k || ""));
  const origKeepOn = () => { try { return localStorage.getItem(ORIG_KEEP_KEY) !== "0"; } catch (e) { return true; } };
  const origRepoName = () => { try { return localStorage.getItem(ORIG_REPO_KEY) || ""; } catch (e) { return ""; } };
  const origSafeName = (n) => String(n || "original.jpg").replace(/[^A-Za-z0-9._ -]+/g, "_").replace(/^[. ]+/, "").slice(-100) || "original.jpg";
  const origMb = (n) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

  let origDbP = null;
  function origDb() {
    if (!origDbP) {
      origDbP = new Promise((res, rej) => {
        let r;
        try { r = indexedDB.open(ORIG_DB, 1); } catch (e) { rej(e); return; }
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ORIG_STORE)) r.result.createObjectStore(ORIG_STORE, { keyPath: "id" }); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error("blocked"));
      }).catch((e) => { origDbP = null; throw e; });
    }
    return origDbP;
  }
  const origPutRec = (rec) => origDb().then((d) => new Promise((res, rej) => { const tx = d.transaction(ORIG_STORE, "readwrite"); tx.objectStore(ORIG_STORE).put(rec); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("aborted")); }));
  const origGetRec = (id) => origDb().then((d) => new Promise((res, rej) => { const q = d.transaction(ORIG_STORE, "readonly").objectStore(ORIG_STORE).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }));
  const origAllMeta = () => origDb().then((d) => new Promise((res, rej) => {
    const out = [], q = d.transaction(ORIG_STORE, "readonly").objectStore(ORIG_STORE).openCursor();
    q.onsuccess = () => { const c = q.result; if (c) { const { blob, ...meta } = c.value; out.push(meta); c.continue(); } else res(out); };
    q.onerror = () => rej(q.error);
  }));

  // A file's pixel size, as it will be seen, read from its header: a PNG's IHDR, or a JPEG's frame header turned by its
  // EXIF orientation. Never through an <img>: the page's security policy does not allow pictures from blob: addresses.
  // Anything else (WebP and the like) is decoded once to find out.
  function origExifOrient(dv, t, end) {
    if (t + 8 > end) return 0;
    const le = dv.getUint16(t) === 0x4949;
    if (dv.getUint16(t + 2, le) !== 0x2A) return 0;
    const ifd = t + dv.getUint32(t + 4, le);
    if (ifd + 2 > end) return 0;
    const count = dv.getUint16(ifd, le);
    for (let i = 0; i < count; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > end) return 0;
      if (dv.getUint16(e, le) === 0x0112) return dv.getUint16(e + 8, le);
    }
    return 0;
  }
  async function origDims(file) {
    let dv;
    try { dv = new DataView(await file.slice(0, 262144).arrayBuffer()); } catch (e) { return null; }
    const N = dv.byteLength;
    let out = null;
    if (N > 24 && dv.getUint32(0) === 0x89504E47) out = { w: dv.getUint32(16), h: dv.getUint32(20) };
    else if (N > 4 && dv.getUint16(0) === 0xFFD8) {
      let p = 2, w = 0, h = 0, orient = 1;
      while (p + 4 <= N) {
        if (dv.getUint8(p) !== 0xFF) break;
        const m = dv.getUint8(p + 1);
        if (m === 0xFF) { p++; continue; }
        if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
        const len = dv.getUint16(p + 2);
        if (m === 0xE1 && p + 10 <= N && dv.getUint32(p + 4) === 0x45786966) orient = origExifOrient(dv, p + 10, Math.min(N, p + 2 + len)) || orient;
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { if (p + 9 <= N) { h = dv.getUint16(p + 5); w = dv.getUint16(p + 7); } break; }
        if (m === 0xDA) break;
        p += 2 + len;
      }
      if (w && h) out = orient >= 5 && orient <= 8 ? { w: h, h: w } : { w, h };
    }
    if (out && out.w && out.h) return out;
    try { const bmp = await createImageBitmap(file); const r = { w: bmp.width, h: bmp.height }; if (bmp.close) bmp.close(); return r; } catch (e) { return null; }
  }
  async function origKeep(key, file) {
    if (!origKeyOk(key)) throw new Error("no usable id for this photo");
    const dims = await origDims(file);
    // A COPY of the bytes, not the File itself. A File from the studio's folder can be kept as a pointer to that
    // file, and then moving, renaming or deleting it would leave the "kept" original unreadable.
    const blob = new Blob([await file.arrayBuffer()], { type: file.type || "image/jpeg" });
    await origPutRec({ id: key, name: file.name || "original.jpg", type: blob.type, size: blob.size, w: dims ? dims.w : 0, h: dims ? dims.h : 0, blob, savedAt: Date.now(), online: false });
  }
  async function origKeepStaged(list) {
    if (!list.length) return;
    let ok = 0, failed = 0;
    for (const { id, file } of list) { try { await origKeep(id, file); ok++; } catch (e) { failed++; } }
    if (ok) toast(`Kept ${ok} full-size original${ok === 1 ? "" : "s"} on this computer.`);
    if (failed) toast(`${failed} original${failed === 1 ? "" : "s"} could not be kept on this computer (storage full or blocked). The photos themselves are saved.`);
  }

  // The private storage, over the GitHub API. A 401 is a dead token (cleared, as everywhere); a 403 only
  // means THIS storage is off limits to the token, and says so without touching the publishing token.
  async function origFetch(pat, path, opts = {}) {
    const url = /^https?:/.test(path) ? path : `https://api.github.com${path}`;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { cache: "no-store", ...opts, headers: { "Authorization": `token ${pat}`, "Accept": "application/vnd.github+json", ...(typeof opts.body === "string" ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) } });
      const wait = await slowDownFor(res);
      if (wait) {
        if (wait > 90000 || attempt >= 3) throw explains(new Error("GitHub asked to slow down. Wait a minute or two and press the button again; nothing is lost."));
        await sleep(wait); continue;
      }
      if (res.status === 401) throw clearRejectedToken("401");
      return res;
    }
  }
  const origPathUrl = (path) => path.split("/").map(encodeURIComponent).join("/");
  async function origEnsureRepo(pat, { create }) {
    const owner = GH_REPO.split("/")[0];
    const full = origRepoName() || `${owner}/${ORIG_REPO_NAME}`;
    if (full.toLowerCase() === GH_REPO.toLowerCase()) throw explains(new Error("Originals can never go in the website's own repository."));
    let res = await origFetch(pat, `/repos/${full}`);
    if (res.status === 404) {
      if (!create) throw explains(new Error("The private storage is not set up yet. Press “Set up private online storage” first."));
      const mk = await origFetch(pat, "/user/repos", { method: "POST", body: JSON.stringify({ name: full.split("/")[1], private: true, auto_init: true, description: "Full-size original photos. Private. Not part of the website." }) });
      if (mk.status === 403 || mk.status === 404) throw explains(new Error(`GitHub would not let this token create a private repository. Make one by hand, private, named “${full.split("/")[1]}”, or use a token with the “repo” permission, then press the button again.`));
      if (!mk.ok && mk.status !== 422) throw explains(new Error(`GitHub could not create the private storage (${mk.status}).`));
      for (let i = 0; i < 5; i++) { res = await origFetch(pat, `/repos/${full}`); if (res.status !== 404) break; await sleep(1200); }
    }
    if (res.status === 403) throw explains(new Error("This token cannot open the private storage. Use a token with the “repo” permission."));
    if (!res.ok) throw explains(new Error(`GitHub could not open the private storage (${res.status}).`));
    const info = await res.json();
    if (info.private !== true) throw explains(new Error("That repository is PUBLIC, so nothing was sent. Originals only ever go to a private one."));
    try { localStorage.setItem(ORIG_REPO_KEY, info.full_name || full); } catch (e) { /* private window: asked again next time */ }
    return { full: info.full_name || full, branch: info.default_branch || "main" };
  }
  // Every original already online, from one listing of the repository.
  async function origOnlineList(pat, repo) {
    const res = await origFetch(pat, `/repos/${repo.full}/git/trees/${encodeURIComponent(repo.branch)}?recursive=1`);
    if (res.status === 404 || res.status === 409) return new Map();     // nothing there yet
    if (!res.ok) throw explains(new Error(`GitHub would not list the private storage (${res.status}).`));
    const j = await res.json(), out = new Map();
    for (const t of j.tree || []) {
      const m = /^originals\/([A-Za-z0-9_]+)\/([^/]+)$/.exec(t.path || "");
      if (t.type === "blob" && m) out.set(m[1], { path: t.path, name: m[2], size: t.size || 0 });
    }
    return out;
  }
  async function origUploadOne(pat, repo, key, rec) {
    if (rec.size > ORIG_MAX_ONLINE) return { skipped: `over ${Math.round(ORIG_MAX_ONLINE / 1048576)} MB, so it stays on this computer only` };
    const path = `originals/${key}/${origSafeName(rec.name)}`;
    const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = () => rej(fr.error); fr.readAsDataURL(rec.blob); });
    for (let i = 0; i < 4; i++) {
      const res = await origFetch(pat, `/repos/${repo.full}/contents/${origPathUrl(path)}`, { method: "PUT", body: JSON.stringify({ message: `Original ${key}`, content: b64, branch: repo.branch }) });
      if (res.ok || res.status === 422) return { ok: true };              // 422: it is already there
      if ((res.status === 404 || res.status === 409) && i < 3) { await sleep(1500 * (i + 1)); continue; }   // a new repository, or the last upload still landing
      if (res.status === 403) throw explains(new Error("This token is not allowed to write to the private storage."));
      throw explains(new Error(`GitHub refused an upload (${res.status}). Press the button again to carry on.`));
    }
    throw explains(new Error("GitHub did not take an upload. Press the button again to carry on."));
  }
  let origBackupBusy = false;
  // Copies every original kept on this computer that is not online yet. Stops at the first real error;
  // what was copied before it stays copied, and the next press carries on from there.
  async function origBackup({ pat, say, create = false }) {
    if (origBackupBusy) throw explains(new Error("A backup is already running."));
    origBackupBusy = true;
    try {
      const repo = await origEnsureRepo(pat, { create });
      const online = await origOnlineList(pat, repo);
      const metas = (await origAllMeta()).filter((m) => origKeyOk(m.id));
      for (const m of metas) if (online.has(m.id) && !m.online) { const r = await origGetRec(m.id); if (r) { r.online = true; await origPutRec(r); } }
      const todo = metas.filter((m) => !online.has(m.id));
      let done = 0; const skipped = [];
      for (const m of todo) {
        if (say) say(`Copying ${done + skipped.length + 1} of ${todo.length} to private storage…`);
        const rec = await origGetRec(m.id);
        if (!rec) continue;
        const r = await origUploadOne(pat, repo, m.id, rec);
        if (r.ok) { rec.online = true; await origPutRec(rec); done++; } else skipped.push(`${m.name}: ${r.skipped}`);
      }
      return { done, skipped, already: metas.length - todo.length, repo: repo.full };
    } finally { origBackupBusy = false; }
  }
  // After a publish, or an added original: carry on quietly, but only with a token already saved and storage already set up.
  async function origBackupSoon() {
    if (!origRepoName() || origBackupBusy) return;
    let pat = null; try { pat = localStorage.getItem("wps-github-pat"); } catch (e) { /* none */ }
    if (!pat) return;
    try {
      const r = await origBackup({ pat });
      if (r.done) toast(`Copied ${r.done} original${r.done === 1 ? "" : "s"} to your private storage.`);
    } catch (err) {
      toast(err.userFacing ? err.message : "The online copy of your originals did not finish. They are safe on this computer. Press “Back up online now” on the Upload page to try again.");
    }
  }
  // One photo's original from the private storage, by listing its own folder.
  async function origFetchOnline(pat, key) {
    const full = origRepoName();
    if (!full || !origKeyOk(key)) return null;
    const ls = await origFetch(pat, `/repos/${full}/contents/originals/${key}`);
    if (ls.status === 404) return null;
    if (ls.status === 403) throw explains(new Error("This token cannot open the private storage. Use a token with the “repo” permission."));
    if (!ls.ok) throw explains(new Error(`GitHub would not open the private storage (${ls.status}).`));
    const arr = await ls.json(), f = Array.isArray(arr) ? arr.find((x) => x.type === "file") : null;
    if (!f) return null;
    const raw = await origFetch(pat, `/repos/${full}/contents/${origPathUrl(f.path)}`, { headers: { "Accept": "application/vnd.github.raw+json" } });
    if (!raw.ok) throw explains(new Error(`GitHub would not hand over the original (${raw.status}).`));
    return { blob: await raw.blob(), name: f.name };
  }
  // A photo not yet published is held as a data: address, which the page may not fetch(); decode it by hand.
  function origDataUrlBlob(u) {
    const m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(u);
    if (!m) return null;
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: m[1] || "image/jpeg" });
  }
  function origSave(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.style.display = "none";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  // On this computer first; then the private storage (asking for the token if it is not saved). "" = none.
  async function origDownload(p, say) {
    const key = origKeyOf(p.id);
    const rec = await origGetRec(key).catch(() => null);
    if (rec && rec.blob) { origSave(rec.blob, rec.name); return "this computer"; }
    if (origRepoName()) {
      const pat = await githubToken("download this photo's full-size original from your private storage");
      if (!pat) throw explains(new Error("Paste your GitHub token to fetch it from the private storage."));
      if (say) say("Fetching the original from your private storage…");
      const got = await origFetchOnline(pat, key);
      if (got) { origSave(got.blob, got.name); return "private storage"; }
    }
    return "";
  }

  // Every photo the studio has, by key: { id, shoot } (the admin's own copy, hidden albums included).
  function origPhotoIndex() {
    const out = new Map();
    for (const s of shootsNow() || []) for (const p of s.photos || []) { const k = origKeyOf(p.id); if (origKeyOk(k) && !out.has(k)) out.set(k, { id: p.id, photo: p, shoot: s }); }
    return out;
  }
  const origSitePhoto = (id) => new Promise((resolve) => {
    const info = origPhotoIndex().get(origKeyOf(id));
    const src = info && (info.photo.small || info.photo.medium || info.photo.url || info.photo.dataUrl);
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.onload = () => resolve(img); img.onerror = () => resolve(null);
    img.src = /^(data:|blob:|https?:)/.test(src) ? src : "/" + String(src).replace(/^\//, "");
  });

  // The viewer's admin block: what exists for THIS photo, and the buttons.
  function paintOriginalBlock(root, p) {
    if (!root || !p || !p.id || !isAdmin()) return;
    const key = origKeyOf(p.id);
    if (!origKeyOk(key)) return;
    const old = root.querySelector(".lb-original"); if (old) old.remove();
    const host = document.createElement("div");
    host.className = "lb-sidebar-section lb-original";
    host.dataset.key = key;
    const admin = root.querySelector(".lb-admin");
    (admin || root).appendChild(host);
    // Inside the Admin section, which already says only the studio sees it.
    const head = `<h4 class="lb-h"><span>Full-size original</span>${admin ? "" : "<small>only you see this</small>"}</h4>`;
    host.innerHTML = `${head}<div class="orig-status" role="status">Checking…</div>`;
    const say = (m) => { const s = host.querySelector(".orig-status"); if (s) s.textContent = m; };
    const draw = (rec) => {
      if (!host.isConnected) return;
      let status, mode;
      if (rec) { status = `On this computer${rec.w ? ` · ${rec.w} × ${rec.h} px` : ""} · ${origMb(rec.size)}${rec.online ? " · also in your private storage" : ""}`; mode = "original"; }
      else if (origRepoName()) { status = "Not on this computer. It may be in your private storage."; mode = "original"; }
      else { status = "No full-size original saved for this photo. The website keeps it at 1600 px."; mode = "site"; }
      host.innerHTML = `${head}<div class="orig-status" role="status">${esc(status)}</div>
        <div class="orig-btns">
          <button type="button" class="linkish orig-dl" data-mode="${mode}">${mode === "original" ? "⬇ Download original" : "⬇ Download the website copy"}</button>
          <label class="linkish orig-add">Add original…<input type="file" accept="image/*" class="orig-file" hidden /></label>
        </div>`;
    };
    origGetRec(key).then(draw, () => draw(null));
    host.addEventListener("click", async (e) => {
      const b = e.target.closest(".orig-dl");
      if (!b) return;
      e.stopPropagation();
      b.disabled = true;
      try {
        if (b.dataset.mode === "site") {
          const src = photoSrc(p);
          if (!src) { say("This photo has no file to download."); return; }
          origSave(/^data:/.test(src) ? origDataUrlBlob(src) : await (await fetch(src)).blob(), `${key}-website-1600px.jpg`);
          toast("Saved the website copy (1600 px). It is not the camera original.");
        } else {
          const from = await origDownload(p, say);
          if (from) { toast(`Downloaded the full-size original (from ${from}).`); const rec = await origGetRec(key).catch(() => null); draw(rec); }
          else say("There is no full-size original for this photo. Use “Add original…” to give it one.");
        }
      } catch (err) {
        say(err && err.userFacing ? err.message : "Could not get the original. Check your connection and try again.");
      } finally { b.disabled = false; }
    });
    host.addEventListener("change", async (e) => {
      const fi = e.target.closest(".orig-file");
      if (!fi || !fi.files || !fi.files[0]) return;
      const f = fi.files[0]; fi.value = "";
      if (!/^image\//.test(f.type || "") && !/\.(jpe?g|png|webp|tiff?)$/i.test(f.name || "")) { toast("That is not a picture file this browser can use."); return; }
      const dims = await origDims(f);
      const shown = document.getElementById("lightboxImg");
      const ref = shown && shown.naturalWidth ? { w: shown.naturalWidth, h: shown.naturalHeight } : null;
      if (dims && ref && Math.abs(Math.log((dims.w / dims.h) / (ref.w / ref.h))) > 0.06 && !confirm("This picture is a different shape from the one on the website. Use it as this photo's original anyway?")) return;
      try { await origKeep(key, f); } catch (err) { toast("This computer would not keep that file (storage full or blocked)."); return; }
      toast("Saved as this photo's original.");
      draw(await origGetRec(key).catch(() => null));
      origBackupSoon();
    });
  }

  // The Upload page's panel: counts, the keep switch, finding old originals, backing up.
  // What the panel last said stays on screen through a repaint (the counts change under it), until the page is left.
  let origLastMsg = "";
  async function paintOriginalsPanel(fresh) {
    const host = $("#origPanel");
    if (!host || !isAdmin()) return;
    if (fresh) origLastMsg = "";
    const index = origPhotoIndex();
    let metas = null;
    try { metas = await origAllMeta(); } catch (e) { metas = null; }
    if (!host.isConnected) return;
    const repoName = origRepoName();
    const mine = metas ? metas.filter((m) => index.has(m.id)) : [];
    const onlineN = mine.filter((m) => m.online).length;
    let space = "";
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); if (e && e.quota) space = ` This browser has room for about ${origMb(Math.max(0, e.quota - (e.usage || 0)))} more.`; } } catch (e) { /* no estimate */ }
    const line = metas === null
      ? "This browser cannot keep originals (a private window, or storage is blocked)."
      : `${mine.length} of ${index.size} photos have their full-size original on this computer${repoName ? `, ${onlineN} of them also copied to your private storage` : ""}.${space}`;
    host.innerHTML = `
      <div class="orig-panel">
        <div class="orig-eyebrow">Full-size originals</div>
        <p class="orig-line" id="origLine">${esc(line)}</p>
        <label class="orig-switch"><input type="checkbox" id="origKeep" ${origKeepOn() ? "checked" : ""} /> Keep the full-size original of every new photo I upload</label>
        <div class="orig-actions">
          <button type="button" class="admin-cal-btn" id="origFind" title="Choose the folder your photos came from; the site finds each one and keeps it">Find my originals…</button>
          <button type="button" class="admin-cal-btn ${repoName ? "" : "primary"}" id="origBackup">${repoName ? "Back up online now" : "Set up private online storage"}</button>
          <input type="file" id="origFolder" accept="image/*" multiple hidden />
        </div>
        <div class="orig-prog" id="origProg" role="status" aria-live="polite">${esc(origLastMsg || (repoName ? `Private storage: ${repoName}` : ""))}</div>
        <details class="orig-how"><summary>How this works</summary>
          <p>The website keeps every photo at 1600 px, so the camera original is not on it. With this on, each original is also kept <strong>on this computer</strong> (inside this browser) and copied to a <strong>private</strong> place only you can open: a private repository on your GitHub account. It is never part of the public website. Any computer where you are signed in can then download the photo at full size.</p>
          <p>Photos uploaded before this have no original here. Press <strong>Find my originals</strong> and choose the folder they came from: the site matches each file to its photo by what the picture looks like, so the file names do not matter. Clearing this browser's data removes what is kept on this computer, so keep the online copy up to date.</p>
        </details>
      </div>`;
    const prog = (m) => { origLastMsg = m; const el = $("#origProg"); if (el) el.textContent = m; };
    $("#origKeep")?.addEventListener("change", (e) => { try { localStorage.setItem(ORIG_KEEP_KEY, e.target.checked ? "1" : "0"); } catch (err) { /* nothing */ } toast(e.target.checked ? "New photos will keep their full-size original." : "New photos will not keep an original."); });
    const touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const fi = $("#origFolder");
    if (fi && !touch) fi.setAttribute("webkitdirectory", "");
    $("#origFind")?.addEventListener("click", () => fi && fi.click());
    fi?.addEventListener("change", async () => {
      const files = Array.from(fi.files || []); fi.value = "";
      if (!files.length) return;
      const btn = $("#origFind"); if (btn) btn.disabled = true;
      try { await origFindFolder(files, prog); }
      catch (err) { prog(err && err.userFacing ? err.message : "Something went wrong while looking. Nothing was changed."); }
      finally { if (btn) btn.disabled = false; paintOriginalsPanel(); }
    });
    $("#origBackup")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget, first = !origRepoName();
      if (first && !confirm(`This creates a PRIVATE repository on your GitHub account, named “${ORIG_REPO_NAME}”, to keep your full-size originals. It is separate from the website and nobody else can see it.\n\nContinue?`)) return;
      const pat = await githubToken("keep your full-size originals in a private place on GitHub", btn);
      if (!pat) { prog("No token was given, so nothing was sent."); return; }
      btn.disabled = true;
      try {
        const r = await origBackup({ pat, say: prog, create: first });
        prog(r.done || r.skipped.length ? `Copied ${r.done} to your private storage.${r.skipped.length ? ` ${r.skipped.length} left on this computer only (${r.skipped[0]}).` : ""}` : "Everything kept on this computer is already in your private storage.");
      } catch (err) {
        prog(err && err.userFacing ? err.message : "The copy did not finish. Check your connection and press the button again; what was copied is kept.");
      } finally { btn.disabled = false; setTimeout(paintOriginalsPanel, 1500); }
    });
  }
  async function origFindFolder(files, say) {
    say("Getting ready…");
    let SB;
    try { SB = await loadBookBuilder(); } catch (e) { throw explains(new Error("The matching tool would not load. Reload the page and try again.")); }
    const have = new Set((await origAllMeta().catch(() => [])).map((m) => m.id));
    const want = [];
    for (const [key, info] of origPhotoIndex()) if (!have.has(key)) want.push(info.id);
    if (!want.length) { say("Every photo already has its original on this computer."); return; }
    // A picture no bigger than the website's own copy (1600 px) can never be a full-size original, and a small
    // export of a photo would make its full-size twin look like one of two candidates and be left alone. Leave
    // those out up front, and say how many. Files whose size cannot be read here are passed on as they are.
    say("Looking at your files…");
    const big = []; let tiny = 0;
    for (const f of files) {
      const d = await origDims(f);
      if (d && Math.max(d.w, d.h) <= 1600) tiny++; else big.push(f);
    }
    if (!big.length) { say(tiny ? `Every picture in what you chose is no bigger than the website's own copy (1600 px), so none of them is a full-size original.` : "No picture files were found in what you chose."); return; }
    const store = SB.originalsStore();
    await store.add(big, (d, t) => say(`Reading your files… ${d} of ${t}`));
    if (!store.count()) { store.forget(); say(`No picture files were found in what you chose.${store.raw ? ` (${store.raw} camera RAW files were skipped: export them as JPEG first.)` : ""}`); return; }
    const res = await store.match(want, origSitePhoto, (d, t) => say(`Looking for your ${t} photos… ${d} of ${t}`));
    let kept = 0, failed = 0;
    for (const [id, f] of res.matched) { try { await origKeep(origKeyOf(id), f.file); kept++; } catch (e) { failed++; } }
    store.forget();
    const bits = [`Found and kept ${kept} of ${want.length} originals.`];
    if (res.ambiguous.length) bits.push(`${res.ambiguous.length} could be more than one file in the folder (the same picture saved twice, say), so ${res.ambiguous.length === 1 ? "was" : "were"} left alone. Move the extra copies out and try again.`);
    if (res.small.length || tiny) { const n = res.small.length + tiny; bits.push(`${n} picture${n === 1 ? " was" : "s were"} no bigger than the website copy and ${n === 1 ? "was" : "were"} skipped.`); }
    const lost = res.missing.length;
    if (lost) bits.push(`${lost} had no match in the folder.`);
    if (failed) bits.push(`${failed} could not be kept (storage full or blocked).`);
    if (kept && origRepoName()) bits.push("Press Back up online now to copy them to your private storage.");
    say(bits.join(" "));
  }

  function viewUpload() {
    // Escaped like every other label: category names come from data.js (S11).
    const opt = (arr) => arr.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
    // Activity and Type decide which "What I shoot" page an album shows up on.
    // They used to default to whatever sorted first — Beauty and Campaign — so
    // an album saved without touching them claimed to be a beauty shoot for a
    // brand campaign. Neither has a default now; the studio picks, and the save
    // refuses until it does.
    const chooseOpt = `<option value="">— Choose —</option>`;
    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const dropTitle = isTouch ? "Tap to upload photos" : "Drag your photoshoot here";
    const dropHint = isTouch ? "Select images from files or photo library" : "or <span class=\"link\">browse files</span> — JPG, PNG, WEBP";
    return `
      <section class="page-head admin-page-head upload-page-head">
        <div class="container admin-title-row">
          <div>
            <p class="eyebrow reveal">Admin · Archive</p>
            <h1 class="admin-h1 reveal">Publish a photoshoot</h1>
            <p class="page-sub admin-sub reveal">Drop your images, fill in the credits, and the shoot joins the archive — browsable by activity, brand and type. Saved to this browser until you publish.</p>
          </div>
          <div class="admin-title-actions"><span class="upload-status-pill" id="uploadStatusPill">Draft · not published</span></div>
        </div>
      </section>
      <section class="section container">
        <div id="origPanel"></div>
        <div class="upload-grid">
          <div class="dropzone reveal" id="dropzone" tabindex="0" role="button" aria-label="Upload images">
            <input type="file" id="fileInput" accept="image/*" multiple hidden />
            <div class="dz-head"><span class="dz-kicker">Photos <b id="dzCount">· 0</b></span><span class="dz-meta">Drag to reorder · dot sets focus</span></div>
            <div class="dropzone-inner">
              <svg class="dropzone-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5l5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
              <p class="dropzone-title">${dropTitle}</p>
              <p class="dropzone-hint">${dropHint}</p>
              <p class="dropzone-ratio">Cover image works best at 2:3 portrait (e.g. 2000 × 3000 px) or 3:2 landscape (e.g. 3000 × 2000 px).</p>
            </div>
            <div class="thumb-bulk-toolbar" id="thumbBulkToolbar" style="display:none; align-items:center; flex-wrap:wrap; gap:8px; margin-top:14px; padding:10px 12px; border:1px solid var(--line-2); border-radius:8px; background:var(--bone-2); pointer-events:auto;">
              <span style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft);">Bulk-tag pose:</span>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="full-body" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Full Body</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="front" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Front</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="left-profile" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Left Profile</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="right-profile" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Right Profile</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="three-quarter" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">3/4</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="back" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Back</button>
              <button type="button" class="thumb-bulk-angle-btn" data-angle="close-up" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Close-up</button>
              <span style="width:1px; align-self:stretch; background:var(--line-2);"></span>
              <span style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft);">Kind of work:</span>
              ${LOOKS.map((l) => `<button type="button" class="thumb-bulk-look-btn" data-look="${esc(l.key)}" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">${esc(l.label)}</button>`).join("")}
              <button type="button" class="thumb-bulk-look-btn" data-look="" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink-soft); cursor:pointer;">Follow album</button>
              <span style="width:1px; align-self:stretch; background:var(--line-2);"></span>
              <span style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft);">Polaroid:</span>
              <button type="button" class="thumb-bulk-polaroid-btn" data-on="1" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">Mark as Polaroid</button>
              <button type="button" class="thumb-bulk-polaroid-btn" data-on="0" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink-soft); cursor:pointer;">Not a Polaroid</button>
              <span style="width:1px; align-self:stretch; background:var(--line-2);"></span>
              <span style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft);">Shows on:</span>
              ${[["both", "Comp card + Portfolio"], ["comp", "Comp card only"], ["portfolio", "Portfolio only"], ["none", "Album only"]].map(([u, t]) => `<button type="button" class="thumb-bulk-show-btn" data-usage="${u}" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">${t}</button>`).join("")}
              <!-- Filled in whenever the album has more than one model in it:
                   with six models and forty frames, tagging one at a time is
                   the difference between the feature being used and not. -->
              <span id="thumbBulkPeople" style="display:none; align-items:center; flex-wrap:wrap; gap:8px;"></span>
              <span style="width:1px; align-self:stretch; background:var(--line-2);"></span>
              <button type="button" id="thumbBulkSelectAll" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink-soft); cursor:pointer;">Select all</button>
              <button type="button" id="thumbBulkClear" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink-soft); cursor:pointer;">Clear</button>
              <span id="thumbBulkCount" style="margin-left:auto; font-family:var(--mono-font); font-size: var(--font-xs); color:var(--ink-soft);">0 selected</span>
            </div>
            <div class="thumb-grid" id="stagingGrid"></div>
          </div>

          <form class="shoot-form reveal" id="shootForm" autocomplete="off">
            <!-- Section strip: the form is ~5,000px tall, and without this the
                 only way to know where you were was the legend that happened
                 to be on screen. Chips light up as their section scrolls into
                 view (see wireUpload) and click to jump. -->
            <nav class="upload-sections" id="uploadSections" aria-label="Form sections">
              <button type="button" data-target="fs_shoot">The shoot</button>
              <button type="button" data-target="fs_credits">Credits</button>
              <button type="button" data-target="modelStatsFieldset">Model stats</button>
              <button type="button" data-target="fs_details">Details &amp; links</button>
              <button type="button" data-target="fs_publish">Where it shows</button>
            </nav>

            <fieldset id="fs_shoot"><legend>The shoot</legend>
              <label class="field"><span>Shoot title *</span><input id="f_title" type="text" placeholder="e.g. Monsoon lookbook — Spring '26" required /></label>
              <div class="field-row">
                <label class="field" id="f_brand_select_field"><span>Brand</span><select id="f_brand">${opt(BRANDS)}<option>Other</option></select></label>
                <label class="field" id="f_brand_text_field" style="display: none;"><span>Company / Role *</span><input id="f_brand_text" type="text" placeholder="e.g. Model, magazine, brand director" /></label>
                <label class="field" id="f_activity_field"><span>Activity</span><select id="f_activity">${chooseOpt}${opt(ACTIVITIES)}</select></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Type</span><select id="f_type">${chooseOpt}${opt(TYPES)}</select></label>
                <label class="field"><span>Date shot</span><input id="f_date" type="date" /></label>
                <label class="field"><span>Season / Year</span><input id="f_season" type="text" placeholder="Spring 2026" /></label>
                <label class="field"><span>Shoot Location (add Instagram in parentheses)</span><input id="f_location" type="text" placeholder="e.g. Studio (@studiohandle), Noida, Outdoor" /></label>
                <div id="f_location_verify" style="margin-top: 5px; font-size: var(--font-xs); display: none;"></div>
              </div>
              <!-- Who the album was made for decides which client page it is on
                   (Model portfolios, Campaigns, Designers/stylists/make-up).
                   The kind of work in each photo is set on the photos. -->
              <div class="field-row" id="f_for_row">
                <label class="field"><span>Who is this album for? <em class="label-hint">who booked the shoot and uses the photos</em></span><select id="f_for_client">${chooseOpt}${CLIENTS.map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`).join("")}</select></label>
              </div>
              <div class="field" id="f_also_for_field">
                <span>Also for <em class="label-hint">anyone else who uses the photos, as on a collaboration</em></span>
                <div id="f_also_for" style="display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 8px;">
                  ${CLIENTS.map((c) => `
                    <label style="display: flex; align-items: center; gap: 8px; font-size: var(--font-sm); font-weight: 500; color: var(--ink); cursor: pointer; user-select: none;">
                      <input type="checkbox" class="also-for-cb" value="${esc(c.key)}" style="width: 16px; height: 16px; accent-color: var(--accent-text);" />
                      ${esc(c.label)}
                    </label>`).join("")}
                </div>
              </div>
              <p class="label-hint" id="f_for_workshop" hidden style="margin: 8px 0 0;">A workshop has no client — nobody booked it and nobody is using the photos commercially. Leave both of these on “Choose”, or this album will be filed on a client page as though it were paid work.</p>
            </fieldset>

            <fieldset id="fs_credits"><legend>Credits</legend>
              <div class="credits-format" role="note">
                <span class="credits-format-k">How to write a credit</span>
                <code>Name (@handle; site.com; …)</code>
                <span class="credits-format-sub">Socials go in parentheses after the name, separated by <code>;</code> — Instagram <code>@handle</code>, <code>kavyar.com/…</code>, <code>linkedin.com/in/…</code>, <code>behance.net/…</code>, a website, an email. Any of them, in any order: the app tells them apart by their shape. Several people: separate with commas. Example — <em>nerdyphotographer.in (@nerdyphotographer.in; prateeksaxenaphotography@gmail.com)</em>. Instagram, Kavyar, LinkedIn, Behance and websites get a verify link; email cannot be tested. The same pattern works for the agency.</span>
              </div>
              <div class="field-row">
                <label class="field"><span>Photographer <em class="label-hint">primary</em></span><input id="f_photographer" type="text" value="nerdyphotographer.in" placeholder="Your name" /></label>
                <label class="field"><span>Secondary photographer(s)</span><input id="f_photographer2" type="text" placeholder="e.g. Name (@handle; site.com), Name Two" /><span class="field-verify" id="f_photographer2_verify" style="display: none;"></span></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Videographer(s)</span><input id="f_video" type="text" placeholder="e.g. Name (@handle; site.com)" /><span class="field-verify" id="f_video_verify" style="display: none;"></span></label>
                <label class="field"><span>Art director</span><input id="f_ad" type="text" placeholder="e.g. Name (@handle; site.com)" /><span class="field-verify" id="f_ad_verify" style="display: none;"></span></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Stylist</span><input id="f_stylist" type="text" placeholder="e.g. Name (@handle; site.com)" /><span class="field-verify" id="f_stylist_verify" style="display: none;"></span></label>
                <label class="field"><span>Hair stylist</span><input id="f_hair" type="text" placeholder="e.g. Name (@handle; site.com)" /><span class="field-verify" id="f_hair_verify" style="display: none;"></span></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Make-up artist / MUA</span><input id="f_mua" type="text" placeholder="e.g. Name (@handle; site.com)" /><span class="field-verify" id="f_mua_verify" style="display: none;"></span></label>
                <label class="field"><span>Model / talent</span><input id="f_talent" type="text" placeholder="e.g. Model Name (@handle; site.com), Second Model" /><span class="field-verify" id="f_talent_verify" style="display: none;"></span></label>
              </div>
              <div class="field-row" id="f_agency_row">
                <label class="field"><span>Model's agency <em class="label-hint">as of this shoot</em></span><input id="f_agency" type="text" placeholder="e.g. Inega Model Management (@inegamodels; inega.com)" /><span class="field-verify" id="f_agency_verify" style="display: none;"></span></label>
                <label class="field"><span>Model's email <em class="label-hint">optional</em></span><input id="f_model_email" type="email" placeholder="name@example.com" autocomplete="off" /></label>
              </div>
              <!-- Who is in this album. A test shoot is one person and this
                   stays out of the way; a brand's day or a makeup artist's day
                   is where it earns its place. The people are the studio's own
                   list (MODELS), not text typed again per album, so the same
                   model tagged in March and in September is one card. -->
              <div class="field" id="f_models_field" style="margin-top: 14px;">
                <span>Who's in this album <span style="font-weight: 400; text-transform: none; letter-spacing: 0; color: var(--ink-soft);">— tick everyone who appears</span></span>
                <p style="margin: 6px 0 0; font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.5;">One model needs nothing more — every photo is theirs. Tick two or more and a "Who's in it" row appears on each photo below, so a frame with two models reaches both their cards.</p>
                <div id="f_models" style="display: flex; flex-wrap: wrap; gap: 8px 14px; margin-top: 10px;"></div>
                <div style="display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; align-items: center;">
                  <input id="f_model_new" type="text" placeholder="Add someone — Name (@handle)" style="flex: 1 1 260px; min-width: 0; height: 38px; border: 1px solid var(--line); background: var(--paper); color: var(--ink); border-radius: 6px; padding: 0 12px; box-sizing: border-box; font-size: var(--font-sm); outline: none;" />
                  <button type="button" id="f_model_add" class="btn btn-ghost" style="height: 38px; padding: 0 16px; font-size: var(--font-xs); font-family: var(--mono-font); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;">+ Add</button>
                </div>
                <!-- One person's details, opened from their chip above. These
                     belong to the person, not to this shoot, so they follow
                     them onto every card built from any album they are in. -->
                <div id="f_model_detail" style="display: none; margin-top: 12px; padding: 14px; border: 1px solid var(--line-2); border-radius: 8px; background: var(--bone-2);"></div>
              </div>
              <p class="field-note credits-note" style="margin-top: -2px;">Models move between agencies — the comp card and PDF use the agency from the model's most recent album. What shows, where, is set under Where it shows.</p>
              <div class="field-row" id="f_mentor_row" style="display: none;">
                <label class="field" style="grid-column: 1 / -1;"><span>Teacher / Mentor</span><input id="f_mentor" type="text" placeholder="e.g. Mentor One (@handle; site.com), Mentor Two" /><span class="field-verify" id="f_mentor_verify" style="display: none;"></span></label>
              </div>
              <label class="field"><span>Other credits</span><input id="f_credits" type="text" placeholder="e.g. Set designer Name (@handle; site.com), Assistant Name" /><span class="field-verify" id="f_credits_verify" style="display: none;"></span></label>
            </fieldset>

            <p id="f_stats_shared_note" class="field-note" style="display: none; margin: 4px 0 14px;"></p>
            <fieldset id="modelStatsFieldset" class="fs-collapsible is-collapsed"><legend>Model stats <span class="legend-opt">comp cards</span></legend>
              <div class="fs-head">
                <span class="fs-summary" id="fsSummaryStats">Only for comp cards — measurements, model type</span>
                <button type="button" class="fs-toggle" aria-expanded="false" aria-controls="fsBodyStats">+ Expand</button>
              </div>
              <div class="fs-body" id="fsBodyStats">
              <div class="field" style="margin-bottom: 6px;">
                <span>Model type <span style="font-weight: 400; text-transform: none; letter-spacing: 0; color: var(--ink-soft);">— pick up to ${MODEL_TYPES_MAX}</span></span>
                <div id="f_model_types" style="display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 8px;">
                  ${modelTypeOptions().map((t) => `
                    <label style="display: flex; align-items: center; gap: 8px; font-size: var(--font-sm); font-weight: 500; color: var(--ink); cursor: pointer; user-select: none;">
                      <input type="checkbox" class="model-type-cb" value="${esc(t)}" style="width: 16px; height: 16px; accent-color: var(--accent-text);" />
                      ${esc(modelTypeLabel(t))}
                    </label>
                  `).join("")}
                </div>
                <div style="display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; align-items: center;">
                  <input id="f_model_type_new" type="text" maxlength="${MODEL_TYPE_MAXLEN}" placeholder="Add another type, e.g. Commercial" style="flex: 1 1 220px; min-width: 0; height: 38px; border: 1px solid var(--line); background: var(--paper); color: var(--ink); border-radius: 6px; padding: 0 12px; box-sizing: border-box; font-size: var(--font-sm); outline: none;" />
                  <button type="button" id="f_model_type_add" class="btn btn-ghost" style="height: 38px; padding: 0 16px; font-size: var(--font-xs); font-family: var(--mono-font); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;">+ Add</button>
                </div>
                <p id="f_model_types_hint" style="margin: 6px 0 0; font-size: var(--font-xs); color: var(--ink-soft);">Shown beside the model's name on the comp card album, in the lightbox, and on the exported PDF.</p>
              </div>
              <div class="field-row">
                <div class="field"><span>Height</span>${heightGroup({ ft: 'id="f_height_ft"', inch: 'id="f_height_in"', cm: 'id="f_height"', unit: 'id="f_height_unit"' }, "")}</div>
                <div class="field">
                  <span>Chest or bust <span style="font-weight: 400; text-transform: none; letter-spacing: 0; color: var(--ink-soft);">— pick the word this model's card should use</span></span>
                  <div style="display: flex; gap: 8px; margin-top: 6px; flex-wrap: wrap;">
                    <select id="f_chest_label" style="flex: 0 0 100px;">${opt(CHEST_LABELS)}</select>
                    <input id="f_chest" type="text" placeholder="e.g. 38 or 38-40" style="flex: 1 1 90px; min-width: 90px;" />${unitSelect("chest", 'id="f_chest_unit"', "")}
                  </div>
                </div>
              </div>
              <div class="field-row">
                <label class="field"><span>Waist</span><span style="display: flex; gap: 6px;"><input id="f_waist" type="text" placeholder="e.g. 30" style="flex: 1 1 auto; min-width: 0;" />${unitSelect("waist", 'id="f_waist_unit"', "")}</span></label>
                <label class="field"><span>Hips</span><span style="display: flex; gap: 6px;"><input id="f_hips" type="text" placeholder="e.g. 36" style="flex: 1 1 auto; min-width: 0;" />${unitSelect("hips", 'id="f_hips_unit"', "")}</span></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Shoes</span><span style="display: flex; gap: 6px;">${shoeSelect('id="f_shoes_sys"', "")}<input id="f_shoes" type="text" placeholder="e.g. 9" style="flex: 1 1 auto; min-width: 0;" /></span></label>
                <label class="field"><span>Hair color</span><input id="f_model_hair" type="text" placeholder="e.g. Dark Brown" /></label>
              </div>
              <div class="field-row">
                <label class="field"><span>Eye color</span><input id="f_model_eyes" type="text" placeholder="e.g. Green" /></label>
                <label class="field"><span>T-shirt size</span><select id="f_model_size"><option value="">Not set</option>${SIZE_LABELS.map((l) => `<option value="${l}">${l}</option>`).join("")}</select></label>
              </div>
              ${measureUnitsChooser("f_measure_units_album")}
              <p class="field-note" style="margin-top: 12px;">Where measurements show is set under Where it shows.</p>
              </div>
            </fieldset>

            <fieldset id="fs_details"><legend>Details &amp; links</legend>
              <label class="field"><span>Description</span><textarea id="f_desc" rows="3" placeholder="A line or two about the shoot…"></textarea></label>
              <label class="field"><span>PDF (Course material, curriculum, etc.)</span><input id="f_pdf" type="file" accept=".pdf" /></label>
              <div class="field-row">
                <label class="field"><span>Tags</span><input id="f_tags" type="text" placeholder="golden hour, motion, coast" /></label>
                <label class="field"><span>Camera / gear</span><input id="f_gear" type="text" placeholder="Sony A1 · 85mm" /></label>
              </div>
              <!-- Formerly its own "Links & meta" fieldset; the client / date /
                   socials belong with the description, and the publish
                   toggles that used to sit down here now live in Publish
                   settings with the rest of them. -->
              <div class="fs-divider" aria-hidden="true"></div>
              <div class="field-row">
                <label class="field"><span>Client</span><input id="f_client" type="text" placeholder="Brand name" /></label>
              </div>
              <div class="field-row">
                <label class="field" style="position: relative;">
                  <span>Instagram (comma-separated)</span>
                  <input id="f_ig" type="text" placeholder="e.g. @handle1, @handle2" />
                  <div id="f_ig_verify" style="margin-top: 5px; font-size: var(--font-xs); display: none;"></div>
                </label>
                <label class="field" style="position: relative;">
                  <span>Kavyar Profile / Links</span>
                  <input id="f_kavyar" type="text" placeholder="e.g. https://kavyar.com/profile" />
                  <div id="f_kavyar_verify" style="margin-top: 5px; font-size: var(--font-xs); display: none;"></div>
                </label>
              </div>
              <div class="field-row">
                <label class="field"><span>Portfolio link / Website</span><input id="f_link" type="url" placeholder="https://…" /></label>
                <label class="field"><span>Usage rights</span><input id="f_rights" type="text" placeholder="e.g. Web + social, 1 year" /></label>
              </div>
            </fieldset>

            <!-- "Where it shows" (v634): one tab answering "where does this
                 appear, and what is said about whom". Redrawn from the old
                 Publish settings, the stats ticks of Model stats and the comp
                 card permission of Credits, because the owner found them
                 scattered. Every id and stored value is the one it was; the
                 drop-downs only set the same ticks (see paintWhere). -->
            <fieldset id="fs_publish"><legend>Where it shows</legend>
              <div class="wis-block">
                <h4 class="wis-h">1 · Where does this album appear?</h4>
                <div class="wis-places">
                  <label class="wis-place" data-place="site"><input id="f_is_public" type="checkbox" checked /><span class="wis-ic" aria-hidden="true">🌐</span><strong>Website</strong><small>Albums and every other page. Off keeps it saved as a book-only album.</small></label>
                  <label class="wis-place" data-place="home"><input id="f_featured" type="checkbox" checked /><span class="wis-ic" aria-hidden="true">🏠</span><strong>Home page</strong><small>In Photoshoots on the home page.</small></label>
                  <label class="wis-place" data-place="cc"><input id="f_on_compcards" type="checkbox" /><span class="wis-ic" aria-hidden="true">🪪</span><strong>Comp cards</strong><small>The model's card. On for test shoots unless you switch it off.</small></label>
                  <label class="wis-place" data-place="port"><input id="f_on_portfolio" type="checkbox" /><span class="wis-ic" aria-hidden="true">📄</span><strong>Model portfolio</strong><small>Portfolio page and PDFs. On for test shoots unless you switch it off.</small></label>
                </div>
                <div class="wis-opts">
                  <label><input id="f_disable_download" type="checkbox" /> <span>Turn off the comp card download <small>People can still see the card. The paid portfolio PDF isn't affected.</small></span></label>
                  <label><input id="f_show_test_shoot_cat" type="checkbox" /> <span>Label it as a test shoot <small>Adds "Test shoot" or "Collab".</small></span></label>
                  <label><input id="f_show_polaroids" type="checkbox" /> <span>Show Polaroid photos in the album too <small>Otherwise they are only on comp cards and PDFs.</small></span></label>
                </div>
                <label id="f_feeds_row" style="display: none; align-items: flex-start; gap: 10px; margin-top: 12px; font-size: var(--font-sm); font-weight: 500; color: var(--ink); cursor: pointer; user-select: none;">
                  <input id="f_feeds_model_cards" type="checkbox" style="width: 16px; height: 16px; margin-top: 2px; accent-color: var(--accent-text); flex: 0 0 auto;" />
                  <span>These photographs may appear on the models' own comp cards<br /><em id="f_feeds_hint" style="font-style: normal; font-weight: 400; font-size: var(--font-xs); color: var(--ink-soft);"></em></span>
                </label>
                <!-- The two settings together surprise: the switch off, the photos still reach the model's card. -->
                <p class="wis-warn" id="wisFeedsNote" hidden>Comp cards is off, but these photos still reach the models' own comp cards because the tick above is on. Untick it to keep them off.</p>
              </div>
              <div class="wis-block" id="repVisibility">
                <h4 class="wis-h">2 · What do people see about each person?</h4>
                <p class="vis-matrix-sub">Everything starts off: only names show until you choose more. Pick once for everyone, then change anyone. Email is only ever switched on under Fine-tune.</p>
                <div class="wis-presets" role="group" aria-label="Set everyone at once">
                  <button type="button" data-preset="names">Names only</button>
                  <button type="button" data-preset="ig">Names + Instagram</button>
                  <button type="button" data-preset="all">Names + all links</button>
                </div>
                <div class="wis-person">
                  <div class="wis-row">
                    <strong>Model</strong>
                    <select id="wisModel" aria-label="What shows about the model"><option value="names">Name only</option><option value="ig">Name + Instagram</option><option value="all">Name + all links</option><option value="custom" disabled>Custom — see Fine-tune</option></select>
                    <button type="button" class="wis-fine" data-fine="wisFineModel" aria-expanded="false" aria-controls="wisFineModel">Fine-tune ▸</button>
                  </div>
                  <div class="wis-stats"><span>Measurements show on:</span>
                    <label><input id="f_show_stats_comp" type="checkbox" checked /> Comp cards</label>
                    <label><input id="f_show_stats_port" type="checkbox" checked /> Model portfolio</label>
                  </div>
                  <p class="wis-missing" id="wisModelMissing" hidden></p>
                  <div class="wis-detail" id="wisFineModel" hidden>
                <table class="vis-table">
                  <thead><tr><th></th><th>Comp cards &amp; portfolio</th><th>Homepage</th><th>PDFs</th></tr></thead>
                  <tbody>
                    <tr><th>Instagram</th><td><input id="f_show_ig_cc" type="checkbox" aria-label="Model Instagram on comp cards and portfolio" /></td><td><input id="f_show_ig_home" type="checkbox" aria-label="Model Instagram on homepage" /></td><td><input id="f_show_ig_pdf" type="checkbox" aria-label="Model Instagram on PDFs" /></td></tr>
                    <tr><th>Kavyar</th><td><input id="f_show_kavyar_cc" type="checkbox" aria-label="Model Kavyar on comp cards and portfolio" /></td><td><input id="f_show_kavyar_home" type="checkbox" aria-label="Model Kavyar on homepage" /></td><td><input id="f_show_kavyar_pdf" type="checkbox" aria-label="Model Kavyar on PDFs" /></td></tr>
                    <tr><th>LinkedIn</th><td><input id="f_show_linkedin_cc" type="checkbox" aria-label="Model LinkedIn on comp cards and portfolio" /></td><td><input id="f_show_linkedin_home" type="checkbox" aria-label="Model LinkedIn on homepage" /></td><td><input id="f_show_linkedin_pdf" type="checkbox" aria-label="Model LinkedIn on PDFs" /></td></tr>
                    <tr><th>Behance</th><td><input id="f_show_behance_cc" type="checkbox" aria-label="Model Behance on comp cards and portfolio" /></td><td><input id="f_show_behance_home" type="checkbox" aria-label="Model Behance on homepage" /></td><td><input id="f_show_behance_pdf" type="checkbox" aria-label="Model Behance on PDFs" /></td></tr>
                    <tr><th>Website</th><td><input id="f_show_website_cc" type="checkbox" aria-label="Model website on comp cards and portfolio" /></td><td><input id="f_show_website_home" type="checkbox" aria-label="Model website on homepage" /></td><td><input id="f_show_website_pdf" type="checkbox" aria-label="Model website on PDFs" /></td></tr>
                    <tr><th>Email</th><td><input id="f_show_email_cc" type="checkbox" aria-label="Model email on comp cards and portfolio" /></td><td><input id="f_show_email_home" type="checkbox" aria-label="Model email on homepage" /></td><td><input id="f_show_email_pdf" type="checkbox" aria-label="Model email on PDFs" /></td></tr>
                  </tbody>
                </table>
                  </div>
                </div>
                <div class="wis-person">
                  <div class="wis-row">
                    <strong>Agency</strong>
                    <select id="wisAgency" aria-label="What shows about the agency"><option value="hidden">Hidden</option><option value="names">Name only</option><option value="ig">Name + Instagram</option><option value="all">Name + all links</option><option value="custom" disabled>Custom — see Fine-tune</option></select>
                    <button type="button" class="wis-fine" data-fine="wisFineAgency" aria-expanded="false" aria-controls="wisFineAgency">Fine-tune ▸</button>
                  </div>
                  <p class="wis-missing" id="wisAgencyMissing" hidden></p>
                  <div class="wis-detail" id="wisFineAgency" hidden>
                <p class="wis-note">Agency links only appear where the agency name does.</p>
                <table class="vis-table">
                  <thead><tr><th></th><th>Comp cards &amp; portfolio</th><th>Homepage</th><th>PDFs</th></tr></thead>
                  <tbody>
                    <tr><th>Agency name</th><td><input id="f_show_agency_cc" type="checkbox" aria-label="Agency name on comp cards and portfolio" /></td><td><input id="f_show_agency_home" type="checkbox" aria-label="Agency name on homepage" /></td><td><input id="f_show_agency_pdf" type="checkbox" aria-label="Agency name on PDFs" /></td></tr>
                    <tr><th>Instagram</th><td><input id="f_show_agency_ig_cc" type="checkbox" aria-label="Agency Instagram on comp cards and portfolio" /></td><td><input id="f_show_agency_ig_home" type="checkbox" aria-label="Agency Instagram on homepage" /></td><td><input id="f_show_agency_ig_pdf" type="checkbox" aria-label="Agency Instagram on PDFs" /></td></tr>
                    <tr><th>Kavyar</th><td><input id="f_show_agency_kavyar_cc" type="checkbox" aria-label="Agency Kavyar on comp cards and portfolio" /></td><td><input id="f_show_agency_kavyar_home" type="checkbox" aria-label="Agency Kavyar on homepage" /></td><td><input id="f_show_agency_kavyar_pdf" type="checkbox" aria-label="Agency Kavyar on PDFs" /></td></tr>
                    <tr><th>LinkedIn</th><td><input id="f_show_agency_linkedin_cc" type="checkbox" aria-label="Agency LinkedIn on comp cards and portfolio" /></td><td><input id="f_show_agency_linkedin_home" type="checkbox" aria-label="Agency LinkedIn on homepage" /></td><td><input id="f_show_agency_linkedin_pdf" type="checkbox" aria-label="Agency LinkedIn on PDFs" /></td></tr>
                    <tr><th>Behance</th><td><input id="f_show_agency_behance_cc" type="checkbox" aria-label="Agency Behance on comp cards and portfolio" /></td><td><input id="f_show_agency_behance_home" type="checkbox" aria-label="Agency Behance on homepage" /></td><td><input id="f_show_agency_behance_pdf" type="checkbox" aria-label="Agency Behance on PDFs" /></td></tr>
                    <tr><th>Website</th><td><input id="f_show_agency_website_cc" type="checkbox" aria-label="Agency website on comp cards and portfolio" /></td><td><input id="f_show_agency_website_home" type="checkbox" aria-label="Agency website on homepage" /></td><td><input id="f_show_agency_website_pdf" type="checkbox" aria-label="Agency website on PDFs" /></td></tr>
                    <tr><th>Email</th><td><input id="f_show_agency_email_cc" type="checkbox" aria-label="Agency email on comp cards and portfolio" /></td><td><input id="f_show_agency_email_home" type="checkbox" aria-label="Agency email on homepage" /></td><td><input id="f_show_agency_email_pdf" type="checkbox" aria-label="Agency email on PDFs" /></td></tr>
                  </tbody>
                </table>
                  </div>
                </div>
                <!-- One row per other person credited in this album (v636), built by paintPeople. -->
                <div id="wisPeople"></div>
                <input id="f_crew_show" type="hidden" value="{}" />
                <!-- Only on an album that has a location or other credits (paint): nothing to choose otherwise. -->
                <div class="wis-person" id="wisLocWrap" hidden>
                  <div class="wis-row">
                    <strong>Location &amp; other</strong>
                    <select id="wisCrew" aria-label="What shows about the location and other credits"><option value="hidden">Hidden</option><option value="names">Names only</option><option value="all">Names + their links</option><option value="custom" disabled>Custom — see section 3</option></select>
                    <span class="wis-note" id="wisLocNote">Location, other credits, and where the crew above start</span>
                  </div>
                  <input id="f_show_crew_socials" type="checkbox" hidden />
                </div>
              </div>
              <div class="wis-block">
                <h4 class="wis-h">3 · Also on the album's own page</h4>
                <div class="wis-opts wis-opts-grid">
                  <label><input id="f_show_credits" type="checkbox" checked /> <span>Credits line <small>The people credited on the album page, and the other credits in the photo viewer.</small></span></label>
                  <label><input id="f_show_pdf" type="checkbox" checked /> <span>Attached PDF</span></label>
                  <label><input id="f_show_location" type="checkbox" checked /> <span>Location</span></label>
                  <label><input id="f_show_instagram" type="checkbox" checked /> <span>The album's Instagram (Follow row)</span></label>
                  <label><input id="f_show_kavyar" type="checkbox" checked /> <span>The album's Kavyar (Follow row)</span></label>
                </div>
                <p class="wis-note">Signed in, you may still see something you've unticked; visitors don't.</p>
                <!-- These three were offered but nothing on the site reads them.
                     Kept hidden so what each album already has saved stays as
                     it is. -->
                <div hidden>
                  <input id="f_show_testimonials" type="checkbox" checked />
                  <input id="f_show_stats" type="checkbox" checked />
                  <input id="f_show_gear" type="checkbox" checked />
                </div>
              </div>
              <div class="wis-copy">
                <button type="button" id="wisUseNew" title="New albums start with these choices">Use these for new albums</button>
                <button type="button" id="wisApplyModel">Apply to this model's other albums</button>
                <p class="wis-note" id="wisCopyNote" role="status" aria-live="polite"></p>
              </div>
            </fieldset>


            <fieldset id="fieldsetLighting" class="fs-collapsible is-collapsed"><legend>Lighting diagram <span class="legend-opt">optional</span></legend>
              <div class="fs-head">
                <span class="fs-summary" id="fsSummaryLighting">No diagram attached</span>
                <button type="button" class="fs-toggle" aria-expanded="false" aria-controls="fsBodyLighting">+ Expand</button>
              </div>
              <div class="fs-body" id="fsBodyLighting">
              <label class="field"><span>Diagram image</span><input type="file" id="f_diagram_file" accept="image/*" /></label>
              <div id="diagramPreview" style="margin-top: 10px; display: none;">
                <img id="f_diagram_img" style="max-height: 180px; width: auto; object-fit: contain; border-radius: 6px; border: 1px solid var(--line);" alt="Diagram Preview" />
                <button type="button" id="clearDiagramBtn" style="display: block; margin-top: 6px; background: none; border: none; color: var(--danger-text); font-size: var(--font-xs); cursor: pointer; text-decoration: underline; padding: 0;">Remove Diagram</button>
              </div>
              <label class="field"><span>Visibility mode</span>
                <select id="f_diagram_visibility">
                  <option value="private">Private (Admin Only)</option>
                  <option value="public">Public (Visible to everyone)</option>
                  <option value="disabled">Disabled (Do not show at all)</option>
                </select>
              </label>
              </div>
            </fieldset>

            <p class="field-note" id="queueNote">No photos staged yet.</p>
            <button type="submit" class="btn btn-dark btn-block" id="publishBtn" disabled>Publish to the archive</button>
            <!-- Mirrors #queueNote / #publishBtn (see renderStaged) and just
                 clicks the real button, so the form's own submit path stays
                 the single source of truth. -->
            <div class="upload-sticky-bar" id="uploadStickyBar" aria-live="polite">
              <span class="sticky-note" id="stickyQueueNote">No photos staged yet.</span>
              <div class="sticky-actions">
                <button type="button" class="sticky-jump" id="stickyJumpPhotos" title="Scroll to the photo dropzone">↑ Photos</button>
                <button type="button" class="btn btn-dark sticky-publish" id="stickyPublishBtn" disabled>Publish to the archive</button>
              </div>
            </div>
          </form>
        </div>
      </section>`;
  }


  /* ---- upload wiring ---- */
  function wireUpload(editId) {
    staged = [];
    paintOriginalsPanel(true);   // the full-size originals panel (v633)
    const dz = $("#dropzone"), fi = $("#fileInput"), grid = $("#stagingGrid"), note = $("#queueNote"), pub = $("#publishBtn"), form = $("#shootForm");
    // Bulk pose-tagging: tick photos, click a pose once to tag all of them —
    // avoids setting the Angle/Profile dropdown one photo at a time on
    // shoots with a dozen-plus frames. selectedForBulk is transient UI state
    // (never saved), cleared on every re-render of the grid.
    const selectedForBulk = new Set();
    // A Polaroid is left out of the album, and a photo kept off both the card
    // and the portfolio is left out of the cards: both together would show it
    // nowhere. Ticking Polaroid on such a photo therefore gives it both again,
    // and a Polaroid's last button of the two cannot be switched off.
    const polaroidsOn = () => !!$("#f_show_polaroids")?.checked;
    function setPolaroid(item, on) {
      item.polaroid = !!on;
      if (on && item.usage === "none") { item.usage = "both"; item.excludeFromCompCard = false; }
    }
    /* "Shows on" (v637, "Where it shows" stage 4): tap-on buttons in place of
       the old Usage list. Comp card and Portfolio together are the stored
       usage: both, comp, portfolio, or none (album only). */
    const usageFlags = (f) => {
      const u = f.usage || (f.excludeFromCompCard ? "portfolio" : "both");
      return { comp: u === "both" || u === "comp", port: u === "both" || u === "portfolio" };
    };
    const showsOnHtml = (f) => {
      const on = usageFlags(f), id = esc(f.id);
      const inAlbum = !f.polaroid || polaroidsOn();
      const chip = (show, label, title) => `<button type="button" class="thumb-chip thumb-show${on[show] ? " on" : ""}" data-id="${id}" data-show="${show}" aria-pressed="${on[show]}" title="${title}">${label}</button>`;
      const tickChip = (cls, label, checked, title) => `<label class="thumb-chip${checked ? " on" : ""}" title="${title}"><input type="checkbox" class="${cls}" data-id="${id}" ${checked ? "checked" : ""} /><span>${label}</span></label>`;
      const noCard = !$("#f_on_compcards")?.checked && !$("#f_on_portfolio")?.checked && !($("#f_feeds_model_cards")?.checked && $("#f_feeds_row")?.style.display !== "none");
      const note = f.polaroid ? `<span class="thumb-polaroid-note">${polaroidsOn() ? "Also shown in the album" : "Not shown in the album"}</span>`
        : !on.comp && !on.port ? "Album only: not on the model's card or PDFs."
          : noCard ? "This album reaches no model card yet (see Where it shows)." : "";
      return `<div class="thumb-shows" role="group" aria-label="Where this photo shows">
        <span class="thumb-shows-title">Shows on</span>
        <div class="thumb-chips">
          <span class="thumb-chip is-static${inAlbum ? " on" : ""}" title="${inAlbum ? "Every photo is in the album unless it is a Polaroid." : "A Polaroid is left out of the album."}">${inAlbum ? "Album ✓" : "Not in album"}</span>
          ${chip("comp", "Comp card", "On the model's comp card and its free PDF")}
          ${chip("port", "Portfolio", "In the model's portfolio PDF")}
          ${tickChip("thumb-home-check", "Slideshow", !!f.onHome, "Show this photo in the home page slideshow")}
          ${tickChip("thumb-polaroid-check", "Polaroid", !!f.polaroid, "Kept for comp cards and PDFs and left out of the album")}
        </div>
        ${note ? `<p class="thumb-shows-note">${note}</p>` : ""}
      </div>`;
    };
    // "Show on Comp cards" and "Show on Model portfolio" start ticked for a
    // test shoot. On a new album they follow the Type until either is touched;
    // an album being edited keeps what it has.
    const pageSwitches = ["#f_on_compcards", "#f_on_portfolio"].map((sel) => $(sel)).filter(Boolean);
    pageSwitches.forEach((sw) => sw.addEventListener("change", () => { sw.dataset.touched = "1"; }));
    if (!editId) {
      const followType = () => {
        const testShoot = /Test Shoot|Selective Collaboration/.test($("#f_type")?.value || "");
        pageSwitches.forEach((sw) => { if (!sw.dataset.touched) sw.checked = testShoot; });
      };
      $("#f_type")?.addEventListener("change", followType);
      followType();
    }
    /* "Who is this album for? — who booked the shoot and uses the photos" has
       no answer for a workshop: the studio attended it, nobody commissioned
       it. Picking one of the six clients would file the workshop on that
       client's page as paid work, so the form says so the moment Workshop is
       chosen, in Type or in Activity. Studio's question, Sep 24 2026. */
    const isWorkshop = () => /workshop/i.test(($("#f_type")?.value || "") + " " + ($("#f_activity")?.value || ""));
    const syncWorkshopNote = () => {
      const note = $("#f_for_workshop");
      if (note) note.hidden = !isWorkshop();
    };
    $("#f_type")?.addEventListener("change", syncWorkshopNote);
    $("#f_activity")?.addEventListener("change", syncWorkshopNote);
    syncWorkshopNote();
    const bulkToolbar = $("#thumbBulkToolbar"), bulkCount = $("#thumbBulkCount");
    const ANGLE_LABELS = { "full-body": "Full Body", "front": "Front", "left-profile": "Left Profile", "right-profile": "Right Profile", "three-quarter": "Three-Quarter", "back": "Back", "close-up": "Close-up" };
    function updateBulkToolbar() {
      if (bulkToolbar) bulkToolbar.style.display = staged.length ? "flex" : "none";
      if (bulkCount) bulkCount.textContent = `${selectedForBulk.size} selected`;
    }
    bulkToolbar?.querySelectorAll(".thumb-bulk-angle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!selectedForBulk.size) { toast("Tick the checkbox on each photo you want to tag first."); return; }
        const angle = btn.dataset.angle;
        let n = 0;
        staged.forEach((item) => { if (selectedForBulk.has(item.id)) { item.angle = angle; n++; } });
        selectedForBulk.clear();
        renderStaged();
        toast(`Tagged ${n} photo${n > 1 ? "s" : ""} as ${ANGLE_LABELS[angle]}.`);
      });
    });
    // Polaroids, a batch at a time: tick the photos, then Mark as Polaroid.
    bulkToolbar?.querySelectorAll(".thumb-bulk-polaroid-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!selectedForBulk.size) { toast("Tick the checkbox on each photo first."); return; }
        const on = btn.dataset.on === "1";
        let n = 0;
        staged.forEach((item) => { if (selectedForBulk.has(item.id)) { setPolaroid(item, on); n++; } });
        selectedForBulk.clear();
        renderStaged();
        toast(on ? `${n} photo${n > 1 ? "s" : ""} marked as Polaroid.` : `${n} photo${n > 1 ? "s" : ""} no longer ${n > 1 ? "are" : "is a"} Polaroid${n > 1 ? "s" : ""}.`);
      });
    });
    // Where a photo shows, a batch at a time (v638): the same stored usage the
    // tile's Comp card and Portfolio buttons set.
    bulkToolbar?.querySelectorAll(".thumb-bulk-show-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!selectedForBulk.size) { toast("Tick the checkbox on each photo first."); return; }
        const usage = btn.dataset.usage;
        let n = 0, kept = 0;
        staged.forEach((item) => {
          if (!selectedForBulk.has(item.id)) return;
          // A Polaroid is left out of the album, so it cannot be album only.
          if (usage === "none" && item.polaroid) { kept++; return; }
          item.usage = usage;
          item.excludeFromCompCard = usage === "portfolio" || usage === "none";
          n++;
        });
        selectedForBulk.clear();
        renderStaged();
        const where = { both: "comp card and portfolio", comp: "comp card only", portfolio: "portfolio only", none: "the album only" }[usage];
        toast(`${n} photo${n === 1 ? " now shows" : "s now show"} on ${where}.${kept ? ` ${kept} Polaroid${kept === 1 ? " was" : "s were"} left as before.` : ""}`);
      });
    });
    // Kind of work, a look at a time: tick the photos of one look, click its kind.
    // "Follow album" clears the tag, so the photos go back to the album's Activity.
    bulkToolbar?.querySelectorAll(".thumb-bulk-look-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!selectedForBulk.size) { toast("Tick the checkbox on each photo of the look first."); return; }
        const look = btn.dataset.look;
        let n = 0;
        staged.forEach((item) => { if (selectedForBulk.has(item.id)) { item.look = look; n++; } });
        selectedForBulk.clear();
        renderStaged();
        toast(look ? `Tagged ${n} photo${n > 1 ? "s" : ""} as ${lookLabel(look)}.` : `${n} photo${n > 1 ? "s" : ""} now follow${n > 1 ? "" : "s"} the album.`);
      });
    });
    // An untagged photo follows the album, so its dropdown says what that means
    // right now — and says it again whenever Activity or Type changes.
    const syncFollowText = () => grid.querySelectorAll('.thumb-look-select option[value=""]').forEach((o) => { o.textContent = followAlbumText(); });
    $("#f_activity")?.addEventListener("change", syncFollowText);
    $("#f_show_polaroids")?.addEventListener("change", () => renderStaged());
    // The photos' note says when the album reaches no model card at all.
    ["#f_on_compcards", "#f_on_portfolio", "#f_feeds_model_cards"].forEach((sel) => $(sel)?.addEventListener("change", () => renderStaged()));
    $("#f_type")?.addEventListener("change", syncFollowText);
    // "Also for" never repeats the main client.
    const forSelect = $("#f_for_client");
    const syncAlsoFor = () => document.querySelectorAll("#f_also_for .also-for-cb").forEach((cb) => {
      const isMain = cb.value === (forSelect?.value || "");
      if (isMain) cb.checked = false;
      cb.closest("label").style.display = isMain ? "none" : "";
    });
    forSelect?.addEventListener("change", syncAlsoFor);
    syncAlsoFor();
    $("#thumbBulkSelectAll")?.addEventListener("click", () => {
      staged.forEach((item) => selectedForBulk.add(item.id));
      renderStaged();
    });
    $("#thumbBulkClear")?.addEventListener("click", () => {
      selectedForBulk.clear();
      renderStaged();
    });
    // Model type: at most MODEL_TYPES_MAX. Enforced by greying out the boxes
    // that are still unticked once the cap is reached, rather than rejecting
    // the pick on submit — the limit is then visible while choosing instead
    // of being discovered after filling in the whole form.
    const modelTypeBoxes = () => Array.from(document.querySelectorAll("#f_model_types .model-type-cb"));
    const readModelTypes = () => modelTypeBoxes().filter((b) => b.checked).map((b) => b.value);
    const syncModelTypeCap = () => {
      const boxes = modelTypeBoxes();
      if (!boxes.length) return;
      const chosen = boxes.filter((b) => b.checked).length;
      const atCap = chosen >= MODEL_TYPES_MAX;
      boxes.forEach((b) => {
        b.disabled = atCap && !b.checked;
        const label = b.closest("label");
        if (label) label.style.opacity = b.disabled ? "0.45" : "1";
      });
      const hint = $("#f_model_types_hint");
      if (hint) {
        hint.textContent = atCap
          ? `Maximum of ${MODEL_TYPES_MAX} reached — untick one to choose a different type.`
          : "Shown beside the model's name on the comp card album, in the lightbox, and on the exported PDF.";
      }
    };
    // Adds a tickbox for a type the picker isn't offering yet, and hands back
    // the box either way. Needed twice over: for a type the studio types in
    // here, and for one an album already carries that no other album does
    // (edited on another device, or hand-written into data.js).
    const ensureModelTypeBox = (name) => {
      const clean = normalizeModelType(name);
      if (!clean) return null;
      const existing = modelTypeBoxes().find((b) => b.value.toLowerCase() === clean.toLowerCase());
      if (existing) return existing;
      const wrap = $("#f_model_types");
      if (!wrap) return null;
      const label = document.createElement("label");
      label.style.cssText = "display: flex; align-items: center; gap: 8px; font-size: var(--font-sm); font-weight: 500; color: var(--ink); cursor: pointer; user-select: none;";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "model-type-cb";
      box.value = clean;
      box.style.cssText = "width: 16px; height: 16px; accent-color: var(--accent-text);";
      box.addEventListener("change", syncModelTypeCap);
      label.appendChild(box);
      label.appendChild(document.createTextNode(" " + modelTypeLabel(clean)));
      wrap.appendChild(label);
      return box;
    };

    const writeModelTypes = (types) => {
      const wanted = modelTypesOf({ modelTypes: types });
      wanted.forEach(ensureModelTypeBox);
      const set = new Set(wanted.map((t) => t.toLowerCase()));
      modelTypeBoxes().forEach((b) => { b.checked = set.has(b.value.toLowerCase()); });
      syncModelTypeCap();
    };

    // "+ Add" is only ever adding an option to this picker — the type becomes
    // a permanent choice for every other album by virtue of this album being
    // saved with it, so there is no separate list to edit and nothing extra
    // to publish.
    const addTypedModelType = () => {
      const input = $("#f_model_type_new");
      if (!input) return;
      const clean = normalizeModelType(input.value);
      if (!clean) { toast("Type a model type first, e.g. Commercial."); return; }
      const existed = modelTypeBoxes().some((b) => b.value.toLowerCase() === clean.toLowerCase());
      const box = ensureModelTypeBox(clean);
      if (!box) return;
      input.value = "";
      if (box.checked) { toast(`${modelTypeLabel(clean)} is already selected.`); return; }
      // At the cap the option is still added — it just isn't ticked, rather
      // than silently doing nothing or quietly dropping an existing pick.
      if (readModelTypes().length >= MODEL_TYPES_MAX) {
        syncModelTypeCap();
        toast(`Added ${modelTypeLabel(clean)} to the list. Untick one to select it.`);
        return;
      }
      box.checked = true;
      syncModelTypeCap();
      toast(existed ? `Selected ${modelTypeLabel(clean)}.` : `Added ${modelTypeLabel(clean)}.`);
    };
    $("#f_model_type_add")?.addEventListener("click", addTypedModelType);
    $("#f_model_type_new")?.addEventListener("keydown", (e) => {
      // Enter in a text field would otherwise submit the whole album form.
      if (e.key === "Enter") { e.preventDefault(); addTypedModelType(); }
    });

    modelTypeBoxes().forEach((b) => b.addEventListener("change", syncModelTypeCap));
    syncModelTypeCap();

    /* ---- who is in this album ------------------------------------------
       The people are picked from the studio's own list rather than typed
       again per album, because typing a name twice is how one model ends up
       with two comp cards. Adding someone here adds them to that list. */
    const pickedModels = new Set();     // keys ticked for the album being edited
    let openModelKey = "";              // whose details are expanded, if any
    const rosterItems = () => (typeof getModels === "function" ? getModels().items : []);
    const rosterFind = (key) => rosterItems().find((m) => m.key === key) || null;
    const rosterName = (key) => { const m = rosterFind(key); return m ? m.name : modelNameFromKey(key); };
    // Everyone the picker offers: the studio's list, plus anyone this album
    // already tags who is somehow missing from it (edited on another device,
    // or written into data.js by hand). Never a shorter list than the album
    // needs, so a tick can never be silently dropped.
    const pickerKeys = () => {
      const seen = new Map();
      rosterItems().forEach((m) => seen.set(m.key, m.name));
      pickedModels.forEach((k) => { if (!seen.has(k)) seen.set(k, modelNameFromKey(k)); });
      return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: "base" }));
    };

    function renderModelPicker() {
      const wrap = $("#f_models");
      if (!wrap) return;
      const keys = pickerKeys();
      wrap.innerHTML = keys.length
        ? keys.map(([key, name]) => `
            <span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px 4px 6px; border: 1px solid ${pickedModels.has(key) ? "var(--accent-text)" : "var(--line-2)"}; border-radius: 20px; background: var(--paper);">
              <label style="display: inline-flex; align-items: center; gap: 6px; font-size: var(--font-sm); font-weight: 500; color: var(--ink); cursor: pointer; user-select: none; margin: 0;">
                <input type="checkbox" class="model-pick-cb" value="${esc(key)}" ${pickedModels.has(key) ? "checked" : ""} style="width: 15px; height: 15px; accent-color: var(--accent-text);" />
                ${esc(name)}
              </label>
              <button type="button" class="model-pick-edit" data-key="${esc(key)}" title="${esc(name)}'s measurements, agency and socials" style="border: 0; background: none; padding: 0 2px; cursor: pointer; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; color: ${openModelKey === key ? "var(--accent-text)" : "var(--ink-soft)"};">${openModelKey === key ? "✕" : "✎"}</button>
            </span>`).join("")
        : `<span style="font-size: var(--font-xs); color: var(--ink-soft);">Nobody on the studio's list yet — add the first person below.</span>`;
      wrap.querySelectorAll(".model-pick-cb").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          const key = e.target.value;
          if (e.target.checked) pickedModels.add(key); else { pickedModels.delete(key); if (openModelKey === key) openModelKey = ""; }
          renderModelPicker();
          syncModelsUi();
        });
      });
      wrap.querySelectorAll(".model-pick-edit").forEach((btn) => {
        btn.addEventListener("click", () => {
          openModelKey = openModelKey === btn.dataset.key ? "" : btn.dataset.key;
          renderModelPicker();
          renderModelDetail();
        });
      });
      renderModelDetail();
    }

    /* One person's own details. They belong to the person and not to this
       shoot, so they follow them onto every card built from any album they
       are in — which is the whole point of the list: a model tagged only on a
       brand's job still has measurements and an agency to print. (The words
       the studio reads here say "their", never "her" or "his": a model may be
       anyone.) */
    const MODEL_DETAIL_FIELDS = [
      ["name", "Name", "e.g. Aisha Khan"],
      ["talent", "Name with their own links", "e.g. Aisha Khan (@aishak; aishakhan.com)"],
      ["height", "Height", "e.g. 5'9 or 175"],
      ["chest", "Chest or bust", "e.g. 32 or 30-32"],
      ["waist", "Waist", "e.g. 26"],
      ["hips", "Hips", "e.g. 36"],
      ["shoes", "Shoes", "e.g. 8 US / 41 EU"],
      ["modelHair", "Hair colour", "e.g. Dark Brown"],
      ["modelEyes", "Eye colour", "e.g. Green"],
      ["modelSize", "T-shirt size", ""],
      ["agencyCredit", "Agency", "e.g. Inega Model Management (@inegamodels; inega.com)"],
      ["modelEmail", "Email", "name@example.com"],
    ];
    function renderModelDetail() {
      const box = $("#f_model_detail");
      if (!box) return;
      if (!openModelKey) { box.style.display = "none"; box.innerHTML = ""; return; }
      const m = rosterFind(openModelKey) || { key: openModelKey, name: modelNameFromKey(openModelKey) };
      box.style.display = "block";
      box.innerHTML = `
        <p style="margin: 0 0 10px; font-family: var(--mono-font); font-size: var(--font-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-soft);">${esc(m.name)} — their own details</p>
        <p style="margin: 0 0 12px; font-size: var(--font-xs); color: var(--ink-soft); line-height: 1.5;">These belong to them, not to this shoot, so they show on their card wherever their photographs came from. Leave anything blank and their albums answer for it instead.</p>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px;">
          ${MODEL_DETAIL_FIELDS.map(([f, label, ph]) => f === "height" ? `
            <div class="field" style="margin: 0;"><span>${esc(label)}</span>${heightGroup({ ft: 'data-md="h-ft"', inch: 'data-md="h-in"', cm: 'data-md="h-cm"', unit: 'data-md="h-unit"' }, m.height)}</div>` : UNIT_CHOICES[f] ? `
            <label class="field" style="margin: 0;"><span>${esc(label)}</span><span style="display: flex; gap: 6px;"><input class="model-detail-in" data-f="${esc(f)}" type="text" value="${esc(bareValue(f, m[f]))}" placeholder="${esc(ph)}" style="flex: 1 1 auto; min-width: 0;" />${unitSelect(f, `class="model-detail-unit" data-f="${esc(f)}"`, m[f])}</span></label>` : f === "shoes" ? `
            <label class="field" style="margin: 0;"><span>${esc(label)}</span><span style="display: flex; gap: 6px;">${shoeSelect(`class="model-detail-shoesys"`, m.shoes)}<input class="model-detail-in" data-f="shoes" type="text" value="${esc(splitShoe(m.shoes).size)}" placeholder="e.g. 9" style="flex: 1 1 auto; min-width: 0;" /></span></label>` : `
            ${f === "modelSize" ? `<label class="field" style="margin: 0;"><span>${esc(label)}</span><select class="model-detail-in" data-f="modelSize"><option value="">Not set</option>${SIZE_LABELS.map((l) => `<option value="${l}"${String(m.modelSize || "").toUpperCase() === l ? " selected" : ""}>${l}</option>`).join("")}</select></label>` : `<label class="field" style="margin: 0;"><span>${esc(label)}</span><input class="model-detail-in" data-f="${esc(f)}" type="text" value="${esc(m[f] || "")}" placeholder="${esc(ph)}" /></label>`}`).join("")}
          <label class="field" style="margin: 0;"><span>Chest or bust — the word their card uses</span>
            <select class="model-detail-in" data-f="chestLabel">${CHEST_LABELS.map((l) => `<option value="${esc(l)}" ${chestLabelOf(m) === l ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
          </label>
          <label class="field" style="margin: 0;"><span>Model type <em class="label-hint">up to ${MODEL_TYPES_MAX}, comma separated</em></span><input class="model-detail-in" data-f="modelTypes" type="text" value="${esc(modelTypesOf(m).join(", "))}" placeholder="e.g. Fashion, Fitness" /></label>
        </div>
        <!-- Nothing on the site asked a model's age, so a minor's measurements
             and email could be published on a card (Sep 2026 audit, P9). -->
        <label style="display: flex; gap: 10px; align-items: flex-start; margin-top: 12px; font-size: var(--font-sm); line-height: 1.45;">
          <input type="checkbox" id="f_model_under18" ${m.under18 ? "checked" : ""} style="margin-top: 3px;" />
          <span><strong>Under 18</strong> — keeps their measurements and email off the site, the comp card and every PDF. Book only with a parent or guardian signing the contract.</span>
        </label>
        <div style="display: flex; gap: 10px; margin-top: 12px; flex-wrap: wrap; align-items: center;">
          <button type="button" id="f_model_detail_save" class="btn btn-ghost" style="height: 36px; padding: 0 16px; font-size: var(--font-xs); font-family: var(--mono-font); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;">Save their details</button>
          <span style="font-size: var(--font-xs); color: var(--ink-soft);">Saved on this device until you publish the album.</span>
        </div>`;
      box.querySelectorAll(".model-detail-in").forEach((el) => {
        el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveOpenModelDetail(); } });
      });
      $("#f_model_detail_save")?.addEventListener("click", saveOpenModelDetail);
    }

    function saveOpenModelDetail() {
      if (!openModelKey) return;
      const box = $("#f_model_detail");
      if (!box) return;
      const vals = {};
      box.querySelectorAll(".model-detail-in").forEach((el) => { vals[el.dataset.f] = String(el.value || "").trim(); });
      box.querySelectorAll(".model-detail-unit").forEach((el) => { vals[el.dataset.f] = composeMeasure(el.dataset.f, vals[el.dataset.f], el.value); });
      vals.height = readHeight(box.querySelector(".height-group"));
      const shoeSys = box.querySelector(".model-detail-shoesys");
      if (shoeSys) vals.shoes = composeShoe(shoeSys.value, vals.shoes);
      const name = vals.name || modelNameFromKey(openModelKey);
      if (!name) { toast("A model needs a name — their card has nothing to print without one."); return; }
      const agencyCredit = vals.agencyCredit || "";
      const record = {
        ...(rosterFind(openModelKey) || {}),
        key: openModelKey,
        name,
        talent: vals.talent || name,
        height: vals.height, chest: vals.chest, chestLabel: chestLabelOf({ chestLabel: vals.chestLabel }),
        waist: vals.waist, hips: vals.hips, shoes: vals.shoes,
        modelHair: vals.modelHair, modelEyes: vals.modelEyes, modelSize: vals.modelSize || "",
        // Typed as one credit line and stored split, because the card and the
        // PDFs print the agency's name and link its handle separately.
        agencyCredit,
        agency: getTalentCleanName(agencyCredit),
        agencyHandle: igHandleFromCredit(agencyCredit),
        agencySite: siteFromCredit(agencyCredit),
        agencyLinks: socialsFromCredit(agencyCredit),
        modelEmail: vals.modelEmail,
        modelTypes: modelTypesOf({ modelTypes: String(vals.modelTypes || "").split(",") }),
        under18: !!box.querySelector("#f_model_under18")?.checked,
        updatedAt: Date.now(),
      };
      if (!record.under18) delete record.under18;
      writeModelRecord(record);
      toast(`Saved ${name}'s details.`);
      renderModelPicker();
    }

    // One way in and out of the studio's list, so nothing writes a half-clean
    // record: cleanModels decides the shape, saveModels persists it, and the
    // live MODELS every page reads is refreshed in the same breath.
    function writeModelRecord(record) {
      const state = (typeof getModels === "function") ? getModels() : { items: [], deleted: [] };
      const items = state.items.filter((m) => m.key !== record.key).concat([record]);
      if (typeof saveModels === "function") saveModels({ items, deleted: state.deleted });
    }

    // "+ Add" takes the same "Name (@handle; site.com)" a credit is typed in,
    // because that is the form every other name field on this page uses.
    function addTypedModel() {
      const input = $("#f_model_new");
      if (!input) return;
      const credit = String(input.value || "").trim();
      const name = getTalentCleanName(credit);
      if (!name) { toast("Type a name first, e.g. Aisha Khan (@aishak)."); return; }
      const key = modelKeyOf(name);
      if (!key) { toast("That name has no letters or digits to make a tag from."); return; }
      const existing = rosterFind(key);
      if (!existing) {
        writeModelRecord({ key, name, talent: credit || name, modelTypes: [], agencyLinks: [], updatedAt: Date.now() });
      }
      input.value = "";
      pickedModels.add(key);
      // Straight into their details when they are new: a model added from a brand
      // shoot has no album of their own to carry their measurements, and a comp
      // card with no measurements is not a comp card.
      openModelKey = existing ? openModelKey : key;
      renderModelPicker();
      syncModelsUi();
      toast(existing ? `${existing.name} is in this album.` : `Added ${name}. Fill in their details below.`);
    }

    /* What the rest of the form does about who is in the album.
       One model: their own stats live on their record, and the album's Model
       stats fieldset edits them — the studio should not have to know there
       are two places. Several: those fields cannot mean anything, so they are
       replaced by a line pointing at each person's own details. */
    function syncModelsUi() {
      const n = pickedModels.size;
      const feedsRow = $("#f_feeds_row");
      if (feedsRow) feedsRow.style.display = n ? "flex" : "none";
      const hint = $("#f_feeds_hint");
      if (hint) {
        hint.textContent = n
          ? ($("#f_feeds_model_cards")?.checked
              ? (n === 1 ? "On. Every photo here shows on their card." : `On. Each photo shows on the cards of whoever is ticked in it below.`)
              : "Off. Nothing from this album reaches anyone's card — tick this once the work is the model's to show.")
          : "";
      }
      const statsFs = $("#modelStatsFieldset");
      const statsNote = $("#f_stats_shared_note");
      if (statsFs) {
        const many = n > 1;
        statsFs.style.display = many ? "none" : "";
        if (statsNote) {
          statsNote.style.display = many ? "block" : "none";
          statsNote.textContent = many
            ? `${n} models in this album — measurements, agency and model type belong to each of them, so edit those with the ✎ beside their name above.`
            : "";
        }
      }
      renderBulkPeople();
      // The per-photo "Who's in it" row appears and disappears with the
      // second model, so the grid has to be rebuilt.
      if (typeof renderStaged === "function") renderStaged();
    }

    // Tag everything selected as one person in a click. Adding rather than
    // replacing, so a frame with two models is two clicks and not a fight:
    // select the frames she is in, click her, select the frames he is in,
    // click him, and the frame in both ends up with both.
    function renderBulkPeople() {
      const wrap = $("#thumbBulkPeople");
      if (!wrap) return;
      const keys = [...pickedModels];
      if (keys.length < 2) { wrap.style.display = "none"; wrap.innerHTML = ""; return; }
      wrap.style.display = "inline-flex";
      wrap.innerHTML = `<span style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-soft);">Who's in it:</span>`
        + keys.map((k) => `<button type="button" class="thumb-bulk-person-btn" data-key="${esc(k)}" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink); cursor:pointer;">${esc(rosterName(k))}</button>`).join("")
        + `<button type="button" class="thumb-bulk-person-btn" data-key="" style="font-family:var(--mono-font); font-size: var(--font-xs); font-weight:700; padding:5px 10px; border-radius:5px; border:1px solid var(--line-2); background:var(--paper); color:var(--ink-soft); cursor:pointer;">Nobody</button>`;
      wrap.querySelectorAll(".thumb-bulk-person-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!selectedForBulk.size) { toast("Tick the checkbox on each photo this person is in first."); return; }
          const key = btn.dataset.key;
          let n = 0;
          staged.forEach((item) => {
            if (!selectedForBulk.has(item.id)) return;
            n++;
            if (!key) { item.models = []; return; }
            const have = Array.isArray(item.models) ? item.models.slice() : [];
            if (!have.includes(key)) have.push(key);
            item.models = have;
          });
          selectedForBulk.clear();
          renderStaged();
          toast(key ? `${rosterName(key)} is in ${n} photo${n === 1 ? "" : "s"}.` : `Cleared the people on ${n} photo${n === 1 ? "" : "s"}.`);
        });
      });
    }

    $("#f_model_add")?.addEventListener("click", addTypedModel);
    $("#f_model_new")?.addEventListener("keydown", (e) => {
      // Enter in a text field would otherwise submit the whole album form.
      if (e.key === "Enter") { e.preventDefault(); addTypedModel(); }
    });
    $("#f_feeds_model_cards")?.addEventListener("change", syncModelsUi);

    const diagInput = $("#f_diagram_file"), diagPreview = $("#diagramPreview"), diagImg = $("#f_diagram_img"), diagVisibility = $("#f_diagram_visibility"), clearDiagBtn = $("#clearDiagramBtn");
    /* "Testimonial Only (No Photoshoot Album)" used to live here: a tick that
       turned this whole form into a one-quote editor, filed the result as an
       album with no photos, and left five places in app.js having to remember
       to hide it from the real albums. Testimonials have their own screen now
       — the studio panel on /testimonials — so the mode and everything that
       relabelled the form for it are gone.

       One thing it did has to survive it: the mentor row is hidden in the
       markup and was revealed by that code, because it was hidden only inside
       the mode. A mentor can be credited on any shoot, so it is simply shown. */
    { const row = $("#f_mentor_row"); if (row) row.style.display = ""; }

    let diagramDataUrl = null;

    diagInput?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (file && file.type.startsWith("image/")) {
        const raw = await readAsDataURL(file);
        diagramDataUrl = await resize(raw, 1200);
        diagImg.src = diagramDataUrl;
        diagPreview.style.display = "block";
      } else {
        diagramDataUrl = null;
        diagImg.src = "";
        diagPreview.style.display = "none";
      }
    });

    clearDiagBtn?.addEventListener("click", () => {
      diagramDataUrl = null;
      diagInput.value = "";
      diagImg.src = "";
      diagPreview.style.display = "none";
    });
    
    let editingShoot = null;
    if (editId) {
      editingShoot = shootsNow().find(x => x.id === editId);
      if (editingShoot) {
        const pageTitle = $(".page-head h1");
        if (pageTitle) pageTitle.textContent = `Edit album · ${editingShoot.title || "Untitled"}`;
        const pageSub = $(".page-head .page-sub");
        if (pageSub) {
          const d = new Date(editingShoot.date);
          const when = isNaN(d) ? (editingShoot.date || "") : d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
          const count = Array.isArray(editingShoot.photos) ? editingShoot.photos.length : 0;
          pageSub.textContent = [editingShoot.type, when, count ? `${count} photo${count === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || `Editing: ${editingShoot.title}`;
        }
        // Status pill mirrors the "Make album public" toggle once the prefill
        // below has set it (same tick, so a 0ms defer is enough).
        setTimeout(() => {
          const pill = $("#uploadStatusPill"), pubCb = $("#f_is_public");
          if (!pill) return;
          const paint = () => { const live = !!pubCb?.checked; pill.textContent = live ? "Published · public" : "Hidden from site · book only"; pill.classList.toggle("is-live", live); };
          pubCb?.addEventListener("change", paint);
          paint();
        }, 0);
        pub.textContent = "Save changes";
        const stickyPubLabel = $("#stickyPublishBtn");
        if (stickyPubLabel) stickyPubLabel.textContent = "Save changes";
        
        $("#f_brand").value = editingShoot.brand || "Other";

        $("#f_title").value = editingShoot.title || "";
        $("#f_activity").value = editingShoot.activity || "";
        $("#f_type").value = editingShoot.type || "";
        $("#f_season").value = editingShoot.season || "";
        $("#f_photographer").value = editingShoot.photographer || "nerdyphotographer.in";
        if ($("#f_photographer2")) $("#f_photographer2").value = editingShoot.secondaryPhotographers || "";
        $("#f_ad").value = editingShoot.artDirector || "";
        $("#f_stylist").value = (editingShoot.stylist && editingShoot.stylist !== "—") ? editingShoot.stylist : "";
        $("#f_hair").value = (editingShoot.hair && editingShoot.hair !== "—") ? editingShoot.hair : "";
        $("#f_mua").value = (editingShoot.mua && editingShoot.mua !== "—") ? editingShoot.mua : "";
        if ($("#f_video")) $("#f_video").value = (editingShoot.videographer && editingShoot.videographer !== "—") ? editingShoot.videographer : "";
        $("#f_talent").value = editingShoot.talent || "";
        $("#f_location").value = editingShoot.location || "";
        $("#f_desc").value = editingShoot.description || "";
        $("#f_tags").value = editingShoot.tags || "";
        $("#f_gear").value = editingShoot.gear || "";
        $("#f_client").value = editingShoot.client || "";
        // An album saved before clients existed shows the client its page rules
        // already give it, so saving it again changes nothing on the site.
        if ($("#f_for_client")) $("#f_for_client").value = albumClients(editingShoot)[0] || legacyClientOf(editingShoot);
        document.querySelectorAll("#f_also_for .also-for-cb").forEach((cb) => { cb.checked = albumClients(editingShoot).slice(1).includes(cb.value); });
        syncAlsoFor();
        // Who is in it. An album tagged explicitly says so; one from before
        // tagging existed is read with the same rule the pages read it with,
        // so opening an old test shoot shows its model already ticked rather
        // than an empty picker over an album that plainly has a model in it.
        albumModelKeys(editingShoot).forEach((k) => pickedModels.add(k));
        if ($("#f_feeds_model_cards")) $("#f_feeds_model_cards").checked = feedsModelCards(editingShoot);
        const loadMeasure = (kind, raw) => {
          if (kind === "height") {
            const h = heightParts(raw), g = $("#f_height_unit")?.closest(".height-group");
            if (g) {
              const [ftEl, inEl, cmEl] = g.querySelectorAll("input");
              ftEl.value = h.ft; inEl.value = h.inch; cmEl.value = h.cm;
              $("#f_height_unit").value = h.unit;
              ftEl.hidden = inEl.hidden = h.unit !== "ftin"; cmEl.hidden = h.unit === "ftin";
            }
            return;
          }
          if ($("#f_" + kind)) $("#f_" + kind).value = bareValue(kind, raw);
          if ($("#f_" + kind + "_unit")) $("#f_" + kind + "_unit").value = guessUnit(kind, raw);
        };
        loadMeasure("height", editingShoot.height);

        // Trigger initial verification updates after loading values (for editing existing albums)
        if ($("#f_mentor")) $("#f_mentor").dispatchEvent(new Event("input"));
        if ($("#f_talent")) $("#f_talent").dispatchEvent(new Event("input"));
        if ($("#f_location")) $("#f_location").dispatchEvent(new Event("input"));
        if ($("#f_stylist")) $("#f_stylist").dispatchEvent(new Event("input"));
        if ($("#f_hair")) $("#f_hair").dispatchEvent(new Event("input"));
        if ($("#f_mua")) $("#f_mua").dispatchEvent(new Event("input"));
        if ($("#f_ad")) $("#f_ad").dispatchEvent(new Event("input"));
        if ($("#f_credits")) $("#f_credits").dispatchEvent(new Event("input"));
        if ($("#f_ig")) $("#f_ig").dispatchEvent(new Event("input"));
        if ($("#f_kavyar")) $("#f_kavyar").dispatchEvent(new Event("input"));
        loadMeasure("chest", editingShoot.chest);
        if ($("#f_chest_label")) $("#f_chest_label").value = chestLabelOf(editingShoot);
        loadMeasure("waist", editingShoot.waist);
        loadMeasure("hips", editingShoot.hips);
        $("#f_shoes").value = splitShoe(editingShoot.shoes).size;
        if ($("#f_shoes_sys")) $("#f_shoes_sys").value = splitShoe(editingShoot.shoes).sys;
        $("#f_model_hair").value = editingShoot.modelHair || "";
        $("#f_model_eyes").value = editingShoot.modelEyes || "";
        if ($("#f_model_size")) $("#f_model_size").value = SIZE_LABELS.includes(String(editingShoot.modelSize || "").toUpperCase()) ? String(editingShoot.modelSize).toUpperCase() : "";
        if ($("#f_agency")) {
          const socials = [cleanIgHandle(editingShoot.agencyHandle) ? "@" + cleanIgHandle(editingShoot.agencyHandle) : "", editingShoot.agencySite || ""].filter(Boolean);
          $("#f_agency").value = editingShoot.agencyCredit || (editingShoot.agency ? editingShoot.agency + (socials.length ? ` (${socials.join("; ")})` : "") : "");
        }
        if ($("#f_model_email")) $("#f_model_email").value = editingShoot.modelEmail || "";
        writeModelTypes(editingShoot.modelTypes);
        if ($("#f_show_stats_comp")) $("#f_show_stats_comp").checked = (editingShoot.showStatsOnCompCard !== false);
        if ($("#f_show_stats_port")) $("#f_show_stats_port").checked = (editingShoot.showStatsOnModelPortfolio !== false);
        if ($("#f_show_test_shoot_cat")) $("#f_show_test_shoot_cat").checked = !!editingShoot.showTestShootCategory;
        if ($("#f_mentor")) $("#f_mentor").value = editingShoot.mentor || "";
        if ($("#f_credits")) $("#f_credits").value = editingShoot.credits || "";
        if (editingShoot.pdfUrl) pdfDataUrl = editingShoot.pdfUrl;
        const toIsoDate = (dStr) => {
          if (!dStr) return "";
          if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
          const t = Date.parse(dStr);
          if (isNaN(t)) return "";
          const d = new Date(t);
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, "0");
          return `${y}-${m}-01`;
        };
        $("#f_date").value = toIsoDate(editingShoot.date);
        $("#f_ig").value = editingShoot.instagram || "";
        $("#f_kavyar").value = editingShoot.kavyar || "";
        $("#f_link").value = editingShoot.link || "";
        $("#f_rights").value = editingShoot.rights || "";
        
        if (editingShoot.lightingDiagram) {
          diagramDataUrl = editingShoot.lightingDiagram;
          diagImg.src = diagramDataUrl;
          diagPreview.style.display = "block";
        }
        if (editingShoot.lightingDiagramVisibility) {
          diagVisibility.value = editingShoot.lightingDiagramVisibility;
        }
        const featInput = $("#f_featured");
        if (featInput) {
          featInput.checked = !!editingShoot.featured;
        }
        // One box per page, ticked where the album appears today.
        const onCompcardsInput = $("#f_on_compcards");
        if (onCompcardsInput) onCompcardsInput.checked = showsOnModelPage(editingShoot, "Comp Cards");
        const onPortfolioInput = $("#f_on_portfolio");
        if (onPortfolioInput) onPortfolioInput.checked = showsOnModelPage(editingShoot, "Model Portfolio");
        const polaroidsInput = $("#f_show_polaroids");
        if (polaroidsInput) polaroidsInput.checked = editingShoot.showPolaroidsInAlbum === true;
        const disableDownloadInput = $("#f_disable_download");
        if (disableDownloadInput) {
          disableDownloadInput.checked = !!editingShoot.disableCompCardDownload;
        }

        // Load visibility settings (cache DOM refs to avoid repeated queries)
        const visibilityFields = [
          { id: "#f_is_public", prop: "isPublic" },
          { id: "#f_show_credits", prop: "showCredits" },
          { id: "#f_show_pdf", prop: "showPdf" },
          { id: "#f_show_instagram", prop: "showInstagram" },
          { id: "#f_show_kavyar", prop: "showKavyar" },
          { id: "#f_show_testimonials", prop: "showTestimonials" },
          { id: "#f_show_stats", prop: "showStats" },
          { id: "#f_show_gear", prop: "showGear" },
          { id: "#f_show_location", prop: "showLocation" }
        ];
        visibilityFields.forEach(({ id, prop }) => {
          const el = $(id);
          if (el) el.checked = editingShoot[prop] !== false;
        });
        // Agency defaults to shown, the email to hidden: it is personal data.
        REP_SWITCHES.forEach(([id, what]) => REP_SURFACES.forEach(([sfx, sf]) => { const el = $(`#f_show_${id}_${sfx}`); if (el) el.checked = showRep(editingShoot, what, sf); }));
        { const el = $("#f_show_crew_socials"); if (el) el.checked = editingShoot.showCrewSocials === true; }
        { const el = $("#f_crew_show"); if (el) el.value = JSON.stringify(editingShoot.crewShow || {}); }

        staged = editingShoot.photos.map(p => {
          const isCover = editingShoot.coverPhotoId ? (p.id.split("-")[0] === editingShoot.coverPhotoId) : false;
          let pos = p.objectPosition || (isCover ? "top" : "center");
          if (isCover && pos === "center") pos = "top";
          return {
            id: p.id.split("-")[0],
            // The id it was published under, kept for life (see the save).
            fullId: p.id,
            dataUrl: p.dataUrl,
            url: p.url,
            name: "Existing Frame",
            objectPosition: pos,
            isCover,
            manuallyAligned: !!(p.objectPosition && p.objectPosition !== "center"),
            caption: p.caption || "",
            onHome: !!p.onHome,
            ...(typeof p.homeFocalX === "number" ? { homeFocalX: p.homeFocalX, homeFocalY: p.homeFocalY } : {}),
            // A Polaroid with Usage "Album only" would show nowhere: read as Both.
            excludeFromCompCard: (p.polaroid === true && p.usage === "none") ? false : !!p.excludeFromCompCard,
            usage: (p.polaroid === true && p.usage === "none") ? "both" : (p.usage || (p.excludeFromCompCard ? "portfolio" : "both")),
            polaroid: p.polaroid === true,
            angle: p.angle || "",
            look: p.look || "",
            // Who is in the frame. Another field this explicit list would drop
            // on save if it were left out — re-saving a tagged album would
            // untag every photograph in it.
            models: Array.isArray(p.models) ? p.models.slice() : [],
            // The 480/960px variants have to ride along through the edit form.
            // This mapping is an explicit field list, so anything missing from
            // it is silently dropped on save — which is how editing an album
            // (even just to change its type) stripped every responsive path it
            // had, orphaning the generated files and sending phone visitors
            // back to downloading full-size images.
            ...(p.small ? { small: p.small } : {}),
            ...(p.medium ? { medium: p.medium } : {}),
            ...(typeof p.focalX === "number" ? { focalX: p.focalX, focalY: p.focalY } : {})
          };
        });
        if (staged.length && !staged.some(x => x.isCover)) {
          staged[0].isCover = true;
          if (!staged[0].manuallyAligned) staged[0].objectPosition = "top";
        }
      }
    }
    async function ingest(files) {
      const imgs = Array.from(files).filter(isPhotoFile);
      if (!imgs.length) { toast("Those weren't images — try JPG, PNG or WEBP."); return; }
      const refused = [];
      for (const f of imgs) {
        const ready = await webPhoto(f);
        if (!ready) { refused.push(f.name); continue; }
        staged.push({
          id: uid(),
          dataUrl: ready,
          name: f.name,
          // The camera file itself, held (not read) until the album is saved,
          // so its original can be kept (v633). Never part of the album record.
          original: f,
          objectPosition: staged.length === 0 ? "top" : "center",
          isCover: staged.length === 0,
          manuallyAligned: false,
          // New uploads default to the comp-card page only; the admin
          // opts photos into Portfolio (or Both) manually per photo.
          usage: "comp",
          excludeFromCompCard: false
        });
      }
      renderStaged();
      if (refused.length) toast(refusedPhotosText(refused));
    }
    const stickyNote = $("#stickyQueueNote");
    const stickyPub = $("#stickyPublishBtn");
    const stickyBar = $("#uploadStickyBar");
    $("#stickyPublishBtn")?.addEventListener("click", () => pub.click());
    $("#stickyJumpPhotos")?.addEventListener("click", () => {
      ($("#dropzone") || $(".dropzone"))?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    // The bar is position: fixed (see styles.css), so it decides its own
    // visibility: shown only while the form is on screen and the real
    // Publish/Save button is not — at the bottom of the page the button
    // itself is right there and a second copy over it just gets in the way.
    if (stickyBar && form && "IntersectionObserver" in window) {
      let formOnScreen = false, realBtnOnScreen = false;
      const syncBar = () => stickyBar.classList.toggle("is-hidden", !formOnScreen || realBtnOnScreen);
      stickyBar.classList.add("is-hidden");
      new IntersectionObserver(([e]) => { formOnScreen = e.isIntersecting; syncBar(); }, { threshold: 0 }).observe(form);
      new IntersectionObserver(([e]) => { realBtnOnScreen = e.isIntersecting; syncBar(); }, { threshold: 0, rootMargin: "0px 0px 40px 0px" }).observe(pub);
    }

    // Collapsible optional sections (model stats, testimonials, lighting) and
    // the section strip. Collapse is a class on the fieldset that hides its
    // .fs-body — deliberately not style.display on the fieldset itself, which
    // updateTestimonialFormState already owns for testimonial-only mode.
    const setCollapsed = (fs, collapsed) => {
      fs.classList.toggle("is-collapsed", collapsed);
      const btn = fs.querySelector(".fs-toggle");
      if (btn) { btn.setAttribute("aria-expanded", String(!collapsed)); btn.textContent = collapsed ? "+ Expand" : "− Collapse"; }
    };
    form.querySelectorAll(".fs-collapsible").forEach(fs => {
      fs.querySelector(".fs-toggle")?.addEventListener("click", () => {
        fs.dataset.userToggled = "1";
        setCollapsed(fs, !fs.classList.contains("is-collapsed"));
      });
    });
    const fieldVal = (id) => ($("#" + id)?.value || "").trim();
    const refreshSectionSummaries = () => {

      const hasDiagram = ($("#diagramPreview") && $("#diagramPreview").style.display !== "none") || !!($("#f_diagram_file")?.files?.length);
      const sumL = $("#fsSummaryLighting");
      if (sumL) sumL.textContent = hasDiagram ? `Diagram attached · ${$("#f_diagram_visibility")?.selectedOptions?.[0]?.textContent || ""}` : "No diagram attached";

      const statsFilled = ["f_height", "f_chest", "f_waist", "f_hips", "f_shoes", "f_model_hair", "f_model_eyes", "f_model_size"].filter(id => fieldVal(id)).length;
      const types = form.querySelectorAll(".model-type-cb:checked").length;
      const isCompish = /Test Shoot|Selective Collaboration/.test(fieldVal("f_type")) || !!($("#f_on_compcards")?.checked || $("#f_on_portfolio")?.checked);
      const sumS = $("#fsSummaryStats");
      if (sumS) {
        const parts = [];
        if (types) parts.push(`${types} model type${types > 1 ? "s" : ""}`);
        if (statsFilled) parts.push(`${statsFilled} of 8 measurements`);
        sumS.textContent = parts.length ? parts.join(" · ") : (isCompish ? "Comp card — add model type & measurements" : "Only for comp cards — measurements, model type");
      }

      // Sections open themselves when they have content (edit mode) or are
      // relevant to the shoot type, unless the admin has toggled them by hand.
      const auto = (fs, open) => { if (fs && !fs.dataset.userToggled) setCollapsed(fs, !open); };
      auto($("#fieldsetLighting"), hasDiagram);
      auto($("#modelStatsFieldset"), isCompish || statsFilled > 0 || types > 0);
    };
    form.addEventListener("input", refreshSectionSummaries);
    form.addEventListener("change", refreshSectionSummaries);
    // The diagram preview appears after an async FileReader, not on the change
    // event itself; the same goes for clearing it.
    $("#f_diagram_file")?.addEventListener("change", () => setTimeout(refreshSectionSummaries, 300));
    $("#clearDiagramBtn")?.addEventListener("click", () => setTimeout(refreshSectionSummaries, 0));
    refreshSectionSummaries();
    // Edit-mode prefill runs later in this function; a deferred pass reads it.
    setTimeout(refreshSectionSummaries, 0);

    const strip = $("#uploadSections");
    if (strip) {
      const chips = Array.from(strip.querySelectorAll("button[data-target]"));
      // Tabs: one section on screen at a time. "Extras" owns two fieldsets
      // (testimonials + lighting). A fieldset that testimonial-only mode has
      // hidden inline (style.display, see updateTestimonialFormState) stays
      // hidden whichever tab is on, and a chip whose every fieldset is hidden
      // that way disappears with it.
      const groups = { fieldsetLighting: ["fieldsetLighting"] };
      const fsOf = (key) => (groups[key] || [key]).map(id => document.getElementById(id)).filter(Boolean);
      const tabbed = new Set(chips.flatMap(ch => fsOf(ch.dataset.target)));
      const chipUsable = (ch) => fsOf(ch.dataset.target).some(f => f.style.display !== "none");
      let current = null;
      const activate = (key) => {
        current = key;
        const show = new Set(fsOf(key));
        tabbed.forEach(f => f.classList.toggle("tab-hidden", !show.has(f)));
        show.forEach(f => { if (f.classList.contains("is-collapsed")) { f.dataset.userToggled = "1"; setCollapsed(f, false); } });
        chips.forEach(ch => ch.classList.toggle("active", ch.dataset.target === key));
        form.dataset.tab = key;
      };
      const syncChips = () => {
        chips.forEach(ch => { ch.hidden = !chipUsable(ch); });
        const cur = chips.find(ch => ch.dataset.target === current);
        if (!cur || cur.hidden) { const first = chips.find(ch => !ch.hidden); if (first) activate(first.dataset.target); }
      };
      chips.forEach(ch => ch.addEventListener("click", () => activate(ch.dataset.target)));
      // Browser validation cannot focus a control inside a hidden tab, so a
      // required field left empty on another tab would fail silently.
      form.addEventListener("invalid", (e) => {
        const f = e.target.closest("fieldset");
        if (!f || !f.classList.contains("tab-hidden")) return;
        const owner = chips.find(ch => fsOf(ch.dataset.target).includes(f));
        if (owner) activate(owner.dataset.target);
      }, true);
      if ("MutationObserver" in window) {
        const mo = new MutationObserver(syncChips);
        tabbed.forEach(f => mo.observe(f, { attributes: true, attributeFilter: ["style"] }));
      }
      activate(chips[0].dataset.target);
      syncChips();
    }
    /* The two copy buttons on "Where it shows" (v638). Both only mark what the
       next save should also do, so nothing changes until the album is saved.

       "Use these for new albums" keeps a snapshot on this album
       (newAlbumDefaults); a new album starts from the newest one. Only what
       people see: never where an album appears, never an email or a brand
       credit, since the next album may be someone else. */
    let newDefaults = null;     // set by the button, saved with this album
    let applyToModel = "";      // model key: copy to their other albums on save
    const DEFAULT_TICKS = [
      ...["ig", "kavyar", "linkedin", "behance", "website", "agency", "agency_ig", "agency_kavyar", "agency_linkedin", "agency_behance", "agency_website"]
        .flatMap((id) => ["cc", "home", "pdf"].map((s) => `f_show_${id}_${s}`)),
      "f_show_crew_socials", "f_show_stats_comp", "f_show_stats_port", "f_show_credits", "f_show_pdf", "f_show_instagram", "f_show_kavyar", "f_show_location"
    ];
    const savedDefaults = () => shootsNow()
      .filter((s) => s && !s.demo && s.newAlbumDefaults && s.newAlbumDefaults.ticks)
      .sort((a, b) => (Number(b.newAlbumDefaults.at) || 0) - (Number(a.newAlbumDefaults.at) || 0))[0] || null;
    // A model's other albums: the ones with them alone, and a count of the shared ones.
    const modelAlbums = (key) => {
      const theirs = shootsNow().filter((s) => s && !s.demo && s.id !== (editingShoot && editingShoot.id) && albumModelKeys(s).includes(key));
      return { alone: theirs.filter((s) => albumModelKeys(s).length === 1), shared: theirs.filter((s) => albumModelKeys(s).length > 1).length };
    };
    /* Copies the model, agency and measurement choices. Each album is first
       merged with the published copy as it is now, so an edit made on another
       computer is not undone by this one. */
    const copyToModelAlbums = async (key, patch) => {
      const live = new Map();
      try {
        const res = await fetch(`/data.js?live=${Date.now()}`, { cache: "no-store" });
        if (res.ok) (parseShootsFromDataJs(await res.text()) || []).forEach((s) => live.set(s.id, s));
      } catch (e) { /* offline: this computer's copy is all there is */ }
      let n = 0;
      for (const s of modelAlbums(key).alone) {
        const published = live.get(s.id);
        const base = published ? mergeAlbumCopies({ ...s }, published) : s;
        await putShoot({ ...base, ...patch, updatedAt: Date.now() });
        n++;
      }
      return n;
    };

    /* "Where it shows" (v634): the drop-downs and the three presets are only
       views onto the ticks, never a second store. Choosing one sets the ticks
       (with a change event each); a tick changed by hand updates the
       drop-down. What is saved is exactly what it always was. */
    {
      const SF = ["cc", "home", "pdf"];
      const LINKS = {
        model: { ig: "ig", email: "email", all: ["ig", "kavyar", "linkedin", "behance", "website", "email"] },
        agency: { ig: "agency_ig", email: "agency_email", all: ["agency_ig", "agency_kavyar", "agency_linkedin", "agency_behance", "agency_website", "agency_email"] }
      };
      const box = (id, s) => $(`#f_show_${id}_${s}`);
      const everywhere = (id) => SF.every((s) => !!box(id, s)?.checked);
      const nowhere = (id) => SF.every((s) => !box(id, s)?.checked);
      // What the ticks add up to, or "custom" when they are mixed.
      const stateOf = (who) => {
        const L = LINKS[who], web = L.all.filter((id) => id !== L.email);
        if (who === "agency") {
          if (nowhere("agency") && L.all.every(nowhere)) return "hidden";
          if (!everywhere("agency")) return "custom";
        }
        if (L.all.every(nowhere)) return "names";
        if (everywhere(L.ig) && L.all.filter((id) => id !== L.ig).every(nowhere)) return "ig";
        if (web.every(everywhere)) return "all";
        return "custom";
      };
      const tick = (el, v) => { if (el && el.checked !== v) { el.checked = v; el.dispatchEvent(new Event("change", { bubbles: true })); } };
      const apply = (who, v) => {
        const L = LINKS[who];
        if (v === "custom") return;
        if (who === "agency") SF.forEach((s) => tick(box("agency", s), v !== "hidden"));
        L.all.forEach((id) => SF.forEach((s) => {
          // "All links" leaves the email as it was: it is personal data, and only Fine-tune switches it on.
          if (v === "all" && id === L.email) return;
          tick(box(id, s), v === "all" || (v === "ig" && id === L.ig));
        }));
      };
      const setCrew = (v) => tick($("#f_show_crew_socials"), v);
      /* Each other person credited (v636): their choice is kept in #f_crew_show
         as album.crewShow, only where it differs from where they start (the
         crew-links tick; a brand starts not credited). */
      const ROLE_INPUT = { secondaryPhotographers: "f_photographer2", artDirector: "f_ad", stylist: "f_stylist", hair: "f_hair", mua: "f_mua", videographer: "f_video", mentor: "f_mentor", client: "f_client" };
      const typed = (role) => { const v = (($("#" + ROLE_INPUT[role]) || {}).value || "").trim(); return v === "—" ? "" : v; };
      const startOf = (role) => (role === "client" ? "hidden" : $("#f_show_crew_socials")?.checked ? "all" : "names");
      const readPick = () => { try { const o = JSON.parse($("#f_crew_show")?.value || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
      const writePick = (o) => { const el = $("#f_crew_show"); if (el) el.value = JSON.stringify(o); };
      const choiceOf = (role) => readPick()[role] || startOf(role);
      const setChoice = (role, v) => { const pick = readPick(); if (v === startOf(role)) delete pick[role]; else pick[role] = v; writePick(pick); };
      const peopleHere = () => (CREW_ROLES || []).filter(([role]) => typed(role));
      /* "Location & other": Hidden, names, or names with their links, for the shoot's location and its Other credits.
         The location is the Location tick (showLocation). The Other credits are the "credits" entry of crewShow, a choice of
         their own that is not a row of people. A part counts only when this album has it, so a choice never touches
         something that is not there, and the row is not shown at all when there is neither (see paint). */
      const placeHere = () => { const v = (($("#f_location") || {}).value || "").trim(); return !!v && v !== "—"; };
      const otherHere = () => !!(($("#f_credits") || {}).value || "").trim();
      const crewRowState = () => {
        const shown = [];
        if (placeHere()) shown.push(!!$("#f_show_location")?.checked);
        if (otherHere()) shown.push(!!$("#f_show_credits")?.checked && readPick().credits !== "hidden");
        if (shown.length && shown.every((on) => !on)) return "hidden";
        if (shown.some((on) => !on)) return "custom";
        return $("#f_show_crew_socials")?.checked ? "all" : "names";
      };
      const applyCrewRow = (v) => {
        if (v === "custom") return;
        const on = v !== "hidden";
        if (placeHere()) tick($("#f_show_location"), on);
        if (otherHere()) {
          if (on) tick($("#f_show_credits"), true);
          const pick = readPick();
          if (on) delete pick.credits; else pick.credits = "hidden";
          writePick(pick);
        }
        if (on) setCrew(v === "all");
      };
      const paintPeople = () => {
        const host = $("#wisPeople");
        if (!host) return;
        const rows = peopleHere();
        // Rebuilt only when who is credited changes, so a drop-down is never replaced under the pointer.
        const sig = rows.map(([r]) => `${r}:${typed(r)}`).join("|");
        if (host.dataset.sig !== sig) {
          host.dataset.sig = sig;
          host.innerHTML = rows.map(([role, label]) => {
            const names = typed(role).split(",").map((x) => getTalentCleanName(x.trim())).filter(Boolean).join(", ");
            const opts = (role === "client"
              ? [["hidden", "Not credited"], ["names", "Credit by name"], ["ig", "Name + Instagram"], ["all", "Name + all links"]]
              : [["hidden", "Hidden"], ["names", "Name only"], ["ig", "Name + Instagram"], ["all", "Name + all links"]])
              .map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
            return `<div class="wis-person"><div class="wis-row"><strong>${esc(label)}</strong><select data-role="${role}" aria-label="What shows about ${esc(label)}">${opts}</select><span class="wis-note wis-who">${esc(names)}</span></div><p class="wis-missing" data-miss="${role}" hidden></p></div>`;
          }).join("");
        }
        host.querySelectorAll("select[data-role]").forEach((sel) => {
          const role = sel.dataset.role;
          sel.value = choiceOf(role);
          const miss = host.querySelector(`[data-miss="${role}"]`);
          if (!miss) return;
          const text = typed(role), ig = /@|instagram\.com/i.test(text), any = ig || /\(/.test(text);
          const where = role === "client" ? "in the Client box under Details & links" : "under Credits";
          const msg = sel.value === "ig" && !ig ? `No Instagram is saved for them. Add it ${where}, like Name (@handle).`
            : sel.value === "all" && !any ? `No links are saved for them. Add them ${where}, like Name (@handle; website).` : "";
          miss.textContent = msg;
          miss.hidden = !msg;
        });
      };
      const paint = () => {
        const m = $("#wisModel"), a = $("#wisAgency"), c = $("#wisCrew");
        if (!m || !a || !c) return;
        m.value = stateOf("model");
        a.value = stateOf("agency");
        c.value = crewRowState();
        // Nothing to choose on an album with no location and no other credits: the row is not there.
        const locWrap = $("#wisLocWrap");
        if (locWrap) locWrap.hidden = !placeHere() && !otherHere();
        const locNote = $("#wisLocNote");
        if (locNote) locNote.textContent = (placeHere() && otherHere() ? "Location and other credits" : placeHere() ? "Location" : "Other credits") + (peopleHere().length ? ", and where the crew above start" : "");
        paintPeople();
        // A brand is not part of the presets: crediting one is its own decision.
        const crewAre = (p) => peopleHere().every(([r]) => r === "client" || choiceOf(r) === p);
        const preset = ["names", "ig", "all"].find((p) => m.value === p && a.value === p && c.value === (p === "all" ? "all" : "names") && crewAre(p)) || "";
        form.querySelectorAll("#repVisibility [data-preset]").forEach((b) => { const on = b.dataset.preset === preset; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
        // With the website off, the other places do nothing, and look it.
        const site = !!$("#f_is_public")?.checked;
        form.querySelectorAll(".wis-place").forEach((l) => {
          const isSite = l.dataset.place === "site";
          l.classList.toggle("on", !!l.querySelector("input")?.checked && (isSite || site));
          l.classList.toggle("dim", !isSite && !site);
        });
        const warn = $("#wisFeedsNote"), row = $("#f_feeds_row");
        if (warn) warn.hidden = !(site && row && row.style.display !== "none" && $("#f_feeds_model_cards")?.checked && !$("#f_on_compcards")?.checked);
      };
      $("#wisModel")?.addEventListener("change", (e) => { apply("model", e.target.value); paint(); });
      $("#wisAgency")?.addEventListener("change", (e) => { apply("agency", e.target.value); paint(); });
      $("#wisCrew")?.addEventListener("change", (e) => {
        if (e.target.value === "hidden" || e.target.value === "names" || e.target.value === "all") applyCrewRow(e.target.value);
        paint();
      });
      // The row follows what is typed under Credits and Shoot details, which are on other tabs.
      ["f_location", "f_credits"].forEach((id) => $("#" + id)?.addEventListener("input", () => paint()));
      form.querySelectorAll("#repVisibility [data-preset]").forEach((b) => b.addEventListener("click", () => {
        const p = b.dataset.preset;
        apply("model", p); apply("agency", p); applyCrewRow(p === "all" ? "all" : "names");
        peopleHere().forEach(([role]) => { if (role !== "client") setChoice(role, p); });
        paint();
      }));
      $("#wisPeople")?.addEventListener("change", (e) => {
        const sel = e.target.closest && e.target.closest("select[data-role]");
        if (sel) { setChoice(sel.dataset.role, sel.value); paint(); }
      });
      form.querySelectorAll(".wis-fine").forEach((b) => b.addEventListener("click", () => {
        const d = document.getElementById(b.dataset.fine);
        if (!d) return;
        const open = d.hidden;
        d.hidden = !open;
        b.setAttribute("aria-expanded", String(open));
        b.textContent = open ? "Fine-tune ▾" : "Fine-tune ▸";
      }));
      form.addEventListener("change", (e) => { if (e.target.closest && e.target.closest("#fs_publish")) paint(); });

      /* ---- The two copy buttons (v638) ---- */
      const useBtn = $("#wisUseNew"), modelBtn = $("#wisApplyModel"), copyNote = $("#wisCopyNote");
      let startedFrom = "";
      const theModel = () => (pickedModels.size === 1 ? [...pickedModels][0] : "");
      const paintCopy = () => {
        if (!useBtn || !modelBtn || !copyNote) return;
        useBtn.textContent = newDefaults ? "✓ New albums will use these (undo)" : "Use these for new albums";
        useBtn.setAttribute("aria-pressed", String(!!newDefaults));
        const key = theModel();
        if (applyToModel && applyToModel !== key) applyToModel = "";   // who is in the album changed
        const { alone, shared } = key ? modelAlbums(key) : { alone: [], shared: 0 };
        const name = key ? rosterName(key) : "";
        modelBtn.disabled = !alone.length;
        modelBtn.setAttribute("aria-pressed", String(!!applyToModel));
        modelBtn.textContent = applyToModel ? `✓ Also updating ${alone.length} of ${name}'s albums (undo)`
          : alone.length ? `Apply to ${name}'s other albums (${alone.length})` : "Apply to this model's other albums";
        const notes = [];
        if (newDefaults) notes.push("Save this album to keep them. New albums start with these “what people see” choices; where they appear, emails and brand credit are not copied.");
        if (applyToModel) notes.push(`Saving this album also updates: ${alone.map((s) => s.title || "Untitled").join(", ")}.`);
        if (!applyToModel && !alone.length) notes.push(pickedModels.size > 1 ? "“Apply” works on albums with one model." : key ? `${name} has no other albums of their own${shared ? " (shared albums are left alone)" : ""}.` : "Choose who is in the album to copy these to their other albums.");
        if (startedFrom && !newDefaults) notes.push(`Started from your saved choices (from “${startedFrom}”).`);
        copyNote.textContent = notes.join(" ");
      };
      useBtn?.addEventListener("click", () => {
        if (newDefaults) newDefaults = null;
        else {
          const crew = readPick();
          delete crew.client;
          newDefaults = { at: Date.now(), ticks: Object.fromEntries(DEFAULT_TICKS.map((id) => [id, !!$("#" + id)?.checked])), crew };
        }
        paintCopy();
      });
      // The snapshot is of what is on screen when the album is saved, not when the button was pressed.
      form.addEventListener("change", (e) => {
        if (newDefaults && e.target.closest && e.target.closest("#fs_publish")) {
          const crew = readPick();
          delete crew.client;
          newDefaults = { at: newDefaults.at, ticks: Object.fromEntries(DEFAULT_TICKS.map((id) => [id, !!$("#" + id)?.checked])), crew };
        }
        paintCopy();
      });
      modelBtn?.addEventListener("click", () => {
        if (applyToModel) { applyToModel = ""; paintCopy(); return; }
        const key = theModel();
        if (!key) return;
        const { alone, shared } = modelAlbums(key);
        if (!alone.length) return;
        const email = ["email", "agency_email"].some((id) => ["cc", "home", "pdf"].some((s) => $(`#f_show_${id}_${s}`)?.checked));
        const ask = `When you save this album, copy its model, agency and measurement choices to ${rosterName(key)}'s other album${alone.length === 1 ? "" : "s"} too?\n\n${alone.map((s) => "• " + (s.title || "Untitled")).join("\n")}\n\nWhere each album appears does not change.${email ? "\n\nThis includes SHOWING AN EMAIL ADDRESS." : ""}${shared ? `\n\n${shared} album${shared === 1 ? "" : "s"} shared with other models will be left as ${shared === 1 ? "it is" : "they are"}.` : ""}`;
        if (confirm(ask)) applyToModel = key;
        paintCopy();
      });
      // The model can be ticked on another tab; look again when this one opens.
      if ("MutationObserver" in window) new MutationObserver(() => { paint(); paintCopy(); }).observe(form, { attributes: true, attributeFilter: ["data-tab"] });

      // A new album starts from the choices saved with "Use these for new albums".
      if (!editId) {
        const from = savedDefaults();
        if (from) {
          const { ticks, crew } = from.newAlbumDefaults;
          DEFAULT_TICKS.forEach((id) => { if (typeof ticks[id] === "boolean") tick($("#" + id), ticks[id]); });
          if (crew && typeof crew === "object") writePick({ ...crew });
          startedFrom = from.title || "Untitled";
        }
      }
      paint();
      setTimeout(() => { paint(); paintCopy(); }, 0);   // an album being edited is filled in further down this function

      /* ---- The preview (v635): what visitors will see, before saving --------
         Drawn by the site's own viewer and comp card builder (asVisitor), so
         it cannot say something the site would not. The album is the saved one
         with what the form says now laid over it; the save itself is not
         touched. */
      const grid2 = form.closest(".upload-grid");
      if (grid2 && typeof asVisitor === "function") {
        const V = (id) => (($("#" + id) || {}).value || "").trim();
        const C = (id, dflt) => { const el = $("#" + id); return el ? el.checked : dflt; };
        const draftAlbum = () => {
          const base = editingShoot ? { ...editingShoot } : { id: "preview-new-album", photos: [], createdAt: Date.now() };
          const agency = V("f_agency"), picked = [...pickedModels];
          const photos = staged.map((f, i) => ({ id: f.fullId || (f.id + "-" + i), url: f.url, dataUrl: f.dataUrl, ...(f.small ? { small: f.small } : {}), ...(f.medium ? { medium: f.medium } : {}), usage: f.usage || "both", polaroid: f.polaroid === true, look: f.look || "", models: Array.isArray(f.models) ? f.models : [], caption: f.caption || "", objectPosition: f.objectPosition, excludeFromCompCard: !!f.excludeFromCompCard }));
          const out = {
            ...base,
            title: V("f_title") || "Untitled", brand: V("f_brand") || "Other", activity: V("f_activity"), type: V("f_type"), season: V("f_season"),
            photographer: V("f_photographer") || "Studio", secondaryPhotographers: V("f_photographer2"), artDirector: V("f_ad"),
            stylist: V("f_stylist") || "—", hair: V("f_hair") || "—", mua: V("f_mua") || "—", videographer: V("f_video") || "—",
            mentor: V("f_mentor"), credits: V("f_credits"), talent: V("f_talent"), location: V("f_location"), description: V("f_desc"),
            instagram: V("f_ig"), kavyar: V("f_kavyar"),
            height: statIn("height"), chest: statIn("chest"), chestLabel: chestLabelOf({ chestLabel: V("f_chest_label") }), waist: statIn("waist"), hips: statIn("hips"), shoes: shoeIn(), modelHair: V("f_model_hair"), modelEyes: V("f_model_eyes"), modelSize: V("f_model_size"),
            agencyCredit: agency, agency: getTalentCleanName(agency), agencyHandle: igHandleFromCredit(agency), agencySite: siteFromCredit(agency), agencyLinks: socialsFromCredit(agency),
            modelEmail: V("f_model_email"), modelTypes: modelTypesOf({ modelTypes: readModelTypes() }),
            ...(picked.length ? { modelKeys: picked, feedsModelCards: C("f_feeds_model_cards", false) } : {}),
            ...repSwitchValues(),
            showCrewSocials: C("f_show_crew_socials", false), showStatsOnCompCard: C("f_show_stats_comp", true), showStatsOnModelPortfolio: C("f_show_stats_port", true),
            crewShow: readPick(), client: V("f_client"),
            showTestShootCategory: C("f_show_test_shoot_cat", false), showCredits: C("f_show_credits", true), showPdf: C("f_show_pdf", true), showInstagram: C("f_show_instagram", true), showKavyar: C("f_show_kavyar", true), showLocation: C("f_show_location", true),
            isPublic: C("f_is_public", true), showAsCompCard: C("f_on_compcards", false), hideFromCompCard: !C("f_on_compcards", false), showOnModelPortfolio: C("f_on_portfolio", false), disableCompCardDownload: C("f_disable_download", false), showPolaroidsInAlbum: C("f_show_polaroids", false),
            lightingDiagramVisibility: V("f_diagram_visibility") || base.lightingDiagramVisibility,
            photos,
            coverPhotoId: (staged.find((x) => x.isCover) || staged[0] || {}).id || base.coverPhotoId || null
          };
          return out;
        };
        // The model records as the save would leave them (it writes the album's switches, and a lone model's details, onto them).
        const draftRoster = (d) => {
          const list = modelRoster((typeof getModels === "function" ? (getModels() || {}).items : null) || undefined).map((m) => ({ ...m }));
          const keys = [...pickedModels];
          if (!keys.length) return list;
          if (keys.length === 1 && !list.some((m) => m.key === keys[0])) list.push({ key: keys[0], name: modelNameFromKey(keys[0]), talent: d.talent || modelNameFromKey(keys[0]) });
          const flags = repSwitchValues();
          return list.map((m) => {
            if (!keys.includes(m.key)) return m;
            const rec = { ...m, ...flags };
            if (keys.length === 1) {
              ["height", "chest", "waist", "hips", "shoes", "modelHair", "modelEyes", "modelSize", "modelEmail"].forEach((k) => { if (d[k]) rec[k] = d[k]; });
              rec.chestLabel = d.chestLabel;
              if (d.agencyCredit) Object.assign(rec, { agencyCredit: d.agencyCredit, agency: d.agency, agencyHandle: d.agencyHandle, agencySite: d.agencySite, agencyLinks: d.agencyLinks });
              if (d.modelTypes && d.modelTypes.length) rec.modelTypes = d.modelTypes;
            }
            return rec;
          });
        };
        const draftPool = (d) => {
          const pool = (cardShoots() || []).slice(), i = pool.findIndex((s) => s.id === d.id);
          if (i >= 0) pool[i] = d; else pool.unshift(d);
          return pool;
        };

        const pv = document.createElement("div");
        pv.className = "wis-preview";
        pv.id = "wisPreview";
        pv.hidden = true;
        pv.innerHTML = `
          <div class="wis-pv-head"><strong>What visitors see</strong>
            <div class="wis-pv-tabs" role="group" aria-label="Which page">
              <button type="button" data-pv="web" class="on" aria-pressed="true">Website</button>
              <button type="button" data-pv="card" aria-pressed="false">Comp card</button>
              <button type="button" data-pv="pdf" aria-pressed="false">PDFs</button>
            </div>
          </div>
          <p class="wis-pv-note">Updates as you change things, before you save.</p>
          <div class="wis-pv-body" aria-live="polite"></div>`;
        const body = pv.querySelector(".wis-pv-body");
        let pvTab = "web";
        const empty = (msg) => `<div class="wis-pv-empty">${esc(msg)}</div>`;
        // The preview is a picture of the page, not a second copy of it: no ids, no handlers.
        const inert = (html) => String(html || "").replace(/\s(id|onclick|onchange)="[^"]*"/g, "");
        const coverOf = (d) => d.photos.find((p) => String(p.id).split("-")[0] === d.coverPhotoId) || d.photos[0] || {};
        const KIND = { instagram: "Instagram", kavyar: "Kavyar", linkedin: "LinkedIn", behance: "Behance", website: "Website", email: "Email" };
        const pdfHtml = (d, card, pool) => asVisitor("CompCard", pool, () => {
          const s = card || d;
          const linkText = (l) => `${KIND[l.kind] || "Link"}: ${l.label}`;
          const links = visibleModelLinks(s, "Pdf").map(linkText);
          const email = s.modelEmail && showRep(s, "Email", "Pdf") ? s.modelEmail : "";
          const agency = s.agency && showRep(s, "Agency", "Pdf") ? [s.agency, ...visibleAgencyLinks(s, "Pdf").map(linkText)] : [];
          const stats = [["Height", statText("height", s.height)], [chestLabelOf(s), statText("chest", s.chest)], ["Waist", statText("waist", s.waist)], ["Hips", statText("hips", s.hips)], ["Shoes", statText("shoes", s.shoes)], ["Hair", s.modelHair], ["Eyes", s.modelEyes], ["T-shirt", s.modelSize]]
            .filter(([, v]) => v && String(v).trim()).map(([k, v]) => `${k} ${v}`);
          const name = getTalentCleanName(s.talent || d.title);
          const list = (arr) => (arr.length ? arr.map((x) => `<span class="lb-person">${esc(x)}</span>`).join("") : `<span class="lb-person wis-pv-no">nothing</span>`);
          const row = (k, v) => `<div class="lb-credit"><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
          const block = (title, note, statsOn, emailText) => `<div class="wis-pv-pdf"><h5>${esc(title)}</h5>${note ? `<p class="wis-note">${esc(note)}</p>` : ""}<dl class="lb-credits">${row("Name", list([name]))}${row("Measurements", list(statsOn ? stats : []))}${row("Model contact", list(emailText ? links.concat(emailText) : links))}${row("Agency", list(agency))}</dl></div>`;
          return block("Free comp card PDF", !d.showAsCompCard ? "This album is not on comp cards." : d.disableCompCardDownload ? "Its download is switched off." : "", s.showStatsOnCompCard !== false, email ? "Email: kept for the paid portfolio PDF" : "")
            + block("Paid portfolio PDF", d.showOnModelPortfolio ? "" : "Model portfolio is off for this album.", s.showStatsOnModelPortfolio !== false, email ? `Email: ${email}` : "");
        });
        // A choice with nothing saved to show would look broken, so say why.
        const sayMissing = (d) => {
          const roster = draftRoster(d);
          const rec = [...pickedModels].map((k) => roster.find((m) => m.key === k)).find(Boolean) || {};
          const line = String(d.talent || "") + " " + String(rec.talent || "");
          const modelIg = /@|instagram\.com/i.test(line) || !!d.instagram;
          const modelAny = /\(/.test(line) || !!d.instagram || !!d.kavyar;
          const agLinks = [...(d.agencyLinks || []), ...(rec.agencyLinks || [])];
          const agName = d.agency || rec.agency || "";
          const agIg = !!(d.agencyHandle || rec.agencyHandle || agLinks.some((l) => l.kind === "instagram"));
          const agAny = agIg || !!(d.agencySite || rec.agencySite || agLinks.length);
          const put = (id, msg) => { const el = $("#" + id); if (el) { el.textContent = msg; el.hidden = !msg; } };
          const m = $("#wisModel")?.value, a = $("#wisAgency")?.value;
          put("wisModelMissing", m === "ig" && !modelIg ? "No Instagram is saved for this model yet. Add it under Credits, like Name (@handle)."
            : m === "all" && !modelAny ? "No links are saved for this model yet. Add them under Credits, like Name (@handle; website)." : "");
          put("wisAgencyMissing", a !== "hidden" && !agName ? "No agency is named for this album. Add it under Credits."
            : a === "ig" && !agIg ? "No Instagram is saved for this agency yet."
              : a === "all" && !agAny ? "No links are saved for this agency yet." : "");
        };
        const draw = () => {
          if (pv.hidden) return;
          let html = "";
          try {
            const d = draftAlbum(), pool = draftPool(d);
            sayMissing(d);
            if (pvTab === "web") {
              if (!d.isPublic) html = empty("The Website switch is off, so visitors don't see this album at all.");
              else {
                const cover = coverOf(d), src = photoSrc(cover);
                html = (src ? `<img class="wis-pv-photo" src="${esc(src)}" alt="" />` : "") + inert(asVisitor("Home", pool, () => renderLbSidebar({ ...cover, shoot: d, shootId: "__preview__" })));
              }
            } else {
              const roster = draftRoster(d);
              const card = asVisitor("CompCard", pool, () => buildCompCardDisplayList(pool.filter((s) => qualifiesAsCompCard(s)), "type", "Comp Cards", { roster, pool }).find((c) => (c.sourceShootIds || []).includes(d.id) || c.id === d.id) || null);
              if (pvTab === "pdf") html = pdfHtml(d, card, pool);
              else if (!card) html = empty(!d.isPublic ? "The Website switch is off, so this album is on no comp card." : "This album isn't on a model's comp card. Switch Comp cards on (and name the model) to see it there.");
              else {
                const cover = (card.photos || [])[0] || {}, src = photoSrc(cover);
                html = (src ? `<img class="wis-pv-photo" src="${esc(src)}" alt="" />` : "") + inert(asVisitor("CompCard", pool, () => renderLbSidebar({ ...cover, shoot: card, shootId: "__preview__" })));
              }
            }
          } catch (err) {
            console.error("Preview:", err);
            html = empty("The preview could not be drawn. Saving is not affected.");
          }
          body.innerHTML = html;
        };
        let drawTimer = 0;
        const redraw = () => { clearTimeout(drawTimer); drawTimer = setTimeout(draw, 120); };
        pv.querySelectorAll("[data-pv]").forEach((b) => b.addEventListener("click", () => {
          pvTab = b.dataset.pv;
          pv.querySelectorAll("[data-pv]").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); });
          draw();
        }));
        // Beside the form on a wide screen (the photos make way for it), above the tab's own settings on a narrow one.
        const wide = window.matchMedia("(min-width: 1068px)");
        const place = () => {
          const on = form.dataset.tab === "fs_publish";
          pv.hidden = !on;
          grid2.classList.toggle("wis-previewing", on && wide.matches);
          if (!on) return;
          paint();   // who is ticked may have changed on another tab
          if (wide.matches) { if (pv.parentNode !== grid2) grid2.insertBefore(pv, grid2.firstChild); }
          else { const fs = $("#fs_publish"); if (fs && pv.parentNode !== fs) fs.insertBefore(pv, fs.querySelector(".wis-block")); }
          redraw();
        };
        if ("MutationObserver" in window) new MutationObserver(place).observe(form, { attributes: true, attributeFilter: ["data-tab"] });
        if (wide.addEventListener) wide.addEventListener("change", place);
        form.addEventListener("input", redraw);
        form.addEventListener("change", redraw);
        form.addEventListener("click", (e) => { if (e.target.closest("#fs_publish button")) redraw(); });
        // "↑ Photos" while the preview has the photo column: go back to the first tab, where the photos are.
        $("#stickyJumpPhotos")?.addEventListener("click", () => {
          if (!grid2.classList.contains("wis-previewing")) return;
          document.querySelector('#uploadSections button[data-target="fs_shoot"]')?.click();
          setTimeout(() => $("#dropzone")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        });
        setTimeout(place, 0);
      }
    }
    // Photos added here and not yet saved are lost if the tab closes, so the
    // browser is asked to warn first (A17). Saved or published, the flag drops.
    if (!window.__uploadUnloadWired) {
      window.__uploadUnloadWired = true;
      window.addEventListener("beforeunload", (e) => { if (window.__uploadDirty && /^\/upload/.test(location.pathname)) { e.preventDefault(); e.returnValue = ""; } });
    }
    function renderStaged() {
      window.__uploadDirty = staged.some((f) => f && !f.url && !f.fullId);
      const n = staged.length; pub.disabled = n === 0;
      note.textContent = n ? `${n} photo${n > 1 ? "s" : ""} ready — drag to reorder, drag the dot to set focus.` : "No photos staged yet.";
      note.classList.toggle("ready", n > 0);
      const dzCount = $("#dzCount"); if (dzCount) dzCount.textContent = "· " + n;
      if (stickyPub) stickyPub.disabled = pub.disabled;
      if (stickyNote) {
        stickyNote.textContent = n ? `${n} photo${n > 1 ? "s" : ""} ready` : "No photos staged yet";
        stickyNote.classList.toggle("ready", n > 0);
      }
      grid.innerHTML = staged.map((f, index) => {
        /* A photo ticked "Slideshow" has two crops: the square/cover crop everywhere
           else, and the wide home-page crop. Each has its own dot (the owner,
           Sep 2026: "which one does the centring follow?"). The switch under
           the photo says which one the dot is setting. */
        const homeMode = !!f.onHome && f._dotMode !== "photo";
        const hp = homePercent(f);
        const pos = homeMode ? `${hp.x}% ${hp.y}%` : (f.objectPosition && f.objectPosition !== "center" ? f.objectPosition : "center center");
        const fp = homeMode ? hp : focalPercent(f);
        return `
        <div class="thumb" data-id="${f.id}" draggable="true" style="display: flex; flex-direction: column;">
          <span class="thumb-order">${index + 1}</span>
          <label class="thumb-cover-ctrl">
            <input type="radio" name="coverSelect" class="thumb-cover-radio" data-id="${f.id}" ${f.isCover ? 'checked' : ''} />
            Cover
          </label>
          <div class="thumb-frame" style="position: relative; width: 100%; aspect-ratio: ${homeMode ? "16 / 9" : "1"}; overflow: hidden;">
            <img src="${esc(photoSrc(f))}" style="width: 100%; height: 100%; object-fit: cover; object-position: ${esc(pos)}" alt="${esc(f.name)}"/>
            <div class="thumb-focal" data-id="${f.id}" title="Drag to set focal point" style="position: absolute; inset: 0; z-index: 2; cursor: crosshair;">
              <span class="thumb-focal-dot" style="left:${fp.x}%; top:${fp.y}%;"></span>
            </div>
            <button type="button" class="thumb-remove" data-id="${f.id}" aria-label="Remove">×</button>
            ${f.polaroid ? `<span class="thumb-polaroid-tag" style="position: absolute; left: 6px; bottom: 6px; z-index: 3; background: rgba(14,14,14,.78); color: #fff; font-family: var(--mono-font); font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 2px 7px; border-radius: 100px;">Polaroid</span>` : ""}
          </div>
          ${f.onHome ? `<div class="thumb-dot-mode" role="group" aria-label="The dot sets">
            <span>Dot sets:</span>
            <button type="button" class="thumb-dot-btn" data-id="${f.id}" data-mode="home" aria-pressed="${homeMode}">Slideshow</button>
            <button type="button" class="thumb-dot-btn" data-id="${f.id}" data-mode="photo" aria-pressed="${!homeMode}">${f.isCover ? "Cover &amp; album" : "Album"}</button>
          </div>` : ""}
          ${f.onHome && homeMode ? `<p class="thumb-home-hint" data-id="${f.id}">Slideshow: shown wide like this. Drag the dot onto the face to centre it. Best: a landscape photo (3:2 or 16:9), 2400 px wide or more, with the person on the right — the words sit on the left.</p>` : ""}
          
          <div style="padding: 8px; display: flex; flex-direction: column; gap: 6px; background: var(--bone); border-top: 1px solid var(--line); flex-grow: 1;">
            <label style="display: flex; align-items: center; gap: 5px; font-size: var(--font-xs); color: var(--ink-soft); cursor: pointer;">
              <input type="checkbox" class="thumb-bulk-check" data-id="${f.id}" ${selectedForBulk.has(f.id) ? 'checked' : ''} style="width: 12px; height: 12px; accent-color: var(--accent-text); margin: 0; cursor: pointer;" />
              Select for bulk tagging
            </label>
            <input type="text" class="thumb-caption-input" data-id="${f.id}" value="${esc(f.caption || '')}" placeholder="Add caption…" style="width: 100%; box-sizing: border-box; font-size: var(--font-xs); padding: 4px; border: 1px solid var(--line); border-radius: 4px; background: var(--paper); color: var(--ink); outline: none;" />
            
            ${showsOnHtml(f)}
            <div style="display: grid; grid-template-columns: 1fr; gap: 4px;">
              <label style="font-size: var(--font-xs); color: var(--ink-soft); display: flex; flex-direction: column; gap: 2px;">
                <span>Kind of work</span>
                <select class="thumb-look-select" data-id="${f.id}" style="font-size: var(--font-xs); padding: 2px 4px; border: 1px solid var(--line); border-radius: 4px; background: var(--paper); color: var(--ink); width: 100%;">
                  <option value="" ${!lookByKey.has(f.look) ? 'selected' : ''}>${esc(followAlbumText())}</option>
                  ${LOOKS.map((l) => `<option value="${esc(l.key)}" ${f.look === l.key ? 'selected' : ''}>${esc(l.label)}</option>`).join("")}
                </select>
              </label>
              ${pickedModels.size > 1 ? `
              <div style="font-size: var(--font-xs); color: var(--ink-soft); display: flex; flex-direction: column; gap: 3px;">
                <span>Who's in it${(Array.isArray(f.models) && f.models.filter((k) => pickedModels.has(k)).length) ? "" : ` <em style="font-style: normal; color: var(--danger-text); font-weight: 700;">— nobody yet</em>`}</span>
                <div style="display: flex; flex-wrap: wrap; gap: 3px;">
                  ${[...pickedModels].map((key) => {
                    const on = Array.isArray(f.models) && f.models.includes(key);
                    return `<button type="button" class="thumb-model-btn" data-id="${esc(f.id)}" data-key="${esc(key)}" aria-pressed="${on}" style="font-family: var(--mono-font); font-size: 9px; font-weight: 700; padding: 3px 6px; border-radius: 4px; cursor: pointer; border: 1px solid ${on ? "var(--accent-text)" : "var(--line-2)"}; background: ${on ? "var(--accent-text)" : "var(--paper)"}; color: ${on ? "#fff" : "var(--ink-soft)"};">${esc(rosterName(key))}</button>`;
                  }).join("")}
                </div>
              </div>` : ""}
              <label style="font-size: var(--font-xs); color: var(--ink-soft); display: flex; flex-direction: column; gap: 2px;">
                <span>Angle / Profile</span>
                <select class="thumb-angle-select" data-id="${f.id}" style="font-size: var(--font-xs); padding: 2px 4px; border: 1px solid var(--line); border-radius: 4px; background: var(--paper); color: var(--ink); width: 100%;">
                  <option value="" ${!f.angle ? 'selected' : ''}>Unspecified</option>
                  <option value="full-body" ${f.angle === 'full-body' ? 'selected' : ''}>Full Body Shot</option>
                  <option value="front" ${f.angle === 'front' ? 'selected' : ''}>Front Portrait</option>
                  <option value="left-profile" ${f.angle === 'left-profile' ? 'selected' : ''}>Left Profile</option>
                  <option value="right-profile" ${f.angle === 'right-profile' ? 'selected' : ''}>Right Profile</option>
                  <option value="back" ${f.angle === 'back' ? 'selected' : ''}>Back Angle</option>
                  <option value="three-quarter" ${f.angle === 'three-quarter' ? 'selected' : ''}>3/4 Angle</option>
                  <option value="close-up" ${f.angle === 'close-up' ? 'selected' : ''}>Close-up / Headshot</option>
                </select>
              </label>
            </div>
          </div>
        </div>`;
      }).join("");

      wireDragReorder();
      wireFocalPoints();

      grid.querySelectorAll(".thumb-caption-input").forEach((inp) => {
        inp.addEventListener("input", (e) => {
          const item = staged.find(x => x.id === e.target.dataset.id);
          if (item) item.caption = e.target.value;
        });
        inp.addEventListener("mousedown", (e) => e.stopPropagation());
      });

      grid.querySelectorAll(".thumb-model-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const item = staged.find((x) => x.id === btn.dataset.id);
          if (!item) return;
          const key = btn.dataset.key;
          const have = Array.isArray(item.models) ? item.models.slice() : [];
          const at = have.indexOf(key);
          if (at >= 0) have.splice(at, 1); else have.push(key);
          item.models = have;
          renderStaged();
        });
        btn.addEventListener("mousedown", (e) => e.stopPropagation());
      });

      grid.querySelectorAll(".thumb-polaroid-check").forEach((cb) => {
        cb.addEventListener("change", () => {
          const item = staged.find((x) => x.id === cb.dataset.id);
          if (!item) return;
          setPolaroid(item, cb.checked);
          renderStaged();
        });
        cb.addEventListener("mousedown", (e) => e.stopPropagation());
      });

      grid.querySelectorAll(".thumb-show").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.preventDefault(); e.stopPropagation();
          const item = staged.find((x) => x.id === btn.dataset.id);
          if (!item) return;
          const on = usageFlags(item);
          on[btn.dataset.show] = !on[btn.dataset.show];
          // A Polaroid is left out of the album, so it must stay somewhere.
          if (item.polaroid && !on.comp && !on.port) { toast("A Polaroid is left out of the album, so it needs Comp card or Portfolio."); return; }
          item.usage = on.comp && on.port ? "both" : on.comp ? "comp" : on.port ? "portfolio" : "none";
          // The old boolean is kept in step. It is a second lock on the comp
          // card surfaces, and the only one a visitor still running a cached
          // older build understands — that build has never heard of "none",
          // so without this it would put the photo on a comp card until it
          // next reloads.
          item.excludeFromCompCard = (item.usage === "portfolio" || item.usage === "none");
          renderStaged();
        });
        btn.addEventListener("mousedown", (e) => e.stopPropagation());
      });
      grid.querySelectorAll(".thumb-chip").forEach((chip) => chip.addEventListener("mousedown", (e) => e.stopPropagation()));

      grid.querySelectorAll(".thumb-angle-select").forEach((sel) => {
        sel.addEventListener("change", (e) => {
          const item = staged.find(x => x.id === e.target.dataset.id);
          if (item) item.angle = e.target.value;
        });
        sel.addEventListener("mousedown", (e) => e.stopPropagation());
      });

      grid.querySelectorAll(".thumb-look-select").forEach((sel) => {
        sel.addEventListener("change", (e) => {
          const item = staged.find(x => x.id === e.target.dataset.id);
          if (item) item.look = e.target.value;
        });
        sel.addEventListener("mousedown", (e) => e.stopPropagation());
      });

      grid.querySelectorAll(".thumb-remove").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        const removedWasCover = staged.find(x => x.id === b.dataset.id)?.isCover;
        staged = staged.filter((x) => x.id !== b.dataset.id);
        if (removedWasCover && staged.length) {
          staged[0].isCover = true;
          if (!staged[0].manuallyAligned) staged[0].objectPosition = "top";
        }
        renderStaged();
      }));
      grid.querySelectorAll(".thumb-dot-btn").forEach((b) => b.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const item = staged.find((x) => x.id === b.dataset.id);
        if (item) { item._dotMode = b.dataset.mode; renderStaged(); }
      }));
      grid.querySelectorAll(".thumb-home-check").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          const item = staged.find((x) => x.id === e.target.dataset.id);
          if (item) item.onHome = e.target.checked;
          renderStaged();
        });
      });
      // A portrait ticked for the home page gets a plain warning: that space
      // is wide, so it is cropped hard (the owner: "one can forget").
      grid.querySelectorAll(".thumb-home-hint").forEach((hint) => {
        const img = hint.closest(".thumb")?.querySelector("img");
        const check = () => { if (img && img.naturalHeight > img.naturalWidth) hint.innerHTML = "<strong>This is a portrait</strong> — the slideshow is wide, so it will be cropped to the part shown here. Drag the dot onto the face. A landscape photo (3:2 or 16:9, 2400 px+) works best."; };
        if (img && img.complete) check(); else img?.addEventListener("load", check, { once: true });
      });
      grid.querySelectorAll(".thumb-cover-radio:not(.thumb-home-check)").forEach((radio) => {
        radio.addEventListener("change", (e) => {
          const id = e.target.dataset.id;
          staged.forEach(x => { x.isCover = (x.id === id); });
          renderStaged();
        });
      });

      grid.querySelectorAll(".thumb-bulk-check").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          const id = e.target.dataset.id;
          if (e.target.checked) selectedForBulk.add(id); else selectedForBulk.delete(id);
          updateBulkToolbar();
        });
        cb.addEventListener("mousedown", (e) => e.stopPropagation());
      });
      updateBulkToolbar();
    }

    // The home-page dot: its own point once set, the photo's point until then.
    function homePercent(f) {
      if (typeof f.homeFocalX === "number" && typeof f.homeFocalY === "number") return { x: Math.round(f.homeFocalX), y: Math.round(f.homeFocalY) };
      return focalPercent(f);
    }

    // Convert a photo's focal setting into { x, y } percentages for the dot.
    function focalPercent(f) {
      if (typeof f.focalX === "number" && typeof f.focalY === "number") {
        return { x: Math.round(f.focalX), y: Math.round(f.focalY) };
      }
      const map = { "top": [50, 0], "bottom": [50, 100], "left": [0, 50], "right": [100, 50] };
      const key = (f.objectPosition || "center").split(" ")[0];
      const [x, y] = map[key] || [50, 50];
      return { x, y };
    }

    // Drag-and-drop reordering of staged thumbnails.
    let dragId = null;
    function wireDragReorder() {
      grid.querySelectorAll(".thumb").forEach((el) => {
        el.addEventListener("dragstart", (e) => {
          dragId = el.dataset.id;
          el.classList.add("dragging");
          e.dataTransfer.effectAllowed = "move";
          try { e.dataTransfer.setData("text/plain", dragId); } catch {}
        });
        el.addEventListener("dragend", () => { el.classList.remove("dragging"); dragId = null; grid.querySelectorAll(".thumb").forEach(t => t.classList.remove("drop-target")); });
        el.addEventListener("dragover", (e) => {
          e.preventDefault();
          if (!dragId || el.dataset.id === dragId) return;
          el.classList.add("drop-target");
          e.dataTransfer.dropEffect = "move";
        });
        el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
        el.addEventListener("drop", (e) => {
          e.preventDefault(); e.stopPropagation();
          const from = staged.findIndex(x => x.id === dragId);
          const to = staged.findIndex(x => x.id === el.dataset.id);
          if (from < 0 || to < 0 || from === to) return;
          const [moved] = staged.splice(from, 1);
          staged.splice(to, 0, moved);
          renderStaged();
        });
      });
    }

    // Drag a focal point directly on each thumbnail to set object-position.
    function wireFocalPoints() {
      grid.querySelectorAll(".thumb-focal").forEach((area) => {
        const item = staged.find(x => x.id === area.dataset.id);
        if (!item) return;
        const dot = area.querySelector(".thumb-focal-dot");
        const img = area.parentElement.querySelector("img");
        let dragging = false;
        const setFromEvent = (clientX, clientY) => {
          const r = area.getBoundingClientRect();
          const x = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
          const y = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
          dot.style.left = x + "%"; dot.style.top = y + "%";
          if (item.onHome && item._dotMode !== "photo") {
            item.homeFocalX = x; item.homeFocalY = y;
            if (img) img.style.objectPosition = `${x.toFixed(1)}% ${y.toFixed(1)}%`;
            return;
          }
          item.focalX = x; item.focalY = y;
          item.objectPosition = `${x.toFixed(1)}% ${y.toFixed(1)}%`;
          item.manuallyAligned = true;
          if (img) img.style.objectPosition = item.objectPosition;
        };
        dot.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); dragging = true; area.classList.add("focal-active"); });
        area.addEventListener("click", (e) => { if (e.target === area) setFromEvent(e.clientX, e.clientY); });
        window.addEventListener("mousemove", (e) => { if (dragging) setFromEvent(e.clientX, e.clientY); });
        window.addEventListener("mouseup", () => { if (dragging) { dragging = false; area.classList.remove("focal-active"); } });
        // Prevent the thumb's HTML5 drag from starting when adjusting focus.
        area.addEventListener("dragstart", (e) => e.preventDefault());
      });
    }

    dz.addEventListener("click", (e) => { if (!e.target.closest(".thumb")) fi.click(); });
    dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
    fi.addEventListener("change", (e) => { ingest(e.target.files); fi.value = ""; });
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-drag"); }));
    ["dragleave", "dragend", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-drag"); }));
    dz.addEventListener("drop", (e) => { if (e.dataTransfer?.files?.length) ingest(e.dataTransfer.files); });

    // Generic link verification for all fields with custom parsers
    function setupLinkVerification(fieldId, verifyId, flagName, parseLinks) {
      const input = $("#" + fieldId);
      const verify = $("#" + verifyId);
      if (!input || !verify) return;

      let clickedFlag = false;
      let hasLinks = false;

      // Capture clicks on verification links
      verify.addEventListener("click", (e) => {
        if (e.target.closest("a")) clickedFlag = true;
      }, true);

      function updateVerify() {
        const val = input.value.trim();
        if (!val) {
          verify.style.display = "none";
          verify.innerHTML = "";
          hasLinks = false;
          return;
        }

        // Use custom parser if provided, otherwise use default
        const allLinks = parseLinks ? parseLinks(val) : parseDefaultLinks(val);

        if (!allLinks.length) {
          verify.style.display = "none";
          verify.innerHTML = "";
          hasLinks = false;
          return;
        }

        hasLinks = true;
        const linksHtml = allLinks.map(({ label, url }) =>
          `<a href="${esc(url)}" target="_blank" rel="noopener" style="color:var(--accent-text); font-weight:600; text-decoration:underline; display:inline-flex; align-items:center; gap:2px; margin-right:12px;">${esc(label)} ↗</a>`
        ).join("");
        verify.innerHTML = `<span style="color:var(--ink-soft); font-family:var(--mono-font); font-size: var(--font-xs); margin-right:6px; text-transform:uppercase;">Verify links:</span> ${linksHtml}`;
        verify.style.display = "block";
      }

      function parseDefaultLinks(val) {
        // Default parser: looks for links in parentheses (Name (@handle; site.com))
        const items = val.split(",").map(item => item.trim()).filter(Boolean);
        const allLinks = [];
        items.forEach(item => {
          const parenRegex = /\(([^)]+)\)/;
          const match = item.match(parenRegex);
          if (match) {
            const socials = match[1].split(";").map(s => s.trim()).filter(Boolean);
            socials.forEach(s => {
              const c = classifySocial(s);
              if (c && c.kind !== "email") allLinks.push({ label: c.label, url: c.url });
            });
          }
        });
        return allLinks;
      }

      setTimeout(updateVerify, 50);
      input.addEventListener("input", () => {
        clickedFlag = false;
        updateVerify();
      });
      input.addEventListener("blur", updateVerify);

      window[flagName] = {
        get: () => clickedFlag,
        hasLinks: () => hasLinks,
        set: (v) => { clickedFlag = v; }
      };
    }

    // Custom parser for Instagram handles or URLs
    const parseInstagramLinks = (val) => {
      const items = val.split(",").map(item => item.trim()).filter(Boolean);
      const links = [];
      items.forEach(item => {
        let handle = item;
        // If it's a full URL, extract handle
        if (handle.includes("instagram.com")) {
          handle = handle.split("instagram.com/")[1]?.split("/")[0]?.split("?")[0] || "";
        }
        // Remove @ prefix if present
        if (handle.startsWith("@")) {
          handle = handle.substring(1);
        }
        // Use parseIgHandle to clean it up
        const cleaned = parseIgHandle(handle);
        if (cleaned) {
          links.push({
            label: `@${cleaned}`,
            url: `https://instagram.com/${encodeURIComponent(cleaned)}`
          });
        }
      });
      return links;
    };

    // Custom parser for Kavyar links
    const parseKavyarLinks = (val) => {
      const links = val.split(",").map(h => parseKavyarLink(h.trim())).filter(Boolean);
      return links.map(url => ({
        label: `Kavyar: ${url.split("/").pop()}`,
        url: url
      }));
    };

    // Initialize verification for ALL fields using unified generic system
    setupLinkVerification("f_talent", "f_talent_verify", "talentVerifyFlag");
    setupLinkVerification("f_location", "f_location_verify", "locationVerifyFlag");
    setupLinkVerification("f_stylist", "f_stylist_verify", "stylistVerifyFlag");
    setupLinkVerification("f_hair", "f_hair_verify", "hairVerifyFlag");
    setupLinkVerification("f_mua", "f_mua_verify", "muaVerifyFlag");
    setupLinkVerification("f_ad", "f_ad_verify", "adVerifyFlag");
    setupLinkVerification("f_photographer2", "f_photographer2_verify", "photographer2VerifyFlag");
    setupLinkVerification("f_video", "f_video_verify", "videoVerifyFlag");
    setupLinkVerification("f_agency", "f_agency_verify", "agencyVerifyFlag");
    setupLinkVerification("f_mentor", "f_mentor_verify", "mentorVerifyFlag");
    setupLinkVerification("f_credits", "f_credits_verify", "creditsVerifyFlag");
    setupLinkVerification("f_ig", "f_ig_verify", "igVerifyFlag", parseInstagramLinks);
    setupLinkVerification("f_kavyar", "f_kavyar_verify", "kavyarVerifyFlag", parseKavyarLinks);

    /* Has this person worked with the studio before? (Dec 2026) A note under Model / talent, worked out from the name and
       any link typed there, in "Add someone", in the Instagram / Kavyar boxes or the model's email: a link of any kind
       that an earlier album or the model list already has is a sure match; a name alone is "maybe". It only reads
       (window.findPastModels, app.js); nothing here is saved or published. */
    {
      const anchor = $("#f_talent_verify");
      const watched = ["f_talent", "f_model_new", "f_ig", "f_kavyar", "f_model_email"].map((id) => $("#" + id)).filter(Boolean);
      if (anchor && watched.length && window.findPastModels) {
        const note = document.createElement("div");
        note.id = "f_talent_past";
        note.setAttribute("aria-live", "polite");
        note.style.cssText = "display:none; margin-top:6px; font-size: var(--font-xs); line-height:1.55; color:var(--ink-soft);";
        anchor.insertAdjacentElement("afterend", note);
        const val = (id) => ($("#" + id)?.value || "").trim();
        const albumsText = (m) => {
          if (!m.albums.length) return m.onList ? "On your model list; no album yet." : "";
          const shown = m.albums.slice(0, 3).map((a) => esc(a.text)).join("; ");
          return `${m.albums.length} album${m.albums.length === 1 ? "" : "s"} so far: ${shown}${m.albums.length > 3 ? ` and ${m.albums.length - 3} more` : ""}.`;
        };
        const line = (colour, mark, head, body) => `<div style="margin-top:2px;"><span style="color:${colour}; font-weight:700;">${mark} ${head}</span> ${body}</div>`;
        const check = () => {
          const credits = [val("f_talent"), val("f_model_new")].filter(Boolean);
          const links = [val("f_ig"), val("f_kavyar"), val("f_model_email")].filter(Boolean);
          const named = credits.some((c) => c.replace(/\s*\([^)]*\)/g, "").trim().split(/\s+/).filter(Boolean).length > 1);
          const linked = links.length > 0 || credits.some((c) => /\(/.test(c));
          if (!named && !linked) { note.style.display = "none"; note.innerHTML = ""; return; }
          const found = window.findPastModels({ credits, links, skipId: editingShoot?.id || "" });
          note.innerHTML = found.length
            ? found.map((m) => m.strength === "sure"
              ? line("#059669", "✓", "Worked with you before:", `<strong>${esc(m.name)}</strong> — same ${m.via.map(esc).join(" and ")}. ${albumsText(m)}`)
              : line("#b45309", "?", "Maybe the same person:", `<strong>${esc(m.name)}</strong> — same name, no link in common. ${albumsText(m)}`)).join("")
            : editingShoot
              ? line("var(--ink-soft)", "+", "Only album:", "no other album has this name or link.")
              : line("var(--ink-soft)", "+", "New to the studio:", "no earlier album or model-list entry has this name or link.");
          note.style.display = "block";
        };
        let timer = 0;
        watched.forEach((el) => {
          el.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(check, 450); });
          el.addEventListener("blur", check);
        });
        setTimeout(check, 150);
      }
    }

    // PDF file upload handler
    let pdfDataUrl = editingShoot?.pdfUrl || "";
    const pdfInput = $("#f_pdf");
    if (pdfInput) {
      pdfInput.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (file) {
          // Published as a file of its own now (see syncToGitHub), not inside
          // data.js — but it still travels to every device that opens the
          // album, so it is kept to a sensible size.
          if (!/pdf$/i.test(file.type || "") && !/\.pdf$/i.test(file.name || "")) { toast(`NOT added — “${file.name}” is not a PDF.`); e.target.value = ""; return; }
          if (file.size > 15 * 1024 * 1024) { toast(`NOT added — “${file.name}” is ${(file.size / 1048576).toFixed(1)} MB; the limit is 15 MB. Export it smaller (for screen) and add it again.`); e.target.value = ""; return; }
          const reader = new FileReader();
          reader.onload = (evt) => {
            pdfDataUrl = evt.target?.result || "";
            toast(`PDF ready: ${file.name}. It is uploaded as its own file when the album is published.`);
          };
          reader.onerror = () => toast("Failed to read PDF");
          reader.readAsDataURL(file);
        }
      });
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = (id) => $("#" + id)?.value.trim();
      const igVal = val("f_ig");
      const originalIg = editingShoot ? (editingShoot.instagram || "") : "";
      if (igVal && igVal !== originalIg && window.igVerifyFlag?.hasLinks?.() && !window.igVerifyFlag?.get?.()) {
        toast("Please test the Instagram links before publishing.");
        return;
      }
      const kavyarVal = val("f_kavyar");
      const originalKavyar = editingShoot ? (editingShoot.kavyar || "") : "";
      if (kavyarVal && kavyarVal !== originalKavyar && window.kavyarVerifyFlag?.hasLinks?.() && !window.kavyarVerifyFlag?.get?.()) {
        toast("Please test the Kavyar links before publishing.");
        return;
      }
      const creditsVal = val("f_credits");
      const originalCredits = editingShoot ? (editingShoot.credits || "") : "";
      if (creditsVal && creditsVal !== originalCredits && window.creditsVerifyFlag?.hasLinks?.() && !window.creditsVerifyFlag?.get?.()) {
        toast("Please test the credit links before publishing.");
        return;
      }
      const mentorVal = val("f_mentor");
      const originalMentor = editingShoot ? (editingShoot.mentor || "") : "";
      if (mentorVal && mentorVal !== originalMentor && window.mentorVerifyFlag?.hasLinks?.() && !window.mentorVerifyFlag?.get?.()) {
        toast("Please test the mentor links before publishing.");
        return;
      }
      const stylistVal = val("f_stylist");
      const originalStylist = editingShoot ? (editingShoot.stylist || "") : "";
      if (stylistVal && stylistVal !== originalStylist && window.stylistVerifyFlag?.hasLinks?.() && !window.stylistVerifyFlag?.get?.()) {
        toast("Please test the stylist links before publishing.");
        return;
      }
      const hairVal = val("f_hair");
      const originalHair = editingShoot ? (editingShoot.hair || "") : "";
      if (hairVal && hairVal !== originalHair && window.hairVerifyFlag?.hasLinks?.() && !window.hairVerifyFlag?.get?.()) {
        toast("Please test the hair stylist links before publishing.");
        return;
      }
      const muaVal = val("f_mua");
      const originalMua = editingShoot ? (editingShoot.mua || "") : "";
      if (muaVal && muaVal !== originalMua && window.muaVerifyFlag?.hasLinks?.() && !window.muaVerifyFlag?.get?.()) {
        toast("Please test the make-up artist links before publishing.");
        return;
      }
      const adVal = val("f_ad");
      const originalAd = editingShoot ? (editingShoot.artDirector || "") : "";
      if (adVal && adVal !== originalAd && window.adVerifyFlag?.hasLinks?.() && !window.adVerifyFlag?.get?.()) {
        toast("Please test the art director links before publishing.");
        return;
      }
      const photographer2Val = val("f_photographer2");
      const originalPhotographer2 = editingShoot ? (editingShoot.secondaryPhotographers || "") : "";
      if (photographer2Val && photographer2Val !== originalPhotographer2 && window.photographer2VerifyFlag?.hasLinks?.() && !window.photographer2VerifyFlag?.get?.()) {
        toast("Please test the secondary photographer links before publishing.");
        return;
      }
      const agencyVal = val("f_agency");
      const originalAgency = editingShoot ? (editingShoot.agencyCredit || "") : "";
      if (agencyVal && agencyVal !== originalAgency && window.agencyVerifyFlag?.hasLinks?.() && !window.agencyVerifyFlag?.get?.()) {
        toast("Please test the agency links before publishing.");
        return;
      }
      const videoVal = val("f_video");
      const originalVideo = editingShoot ? (editingShoot.videographer || "") : "";
      if (videoVal && videoVal !== originalVideo && window.videoVerifyFlag?.hasLinks?.() && !window.videoVerifyFlag?.get?.()) {
        toast("Please test the videographer links before publishing.");
        return;
      }
      const talentVal = val("f_talent");
      const originalTalent = editingShoot ? (editingShoot.talent || "") : "";
      if (talentVal && talentVal !== originalTalent && window.talentVerifyFlag?.hasLinks?.() && !window.talentVerifyFlag?.get?.()) {
        toast("Please test the talent/model links before publishing.");
        return;
      }
      const locationVal = val("f_location");
      const originalLocation = editingShoot ? (editingShoot.location || "") : "";
      if (locationVal && locationVal !== originalLocation && window.locationVerifyFlag?.hasLinks?.() && !window.locationVerifyFlag?.get?.()) {
        toast("Please test the location links before publishing.");
        return;
      }
      {
        if (!staged.length) { toast("Add at least one photo first."); return; }
        // Both drive which page this album appears on, so neither may be guessed.
        if (!$("#f_activity").value) { toast("Pick an Activity — it decides which page this album shows up on. Use Creative if it fits none of them."); $("#f_activity").focus(); return; }
        if (!$("#f_type").value) { toast("Pick a Type — Test Shoot for your own work, Campaign or Commercial only for a paid job."); $("#f_type").focus(); return; }
        if ($("#f_type").value !== "Workshop Attended" && $("#f_for_client") && !$("#f_for_client").value) { toast("Pick who this album is for — it decides which client page it shows up on."); $("#f_for_client").focus(); return; }
      }
      
      /* Quotes are no longer typed into this form — they belong to the
         testimonials panel, which can also tie one to a shoot. Anything an
         older build attached to THIS album is carried through untouched, so
         re-saving an album published before the move cannot silently drop a
         quote someone gave. Nothing new is ever added here. */
      const testimonialsList = Array.isArray(editingShoot?.testimonials) ? editingShoot.testimonials : [];

      const coverItem = staged.find(x => x.isCover) || staged[0];
      let pColors = editingShoot ? editingShoot.palette : ["#3a3a3a", "#0d0d0d"];
      if (coverItem) {
        pColors = await extractPalette(photoSrc(coverItem));
      }
      let dateVal = val("f_date");
      if (!dateVal) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        dateVal = `${y}-${m}-01`;
      }
      /* One model in this album means the Model stats fieldset above IS their
         record: the studio should not have to learn that a height lives in
         two places. Only non-empty values are carried over, so an album whose
         stats were never filled in cannot blank what their other albums know.
         Their name is only rewritten when the credit line still names THEM —
         otherwise a mistyped talent field would quietly rename somebody. */
      if (pickedModels.size === 1) {
        const soleKey = [...pickedModels][0];
        const prev = rosterFind(soleKey) || { key: soleKey, name: modelNameFromKey(soleKey), agencyLinks: [], modelTypes: [] };
        const keep = (v, was) => (String(v || "").trim() || was || "");
        const talentVal2 = val("f_talent");
        let samePerson = modelKeyOf(talentVal2) === soleKey;
        /* A fuller or corrected name for the one model in this album ("Sohit" → "Sohit Yaduvanshi") is a rename, not a
           different person, and the studio expects the card and the portfolio to follow it (Dec 2026, the owner: "i changed
           album name and shoot title but it is still not coming on the model comp card and portfolio"). Their card
           takes its name from their own record, which only the same name used to reach. So when the new name
           plainly builds on the old one, ask, once, and rename them everywhere; a name that is nothing like it is still
           taken for a slip and left alone. The key never changes, so shared links keep working. */
        if (!samePerson) {
          const typedName = getTalentCleanName(talentVal2).trim(), oldName = String(prev.name || "").trim();
          const words = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
          const a = words(oldName), b = words(typedName);
          const builds = a.length && b.length && (a.every((w) => b.includes(w)) || b.every((w) => a.includes(w)) || a[0].startsWith(b[0]) || b[0].startsWith(a[0]));
          if (typedName && oldName && typedName !== oldName && builds
            && confirm(`${oldName}’s comp card and model portfolio are named “${oldName}”.\n\nChange their name to “${typedName}” everywhere (comp card, model portfolio and PDFs)?\n\nOK changes it. Cancel keeps “${oldName}” on their card.`)) samePerson = true;
        }
        const agencyCredit2 = val("f_agency");
        const typesNow = modelTypesOf({ modelTypes: readModelTypes() });
        writeModelRecord({
          ...prev,
          key: soleKey,
          name: samePerson ? (getTalentCleanName(talentVal2) || prev.name) : prev.name,
          talent: samePerson ? (talentVal2 || prev.talent || prev.name) : (prev.talent || prev.name),
          height: keep(statIn("height"), prev.height),
          chest: keep(statIn("chest"), prev.chest),
          chestLabel: chestLabelOf({ chestLabel: val("f_chest_label") }),
          waist: keep(statIn("waist"), prev.waist),
          hips: keep(statIn("hips"), prev.hips),
          shoes: keep(shoeIn(), prev.shoes),
          modelHair: keep(val("f_model_hair"), prev.modelHair),
          modelEyes: keep(val("f_model_eyes"), prev.modelEyes),
          modelSize: keep(val("f_model_size"), prev.modelSize),
          agencyCredit: keep(agencyCredit2, prev.agencyCredit),
          agency: agencyCredit2 ? getTalentCleanName(agencyCredit2) : (prev.agency || ""),
          agencyHandle: agencyCredit2 ? igHandleFromCredit(agencyCredit2) : (prev.agencyHandle || ""),
          agencySite: agencyCredit2 ? siteFromCredit(agencyCredit2) : (prev.agencySite || ""),
          agencyLinks: agencyCredit2 ? socialsFromCredit(agencyCredit2) : (prev.agencyLinks || []),
          modelEmail: keep(val("f_model_email"), prev.modelEmail),
          modelTypes: typesNow.length ? typesNow : (prev.modelTypes || []),
          updatedAt: Date.now(),
        });
      }

      const shoot = {
        id: editingShoot ? editingShoot.id : uid(),
        createdAt: editingShoot ? editingShoot.createdAt : Date.now(),
        // Kept on the record, always false: five filters in app.js still ask,
        // and an album saved without the field would read as undefined there.
        isTestimonial: false,
        title: val("f_title") || "Untitled",
        brand: val("f_brand") || "Other",
        activity: $("#f_activity").value,
        type: $("#f_type").value,
        season: val("f_season"),
        photographer: val("f_photographer") || "Studio",
        secondaryPhotographers: val("f_photographer2"),
        artDirector: val("f_ad"),
        stylist: val("f_stylist") || "—",
        hair: val("f_hair") || "—",
        mua: val("f_mua") || "—",
        videographer: val("f_video") || "—",
        talent: val("f_talent"),
        location: val("f_location"),
        height: statIn("height"),
        chest: statIn("chest"),
        chestLabel: chestLabelOf({ chestLabel: val("f_chest_label") }),
        waist: statIn("waist"),
        hips: statIn("hips"),
        shoes: shoeIn(),
        modelHair: val("f_model_hair"),
        modelEyes: val("f_model_eyes"),
        modelSize: val("f_model_size"),
        // Per album, because a model changes agencies between shoots; the
        // unified comp card reads the most recent album that names one.
        agencyCredit: val("f_agency"),
        agency: getTalentCleanName(val("f_agency")),
        agencyHandle: igHandleFromCredit(val("f_agency")),
        agencySite: siteFromCredit(val("f_agency")),
        agencyLinks: socialsFromCredit(val("f_agency")),
        modelEmail: val("f_model_email"),
        modelTypes: modelTypesOf({ modelTypes: readModelTypes() }),
        // Who is in this album. Written only when the studio has actually
        // ticked somebody: an album saved without touching the picker keeps
        // no modelKeys at all and is read by the old rule, so nothing
        // published before tagging existed changes by being saved again.
        ...(pickedModels.size ? { modelKeys: [...pickedModels] } : {}),
        ...(pickedModels.size ? { feedsModelCards: $("#f_feeds_model_cards")?.checked ?? false } : {}),
        showStatsOnCompCard: $("#f_show_stats_comp") ? $("#f_show_stats_comp").checked : true,
        showStatsOnModelPortfolio: $("#f_show_stats_port") ? $("#f_show_stats_port").checked : true,
        showTestShootCategory: $("#f_show_test_shoot_cat") ? $("#f_show_test_shoot_cat").checked : false,
        mentor: val("f_mentor"),
        credits: val("f_credits"),
        description: val("f_desc"),
        tags: val("f_tags"),
        gear: val("f_gear"),
        client: val("f_client"),
        forClient: $("#f_for_client")?.value || "",
        alsoFor: [...document.querySelectorAll("#f_also_for .also-for-cb:checked")].map((cb) => cb.value).filter((k) => k !== $("#f_for_client")?.value),
        date: dateVal,
        instagram: val("f_ig"),
        kavyar: val("f_kavyar"),
        link: val("f_link"),
        pdfUrl: pdfDataUrl,
        rights: val("f_rights"),
        testimonials: testimonialsList,
        lightingDiagram: diagramDataUrl,
        lightingDiagramVisibility: $("#f_diagram_visibility").value,
        palette: pColors,
        /* A photo keeps the id it was first saved under. The id used to be
           rebuilt from its position, so removing the first photo of an album
           renumbered every one after it and the portfolio book and saved
           model portfolios lost track of them (Sep 2026 audit, A4). */
        photos: staged.map((f, i) => ({
          id: f.fullId || (f.id + "-" + i),
          dataUrl: f.dataUrl,
          url: f.url,
          objectPosition: f.objectPosition || (f.isCover ? "top" : "center"),
          // Derived from usage, not only carried over: whatever path produced
          // this photo, the old boolean can never end up disagreeing with the
          // dropdown (see the change handler in renderStaged).
          excludeFromCompCard: !!f.excludeFromCompCard || f.usage === "portfolio" || f.usage === "none",
          usage: f.usage || (f.excludeFromCompCard ? "portfolio" : "both"),
          // Written as an explicit true/false so that unticking really
          // unticks: an absent field is what the publish step fills in from
          // the live copy, and a stale "true" there would put it back.
          polaroid: f.polaroid === true,
          angle: f.angle || "",
          // "" is "follows the album", on purpose: a missing field is what the
          // publish step fills in from the live copy (see syncToGitHub).
          look: lookByKey.has(f.look) ? f.look : "",
          // Who is in this frame, kept only to people actually in the album.
          // Untagging someone in the picker must not leave them tagged on the
          // photographs, or their card would keep collecting them.
          models: Array.isArray(f.models) ? f.models.filter((k) => pickedModels.has(k)) : [],
          // Carried back out of the staging list — see the note where staged
          // is built. Kept by value: a photo's id is re-derived from its
          // position here, but these paths point at the file that was actually
          // uploaded, so they must survive a reorder unchanged.
          ...(f.small ? { small: f.small } : {}),
          ...(f.medium ? { medium: f.medium } : {}),
          ...(typeof f.focalX === "number" ? { focalX: f.focalX, focalY: f.focalY } : {}),
          ...(f.caption && f.caption.trim() ? { caption: f.caption.trim() } : {}),
          ...(f.onHome ? { onHome: true } : {}),
          ...(f.onHome && typeof f.homeFocalX === "number" ? { homeFocalX: f.homeFocalX, homeFocalY: f.homeFocalY } : {})
        })),
        featured: $("#f_featured")?.checked ?? false,
        // Comp cards keep their original pair of flags; the portfolio page has its own.
        showAsCompCard: $("#f_on_compcards")?.checked ?? false,
        hideFromCompCard: !($("#f_on_compcards")?.checked ?? false),
        showOnModelPortfolio: $("#f_on_portfolio")?.checked ?? false,
        disableCompCardDownload: $("#f_disable_download")?.checked ?? false,
        // Explicit true/false, so switching it off really switches it off (see
        // backfillPublishedOnlyFields: an absent field is filled from the live copy).
        showPolaroidsInAlbum: $("#f_show_polaroids")?.checked ?? false,
        isPublic: $("#f_is_public")?.checked ?? true,
        showCredits: $("#f_show_credits")?.checked ?? true,
        showPdf: $("#f_show_pdf")?.checked ?? true,
        showInstagram: $("#f_show_instagram")?.checked ?? true,
        showKavyar: $("#f_show_kavyar")?.checked ?? true,
        showTestimonials: $("#f_show_testimonials")?.checked ?? true,
        showStats: $("#f_show_stats")?.checked ?? true,
        showGear: $("#f_show_gear")?.checked ?? true,
        showLocation: $("#f_show_location")?.checked ?? true,
        ...repSwitchValues(),
        showCrewSocials: $("#f_show_crew_socials")?.checked === true,
        // Per-person choices (v636). Always written, even empty, so a publish from an older copy can't undo one.
        crewShow: (() => { try { const o = JSON.parse($("#f_crew_show")?.value || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } })(),
        // "Use these for new albums" (v638): set by the button, otherwise kept as it was.
        ...(newDefaults || (editingShoot && editingShoot.newAlbumDefaults) ? { newAlbumDefaults: newDefaults || editingShoot.newAlbumDefaults } : {}),
        coverPhotoId: (coverItem ? coverItem.id : null),
        // When this copy was last changed, and which photos were taken out of
        // it: the two things that let a publish from another device tell a
        // newer album from an older one (mergeAlbumCopies in app.js).
        updatedAt: Date.now(),
        ...(() => {
          const kept = new Set(staged.map((f) => String(f.id).split("-")[0]));
          const before = editingShoot ? (editingShoot.photos || []).map((p) => String(p.id).split("-")[0]) : [];
          const gone = new Set([...((editingShoot && editingShoot.removedPhotoIds) || []), ...before.filter((b) => !kept.has(b))]);
          [...gone].forEach((b) => { if (kept.has(b)) gone.delete(b); });
          return gone.size ? { removedPhotoIds: [...gone].slice(-500) } : {};
        })(),
      };
      /* The same switches onto the models this album credits.

         A model's card is merged from every album they are tagged in, and it
         takes each visibility switch from whatever supplied the value it
         guards — the model's own record when that holds one. A model whose
         email lives on their record therefore read the switch from there and
         never from the album, so ticking "Email → PDFs" here saved, published,
         and did nothing: the record still said no, and nothing on this page
         could reach it. Studio hit this on Atharv Sharma's portfolio, Sep 2026.

         The album is where the studio works, so the album decides. Only the
         switches are written across; the model's name, stats and agency are
         their record's own. */
      if (pickedModels.size && typeof getModels === "function" && typeof saveModels === "function") {
        try {
          const flags = repSwitchValues();
          const roster = getModels() || { items: [], deleted: [] };
          const items = (roster.items || []).map((m) =>
            pickedModels.has(m.key) ? { ...m, ...flags, updatedAt: Date.now() } : m);
          saveModels({ items, deleted: roster.deleted || [] });
        } catch (err) {
          console.warn("Could not carry the visibility switches to the model records:", err);
        }
      }
      const pubLabel = pub.textContent;
      pub.disabled = true; pub.textContent = editingShoot ? "Saving changes…" : "Saving…";
      markUnpublished("albums");
      /* A full device used to leave this button on "Saving changes…" for
         ever, with no word and the form's work gone (Sep 2026 audit, A7). */
      try {
        await putShoot(shoot);
      } catch (err) {
        console.error("Album save failed:", err);
        pub.disabled = false; pub.textContent = pubLabel;
        const full = err && (err.name === "QuotaExceededError" || /quota|space/i.test(String(err.message || "")));
        toast(full
          ? "NOT SAVED — this device's storage is full. Nothing was lost from the form: free some space (or remove a few photos) and save again."
          : `NOT SAVED — this device would not store the album (${(err && err.name) || "unknown error"}). The form is untouched; try again.`);
        return;
      }
      window.__uploadDirty = false;
      // "Apply to this model's other albums" (v638): after this album is safely saved.
      let copied = 0;
      if (applyToModel && pickedModels.size === 1 && pickedModels.has(applyToModel)) {
        try {
          copied = await copyToModelAlbums(applyToModel, { ...repSwitchValues(), showStatsOnCompCard: shoot.showStatsOnCompCard, showStatsOnModelPortfolio: shoot.showStatsOnModelPortfolio });
        } catch (err) {
          console.error("Copying to the model's other albums failed:", err);
          alert(`“${shoot.title}” is saved, but the choices could not be copied to all of this model's other albums. Open the album again and press Apply once more.`);
        }
      }
      await loadShoots();
      // The camera originals of the new photos (v633): kept on this computer
      // now, before the form is cleared, and copied to the private storage
      // once the publish below has run. The album is already saved, so a
      // problem here never costs the studio its photos.
      const keeping = origKeepOn() ? origKeepStaged(staged.filter((x) => x.original).map((x) => ({ id: String(x.id).split("-")[0], file: x.original }))) : Promise.resolve();
      // Saved here; "live" is only said once GitHub has taken it (A11).
      toast(`Saved “${shoot.title}”${copied ? ` and updated ${copied} other album${copied === 1 ? "" : "s"}` : ""} on this device — publishing ${copied ? "them" : "it"} now…`);
      staged = [];
      history.pushState(null, "", "/"); render();
      try { await syncToGitHub(shootsNow()); }
      // The originals do not depend on the publish having worked.
      finally { keeping.catch(() => {}).then(() => origBackupSoon()); }
    });
    // Both painted last: the prefill above has decided who is ticked by now,
    // and syncModelsUi rebuilds the grid, so renderStaged must already exist.
    renderModelPicker();
    syncModelsUi();
    renderStaged();
  }


  /* ---- book-builder loader ---- */
  // The builder draws every page with the engine in pdf-tools.js, which it
  // reaches through window.WPS_BOOK_API synchronously — so that file is
  // fetched first and awaited, never raced. A.loadPdfTools is memoised in
  // app.js, so a second book opening costs nothing.
  let bookBuilderLoad = null;
  function loadBookBuilder() {
    if (window.StudioBook && window.WPS_PDF) return Promise.resolve(window.StudioBook);
    if (!bookBuilderLoad) {
      // An older app.js still holds the page engine itself, and hands no
      // loader across; there is nothing to fetch in that case.
      bookBuilderLoad = (A.loadPdfTools ? A.loadPdfTools() : Promise.resolve()).then(() => new Promise((resolve, reject) => {
        const s = document.createElement("script");
        // Same version as the rest of the site, so a release never pairs a new
        // app.js with a cached old builder.
        const v = (document.querySelector('script[src*="app.js?v="]')?.getAttribute("src") || "").split("v=")[1] || "";
        s.src = `/book-builder.js${v ? `?v=${v}` : ""}`;
        s.onload = () => (window.StudioBook ? resolve(window.StudioBook) : reject(new Error("book-builder.js loaded without StudioBook")));
        s.onerror = () => { bookBuilderLoad = null; reject(new Error("book-builder.js failed to load")); };
        document.head.appendChild(s);
      })).catch((err) => { bookBuilderLoad = null; throw err; });
    }
    return bookBuilderLoad;
  }


  /* ---- portfolio-book view ---- */
  // The studio portfolio book: a shell here, the builder itself in
  // book-builder.js, loaded on first visit (see wireView).
  // A workspace rather than a page: no hero, just enough room to clear the
  // fixed header, so the editor fits the screen. The builder draws its own
  // title on the list of books.
  function viewPortfolioBook() {
    return `
      <section class="container" style="padding-top: 132px; padding-bottom: 48px;">
        <div id="studioBookRoot" class="sb-root"><p class="page-sub">Loading the builder…</p></div>
      </section>`;
  }
  /* ---- the studio's testimonials panel -----------------------------------

     Mounted onto the public /testimonials page rather than given a screen of
     its own, so the studio edits a card while looking at the page a client
     will see — and so there is one address to remember for "testimonials"
     instead of two.

     The shape of the work it supports: someone writes one through the form
     further down that page, it arrives as an email, the studio reads it and
     types it in here, and presses Save & push live. Nothing is automatic and
     nothing can be: there is no server. The panel says so in one line at the
     top, because a studio that expects submissions to appear by themselves
     would sit waiting for a page that never changes.

     A testimonial is kept on this device the moment it is saved, and is not
     live until it is published — the badge and the button are both in here,
     beside the editing, which is the lesson v473 was written for. */
  const TM_UNPUBLISHED_KEY = "wps_testimonials_unpublished";
  const tmUnpublished = () => { try { return localStorage.getItem(TM_UNPUBLISHED_KEY) === "1"; } catch (e) { return false; } };
  // Every copy of the badge, not the first one: the panel carries one at the
  // top and one at the foot of the list, so the studio can see the state
  // without scrolling back up past a screen of testimonials.
  function tmPaintStatus() {
    const dirty = tmUnpublished();
    document.querySelectorAll(".tm-save-status").forEach((el) => {
      el.style.color = dirty ? "#d97706" : "#2f6b4f";
      el.style.background = dirty ? "rgba(217,119,6,0.15)" : "rgba(47,107,79,0.12)";
      el.style.borderColor = dirty ? "#d97706" : "#2f6b4f";
      el.textContent = dirty ? '⚠️ NOT LIVE YET — press "Save & push live"' : "✓ Everything here is live";
    });
  }
  function tmMarkUnpublished() {
    try { localStorage.setItem(TM_UNPUBLISHED_KEY, "1"); } catch (e) {}
    tmPaintStatus();
  }

  // The one being edited, or null for the list. Kept out here so a repaint
  // (which rebuilds the panel's markup) does not lose the studio's place.
  let tmEditing = null;

  /* The open editor, kept on disk as it is typed.

     v481 stopped "Save & push live" discarding an unsaved editor, but that
     closed only the half a button caused. An open editor otherwise lives ONLY
     in the DOM: the panel calls A.render() after a save and after a publish, a
     background refresh of the published data calls it too, and any of those
     rebuilds the page and takes the typing with it. So does closing the tab.
     Nobody types a testimonial twice. */
  /* Shorten for the list without halving an emoji. `.slice(150)` counts
     UTF-16 units, so it can cut a surrogate pair in two and leave a
     replacement character in the studio's own list — the same fault v482
     fixed on the writing side. A third copy of the primitive, by the same
     reasoning as validate-data.mjs's: three small copies pinned by a test
     beat a build step. Must agree with graphemesOf in app.js. */
  const tmTrim = (str, max) => {
    const text = String(str ?? "");
    let g;
    try {
      g = (typeof Intl !== "undefined" && Intl.Segmenter)
        ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((x) => x.segment)
        : [...text];
    } catch (e) { g = [...text]; }
    return g.length <= max ? text : g.slice(0, max).join("") + "…";
  };

  /* The emoji a testimonial actually uses.

     Deliberately not a full set. v482 made a testimonial able to carry any
     emoji, and the studio then asked the fair question: where is the button?
     Every operating system has a picker — ⌃⌘Space on a Mac, the key on a
     phone keyboard — but the studio should not have to know a shortcut to
     use a feature the site advertises.

     Twenty-eight, chosen for what people say about a photograph. A grid of
     two thousand pictures is a worse tool than a small one that fits, and
     the panel points at the system picker for anything not here. */
  const TM_EMOJI = [
    "🙏", "❤️", "🔥", "✨", "⭐", "🌟", "👏", "🙌",
    "😍", "🤩", "😊", "😁", "💯", "👌", "👍", "🎉",
    "📸", "📷", "🎬", "💫", "🥰", "😇", "💕", "🫶",
    "💪", "🕺", "💃", "🤝"
  ];

  /* The system emoji picker, named for the machine this actually is.

     The panel used to say "Control + Command + Space on a Mac" full stop,
     which is no help at all to the studio on a Windows laptop — and they
     asked. The shortcut is genuinely different per platform, so the sentence
     has to be as well.

     Detection can be wrong (a spoofed user agent, something unusual), so the
     fallback is not a guess: it names both, which is right whichever it is.
     userAgentData is preferred where it exists because navigator.platform is
     deprecated and lies on some browsers. */
  function tmEmojiShortcut() {
    let p = "";
    try { p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || ""; } catch (e) { p = ""; }
    const mac = /mac|iphone|ipad|ipod/i.test(p);
    const win = /win/i.test(p);
    const phone = "or the emoji key on a phone's keyboard — they work in the box above like any other letter.";
    if (win && !mac) return `press <strong>Windows key + .</strong> (the full stop), ${phone}`;
    if (mac && !win) return `press <strong>Control + Command + Space</strong>, ${phone}`;
    return `press <strong>Windows key + .</strong> on Windows or <strong>Control + Command + Space</strong> on a Mac, ${phone}`;
  }

  const TM_DRAFT_KEY = "wps_testimonial_draft";
  const tmReadDraft = () => {
    try {
      const d = JSON.parse(localStorage.getItem(TM_DRAFT_KEY) || "null");
      return d && typeof d === "object" && typeof d.id === "string" ? d : null;
    } catch (e) { return null; }
  };
  const tmWriteDraft = (d) => { try { localStorage.setItem(TM_DRAFT_KEY, JSON.stringify(d)); } catch (e) {} };
  const tmClearDraft = () => { try { localStorage.removeItem(TM_DRAFT_KEY); } catch (e) {} };

  /* ---- the studio's own documentation, kept OFF the website --------------

     A client sends a screenshot of what they said on WhatsApp, or an email,
     or a scan of a letter. The studio wants it filed with the testimonial so
     they can find it months later. It must never be published, and "private"
     is not something this site can offer: the repository is public, so a file
     committed to it is downloadable by anyone who guesses the address — which
     is exactly why CI fails a publish carrying a data: URL in a testimonial.

     So it lives in this browser and nowhere else: IndexedDB, in a database of
     its own rather than the albums' one, so nothing here can ever be swept
     into a publish. The trade is stated in the panel — clearing site data or
     moving to another device loses it, and the studio's inbox stays the
     durable copy. A screenshot also usually carries a phone number and a
     profile photo, which is a second reason it does not belong on a page. */
  const TM_PROOF_DB = "wps-testimonial-proofs", TM_PROOF_STORE = "proofs";
  function tmProofDb() {
    return new Promise((res, rej) => {
      let r;
      try { r = indexedDB.open(TM_PROOF_DB, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains(TM_PROOF_STORE)) {
          d.createObjectStore(TM_PROOF_STORE, { keyPath: "id" }).createIndex("tmId", "tmId", { unique: false });
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function tmPutProof(rec) {
    const d = await tmProofDb();
    return new Promise((res, rej) => {
      const tx = d.transaction(TM_PROOF_STORE, "readwrite");
      tx.objectStore(TM_PROOF_STORE).put(rec);
      tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
    });
  }
  async function tmProofsFor(tmId) {
    try {
      const d = await tmProofDb();
      return await new Promise((res, rej) => {
        const q = d.transaction(TM_PROOF_STORE, "readonly").objectStore(TM_PROOF_STORE).index("tmId").getAll(tmId);
        q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error);
      });
    } catch (e) { return []; }
  }
  async function tmDelProof(id) {
    const d = await tmProofDb();
    return new Promise((res, rej) => {
      const tx = d.transaction(TM_PROOF_STORE, "readwrite");
      tx.objectStore(TM_PROOF_STORE).delete(id);
      tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
    });
  }
  async function tmDelProofsFor(tmId) {
    for (const p of await tmProofsFor(tmId)) { try { await tmDelProof(p.id); } catch (e) {} }
  }
  // Counts for the list, fetched once per paint rather than per row.
  async function tmProofCounts() {
    try {
      const d = await tmProofDb();
      const all = await new Promise((res, rej) => {
        const q = d.transaction(TM_PROOF_STORE, "readonly").objectStore(TM_PROOF_STORE).getAll();
        q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error);
      });
      const by = {};
      all.forEach((p) => { by[p.tmId] = (by[p.tmId] || 0) + 1; });
      return by;
    } catch (e) { return {}; }
  }

  function tmStore() { return (typeof getTestimonials === "function" ? getTestimonials() : { items: [], deleted: [] }); }

  function mountTestimonials(root) {
    if (!root) return;
    const esc = A.esc;

    // A draft outlives the page, so the panel opens on whatever was being
    // written when it last went away — rather than on a list that silently
    // omits it.
    let tmRestored = false;
    if (!tmEditing) {
      const draft = tmReadDraft();
      if (draft && (String(draft.quote || "").trim() || String(draft.by || "").trim())) {
        tmEditing = draft;
        tmRestored = true;
      }
    }
    let proofCounts = {};   // tmId -> how many files are filed on this device

    const paint = () => {
      const store = tmStore();
      root.innerHTML = `
        <section class="section container">
          <div class="tm-panel">
            <div class="tm-panel-head">
              <div>
                <p class="eyebrow">Studio only · nobody else sees this</p>
                <h2 class="tm-panel-title">Testimonials</h2>
              </div>
              <div class="tm-panel-actions">
                <span class="tm-save-status"></span>
                <button type="button" class="admin-cal-btn primary tm-publish">Save &amp; push live</button>
              </div>
            </div>
            <p class="tm-panel-note">A testimonial can reach you any way at all — the form at the bottom of this page, a WhatsApp message, an email, or something a client said on the shoot day. However it came, <strong>you type it in here</strong> and press <strong>Save &amp; push live</strong>. Nothing appears on this page by itself, which is what stops anyone else writing straight onto your site.${store.items.length ? "" : ` <strong>With none published, the Testimonials link stays out of your menu and out of Google.</strong> The page still works at its address, so you can send it to a client to write the first one.`}</p>

            ${tmEditing ? tmEditorHtml(tmEditing, tmRestored) : `
              <div class="tm-panel-bar">
                <button type="button" class="admin-cal-btn primary" id="tmAddBtn">+ Add a testimonial</button>
                <span class="tm-panel-count">${store.items.length} added here${store.items.length ? ` · ${store.items.filter((t) => t.onHome !== false).length} shown on the home page` : ""}</span>
              </div>
              ${store.items.length ? `
              <div class="tm-rows">
                ${store.items.map((t) => `
                  <div class="tm-row" data-id="${esc(t.id)}">
                    <div class="tm-row-main">
                      <p class="tm-row-quote">${esc(tmTrim(t.quote, 150))}</p>
                      <p class="tm-row-by">${esc(t.by)}${t.role ? ` · ${esc(t.role)}` : ""}${t.rating ? ` · ${t.rating}/5` : ""}${t.dateLabel ? ` · ${esc(t.dateLabel)}` : ""}</p>
                    </div>
                    <div class="tm-row-flags">
                      ${proofCounts[t.id] ? `<span class="tm-flag is-file" title="Files filed on this device — never on the website">📎 ${proofCounts[t.id]} file${proofCounts[t.id] === 1 ? "" : "s"}</span>` : ""}
                      ${t.verified ? `<span class="tm-flag is-on" title="You have documentation for this one">✓ documented</span>` : ""}
                      <span class="tm-flag${t.onHome !== false ? " is-on" : ""}">${t.onHome !== false ? "on the home page" : "this page only"}</span>
                    </div>
                    <div class="tm-row-btns">
                      <button type="button" class="admin-cal-btn tm-edit" data-id="${esc(t.id)}">Edit</button>
                      <button type="button" class="admin-cal-btn tm-del" data-id="${esc(t.id)}">Delete</button>
                    </div>
                  </div>`).join("")}
              </div>
              <div class="tm-panel-foot">
                <span class="tm-save-status"></span>
                <button type="button" class="admin-cal-btn primary tm-publish">Save &amp; push live</button>
              </div>` : `<p class="tm-panel-empty">Nothing added yet. When the first one lands in your inbox, press <strong>+ Add a testimonial</strong> and paste it in.</p>`}
            `}
          </div>
        </section>`;
      tmPaintStatus();
      wire();
      // The file counts come from IndexedDB, which cannot be read while the
      // markup is being built. Fetch once and repaint only if the answer
      // changed, so the first paint is never blocked on a database.
      tmProofCounts().then((counts) => {
        if (JSON.stringify(counts) === JSON.stringify(proofCounts)) return;
        proofCounts = counts;
        if (root.isConnected) paint();
      }).catch(() => {});
    };

    function tmEditorHtml(t, restored) {
      const albums = A.shoots()
        .filter((s) => s && !s.isTestimonial && s.type !== "Workshop Attended")
        .slice()
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      return `
        <div class="tm-editor">
          <h3>${t.updatedAt ? "Edit this testimonial" : "Add a testimonial"}</h3>
          <label class="field"><span>What they said *</span>
            <textarea id="tmE_quote" rows="6" maxlength="${TESTIMONIAL_STORE_LIMITS.quote}" placeholder="Paste or type their words — as they wrote them, or as they said them to you.">${esc(t.quote || "")}</textarea>
          </label>
          <div class="tm-emoji">
            <button type="button" class="admin-cal-btn" id="tmE_emojiBtn" aria-expanded="false" aria-controls="tmE_emojiPanel">🙂 Add an emoji</button>
            <div class="tm-emoji-panel" id="tmE_emojiPanel" hidden>
              <div class="tm-emoji-grid">
                ${TM_EMOJI.map((e) => `<button type="button" class="tm-emoji-pick" data-e="${esc(e)}" title="${esc(e)}">${esc(e)}</button>`).join("")}
              </div>
              <p class="field-hint" style="margin: 8px 0 0;">Anything else: ${tmEmojiShortcut()}</p>
            </div>
          </div>
          <p class="field-hint">Their words, not a summary of them. If they said this to you rather than filling in the form, check they are happy to see it here under their name — the form asks for that in writing, and this does not.</p>
          <label class="check-line"><input type="checkbox" id="tmE_conf"${t.confidential ? " checked" : ""} /><span>Keep the client and the project private <em>(a shoot under confidentiality). The card says “A private client” unless you type a credit below, and it is never linked to an album or named shoot.</em></span></label>
          <div class="field-row">
            <label class="field"><span>Name to show <span id="tmE_byReq">${t.confidential ? "(optional)" : "*"}</span></span><input id="tmE_by" type="text" maxlength="${TESTIMONIAL_STORE_LIMITS.name}" value="${esc(t.by || "")}" placeholder="Aisha Khan" /></label>
            <label class="field"><span>Credit them as</span><input id="tmE_role" type="text" maxlength="${TESTIMONIAL_STORE_LIMITS.role}" value="${esc(t.role || "")}" placeholder="Model, Noida" /></label>
          </div>
          <div class="field-row">
            <label class="field"><span>They are</span>
              <select id="tmE_kind">
                <option value="">Not saying</option>
                ${A.TESTIMONIAL_KINDS.map((k) => `<option value="${esc(k.key)}"${t.kind === k.key ? " selected" : ""}>${esc(k.label)}</option>`).join("")}
              </select>
            </label>
            <label class="field" id="tmE_kindOtherWrap"${t.kind === "other" ? "" : " hidden"}><span>What do they do? <em>optional</em></span><input id="tmE_kindOther" type="text" maxlength="${TESTIMONIAL_STORE_LIMITS.kindOther}" value="${esc(t.kindOther || "")}" placeholder="Stylist, make-up artist…" /></label>
            <label class="field"><span>Stars they gave</span>
              <select id="tmE_rating">
                <option value="0">No rating</option>
                ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}"${Number(t.rating) === n ? " selected" : ""}>${n} out of 5</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="field-row">
            <label class="field"><span>When (shown under their name)</span><input id="tmE_date" type="text" maxlength="40" value="${esc(t.dateLabel || "")}" placeholder="March 2026" /></label>
            <label class="field"><span>Which shoot</span>
              <select id="tmE_shoot"${t.confidential ? " disabled" : ""}>
                <option value="">Not about one shoot</option>
                ${albums.map((s) => `<option value="${esc(s.id)}"${t.shootId === s.id ? " selected" : ""}>${esc(s.title || s.talent || s.id)}</option>`).join("")}
              </select>
            </label>
          </div>
          <p class="field-hint">Pick a shoot and this also appears on that shoot's card, under the photos — which is where the three quote boxes in the upload form used to put it. They have gone; this is the one place now.</p>
          <label class="check-line"><input type="checkbox" id="tmE_verified"${t.verified ? " checked" : ""} /><span>I can show where this came from — a WhatsApp message, an email, a letter, a screenshot. <em>The card shows a small tick. Whatever you have stays in your own inbox and is never put on the website.</em></span></label>
          <label class="check-line"><input type="checkbox" id="tmE_home"${t.onHome !== false ? " checked" : ""} /><span>Show this one on the home page too</span></label>
          <fieldset class="tm-files">
            <legend>Your own file copy <span class="tm-opt">never goes on the website</span></legend>
            <p class="field-hint" style="margin-bottom: 10px;">The screenshot, email or PDF this came in — a WhatsApp message, a letter, an invoice. It is filed here <strong>with this testimonial, on this device only</strong>, so you can find it later. Nobody visiting the site can see it or reach it, and it is never published.</p>
            <label class="attachments-dropzone tm-files-drop" for="tmE_files">
              📎 <strong>Add a picture or a PDF</strong>
              <div style="font-size: var(--font-xs); margin-top: 4px;">As many as you like. Kept in this browser — see the note below.</div>
            </label>
            <input id="tmE_files" type="file" accept="image/jpeg,image/png,image/webp,.pdf,application/pdf" multiple class="sr-only" />
            <div class="attachment-list" id="tmE_fileList"></div>
            <p class="field-hint tm-files-warn">⚠︎ This browser is the only place these live. Clearing your site data, or opening the panel on another phone or laptop, will not show them — and they are not in any backup. <strong>Keep the original email or chat as your real record;</strong> this is a convenience copy filed next to the words.</p>
          </fieldset>
          <p class="field-error" id="tmE_error" hidden></p>
          ${restored ? `<p class="tm-editor-restored">↩︎ Picked up where you left off — this was still unsaved when the page last closed. Press <strong>Save on this device</strong> to keep it, or Cancel to throw it away.</p>` : ""}
          <div class="tm-editor-foot">
            <button type="button" class="admin-cal-btn primary" id="tmSaveBtn">Save on this device</button>
            <button type="button" class="admin-cal-btn" id="tmCancelBtn">Cancel</button>
            <span class="tm-editor-hint">Saving keeps it here. It reaches visitors when you press <strong>Save &amp; push live</strong> at the top.</span>
          </div>
        </div>`;
    }

    function wire() {
      /* Every keystroke in the editor goes to the draft. Reading the fields
         rather than tracking them one by one means a field added later is
         carried without anyone remembering to add it here. */
      const tmSnapshot = () => {
        const el = (n) => root.querySelector(`#tmE_${n}`);
        if (!el("quote")) return null;
        return {
          ...(tmEditing || {}),
          quote: el("quote").value, by: el("by")?.value || "", role: el("role")?.value || "",
          kind: el("kind")?.value || "", kindOther: el("kindOther")?.value || "", rating: Number(el("rating")?.value) || 0,
          dateLabel: el("date")?.value || "", shootId: el("shoot")?.value || "",
          verified: !!el("verified")?.checked, confidential: !!el("conf")?.checked,
          onHome: !!el("home")?.checked
        };
      };
      const tmKind = root.querySelector("#tmE_kind");
      if (tmKind) tmKind.addEventListener("change", () => {
        const w = root.querySelector("#tmE_kindOtherWrap");
        if (w) w.hidden = tmKind.value !== "other";
      });
      const tmConf = root.querySelector("#tmE_conf");
      if (tmConf) tmConf.addEventListener("change", () => {
        const shoot = root.querySelector("#tmE_shoot"), req = root.querySelector("#tmE_byReq");
        if (shoot) { if (tmConf.checked) shoot.value = ""; shoot.disabled = tmConf.checked; }
        if (req) req.textContent = tmConf.checked ? "(optional)" : "*";
      });
      ["quote", "by", "role", "kind", "kindOther", "rating", "date", "shoot", "verified", "conf", "home"].forEach((n) => {
        const el = root.querySelector(`#tmE_${n}`);
        if (!el) return;
        ["input", "change"].forEach((ev) => el.addEventListener(ev, () => {
          const snap = tmSnapshot();
          if (snap) tmWriteDraft(snap);
        }));
      });

      /* The emoji button. Inserts at the cursor rather than appending, so it
         can be used mid-sentence, and fires a real `input` event afterwards
         so the character counter and the draft both see it — an emoji put in
         by setting .value alone would be saved by neither. */
      const emojiBtn = root.querySelector("#tmE_emojiBtn");
      const emojiPanel = root.querySelector("#tmE_emojiPanel");
      emojiBtn?.addEventListener("click", () => {
        const open = emojiPanel.hidden;
        emojiPanel.hidden = !open;
        emojiBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
      root.querySelectorAll(".tm-emoji-pick").forEach((b) => b.addEventListener("click", () => {
        const box = root.querySelector("#tmE_quote");
        if (!box) return;
        const e = b.dataset.e || "";
        const at = typeof box.selectionStart === "number" ? box.selectionStart : box.value.length;
        const to = typeof box.selectionEnd === "number" ? box.selectionEnd : at;
        box.value = box.value.slice(0, at) + e + box.value.slice(to);
        // Put the caret after what was just inserted, counted in UTF-16 units
        // because that is what selectionStart speaks — the grapheme count is
        // for the limit, not for the cursor.
        const after = at + e.length;
        box.focus();
        try { box.setSelectionRange(after, after); } catch (err) {}
        box.dispatchEvent(new Event("input", { bubbles: true }));
      }));
      // Clicking away closes it, the way a small palette should behave.
      root.addEventListener("click", (ev) => {
        if (!emojiPanel || emojiPanel.hidden) return;
        if (ev.target.closest(".tm-emoji")) return;
        emojiPanel.hidden = true;
        emojiBtn?.setAttribute("aria-expanded", "false");
      });

      /* The studio's own file copies. Kept in IndexedDB against this
         testimonial's id, listed back with a way to open and to remove, and
         never touched by saveTestimonials or by a publish. */
      const fileList = root.querySelector("#tmE_fileList");
      // Photos and PDFs only (Sep 2026 audit, S2); see the open handler below.
      const SAFE_PROOF_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
      const paintFiles = async () => {
        if (!fileList || !tmEditing) return;
        const files = await tmProofsFor(tmEditing.id);
        const size = (n) => (n < 102400 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
        fileList.innerHTML = files.length ? files.map((f) => `
          <div class="attachment-pill">
            <button type="button" class="tm-file-open" data-id="${esc(f.id)}" title="Open it">${esc(f.name)} · ${esc(size(f.size || 0))}</button>
            <button type="button" class="remove-att tm-file-del" data-id="${esc(f.id)}" aria-label="Remove this file">×</button>
          </div>`).join("") : "";
        fileList.querySelectorAll(".tm-file-open").forEach((b) => b.addEventListener("click", async () => {
          const one = (await tmProofsFor(tmEditing.id)).find((x) => x.id === b.dataset.id);
          if (!one || !one.blob) return;
          // A blob: URL exists only in this tab and is revoked straight after,
          // so nothing lingers and nothing is addressable from outside.
          /* Only a photo or a PDF is ever opened in a tab. A blob: URL runs on
             this site's own address, where the GitHub token lives, so an SVG
             (which can carry script) opened here could have read it (Sep 2026
             audit, S2). Anything else is saved to the computer instead. */
          const kind = String(one.blob.type || one.type || "").toLowerCase();
          const safe = SAFE_PROOF_TYPES.has(kind);
          const url = URL.createObjectURL(safe ? one.blob : new Blob([one.blob], { type: "application/octet-stream" }));
          if (safe) window.open(url, "_blank");
          else { const a = document.createElement("a"); a.href = url; a.download = one.name || "file"; document.body.appendChild(a); a.click(); a.remove(); }
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        }));
        fileList.querySelectorAll(".tm-file-del").forEach((b) => b.addEventListener("click", async () => {
          if (!confirm("Remove this file from your records on this device?")) return;
          await tmDelProof(b.dataset.id);
          await paintFiles();
          A.toast("Removed from this device.");
        }));
      };
      paintFiles();

      root.querySelector("#tmE_files")?.addEventListener("change", async (e) => {
        const picked = [...(e.target.files || [])];
        if (!picked.length || !tmEditing) return;
        let added = 0, skipped = 0;
        for (const f of picked) {
          // Photos and PDFs only: no SVG or other image type that can carry script.
          const ok = SAFE_PROOF_TYPES.has(String(f.type || "").toLowerCase()) || (!f.type && /\.pdf$/i.test(f.name));
          // Generous, because this never travels: it is not going through a
          // relay or into a repository, only into this browser's own store.
          if (!ok || f.size > 25 * 1048576) { skipped++; continue; }
          try {
            await tmPutProof({
              id: `${tmEditing.id}:${A.uid()}`, tmId: tmEditing.id,
              name: f.name, type: f.type || "application/octet-stream", size: f.size,
              addedAt: Date.now(), blob: f
            });
            added++;
          } catch (err) { console.warn("could not file that one:", err); skipped++; }
        }
        e.target.value = "";
        await paintFiles();
        if (added) A.toast(`${added} file${added === 1 ? "" : "s"} filed on this device. ${skipped ? `${skipped} skipped. ` : ""}Not on the website.`);
        else if (skipped) A.toast("Nothing was filed — pictures and PDFs only, up to 25 MB each.");
      });

      root.querySelector("#tmAddBtn")?.addEventListener("click", () => {
        tmEditing = { id: A.uid(), quote: "", by: "", role: "", kind: "", rating: 0, dateLabel: "", shoot: "", shootId: "", verified: false, confidential: false, onHome: true, kindOther: "", updatedAt: 0 };
        paint();
        root.querySelector("#tmE_quote")?.focus();
      });
      root.querySelectorAll(".tm-edit").forEach((b) => b.addEventListener("click", () => {
        tmEditing = tmStore().items.find((x) => x.id === b.dataset.id) || null;
        paint();
      }));
      root.querySelectorAll(".tm-del").forEach((b) => b.addEventListener("click", () => {
        const store = tmStore();
        const one = store.items.find((x) => x.id === b.dataset.id);
        if (!one) return;
        if (!confirm(`Delete the testimonial from ${one.by}?\n\nIt goes from this page and from the home page. Their email stays in your inbox, so you could add it again — but their words are not stored anywhere else.`)) return;
        // Recorded as a tombstone, not just dropped: otherwise the next
        // device to publish, still holding its own copy, would put it back.
        saveTestimonials({ items: store.items.filter((x) => x.id !== one.id), deleted: [...store.deleted, one.id] });
        // The files filed against it go too: leaving them would keep a
        // client's screenshot on the device after the words were withdrawn.
        tmDelProofsFor(one.id).catch(() => {});
        tmMarkUnpublished();
        A.toast(`Deleted. Press "Save & push live" to take it off the site.`);
        tmEditing = null;
        A.render();
      }));
      root.querySelector("#tmCancelBtn")?.addEventListener("click", () => {
        // Cancel is the one place a draft is meant to be thrown away, so it
        // says what it is throwing away first.
        const snap = tmSnapshot();
        if (snap && (String(snap.quote || "").trim() || String(snap.by || "").trim())
            && !confirm("Throw away what you have typed?\n\nIt has not been saved, and it will not come back.")) return;
        tmEditing = null;
        tmClearDraft();
        paint();
      });
      /* Commit whatever is open in the editor.

         One function, because BOTH buttons reach it and the label on them is
         the same promise. "Save & push live" used to call syncToGitHub
         directly and never look at the editor, so a studio that pressed the
         button it could see — filling the form and then reaching for the
         only button labelled Save — published an empty store and watched its
         typing disappear on the next repaint. That is exactly what happened
         to the first real testimonial anyone tried to add.

         Returns "none" when there is nothing open, "invalid" when the editor
         is open but not finishable (and leaves every word where it is), and
         "saved" when it went in. */
      const tmCommitEditor = () => {
        if (!tmEditing || !root.querySelector("#tmE_quote")) return "none";
        const val = (id) => String(root.querySelector(id)?.value || "").trim();
        const err = root.querySelector("#tmE_error");
        const conf = !!root.querySelector("#tmE_conf")?.checked;
        const quote = val("#tmE_quote"), by = val("#tmE_by") || (conf ? "A private client" : "");
        const problem = !quote ? "Paste what they wrote first — a testimonial needs their words."
          : !by ? "Give the name to show under it (or write “Anonymous”)." : "";
        if (err) { err.textContent = problem; err.hidden = !problem; }
        if (problem) { root.querySelector(problem.startsWith("Paste") ? "#tmE_quote" : "#tmE_by")?.focus(); return "invalid"; }
        const shootId = conf ? "" : val("#tmE_shoot");
        const album = shootId ? A.shoots().find((s) => s.id === shootId) : null;
        const store = tmStore();
        const next = {
          ...tmEditing,
          quote, by,
          role: val("#tmE_role"),
          kind: val("#tmE_kind"),
          kindOther: val("#tmE_kind") === "other" ? val("#tmE_kindOther") : "",
          rating: Number(val("#tmE_rating")) || 0,
          dateLabel: val("#tmE_date"),
          shootId,
          shoot: album ? (album.title || album.talent || "") : "",
          verified: !!root.querySelector("#tmE_verified")?.checked,
          confidential: conf,
          onHome: !!root.querySelector("#tmE_home")?.checked,
          updatedAt: Date.now()
        };
        saveTestimonials({ items: [next, ...store.items.filter((x) => x.id !== next.id)], deleted: store.deleted });
        tmMarkUnpublished();
        tmEditing = null;
        tmClearDraft();   // the words are in the store now; the draft has done its job
        return "saved";
      };

      root.querySelector("#tmSaveBtn")?.addEventListener("click", () => {
        if (tmCommitEditor() !== "saved") return;
        A.toast(`Saved on this device. Press "Save & push live" to put it on the site.`);
        // The whole page, not just this panel: the wall above it, the count in
        // the heading and the menu link all answer to this list.
        A.render();
      });
      // Both copies of the button do the same thing, and both show the wait.
      const publishBtns = [...root.querySelectorAll(".tm-publish")];
      publishBtns.forEach((btn) => btn.addEventListener("click", async () => {
        /* Anything half-typed goes in FIRST. Both copies of this button run
           this same line — two controls wearing one label must not take two
           code paths, which is how this bug would come back. */
        const committed = tmCommitEditor();
        if (committed === "invalid") {
          A.toast("Nothing was published — finish the testimonial above first. Your words are still there.");
          return;
        }
        publishBtns.forEach((b) => { b.disabled = true; b.textContent = "Publishing…"; });
        const ok = await syncToGitHub(shootsNow());
        publishBtns.forEach((b) => { b.disabled = false; b.textContent = "Save & push live"; });
        if (ok) {
          try { localStorage.removeItem(TM_UNPUBLISHED_KEY); } catch (e) {}
          A.toast("Published. Visitors see it within a few minutes.");
        }
        tmPaintStatus();
        // Repaint if the editor was folded away into the list by the commit
        // above, so the studio sees the testimonial it just published.
        if (committed === "saved") A.render();
      }));
    }

    paint();
  }

  /* ---- Handing the studio's screens back to app.js -----------------------
     app.js's ROUTES cannot name these builders: it is built while this file
     is not loaded, and a missing name there is a ReferenceError that takes
     the whole boot with it. They register themselves instead, and app.js
     calls the wiring through window.WPS_ADMIN with the same optional-call
     guards it already uses for everything wired by an onclick attribute. */
  A.setRoutes({
    "upload": viewUpload,
    "calendar": viewCalendar,
    "contracts": viewContracts,
    "portfolio-book": viewPortfolioBook
  });

  window.WPS_ADMIN = {
    publish: (list, opts) => syncToGitHub(list || shootsNow(), opts),
    // The studio's merged view of the testimonials — what is live plus what
    // has been typed in here since. app.js prefers this over the published
    // file when it is there, so the studio sees a draft on the real page.
    testimonials: () => (typeof getTestimonials === "function" ? getTestimonials() : { items: [], deleted: [] }),
    mountTestimonials: (root) => mountTestimonials(root),
    wireUpload: (editId) => wireUpload(editId),
    wireCalendar: () => wireCalendar(),
    updateReminders: () => updateAdminReminders(),
    // The viewer's "Full-size original" block (v633); app.js calls it for an admin only.
    paintOriginal: (root, photo) => paintOriginalBlock(root, photo),
    initStudioSettings: () => initStudioSettingsControls(),
    loadBookBuilder: () => loadBookBuilder(),
    // For the portfolio builder's private copy of books (v618): the same token and the same careful calls publishing uses.
    github: { api: (pat, path, opts) => ghApi(pat, path, opts), raw: (pat, path, ref) => githubRaw(pat, path, ref), token: (why, button) => githubToken(why, button), stale: () => staleBuildCheck(), branch: GH_BRANCH }
  };

  // The only chance the studio-links editor gets when admin mode is switched
  // on in a tab that booted as a visitor: boot() has long since run. It wires
  // itself once, whichever of the two calls arrives first.
  initStudioSettingsControls();
})();
