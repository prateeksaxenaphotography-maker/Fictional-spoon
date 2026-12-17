/* ============================================================
   nerdyphotographer.in — PDF tools (comp cards & portfolio PDFs)

   The print and PDF machinery that used to sit in app.js: the comp-card
   print sheet, the A4 page writer that draws every portfolio page onto a
   canvas, the UPI QR and sale log, and the builder a client works through
   to pick poses and download their PDF. It is roughly 150 KB of code that
   only matters once someone presses one of two buttons, and most visitors
   never press either — so app.js keeps the buttons and fetches this file on
   the first click (loadPdfTools), the same way it already fetched admin.js
   and book-builder.js.

   This is NOT an admin file. Everything here is visitor-facing: the free
   comp card, the paid portfolio PDF, the email-capture modal. isAdmin()
   appears only to skip the paywall and the watermark for the studio.

   app.js's IIFE closure is not shared, so the bindings this half reads come
   across through window.WPS_PDF_API, and the three entry points are handed
   back on window.WPS_PDF. Anything the PAGE needs before the click — the
   sidebar boxes, the photo filters behind them, getPortfolioPdfSettings,
   the orientation toggle — stayed in app.js on purpose.

   Loaded by app.js only, never from a page. It must not be referenced from
   any HTML file: a <script> tag would put it back on every visitor's first
   paint, which is the whole point of the split.
   ============================================================ */
(() => {
  "use strict";
  const A = window.WPS_PDF_API;
  if (!A) {
    console.error("pdf-tools.js loaded without WPS_PDF_API — app.js is older than this file, or did not finish. Reload with “Load fresh version”.");
    return;
  }
  const {
    SOCIAL_LABEL, chestLabelOf, compCardPdfPhotos, esc, getTalentCleanName, isAdmin,
    modelTypeLabel, modelTypesOf, photoSrc, portfolioPdfMailLink,
    portfolioPdfPhotos, portfolioPdfSalesOpen, prefersReduced, showRep, shuffleArray,
    slugify, socialPrintText, toast, trapTabKey, visibleAgencyLinks, visibleModelLinks,
  } = A;
  // SHOOTS is reassigned by loadShoots on every load and publish, so it is
  // read live rather than captured once.
  const shootsNow = A.shoots;

  /* ---- Shared print builders (comp card + model portfolio) ---- */

  // Branding footer — this doubles as a marketing touchpoint, so it's always
  // included and only ever shrinks (via --print-scale), never gets dropped.
  const PRINT_FOOTER_HTML = `
    <div style="border-top: 1px solid #d9d6d0; padding-top: calc(8px * var(--print-scale, 1)); margin-top: auto; width: 100%; flex: 0 0 auto;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; gap: calc(10px * var(--print-scale, 1)); flex-wrap: wrap;">
        <span style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8782; ">Photographed by nerdyphotographer.in &nbsp;·&nbsp; @nerdyphotographer.in</span>
        <span style="font-family:var(--mono-font); font-size: calc(8.5px * var(--print-scale, 1)); font-weight: 700; color: #000; letter-spacing: 0.04em;">Book a shoot &nbsp;·&nbsp; nerdyphotographer.in/book</span>
      </div>
      <div style="font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(7px * var(--print-scale, 1)); color: #9a9791; margin-top: calc(4px * var(--print-scale, 1)); line-height: 1.4;">Fashion, fitness, lifestyle and sports photography, Noida. Comp cards, portfolio cards and frames are creative works produced under nerdyphotographer.in.</div>
    </div>
  `;

  // Print twin of modelTypeBadgesHtml. The export renders into a bare print
  // container that styles.css classes don't reach, so every rule is inline
  // and sized off --print-scale like the rest of the sheet. Pure black on
  // near-white: these have to survive a cheap agency photocopy.
  function printModelTypeBadgesHtml(shoot, extraStyle = "") {
    const types = modelTypesOf(shoot);
    if (!types.length) return "";
    return `
      <div style="display: flex; flex-wrap: wrap; gap: calc(6px * var(--print-scale, 1)); margin: 0; flex: 0 0 auto; ${extraStyle}">
        ${types.map((t) => `<span style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: #333; background: #fff; border: 1px solid #cfccc6; border-radius: 999px; padding: calc(3px * var(--print-scale, 1)) calc(10px * var(--print-scale, 1)); white-space: nowrap;">${esc(modelTypeLabel(t))}</span>`).join("")}
      </div>
    `;
  }

  function printStatsBarHtml(shoot) {
    if (shoot.showStatsOnCompCard === false) return "";
    const pairs = [
      ["Height", window.statText("height", shoot.height)],
      [chestLabelOf(shoot), window.statText("chest", shoot.chest)],
      ["Waist", window.statText("waist", shoot.waist)],
      ["Hips", window.statText("hips", shoot.hips)],
      ["Shoes", window.statText("shoes", shoot.shoes)],
      ["Hair", shoot.modelHair],
      ["Eyes", shoot.modelEyes],
      ["T-shirt", shoot.modelSize]
    ].filter(([, v]) => v);
    if (!pairs.length) return "";
    return `
      <div style="display: flex; flex-wrap: wrap; gap: calc(6px * var(--print-scale, 1)) calc(24px * var(--print-scale, 1)); padding: calc(9px * var(--print-scale, 1)) 0; border-top: 1px solid #d9d6d0; border-bottom: 1px solid #d9d6d0; margin-bottom: calc(12px * var(--print-scale, 1)); flex: 0 0 auto;">
        ${pairs.map(([k, v]) => `<div><div style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8782; margin-bottom: calc(2px * var(--print-scale, 1));">${esc(k)}</div><div style="font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(12px * var(--print-scale, 1)); font-weight: 700; color: #000; letter-spacing: -0.01em;">${esc(v)}</div></div>`).join("")}
      </div>
    `;
  }


  function printSocialsBarHtml(shoot) {
    // Contact block: one line for the model (every social and the email),
    // one line for the agency (its name, then its socials). Each detail is
    // a small label over its value.
    const cell = (label, value) => `<div style="min-width: 0;"><div style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8782; margin-bottom: calc(2px * var(--print-scale, 1));">${label}</div><div style="font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(11px * var(--print-scale, 1)); font-weight: 700; color: #000;">${value}</div></div>`;
    const modelCells = visibleModelLinks(shoot, "Pdf").map(l => cell(SOCIAL_LABEL[l.kind], esc(socialPrintText(l))));
    // The free comp card keeps the model's email for the paid portfolio PDF (v582, the owner: "should say something
    // like it will come in paid version"); the studio's own copy carries it.
    if (shoot.modelEmail && showRep(shoot, "Email", "Pdf") && !modelCells.some(c => c.includes(esc(shoot.modelEmail)))) modelCells.push(cell("Email", isAdmin() ? esc(shoot.modelEmail) : "in the paid portfolio PDF"));
    const agencyCells = [];
    if (shoot.agency && showRep(shoot, "Agency", "Pdf")) {
      agencyCells.push(cell("Agency", esc(shoot.agency)));
      visibleAgencyLinks(shoot, "Pdf").forEach(l => agencyCells.push(cell(`Agency ${SOCIAL_LABEL[l.kind]}`, esc(socialPrintText(l)))));
    }
    if (!modelCells.length && !agencyCells.length) return "";
    const line = (cells) => `<div style="display: flex; flex-wrap: wrap; gap: calc(6px * var(--print-scale, 1)) calc(28px * var(--print-scale, 1)); align-items: flex-start;">${cells.join("")}</div>`;
    return `
      <div style="padding: calc(9px * var(--print-scale, 1)) 0 calc(8px * var(--print-scale, 1)); border-bottom: 1px solid #d9d6d0; margin-bottom: calc(12px * var(--print-scale, 1)); flex: 0 0 auto;">
        ${modelCells.length ? line(modelCells) : ""}
        ${modelCells.length && agencyCells.length ? `<div style="height: 1px; background: #ecebe7; margin: calc(7px * var(--print-scale, 1)) 0;"></div>` : ""}
        ${agencyCells.length ? line(agencyCells) : ""}
        <div style="font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(8px * var(--print-scale, 1)); color: #8a8782; margin-top: calc(6px * var(--print-scale, 1));">To book this talent, contact the model or their representing agency through the channels above.</div>
      </div>
    `;
  }

  function printCreditsBarHtml(shoot) {
    if (!shoot.credits) return "";
    if (shoot.crewShow && shoot.crewShow.credits === "hidden") return "";   // "Location & other" set to Hidden
    const creditsItems = shoot.credits.split(",").map(item => {
      const parenRegex = /\(([^)]+)\)/;
      const match = item.match(parenRegex);
      if (match) {
        const rawName = item.replace(parenRegex, "").trim();
        const rawSocials = match[1].split("|").map(s => s.trim()).filter(Boolean);
        const socialStr = rawSocials.map(s => {
          if (s.includes("instagram.com") || s.startsWith("@")) {
            return "@" + (s.startsWith("@") ? s.replace(/^@/, "") : s.split("/").pop());
          } else if (s.includes("kavyar.com")) {
            return "Kavyar: " + s.split("/").pop();
          }
          return s;
        }).join(" · ");
        return `${rawName} (${socialStr})`;
      }
      return item.trim();
    }).join("   |   ");
    return creditsItems ? `
      <div style="font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(9px * var(--print-scale, 1)); color: #555; margin-bottom: calc(12px * var(--print-scale, 1)); flex: 0 0 auto;">
        <span style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8782; ">Credits</span> &nbsp;${creditsItems}
      </div>
    ` : "";
  }

  // One grid cell. Cell shapes are re-derived from each photo's real aspect
  // ratio at export time (justifyPrintGrid), so photos tile the grid
  // edge-to-edge with at most a few percent of even all-edge trim — and the
  // layout falls back to contain (padded, zero-crop) rather than ever
  // trimming more. Full-length shots keep their heads.
  function printGridCellHtml(p) {
    return `
      <div class="print-photo-item">
        <img src="${photoSrc(p)}" alt="Portfolio frame" />
      </div>
    `;
  }

  function detectPhotosOrientation(photos, imgs) {
    if (imgs && imgs.length) {
      const coverImg = imgs[0];
      if (coverImg && coverImg.naturalWidth && coverImg.naturalHeight) {
        const aspect = coverImg.naturalWidth / coverImg.naturalHeight;
        if (aspect > 1.1) return "landscape";
      }
      let landscapeCount = 0, portraitCount = 0;
      imgs.forEach(img => {
        if (img.naturalWidth && img.naturalHeight) {
          if (img.naturalWidth / img.naturalHeight > 1.05) landscapeCount++;
          else portraitCount++;
        }
      });
      if (landscapeCount > portraitCount) return "landscape";
    }
    if (photos && photos.length) {
      const cover = photos[0];
      if (cover.width && cover.height && cover.width / cover.height > 1.1) return "landscape";
    }
    return "portrait";
  }

  // A4 = 210mm x 297mm. Printable area after the @page margin (6mm top/bottom,
  // 8mm left/right) — used to size .print-page in real, deterministic units
  // instead of vh (which is inconsistent across browsers in @media print).
  const A4_PRINTABLE_MM = {
    portrait: { width: 194, height: 285 },
    landscape: { width: 281, height: 198 }
  };

  // Measures each .print-page against its fixed A4 box and, if content is
  // taller than the page (e.g. a full stats bar + socials + 6 photos),
  // shrinks --print-scale in small steps until it fits — so content is
  // accommodated by shrinking proportionally rather than clipping or
  // spilling onto a second sheet. The outer overflow:hidden stays on as a
  // hard backstop so a page can never spill regardless of edge cases.
  function fitPrintPagesToA4(printContainer, isLandscape) {
    const { width, height } = isLandscape ? A4_PRINTABLE_MM.landscape : A4_PRINTABLE_MM.portrait;
    printContainer.querySelectorAll(".print-page").forEach((pageEl) => {
      pageEl.style.setProperty("width", `${width}mm`, "important");
      pageEl.style.setProperty("height", `${height}mm`, "important");
      pageEl.style.setProperty("--print-scale", "1");

      const fits = () => pageEl.scrollHeight <= pageEl.clientHeight + 1;
      if (fits()) return;
      const MIN_SCALE = 0.72;
      let scale = 1;
      while (scale > MIN_SCALE && !fits()) {
        scale = Math.max(MIN_SCALE, scale - 0.03);
        pageEl.style.setProperty("--print-scale", String(scale));
      }
    });
  }

  // ---- Aspect-aware print layout ------------------------------------------
  // Supporting photos are randomly selected per export, so their shapes are
  // unknowable until the images load. Fixed boxes + object-fit:contain kept
  // photos uncropped but could letterbox away a third of the sheet as grey
  // padding. Instead, once every image is loaded, the card is laid out from
  // the photos' real aspect ratios: justified rows (Flickr/Google-Photos
  // style) — photos in a row share its height, each one's width proportional
  // to its aspect ratio, tiling the area edge-to-edge. The residual mismatch
  // between the drawn photo set and the fixed A4 area is absorbed by
  // object-fit:cover as a small even all-edge trim; any layout that would
  // need more than JUSTIFY_MAX_TRIM falls back to contain — heads are never
  // cut.
  const trimOf = (scale) => 1 - Math.min(scale, 1 / scale);

  // Best packing of `aspects` into 1–3 justified rows of a W×H area: photos
  // sorted by shape so alike ones share a row, every contiguous grouping
  // tried, keeping the one whose natural justified height is closest to H.
  function bestJustifiedSplit(W, H, aspects, gapPx) {
    if (W <= 0 || H <= 0 || !aspects.length) return null;
    const order = aspects.map((_, i) => i).sort((a, b) => aspects[a] - aspects[b]);
    const splits = [];
    (function compose(remaining, acc) {
      if (remaining === 0) { splits.push(acc.slice()); return; }
      if (acc.length >= 3) return;
      for (let take = 1; take <= remaining; take++) {
        acc.push(take);
        compose(remaining - take, acc);
        acc.pop();
      }
    })(aspects.length, []);
    let best = null;
    for (const split of splits) {
      let idx = 0, naturalH = 0;
      const rows = split.map((count) => {
        const rowIdxs = order.slice(idx, idx + count);
        idx += count;
        const sumA = rowIdxs.reduce((s, i) => s + aspects[i], 0);
        const h = (W - gapPx * (count - 1)) / sumA;
        naturalH += h;
        return { rowIdxs, h };
      });
      const scale = (H - gapPx * (split.length - 1)) / naturalH;
      // Aesthetic guardrails: editorial mosaics keep rows in the same size
      // family — reject layouts mixing tall rows with postage-stamp strips.
      const hs = rows.map((r) => r.h * scale);
      const minH = Math.min(...hs), maxH = Math.max(...hs);
      if (minH / maxH < 0.45 || minH < 90) continue;
      const trim = trimOf(scale);
      if (!best || trim < best.trim) best = { rows, trim };
    }
    return best;
  }

  function collectGridPhotos(grid) {
    const cells = [], imgs = [], aspects = [];
    grid.querySelectorAll(".print-photo-item").forEach((cell) => {
      const img = cell.querySelector("img");
      if (img && img.naturalWidth && img.naturalHeight) {
        cells.push(cell);
        imgs.push(img);
        aspects.push(img.naturalWidth / img.naturalHeight);
      } else {
        cell.remove(); // a failed image would otherwise print as an empty grey box
      }
    });
    return { cells, imgs, aspects };
  }

  // maxTrim is a caller-supplied threshold (not a shared module constant) —
  // Comp Card and Model Portfolio each keep their own tolerance so tuning one
  // can never silently change the other's output.
  function applyJustifiedLayout(grid, cells, imgs, aspects, best, gapPx, maxTrim) {
    const fit = best.trim <= maxTrim ? "cover" : "contain";
    grid.style.setProperty("display", "flex", "important");
    grid.style.setProperty("flex-direction", "column", "important");
    grid.style.setProperty("gap", `${gapPx}px`, "important");
    grid.innerHTML = "";
    for (const row of best.rows) {
      const rowEl = document.createElement("div");
      rowEl.style.cssText = `display:flex; gap:${gapPx}px; width:100%; min-height:0; flex:${row.h} 1 0;`;
      // Normalize grow factors to sum to exactly 1: raw aspect ratios keep
      // the right proportions between cells, but flexbox only hands out
      // sum(flex-grow) of the free space when that sum is below 1 — a lone
      // portrait photo (aspect ~0.7) in a row would fill just 70% of it and
      // sit flush left instead of spanning the row.
      const rowSumA = row.rowIdxs.reduce((s, i) => s + aspects[i], 0);
      for (const i of row.rowIdxs) {
        cells[i].style.setProperty("flex", `${aspects[i] / rowSumA} 1 0%`, "important");
        cells[i].style.setProperty("height", "100%", "important");
        imgs[i].style.setProperty("object-fit", fit, "important");
        rowEl.appendChild(cells[i]);
      }
      grid.appendChild(rowEl);
    }
  }

  // ---- Comp Card one-pager main-row layout ---------------------------------
  // Comp Card's own copy (own CSS classes, own tunable constants) of the
  // one-pager layout — kept independent from Model Portfolio's template
  // system so tuning one can never silently change the other. Only what's
  // genuinely generic geometry — bestJustifiedSplit/collectGridPhotos/
  // applyJustifiedLayout/trimOf above — stays shared, parametrized by the
  // caller's own thresholds.
  //
  // The cover panel's size and the side grid's layout
  // constrain each other (bigger hero = less grid room), and the ideal split
  // depends on the shapes drawn this export. Two arrangements are swept:
  //   "row"    — hero left, grid right: suits a portrait hero.
  //   "column" — hero as a full-width band on top, grid beneath: a landscape
  //              hero can never fill a tall side panel, but it can fill a
  //              full-width band.
  // For each arrangement, sweep the hero's size AND how many of the rendered
  // side photos to keep, scoring every combination by its worst trim — with
  // a small penalty per dropped photo, so shots are only dropped when doing
  // so genuinely rescues the layout.
  const CC_JUSTIFY_MAX_TRIM = 0.16; // Comp Card: grid photos' max even trim before contain fallback
  const CC_COVER_MAX_TRIM = 0.12;   // Comp Card: hero's tolerance (the sweep's 0.1×coverTrim bias
                                    // already keeps it lower than this whenever the sheet allows)
  const CC_GRID_GAP = 10;
  const CC_DROP_PENALTY = 0.02;
  function layoutCompCardMainRow(printContainer) {
    printContainer.querySelectorAll(".cc-main-row").forEach((row) => {
      const panel = row.querySelector(".cc-cover-panel");
      const grid = row.querySelector(".cc-side-grid");
      const coverImg = panel && panel.querySelector("img");
      if (!panel || !coverImg || !coverImg.naturalWidth || !coverImg.naturalHeight) return;
      const W = row.clientWidth, H = row.clientHeight;
      if (!W || !H) return;
      const coverAspect = coverImg.naturalWidth / coverImg.naturalHeight;
      const rowGap = parseFloat(getComputedStyle(row).columnGap) || 12;

      const gp = grid ? collectGridPhotos(grid) : { cells: [], imgs: [], aspects: [] };
      if (gp.cells.length < 2) {
        // Nothing to justify — just size the hero panel to its photo.
        const clamped = Math.max(W * 0.28, Math.min(W * 0.62, H * coverAspect));
        panel.style.setProperty("flex", `0 0 ${clamped}px`, "important");
        if (grid) grid.style.setProperty("flex", "1 1 0", "important");
        return;
      }

      let best = null;
      for (let frac = 0.26; frac <= 0.661; frac += 0.02) {
        for (let n = Math.min(2, gp.cells.length); n <= gp.cells.length; n++) {
          const aspects = gp.aspects.slice(0, n);
          const dropped = gp.cells.length - n;
          // The hero carries the card: weight its trim into the score so the
          // sweep lands on a full-bleed hero over a marginally better grid.
          const heroW = W * frac;
          const rowCoverTrim = trimOf((heroW / H) / coverAspect);
          const rowSplit = bestJustifiedSplit(W - heroW - rowGap, H, aspects, CC_GRID_GAP);
          if (rowSplit) {
            const score = Math.max(rowCoverTrim, rowSplit.trim) + 0.1 * rowCoverTrim + CC_DROP_PENALTY * dropped;
            if (!best || score < best.score) best = { score, mode: "row", size: heroW, n, split: rowSplit, coverTrim: rowCoverTrim };
          }
          const heroH = H * frac;
          const colCoverTrim = trimOf((W / heroH) / coverAspect);
          const colSplit = bestJustifiedSplit(W, H - heroH - rowGap, aspects, CC_GRID_GAP);
          if (colSplit) {
            const score = Math.max(colCoverTrim, colSplit.trim) + 0.1 * colCoverTrim + CC_DROP_PENALTY * dropped;
            if (!best || score < best.score) best = { score, mode: "column", size: heroH, n, split: colSplit, coverTrim: colCoverTrim };
          }
        }
      }
      if (!best) return;

      if (best.mode === "column") {
        row.style.setProperty("flex-direction", "column", "important");
        panel.style.setProperty("height", "auto", "important");
        panel.style.setProperty("width", "100%", "important");
        grid.style.setProperty("height", "auto", "important");
      }
      panel.style.setProperty("flex", `0 0 ${best.size}px`, "important");
      grid.style.setProperty("flex", "1 1 0", "important");
      coverImg.style.setProperty("object-fit", best.coverTrim <= CC_COVER_MAX_TRIM ? "cover" : "contain", "important");
      for (let i = best.n; i < gp.cells.length; i++) gp.cells[i].remove();
      applyJustifiedLayout(grid, gp.cells.slice(0, best.n), gp.imgs.slice(0, best.n), gp.aspects.slice(0, best.n), best.split, CC_GRID_GAP, CC_JUSTIFY_MAX_TRIM);
    });
  }

  // Render pages into the hidden print container, wait for every image to
  // finish loading, then open the print dialog with a clean filename
  // (<Model_Name>_<suffix>_nerdyphotographer.pdf when saved as PDF).
  function printFromContainer(shoot, pagesHtml, docType, forcedOrientation = "auto") {
    const printContainer = document.getElementById("compCardPrintContainer");
    if (!printContainer) return;
    printContainer.innerHTML = pagesHtml;
    const triggerPrint = () => {
      const imgs = printContainer.querySelectorAll("img");
      let orientation = forcedOrientation;
      if (orientation === "auto") {
        orientation = detectPhotosOrientation(shoot.photos, imgs);
      }
      const isLandscape = orientation === "landscape";

      let styleTag = document.getElementById("dynamicPrintOrientationStyle");
      if (!styleTag) {
        styleTag = document.createElement("style");
        styleTag.id = "dynamicPrintOrientationStyle";
        document.head.appendChild(styleTag);
      }

      // .cc-main-row/.cc-cover-panel/.cc-side-grid are Comp Card's own
      // one-pager classes — the only document type that still produces this
      // markup (Model Portfolio's template pages use fixed, non-justified
      // layouts instead, so they need no selector here at all).
      if (isLandscape) {
        styleTag.textContent = `
          @media print {
            @page { size: A4 landscape !important; margin: 6mm 8mm !important; }
            .print-page { padding: 12px 16px !important; }
            .cc-main-row {
              flex: 1 1 0% !important;
              gap: 14px !important;
              margin: 0 0 10px !important;
            }
            .cc-cover-panel {
              flex: 1.5 1 0 !important;
            }
            .cc-side-grid {
              flex: 1 1 0 !important;
              grid-template-columns: repeat(2, 1fr) !important;
              gap: 8px !important;
            }
          }
        `;
        printContainer.querySelectorAll(".print-page").forEach(p => p.classList.add("landscape"));
      } else {
        styleTag.textContent = `
          @media print {
            @page { size: A4 portrait !important; margin: 6mm 8mm !important; }
            .print-page { padding: 14px 16px !important; }
            .cc-main-row {
              flex: 1 1 0% !important;
              gap: 12px !important;
              margin: 0 0 10px !important;
            }
          }
        `;
        printContainer.querySelectorAll(".print-page").forEach(p => p.classList.remove("landscape"));
      }

      // The container is normally display:none on screen — make it
      // participate in layout so real heights can be measured and fitted
      // before the print dialog opens, while staying invisible via
      // visibility:hidden (an on-screen -99999px offset was tried before,
      // but position:fixed is relative to the browser's own viewport, so a
      // narrow/not-fully-maximized window could push the content outside
      // whatever region Chrome actually paints — producing a blank PDF.
      // Keeping it pinned at 0,0, always inside any viewport, and toggling
      // visibility instead of position sidesteps that entirely).
      const prevDisplay = printContainer.style.display;
      const prevPosition = printContainer.style.position;
      const prevLeft = printContainer.style.left;
      const prevTop = printContainer.style.top;
      const prevVisibility = printContainer.style.visibility;
      printContainer.style.setProperty("display", "flex", "important");
      printContainer.style.setProperty("position", "fixed", "important");
      printContainer.style.setProperty("left", "0", "important");
      printContainer.style.setProperty("top", "0", "important");
      printContainer.style.setProperty("visibility", "hidden", "important");

      fitPrintPagesToA4(printContainer, isLandscape);
      // A no-op for any page that doesn't produce .cc-main-row markup (i.e.
      // every Model Portfolio template page) — printFromContainer doesn't
      // need to know which caller invoked it.
      layoutCompCardMainRow(printContainer);

      const oldTitle = document.title;
      const cleanModelName = getTalentCleanName(shoot.talent || shoot.title).trim().replace(/\s+/g, '_');
      // "nerdyphotographer.in" would leave a stray dot right before ".pdf" in
      // the saved filename (e.g. "..._NerdyPhotographer.in.pdf") — dropped to
      // avoid that, per explicit instruction to prefer the no-dot form.
      // Timestamp suffix: every export is a unique random draw, and an
      // identical suggested filename makes the OS save dialog prompt
      // "replace?" against the previous export instead of saving cleanly.
      const now = new Date();
      const pad2 = (n) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_${pad2(now.getHours())}${pad2(now.getMinutes())}`;
      const exportTitle = `${cleanModelName}_${docType}_Shot_By_NerdyPhotographerin_${stamp}`;
      // Everything the print dialog snapshots — container visibility and the
      // document title that becomes the PDF filename — is set inside the SAME
      // task that calls window.print(), with the restore strictly AFTER
      // print() returns. A previous change deferred the print call by 150ms
      // but left the restore synchronous (and the title set before the
      // deferral, where a queued render() could clobber it): every export
      // came out as a blank PDF with the wrong filename.
      const prevWidth = printContainer.style.width;
      setTimeout(() => {
        document.title = exportTitle;
        // For the snapshot itself, leave the fixed-at-0,0 measurement
        // position and join normal flow at full printable width: a fixed box
        // shrink-wraps to the card's width, so when the dialog's printable
        // area is wider than the card (Margins: None/custom, or a browser
        // ignoring @page size) the card would pin to the left edge with all
        // the slack on the right. In flow, the container spans the printable
        // width and its align-items:center keeps every page centered.
        printContainer.style.setProperty("position", "static", "important");
        printContainer.style.setProperty("width", "100%", "important");
        printContainer.style.setProperty("visibility", "visible", "important");
        document.body.classList.add("is-printing");
        window.print();
        // window.print() blocks while the dialog is open; in browsers where
        // it returns early this still matches the pre-regression ordering.
        document.title = oldTitle;
        printContainer.style.display = prevDisplay;
        printContainer.style.position = prevPosition;
        printContainer.style.left = prevLeft;
        printContainer.style.top = prevTop;
        printContainer.style.width = prevWidth;
        printContainer.style.visibility = prevVisibility;
        setTimeout(() => document.body.classList.remove("is-printing"), 1000);
      }, 150);
    };
    const imgs = printContainer.querySelectorAll("img");
    if (imgs.length === 0) { triggerPrint(); return; }
    let loadedCount = 0;
    const onImgLoad = () => {
      loadedCount++;
      if (loadedCount === imgs.length) triggerPrint();
    };
    imgs.forEach(img => {
      if (img.complete) {
        onImgLoad();
      } else {
        img.addEventListener("load", onImgLoad);
        img.addEventListener("error", onImgLoad); // failed images never block printing
      }
    });
  }

  // Single A4 "composite card" page — the standard agency layout: bold name
  // header, one large lead photo beside a supporting grid, then stats and
  // socials strips when the data exists. The photo row flexes, so the page
  // absorbs optional strips without ever spilling onto a second sheet.
  //
  // Comp Card's own copy of the one-pager layout (own .cc-* CSS classes) —
  // Model Portfolio now uses the template system below instead of a
  // matching one-pager, so this is Comp Card-only.
  function printCompCardPageHtml(shoot, photos) {
    const name = getTalentCleanName(shoot.talent || shoot.title);
    const cover = photos[0];
    const statsHtml = printStatsBarHtml(shoot);
    const socialsHtml = printSocialsBarHtml(shoot);
    const creditsHtml = printCreditsBarHtml(shoot);
    const hasDetails = !!(statsHtml.trim() || socialsHtml.trim() || creditsHtml.trim());
    // "Updated" = the newest album's shoot date, so an agency can see how
    // current the card is.
    const updatedStamp = (() => {
      const src = (shoot.originalShoots && shoot.originalShoots[0]) || shoot;
      const d = new Date(src.date || "");
      return isNaN(d) ? "" : d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    })();

    // Render up to 5 side photos — the card stays at 6 photos max so the
    // model stays highlighted, per the studio's comp card format. The
    // post-load layout pass (layoutCompCardMainRow) decides how many to
    // actually keep based on which count tiles the sheet best for the
    // shapes drawn this export.
    const side = photos.slice(1, 6);

    return `
      <div class="print-page${!hasDetails ? " no-details" : ""}">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #d9d6d0; padding-bottom: calc(8px * var(--print-scale, 1)); margin-bottom: calc(12px * var(--print-scale, 1)); flex: 0 0 auto;">
          <span style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #8a8782;">Comp card${updatedStamp ? ` &nbsp;·&nbsp; Updated ${esc(updatedStamp)}` : ""}</span>
          <span style="display: inline-flex; align-items: center; gap: calc(6px * var(--print-scale, 1));"><svg viewBox="0 0 100 100" fill="none" aria-hidden="true" style="width: calc(13px * var(--print-scale, 1)); height: calc(13px * var(--print-scale, 1)); color: #000; flex: 0 0 auto;"><circle cx="50" cy="52" r="39" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M 26 22 C 26 22 28 32 37 40 C 45 44 48 40 50 38 C 52 40 55 44 63 40 C 72 32 74 22 74 22 C 74 22 70 34 50 44 C 30 34 26 22 26 22 Z" fill="#0e0e0e" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="36" cy="48" r="13" stroke="currentColor" stroke-width="3"/><circle cx="64" cy="48" r="13" stroke="currentColor" stroke-width="3"/><path d="M 49 48 L 51 48" stroke="currentColor" stroke-width="3"/><path d="M 23 48 L 16 48 L 16 40" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M 77 48 L 84 48 L 84 40" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M 36 38 L 41 45 M 42.5 44 L 38 52 M 39 53 L 30 51 M 31 50 L 29 42 M 30 41 L 38 41" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M 64 38 L 69 45 M 70.5 44 L 66 52 M 67 53 L 58 51 M 59 50 L 57 42 M 58 41 L 66 41" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><polygon points="50,49 46,55 54,55" fill="#d24e1a"/><path d="M 20 58 C 24 72 35 78 50 86 C 65 78 76 72 80 58" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M 27 68 C 32 78 40 82 50 90 C 60 82 68 78 73 68" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span style="font-family:var(--mono-font); font-size: calc(8px * var(--print-scale, 1)); font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #000;">nerdyphotographer.in</span></span>
        </div>
        <h1 style="font-family: 'Archivo', 'Inter', 'Helvetica Neue', Arial, sans-serif; font-size: calc(34px * var(--print-scale, 1)); font-weight: 800; margin: 0 0 calc(8px * var(--print-scale, 1)); text-transform: uppercase; color: #000; letter-spacing: -0.025em; line-height: 1; flex: 0 0 auto;">${name}</h1>
        ${printModelTypeBadgesHtml(shoot, "margin: 0 0 calc(10px * var(--print-scale, 1));")}
        <div class="cc-main-row">
          <div class="cc-cover-panel">
            ${cover ? `<img src="${photoSrc(cover)}" alt="Lead photo" />` : ""}
          </div>
          ${side.length ? `<div class="cc-side-grid${side.length === 5 ? " grid-5" : ""}">${side.map(p => printGridCellHtml(p)).join("")}</div>` : ""}
        </div>
        ${statsHtml}
        ${creditsHtml}
        ${socialsHtml}
        ${PRINT_FOOTER_HTML}
      </div>
    `;
  }

  // Comp card export (Location 1): ONE A4 page — lead photo + 4 or 5 randomized side photos (content-aware of model details).
  function printCompCard(shootId, orientation = "auto") {
    const shoot = shootsNow().find((x) => x.id === shootId) || (window.currentCompCardShootObj);
    if (!shoot) return;
    // The button already hides itself when this is set, but printCompCard is
    // also reachable directly (magic download link, console) — the lock must
    // hold everywhere, not just in the UI that normally gates it.
    if (shoot.disableCompCardDownload) {
      toast("Comp card PDF download has been disabled for this model by the studio.");
      return;
    }

    // Every photo across every album tagged to this model — the same pool the
    // panel counted before it offered the box.
    const rawPhotos = compCardPdfPhotos(shoot);
    if (!rawPhotos.length) { toast("None of this model's photos are set to go on a comp card."); return; }

    // Freshly shuffle the whole pool every time the button is clicked — the
    // hero is random too (first of the shuffle), not pinned to the album
    // cover, so every export leads with a different shot of the model.
    const shuffled = shuffleArray([...rawPhotos]);

    // Hero + up to 5 side candidates (6 photos max on the card, keeping the
    // model highlighted); the aspect-aware layout pass keeps however many of
    // them tile the chosen orientation best.
    const photos = shuffled.slice(0, 6);
    printFromContainer(shoot, printCompCardPageHtml(shoot, photos), "CompCard", orientation);
  }

  // ---- Model Portfolio PDF: pose-picked, one to three pages, paid by UPI ----
  // Replaces the Composite Lookbook (a cover, a contents page and a page per
  // pose, sent through the print dialog). Clients want a one- or two-page PDF
  // to send casting directors and designers, and a phone's print dialog can't
  // save one. So every page is drawn onto a canvas and packed into a real PDF
  // file here: it looks the same in every browser and downloads straight to
  // the phone.
  //
  // Paying is on trust. With no server there is nothing to confirm a UPI
  // payment, so a client unlocks the download by entering the 12-digit
  // reference from their receipt, and every sale emails the studio that
  // number to check against the bank. The studio (admin) always exports free.

  function portfolioPoses() {
    return [
      { angle: "full-body", label: "Full Body" },
      { angle: "front", label: "Front" },
      { angle: "left-profile", label: "Left Profile" },
      { angle: "right-profile", label: "Right Profile" },
      { angle: "three-quarter", label: "Three-Quarter" },
      { angle: "back", label: "Back" },
      { angle: "close-up", label: "Close-Up" }
    ];
  }

  // A page holds one to six photographs, and the client says how many go on
  // each one. The first page gives up some of its room to the name, the
  // measurements and the contact details, so its six print smaller than six
  // on a page of nothing but photographs; one on a page means that photo
  // alone, as large as the paper allows. The cover is not counted — it has a
  // page of its own. Three pages of six is the most a portfolio can carry.
  const PORTFOLIO_MAX_PAGES = 3;
  const PORTFOLIO_PAGE_MAX = 6;
  const PORTFOLIO_PAGE_COUNTS = [1, 2, 3, 4, 5, 6];

  // Arrangements saved before v491 recorded a total and, from v490, how many
  // of it went on the first page; the rest divided evenly. This reproduces
  // that division, so reopening one draws exactly the PDF it drew then.
  function portfolioLegacySplit(total, pages, first) {
    const out = [];
    let left = total;
    for (let i = 0; i < pages; i++) {
      let n;
      if (i === 0 && pages > 1) {
        const fits = PORTFOLIO_PAGE_COUNTS.filter((x) => total - x >= pages - 1 && total - x <= PORTFOLIO_PAGE_MAX * (pages - 1));
        n = fits.includes(first) ? first : fits.length
          ? fits.reduce((a, b) => Math.abs(b - total / pages) < Math.abs(a - total / pages) ? b : a)
          : Math.floor(total / pages);
      } else {
        n = Math.ceil(left / (pages - i));
      }
      out.push(Math.max(0, n));
      left -= n;
    }
    return out;
  }

  // The photos each page of this PDF gets. `spec.perPage` is the client's own
  // answer; an older arrangement is converted. Either way it is trimmed to the
  // photos actually on the pages, so a short pick can never ask a page for a
  // photograph that isn't there, and a long one never silently drops the last.
  function portfolioSplitFor(spec, total) {
    const want = Array.isArray(spec.perPage) && spec.perPage.length
      ? spec.perPage.slice(0, spec.pages)
      : portfolioLegacySplit(total, spec.pages, spec.firstPage);
    const out = [];
    let left = total;
    want.forEach((n, i) => {
      // Every page after this one keeps at least one photograph.
      const take = Math.max(0, Math.min(n, left - (want.length - 1 - i)));
      out.push(take);
      left -= take;
    });
    if (left > 0 && out.length) out[out.length - 1] += left;
    return out;
  }

  // Reference numbers this browser has taken for portfolio PDFs: "sent" once
  // the studio has the sale email, "used" once a PDF was made with it. With
  // no server, the same number on another device can't be stopped; it shows
  // up as a second sale email carrying the same reference number.
  const PDF_UTRS_KEY = "wps_portfolio_pdf_utrs";
  function readPdfUtrs() {
    try {
      const all = JSON.parse(localStorage.getItem(PDF_UTRS_KEY) || "{}");
      return all && typeof all === "object" && !Array.isArray(all) ? all : {};
    } catch (e) {
      return {};
    }
  }
  // "used" is stored with the design it paid for ({ status, spec }), so a
  // buyer who reloads before saving can have that same PDF again (Sep 2026
  // audit, P2). An entry saved before that is the bare word.
  const utrStatus = (v) => (typeof v === "string" ? v : (v && v.status) || "");
  function markPdfUtr(utr, status, spec) {
    if (!utr) return;
    const all = readPdfUtrs();
    if (utrStatus(all[utr]) === "used") return;
    all[utr] = status === "used" && spec ? { status, spec } : status;
    // Twelve-digit keys keep the order they were added in; keep the newest 100.
    const keys = Object.keys(all);
    keys.slice(0, Math.max(0, keys.length - 100)).forEach((k) => delete all[k]);
    try { localStorage.setItem(PDF_UTRS_KEY, JSON.stringify(all)); } catch (e) { /* storage blocked or full */ }
  }

  // The studio's record of a sale. It can't prove the money arrived (only the
  // bank can), so it carries everything needed to check: the amount, the
  // client's UPI reference and the note their payment was sent with.
  async function sendPortfolioPdfSaleEmail(sale) {
    const to = (window.STUDIO_CONFIG && window.STUDIO_CONFIG.email) || "";
    if (!to) return false;
    try {
      const fd = new FormData();
      fd.append("_subject", `Portfolio PDF sale: ${sale.model} (₹${sale.price}, ${sale.ref})`);
      fd.append("_template", "box");
      fd.append("_replyto", sale.email);
      fd.append("Record Type", "PORTFOLIO PDF SALE: check this UPI payment reached your bank");
      fd.append("Model", sale.model);
      fd.append("Amount", `₹${sale.price}`);
      fd.append("UPI reference (UTR)", sale.utr);
      fd.append("Payment note", `Portfolio PDF ${sale.ref}`);
      fd.append("Paid to", sale.upiId);
      fd.append("Client email", sale.email);
      /* The buyer's receipt: FormSubmit answers the address in the "email"
         field with this text. Nothing reached the buyer before, so their only
         record of paying was their bank app (Sep 2026 audit, P15). */
      fd.append("email", sale.email);
      fd.append("_autoresponse", `Thank you. nerdyphotographer.in has your UPI reference ${sale.utr} for the ${sale.model} portfolio PDF (₹${sale.price}, note "Portfolio PDF ${sale.ref}"). The studio checks every reference against its bank; keep this email as your receipt. If anything looks wrong, reply to this email.`);
      fd.append("PDF", `${sale.pages} page${sale.pages > 1 ? "s" : ""}${sale.cover ? " + cover" : ""}: ${sale.poses}`);
      // Enough to make the exact same file again: the pose names alone could
      // not say which photographs, in what order, cropped how (P2).
      if (sale.layout) fd.append("Pages, photo by photo", sale.layout);
      if (sale.design) fd.append("Design (for the studio to rebuild it)", sale.design);
      fd.append("Page", location.href);
      // FormSubmit first here, for the buyer's receipt; Web3Forms as its
      // backup sends no receipt, and its email to the studio says so
      // (app.js sendStudioMail).
      const r = await window.sendStudioMail(to, fd);
      if (!r.ok) console.warn("Portfolio PDF sale email failed:", r.message);
      return r.ok;
    } catch (err) {
      console.warn("Portfolio PDF sale email error:", err);
      return false;
    }
  }

  // The QR library is only needed at the payment step, so it loads then
  // rather than weighing down every page of the site.
  let qrLibraryLoad = null;
  function loadQrLibrary() {
    if (typeof window.qrcode === "function") return Promise.resolve(window.qrcode);
    if (!qrLibraryLoad) {
      qrLibraryLoad = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "/vendor/qrcode.js";
        s.onload = () => (typeof window.qrcode === "function" ? resolve(window.qrcode) : reject(new Error("QR library loaded without qrcode()")));
        s.onerror = () => { qrLibraryLoad = null; reject(new Error("QR library failed to load")); };
        document.head.appendChild(s);
      });
    }
    return qrLibraryLoad;
  }

  async function drawUpiQr(canvas, text) {
    const makeQr = await loadQrLibrary();
    const qr = makeQr(0, "M");
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount(), quiet = 4;
    const scale = Math.max(4, Math.ceil(352 / (count + quiet * 2)));
    canvas.width = canvas.height = (count + quiet * 2) * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }

  // UPI's own link format: scanning it (or tapping it on a phone) opens the
  // payment with the amount and note already filled in.
  function portfolioUpiLink(upiId, price, ref) {
    const payee = (window.STUDIO_CONFIG && window.STUDIO_CONFIG.studioName) || "nerdyphotographer.in";
    return `upi://pay?pa=${upiId}&pn=${encodeURIComponent(payee)}&am=${price}.00&cu=INR&tn=${encodeURIComponent(`Portfolio PDF ${ref}`)}`;
  }

  /* ---- PDF page drawing (all measurements in millimetres on A4) ---- */
  const PDF_PAGE = { w: 210, h: 297, margin: 12, gap: 2.5 };
  /* How much air sits between the photographs, as a multiple of the page's own
     2.5mm gutter. The same four settings and the same ratios as the portfolio
     book, so the two builders answer the studio the same way. Absent means
     "medium", which is exactly what every portfolio made before this printed. */
  const PDF_GAP_SCALE = { none: 0, narrow: 0.45, medium: 1, wide: 1.9 };
  const PDF_GAP_LABEL = [["none", "None"], ["narrow", "Narrow"], ["medium", "Medium"], ["wide", "Wide"]];
  const pdfGap = (spec) => {
    const k = spec && spec.spacing;
    const f = Object.prototype.hasOwnProperty.call(PDF_GAP_SCALE, k) ? PDF_GAP_SCALE[k] : 1;
    return Math.round(PDF_PAGE.gap * f * 100) / 100;
  };
  const PDF_FOOTER_H = 8.5;
  /* Studio branding (v620, the owner: "I get an ability to turn on studio branding on portfolio card, i.e. if I want
     nerdyphotographer.in studio branding is not there"). It is the studio's name and mark in the header, the foot of
     every page (the credit, the booking link, one line on the studio) and the credit on a full-photo cover. A PDF
     leaves it out only when the studio said so for that PDF: a spec with no answer, and every visitor's, keeps it. The
     faint name across a watermarked preview is not branding, it is the lock on the free copy, and stays. */
  const pdfBranded = (spec) => !spec || spec.branding !== false;
  const pdfFooterH = (spec) => (pdfBranded(spec) ? PDF_FOOTER_H : 0);
  // A LITERAL stack, never a CSS variable: this string goes into ctx.font, and
  // canvas does not resolve var(). An unresolvable font makes the whole
  // declaration invalid, so the canvas silently keeps its default 10px sans and
  // every measured width is wrong — which is what overlapped the name and the
  // role on the cover, and truncated "HEIGHT" to "H…" (v466). It must stay in
  // step with --mono-font in styles.css by hand.
  const PDF_MONO = "'IBM Plex Mono', monospace";
  const PDF_SANS = "Inter, 'Helvetica Neue', Arial, sans-serif";
  const PDF_DISPLAY = "Archivo, Inter, 'Helvetica Neue', Arial, sans-serif";
  /* One line of the PDF as the studio has set it. The built-in style is the
     floor: the setting only replaces the parts it actually carries, so a role
     that has never been touched draws exactly as it always did.

     "auto" keeps the colour the drawing code worked out for itself — the cover
     puts these over a photograph, so a fixed colour there could be white on
     white. Choosing a real colour overrides that everywhere, except that near
     white never replaces the dark type of a page on paper (see below). */
  // How light a colour is, 0 (black) to 1 (white); null when it is not one this can read.
  function pdfLuma(color) {
    const m = String(color || "").trim().toLowerCase();
    let x, rgb;
    if ((x = m.match(/^#([0-9a-f]{3})$/))) rgb = x[1].split("").map((h) => parseInt(h + h, 16));
    else if ((x = m.match(/^#([0-9a-f]{6})/))) rgb = [0, 2, 4].map((i) => parseInt(x[1].slice(i, i + 2), 16));
    else if ((x = m.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/))) rgb = [+x[1], +x[2], +x[3]];
    else if (m === "white") rgb = [255, 255, 255];
    else if (m === "black") rgb = [0, 0, 0];
    else return null;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function pdfType(key, base) {
    const cfg = ((typeof getPortfolioPdfSettings === "function" ? getPortfolioPdfSettings() : {}).type || {})[key];
    if (!cfg) return base;
    const fams = window.PDF_TYPE_FAMILIES || {};
    const out = { ...base };
    if (fams[cfg.family]) out.family = fams[cfg.family].stack;
    if (cfg.weight) out.weight = cfg.weight;
    if (cfg.color && cfg.color !== "auto") {
      /* One colour is kept for each kind of type on every page, but the name is white on a full cover (over the
         photograph) and black on paper. A white choice must not turn type that is black on white paper into white on
         white: where the page's own colour is dark and the choice is near white, the page's colour stays. The same the
         other way round (Dec 2026): a black choice, made so the name shows on paper, must not turn the name that sits
         on the cover photograph (white by default) into black on a dark picture. */
      const chosen = pdfLuma(cfg.color), own = pdfLuma(base.color || "#000");
      const clash = chosen !== null && own !== null && ((chosen > 0.9 && own < 0.5) || (chosen < 0.2 && own > 0.8));
      out.color = clash ? (base.color || "#000") : cfg.color;
    }
    if (cfg.size) out.size = cfg.size;
    return out;
  }

  const PDF_LABEL = { weight: 600, size: 2.0, family: PDF_MONO, spacing: 0.35, upper: true, color: "#8a8782" };
  const PDF_VALUE = { weight: 600, size: 3.3, family: PDF_SANS, color: "#000" };
  const PDF_CELL_H = 6.6;
  const PDF_NOTE_H = 4.8;
  const PDF_BOOKING_NOTE = "To book this talent, contact the model or their representing agency through the channels above.";
  // The studio mark from the comp card header, in black for paper.
  const PDF_STUDIO_MARK = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200" fill="none"><circle cx="50" cy="52" r="39" stroke="#000" stroke-width="3" stroke-linecap="round"/><path d="M 26 22 C 26 22 28 32 37 40 C 45 44 48 40 50 38 C 52 40 55 44 63 40 C 72 32 74 22 74 22 C 74 22 70 34 50 44 C 30 34 26 22 26 22 Z" fill="#0e0e0e" stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="36" cy="48" r="13" stroke="#000" stroke-width="3"/><circle cx="64" cy="48" r="13" stroke="#000" stroke-width="3"/><path d="M 49 48 L 51 48" stroke="#000" stroke-width="3"/><path d="M 23 48 L 16 48 L 16 40" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M 77 48 L 84 48 L 84 40" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M 36 38 L 41 45 M 42.5 44 L 38 52 M 39 53 L 30 51 M 31 50 L 29 42 M 30 41 L 38 41" stroke="#000" stroke-width="2.2" stroke-linecap="round"/><path d="M 64 38 L 69 45 M 70.5 44 L 66 52 M 67 53 L 58 51 M 59 50 L 57 42 M 58 41 L 66 41" stroke="#000" stroke-width="2.2" stroke-linecap="round"/><polygon points="50,49 46,55 54,55" fill="#d24e1a"/><path d="M 20 58 C 24 72 35 78 50 86 C 65 78 76 72 80 58" stroke="#000" stroke-width="3" stroke-linecap="round"/><path d="M 27 68 C 32 78 40 82 50 90 C 60 82 68 78 73 68" stroke="#000" stroke-width="3" stroke-linecap="round"/></svg>');

  // A blank A4 canvas with millimetre drawing helpers. Sizes are converted to
  // pixels on every call instead of scaling the context, because some
  // browsers render small text badly under a scale transform.
  // `size` defaults to A4 portrait; the studio portfolio book also draws A4
  // landscape through here, with { w: 297, h: 210 }.
  /* The optional frame just inside the edge of every page. The stroke is
     centred on the path, so the inset is measured to the middle of the line
     and half of it sits either side — which is what keeps a thick border from
     creeping off the paper. */
  function drawPdfBorder(pages) {
    const b = ((typeof getPortfolioPdfSettings === "function" ? getPortfolioPdfSettings() : {}) || {}).border;
    if (!b || !b.on) return;
    for (const page of pages) {
      const { ctx, u } = page;
      ctx.save();
      /* A split cover runs its photograph off three edges of the sheet. The frame, drawn over that, cut a hairline
         through the picture and left a strip of photo outside it. The photograph sits over the paper, so the frame is
         kept to the paper: it stops where the photograph starts (Dec 2026). Pages with no such photograph have no
         `paperRight` and are framed all round, a full-bleed cover included, as before. */
      if (page.paperRight != null) {
        ctx.beginPath();
        ctx.rect(0, 0, u(page.paperRight), u(PDF_PAGE.h));
        ctx.clip();
      }
      ctx.strokeStyle = b.color;
      ctx.lineWidth = u(b.width);
      ctx.strokeRect(u(b.inset), u(b.inset), u(PDF_PAGE.w - b.inset * 2), u(PDF_PAGE.h - b.inset * 2));
      ctx.restore();
    }
  }

  function newPdfPage(dpi, size = PDF_PAGE) {
    const k = dpi / 25.4;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(size.w * k);
    canvas.height = Math.round(size.h * k);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "alphabetic";
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const u = (mm) => mm * k;
    const setFont = (style) => {
      ctx.font = `${style.weight || 400} ${u(style.size || 3)}px ${style.family || PDF_SANS}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = `${u(style.spacing || 0)}px`;
    };
    const cased = (str, style) => (style.upper ? String(str).toUpperCase() : String(str));
    const page = {
      canvas, ctx, u, links: [],
      // Every photo drawn and its frame in mm, so a tap on the preview can
      // tell which photo it landed on.
      photos: [],
      // An All equal grid with a short row records its split here ({ short, full }).
      equalRows: null,
      measure(str, style) {
        setFont(style);
        return ctx.measureText(cased(str, style)).width / k;
      },
      // Every line of type, in mm, for the PDF's invisible text layer (see
      // buildPortfolioPdf). Type drawn rotated or moved — the watermark —
      // is left out: it is not the page's words.
      texts: [],
      text(str, x, y, style) {
        setFont(style);
        ctx.fillStyle = style.color || "#000";
        ctx.textAlign = style.align || "left";
        const s = cased(str, style);
        ctx.fillText(s, u(x), u(y));
        const m = ctx.getTransform ? ctx.getTransform() : null;
        if (!m || (m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0)) {
          const w = ctx.measureText(s).width / k;
          const left = ctx.textAlign === "center" ? x - w / 2 : (ctx.textAlign === "right" || ctx.textAlign === "end") ? x - w : x;
          page.texts.push({ s, x: left, y, size: style.size || 3, w });
        }
      },
      // Shorten to a width, ending in an ellipsis.
      fit(str, maxW, style) {
        let s = String(str);
        if (page.measure(s, style) <= maxW) return s;
        while (s.length > 1 && page.measure(s + "…", style) > maxW) s = s.slice(0, -1);
        return s.trimEnd() + "…";
      },
      wrap(str, maxW, style) {
        const lines = [];
        let line = "";
        String(str).split(/\s+/).forEach((word) => {
          const next = line ? `${line} ${word}` : word;
          if (line && page.measure(next, style) > maxW) { lines.push(line); line = word; } else { line = next; }
        });
        if (line) lines.push(line);
        return lines;
      },
      rule(x1, y, x2) {
        ctx.strokeStyle = "#d9d6d0";
        ctx.lineWidth = Math.max(1, u(0.25));
        ctx.beginPath();
        ctx.moveTo(u(x1), u(y));
        ctx.lineTo(u(x2), u(y));
        ctx.stroke();
      },
      // A clickable area in the finished PDF (an Instagram handle, an email).
      link(x, y, w, h, url) {
        if (/^(https?:|mailto:|tel:)/i.test(String(url || ""))) page.links.push({ x, y, w, h, url: String(url) });
      }
    };
    return page;
  }

  // Where to anchor a crop, as fractions of the photo: the same point the
  // site's object-position uses, so the PDF crops the way the album does.
  // "center" is what publishing writes for a photo nobody positioned, so it
  // leans up a little: in a portrait crop the face is nearly always above
  // the middle.
  function photoFocus(p) {
    const clamp = (v) => Math.min(1, Math.max(0, v));
    if (typeof p.focalX === "number" && typeof p.focalY === "number") return { x: clamp(p.focalX / 100), y: clamp(p.focalY / 100) };
    const parts = String(p.objectPosition || "center").trim().toLowerCase().split(/\s+/);
    const pcts = parts.filter((t) => /%$/.test(t)).map((t) => parseFloat(t) / 100);
    if (pcts.length === 2 && pcts.every((v) => !isNaN(v))) return { x: clamp(pcts[0]), y: clamp(pcts[1]) };
    let x = 0.5, y = 0.35;
    parts.forEach((t) => {
      if (t === "left") x = 0; else if (t === "right") x = 1;
      else if (t === "top") y = 0; else if (t === "bottom") y = 1;
    });
    return { x, y };
  }

  /* How far a client zoomed a photo in Adjust photo: 1 just fills the frame.
     Below 1 the photograph no longer fills it and the paper shows around the
     edge — which is the only way to put a WHOLE photograph on the page. The
     frame is a fixed shape and most photographs are not that shape, so
     "filling it" always means cutting something off; at 1 the client could
     only ever choose WHICH part to lose, never to keep all of it.
     pdfFitZoom works out where a given photograph stops being cropped. */
  const PDF_MAX_ZOOM = 3;
  const PDF_MIN_ZOOM = 0.2;
  /* `fallback` is what a photograph does when the client has not said. On the
     pages that is now "show all of it" rather than "fill the frame": a
     portfolio is judged on the photographs, and filling a fixed frame always
     cuts something off — a head, a hand, the shoes on a full-length. A cover
     still fills, because Full, Framed and Split are explicit choices about a
     cover's shape. Studio's ask, Sep 2026. */
  const pdfZoom = (photo, fallback = 1) => {
    const z = Number(photo.pdfZoom);
    return Number.isFinite(z) && z > 0 ? Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, z)) : fallback;
  };
  // The zoom at which the whole of this photograph fits inside that frame —
  // the ratio between fitting it in and filling it. Always 1 or less, and
  // exactly 1 when the photograph is already the frame's shape.
  const pdfFitZoom = (iw, ih, w, h) => {
    if (!(iw > 0 && ih > 0 && w > 0 && h > 0)) return 1;
    return Math.min(1, Math.min(w / iw, h / ih) / Math.max(w / iw, h / ih));
  };

  function drawPdfPhoto(page, img, photo, x, y, w, h, frame = true, fitWhole = false) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const scale = Math.max(w / iw, h / ih) * pdfZoom(photo, fitWhole ? pdfFitZoom(iw, ih, w, h) : 1);
    const f = photoFocus(photo);
    /* Drawn whole and positioned, rather than cut out of the source: the two
       are identical while the photograph covers the frame, but only this one
       can also place a photograph SMALLER than its frame. Overflow is clipped
       so a zoomed photograph cannot bleed onto its neighbour. */
    const dw = iw * scale, dh = ih * scale;
    const dx = dw > w ? x - (dw - w) * f.x : x + (w - dw) / 2;
    const dy = dh > h ? y - (dh - h) * f.y : y + (h - dh) / 2;
    page.ctx.save();
    page.ctx.beginPath();
    page.ctx.rect(page.u(x), page.u(y), page.u(w), page.u(h));
    page.ctx.clip();
    // Paper behind a photograph that no longer reaches its own edges.
    if (dw < w - 0.01 || dh < h - 0.01) {
      page.ctx.fillStyle = "#ffffff";
      page.ctx.fillRect(page.u(x), page.u(y), page.u(w), page.u(h));
    }
    page.ctx.drawImage(img, page.u(dx), page.u(dy), page.u(dw), page.u(dh));
    page.ctx.restore();
    page.photos.push({ id: photo.id, x, y, w, h });
    // A hairline frame, so a photo shot on white seamless still has an edge
    // against the paper. A full-bleed cover has no paper around it.
    if (!frame) return;
    // Left off when the studio said so in Type & border (Sep 25 2026).
    const bs = ((typeof getPortfolioPdfSettings === "function" ? getPortfolioPdfSettings() : {}) || {}).border;
    if (bs && bs.photoLines === false) return;
    /* Round the photograph, not its cell. A page shows every photograph
       whole, so one that is not its cell's shape leaves paper beside it — and
       a hairline round the cell framed that paper as white bands, which read
       as an unfinished page (Sep 2026 audit, P6). */
    const vx = Math.max(x, dx), vy = Math.max(y, dy);
    const vw = Math.min(x + w, dx + dw) - vx, vh = Math.min(y + h, dy + dh) - vy;
    page.ctx.strokeStyle = "#e2e0dc";
    page.ctx.lineWidth = Math.max(1, page.u(0.2));
    page.ctx.strokeRect(page.u(vx), page.u(vy), page.u(vw), page.u(vh));
  }

  // How light a colour reads, 0 (black) to 255 (white).
  function pdfLuma(color) {
    const hex = String(color == null ? "" : color).trim().replace(/^#/, "");
    const six = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex.slice(0, 6);
    const n = /^[0-9a-f]{6}$/i.test(six) ? parseInt(six, 16) : 0x111111;
    return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  }

  // A photo with its pose named in a small tag in the corner, so a casting
  // director can see which angle is which at a glance. No label, no tag.
  //
  // The tag used to be white whatever colour the type was, and the photo tag
  // is one of the ten lines the studio can restyle in Type & Border. Its
  // published setting has been #ffffff — white type on an opaque white chip,
  // so every tag on every portfolio PDF was drawn correctly and could not be
  // read (found Sep 22 2026, reported as "tags didnt come"). The chip now
  // follows the type instead of ignoring it, which fixes the setting already
  // published without anyone reopening it, and holds for whatever colour the
  // studio picks next.
  // Where a pose label sits against its photograph, and how it lines up.
  // "in" is the original: over the picture at its foot. "below" and "above"
  // give the label a strip of paper of its own, taken out of the frame's
  // height so the grid is untouched and every photograph on the page still
  // stands the same height as the ones beside it.
  const PDF_TAG_PLACES = ["in", "below", "above"];
  const PDF_TAG_ALIGNS = ["left", "center", "right"];
  const PDF_TAG_H = 3.9;

  function drawPdfSlot(page, img, slot, x, y, w, h, place, align) {
    const where = PDF_TAG_PLACES.includes(place) ? place : "in";
    const how = PDF_TAG_ALIGNS.includes(align) ? align : "left";
    // The strip comes out of the frame, never out of the neighbouring cell.
    const strip = slot.label && where !== "in" ? PDF_TAG_H + 1.2 : 0;
    const photoY = where === "above" ? y + strip : y;
    // A photograph on a PAGE shows all of itself unless the client crops it.
    drawPdfPhoto(page, img, slot.photo, x, photoY, w, h - strip, true, true);
    if (!slot.label) return;
    // The colour here is a merge base, not a fallback: cleanPdfType always
    // hands pdfType a complete record, so this #111 has never once applied.
    const style = pdfType("photoTag", { weight: 700, size: 1.9, family: PDF_MONO, spacing: 0.25, upper: true, color: "#111" });
    const tw = page.measure(slot.label, style);
    const padX = where === "in" ? 1.4 : 0;
    const boxW = tw + padX * 2;
    // Over the picture the label keeps a margin off the edge; on paper it
    // lines up flush with the photograph above or below it.
    const inset = where === "in" ? 1.6 : 0;
    if (boxW > w - (where === "in" ? 3.2 : 0)) return;
    const tx = how === "right" ? x + w - inset - boxW
      : how === "center" ? x + (w - boxW) / 2
      : x + inset;
    const ty = where === "above" ? y
      : where === "below" ? y + h - PDF_TAG_H
      : photoY + (h - strip) - PDF_TAG_H - inset;
    // A chip goes under the label over a photograph, because anything may be
    // behind it. On paper it is only needed when the type is too pale to read
    // against the page — which is exactly the case that made every tag
    // invisible before v493, so it is worth keeping on both paths.
    /* The chip behind the words. "auto" keeps what it has always done — a
       pale or dark panel over a photograph, and on paper only when the type
       would be too faint to read, which is the case that made every tag
       invisible before v493. "none" leaves the words straight on the picture,
       asked for by the studio; anything else is a colour they chose. */
    const fill = String(style.fill || "auto").toLowerCase();
    const pale = pdfLuma(style.color);
    if (fill !== "none" && (where === "in" || pale > 200)) {
      page.ctx.fillStyle = fill === "auto"
        ? (pale > 140 ? "rgba(17,17,17,0.82)" : "rgba(255,255,255,0.9)")
        : fill;
      page.ctx.fillRect(page.u(tx), page.u(ty), page.u(boxW), page.u(PDF_TAG_H));
    }
    page.text(slot.label, tx + padX, ty + PDF_TAG_H / 2 + 0.68, style);
  }

  // "Model portfolio · Updated July 2026 · 2/3". A cover counts as page 1,
  // so the pages after it number from 2; pageNo 0 is the cover's own line.
  function pdfHeaderLabel(spec, pageNo) {
    const src = (spec.shoot.originalShoots && spec.shoot.originalShoots[0]) || spec.shoot;
    const d = new Date(src.date || "");
    const updated = isNaN(d) ? "" : ` · Updated ${d.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`;
    if (!pageNo) return `Model portfolio${updated}`;
    /* Numbered the way the builder names the sheets — Cover, Page 1, Page 2 —
       so the cover is not counted. The paper said "2/3" under a sheet the
       screen called "Page 1" (Sep 2026 audit, P10). */
    return `Model portfolio${updated}${spec.pages > 1 ? ` · Page ${pageNo} of ${spec.pages}` : ""}`;
  }

  function drawPdfHeader(page, mark, label, spec) {
    const { w, margin: M } = PDF_PAGE;
    const base = M + 3.4;
    page.text(label, M, base, pdfType("header", { ...PDF_LABEL, size: 2.3 }));
    if (!pdfBranded(spec)) { page.rule(M, M + 6, w - M); return M + 6; }
    const brand = "nerdyphotographer.in";
    const brandStyle = pdfType("brand", { weight: 700, size: 2.3, family: PDF_MONO, spacing: 0.3, upper: true, color: "#000", align: "right" });
    const bw = page.measure(brand, brandStyle);
    page.text(brand, w - M, base, brandStyle);
    if (mark) page.ctx.drawImage(mark, page.u(w - M - bw - 5.6), page.u(M + 0.35), page.u(4.4), page.u(4.4));
    page.link(w - M - bw - 5.8, M - 0.5, bw + 5.8, 5.5, "https://www.nerdyphotographer.in/");
    page.rule(M, M + 6, w - M);
    return M + 6;
  }

  // Where a line of this width starts, lined up to the left, centre or right of the page's margins.
  function pdfAlignedX(align, width) {
    const { w, margin: M } = PDF_PAGE;
    return align === "centre" ? (w - width) / 2 : align === "right" ? w - M - width : M;
  }

  /* The model's name on the pages after the cover. The cover always carries it; once it does, the studio may leave it off
     the pages (Dec 2026, the owner: "if cover page has the model name then for each page it should be optional"). With no
     cover, the first page is the only place the name is, so it stays. */
  const pdfNameOnPages = (spec) => !spec.cover || spec.nameOn !== false;

  // The model's name as large as the width allows; returns its baseline.
  function drawPdfName(page, name, top, maxSize, align = "left") {
    const width = PDF_PAGE.w - PDF_PAGE.margin * 2;
    const style = (size) => pdfType("name", { weight: 800, size, family: PDF_DISPLAY, spacing: -0.025 * size, upper: true, color: "#000" });
    let size = maxSize;
    while (size > 5 && page.measure(name, style(size)) > width) size -= 0.25;
    const shown = page.fit(name, width, style(size));
    page.text(shown, pdfAlignedX(align, page.measure(shown, style(size))), top + size * 0.74, style(size));
    return top + size * 0.74;
  }

  // The width the model-type badges take together, so a row of them can be centred or set to the right.
  function pdfBadgesWidth(page, shoot) {
    const types = modelTypesOf(shoot);
    if (!types.length) return 0;
    const style = pdfType("role", { weight: 600, size: 2.0, family: PDF_MONO, spacing: 0.3, upper: true });
    return types.reduce((sum, t) => sum + page.measure(modelTypeLabel(t), style) + 5.6, 0) + (types.length - 1) * 2;
  }

  function drawPdfBadges(page, shoot, top, tone = { text: "#333", stroke: "#cfccc6" }) {
    const types = modelTypesOf(shoot);
    if (!types.length) return top;
    const style = pdfType("role", { weight: 600, size: 2.0, family: PDF_MONO, spacing: 0.3, upper: true, color: tone.text });
    const { ctx, u } = page;
    const h = 4.6;
    let x = tone.x ?? (tone.align ? pdfAlignedX(tone.align, pdfBadgesWidth(page, shoot)) : PDF_PAGE.margin);
    types.forEach((t) => {
      const label = modelTypeLabel(t);
      const w = page.measure(label, style) + 5.6;
      ctx.strokeStyle = tone.stroke;
      ctx.lineWidth = Math.max(1, u(0.25));
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(u(x), u(top), u(w), u(h), u(h / 2)); else ctx.rect(u(x), u(top), u(w), u(h));
      ctx.stroke();
      page.text(label, x + 2.8, top + h / 2 + 0.72, style);
      x += w + 2;
    });
    return top + h;
  }

  /* Every measurement the model has, each with the album's answer (its one PDF switch for all of them). The studio may
     answer for one measurement on one PDF without touching the album (v620, the owner: "I can toggle on and off model
     stats while creating the portfolio"), the same way the contact details do (v587). A key names a KIND of measurement,
     never its value: it is what a saved portfolio stores, and that file is public. */
  function portfolioPdfStatChoices(shoot) {
    const on = shoot.showStatsOnModelPortfolio !== false;
    return [
      ["height", "Height", window.statText("height", shoot.height)], ["chest", chestLabelOf(shoot), window.statText("chest", shoot.chest)],
      ["waist", "Waist", window.statText("waist", shoot.waist)], ["hips", "Hips", window.statText("hips", shoot.hips)],
      ["shoes", "Shoes", window.statText("shoes", shoot.shoes)], ["hair", "Hair", shoot.modelHair], ["eyes", "Eyes", shoot.modelEyes], ["size", "T-shirt", shoot.modelSize]
    ].filter(([, , v]) => v && String(v).trim()).map(([key, label, v]) => ({ key, label, value: String(v).trim(), on }));
  }
  // This PDF's answer where it has one, the album's where it doesn't.
  const statChosen = (c, statsOn) => (statsOn && typeof statsOn[c.key] === "boolean" ? statsOn[c.key] : c.on);
  function portfolioPdfStatCells(shoot, extra) {
    const statsOn = extra && extra.statsOn;
    return portfolioPdfStatChoices(shoot).filter((c) => statChosen(c, statsOn)).map(({ label, value }) => ({ label, value }));
  }

  /* Every detail the contact line could carry for this model, each with the
     album's own answer (its PDF switch). The studio may answer differently for
     one PDF without touching the album (v587, the owner: "as admin i should
     have manual control of showing contact information of the model … i dont
     need to change 1 setting for whole album for 1 pdf"). A key names a kind
     of detail, never the detail: it is what a saved portfolio stores, and that
     file is public. */
  const MODEL_SWITCH = { instagram: "ModelInstagram", kavyar: "ModelKavyar", linkedin: "ModelLinkedin", behance: "ModelBehance", website: "ModelWebsite", email: "Email" };
  const AGENCY_SWITCH = { instagram: "AgencyInstagram", kavyar: "AgencyKavyar", linkedin: "AgencyLinkedin", behance: "AgencyBehance", website: "AgencyWebsite", email: "AgencyEmail" };
  function portfolioPdfContactChoices(shoot) {
    const out = [], seen = {};
    const keyFor = (base) => { seen[base] = (seen[base] || 0) + 1; return seen[base] > 1 ? `${base}-${seen[base]}` : base; };
    // An app.js older than this file has no unfiltered lists: the album's answer is all there is.
    (A.printModelLinks ? A.printModelLinks(shoot) : visibleModelLinks(shoot, "Pdf")).forEach((l) => out.push({
      key: keyFor(l.kind), label: SOCIAL_LABEL[l.kind] || "Link", value: socialPrintText(l), url: l.url,
      on: showRep(shoot, MODEL_SWITCH[l.kind] || "ModelWebsite", "Pdf")
    }));
    if (shoot.modelEmail && !out.some((c) => c.value === shoot.modelEmail)) {
      out.push({ key: keyFor("email"), label: "Email", value: shoot.modelEmail, url: `mailto:${shoot.modelEmail}`, on: showRep(shoot, "Email", "Pdf") });
    }
    if (shoot.agency) {
      out.push({ key: "agency", label: "Agency", value: shoot.agency, on: showRep(shoot, "Agency", "Pdf") });
      // The agency's links print only with its name, as they always have.
      (A.agencyLinksOf ? A.agencyLinksOf(shoot) : visibleAgencyLinks(shoot, "Pdf")).forEach((l) => out.push({
        key: keyFor(`agency-${l.kind}`), label: `Agency ${SOCIAL_LABEL[l.kind] || "link"}`, value: socialPrintText(l), url: l.url,
        on: showRep(shoot, AGENCY_SWITCH[l.kind] || "AgencyWebsite", "Pdf"), underAgency: true
      }));
    }
    return out;
  }
  // This PDF's answer where it has one, the album's where it doesn't.
  const contactChosen = (c, contactOn) => (contactOn && typeof contactOn[c.key] === "boolean" ? contactOn[c.key] : c.on);
  // The contact line: the details switched on for this PDF, plus the two
  // typed in for it alone. With no answers of its own, exactly the album's.
  function portfolioPdfContactCells(shoot, extra) {
    const all = portfolioPdfContactChoices(shoot);
    const agency = all.find((c) => c.key === "agency");
    const agencyOn = !!agency && contactChosen(agency, extra.contactOn);
    const cells = all.filter((c) => contactChosen(c, extra.contactOn) && (!c.underAgency || agencyOn))
      .map(({ label, value, url }) => (url ? { label, value, url } : { label, value }));
    if (extra.location) cells.push({ label: "Based in", value: extra.location });
    if (extra.phone) cells.push({ label: "Phone", value: extra.phone, url: `tel:${extra.phone.replace(/[^\d+]/g, "")}` });
    return cells;
  }

  // A small label over its value; returns the width used.
  /* A stat heading sits over its value. The cell is as wide as the wider of
     the two, so the narrower one has room to move: HEIGHT over 6 Ft can hang
     left, sit centred, or line up right. Measured before either is drawn,
     because neither can be placed until the cell's width is known. Separate
     from detailsAlign, which moves the whole row across the page. */
  function drawPdfCell(page, cell, x, top, maxW) {
    const lab = pdfType("statLabel", PDF_LABEL), val = pdfType("statValue", PDF_VALUE);
    const label = page.fit(cell.label, maxW, lab);
    const value = page.fit(cell.value, maxW, val);
    const lw = page.measure(label, lab), vw = page.measure(value, val);
    const w = Math.min(maxW, Math.max(lw, vw));
    const shift = (style, own) => {
      const a = String(style.align || "left").toLowerCase();
      if (a === "centre" || a === "center") return Math.max(0, (w - own) / 2);
      if (a === "right") return Math.max(0, w - own);
      return 0;
    };
    page.text(label, x + shift(lab, lw), top + 1.6, lab);
    page.text(value, x + shift(val, vw), top + 5.8, val);
    if (cell.url) page.link(x, top, w, PDF_CELL_H, cell.url);
    return w;
  }

  // Cells in wrapping rows across maxW; returns the height. With draw false
  // it only measures, so a page can reserve the room before placing photos.
  /* The stats and the contact details, flowed across the page and, when the
     studio asks, pushed to the middle or the right of it.

     Each row is measured whole before anything in it is placed, because a row
     cannot be centred until it knows its own width — the old version placed
     every cell as it met it, which can only ever build a left-hand edge. */
  function flowPdfCells(page, cells, x, top, maxW, draw, align = "left") {
    const gapX = 7, gapY = 2.6;
    const width = (cell) => Math.min(maxW, Math.max(
      page.measure(cell.label, pdfType("statLabel", PDF_LABEL)),
      page.measure(cell.value, pdfType("statValue", PDF_VALUE))));
    const rows = [];
    let row = [], used = 0;
    cells.forEach((cell) => {
      const w = width(cell);
      if (row.length && used + w > maxW) { rows.push({ row, used: used - gapX }); row = []; used = 0; }
      row.push({ cell, w });
      used += w + gapX;
    });
    if (row.length) rows.push({ row, used: used - gapX });
    let cy = top;
    rows.forEach(({ row: r, used: rowW }) => {
      const slack = Math.max(0, maxW - rowW);
      const shift = align === "centre" ? slack / 2 : align === "right" ? slack : 0;
      let cx = x + shift;
      r.forEach(({ cell, w }) => {
        if (draw) drawPdfCell(page, cell, cx, cy, x + maxW - cx);
        cx += w + gapX;
      });
      cy += PDF_CELL_H + gapY;
    });
    return rows.length ? cy - gapY - top : 0;
  }

  function drawPdfBookingNote(page, x, baseline, maxW) {
    const style = pdfType("note", { weight: 400, size: 2.1, family: PDF_SANS, color: "#8a8782" });
    page.wrap(PDF_BOOKING_NOTE, maxW, style).forEach((line, i) => page.text(line, x, baseline + i * 3.1, style));
  }

  // Branding: the credit, the booking link and one line on the studio. It
  // doubles as the studio's marketing, so every page carries it.
  function drawPdfFooter(page, spec) {
    if (!pdfBranded(spec)) return;
    const { w, h, margin: M } = PDF_PAGE;
    const top = h - M - PDF_FOOTER_H;
    page.rule(M, top, w - M);
    page.text("Photographed by nerdyphotographer.in  ·  @nerdyphotographer.in", M, top + 3.8, pdfType("brand", PDF_LABEL));
    const book = "Book a shoot  ·  nerdyphotographer.in/book";
    const bookStyle = pdfType("footer", { weight: 700, size: 2.2, family: PDF_MONO, spacing: 0.1, color: "#000", align: "right" });
    const bw = page.measure(book, bookStyle);
    page.text(book, w - M, top + 3.8, bookStyle);
    page.link(w - M - bw, top + 0.8, bw, 4, "https://www.nerdyphotographer.in/book");
    page.text("Fashion, fitness, lifestyle and sports photography, Noida. Comp cards, portfolio cards and frames are creative works produced under nerdyphotographer.in.", M, top + 7.6, pdfType("fine", { weight: 400, size: 1.9, family: PDF_SANS, color: "#9a9791" }));
  }

  // How strong the studio's name is drawn across a page. The preview a client
  // looks at before paying keeps it quiet (the louder one was "too loud",
  // v387); a watermarked file they take away carries it a shade darker,
  // because that copy leaves the site at full size.
  const PDF_MARK_ALPHA = { preview: 0.2, file: 0.3 };

  // Never on a PDF that was paid for, or on the studio's own clean copies.
  function drawPdfPreviewMark(page, alpha = PDF_MARK_ALPHA.preview) {
    const { ctx, u } = page;
    // The studio's name, faint enough to look past but on every photo.
    const mark = "nerdyphotographer.in";
    const style = { weight: 700, size: 6, family: PDF_DISPLAY, spacing: 0.3, color: `rgba(210, 78, 26, ${alpha})`, align: "center" };
    // Spaced by the name's own width, across the page's diagonal (364 mm).
    const step = page.measure(mark, style) + 24;
    const cols = Math.ceil(182 / step) + 1;
    ctx.save();
    ctx.translate(u(PDF_PAGE.w / 2), u(PDF_PAGE.h / 2));
    if (alpha < PDF_MARK_ALPHA.file) {
      // On screen: the calm, even pattern.
      ctx.rotate(-Math.PI / 6);
      for (let row = -7; row <= 7; row++) {
        for (let col = -cols; col <= cols; col++) page.text(mark, col * step + (row % 2 ? step / 2 : 0), row * 26, style);
      }
      ctx.restore();
      return;
    }
    /* In a file someone takes away, the mark is never the same twice. One
       colour at one strength in one grid could be subtracted back out almost
       exactly — the clean picture was rebuilt to within 0.76/255 (Sep 2026
       audit, P3). Each file now gets its own angle and offset, the rows sit
       closer, and every name varies in strength, colour (the accent, ink and
       paper) and place. */
    const rnd = () => (crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 : Math.random());
    ctx.rotate(-Math.PI / 6 + (rnd() - 0.5) * 0.35);
    const dx = rnd() * step, dy = rnd() * 18;
    const tones = [[210, 78, 26], [20, 20, 20], [250, 248, 244]];
    for (let row = -10; row <= 10; row++) {
      for (let col = -cols - 1; col <= cols + 1; col++) {
        const [r, g, b] = tones[Math.floor(rnd() * tones.length)];
        const a = alpha * (0.7 + rnd() * 0.6);
        page.text(mark, col * step + (row % 2 ? step / 2 : 0) + dx + (rnd() - 0.5) * 6, row * 18 + dy + (rnd() - 0.5) * 4,
          { ...style, size: style.size * (0.9 + rnd() * 0.25), color: `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})` });
      }
    }
    ctx.restore();
  }

  /* ---- Layout: where each photo sits, chosen to crop as little as possible ---- */
  const pdfAspect = (img) => ((img.naturalWidth || img.width) / (img.naturalHeight || img.height)) || 2 / 3;
  // How much of a photo a cell throws away: 0 when the shapes match.
  const pdfCropLoss = (cellAspect, photoAspect) => 1 - Math.min(cellAspect / photoAspect, photoAspect / cellAspect);

  // Every way to split photos, kept in order, into rows of at most maxPerRow.
  function pdfRowSplits(n, maxPerRow) {
    const out = [];
    for (let mask = 0; mask < (1 << Math.max(0, n - 1)); mask++) {
      const rows = [];
      let row = [0];
      for (let i = 1; i < n; i++) {
        if (mask & (1 << (i - 1))) { rows.push(row); row = [i]; } else row.push(i);
      }
      rows.push(row);
      if (rows.every((r) => r.length <= maxPerRow)) out.push(rows);
    }
    return out;
  }

  // Each row as tall as it must be for its photos to span width W uncropped.
  const pdfRowHeights = (rows, aspects, W, gap) => rows.map((r) => (W - (r.length - 1) * gap) / r.reduce((s, i) => s + aspects[i], 0));

  // Fill a W x H box exactly: take the row split whose natural height is
  // closest to H, then share the difference out as an even crop on every cell.
  function pdfFillRows(aspects, W, H, gap, maxPerRow) {
    if (!aspects.length || W <= gap * aspects.length || H <= 0) return null;
    let best = null;
    pdfRowSplits(aspects.length, maxPerRow).forEach((rows) => {
      const heights = pdfRowHeights(rows, aspects, W, gap);
      const stretch = (H - (rows.length - 1) * gap) / heights.reduce((s, x) => s + x, 0);
      if (!(stretch > 0)) return;
      const loss = pdfCropLoss(1 / stretch, 1);
      if (!best || loss < best.loss) best = { rows, heights, stretch, loss };
    });
    if (!best) return null;
    const cells = [];
    let y = 0;
    best.rows.forEach((r, ri) => {
      const rh = best.heights[ri] * best.stretch;
      let x = 0;
      r.forEach((i) => { const cw = best.heights[ri] * aspects[i]; cells[i] = { x, y, w: cw, h: rh }; x += cw + gap; });
      y += rh + gap;
    });
    return { cells, loss: best.loss };
  }

  // How much of a picture a frame of this shape throws away: 0 when they
  // match, towards 1 as they diverge.
  const pdfShapeLoss = (cell, photo) => 1 - Math.min(cell / photo, photo / cell);

  // Photos into rows of at most `cols` columns, in order, each taking as many
  // columns as its span. A photo that will not fit the row it is offered
  // starts the next one. `firstCols` narrows the opening row, which is how the
  // short row is moved to the top without disturbing the order.
  function pdfPackSpans(spans, cols, firstCols) {
    const rows = [];
    let row = [], used = 0, cap = firstCols || cols;
    spans.forEach((span, i) => {
      if (row.length && used + span > cap) { rows.push(row); row = []; used = 0; cap = cols; }
      row.push(i);
      used += span;
    });
    if (row.length) rows.push(row);
    return rows;
  }

  // Every photo the same size: the column count that gives the biggest cells
  // in W x H. Cells take the photos' typical shape (the median aspect), give
  // up to a tenth of a frame to fill more of the box, and a short row is
  // centred. Five portraits come out three on top and two below, or two on
  // top and three below with fewerOnTop: the client's choice. `rows` reports
  // the split when a row is short, so the builder knows to offer that choice.
  //
  // A landscape photograph among portraits used to be cropped to the portrait
  // shape, which cost it half its picture. It now takes TWO columns instead,
  // at the same height as everything else: the grid stays regular, the rows
  // stay level, and it keeps its shape (Sep 22 2026, at the studio's ask).
  // Nothing is special-cased as "landscape" — a photo spans two columns when
  // two columns would crop it less than one, so a page of landscapes, where
  // the median is already wide, spans nothing.
  function pdfEqualGrid(aspects, W, H, gap, fewerOnTop = false, forced = [], forceCols = 0) {
    const n = aspects.length;
    const sorted = [...aspects].sort((a, b) => a - b);
    const aspect = sorted[Math.floor((n - 1) / 2)] || 2 / 3;
    let best = null;
    /* Left alone, the grid takes the column count that makes the biggest
       cells, which for four portraits is always two and two. That is the best
       use of the paper and not always the page the studio wants: three across
       with one beneath is a different picture of the same four photographs,
       and there was no way to ask for it. A column count given here is
       obeyed; nothing else about the grid changes. */
    const from = forceCols ? Math.min(Math.max(1, forceCols), Math.min(n, 5)) : 1;
    const to = forceCols ? from : Math.min(n, 5);
    for (let cols = from; cols <= to; cols++) {
      // Which photos want two columns, judged against a first guess at the
      // cell, since the real one depends on how many rows the spans make.
      const guessW = (W - (cols - 1) * gap) / cols;
      const guessH = guessW / aspect;
      const spans = aspects.map((a, i) => {
        if (cols < 2) return 1;                       // nothing to span across
        if (forced[i] === 1 || forced[i] === 2) return forced[i];   // the client said so
        /* "Three across" means three PHOTOGRAPHS across. A landscape takes two
           columns of its own accord to keep its shape, which quietly turned a
           row of three into a row of two — ask for three and still get two and
           two. Asked for a column count, the grid stops volunteering; a
           photograph the client pressed Wide on themselves still spans, because
           that is their instruction and not the grid's guess. */
        if (forceCols) return 1;
        return pdfShapeLoss((guessW * 2 + gap) / guessH, a) < pdfShapeLoss(guessW / guessH, a) - 1e-6 ? 2 : 1;
      });
      // Short row at the top: the rows keep the sizes they would have had,
      // the opening one just takes the last row's share. Packing backwards
      // instead would reorder the photographs and, with a double-wide among
      // them, land them in a staircase.
      const forward = pdfPackSpans(spans, cols);
      const lastUnits = forward[forward.length - 1].reduce((s, i) => s + spans[i], 0);
      const packed = fewerOnTop && forward.length > 1 && lastUnits < cols
        ? pdfPackSpans(spans, cols, lastUnits)
        : forward;
      const rows = packed.length;
      const rowH = (H - (rows - 1) * gap) / rows;
      const w = Math.min(guessW, rowH * aspect * 1.12);
      const h = Math.min(rowH, (w / aspect) * 1.12);
      if (w > 0 && h > 0 && (!best || w * h > best.w * best.h + 1e-6)) best = { cols, rows, w, h, spans, packed };
    }
    const { cols, rows, w, h, spans, packed } = best;
    const gridW = cols * w + (cols - 1) * gap;
    const cells = [];
    packed.forEach((row, r) => {
      const units = row.reduce((s, i) => s + spans[i], 0);
      const rowW = units * w + (units - 1) * gap;
      let x = (gridW - rowW) / 2;
      row.forEach((i) => {
        const cw = spans[i] * w + (spans[i] - 1) * gap;
        cells[i] = { x, y: r * (h + gap), w: cw, h };
        x += cw + gap;
      });
    });
    // The short-row choice is offered in photographs, which is what the client
    // counts, not in columns — a row of two with one of them double-wide is
    // still two photographs.
    const counts = packed.map((r) => r.length);
    const full = Math.max(...counts), fewest = Math.min(...counts);
    return { cells, spans, width: gridW, height: rows * h + (rows - 1) * gap,
      rows: rows > 1 && fewest !== full ? { short: fewest, full } : null };
  }

  // How unevenly sized the supporting photos are: 0 when all match, towards 1
  // when one is a sliver beside another. Two tiny photos tucked into a corner
  // of an otherwise tidy page are what this keeps out.
  const pdfImbalance = (cells) => {
    if (cells.length < 2) return 0;
    const areas = cells.map((c) => c.w * c.h);
    return 1 - Math.min(...areas) / Math.max(...areas);
  };

  // One page: the lead photo large, the rest beside or beneath it. Tries both
  // arrangements at every lead size and block height, and keeps the one that
  // crops least. A shorter block costs a little, since it leaves paper blank,
  // but a clean shorter grid beats a tall one that slices faces.
  /* `where` says which edge the big photograph takes: "top", "bottom", "left",
     "right", or nothing at all, which leaves the page to judge from the
     photograph's own shape as it always has. The studio asked to be able to
     say — a portrait lead reads better down one side, a landscape across the
     top, and only they know which they meant. Sep 2026. */
  function pdfLeadLayout(leadAspect, aspects, W, maxH, gap, where) {
    let best = null;
    const wants = (kind) => !where || where === kind;
    const consider = (c) => {
      if (!c) return;
      // "Big photo" has to mean it. With only two photos the least-cropped answer
      // is two equal halves, which reads exactly like All equal.
      const biggest = Math.max(0, ...c.cells.map((x) => x.w * x.h));
      if (biggest && c.lead.w * c.lead.h < biggest * 1.8) c.score += 0.6;
      if (!best || c.score < best.score) best = c;
    };
    for (let H = maxH; H >= maxH * 0.55; H -= 2) {
      const unused = (1 - H / maxH) * 0.6;
      if (!aspects.length) {
        const w = Math.min(W, H * leadAspect);
        consider({ score: pdfCropLoss(w / H, leadAspect) + unused + (1 - w / W) * 0.3, height: H, lead: { x: (W - w) / 2, y: 0, w, h: H }, cells: [] });
        continue;
      }
      // The big photograph down the LEFT, the rest filling the column beside it.
      if (wants("left") || wants("right")) for (let f = 0.38; f <= 0.721; f += 0.02) {
        const lw = W * f;
        const side = pdfFillRows(aspects, W - lw - gap, H, gap, 2);
        if (!side) continue;
        const score = pdfCropLoss(lw / H, leadAspect) * 1.5 + side.loss + pdfImbalance(side.cells) * 0.8 + unused;
        if (wants("left")) consider({ score, height: H, lead: { x: 0, y: 0, w: lw, h: H }, cells: side.cells.map((c) => ({ ...c, x: c.x + lw + gap })) });
        // …or down the RIGHT, which is the same arrangement mirrored.
        if (wants("right")) consider({ score, height: H, lead: { x: W - lw, y: 0, w: lw, h: H }, cells: side.cells.map((c) => ({ ...c })) });
      }
      // Across the TOP, the rest in rows beneath — or the other way about.
      if (wants("top") || wants("bottom")) for (let f = 0.4; f <= 0.701; f += 0.02) {
        const lh = H * f;
        const below = pdfFillRows(aspects, W, H - lh - gap, gap, 4);
        if (!below) continue;
        const score = pdfCropLoss(W / lh, leadAspect) * 1.5 + below.loss + pdfImbalance(below.cells) * 0.8 + unused;
        if (wants("top")) consider({ score, height: H, lead: { x: 0, y: 0, w: W, h: lh }, cells: below.cells.map((c) => ({ ...c, y: c.y + lh + gap })) });
        if (wants("bottom")) consider({ score, height: H, lead: { x: 0, y: H - lh, w: W, h: lh }, cells: below.cells.map((c) => ({ ...c })) });
      }
    }
    return best;
  }

  /* ---- Page compositions ---- */
  // The header, name and model-type badges a first page opens with; returns
  // where the content below them starts.
  function drawPdfTitleBlock(page, spec, mark) {
    const align = spec.nameAlign || "left";
    const top = drawPdfHeader(page, mark, pdfHeaderLabel(spec, 1), spec) + 5;
    // Off the pages, the badges keep their place under the header and the name is simply not drawn.
    const nameBase = pdfNameOnPages(spec) ? drawPdfName(page, spec.name, top, 12, align) : top - 3;
    return drawPdfBadges(page, spec.shoot, nameBase + 3, { text: "#333", stroke: "#cfccc6", align }) + 5;
  }

  // Measurements between hairlines, then contact details and the booking
  // note. With draw false it only measures, so a page can reserve the room
  // before placing photos. Returns the height used.
  function pdfDetailsBlock(page, spec, top, draw) {
    const { w: PW, margin: M } = PDF_PAGE;
    const CW = PW - M * 2;
    const stats = portfolioPdfStatCells(spec.shoot, spec);
    /* A watermarked page — the free preview, the free PNGs, a studio sample — keeps the phone and email for the
       paid PDF, saying where they go (v582, the owner: "if I give number and email id with watermark then why
       will anyone pay me, won't they like to directly connect with them?"). The same width of row either way is
       not promised: a long email may wrap where "on your PDF" didn't. */
    const contact = portfolioPdfContactCells(spec.shoot, spec).map((c) => (spec.preview && (c.label === "Phone" || c.label === "Email") ? { label: c.label, value: "on your PDF" } : c));
    /* Two rows, two answers. The measurements and the ways to reach the model
       are different things saying different work — the studio wanted the
       stats centred over a centred page while the contact line stayed left,
       and one setting for both could not do it. `detailsAlign` is what older
       arrangements carry and stands in for either when it is all there is. */
    const fallback = spec.detailsAlign || "left";
    const statsAlign = spec.statsAlign || fallback;
    const contactAlign = spec.contactAlign || fallback;
    let y = top;
    if (stats.length) {
      if (draw) page.rule(M, y, PW - M);
      y += flowPdfCells(page, stats, M, y + 3, CW, draw, statsAlign) + 6;
      if (draw) page.rule(M, y, PW - M);
    }
    if (contact.length) {
      y += flowPdfCells(page, contact, M, y + 3, CW, draw, contactAlign) + 3 + PDF_NOTE_H;
      if (draw) drawPdfBookingNote(page, M, y - 1.2, CW);
    }
    return y - top;
  }

  function composeOnePagePdf(page, spec, imgs, mark) {
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const gap = pdfGap(spec);
    const CW = PW - M * 2;
    const y = drawPdfTitleBlock(page, spec, mark);
    const detailsH = pdfDetailsBlock(page, spec, 0, false);
    const photoMaxH = PH - M - pdfFooterH(spec) - 5 - (detailsH ? detailsH + 5 : 0) - y;
    if (spec.layout === "equal") {
      const all = [spec.lead, ...spec.others];
      const grid = pdfEqualGrid(imgs.map(pdfAspect), CW, photoMaxH, gap, spec.fewerOnTop, all.map((s) => s.wide || 0), spec.cols || 0);
      page.equalRows = grid.rows;
      // Which photographs ended up double-wide, so the builder can show it.
      page.wide = all.filter((s, i) => grid.spans[i] === 2).map((s) => s.photo.id);
      const gridTop = y + Math.max(0, (photoMaxH - grid.height) / 2);
      const x0 = M + (CW - grid.width) / 2;
      grid.cells.forEach((c, i) => drawPdfSlot(page, imgs[i], all[i], x0 + c.x, gridTop + c.y, c.w, c.h, spec.tagPlace, spec.tagAlign));
      pdfDetailsBlock(page, spec, gridTop + grid.height + 5, true);
      drawPdfFooter(page, spec);
      return;
    }
    const layout = pdfLeadLayout(pdfAspect(imgs[0]), imgs.slice(1).map(pdfAspect), CW, photoMaxH, gap, spec.bigAt);
    // A crop-free grid can come up shorter than the page allows. Share the
    // spare height above and below, rather than leaving a blank strip at the foot.
    const top = y + Math.max(0, (photoMaxH - layout.height) / 2);
    drawPdfSlot(page, imgs[0], spec.lead, M + layout.lead.x, top + layout.lead.y, layout.lead.w, layout.lead.h, spec.tagPlace, spec.tagAlign);
    layout.cells.forEach((c, i) => drawPdfSlot(page, imgs[i + 1], spec.others[i], M + c.x, top + c.y, c.w, c.h, spec.tagPlace, spec.tagAlign));
    pdfDetailsBlock(page, spec, top + layout.height + 5, true);
    drawPdfFooter(page, spec);
  }

  // The optional front cover: one photo across the whole sheet, with the
  // name over a dark fade at its foot so it reads on any background, white
  // seamless included. Contact details stay on the pages after it.
  function composeFrontCoverPdf(page, spec, img, mark) {
    if (spec.coverStyle === "framed") return composeFramedCoverPdf(page, spec, img, mark);
    if (spec.coverStyle === "split") return composeSplitCoverPdf(page, spec, img, mark, 0.5);
    if (spec.coverStyle === "split-wide") return composeSplitCoverPdf(page, spec, img, mark, 0.75);
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const CW = PW - M * 2;
    const { ctx, u } = page;
    drawPdfPhoto(page, img, spec.cover.photo, 0, 0, PW, PH, false);
    const fadeTop = PH * 0.5;
    const fade = ctx.createLinearGradient(0, u(fadeTop), 0, u(PH));
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(0.5, "rgba(0,0,0,0.42)");
    fade.addColorStop(1, "rgba(0,0,0,0.8)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, u(fadeTop), u(PW), u(PH - fadeTop));

    const white = "#fff", soft = "rgba(255,255,255,0.8)";
    const branded = pdfBranded(spec);
    if (branded) {
      const credit = "Photographed by nerdyphotographer.in";
      const creditStyle = pdfType("brand", { ...PDF_LABEL, size: 2.3, color: soft });
      page.text(credit, M, PH - M, creditStyle);
      page.link(M, PH - M - 3, page.measure(credit, creditStyle), 4, "https://www.nerdyphotographer.in/");
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(u(M), u(PH - M - 6), u(CW), Math.max(1, u(0.25)));
    }

    // Built upward from the credit line (or from the margin, without one): badges, the name, then its label.
    let baseline = PH - M - (branded ? 11 : 4);
    if (modelTypesOf(spec.shoot).length) {
      drawPdfBadges(page, spec.shoot, baseline - 4.6, { text: white, stroke: "rgba(255,255,255,0.7)" });
      baseline -= 8.6;
    }
    const nameStyle = (size) => pdfType("name", { weight: 800, size, family: PDF_DISPLAY, spacing: -0.025 * size, upper: true, color: white });
    let size = 17;
    while (size > 6 && page.measure(spec.name, nameStyle(size)) > CW) size -= 0.25;
    page.text(page.fit(spec.name, CW, nameStyle(size)), M, baseline, nameStyle(size));
    page.text(pdfHeaderLabel(spec, 0), M, baseline - size * 0.74 - 4, pdfType("header", { ...PDF_LABEL, size: 2.5, color: soft }));
  }

  // Cover, framed: the photo on white with the name centred beneath it, in
  // the same quiet style as the pages after it. Prints cleanly, and a photo
  // on white seamless keeps its edge.
  function composeFramedCoverPdf(page, spec, img, mark) {
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const CW = PW - M * 2;
    const top = drawPdfHeader(page, mark, pdfHeaderLabel(spec, 0), spec) + 7;
    drawPdfFooter(page, spec);
    const footerTop = PH - M - pdfFooterH(spec);
    const nameStyle = (size) => pdfType("name", { weight: 800, size, family: PDF_DISPLAY, spacing: -0.025 * size, upper: true, color: "#000", align: "center" });
    let size = 20;
    while (size > 6 && page.measure(spec.name, nameStyle(size)) > CW) size -= 0.25;
    const types = modelTypesOf(spec.shoot);
    const badgesTop = footerTop - 8 - 4.6;
    const nameBase = types.length ? badgesTop - 4.5 : footerTop - 8;
    const room = nameBase - size * 0.74 - 8 - top;
    const aspect = pdfAspect(img);
    const w = Math.min(CW, room * aspect * 1.1);
    const h = Math.min(room, (w / aspect) * 1.1);
    drawPdfPhoto(page, img, spec.cover.photo, M + (CW - w) / 2, top, w, h);
    page.text(page.fit(spec.name, CW, nameStyle(size)), PW / 2, nameBase, nameStyle(size));
    if (types.length) {
      const pill = pdfType("role", { weight: 600, size: 2.0, family: PDF_MONO, spacing: 0.3, upper: true });
      const total = types.reduce((sum, t) => sum + page.measure(modelTypeLabel(t), pill) + 5.6, 0) + (types.length - 1) * 2;
      drawPdfBadges(page, spec.shoot, badgesTop, { text: "#333", stroke: "#cfccc6", x: (PW - total) / 2 });
    }
  }

  // Cover, split: the photo runs down the right of the page edge to edge,
  // over half or three quarters of its width (the client's choice); the name,
  // stacked large, and the model's measurements sit on white beside it.
  function composeSplitCoverPdf(page, spec, img, mark, photoShare) {
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const photoX = PW * (1 - photoShare);
    drawPdfPhoto(page, img, spec.cover.photo, photoX, 0, PW - photoX, PH, false);
    page.paperRight = photoX;   // where the page frame stops: see drawPdfBorder
    // A hairline where photo meets paper, for photos shot on white.
    page.ctx.fillStyle = "#e2e0dc";
    page.ctx.fillRect(page.u(photoX), 0, Math.max(1, page.u(0.25)), page.u(PH));
    const x = M, colW = photoX - M - 8;
    const label = pdfType("statLabel", { ...PDF_LABEL, size: 2.3 });
    // One piece per line, wrapped again when the column is narrow (the ¾ split).
    pdfHeaderLabel(spec, 0).split(" · ")
      .flatMap((part) => page.measure(part, label) <= colW ? [part]
        // Break after "Updated" so the month and year stay together.
        : part.startsWith("Updated ") ? ["Updated", part.slice(8)] : page.wrap(part, colW, label))
      .forEach((line, i) => page.text(line, x, M + 3.4 + i * 3.6, label));

    const words = String(spec.name).split(/\s+/).filter(Boolean);
    const nameStyle = (size) => pdfType("name", { weight: 800, size, family: PDF_DISPLAY, spacing: -0.025 * size, upper: true, color: "#000" });
    let size = 17;
    while (size > 6 && Math.max(...words.map((wd) => page.measure(wd, nameStyle(size)))) > colW) size -= 0.25;
    let y = M + 28 + size * 0.74;
    words.forEach((wd, i) => page.text(wd, x, y + i * size * 0.92, nameStyle(size)));
    y += (words.length - 1) * size * 0.92 + 7;

    // Model types one to a line, so a long pair still fits the column.
    const pill = pdfType("role", { weight: 600, size: 2.0, family: PDF_MONO, spacing: 0.3, upper: true, color: "#333" });
    modelTypesOf(spec.shoot).forEach((t) => {
      const text = modelTypeLabel(t);
      const w = page.measure(text, pill) + 5.6;
      page.ctx.strokeStyle = "#cfccc6";
      page.ctx.lineWidth = Math.max(1, page.u(0.25));
      page.ctx.beginPath();
      if (page.ctx.roundRect) page.ctx.roundRect(page.u(x), page.u(y), page.u(w), page.u(4.6), page.u(2.3)); else page.ctx.rect(page.u(x), page.u(y), page.u(w), page.u(4.6));
      page.ctx.stroke();
      page.text(text, x + 2.8, y + 3.02, pill);
      y += 6.6;
    });

    // Measurements sitting on the studio line at the foot: two to a row, or
    // one when the column is too narrow to hold "Dark Brown" beside "38-40".
    const brandBase = PH - M;
    const stats = portfolioPdfStatCells(spec.shoot, spec);
    const perRow = colW >= 50 ? 2 : 1;
    const cellW = (colW - (perRow - 1) * 4) / perRow;
    const branded = pdfBranded(spec);
    const statsTop = brandBase - (branded ? 10 : 4) - Math.ceil(stats.length / perRow) * (PDF_CELL_H + 3.2);
    stats.forEach((cell, i) => drawPdfCell(page, cell, x + (i % perRow) * (cellW + 4), statsTop + Math.floor(i / perRow) * (PDF_CELL_H + 3.2), cellW));
    if (!branded) return;
    page.rule(x, brandBase - 6, x + colW);
    if (mark) page.ctx.drawImage(mark, page.u(x), page.u(brandBase - 3.7), page.u(4.2), page.u(4.2));
    // The studio name shrinks, never overflows, when the column is narrow.
    const brandStyle = (size) => pdfType("brand", { weight: 700, size, family: PDF_MONO, spacing: (0.3 * size) / 2.2, upper: true, color: "#000" });
    let brandSize = 2.2;
    while (brandSize > 1.4 && page.measure("nerdyphotographer.in", brandStyle(brandSize)) > colW - 5.8) brandSize -= 0.1;
    page.text("nerdyphotographer.in", x + 5.8, brandBase, brandStyle(brandSize));
    page.link(x, brandBase - 4.5, colW, 5.5, "https://www.nerdyphotographer.in/");
  }

  // Page one of two: the lead photo as large as the page allows, with every
  // detail beneath it, like the front of a comp card.
  function composeLeadPagePdf(page, spec, img, mark) {
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const CW = PW - M * 2;
    const y = drawPdfTitleBlock(page, spec, mark);
    const detailsH = pdfDetailsBlock(page, spec, 0, false);
    const roomH = PH - M - pdfFooterH(spec) - 5 - (detailsH ? detailsH + 5 : 0) - y;
    // As large as the room allows. The photo may give up a tenth of its frame
    // to fill more of the page: a portrait off its sides, a landscape off its
    // top and bottom.
    const aspect = pdfAspect(img);
    const lw = Math.min(CW, roomH * aspect * 1.1);
    const lh = Math.min(roomH, (lw / aspect) * 1.1);
    // Same for a lead photo that can't fill the room (a wide one, say).
    const top = y + Math.max(0, (roomH - lh) / 2);
    drawPdfSlot(page, img, spec.lead, M + (CW - lw) / 2, top, lw, lh, spec.tagPlace, spec.tagAlign);
    pdfDetailsBlock(page, spec, top + lh + 5, true);
    drawPdfFooter(page, spec);
  }

  // A page of nothing but poses: page two, and page three when there is one.
  function composePosesPdf(page, spec, imgs, mark, pageNo = 2) {
    const { w: PW, h: PH, margin: M } = PDF_PAGE;
    const gap = pdfGap(spec);
    const CW = PW - M * 2;
    let y = drawPdfHeader(page, mark, pdfHeaderLabel(spec, pageNo), spec) + 4.5;
    const nameStyle = pdfType("name", { weight: 800, size: 6, family: PDF_DISPLAY, spacing: -0.12, upper: true, color: "#000" });
    // The name and the word "Poses" are one line; it lines up as the name does, and the word stands alone where the name is off.
    const name = pdfNameOnPages(spec) ? page.fit(spec.name, CW - 30, nameStyle) : "";
    const nameW = name ? page.measure(name, nameStyle) + 3 : 0;
    const lineX = pdfAlignedX(spec.nameAlign || "left", nameW + page.measure("Poses", PDF_LABEL));
    if (name) page.text(name, lineX, y + 4.4, nameStyle);
    page.text("Poses", lineX + nameW, y + 4.4, PDF_LABEL);
    y += 9;
    const gridH = PH - M - pdfFooterH(spec) - 5 - y;
    if (spec.layout !== "equal") {
      // One big photo, on this page too: the first photo the client put on it
      // is the big one, the rest sit beside or beneath it.
      page.equalRows = null;
      const layout = pdfLeadLayout(pdfAspect(imgs[0]), imgs.slice(1).map(pdfAspect), CW, gridH, gap, spec.bigAt);
      const top = y + Math.max(0, (gridH - layout.height) / 2);
      drawPdfSlot(page, imgs[0], spec.others[0], M + layout.lead.x, top + layout.lead.y, layout.lead.w, layout.lead.h, spec.tagPlace, spec.tagAlign);
      layout.cells.forEach((c, i) => drawPdfSlot(page, imgs[i + 1], spec.others[i + 1], M + c.x, top + c.y, c.w, c.h, spec.tagPlace, spec.tagAlign));
      drawPdfFooter(page, spec);
      return;
    }
    const grid = pdfEqualGrid(imgs.map(pdfAspect), CW, gridH, gap, spec.fewerOnTop, spec.others.map((s) => s.wide || 0), spec.cols || 0);
    page.equalRows = grid.rows || null;
    page.wide = spec.others.filter((s, i) => grid.spans[i] === 2).map((s) => s.photo.id);
    const x0 = M + (CW - grid.width) / 2;
    grid.cells.forEach((c, i) => drawPdfSlot(page, imgs[i], spec.others[i], x0 + c.x, y + c.y, c.w, c.h, spec.tagPlace, spec.tagAlign));
    drawPdfFooter(page, spec);
  }

  function loadImageOnce(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Couldn't load ${src.startsWith("data:") ? "an embedded image" : src}`));
      img.src = src;
    });
  }

  function loadPdfImage(src, cache) {
    if (!cache.has(src)) {
      // A photo asked for moments after upload, before GitHub Pages had
      // deployed it, comes back 404, and the site's max-age=14400 can keep
      // that answer for hours: every later load of the address fails without
      // asking the server. That is how one of Devesh Baisoya's photos broke
      // the studio's PDF (2026-09-14) while loading fine everywhere else. So a
      // failed photo is asked for again at an address no cache has seen, and
      // the plain address is refetched to heal it for the rest of the site.
      const load = loadImageOnce(src).catch((err) => {
        if (src.startsWith("data:")) throw err;
        fetch(src, { cache: "reload" }).catch(() => {});
        return loadImageOnce(`${src}${src.includes("?") ? "&" : "?"}fresh=${Date.now()}`);
      });
      // A failed load mustn't stay cached, or retrying could never work.
      load.catch(() => cache.delete(src));
      cache.set(src, load);
    }
    return cache.get(src);
  }

  // Canvas text draws in whatever font is loaded at that instant, so wait for
  // the site's fonts (and the glyphs this model's name needs) first.
  function ensurePdfFonts(spec) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const sample = `${spec.name} ${spec.location || ""} ${spec.phone || ""} ABCXYZ abcxyz 0123456789 @·…`;
    return Promise.all(["800 32px Archivo", "600 16px Inter", "400 16px Inter", "600 16px 'IBM Plex Mono'", "700 16px 'IBM Plex Mono'"]
      .map((f) => document.fonts.load(f, sample).catch(() => null)));
  }

  async function renderPortfolioPdfPages(spec, { dpi, watermark, markAlpha, cache }) {
    if (watermark) spec = { ...spec, preview: true };   // the phone and email wait for the paid PDF
    const slots = [spec.lead, ...spec.others];
    // The preview is small, so it draws from the 960px copies when they exist.
    const srcFor = (photo) => photoSrc(dpi < 100 && photo.medium ? { url: photo.medium } : photo);
    // If a full-size photo still won't load, the 960px copy the preview drew
    // from makes that photo a little softer, rather than failing the PDF.
    const loadPhoto = (photo) => loadPdfImage(srcFor(photo), cache).catch((err) => {
      const fallback = photo.medium ? photoSrc({ url: photo.medium }) : "";
      if (!fallback || fallback === srcFor(photo)) throw err;
      console.warn("Portfolio PDF: using the 960px copy,", err.message);
      return loadPdfImage(fallback, cache);
    });
    const [imgs, mark, coverImg] = await Promise.all([
      Promise.all(slots.map((s) => loadPhoto(s.photo))),
      loadPdfImage(PDF_STUDIO_MARK, cache).catch(() => null),
      spec.cover ? loadPhoto(spec.cover.photo) : null,
      ensurePdfFonts(spec)
    ]);
    const pages = [];
    const addPage = () => { const p = newPdfPage(dpi); pages.push(p); return p; };
    if (spec.cover) composeFrontCoverPdf(addPage(), spec, coverImg, mark);
    // The photos divide between the pages, the first taking however many the
    // client chose; it also carries the name, the measurements and the
    // contact details, so it holds fewer. Every page is then drawn in the
    // same shape — All the same size, or one big photo on each page.
    let at = 0;
    portfolioSplitFor(spec, slots.length).forEach((n, i) => {
      const whole = slots.slice(at, at + n);
      const partImgs = imgs.slice(at, at + n);
      at += n;
      if (!whole.length) return;
      /* A page shows pose tags only when every photograph ON THAT PAGE has
         one. Tags under some pictures and not the ones beside them reads as a
         mistake, which is why the studio asked for all-or-nothing in the first
         place (v386) — but they asked for it again per page, because that is
         the unit anybody looks at. Across the whole PDF it meant a model with
         seventeen tagged photographs and one untagged lost all seventeen. */
      // Each page carries its own switch, because the studio asked for the
      // tags "for each page" — one page of a portfolio can want naming and
      // the next can want the photographs to speak for themselves.
      const wanted = Array.isArray(spec.tags) ? spec.tags[i] !== false : spec.tags !== false;
      const bare = wanted ? whole.filter((s) => !s.label).length : 0;
      const part = !wanted || bare ? whole.map((s) => ({ ...s, label: "" })) : whole;
      const page = addPage();
      // Recorded on the page that was drawn, never recomputed beside it, so
      // what the builder says about this page cannot disagree with what
      // printed on it. Same reason page.wide is read back rather than derived.
      page.tagsBare = bare;
      page.tagsShown = !bare && whole.some((s) => s.label);
      // A page down to its single photo is that photo as large as it will go.
      const cols = Array.isArray(spec.cols) ? (spec.cols[i] || 0) : 0;
      // This page's own answer, falling back to the PDF's when it has none.
      const layout = (Array.isArray(spec.layouts) ? spec.layouts[i] : null) || spec.layout;
      const bigAt = Array.isArray(spec.bigAt) ? (spec.bigAt[i] || "") : "";
      if (i === 0 && n === 1 && layout !== "equal") composeLeadPagePdf(page, { ...spec, layout }, partImgs[0], mark);
      else if (i === 0) composeOnePagePdf(page, { ...spec, layout, bigAt, cols, lead: part[0], others: part.slice(1) }, partImgs, mark);
      else composePosesPdf(page, { ...spec, layout, bigAt, cols, others: part }, partImgs, mark, i + 1);
    });
    if (watermark) pages.forEach((p) => drawPdfPreviewMark(p, markAlpha));
    // Drawn last so it sits over a full-bleed photograph rather than under it.
    drawPdfBorder(pages);
    return pages;
  }

  function pdfCanvasJpeg(canvas, quality) {
    return new Promise((resolve, reject) => canvas.toBlob((blob) => {
      if (!blob) { reject(new Error("A page could not be encoded")); return; }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
    }, "image/jpeg", quality));
  }

  /* The print size an image says it has: its dots per inch, written into
     the file. Without it a free page opened in a print dialog at a size the
     program guessed (Sep 2026 audit, P13). JPEG carries it in the JFIF
     header the browser writes; PNG in a pHYs chunk, added after IHDR. */
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (bytes) => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function withDpi(bytes, dpi) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!(dpi > 0)) return b;
    // JPEG: FF D8, then APP0 "JFIF\0" — units at 13, X/Y density at 14-17.
    if (b[0] === 0xff && b[1] === 0xd8 && b[6] === 0x4a && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46) {
      const out = b.slice();
      out[13] = 1; out[14] = dpi >> 8; out[15] = dpi & 0xff; out[16] = dpi >> 8; out[17] = dpi & 0xff;
      return out;
    }
    // PNG: signature (8) + IHDR chunk (25) — the pHYs chunk goes right after.
    if (b[0] === 0x89 && b[1] === 0x50 && b[12] === 0x49 && b[13] === 0x48) {
      const ppm = Math.round(dpi / 0.0254);
      const chunk = new Uint8Array(21);
      const dv = new DataView(chunk.buffer);
      dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4);
      dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
      dv.setUint32(17, crc32(chunk.subarray(4, 17)));
      const out = new Uint8Array(b.length + 21);
      out.set(b.subarray(0, 33)); out.set(chunk, 33); out.set(b.subarray(33), 54);
      return out;
    }
    return b;
  }

  // Lossless, for the studio's own use (see offerImages): type and hairlines
  // stay crisp where JPEG would smear them.
  function pdfCanvasPng(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob((blob) => {
      if (blob) resolve(blob); else reject(new Error("A page could not be encoded"));
    }, "image/png"));
  }

  // A minimal PDF: one full-page JPEG per A4 page, plus link areas over the
  // printed handles and addresses so they can be tapped. JPEG goes into a PDF
  // as-is (DCTDecode), so no PDF library is needed.
  // `who` names the file's author and creator; the model portfolio and a
  // studio book leave it out and are the studio's. A book made for a brand,
  // a client or a talent passes theirs (and "" for the creator when its
  // contract forbids any credit to the studio).
  async function buildPortfolioPdf(pages, title, who) {
    const enc = new TextEncoder();
    const jpegs = [];
    // A page may arrive already encoded ({ jpeg, width, height, links }) with
    // its canvas released: a 20-page book held as canvases is ~170 MB, which a
    // phone refuses. The model portfolio still passes canvases.
    const dims = (p) => ({ width: p.canvas ? p.canvas.width : p.width, height: p.canvas ? p.canvas.height : p.height });
    for (const p of pages) jpegs.push(p.jpeg || await pdfCanvasJpeg(p.canvas, 0.9));
    const PT = 72 / 25.4;
    // Each page is sized from its own canvas, so a book can mix portrait and
    // landscape; an A4 portrait canvas comes out at exactly 595.28 x 841.89.
    // A page drawn for another paper size says its printed size in points.
    const pageBox = (p) => (p.pt && p.pt.w > 0 && p.pt.h > 0) ? { w: Math.round(p.pt.w * 100) / 100, h: Math.round(p.pt.h * 100) / 100 } : dims(p).width > dims(p).height ? { w: 841.89, h: 595.28 } : { w: 595.28, h: 841.89 };
    const chunks = [];
    const offsets = [];
    let length = 0;
    const write = (part) => { const bytes = typeof part === "string" ? enc.encode(part) : part; chunks.push(bytes); length += bytes.length; };
    const num = (n) => String(Math.round(n * 100) / 100);
    const literal = (s) => `(${String(s).replace(/[\\()]/g, (c) => `\\${c}`)})`;
    // Titles may hold any script, so they go in as UTF-16 with a byte-order mark.
    const unicodeText = (s) => `<FEFF${Array.from(String(s)).map((ch) => {
      const c = ch.codePointAt(0);
      if (c <= 0xffff) return c.toString(16).padStart(4, "0");
      const v = c - 0x10000;
      return (0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16);
    }).join("").toUpperCase()}>`;

    let nextId = 3;
    const ids = pages.map((p) => ({ page: nextId++, content: nextId++, image: nextId++, annots: p.links.map(() => nextId++) }));
    const infoId = nextId++;
    const begin = (id) => { offsets[id] = length; write(`${id} 0 obj\n`); };
    const end = () => write("\nendobj\n");

    write("%PDF-1.4\n");
    write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    begin(1); write("<< /Type /Catalog /Pages 2 0 R >>"); end();
    begin(2); write(`<< /Type /Pages /Kids [${ids.map((x) => `${x.page} 0 R`).join(" ")}] /Count ${pages.length} >>`); end();
    pages.forEach((p, i) => {
      const id = ids[i], jpeg = jpegs[i];
      const { w: PT_W, h: PT_H } = pageBox(p);
      begin(id.page);
      write(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PT_W} ${PT_H}] /Resources << /XObject << /Im0 ${id.image} 0 R >> /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> >> >> /Contents ${id.content} 0 R${id.annots.length ? ` /Annots [${id.annots.map((a) => `${a} 0 R`).join(" ")}]` : ""} >>`);
      end();
      /* The words on the page, as text a reader can select and search, drawn
         invisibly (render mode 3) exactly over their picture. The page was
         only a photograph of itself: the model's name, stats and handle could
         not be copied or found (Sep 2026 audit, P13). Standard Helvetica in
         WinAnsi, so it needs no embedded font; a character outside Latin-1
         is left out of the layer, never drawn wrong. Each run is stretched
         to the width it has on the page, so a selection lines up. */
      const layer = (p.texts || []).map((tx) => {
        const s = Array.from(String(tx.s)).map((ch) => ch === "–" || ch === "—" ? "-" : ch === "’" || ch === "‘" ? "'" : ch === "“" || ch === "”" ? '"' : ch === "·" ? "\xb7" : ch).join("").replace(/[^\x20-\x7e\xa0-\xff]/g, "");
        if (!s.trim()) return "";
        const size = tx.size * PT, x = tx.x * PT, y = PT_H - tx.y * PT;
        const natural = s.length * size * 0.5 || 1;
        const hz = tx.w > 0 ? Math.max(20, Math.min(400, (tx.w * PT) / natural * 100)) : 100;
        const str = "(" + Array.from(s).map((ch) => { const c = ch.charCodeAt(0); return ch === "(" || ch === ")" || ch === "\\" ? "\\" + ch : c > 126 ? "\\" + c.toString(8).padStart(3, "0") : ch; }).join("") + ")";
        return `BT /F1 ${num(size)} Tf ${num(hz)} Tz 3 Tr 1 0 0 1 ${num(x)} ${num(y)} Tm ${str} Tj ET\n`;
      }).join("");
      const content = `q\n${PT_W} 0 0 ${PT_H} 0 0 cm\n/Im0 Do\nQ\n${layer}`;
      begin(id.content); write(`<< /Length ${content.length} >>\nstream\n${content}endstream`); end();
      begin(id.image);
      write(`<< /Type /XObject /Subtype /Image /Width ${dims(p).width} /Height ${dims(p).height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
      write(jpeg);
      write("\nendstream");
      end();
      p.links.forEach((l, li) => {
        const url = l.url.replace(/[^\x21-\x7e]/g, (c) => encodeURIComponent(c));
        begin(id.annots[li]);
        write(`<< /Type /Annot /Subtype /Link /Rect [${num(l.x * PT)} ${num(PT_H - (l.y + l.h) * PT)} ${num((l.x + l.w) * PT)} ${num(PT_H - l.y * PT)}] /Border [0 0 0] /A << /S /URI /URI ${literal(url)} >> >>`);
        end();
      });
    });
    begin(infoId);
    const au = who && typeof who.author === "string" ? who.author : "nerdyphotographer.in";
    const cr = who && typeof who.creator === "string" ? who.creator : "nerdyphotographer.in";
    write(`<< /Title ${unicodeText(title)} /Author ${unicodeText(au)}${cr ? ` /Creator ${unicodeText(cr)}` : ""} /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z) >>`);
    end();

    const xrefAt = length;
    let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
    for (let id = 1; id < nextId; id++) xref += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
    write(xref);
    write(`trailer\n<< /Size ${nextId} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let at = 0;
    chunks.forEach((c) => { out.set(c, at); at += c.length; });
    return out;
  }

  /* ---- The builder a client (or the studio) works through ---- */
  function openPortfolioPdfBuilder(shoot, photos) {
    const open = document.getElementById("portfolioPdfModal");
    if (open && open._close) open._close();

    const admin = isAdmin();
    const sale = getPortfolioPdfSettings();
    const price = admin ? 0 : sale.price;
    // Until the studio opens sales, clients build, preview and take the pages
    // as watermarked PNGs; only the studio downloads the PDF.
    const lookOnly = !admin && !portfolioPdfSalesOpen();
    const name = getTalentCleanName(shoot.talent || shoot.title);
    /* Whose saved portfolios these are. The model's card has an id built
       from their name AND the Instagram link in it, so editing the link used
       to make every saved portfolio of theirs vanish from this list. They are
       matched by the model's own key too (from Models), and saved with it. */
    const shootIdNow = (shoot && shoot.id) || "";
    const modelKeyNow = (shoot && shoot.modelKey) || (Array.isArray(shoot && shoot.modelKeys) && shoot.modelKeys.length === 1 ? shoot.modelKeys[0] : slugify(name));
    const isMine = (v) => !!v && (v.shootId === shootIdNow || (!!modelKeyNow && v.modelKey === modelKeyNow));
    // Their PNG (or a screenshot of the preview) shows the studio which photos and layout to use.
    const lookMail = lookOnly ? portfolioPdfMailLink(name, `Hi, I'd like the portfolio PDF of ${name}. I've attached the preview I made.`) : "";
    const coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const known = portfolioPoses();
    // Photos with no pose tag come last, as a group with no name to print.
    const poses = [...known, { angle: "", label: "" }]
      .map((pose) => ({ ...pose, candidates: photos.filter((p) => pose.angle ? p.angle === pose.angle : !known.some((k) => k.angle === p.angle)) }))
      .filter((pose) => pose.candidates.length);
    const newSaleRef = () => `NP-${Date.now().toString(36).slice(-3).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    /* A new PDF starts with no social media, email or agency on it (v620, the owner: "by default comp card should not show
       any socials about agency or model ... as admin I can show that and turn it on"). Every kind this model has is set
       OFF for the studio, and a tap turns one on. An arrangement saved before this keeps what it was saved with, and one
       saved with no answer still reads the album's switches. A visitor never gets the choice: they see the album's. */
    const noContactYet = () => (admin ? Object.fromEntries(portfolioPdfContactChoices(shoot).map((c) => [c.key, false])) : {});
    const state = {
      pages: 1,
      count: 0,            // photos on the pages; the cover isn't counted
      picks: new Set(),    // chosen photo ids, any number from one pose
      /* Poses the client deliberately emptied. Nothing acts on this any more:
         it steered the topping-up, which is gone (v498 — the client picks
         every photograph themselves). It is still written and still saved,
         because a saved arrangement is read back by builds either side of
         that change and the shape has to stay the same. */
      cleared: new Set(),
      lead: "",            // id of the big photo
      cover: false,        // add a front cover page
      coverId: "",         // id of the cover photo
      coverStyle: "full",  // the cover's look: full photo, framed or split
      // Every photograph the same size to begin with: a portfolio is a set of
      // pictures of equal standing, and singling one out is a choice the
      // client makes rather than one the builder makes for them (Sep 22 2026).
      layout: "equal",     // all the same size, or one big photo with the rest around it
      perPage: [],         // photos on each page, as the client set them
      span: {},            // photo id → 1 or 2 places across, when the client overrules
      order: [],           // photo ids in the order the client arranged them
      fewerOnTop: false,   // All equal: the short row at the top, not the foot
      cols: [],            // photos across, per page; 0 = let the grid decide
      sheetView: "all",    // "all", or the index of the one sheet on show
      layouts: [],         // per page; empty means "whatever `layout` says"
      bigAt: [],           // per page; where the big photo sits, empty = the page judges
      fromSaved: null,     // the saved arrangement this one was opened from
      detailsAlign: "left",// kept for arrangements saved before the two split
      spacing: "medium",   // air between the photographs: none/narrow/medium/wide
      statsAlign: "left",  // the measurements row: left, centre or right
      contactAlign: "left",// the Instagram/email row, answered separately
      nameOn: true,        // the name at the top of each page; only off where the cover carries it
      nameAlign: "left",   // where that name sits: left, centre or right
      contactOn: noContactYet(), // contact detail key → shown on this PDF; a new one starts with all off (v620)
      statsOn: {},         // measurement key → shown on this PDF, where the studio overruled the album (v620)
      branding: true,      // the studio's name, mark and foot on every page; the studio may leave it off one PDF (v620)
      // Print the pose under each photograph, or don't. It used to be decided
      // for the client: tags appeared only when EVERY photograph across the
      // whole PDF had a pose, so one untagged shot anywhere silently stripped
      // the tags off every page. The consistency that rule was protecting is
      // per page — which is where a page's look lives — so the rule moved
      // there (see renderPortfolioPdfPages) and the choice came here.
      tags: [],            // per page: print pose tags on it at all
      tagPlace: "in",      // the label over the photograph, or below or above it
      tagAlign: "left",    // and which end of the photograph it lines up with
      filter: "all",       // which pose the grid shows
      choosingCover: false, // the grid is picking the cover photo
      location: "", phone: "", email: "", utr: "",
      paid: price === 0,
      paidUtr: "",         // the reference number of the payment in hand
      madeKey: "",         // the PDF that payment was spent on (see specKey)
      adjust: {},          // photo id → { x, y, zoom } from Adjust photo, this PDF only
      // Goes in the UPI payment note, so the studio can match a payment to
      // the sale email even before looking at the reference number.
      ref: newSaleRef()
    };
    /* The arrangement settings a new portfolio starts from. "Start a new
       one" (and the older "Start fresh") cleared the photographs but kept the
       last portfolio's cover style, spacing, alignments and page count, so a
       new one quietly inherited them — and since v543 the builder opens on
       the latest saved portfolio, a new one always began from it. */
    const FRESH = ["pages", "count", "lead", "cover", "coverId", "coverStyle", "layout", "perPage", "span", "order",
      "fewerOnTop", "cols", "sheetView", "layouts", "bigAt", "detailsAlign", "spacing", "statsAlign", "contactAlign", "nameOn", "nameAlign", "contactOn", "statsOn", "branding",
      "tags", "tagPlace", "tagAlign", "filter", "adjust"].reduce((o, k) => { o[k] = JSON.parse(JSON.stringify(state[k])); return o; }, {});
    const cache = new Map();
    let renderToken = 0;
    let fileUrls = [];     // blob: addresses of the finished file(s) on offer
    const dropFiles = () => { fileUrls.forEach((u) => URL.revokeObjectURL(u)); fileUrls = []; };
    let lastSplits = [];   // the short-row splits the last preview drew
    let lastWide = new Set();  // photo ids the last preview drew two places across

    // Every photo on offer, in pose order.
    const slots = poses.flatMap((pose) => pose.candidates.map((photo, i) => ({
      id: photo.id, photo, angle: pose.angle, label: pose.label,
      // A name per photo for screen readers: two Full Body shots need telling apart.
      name: !pose.label ? `Untagged photo ${i + 1}` : pose.candidates.length > 1 ? `${pose.label} · photo ${i + 1}` : pose.label
    })));
    // A visitor hears "Photo 3", not the studio's pose tag.
    if (!admin) slots.forEach((s, n) => { s.name = `Photo ${n + 1}`; });
    // The picked photos in print order: as the client arranged them, with any
    // they haven't placed after, in pose order. Nothing arranged is pose order.
    const picked = () => {
      const rank = (s) => { const i = state.order.indexOf(s.id); return i < 0 ? state.order.length : i; };
      return slots.filter((s) => state.picks.has(s.id)).sort((a, b) => rank(a) - rank(b));
    };
    const pickedIn = (angle) => picked().filter((s) => s.angle === angle).length;
    // Photos free for the pages: every posed photo except the cover's.
    const available = () => slots.length - (state.cover && slots.some((s) => s.id === state.coverId) ? 1 : 0);
    // How the picked photographs fall across the pages — see spreadPages.
    const perPage = () => state.perPage.slice(0, state.pages);
    // Whether each page prints its pose labels. A page nobody has answered
    // for prints them, which is what the single switch used to do.
    // Pose labels are the studio's working tags. A visitor's preview and PDF never print them, whatever
    // an arrangement they open says (Dec 2026, the studio's call); the studio's own PDFs are unchanged.
    const tagsPerPage = () => Array.from({ length: state.pages }, (_, i) => admin && state.tags[i] !== false);
    /* Big photo or all the same size, PAGE BY PAGE. The choice in the rail is
       the answer for the whole PDF and stays the only one a client is asked;
       a page can then be told otherwise, because a portfolio often wants its
       opening page led by one photograph and its later pages even. Asked for
       by the studio, Sep 2026: "not blanket". */
    const layoutOf = (i) => state.layouts[i] || state.layout;
    // Which edge this page's big photograph takes; nothing means the page judges.
    const bigAtOf = (i) => state.bigAt[i] || "";
    const bigAtPerPage = () => Array.from({ length: state.pages }, (_, i) => bigAtOf(i));
    const layoutsPerPage = () => Array.from({ length: state.pages }, (_, i) => layoutOf(i));

    // How many photographs stand across a page, when the studio has said.
    const colsPerPage = () => Array.from({ length: state.pages }, (_, i) => Number(state.cols[i]) || 0);
    /* How many pages the client asks for says how much ROOM the PDF has, and
       nothing whatever about what goes in it. The client picks every
       photograph themselves.

       It used to be a quota: choosing two pages set the total to twelve, the
       system ticked twelve photographs on the client's behalf, and Preview
       stayed dead until exactly twelve were ticked. A client who wanted eight
       was told "Pick 4 more" with no way to say "eight is what I want", and a
       client who wanted to choose for themselves first had to untick a dozen
       someone else had chosen. Both readings of the screen were right and the
       screen was wrong.

       So `state.count` is now simply how many the client picked — what the PDF
       actually holds — and the pages are a partition of it. */
    const syncCount = () => { state.count = picked().length; };

    /* A page holds six PLACES, not six photographs. A portrait takes one; a
       landscape takes two, because that is what it already does on the paper —
       it spans two columns rather than being cropped to a portrait's shape and
       losing half its picture. So a page carries six portraits, or three
       landscapes, or a mixture that adds up: two landscapes and two portraits.
       Asked for by the studio, Sep 2026: "3 pics in landscape mode max in a
       page."

       Nothing in data.js says which way round a photograph is — the pixel
       sizes read at deploy go to the SEO pages, not to the photo records — so
       the shapes are learned here from the thumbnails the picker is showing
       anyway, and a photograph counts as one place until its own shape is
       known. */
    const shotAspect = Object.create(null);
    let aspectTimer = 0;
    slots.forEach((sl) => {
      const im = new Image();
      im.onload = () => {
        if (!(im.naturalWidth > 0 && im.naturalHeight > 0)) return;
        shotAspect[sl.id] = im.naturalWidth / im.naturalHeight;
        // One redraw for the lot, not one per photograph.
        clearTimeout(aspectTimer);
        aspectTimer = setTimeout(() => { try { syncPages(); syncPick(); } catch {} }, 60);
      };
      im.src = photoSrc(sl.photo.small ? { url: sl.photo.small } : sl.photo);
    });
    // What this photograph costs a page. The client's own Wide decision wins:
    // it is an instruction, where the shape is only a default.
    const placesOf = (sl) => {
      if (state.span[sl.id] === 1) return 1;
      if (state.span[sl.id] === 2) return 2;
      const a = shotAspect[sl.id];
      return a && a > 1.05 ? 2 : 1;
    };
    const placesIn = (list) => list.reduce((a, sl) => a + placesOf(sl), 0);
    const usedPlaces = () => placesIn(picked());
    // Every place this PDF has, and the ones still free.
    const allPlaces = () => PORTFOLIO_PAGE_MAX * state.pages;
    const freePlaces = () => Math.max(0, allPlaces() - usedPlaces());
    // Whether one more photograph would still fit.
    const roomFor = (sl) => {
      if (usedPlaces() + placesOf(sl) > allPlaces()) return false;
      const next = [...printOrder(), sl];
      /* A division is only owed once there are enough photographs to put one
         on every page. Demanding one from the first tap asked how to divide a
         single photograph across two pages, which has no answer — so on two
         pages or three, every photograph was refused and nothing could be
         picked at all. */
      if (next.length < state.pages) return true;
      // Beyond that there must be a way to divide them: see bestSplit.
      return !!bestSplit(next, state.pages);
    };
    // The most photographs this PDF could still hold, were the rest portraits.
    const capacity = () => Math.min(available(), picked().length + freePlaces());
    // The fewest worth previewing: a page with nothing on it is not a page.
    const minPicks = () => Math.min(state.pages, available());

    /* Whether a split can actually be printed: every page must hold at least
       one photograph and no more than six places. Checked against the order
       the photographs are in, since that is what decides where each one lands. */
    const splitFits = (arr) => {
      if (!Array.isArray(arr) || arr.length !== state.pages) return false;
      const list = printOrder();
      let k = 0;
      for (const n of arr) {
        if (n < 1) return false;
        const page = list.slice(k, k + n);
        if (page.length !== n || placesIn(page) > PORTFOLIO_PAGE_MAX) return false;
        k += n;
      }
      return k === list.length;
    };

    /* The picked photographs divided across the pages: the most even division
       that every page can actually print. A page takes at most six
       photographs and at most six places, and the photographs stay in the
       order the client put them in, so the division has to be made of
       consecutive runs — which means some orders genuinely have no answer.
       One portrait followed by three landscapes is 1 + 2 + 2 + 2 places: no
       run adds up to six, so over two pages it can only be 5 and 7. Those are
       refused at the moment of picking (see roomFor) rather than discovered
       here, and this looks for the answer rather than guessing at one: a
       dozen photographs over three pages is a few hundred combinations. */
    const bestSplit = (list, pages) => {
      let best = null;
      const walk = (from, left, acc) => {
        if (left === 1) {
          const n = list.length - from;
          if (n < 1 || n > PORTFOLIO_PAGE_MAX) return;
          if (placesIn(list.slice(from)) > PORTFOLIO_PAGE_MAX) return;
          const arr = [...acc, n];
          const spread = Math.max(...arr) - Math.min(...arr);
          if (!best || spread < best.spread) best = { arr, spread };
          return;
        }
        const most = Math.min(PORTFOLIO_PAGE_MAX, list.length - from - (left - 1));
        for (let n = 1; n <= most; n++) {
          if (placesIn(list.slice(from, from + n)) > PORTFOLIO_PAGE_MAX) break;
          walk(from + n, left - 1, [...acc, n]);
        }
      };
      walk(0, pages, []);
      return best ? best.arr : null;
    };
    const spreadPages = () => {
      const total = state.count;
      const even = Array.from({ length: state.pages }, (_, i) =>
        Math.floor(total / state.pages) + (i < total % state.pages ? 1 : 0));
      state.perPage = splitFits(even) ? even : (bestSplit(printOrder(), state.pages) || even);
    };
    // Picks changed: the total and the page split both follow them.
    const syncPages = () => { syncCount(); spreadPages(); };
    // A headshot is the classic lead; otherwise the first photo picked.
    const defaultLead = () => { const p = picked(); return (p.find((s) => s.angle === "close-up") || p[0] || {}).id || ""; };
    // The cover photo is extra. It has a page of its own, so it is never also
    // on the pages and never uses up any of the 5 or 7. By default it's a
    // photo not already picked, preferring a headshot.
    const defaultCover = () => {
      const free = slots.filter((s) => !state.picks.has(s.id));
      return (free.find((s) => s.angle === "close-up") || free.find((s) => s.angle === "front") || free[0] || slots[0]).id;
    };
    // Puts a photo on the cover, taking it off the pages if it was there, and
    // returns the note to show when that freed a place.
    const setCoverPhoto = (id) => {
      state.coverId = id;
      return state.picks.delete(id) ? "Moved to the cover. Pick one more for the pages." : "";
    };
    /* Everything that makes this arrangement what it is, written once so the
       save button and the draft cannot drift apart. */
    function currentSpec() {
      return {
        pages: state.pages, count: state.count, picks: [...state.picks], cleared: [...state.cleared],
        lead: state.lead, cover: state.cover, coverId: state.coverId, coverStyle: state.coverStyle,
        layout: state.layout, layouts: layoutsPerPage(), bigAt: bigAtPerPage(), order: [...state.order],
        fewerOnTop: state.fewerOnTop, cols: colsPerPage(), detailsAlign: state.detailsAlign,
        /* The stats and contact lines are aligned apart (since v4xx). Update
           and the draft both save THIS spec, and it had left the two out:
           the studio changed where the contact line sits, pressed Update,
           reopened it and found it back where it was (Sep 25 2026). */
        statsAlign: state.statsAlign, contactAlign: state.contactAlign,
        // The name on the pages after the cover: whether it prints, and where it lines up.
        nameOn: state.nameOn !== false, nameAlign: state.nameAlign,
        // Which contact details this PDF shows where it differs from the album (v587).
        contactOn: { ...(state.contactOn || {}) },
        // Which measurements this PDF shows where it differs from the album, and whether it carries the studio's branding (v620).
        statsOn: { ...(state.statsOn || {}) },
        branding: state.branding !== false,
        tags: tagsPerPage(), tagPlace: state.tagPlace, tagAlign: state.tagAlign, perPage: perPage(),
        spacing: state.spacing,
        span: JSON.parse(JSON.stringify(state.span || {})),
        adjust: JSON.parse(JSON.stringify(state.adjust || {}))
      };
    }

    /* Unfinished work, kept on this device, per model. The studio opened a
       saved arrangement, changed it, closed the builder and lost the lot:
       saving was the only way to keep anything, and saving meant naming it
       again. This remembers where they were. It is never published and never
       leaves the device — a draft is not a portfolio until they say so. */
    function draftKey() { return `wps_pdf_draft_${(shoot && shoot.id) || ""}`; }
    function readDraft() {
      if (!admin) return null;
      try { const d = JSON.parse(localStorage.getItem(draftKey()) || "null"); return d && d.spec ? d : null; }
      catch (e) { return null; }
    }
    function writeDraft() {
      // Nothing picked is nothing to remember, and would only resurrect an
      // empty screen with a note on it.
      if (!admin || !state.picks.size) return;
      try {
        // Which step they were on, so reopening carries on THERE: half-way
        // through picking comes back to the picking, a finished arrangement
        // to its preview.
        const screen = body && body.querySelector(".pp-work") ? "preview" : "pick";
        localStorage.setItem(draftKey(), JSON.stringify({ at: Date.now(), from: state.fromSaved || null, savedSig, screen, spec: currentSpec() }));
      } catch (e) {}
    }
    function clearDraft() { try { localStorage.removeItem(draftKey()); } catch (e) {} }

    /* Opens empty — the client's own choice is the whole point of the screen,
       so the system starts it with nothing ticked. The one exception is the
       studio's own unfinished work: that is not the builder choosing
       photographs, it is giving back the ones they chose before, and the
       screen says so and offers to drop it. */
    syncPages();
    state.lead = defaultLead();
    /* Is what is on screen saved? `savedSig` is the arrangement as it was
       last saved or opened; anything else on screen is not saved yet. The
       studio thought a portfolio was saved when it was not (Sep 25 2026):
       nothing on screen told the two apart. It travels with the draft, so
       closing and reopening the builder still knows. */
    let savedSig = null, sigSettle = 0;
    const sigNow = () => JSON.stringify(currentSpec());
    /* A draft that belongs to a saved portfolio is only worth resuming if it
       is newer than that portfolio (unsaved work from before saving saved
       itself). An older one — or one whose portfolio has gone — would put an
       old arrangement on screen, and autosave would then write it over the
       newer save. Such drafts come only from builds before 26 Sep 2026. */
    const resumed = (() => {
      const d = readDraft();
      if (!d || !d.from || typeof window.getModelPdfs !== "function") return d;
      const v = window.getModelPdfs().versions.find((x) => x.id === d.from.id);
      if (!v || (v.updatedAt || 0) >= (d.at || 0)) { clearDraft(); return null; }
      return d;
    })();
    let resumedNote = false, autoOpened = false;
    const resumedWords = () => autoOpened && state.fromSaved
      ? `Opened “${esc(state.fromSaved.name)}”, your latest saved portfolio for this model.`
      : state.fromSaved ? `Carrying on with “${esc(state.fromSaved.name)}”.` : "Carrying on where you left off.";
    // Back to an empty screen: from the photo step's "Start fresh" and the
    // preview's "Start a new one" alike.
    function startFresh() {
      clearDraft();
      Object.assign(state, JSON.parse(JSON.stringify(FRESH)));
      state.picks = new Set(); state.cleared = new Set();
      state.fromSaved = null; state.choosingCover = false;
      resumedNote = false; autoOpened = false;
      savedSig = null; sigSettle = 0;
      syncPages();
      showPick();
    }
    if (resumed && applySpec(resumed.spec)) {
      state.fromSaved = resumed.from || null;
      savedSig = typeof resumed.savedSig === "string" ? resumed.savedSig : null;
      resumedNote = true;
    }

    const modal = document.createElement("div");
    modal.id = "portfolioPdfModal";
    modal.className = "pp-backdrop";
    modal.innerHTML = `
      <div class="pp-sheet" role="dialog" aria-modal="true" aria-labelledby="ppTitle">
        <div class="pp-head">
          <span class="pp-eyebrow">Model portfolio PDF</span>
          <h3 id="ppTitle">${esc(name)}</h3>
          <button type="button" class="pp-close" aria-label="Close">×</button>
        </div>
        <div class="pp-body"></div>
        <div class="pp-foot"></div>
      </div>
    `;
    document.body.appendChild(modal);
    /* Hover on a drawn button and it says its name — the same as the portfolio
       book. Every button here already names itself to a screen reader, and the
       panels redraw constantly, so the name is copied into the tooltip on each
       redraw rather than written out at forty call sites. */
    (function nameOnHover() {
      const pass = () => modal.querySelectorAll("button[aria-label]:not([title])").forEach((b) => {
        const name = (b.getAttribute("aria-label") || "").trim();
        if (name) b.title = name;
      });
      let due = 0;
      pass();
      // childList only, so writing the title back cannot wake the watcher.
      new MutationObserver(() => {
        if (due) return;
        due = requestAnimationFrame(() => { due = 0; pass(); });
      }).observe(modal, { childList: true, subtree: true });
    })();
    const body = modal.querySelector(".pp-body");
    const foot = modal.querySelector(".pp-foot");
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Captured at the window and stopped there, so typing in this sheet
    // doesn't also page the lightbox behind it with the arrow keys.
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") close();
    };
    function close() {
      // Kept before anything is torn down, so shutting the builder is not the
      // same as throwing the afternoon's work away. An open portfolio is
      // simply saved (no draft beside it, which could later be put over a
      // newer save); unsaved work is kept as the draft.
      if (admin && state.fromSaved) { commitPending(); clearDraft(); }
      else { try { writeDraft(); } catch (e) {} }
      renderToken++;
      window.removeEventListener("keydown", onKey, true);
      dropFiles();
      /* What was open when the builder opened may have closed since: Back
         closes the photo viewer underneath and clears the page's lock, and
         putting back the "hidden" saved at the start left the page locked
         with nothing open, which stops the site's sticky headers (v542
         review). Locked only if the viewer is still there. */
      const lb = document.getElementById("lightbox");
      document.body.style.overflow = prevOverflow === "hidden" && !(lb && !lb.hidden) ? "" : prevOverflow;
      modal.remove();
      // Back to whatever opened the builder, rather than the top of the
      // document — or, worse, nothing at all (Sep 2026 audit).
      if (pdfOpener && document.contains(pdfOpener)) { try { pdfOpener.focus(); } catch (e) {} }
    }
    const pdfOpener = document.activeElement;
    // Tab stays inside. Without this it walked out to the page underneath,
    // which is hidden behind the builder and cannot be seen.
    trapTabKey(modal, 'a[href], button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])');
    modal._close = close;
    modal.querySelector(".pp-close").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    window.addEventListener("keydown", onKey, true);

    // The pages' photos exactly as they print. All equal has no big photo, so
    // it is the client's order as it stands; Big photo puts the big one first.
    function printOrder() {
      /* The order the client arranged, and nothing else. Every page laid out
         Big leads with whichever photograph reaches it first, which is one
         rule for every page and needs no pinning.

         This used to hoist a single `lead` to position nought on EVERY call.
         That is page one's big photograph, so hoisting it shifted every
         photograph after it by one — and starring one on a later page then
         moved somebody else's page as well. It only showed with a cover on,
         because the cover takes a photograph out of the picks and leaves
         `lead` no longer sitting first, which is when the hoist actually
         moves something. A saved arrangement keeps its look: the lead is put
         in front once, as it is read back (see applySpec). */
      return picked();
    }

    // A photo as this PDF crops it: the client's own position and zoom, when
    // they set one, in place of the focus point saved in Upload.
    function adjusted(photo) {
      const a = state.adjust[photo.id];
      return a ? { ...photo, focalX: a.x * 100, focalY: a.y * 100, pdfZoom: a.zoom } : photo;
    }

    function buildSpec() {
      const onPages = printOrder();
      const [lead, ...rest] = onPages;
      // Only whether tags are wanted at all. Whether a given page can show
      // them consistently is decided where the pages actually exist, in
      // renderPortfolioPdfPages — deciding it here would mean re-deriving the
      // page split a second time, and a rule derived twice is a rule that can
      // disagree with the paper.
      // The real label always travels; which pages print it is decided where
      // the page split exists, in renderPortfolioPdfPages.
      const slot = (s) => ({ photo: adjusted(s.photo), label: s.label, wide: state.span[s.id] || 0 });
      return {
        shoot, name, pages: state.pages,
        lead: slot(lead),
        others: rest.map(slot),
        cover: state.cover ? slot(slots.find((s) => s.id === state.coverId) || lead) : null,
        coverStyle: state.coverStyle,
        layout: state.layout,
        layouts: layoutsPerPage(),
        bigAt: bigAtPerPage(),
        perPage: perPage(),
        fewerOnTop: state.fewerOnTop,
        // Which pages name their poses, and where the name sits. The labels
        // themselves always travel on the slots; these decide what becomes of
        // them, page by page, where the split is known.
        tags: tagsPerPage(),
        cols: colsPerPage(),
        detailsAlign: state.detailsAlign,
        statsAlign: state.statsAlign,
        contactAlign: state.contactAlign,
        // Only the studio chooses these; a visitor's PDF always carries the name at the left.
        nameOn: admin ? state.nameOn !== false : true,
        nameAlign: admin ? state.nameAlign : "left",
        contactOn: admin ? { ...(state.contactOn || {}) } : {},
        // Only the studio can answer either; a visitor's PDF is always the album's measurements and the studio's branding.
        statsOn: admin ? { ...(state.statsOn || {}) } : {},
        branding: admin ? state.branding !== false : true,
        spacing: state.spacing,
        tagPlace: state.tagPlace,
        tagAlign: state.tagAlign,
        location: state.location.trim(),
        phone: state.phone.trim()
      };
    }

    // What tells one PDF from another: the photos, how they're laid out and
    // how each is cropped. Location and phone are left out, so fixing a typo
    // in them is free.
    function specKey() {
      const ids = printOrder().map((s) => s.id);
      const crops = (state.cover ? [...ids, state.coverId] : ids).map((id) => {
        const a = state.adjust[id];
        return a ? [a.x, a.y, a.zoom].map((v) => Math.round(v * 1000)) : 0;
      });
      return JSON.stringify([state.pages, ids, state.layout, layoutsPerPage(), perPage(), state.fewerOnTop,
        tagsPerPage(), colsPerPage(), bigAtPerPage(), state.statsAlign, state.contactAlign, state.spacing, state.tagPlace, state.tagAlign,
        ids.map((id) => state.span[id] || 0),
        state.cover ? [state.coverId, state.coverStyle] : null, crops]);
    }
    // One payment buys one PDF. Until it's downloaded the client can change
    // anything; after that only that same PDF stays unlocked.
    const covered = () => !lookOnly && (price === 0 || (state.paid && (!state.madeKey || state.madeKey === specKey())));

    /* Step 1: pick photos. One contact sheet of every posed photo, filters
       by pose, and a footer that always says where things stand, so a
       message is never scrolled out of sight. */
    const SHORT_POSE = { "full-body": "Full body", front: "Front", "left-profile": "Left", "right-profile": "Right", "three-quarter": "¾ view", back: "Back", "close-up": "Close-up" };
    /* Saved arrangements, offered on BOTH screens.
       It used to live only in the preview, which is on the far side of
       picking photographs — so reopening a set the studio had already made
       meant first picking photographs they were about to replace. The list is
       the useful half here; saving belongs to the preview, where there is an
       arrangement to save. Studio's ask, Sep 2026: "I should not need to
       select when I already have something already made." */
    function savedBoxHtml(withSave, open) {
      if (!admin) return "";
      const on = state.fromSaved;
      return `<details class="pp-panel pp-saved-box"${open ? " open" : ""}>
        <summary>Saved portfolios<span id="ppSavedCount"></span></summary>
        ${!withSave ? `<p class="pp-type-note">Open one to pick up where you left off.</p>` : on ? `
        <div class="pp-save-row">
          <input type="text" id="ppSaveName" maxlength="60" value="${esc(on.name)}" aria-label="Name" title="Type a new name and press Save as new to keep this one and start another" />
          <button type="button" class="pp-sample-btn" id="ppSaveBtn">Save now</button>
        </div>
        <div class="pp-save-state" id="ppSaveState" role="status" aria-live="polite"></div>
        <p class="pp-type-note" id="ppRenameRow" hidden><button type="button" class="pp-link" id="ppRename">Rename it instead</button></p>
        <p class="pp-type-note">“${esc(on.name)}” saves itself as you work. To keep it as it is and make another, type a new name and press <b>Save as new</b> — or <button type="button" class="pp-link" id="ppSaveCopy">save a copy</button>.</p>` : `
        <div class="pp-save-row">
          <input type="text" id="ppSaveName" maxlength="60" value="" placeholder="Name it, e.g. ${esc(name)} — agency set" aria-label="A name for this portfolio" />
          <button type="button" class="pp-sample-btn" id="ppSaveBtn">Save this portfolio</button>
        </div>
        <div class="pp-save-state" id="ppSaveState" role="status" aria-live="polite"></div>
        <p class="pp-type-note">Save it once and it keeps itself: every change after that saves on its own. Kept on this device, and on the live site the next time you publish.</p>`}
        <div id="ppSavedList"></div>
      </details>`;
    }

    /* Put a saved arrangement — or the studio's own unfinished one — back
       on screen. Shared by the saved list and the draft that survives
       closing the builder, so the two can never disagree about what a
       spec means. */
    function applySpec(sp) {
      if (!sp) return false;
      /* An arrangement saved before v533 may name a photo by an id that
         has since moved: ids were rebuilt from a photo's place in its album
         on every save (Sep 2026 audit, A4). Each is pointed at the photo
         with the same first part, wherever the id appears. */
      try {
        const now = new Set(slots.map((s) => s.id));
        const byBase = new Map();
        slots.forEach((s) => { const m = /^([a-z0-9]{8,})-\d+$/.exec(String(s.id)); if (m && !byBase.has(m[1])) byBase.set(m[1], s.id); });
        const fix = (id) => {
          if (typeof id !== "string" || now.has(id)) return id;
          const m = /^([a-z0-9]{8,})-\d+$/.exec(id);
          return (m && byBase.get(m[1])) || id;
        };
        const deep = (v) => Array.isArray(v) ? v.map(deep)
          : (v && typeof v === "object") ? Object.fromEntries(Object.entries(v).map(([k, x]) => [fix(k), deep(x)]))
          : fix(v);
        sp = deep(sp);
      } catch (e) { /* the saved ids are used as they are */ }
      state.pages = sp.pages; state.count = sp.count;
      state.picks = new Set(sp.picks); state.cleared = new Set(sp.cleared);
      state.lead = sp.lead; state.cover = sp.cover; state.coverId = sp.coverId;
      state.coverStyle = sp.coverStyle; state.layout = sp.layout;
      // Saved before a page could answer for itself: the PDF's own choice.
      state.layouts = Array.isArray(sp.layouts) ? sp.layouts.slice(0, sp.pages) : [];
      // Saved before a page could be told where its big photograph goes.
      state.bigAt = Array.isArray(sp.bigAt) ? sp.bigAt.slice(0, sp.pages) : [];
      state.order = [...sp.order]; state.fewerOnTop = sp.fewerOnTop;
      // Saved before the studio could choose it: the grid works it out.
      state.cols = Array.isArray(sp.cols) ? sp.cols.slice(0, sp.pages) : [];
      // Saved before the studio could choose it: left, as it always was.
      const okAlign = (v, dflt) => ["left", "centre", "right"].includes(v) ? v : dflt;
      state.detailsAlign = okAlign(sp.detailsAlign, "left");
      // Saved before the rows could answer separately: both take what the one
      // setting said, so an old arrangement reopens looking as it did.
      state.statsAlign = okAlign(sp.statsAlign, state.detailsAlign);
      state.contactAlign = okAlign(sp.contactAlign, state.detailsAlign);
      // Saved before the name could be left off or moved: on, at the left, as it always printed.
      state.nameOn = sp.nameOn !== false;
      state.nameAlign = okAlign(sp.nameAlign, "left");
      // Saved before a PDF could answer for itself: the album's switches, as before.
      state.contactOn = sp.contactOn && typeof sp.contactOn === "object" ? { ...sp.contactOn } : {};
      // Saved before a PDF could choose its measurements or its branding: the album's measurements, and the branding every PDF had.
      state.statsOn = sp.statsOn && typeof sp.statsOn === "object" ? { ...sp.statsOn } : {};
      state.branding = sp.branding !== false;
      // Saved before the studio could choose it: the page's own gutter.
      state.spacing = ["none", "narrow", "medium", "wide"].includes(sp.spacing) ? sp.spacing : "medium";
      // An arrangement saved before the switch existed has no answer, and
      // "on" is what it was saved under.
      // An arrangement saved when the switch was one for the whole PDF
      // reopens with every page set the way it was.
      state.tags = Array.isArray(sp.tags) ? sp.tags.slice(0, sp.pages) : [];
      if (!Array.isArray(sp.tags)) state.tags = Array.from({ length: sp.pages }, () => sp.tags !== false);
      state.tagPlace = sp.tagPlace || "in";
      state.tagAlign = sp.tagAlign || "left";
      // One saved before the client could answer page by page is converted
      // from its total, so it reopens as the PDF it was saved as.
      /* Six to a page is the hard limit — the grid is built for six and a
         seventh has nowhere to print. Every other path honours it by
         construction, but this one takes its numbers from a file written
         by an older build, so it is clamped rather than trusted, and a
         set that cannot be made is re-spread from the count instead. */
      const saved = Array.isArray(sp.perPage) && sp.perPage.length
        ? sp.perPage.slice(0, sp.pages).map((n) => Math.max(1, Math.min(PORTFOLIO_PAGE_MAX, Number(n) || 1)))
        : portfolioLegacySplit(sp.count, sp.pages, sp.firstPage || 0);
      state.perPage = saved.reduce((a, b) => a + b, 0) === sp.count && saved.length === sp.pages
        ? saved
        : Array.from({ length: sp.pages }, (_, i) =>
            Math.floor(sp.count / sp.pages) + (i < sp.count % sp.pages ? 1 : 0));
      syncCount();
      state.adjust = JSON.parse(JSON.stringify(sp.adjust || {}));
      state.span = JSON.parse(JSON.stringify(sp.span || {}));
      /* Arrangements made before a page could lead for itself recorded the big
         photograph as `lead` and relied on the order being re-pinned each
         time. That pinning is gone, so the lead is put in front once, here, as
         the arrangement is read back — and the page draws exactly as it did. */
      if (state.lead && (state.layouts[0] || state.layout) !== "equal") {
        const ids = state.order.filter((x) => x !== state.lead);
        if (state.order.includes(state.lead)) state.order = [state.lead, ...ids];
      }
      return true;
    }

    /* ---- Saving, rebuilt (26 Sep 2026) -----------------------------------
       The studio reported Save and Update "not working" four times. Each time
       one path was mended — a field the normaliser dropped, a field the save
       left out, a status that could not see a change, a builder that reopened
       on step one — and each time the design itself was the trouble: a button
       that had to be remembered, a name box that decided whether a press
       updated or duplicated, a draft beside the save that could disagree
       with it. So it was rebuilt from nothing:
       - an open portfolio SAVES ITSELF: a change that has held still for
         0.7 s is written, and closing the builder writes anything pending;
       - every write is READ BACK and REOPENED in memory, and the line under
         the name says exactly what happened — saved, not saved and why, or
         saved except for the named settings that would not come back;
       - a new arrangement is saved once, by name; from then on it is the open
         portfolio. The name box renames it. "Save as a copy" keeps a second.
       - no draft is kept beside a saved portfolio: the portfolio is the
         record, so a stale draft can never be put over a newer save;
       - a model's portfolios are theirs by their key, not by an id that
         changes when their Instagram link is edited. */
    let publishing = false, saveFailed = false, saveLost = [], lastSavedAt = 0, seenSig = null, stableSince = 0;
    const store = () => (typeof window.getModelPdfs === "function" ? window.getModelPdfs() : { versions: [], deleted: [] });
    const mine = () => store().versions.filter(isMine);
    let paintSaved = () => {};
    const LOST_WORDS = { pages: "the number of pages", count: "the photos", picks: "the photos", cleared: "the photos", order: "the order of the photos", lead: "the big photo", cover: "the cover", coverId: "the cover photo", coverStyle: "the cover's look", layout: "the layout", layouts: "the layout", bigAt: "where the big photo sits", cols: "the columns", fewerOnTop: "the short row", detailsAlign: "the alignment", statsAlign: "the measurements' alignment", contactAlign: "the contact line's alignment", nameOn: "the name on the pages", nameAlign: "where the name sits", contactOn: "which contact details show", tags: "the pose labels", tagPlace: "where the pose labels sit", tagAlign: "how the pose labels line up", perPage: "photos per page", spacing: "the spacing", span: "a photo's width", adjust: "a photo's position or zoom" };
    // What reopening the stored copy would put on screen, against what is on
    // screen now. applySpec replaces every setting it touches with a new value,
    // so a shallow copy of the state puts everything back afterwards.
    function reopenLoses(spec) {
      if (!spec) return ["everything"];
      const keep = { ...state };
      let before, after;
      try { before = JSON.parse(sigNow()); applySpec(JSON.parse(JSON.stringify(spec))); after = JSON.parse(sigNow()); }
      catch (e) { Object.assign(state, keep); return []; }
      Object.assign(state, keep);
      return [...new Set(Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => LOST_WORDS[k] || k))];
    }
    const newId = () => `mp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const dateName = () => `${name} — ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
    /* Write what is on screen into the open portfolio — or, with `asNew`, into
       a new one by that name — then read it back. */
    function commit(asNew) {
      const cur = store();
      let v = !asNew && state.fromSaved ? cur.versions.find((x) => x.id === state.fromSaved.id) : null;
      if (!asNew && state.fromSaved && !v) { state.fromSaved = null; savedSig = null; return { gone: true }; }
      if (!v) {
        const limit = (window.MODEL_PDF_LIMITS || {}).perModel || 12;
        if (cur.versions.filter(isMine).length >= limit) return { full: limit };
        v = { id: newId(), name: String((asNew && asNew.name) || dateName()).slice(0, 60) };
        cur.versions.unshift(v);
      }
      v.shootId = shootIdNow;
      if (modelKeyNow) v.modelKey = modelKeyNow;
      v.spec = currentSpec();
      v.updatedAt = Date.now();
      if (window.saveModelPdfs(cur) === false) { saveFailed = true; return { failed: true }; }
      if (typeof window.stampPortfolioPdfSetting === "function") window.stampPortfolioPdfSetting();
      const back = store().versions.find((x) => x.id === v.id);
      if (!back) { saveFailed = true; return { failed: true }; }
      state.fromSaved = { id: back.id, name: back.name };
      savedSig = sigNow(); seenSig = savedSig; lastSavedAt = Date.now(); saveFailed = false;
      saveLost = reopenLoses(back.spec);
      clearDraft();
      paintSaved();
      return { ok: true, v: back };
    }
    // The open portfolio saves itself once a change has held still.
    function autoSave() {
      if (!admin || !state.fromSaved || sigSettle || savedSig === null || publishing) return;
      const now = sigNow();
      if (now === savedSig) { seenSig = now; return; }
      if (now !== seenSig) { seenSig = now; stableSince = Date.now(); return; }
      if (Date.now() - stableSince < 700) return;
      // Half-way through picking is not an arrangement: it waits for a whole one.
      if (minPicks() - picked().length > 0) return;
      const r = commit(false);
      if (r.gone) { toast("That portfolio was deleted in another window. Save this one again to keep it."); redrawSavedBox(); }
    }
    // Anything not yet written goes when the builder closes (see close()).
    function commitPending() {
      try { if (admin && state.fromSaved && !sigSettle && savedSig !== null && sigNow() !== savedSig && minPicks() - picked().length <= 0) commit(false); } catch (e) {}
    }
    function flashSaved() {
      const btn = body.querySelector("#ppSaveBtn"); if (!btn) return;
      btn.textContent = "Saved ✓"; btn.classList.add("is-saved");
      setTimeout(() => { if (!btn.isConnected) return; btn.classList.remove("is-saved"); btn.textContent = state.fromSaved ? "Save now" : "Save this portfolio"; }, 1600);
    }
    const whenSaved = () => (Date.now() - lastSavedAt < 6000 ? "just now" : `at ${new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
    function saveStateNow() {
      const el = body.querySelector("#ppSaveState"); if (!el) return;
      if (sigSettle && Date.now() >= sigSettle) { if (savedSig === null) savedSig = sigNow(); seenSig = savedSig; sigSettle = 0; }
      const unpub = typeof window.unpublishedState === "function" && ((window.unpublishedState().kinds) || []).includes("model portfolios");
      const pending = !!state.fromSaved && savedSig !== null && sigNow() !== savedSig;
      let cls, html;
      if (sigSettle) { cls = "is-wait"; html = "Opening…"; }
      else if (saveFailed) { cls = "is-warn"; html = "<b>Not saved.</b> This browser's storage for the site is full, so it refused. Publish from Calendar, or delete an old saved portfolio or book, then press Save now."; }
      else if (!state.fromSaved) { cls = "is-warn"; html = "<b>Not saved yet.</b> Name it and press Save this portfolio — after that it saves itself."; }
      else if (pending) { cls = "is-wait"; html = minPicks() - picked().length > 0 ? "Waiting for a photograph on every page before saving…" : "Saving…"; }
      else if (saveLost.length) { cls = "is-warn"; html = `<b>Saved, except ${esc(saveLost.join(", "))}</b>: reopening it would not bring ${saveLost.length === 1 ? "that" : "those"} back. Everything else is kept.`; }
      else if (publishing) { cls = "is-wait"; html = "<b>Saved.</b> Publishing to the live site…"; }
      else if (unpub) { cls = "is-ok"; html = `<b>Saved${lastSavedAt ? ` ${whenSaved()}` : ""}</b> on this device — not on the live site yet. <button type="button" class="pp-sample-btn" id="ppPublishNow">Publish now</button>`; }
      else { cls = "is-live"; html = "<b>Saved and live.</b> Open it on any device."; }
      const key = cls + html;
      if (el.dataset.key !== key) {
        el.dataset.key = key; el.className = `pp-save-state ${cls}`; el.innerHTML = `<span class="pp-save-dot" aria-hidden="true"></span><span>${html}</span>`;
        const pub = el.querySelector("#ppPublishNow");
        if (pub) pub.addEventListener("click", async () => {
          if (typeof window.publishStudioDataToLiveSite !== "function") { toast("Publishing is not available here. Use Publish in Calendar."); return; }
          commitPending();
          publishing = true; saveStateNow();
          let ok = false;
          try { ok = await window.publishStudioDataToLiveSite(); } catch (e) { ok = false; }
          publishing = false; saveStateNow();
          if (ok) toast("Published: your saved portfolios are live on every device.");
        });
      }
      const btn = body.querySelector("#ppSaveBtn"); if (btn) btn.classList.toggle("is-due", cls === "is-warn" && !state.fromSaved);
    }
    const saveWatch = setInterval(() => {
      if (!modal.isConnected) { clearInterval(saveWatch); return; }
      try { autoSave(); } catch (e) { console.warn("Portfolio autosave:", e); }
      saveStateNow();
    }, 350);
    // The box, drawn again after the open portfolio changes (saved, copied,
    // opened, deleted), on whichever screen is showing.
    function redrawSavedBox() {
      const old = body.querySelector(".pp-saved-box"); if (!old) return;
      const wrap = document.createElement("div");
      wrap.innerHTML = savedBoxHtml(!!body.querySelector(".pp-work"), true);
      old.replaceWith(wrap.firstElementChild);
      wireSavedPortfolios();
    }

    function wireSavedPortfolios() {
      const savedList = body.querySelector("#ppSavedList");
      if (!savedList || typeof window.getModelPdfs !== "function") return;
      paintSaved = () => {
        if (!savedList.isConnected) return;
        const list = mine();
        const count = body.querySelector("#ppSavedCount");
        if (count) count.textContent = list.length ? ` (${list.length})` : "";
        savedList.innerHTML = list.length
          ? list.map((v) => { const on = state.fromSaved && state.fromSaved.id === v.id; return `<div class="pp-saved-row${on ? " is-open" : ""}" data-id="${esc(v.id)}">
              <span class="pp-saved-name">${esc(v.name || "Untitled")}</span>
              <span class="pp-saved-when">${on ? "open now" : new Date(v.updatedAt).toLocaleDateString()}</span>
              ${on ? "" : `<button type="button" class="pp-sample-btn" data-open>Open</button>`}
              <button type="button" class="pp-sample-btn" data-del>Delete</button>
            </div>`; }).join("")
          : `<p class="pp-type-note" style="margin:0;">Nothing saved for this model yet.</p>`;
      };
      paintSaved();
      const nameBox = body.querySelector("#ppSaveName");
      const saveBtn = body.querySelector("#ppSaveBtn");
      /* The name box, with a portfolio open. It used to rename the open one
         as it was typed, so the studio typed "Test 2", pressed Save, and
         "Test 1" was gone — renamed, not kept (Sep 30 2026: "person should be
         allowed multiple saves"). Now a new name makes a NEW saved portfolio
         beside the open one, and renaming is a link of its own that says so. */
      const typedName = () => ((nameBox && nameBox.value) || "").trim().slice(0, 60);
      const isNewName = () => !!state.fromSaved && !!typedName() && typedName() !== state.fromSaved.name;
      const syncName = () => {
        const d = isNewName();
        if (saveBtn && !saveBtn.classList.contains("is-saved")) saveBtn.textContent = state.fromSaved ? (d ? "Save as new" : "Save now") : "Save this portfolio";
        const rr = body.querySelector("#ppRenameRow"), rb = body.querySelector("#ppRename");
        if (rr) rr.hidden = !d;
        if (rb && d) rb.textContent = `Rename “${state.fromSaved.name}” to “${typedName()}” instead`;
      };
      if (nameBox && state.fromSaved) {
        nameBox.addEventListener("input", syncName);
        nameBox.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (saveBtn) saveBtn.click(); } });
        nameBox.addEventListener("blur", () => { if (!nameBox.value.trim()) { nameBox.value = state.fromSaved ? state.fromSaved.name : ""; syncName(); } });
        const renameBtn = body.querySelector("#ppRename");
        if (renameBtn) renameBtn.addEventListener("click", () => {
          const nm = typedName();
          if (!nm || !state.fromSaved || nm === state.fromSaved.name) return;
          const cur = store(), v = cur.versions.find((x) => x.id === state.fromSaved.id);
          if (!v) return;
          const was = v.name;
          v.name = nm; v.updatedAt = Date.now();
          if (window.saveModelPdfs(cur) === false) { saveFailed = true; toast("Not renamed: this browser's storage for the site is full."); return; }
          state.fromSaved = { id: v.id, name: nm };
          toast(`Renamed “${was}” to “${nm}”.`);
          redrawSavedBox();
        });
      }
      if (saveBtn) saveBtn.addEventListener("click", () => {
        if (minPicks() - picked().length > 0) { toast("Pick a photograph for every page first — then it can be saved."); return; }
        const wasNew = !state.fromSaved;
        const typed = ((nameBox && nameBox.value) || "").trim();
        // A new name with one open: a second saved portfolio; the open one stays as it was.
        if (isNewName()) {
          const from = state.fromSaved.name;
          const r2 = commit({ name: typed.slice(0, 60) });
          if (r2.full) { toast(`That is ${r2.full} saved for this model, which is the limit. Delete one first.`); return; }
          if (r2.failed) { saveStateNow(); toast("Not saved: this browser's storage for the site is full."); return; }
          toast(`Saved “${r2.v.name}” as a new portfolio — “${from}” is kept as it was. You are working on “${r2.v.name}” now.`);
          redrawSavedBox();
          return;
        }
        const r = wasNew ? commit({ name: typed || dateName() }) : commit(false);
        if (r.full) { toast(`That is ${r.full} saved for this model, which is the limit. Delete one first.`); return; }
        if (r.failed) { saveStateNow(); toast("Not saved: this browser's storage for the site is full. Publish from Calendar first, or delete an old saved portfolio or book, then press Save now."); return; }
        if (r.gone) { toast("That portfolio was deleted in another window. Press Save this portfolio to keep this one."); redrawSavedBox(); return; }
        toast(wasNew ? `Saved “${r.v.name}”. From now on every change saves itself.` : `“${r.v.name}” saved.`);
        if (wasNew) redrawSavedBox();
        saveStateNow(); flashSaved();
      });
      const copyBtn = body.querySelector("#ppSaveCopy");
      if (copyBtn) copyBtn.addEventListener("click", () => {
        if (minPicks() - picked().length > 0) { toast("Pick a photograph for every page first."); return; }
        commitPending();
        const from = state.fromSaved ? state.fromSaved.name : name;
        const r = commit({ name: `${from} (copy)` });
        if (r.full) { toast(`That is ${r.full} saved for this model, which is the limit. Delete one first.`); return; }
        if (r.failed) { saveStateNow(); toast("Not saved: this browser's storage for the site is full."); return; }
        toast(`Saved a copy, “${r.v.name}” — you are working on the copy now. “${from}” is unchanged.`);
        redrawSavedBox();
      });
      savedList.addEventListener("click", (e) => {
        const row = e.target.closest(".pp-saved-row");
        if (!row) return;
        const v = mine().find((x) => x.id === row.dataset.id);
        if (!v) return;
        if (e.target.hasAttribute("data-del")) {
          if (!confirm(`Delete “${v.name}”? The photos are untouched — only this saved portfolio goes.`)) return;
          const cur = store();
          cur.versions = cur.versions.filter((x) => x.id !== v.id);
          cur.deleted = [...new Set([...(cur.deleted || []), v.id])];
          if (window.saveModelPdfs(cur) === false) { toast("Not deleted: this browser's storage for the site is full."); return; }
          if (state.fromSaved && state.fromSaved.id === v.id) { state.fromSaved = null; savedSig = null; saveLost = []; redrawSavedBox(); }
          else paintSaved();
          return;
        }
        if (!e.target.hasAttribute("data-open")) return;
        commitPending();
        applySpec(v.spec);
        state.fromSaved = { id: v.id, name: v.name };
        // What it looks like once drawn is what "saved" means for it.
        savedSig = null; sigSettle = Date.now() + 900; saveLost = []; lastSavedAt = v.updatedAt || 0;
        showPreview();
        toast(`“${v.name}” is back on screen.`);
      });
    }

    function showPick() {
      renderToken++;
      state.choosingCover = false;
      /* The rail carries the decisions, the grid carries the photographs.
         Both used to stack above thirty thumbnails in one narrow column, so
         the page count scrolled away the moment the studio started looking. */
      body.innerHTML = `
        <div class="pp-choose${admin ? " is-studio" : " is-client"}">
        <div class="pp-choose-rail">
          ${resumedNote ? `<div class="pp-resumed" role="status">
            <span>${resumedWords()}</span>
            <button type="button" class="pp-link" id="ppDropDraft">Start fresh</button>
          </div>` : ""}
          <div class="pp-seg" role="radiogroup" aria-label="Pages">
            ${Array.from({ length: PORTFOLIO_MAX_PAGES }, (_, i) => i + 1).map((n) => `<button type="button" role="radio" data-pages="${n}" aria-checked="false">${n} page${n > 1 ? "s" : ""}</button>`).join("")}
          </div>
          <!-- How many photographs go on each page is asked at the preview,
               not here: it is a question about how the pages look, and the
               answer only suggests itself once they are on screen. -->
          ${savedBoxHtml(false, true)}

        <div class="pp-cover-line">
          <label class="pp-switch"><input type="checkbox" id="ppCover" /><span class="pp-switch-track" aria-hidden="true"></span><span>Cover page</span></label>
          <div class="pp-cover-set" id="ppCoverSet" hidden>
            <button type="button" class="pp-cover-thumb" id="ppCoverChange"><img id="ppCoverImg" alt="" /><span>Change</span></button>
            <div class="pp-seg" role="radiogroup" aria-label="Cover look" id="ppCoverStyleSeg">
              <button type="button" role="radio" data-cover-style="full" aria-checked="true">Full</button>
              <button type="button" role="radio" data-cover-style="framed" aria-checked="false">Framed</button>
              <button type="button" role="radio" data-cover-style="split" aria-checked="false">Split ½</button>
              <button type="button" role="radio" data-cover-style="split-wide" aria-checked="false">Split ¾</button>
            </div>
          </div>
        </div>
        <!-- Folded away for clients, to keep the picker short (v379). Open for
             the studio, which fills these in on most cards and could not find
             them: the summary is one grey line below a long photo grid. -->
        <details class="pp-more"${admin || state.location || state.phone ? " open" : ""}>
          <summary>Add location or phone — both optional</summary>
          <div class="pp-more-fields">
            <label><span class="pp-sr">Based in</span><input type="text" id="ppLocation" maxlength="40" placeholder="Based in (optional)" value="${esc(state.location)}" /></label>
            <label><span class="pp-sr">Phone</span><input type="tel" id="ppPhone" maxlength="20" placeholder="Phone (optional)" value="${esc(state.phone)}" /></label>
          </div>
          <p class="pp-hint">Fill in either, both or neither — they are independent. ${admin ? "Printed on your PDF only, never saved." : "Never saved. The phone prints on the PDF you pay for; the free preview shows “on your PDF” in its place."}</p>
        </details>
        </div>
        <div class="pp-choose-main">
${admin ? `<div class="pp-filters" role="toolbar" aria-label="Show one pose">
          <button type="button" data-filter="all" aria-pressed="true">All</button>
          ${poses.map((p) => `<button type="button" data-filter="${esc(p.angle)}" aria-pressed="false">${esc(p.angle ? SHORT_POSE[p.angle] || p.label : "Other")}<span class="pp-filter-n"></span></button>`).join("")}
        </div>` : ""}
        <div class="pp-mode" id="ppCoverMode" hidden>
          <span>Tap the photo for your cover</span>
          <button type="button" class="pp-link" id="ppCoverModeCancel">Cancel</button>
        </div>
        <div class="pp-grid" id="ppGrid">
          ${slots.map((x) => `
            <div class="pp-tile" data-id="${esc(x.id)}" data-angle="${esc(x.angle)}">
              <button type="button" class="pp-tile-pick" aria-pressed="false" aria-label="${esc(x.name)}">
                <img src="${esc(photoSrc(x.photo.small ? { url: x.photo.small } : x.photo))}" alt="" loading="lazy" style="object-position: ${esc(x.photo.objectPosition || "center")};" />
                ${admin && x.angle ? `<span class="pp-tile-pose">${esc(SHORT_POSE[x.angle] || x.label)}</span>` : ""}
                <span class="pp-tile-check" aria-hidden="true"></span>
                <span class="pp-tile-cover" aria-hidden="true">Cover</span>
              </button>
              <button type="button" class="pp-tile-star" aria-pressed="false" aria-label="Make ${esc(x.name)} the big photo" title="Big photo"></button>
            </div>`).join("")}
        </div>
        </div>
        </div>
      `;
      foot.innerHTML = `
        <p class="pp-status" aria-live="polite"><strong id="ppTally"></strong> <span id="ppMsg"></span></p>
        <button type="button" class="btn btn-ghost" id="ppCancel">Cancel</button>
        <button type="button" class="btn btn-dark" id="ppNext">Preview</button>
      `;
      body.querySelectorAll("[data-pages]").forEach((btn) => btn.addEventListener("click", () => setPages(Number(btn.dataset.pages))));
      body.querySelectorAll(".pp-filters [data-filter]").forEach((btn) => btn.addEventListener("click", () => { state.filter = btn.dataset.filter; syncPick(); }));
      body.querySelectorAll(".pp-tile").forEach((tile) => {
        tile.querySelector(".pp-tile-pick").addEventListener("click", () => {
          if (state.choosingCover) {
            state.choosingCover = false;
            syncPick(fitCountToPhotos(setCoverPhoto(tile.dataset.id)));
          } else {
            togglePick(tile.dataset.id);
          }
        });
        tile.querySelector(".pp-tile-star").addEventListener("click", () => { state.lead = tile.dataset.id; syncPick(); });
      });
      body.querySelector("#ppCover").addEventListener("change", (e) => {
        state.cover = e.target.checked;
        // Keep an earlier cover choice if it's still free; otherwise pick one.
        const keep = slots.some((x) => x.id === state.coverId) && !state.picks.has(state.coverId);
        state.choosingCover = false;
        syncPick(fitCountToPhotos(state.cover ? setCoverPhoto(keep ? state.coverId : defaultCover()) : ""));
      });
      body.querySelector("#ppCoverChange").addEventListener("click", () => {
        state.choosingCover = true;
        state.filter = "all";
        syncPick();
        body.querySelector("#ppCoverMode").scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
      body.querySelector("#ppCoverModeCancel").addEventListener("click", () => { state.choosingCover = false; syncPick(); });
      const dropBtn = body.querySelector("#ppDropDraft");
      if (dropBtn) dropBtn.addEventListener("click", startFresh);
      // The same saved list as the preview's, minus the save row.
      wireSavedPortfolios();
      body.querySelectorAll("#ppCoverStyleSeg [data-cover-style]").forEach((btn) => btn.addEventListener("click", () => { state.coverStyle = btn.dataset.coverStyle; syncPick(); }));
      body.querySelector("#ppLocation").addEventListener("input", (e) => { state.location = e.target.value; });
      body.querySelector("#ppPhone").addEventListener("input", (e) => { state.phone = e.target.value; });
      foot.querySelector("#ppCancel").addEventListener("click", close);
      foot.querySelector("#ppNext").addEventListener("click", () => showPreview());
      syncPick();
    }

    function syncPick(warning) {
      const chosen = picked();
      if (!state.picks.has(state.lead)) state.lead = defaultLead();
      body.querySelectorAll("[data-pages]").forEach((btn) => {
        btn.setAttribute("aria-checked", String(Number(btn.dataset.pages) === state.pages));
        // A page with no photograph on it is not worth printing.
        btn.disabled = Number(btn.dataset.pages) > available();
      });
      body.querySelectorAll("#ppCoverStyleSeg [data-cover-style]").forEach((btn) => btn.setAttribute("aria-checked", String(btn.dataset.coverStyle === state.coverStyle)));
      body.querySelectorAll(".pp-filters [data-filter]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.filter === state.filter));
        const n = btn.querySelector(".pp-filter-n");
        if (n) n.textContent = pickedIn(btn.dataset.filter) || "";
      });

      const grid = body.querySelector("#ppGrid");
      grid.classList.toggle("is-equal", layoutsPerPage().every((l) => l === "equal"));
      grid.classList.toggle("is-choosing-cover", state.choosingCover);
      body.querySelector("#ppCoverMode").hidden = !state.choosingCover;
      body.querySelectorAll(".pp-tile").forEach((tile) => {
        const id = tile.dataset.id;
        tile.hidden = state.filter !== "all" && tile.dataset.angle !== state.filter;
        tile.classList.toggle("is-cover", state.cover && id === state.coverId);
        tile.querySelector(".pp-tile-pick").setAttribute("aria-pressed", String(state.picks.has(id)));
        tile.querySelector(".pp-tile-star").setAttribute("aria-pressed", String(id === state.lead));
      });

      body.querySelector("#ppCover").checked = state.cover;
      body.querySelector("#ppCoverSet").hidden = !state.cover;
      const coverSlot = slots.find((x) => x.id === state.coverId);
      if (state.cover && coverSlot) {
        const coverImg = body.querySelector("#ppCoverImg");
        const coverSrc = photoSrc(coverSlot.photo.small ? { url: coverSlot.photo.small } : coverSlot.photo);
        if (coverImg.getAttribute("src") !== coverSrc) coverImg.setAttribute("src", coverSrc);
        coverImg.style.objectPosition = coverSlot.photo.objectPosition || "center";
      }

      /* The tally reads as room, not as a target: "8 of up to 12" says eight
         is a finished answer and there is space for more, where the old
         "8/12" read as four short of a quota the client never set. */
      const short = minPicks() - chosen.length;
      const msg = foot.querySelector("#ppMsg");
      /* "of up to" counts the places left as though the rest were portraits —
         a landscape takes two, so picking one lowers the ceiling by two. It is
         an honest upper bound rather than a promise. */
      foot.querySelector("#ppTally").textContent = `${chosen.length} of up to ${capacity()}`;
      msg.classList.toggle("is-warn", !!warning);
      msg.textContent = warning
        || (state.choosingCover ? "Tap a photo for the cover"
        : short > 0 ? `Pick ${short} more — every page needs a photograph`
        : `${state.cover ? "+ cover · " : ""}${admin ? "free for you" : lookOnly ? "free with watermark" : !price ? "free" : state.madeKey ? `₹${price} for a new PDF` : state.paid ? "paid" : `₹${price}`}`);
      // Anything from one photograph a page up to a full six is a real
      // portfolio, so Preview opens as soon as every page has something.
      foot.querySelector("#ppNext").disabled = short > 0 || state.choosingCover;
    }

    function togglePick(id) {
      const slot = slots.find((s) => s.id === id);
      if (!slot) return;
      if (state.cover && id === state.coverId) {
        syncPick("That's your cover photo. Change the cover to use it on the pages.");
        return;
      }
      if (state.picks.has(id)) {
        state.picks.delete(id);
        if (!pickedIn(slot.angle)) state.cleared.add(slot.angle);
      } else if (roomFor(slot)) {
        state.picks.add(id);
        state.cleared.delete(slot.angle);
      } else {
        /* The room is full, not the choice wrong. A landscape needs two free
           places, so it can be refused while a portrait would still go in —
           which is worth saying, or the screen looks broken. */
        const wide = placesOf(slot) === 2;
        const room = freePlaces();
        syncPick(wide && room > 0
          ? `A landscape photograph needs the width of two, and ${room === 1 ? "only one place is" : `${room} places are`} left. Untick one${state.pages < PORTFOLIO_MAX_PAGES ? ", or add a page" : ""}.`
          : state.pages < PORTFOLIO_MAX_PAGES
            ? `${state.pages} page${state.pages > 1 ? "s" : ""} ${state.pages > 1 ? "are" : "is"} full. Untick one, or add a page.`
            : "A portfolio runs to three pages, and they are full. Untick one to swap it for this.");
        return;
      }
      // The pages are a partition of the picks, so both follow every tap.
      syncPages();
      syncPick();
    }

    // The row of numbers that sits under a page in the preview. A number the
    // model has too few photographs for is offered but disabled, so the row
    // never changes length as the client works.
    // The pose-tag switch for one page, sitting on its own sheet. It reports
    // what the page DREW (page.tagsShown / page.tagsBare), never what was
    // asked for, so it cannot claim a page printed labels it did not — the
    // same rule as the Wide button.
    function pageTagsBtnHtml(i, drawn) {
      if (!admin) return "";
      const on = tagsPerPage()[i];
      const bare = (drawn && drawn.tagsBare) || 0;
      const shown = !!(drawn && drawn.tagsShown);
      const note = !on ? "off" : shown ? "on" : bare ? `${bare} untagged` : "none tagged";
      return `<button type="button" class="pp-sheet-tags" data-page-tags="${i}" aria-pressed="${on}"
        title="${on ? "Pose labels on this page" : "No pose labels on this page"}"
        aria-label="Pose labels on page ${i + 1}">${iconBtn("tag", "Pose labels")}<span class="pp-sheet-tags-note">${esc(note)}</span></button>`;
    }

    /* The row of numbers under a sheet moves photographs BETWEEN pages: the
       total is what the client picked, so asking this page for more takes it
       from the others. With a single page there is nowhere to take from and
       nowhere to give, so the row would be a control that cannot do anything;
       it is left out rather than shown dead. */
    function pageCountSegHtml(i) {
      // The studio's, not a client's: an automatic even division is the right
      // answer for someone buying one portfolio, and one fewer decision.
      if (!admin || state.pages < 2) return "";
      const on = perPage()[i];
      return `<div class="pp-seg pp-page-count" role="radiogroup" aria-label="Photos on page ${i + 1}">
        ${PORTFOLIO_PAGE_COUNTS.map((n) => `<button type="button" role="radio" data-page="${i}" data-on-page="${n}" aria-checked="${n === on}"${canPutOnPage(i, n) ? "" : " disabled"}>${n}</button>`).join("")}
      </div>`;
    }

    /* How many photographs stand across a page. The grid picks the count that
       makes the biggest cells, which is right nearly always and is not the
       only page worth having: four photographs come out two and two, and
       three across with one beneath is the same four arranged differently.
       "Auto" is the grid's own judgement and stays the default. A count that
       would leave a row empty is not offered. */
    // This page's own big-photo answer, offered under the page it changes.
    function pageLayoutSegHtml(i) {
      if (!admin) return "";
      const on = layoutOf(i);
      return `<div class="pp-seg pp-page-layout" role="radiogroup" aria-label="Sizes on page ${i + 1}">
        <button type="button" role="radio" data-page-layout="${i}" data-layout-val="equal" aria-checked="${on === "equal"}" title="All the same size" aria-label="All the same size on page ${i + 1}">${iconBtn("gridEven", "Even")}</button>
        <button type="button" role="radio" data-page-layout="${i}" data-layout-val="lead" aria-checked="${on === "lead"}" title="One big photo" aria-label="One big photo on page ${i + 1}">${iconBtn("gridBig", "Big")}</button>
      </div>`;
    }

    /* ---------- the little pictures on the buttons ------------------------
       A row of words saying "Left Centre Right" three times over reads as a
       form; the same choices drawn read as a tool, which is what the studio
       asked for — "like MS Word or Canva". Every button keeps its words for a
       screen reader (aria-label) and gains them back on hover (title), so
       nothing is lost by not printing them.

       Drawn rather than fetched: an icon font or a sprite is another file to
       load, another thing to cache wrong, and these are a dozen lines each. */
    const ICON = (paths, extra = "") => `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"${extra}>${paths}</svg>`;
    const ICONS = {
      alignLeft: ICON('<path d="M2 3.5h12M2 6.8h7M2 10.2h12M2 13.5h7"/>'),
      alignCentre: ICON('<path d="M2 3.5h12M4.5 6.8h7M2 10.2h12M4.5 13.5h7"/>'),
      alignRight: ICON('<path d="M2 3.5h12M7 6.8h7M2 10.2h12M7 13.5h7"/>'),
      // A photograph with its label on it, under it, over it.
      labelOn: ICON('<rect x="2.2" y="2.8" width="11.6" height="10.4" rx="1.2"/><path d="M4.4 10.8h5" stroke-width="2"/>'),
      labelBelow: ICON('<rect x="2.2" y="2.2" width="11.6" height="8.4" rx="1.2"/><path d="M4.4 13.2h5" stroke-width="2"/>'),
      labelAbove: ICON('<path d="M4.4 2.8h5" stroke-width="2"/><rect x="2.2" y="5.4" width="11.6" height="8.4" rx="1.2"/>'),
      // An even grid, and a page led by one photograph.
      gridEven: ICON('<rect x="2.2" y="2.2" width="5" height="5" rx="1"/><rect x="8.8" y="2.2" width="5" height="5" rx="1"/><rect x="2.2" y="8.8" width="5" height="5" rx="1"/><rect x="8.8" y="8.8" width="5" height="5" rx="1"/>'),
      gridBig: ICON('<rect x="2.2" y="2.2" width="11.6" height="6.6" rx="1"/><rect x="2.2" y="10.2" width="3.4" height="3.6" rx="0.8"/><rect x="6.3" y="10.2" width="3.4" height="3.6" rx="0.8"/><rect x="10.4" y="10.2" width="3.4" height="3.6" rx="0.8"/>'),
      // Which edge the big photograph takes.
      bigTop: ICON('<rect x="2.2" y="2.2" width="11.6" height="6" rx="1" fill="currentColor" stroke="none"/><rect x="2.2" y="9.6" width="5" height="4.2" rx="0.8"/><rect x="8.8" y="9.6" width="5" height="4.2" rx="0.8"/>'),
      bigFoot: ICON('<rect x="2.2" y="2.2" width="5" height="4.2" rx="0.8"/><rect x="8.8" y="2.2" width="5" height="4.2" rx="0.8"/><rect x="2.2" y="7.8" width="11.6" height="6" rx="1" fill="currentColor" stroke="none"/>'),
      bigLeft: ICON('<rect x="2.2" y="2.2" width="6" height="11.6" rx="1" fill="currentColor" stroke="none"/><rect x="9.6" y="2.2" width="4.2" height="5" rx="0.8"/><rect x="9.6" y="8.8" width="4.2" height="5" rx="0.8"/>'),
      bigRight: ICON('<rect x="2.2" y="2.2" width="4.2" height="5" rx="0.8"/><rect x="2.2" y="8.8" width="4.2" height="5" rx="0.8"/><rect x="7.8" y="2.2" width="6" height="11.6" rx="1" fill="currentColor" stroke="none"/>'),
      // The strip under the sheets: swap one photograph for another, move or
      // zoom this one, let it take two places across, walk it up or down.
      swap: ICON('<path d="M2.6 5h8.2M8.6 2.8 10.8 5 8.6 7.2M13.4 11H5.2M7.4 8.8 5.2 11l2.2 2.2"/>'),
      adjust: ICON('<path d="M8 1.8v12.4M1.8 8h12.4M8 1.8 6.2 3.6M8 1.8l1.8 1.8M8 14.2l-1.8-1.8M8 14.2l1.8-1.8M1.8 8l1.8-1.8M1.8 8l1.8 1.8M14.2 8l-1.8-1.8M14.2 8l-1.8 1.8"/>'),
      wide: ICON('<rect x="2.2" y="4" width="11.6" height="8" rx="1.2"/><path d="M5.4 8h5.2M7 6.4 5.4 8 7 9.6M9 6.4 10.6 8 9 9.6"/>'),
      moveBack: ICON('<path d="M9.6 3.4 5 8l4.6 4.6"/>'),
      moveOn: ICON('<path d="M6.4 3.4 11 8l-4.6 4.6"/>'),
      // Under a sheet: look at it close up, pose labels on this page.
      view: ICON('<circle cx="7.2" cy="7.2" r="4.4"/><path d="M10.5 10.5 14 14"/>'),
      // Two blocks with more and more air between them. The difference is
      // exaggerated well past the truth so the four differ at a glance.
      gapNone: ICON('<rect x="1.6" y="3" width="6.4" height="10" rx=".6" fill="currentColor" stroke="none"/><rect x="8" y="3" width="6.4" height="10" rx=".6" fill="currentColor" stroke="none"/>'),
      gapNarrow: ICON('<rect x="1.6" y="3" width="5.9" height="10" rx=".6" fill="currentColor" stroke="none"/><rect x="8.5" y="3" width="5.9" height="10" rx=".6" fill="currentColor" stroke="none"/>'),
      gapMedium: ICON('<rect x="1.6" y="3" width="4.6" height="10" rx=".6" fill="currentColor" stroke="none"/><rect x="9.8" y="3" width="4.6" height="10" rx=".6" fill="currentColor" stroke="none"/>'),
      gapWide: ICON('<rect x="1.6" y="3" width="2.8" height="10" rx=".6" fill="currentColor" stroke="none"/><rect x="11.6" y="3" width="2.8" height="10" rx=".6" fill="currentColor" stroke="none"/>'),
      tag: ICON('<path d="M8.6 2.2H13v4.4l-6.2 6.2a1.2 1.2 0 0 1-1.7 0L2.4 9.7a1.2 1.2 0 0 1 0-1.7Z"/><circle cx="10.6" cy="4.8" r=".9"/>')
    };
    // A button that shows a picture and says what it is on hover.
    const iconBtn = (icon, words) => `${ICONS[icon] || ""}<span class="pp-sr">${esc(words)}</span>`;

    /* Where this page's big photograph sits. Only shown on a page that HAS
       one, because on an even page there is nothing to place. */
    function pageBigAtSegHtml(i, drawn) {
      if (!admin || layoutOf(i) === "equal") return "";
      const n = drawn || perPage()[i] || 0;
      if (n < 2) return "";   // one photograph is the page; it sits nowhere else
      const on = bigAtOf(i);
      // Auto keeps its word: there is no picture for "let the page judge".
      const spots = [["", "Auto", ""], ["top", "Across the top", "bigTop"], ["bottom", "Across the foot", "bigFoot"],
                     ["left", "Down the left", "bigLeft"], ["right", "Down the right", "bigRight"]];
      return `<div class="pp-seg pp-page-bigat" role="radiogroup" aria-label="Where the big photo sits on page ${i + 1}">
        <span class="pp-seg-cap" aria-hidden="true">Big</span>
        ${spots.map(([v, label, icon]) => `<button type="button" role="radio" data-page-bigat="${i}" data-bigat="${v}" aria-checked="${v === on}" title="${esc(label)}" aria-label="${esc(label)}, page ${i + 1}">${icon ? iconBtn(icon, label) : esc(label)}</button>`).join("")}
      </div>`;
    }

    function pageColsSegHtml(i, drawn) {
      const n = drawn || perPage()[i] || 0;
      if (!admin || state.layout !== "equal" || n < 3) return "";
      const on = colsPerPage()[i];
      const opts = [0, ...Array.from({ length: Math.min(n, 5) }, (_, k) => k + 1).filter((c) => c > 1 && c < n)];
      if (opts.length < 2) return "";
      return `<div class="pp-seg pp-page-cols" role="radiogroup" aria-label="Photos across page ${i + 1}">
        ${opts.map((c) => `<button type="button" role="radio" data-page-cols="${i}" data-cols="${c}" aria-checked="${c === on}" title="${c ? `${c} across` : "Let the grid decide"}">${c || "Auto"}</button>`).join("")}
      </div>`;
    }

    /* All the sheets, or one of them. Three pages side by side is the right
       way to see a portfolio and the wrong way to work on a page: each one is
       a third the width, and the studio asked to edit them one at a time. */
    function sheetViewSegHtml(count) {
      if (!admin || count < 2) return "";
      const offset = state.cover ? 1 : 0;
      const names = Array.from({ length: count }, (_, i) =>
        [String(i), i < offset ? "Cover" : `Page ${i - offset + 1}`]);
      return `<div class="pp-seg pp-sheet-view" role="radiogroup" aria-label="Which sheets to show">
        <span class="pp-seg-cap" aria-hidden="true">Show</span>
        <button type="button" role="radio" data-sheet-view="all" aria-checked="${state.sheetView === "all"}">All</button>
        ${names.map(([v, label]) => `<button type="button" role="radio" data-sheet-view="${v}" aria-checked="${String(state.sheetView) === v}">${esc(label)}</button>`).join("")}
      </div>`;
    }

    /* The rail shows what the sheet on screen can actually be told. Looking at
       the COVER, "one big photo", where a pose label sits and how the stats
       line up are all about pages — offering them there is a menu of things
       that will not happen. Looking at page two, the measurements row belongs
       to page one and is no use either. On All, everything is offered, since
       every sheet is on screen. Studio's ask, Sep 2026: "why should I see
       things which are not relevant to the page". */
    function syncRailForSheet() {
      const view = state.sheetView;
      const offset = state.cover ? 1 : 0;
      const all = view === "all";
      const idx = all ? -1 : Number(view);
      const onCover = !all && idx < offset;
      const onFirstPage = !all && !onCover && idx === offset;
      body.querySelectorAll("[data-forsheet]").forEach((el) => {
        const want = el.dataset.forsheet;
        // A control already hidden for its own reasons stays hidden: this
        // only ever takes a control AWAY, never puts one back that the PDF
        // has nothing to say about.
        const irrelevant = all ? false
          : want === "pages" ? onCover
          : want === "first" ? !(onFirstPage)
          : false;
        el.classList.toggle("is-offsheet", irrelevant);
      });
    }

    /* The details on a PDF, kind by kind, for this PDF alone (v587 for the contact line, v620 for the measurements and the
       studio's branding). A new PDF starts with the model's social media, email and agency all OFF; the measurements start
       where the album has them. A tap answers for this PDF and leaves the album and its other PDFs as they were. Every
       answer is stored (never "forgotten" by tapping back to the album's), so a PDF made today does not change if the album
       is ticked next month. "Changed" means different from the album. */
    const contactChipHtml = (c, agencyOn) => {
      const held = c.underAgency && !agencyOn;
      const on = contactChosen(c, state.contactOn) && !held;
      return `<button type="button" class="pp-contact-chip" data-contact-key="${esc(c.key)}" aria-pressed="${on}"${held ? " disabled" : ""} title="${esc(held ? `${c.value} — prints with the agency's name` : `${on ? "Showing" : "Hidden"}: ${c.value}`)}"><span class="pp-contact-k">${esc(c.label)}</span><span class="pp-contact-v">${esc(c.value)}</span></button>`;
    };
    function contactChipsHtml() {
      const all = portfolioPdfContactChoices(shoot);
      if (!all.length) return `<p class="pp-hint pp-contact-none">No Instagram, email or agency on this model's albums. Only a phone or place typed in below would print.</p>`;
      const agency = all.find((c) => c.key === "agency");
      const agencyOn = !!agency && contactChosen(agency, state.contactOn);
      const changed = all.some((c) => typeof (state.contactOn || {})[c.key] === "boolean" && state.contactOn[c.key] !== c.on);
      // The model's own, and the agency's with its links, are two different asks of two different people.
      const mine = all.filter((c) => c.key !== "agency" && !c.underAgency), theirs = all.filter((c) => c.key === "agency" || c.underAgency);
      return `<div class="pp-contact-on">
          <p class="pp-contact-cap">Contact details on this PDF</p>
          ${mine.length ? `<p class="pp-contact-sub">The model: social media and email</p>
          <div class="pp-contact-chips" role="group" aria-label="The model's social media and email on this PDF">${mine.map((c) => contactChipHtml(c, agencyOn)).join("")}</div>` : ""}
          ${theirs.length ? `<p class="pp-contact-sub">The agency: name and its social media</p>
          <div class="pp-contact-chips" role="group" aria-label="The agency's name and social media on this PDF">${theirs.map((c) => contactChipHtml(c, agencyOn)).join("")}</div>` : ""}
          <p class="pp-hint pp-contact-note">${changed
            ? `Different from the album, for this PDF only. The album and its other PDFs are as they were. <button type="button" class="pp-link" id="ppContactReset">Use the album's settings</button>`
            : all.some((c) => contactChosen(c, state.contactOn))
              ? "As the album has them. Tap one to show or hide it on this PDF only."
              : "Nothing prints until you tap it on. The album and its other PDFs are not touched."}</p>
        </div>`;
    }
    function wireContactChips() {
      const wrap = body.querySelector("#ppContactOnWrap");
      if (!wrap) return;
      wrap.addEventListener("click", (e) => {
        const reset = e.target.closest("#ppContactReset");
        const chip = e.target.closest("[data-contact-key]");
        if (!reset && (!chip || chip.disabled)) return;
        if (reset) state.contactOn = {};
        else {
          const c = portfolioPdfContactChoices(shoot).find((x) => x.key === chip.dataset.contactKey);
          if (!c) return;
          state.contactOn = { ...(state.contactOn || {}), [c.key]: !contactChosen(c, state.contactOn) };
        }
        wrap.innerHTML = contactChipsHtml();
        const again = wrap.querySelector(reset ? ".pp-contact-chip" : `[data-contact-key="${chip.dataset.contactKey}"]`);
        if (again) again.focus();
        drawPreview();
      });
    }

    // The measurements, one by one (v620). Each starts where the album has it.
    function statChipsHtml() {
      const all = portfolioPdfStatChoices(shoot);
      if (!all.length) return `<p class="pp-hint pp-contact-none">No measurements on this model's albums.</p>`;
      const changed = all.some((c) => typeof (state.statsOn || {})[c.key] === "boolean" && state.statsOn[c.key] !== c.on);
      return `<div class="pp-contact-on">
          <p class="pp-contact-cap">Measurements on this PDF</p>
          <div class="pp-contact-chips" role="group" aria-label="Measurements on this PDF">
            ${all.map((c) => {
              const on = statChosen(c, state.statsOn);
              return `<button type="button" class="pp-contact-chip" data-stat-key="${esc(c.key)}" aria-pressed="${on}" title="${esc(`${on ? "Showing" : "Hidden"}: ${c.label} ${c.value}`)}"><span class="pp-contact-k">${esc(c.label)}</span><span class="pp-contact-v">${esc(c.value)}</span></button>`;
            }).join("")}
          </div>
          <p class="pp-hint pp-contact-note">${changed
            ? `Different from the album, for this PDF only. <button type="button" class="pp-link" id="ppStatsReset">Use the album's settings</button>`
            : "As the album has them. Tap one to show or hide it on this PDF only."}</p>
        </div>`;
    }
    function wireStatChips() {
      const wrap = body.querySelector("#ppStatsOnWrap");
      if (!wrap) return;
      wrap.addEventListener("click", (e) => {
        const reset = e.target.closest("#ppStatsReset");
        const chip = e.target.closest("[data-stat-key]");
        if (!reset && !chip) return;
        if (reset) state.statsOn = {};
        else {
          const c = portfolioPdfStatChoices(shoot).find((x) => x.key === chip.dataset.statKey);
          if (!c) return;
          state.statsOn = { ...(state.statsOn || {}), [c.key]: !statChosen(c, state.statsOn) };
        }
        wrap.innerHTML = statChipsHtml();
        const again = wrap.querySelector(reset ? ".pp-contact-chip" : `[data-stat-key="${chip.dataset.statKey}"]`);
        if (again) again.focus();
        drawPreview();
      });
    }

    // The studio's branding on every page of this PDF (v620). Off leaves the name, the mark and the foot out.
    function wireBrandSwitch() {
      const sw = body.querySelector("#ppBrandOn");
      if (!sw) return;
      sw.addEventListener("change", () => { state.branding = sw.checked; drawPreview(); });
    }

    // Which alignment the stats row is showing as chosen.
    function syncDetailsAlign() {
      body.querySelectorAll("#ppDetailsAlignSeg [data-details-align]").forEach((btn) =>
        btn.setAttribute("aria-checked", String(btn.dataset.detailsAlign === (state.statsAlign || "left"))));
      body.querySelectorAll("#ppContactAlignSeg [data-contact-align]").forEach((btn) =>
        btn.setAttribute("aria-checked", String(btn.dataset.contactAlign === (state.contactAlign || "left"))));
      body.querySelectorAll("#ppNameAlignSeg [data-name-align]").forEach((btn) =>
        btn.setAttribute("aria-checked", String(btn.dataset.nameAlign === (state.nameAlign || "left"))));
    }

    // The name on the pages (Dec 2026): whether it prints once the cover has it, and which side it lines up to.
    function wireNameControls() {
      const sw = body.querySelector("#ppNameOn");
      if (sw) sw.addEventListener("change", () => { state.nameOn = sw.checked; drawPreview(); });
      const seg = body.querySelector("#ppNameAlignSeg");
      if (seg) seg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-name-align]");
        if (!btn || btn.dataset.nameAlign === state.nameAlign) return;
        state.nameAlign = btn.dataset.nameAlign;
        syncDetailsAlign();
        drawPreview();
      });
    }

    /* The type editor, given a sheet of its own. In the rail it was a table
       squeezed into a gutter; here it has the width its rows were designed
       for, and the preview behind it redraws as each choice is made. */
    function showTypeSheet() {
      const panel = body.querySelector("#ppTypePanel");
      if (!panel) return;
      const box = document.createElement("div");
      box.className = "pp-zoom-backdrop pp-type-backdrop";
      box.innerHTML = `
        <div class="pp-type-sheet" role="dialog" aria-modal="true" aria-label="Type and border">
          <div class="pp-zoom-head">
            <span class="pp-zoom-name">Type &amp; border</span>
            <button type="button" class="pp-zoom-x" data-type-close aria-label="Done">&times;</button>
          </div>
          <div class="pp-type-stage"></div>
        </div>`;
      // The live panel is moved in and put back, so every listener already on
      // it keeps working and nothing is wired twice.
      const stage = box.querySelector(".pp-type-stage");
      const home = panel.parentNode, mark = document.createComment("type panel");
      home.insertBefore(mark, panel);
      stage.appendChild(panel);
      panel.open = true;
      const close = () => {
        mark.parentNode.insertBefore(panel, mark);
        mark.remove();
        panel.open = false;
        box.remove();
        document.removeEventListener("keydown", onKey);
      };
      const onKey = (e) => { if (e.key === "Escape") close(); };
      box.addEventListener("click", (e) => {
        if (e.target === box || e.target.closest("[data-type-close]")) close();
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(box);
    }

    /* A sheet at a size it can be read at, before anything is downloaded.
       The preview draws at 72 dpi so three sheets fit side by side, which is
       the right shape for arranging and far too small to proof: the studio
       could not read its own small print without making the file first. */
    function zoomBtnHtml(i) {
      if (!admin) return "";
      return `<button type="button" class="pp-sheet-zoom" data-zoom="${i}" aria-label="Look at this sheet close up" title="Look at it close up">${iconBtn("view", "View")}</button>`;
    }

    function showSheetZoom(start) {
      let at = start;
      const box = document.createElement("div");
      box.className = "pp-zoom-backdrop";
      box.innerHTML = `
        <div class="pp-zoom" role="dialog" aria-modal="true" aria-label="The sheet, close up">
          <div class="pp-zoom-head">
            <span class="pp-zoom-name" id="ppZoomName">Drawing…</span>
            <span class="pp-zoom-nav">
              <button type="button" data-zoom-step="-1" aria-label="The sheet before">&lsaquo;</button>
              <button type="button" data-zoom-step="1" aria-label="The next sheet">&rsaquo;</button>
            </span>
            <button type="button" class="pp-zoom-x" data-zoom-close aria-label="Close">&times;</button>
          </div>
          <div class="pp-zoom-stage" id="ppZoomStage"><p class="pp-hint">Drawing this sheet at full size…</p></div>
        </div>`;
      const stage = () => box.querySelector("#ppZoomStage");
      const name = () => box.querySelector("#ppZoomName");
      let sheets = null;
      const show = () => {
        if (!sheets) return;
        at = Math.max(0, Math.min(sheets.length - 1, at));
        const offset = state.cover ? 1 : 0;
        name().textContent = at < offset ? "Cover" : `Page ${at - offset + 1} of ${sheets.length - offset}`;
        const c = sheets[at];
        c.className = "pp-zoom-canvas";
        stage().replaceChildren(c);
        box.querySelectorAll("[data-zoom-step]").forEach((b) => {
          b.disabled = (Number(b.dataset.zoomStep) < 0 && at === 0) || (Number(b.dataset.zoomStep) > 0 && at === sheets.length - 1);
        });
      };
      /* Drawn again at printing resolution rather than the thumbnail blown
         up, or the proof would be of the preview's own softness rather than
         of the sheet. At 300 dpi — the same resolution the studio's own file
         is made at — so what is read here is what prints. Every sheet is
         drawn, so stepping between them is instant. */
      renderPortfolioPdfPages(buildSpec(), { dpi: 300, watermark: !covered(), cache })
        .then((pages) => { sheets = pages.map((p) => p.canvas); show(); })
        .catch(() => { stage().innerHTML = `<p class="pp-hint is-warn">That sheet could not be drawn at full size. The preview beneath is unaffected.</p>`; });
      const close = () => { box.remove(); document.removeEventListener("keydown", onKey); };
      const onKey = (e) => {
        if (e.key === "Escape") { close(); return; }
        if (e.key === "ArrowLeft") { at--; show(); }
        if (e.key === "ArrowRight") { at++; show(); }
      };
      box.addEventListener("click", (e) => {
        if (e.target === box || e.target.closest("[data-zoom-close]")) { close(); return; }
        const step = e.target.closest("[data-zoom-step]");
        if (step && !step.disabled) { at += Number(step.dataset.zoomStep); show(); }
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(box);
    }

    /* The cover's look, offered under the cover itself in the preview. It was
       only ever on the picking screen, where the cover is a thumbnail and a
       switch: the client chooses "Framed" without being able to see what
       framed does, then finds out a page later. Here the cover is drawn full
       size beside the pages, so the choice is made while looking at it. */
    function coverStyleSegHtml() {
      if (!admin) return "";
      const on = state.coverStyle || "full";
      const looks = [["full", "Full"], ["framed", "Framed"], ["split", "Split ½"], ["split-wide", "Split ¾"]];
      return `<div class="pp-seg pp-cover-look" role="radiogroup" aria-label="Cover look">
        ${looks.map(([v, label]) => `<button type="button" role="radio" data-sheet-cover-style="${v}" aria-checked="${v === on}">${label}</button>`).join("")}
      </div>`;
    }

    /* Changing the page count changes the room, never the contents. Fewer
       pages can leave the client holding more photographs than now fit, and
       only then does anything come off — from the back, and it is said out
       loud. Nothing is ever added. */
    function setPages(n) {
      if (n === state.pages) return;
      state.pages = n;
      const dropped = trimPicks();
      syncPages();
      syncPick(dropped.length
        ? `${state.pages} page${state.pages > 1 ? "s" : ""} holds ${capacity()}, so ${dropped.length} came off the end.`
        : "");
    }

    /* How many photographs one page carries, set by hand in the preview. The
       total is fixed by what the client picked, so giving this page more takes
       it from the others rather than asking for photographs that aren't
       there. */
    function setOnPage(i, n) {
      // One page has nowhere to move a photograph to, so there is nothing to
      // balance and the row is not offered (see pageCountSegHtml).
      if (state.pages < 2) return;
      if (!canPutOnPage(i, n) || perPage()[i] === n) return;
      /* This page gets exactly what was asked for and keeps it; the others
         take up the difference (see rebalanced), so a page the client set
         earlier is disturbed as little as possible and 1 + 3 + 4 survives
         being built one number at a time. */
      const arr = rebalanced(i, n);
      if (!arr) return;  // not a split these photographs can make
      state.perPage = arr;
      /* Deliberately no syncPick here. This is only ever reached from the
         preview, whose caller redraws the sheets; syncPick speaks to the
         picker's tiles and footer, which the preview has replaced. Calling it
         threw on a null element, and the throw landed before the redraw — so
         asking page 1 for four photographs appeared to do nothing at all. */
    }

    /* Whether this page can hold n — which is only ever about whether the
       OTHER pages can take the rest, each of them holding between one
       photograph and six. Every photograph the client picked is printed, so
       the numbers across the pages always add up to what they chose: with
       nine picked over two pages that allows 3+6, 4+5, 5+4 and 6+3, and asking
       for two would leave seven on the other page, which is why two is offered
       greyed rather than silently doing nothing. To reach 2 + 4 the client
       takes photographs out — which is what the × on each one is for. */
    const canPutOnPage = (i, n) => {
      if (n < 1 || n > PORTFOLIO_PAGE_MAX) return false;
      /* Whatever this page already holds is, by definition, possible. Without
         this the row could grey out its own current answer — an arrangement
         built before the places rule, or reopened from a save, can cost a page
         seven places, and the control then refused the state it was sitting
         in. A switch that denies where it already is, is a switch that lies. */
      if (perPage()[i] === n) return true;
      const others = state.pages - 1;
      const rest = state.count - n;
      if (rest < others || rest > PORTFOLIO_PAGE_MAX * others) return false;
      // And it has to fit as PLACES: three landscapes fill a page on their own.
      return splitFits(rebalanced(i, n));
    };

    /* The split that asking page i for n photographs would produce: this page
       gets what it asked for, the others take the difference from the back
       forwards. Worked out here so the row of numbers can grey out an ask
       before the client makes it, rather than appearing to ignore them. */
    const rebalanced = (i, n) => {
      const arr = perPage().slice();
      if (arr.length !== state.pages) return null;
      arr[i] = n;
      let diff = state.count - arr.reduce((a, b) => a + b, 0);
      for (let pass = 0; pass < 2 && diff !== 0; pass++) {
        for (let j = arr.length - 1; j >= 0 && diff !== 0; j--) {
          if (j === i) continue;
          if (diff > 0) { const add = Math.min(PORTFOLIO_PAGE_MAX - arr[j], diff); arr[j] += add; diff -= add; }
          else { const cut = Math.min(arr[j] - 1, -diff); arr[j] -= cut; diff += cut; }
        }
      }
      return diff === 0 ? arr : null;
    };

    /* There is deliberately nothing here that picks a photograph. The screen
       used to top itself up to the count — which is why choosing a page count
       ticked photographs the client had never looked at. Every photograph on
       these pages is one the client tapped. */

    // Takes photographs off the end until they fit the room, never the big
    // photo. Returns their pose names, so the client is told what went.
    function trimPicks() {
      const dropped = [];
      while (usedPlaces() > allPlaces() && picked().length > 0) {
        const drop = picked().filter((s) => s.id !== state.lead).pop();
        if (!drop) break;
        state.picks.delete(drop.id);
        dropped.unshift(drop.label);
      }
      return dropped;
    }

    // The cover photo comes off the pages, so the room shrinks by one and the
    // client may now be holding one photograph too many.
    function fitCountToPhotos(note) {
      trimPicks();
      syncPages();
      return note;
    }

    /* Step 2: preview, then pay (clients) or download (studio, or once paid). */
    function showPreview(focus) {
      const canDownload = covered();
      const payable = !canDownload && !lookOnly;
      // A visitor who can't take the clean PDF (sales closed, or not paid yet)
      // can still take the pages away as PNG images, watermark and all: one
      // image per page, so a cover and two pages are three files.
      const freePng = !admin && !canDownload;
      const sheets = state.pages + (state.cover ? 1 : 0);
      const pngs = sheets > 1 ? "images" : "an image";
      const upiLink = portfolioUpiLink(sale.upiId, price, state.ref);
      /* Two panes, so the sheet can be the subject. It used to be a single
         column with the controls stacked above it, which put a row of
         segmented pills where the eye lands and left the thing being made the
         smallest object on the screen. Now the sheets take the width they
         deserve and every control stands in a rail beside them. */
      body.innerHTML = `
        <div class="pp-work${admin ? " is-studio" : " is-client"}">
        <div class="pp-stage">
                <div class="pp-preview" aria-live="polite"><p class="pp-rendering">Drawing your ${state.pages > 1 || state.cover ? "pages" : "page"}…</p></div>
        <p class="pp-hint" id="ppTagsNote" hidden></p>
        <div class="pp-strip">
          <div class="pp-strip-head">
            <span class="pp-label" id="ppOrderLabel">Photo order</span>
            <p class="pp-hint pp-tap-hint">Drag to reorder · tap to move or zoom</p>
          </div>
          <ol class="pp-order" id="ppOrder" aria-labelledby="ppOrderLabel"></ol>
        </div>
        </div>
        <aside class="pp-rail">
        ${admin && (state.fromSaved || resumedNote) ? `<div class="pp-resumed" role="status">
          <span>${state.fromSaved ? (autoOpened ? resumedWords() : `Open: “${esc(state.fromSaved.name)}”.`) : resumedWords()}</span>
          <button type="button" class="pp-link" id="ppNewOne">Start a new one</button>
        </div>` : ""}
        <div class="pp-arrange" id="ppArrange">
          <!-- Grouped, because nine rows of pills in a row is a list and not a
               design. Each group says what it is about, and they run in the
               order the studio thinks in: what is on screen, how the page is
               laid out, what the photographs are called, what the lines at
               the foot do. Studio's ask, Sep 2026: it had stopped feeling
               like one thing. -->
          <section class="pp-group">
            <h4 class="pp-group-name">On screen</h4>
            <div id="ppSheetView"></div>
          </section>
          <section class="pp-group" data-group="layout">
            <h4 class="pp-group-name">Layout</h4>
            ${admin ? "" : `<div class="pp-seg" role="radiogroup" aria-label="Layout" id="ppLayoutSeg" data-forsheet="pages" hidden>
              <span class="pp-seg-cap" aria-hidden="true">Sizes</span>
              <button type="button" role="radio" data-layout="lead">One big photo</button>
              <button type="button" role="radio" data-layout="equal">All the same size</button>
            </div>`}
            ${admin ? `<div class="pp-seg" role="radiogroup" aria-label="Rows" id="ppRowsSeg" data-forsheet="pages" hidden></div>` : ""}
            <!-- The same control, and the same four ratios, as the portfolio
                 book: asked for on both builders (Sep 24 2026). The words stay
                 on the buttons because these drawings stand for a SIZE, and a
                 15px picture cannot say a size on its own. -->
            <div class="pp-seg pp-seg-words" role="radiogroup" aria-label="Space between photographs" id="ppGapSeg" data-forsheet="pages">
              <span class="pp-seg-cap" aria-hidden="true">Air</span>
              ${PDF_GAP_LABEL.map(([k, n]) => `<button type="button" role="radio" data-gap="${k}" aria-checked="${state.spacing === k}" title="Space between photographs: ${esc(n)}" aria-label="Space between photographs: ${esc(n)}">${iconBtn(`gap${n}`, n)}</button>`).join("")}
            </div>
          </section>
${admin ? `
          <!-- Whether a PAGE names its poses is asked on the page itself;
               where that name sits is one answer for the whole PDF. -->
          <section class="pp-group" data-group="labels">
            <h4 class="pp-group-name">Pose labels</h4>
            <div class="pp-seg" role="radiogroup" aria-label="Where the pose label sits" id="ppTagPlaceSeg" data-forsheet="pages" hidden>
              <span class="pp-seg-cap" aria-hidden="true">Sits</span>
              <button type="button" role="radio" data-tag-place="in" title="On the photograph" aria-label="On the photograph">${iconBtn("labelOn", "On the photo")}</button>
              <button type="button" role="radio" data-tag-place="below" title="Below the photograph" aria-label="Below the photograph">${iconBtn("labelBelow", "Below")}</button>
              <button type="button" role="radio" data-tag-place="above" title="Above the photograph" aria-label="Above the photograph">${iconBtn("labelAbove", "Above")}</button>
            </div>
            <div class="pp-seg" role="radiogroup" aria-label="How the pose label lines up" id="ppTagAlignSeg" data-forsheet="pages" hidden>
              <span class="pp-seg-cap" aria-hidden="true">Lines up</span>
              <button type="button" role="radio" data-tag-align="left" title="Label to the left" aria-label="Label to the left">${iconBtn("alignLeft", "Left")}</button>
              <button type="button" role="radio" data-tag-align="center" title="Label centred" aria-label="Label centred">${iconBtn("alignCentre", "Centre")}</button>
              <button type="button" role="radio" data-tag-align="right" title="Label to the right" aria-label="Label to the right">${iconBtn("alignRight", "Right")}</button>
            </div>
          </section>
          <!-- The model's name at the top of each page: the cover has it, so the pages may leave it off, and it may
               line up to either side or the middle (Dec 2026, the owner). -->
          <section class="pp-group" data-group="name">
            <h4 class="pp-group-name">Name on the pages</h4>
            <div data-forsheet="pages" id="ppNameOnWrap">
              <label class="pp-switch"><input type="checkbox" id="ppNameOn"${state.nameOn !== false ? " checked" : ""}${state.cover ? "" : " disabled"} /><span class="pp-switch-track" aria-hidden="true"></span><span>Name at the top of each page</span></label>
              <p class="pp-hint" id="ppNameHint">${state.cover ? "The cover has the name already. Off leaves it off the pages after it." : "Add a cover page and the name can be left off the pages: with no cover they are the only place it prints."}</p>
            </div>
            <div class="pp-seg" role="radiogroup" aria-label="Where the name lines up" id="ppNameAlignSeg" data-forsheet="pages">
              <span class="pp-seg-cap" aria-hidden="true">Name</span>
              <button type="button" role="radio" data-name-align="left" title="Name to the left" aria-label="Name to the left">${iconBtn("alignLeft", "Left")}</button>
              <button type="button" role="radio" data-name-align="centre" title="Name in the middle" aria-label="Name in the middle">${iconBtn("alignCentre", "Centre")}</button>
              <button type="button" role="radio" data-name-align="right" title="Name to the right" aria-label="Name to the right">${iconBtn("alignRight", "Right")}</button>
            </div>
          </section>
          <!-- The measurements and the contact line, at the foot of page one.
               Two answers, because the studio wanted one centred and the
               other left. -->
          <section class="pp-group" data-group="foot">
            <h4 class="pp-group-name">Lines at the foot</h4>
            <div class="pp-seg" role="radiogroup" aria-label="How the measurements line up" id="ppDetailsAlignSeg" data-forsheet="first">
              <span class="pp-seg-cap" aria-hidden="true">Stats</span>
              <button type="button" role="radio" data-details-align="left" title="Measurements to the left" aria-label="Measurements to the left">${iconBtn("alignLeft", "Left")}</button>
              <button type="button" role="radio" data-details-align="centre" title="Measurements centred" aria-label="Measurements centred">${iconBtn("alignCentre", "Centre")}</button>
              <button type="button" role="radio" data-details-align="right" title="Measurements to the right" aria-label="Measurements to the right">${iconBtn("alignRight", "Right")}</button>
            </div>
            <div class="pp-seg" role="radiogroup" aria-label="How the contact line lines up" id="ppContactAlignSeg" data-forsheet="first">
              <span class="pp-seg-cap" aria-hidden="true">Contact</span>
              <button type="button" role="radio" data-contact-align="left" title="Contact line to the left" aria-label="Contact line to the left">${iconBtn("alignLeft", "Left")}</button>
              <button type="button" role="radio" data-contact-align="centre" title="Contact line centred" aria-label="Contact line centred">${iconBtn("alignCentre", "Centre")}</button>
              <button type="button" role="radio" data-contact-align="right" title="Contact line to the right" aria-label="Contact line to the right">${iconBtn("alignRight", "Right")}</button>
            </div>
            ${admin ? `<div id="ppStatsOnWrap" data-forsheet="first">${statChipsHtml()}</div>` : ""}
            ${admin ? `<div id="ppContactOnWrap" data-forsheet="first">${contactChipsHtml()}</div>` : ""}
          </section>
          <!-- The studio's name, mark and foot on every page: on, as every PDF has had them, until the studio turns it off for
               one PDF (v620). The faint name across a free preview is the lock on that copy and is not part of this. -->
          <section class="pp-group" data-group="brand">
            <h4 class="pp-group-name">Studio branding</h4>
            <div data-forsheet="any">
              <label class="pp-switch"><input type="checkbox" id="ppBrandOn"${state.branding !== false ? " checked" : ""} /><span class="pp-switch-track" aria-hidden="true"></span><span>nerdyphotographer.in on every page</span></label>
              <p class="pp-hint">The studio name and mark at the top, and the credit, booking link and one line about the studio at the foot. Off leaves them out of this PDF only.</p>
            </div>
          </section>
          ` : ""}
        </div>
        <!-- The same two fields as the photo picker. They print on the first
             page, so they belong where you can watch that page redraw. -->
        <details class="pp-more"${state.location || state.phone ? " open" : ""}>
          <summary>Add location or phone — both optional</summary>
          <div class="pp-more-fields">
            <label><span class="pp-sr">Based in</span><input type="text" id="ppLocation" maxlength="40" placeholder="Based in (optional)" value="${esc(state.location)}" /></label>
            <label><span class="pp-sr">Phone</span><input type="tel" id="ppPhone" maxlength="20" placeholder="Phone (optional)" value="${esc(state.phone)}" /></label>
          </div>
          <p class="pp-hint">Fill in either, both or neither — they are independent. ${admin ? "Printed on your PDF only, never saved." : "Never saved. The phone prints on the PDF you pay for; the free preview shows “on your PDF” in its place."}</p>
        </details>
        ${payable ? `
          <p class="pp-hint">Free with the watermark, as ${pngs}. Pay below for the PDF without it.</p>
          <div id="ppReady" class="pp-ready"></div>
          <div class="pp-pay">
            <div>
              <p class="pp-pay-title">${state.madeKey ? `This is a new PDF. Pay ₹${price} to download it` : `Pay ₹${price} to download`}</p>
              <p class="pp-hint">${state.madeKey ? "Your payment went on the PDF you downloaded. Undo your change to download that one again." : "The preview is watermarked. The PDF you download isn't."}</p>
            </div>
            ${coarse ? `<a class="btn btn-dark btn-block pp-upi-open" href="${esc(upiLink)}">Pay ₹${price} in your UPI app</a>` : ""}
            <div class="pp-pay-grid">
              <canvas class="pp-qr" id="ppQr" width="1" height="1" role="img" aria-label="UPI QR code for ₹${price}"></canvas>
              <ol class="pp-steps">
                <li>${coarse ? "Tap the button above, or scan the code from another phone." : "Scan the code with any UPI app on your phone."} It pays ₹${price} to <span class="pp-upi">${esc(sale.upiId)}</span>.</li>
                <li>Once paid, find the 12-digit UPI reference number on your receipt. Apps call it UTR or UPI Ref No.</li>
                <li>Enter it below with your email to unlock the download.</li>
              </ol>
            </div>
            <div class="pp-pay-fields">
              <label class="pp-field"><span class="pp-label">Your email</span><input type="email" id="ppEmail" autocomplete="email" inputmode="email" placeholder="name@example.com" value="${esc(state.email)}" /></label>
              <label class="pp-field"><span class="pp-label">UPI reference number</span><input type="text" id="ppUtr" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="12 digits" value="${esc(state.utr)}" /></label>
            </div>
            <p class="pp-error" id="ppPayError" role="alert" hidden></p>
            <button type="button" class="btn btn-dark btn-block" id="ppUnlock">I've paid: unlock the download</button>
            <p class="pp-fine">One payment unlocks one PDF. Your payment goes straight to the studio, which matches every reference number against its bank.</p>
          </div>
        ` : `
        ${admin ? `
          ${savedBoxHtml(true, true)}
          <!-- Opened as a sheet of its own rather than unrolled in the rail:
               it is a table of five controls a row, and in a 286px column it
               was cut off at the edge with a sideways scroll to reach the
               rest. The rail keeps the handle; the editor gets the room. -->
          <details class="pp-panel pp-type" id="ppTypePanel">
            <summary>Type &amp; border</summary>
            <p class="pp-type-note">Every line of the page. Sizes are millimetres. This changes every portfolio PDF from now on, not just this one — it is saved on this device, and goes live the next time you publish from Calendar.</p>
            <div id="ppTypeRows"></div>
            <div id="ppBorderRow"></div>
            <button type="button" class="pp-sample-btn" id="ppTypeReset">↺ Put every line back to the original</button>
          </details>` : ""}
          <p class="pp-hint${admin ? " pp-hint-sample" : ""}">${admin ? `<span>Yours is free of the watermark. To send a sample with it:</span> <span class="pp-sample-actions"><button type="button" class="pp-sample-btn" id="ppDownloadMarked" data-download>Watermarked PDF</button><button type="button" class="pp-sample-btn" id="ppDownloadMarkedPng" data-download>Watermarked PNG${sheets > 1 ? "s" : ""}</button></span>` : lookOnly ? `Free to download with the watermark, as ${pngs}. ${lookMail ? `To buy the PDF without it${price ? ` for ₹${price}` : ""}, email ${lookMail} with your PNG or a screenshot of this preview.` : "The PDF without it isn't on sale yet."}` : price ? "Reference received — the studio checks it against its bank, and a copy is on its way to your email. It pays for one PDF with no watermark: once you've saved it, changing the photos or layout means paying again." : "Free to download."}</p>
          <div id="ppReady" class="pp-ready"></div>
        `}
        </aside>
        </div>
      `;
      foot.innerHTML = `
        <button type="button" class="btn btn-ghost" id="ppBack">← Change photos</button>
        ${canDownload && admin ? `<button type="button" class="btn btn-ghost" id="ppDownloadPng" data-download>Download PNG</button>` : ""}
        ${freePng ? `<button type="button" class="btn ${payable ? "btn-ghost" : "btn-dark"}" id="ppDownloadFreePng" data-download>Download ${sheets > 1 ? `${sheets} images` : "image"}</button>` : ""}
        ${canDownload ? `<button type="button" class="btn btn-dark" id="ppDownload" data-download>Download PDF</button>` : ""}
      `;
      foot.querySelector("#ppBack").addEventListener("click", showPick);
      const newOne = body.querySelector("#ppNewOne");
      if (newOne) newOne.addEventListener("click", startFresh);
      const dl = foot.querySelector("#ppDownload");
      if (dl) dl.addEventListener("click", () => download(dl));
      // The clean PNG is the studio's: one image per page, for Instagram and
      // WhatsApp, where a PDF cannot be posted. Clients buy the PDF; the PNG
      // they can take is the watermarked one.
      const dlPng = foot.querySelector("#ppDownloadPng");
      if (dlPng) dlPng.addEventListener("click", () => download(dlPng, false, "png"));
      const dlFreePng = foot.querySelector("#ppDownloadFreePng");
      if (dlFreePng) dlFreePng.addEventListener("click", () => download(dlFreePng, true, "png"));
      // Changing any of it redraws the page underneath, so a choice is judged
      // against the real thing rather than described.
    /* Wired on whichever screen raised the list. The picking screen has
       no save row — there is nothing arranged yet to name — so the save
       handler is attached only when the button is actually there. */

      /* Listened for on the body, not on the preview: the control stands in
         the rail beside the sheets, so a listener on .pp-preview never saw
         its clicks and choosing a single sheet did nothing at all. */
      body.addEventListener("click", (e) => {
        const view = e.target.closest("[data-sheet-view]");
        if (!view) return;
        const want = view.dataset.sheetView;
        if (String(state.sheetView) === want) return;
        state.sheetView = want === "all" ? "all" : Number(want);
        drawPreview();
      });

      wireSavedPortfolios();

      const typePanel = body.querySelector("#ppTypePanel");
      if (typePanel) {
        typePanel.querySelector("summary").addEventListener("click", (e) => {
          // Never unrolled in place: it opens with the width its rows need.
          if (typePanel.closest(".pp-type-backdrop")) return;
          e.preventDefault();
          showTypeSheet();
        });
      }

      const typeHost = body.querySelector("#ppTypeRows");
      const borderHost = body.querySelector("#ppBorderRow");
      if (typeHost && typeof window.renderPdfTypeEditor === "function") {
        window.renderPdfTypeEditor(typeHost);
        window.renderPdfBorderEditor(borderHost);
        const persist = () => {
          const cur = getPortfolioPdfSettings();
          const next = {
            ...cur,
            type: window.readPdfTypeEditor(typeHost) || cur.type,
            border: window.readPdfBorderEditor(borderHost) || cur.border
          };
          try { localStorage.setItem("wps_portfolio_pdf", JSON.stringify(next)); } catch (e) {}
          if (typeof window.stampPortfolioPdfSetting === "function") window.stampPortfolioPdfSetting();
          showPreview();
          const reopened = body.querySelector(".pp-type");
          if (reopened) reopened.open = true;
        };
        const panel = body.querySelector(".pp-type");
        panel.addEventListener("change", persist);
        body.querySelector("#ppTypeReset").addEventListener("click", () => {
          const cur = getPortfolioPdfSettings();
          try {
            localStorage.setItem("wps_portfolio_pdf", JSON.stringify({ ...cur, type: window.defaultPdfType(), border: { ...window.DEFAULT_PDF_BORDER } }));
          } catch (e) {}
          if (typeof window.stampPortfolioPdfSetting === "function") window.stampPortfolioPdfSetting();
          showPreview();
          const reopened = body.querySelector(".pp-type");
          if (reopened) reopened.open = true;
        });
      }
      const marked = body.querySelector("#ppDownloadMarked");
      if (marked) marked.addEventListener("click", () => download(marked, true));
      const markedPng = body.querySelector("#ppDownloadMarkedPng");
      if (markedPng) markedPng.addEventListener("click", () => download(markedPng, true, "png"));
      if (payable) {
        body.querySelector("#ppEmail").addEventListener("input", (e) => { state.email = e.target.value; });
        body.querySelector("#ppUtr").addEventListener("input", (e) => { state.utr = e.target.value; });
        body.querySelector("#ppUnlock").addEventListener("click", unlock);
        const qr = body.querySelector("#ppQr");
        drawUpiQr(qr, upiLink).catch((err) => { console.warn("UPI QR failed:", err); qr.hidden = true; });
      }

      body.querySelector("#ppOrder").addEventListener("click", (e) => {
        // Move or zoom, from the keyboard as well as by tapping the preview.
        const adjust = e.target.closest("[data-adjust]");
        if (adjust) {
          const id = adjust.dataset.adjust;
          const canvasPhoto = (body.querySelector(".pp-preview canvas") || {})._photos || [];
          const frame = canvasPhoto.find((f) => f.id === id);
          if (frame) showAdjust(frame);
          else {
            // The preview may not have drawn its frames yet; Adjust needs one,
            // so wait for the redraw rather than opening on nothing.
            const wait = setInterval(() => {
              const fr = ((body.querySelector(".pp-preview canvas") || {})._photos || []).find((f) => f.id === id);
              if (fr) { clearInterval(wait); showAdjust(fr); }
            }, 120);
            setTimeout(() => clearInterval(wait), 4000);
          }
          return;
        }
        // Which photo is the big one, chosen here as well as with the star in
        // the contact sheet: the page below shows what "big" means, and going
        // back to the sheet to change it is a trip for nothing.
        const star = e.target.closest("[data-make-big]");
        if (star) {
          const starId = star.closest("[data-id]").dataset.id;
          const wasCoveredLead = covered();
          if (!makeBigOnItsOwnPage(starId)) return;
          if (covered() !== wasCoveredLead) { showPreview(); return; }
          syncOrder();
          drawPreview();
          return;
        }
        const btn = e.target.closest("[data-move]");
        if (!btn || btn.disabled) return;
        const id = btn.closest("[data-id]").dataset.id;
        const step = Number(btn.dataset.move);
        const wasCovered = covered();
        if (!movePhoto(id, step)) return;
        // Moving off the PDF already paid for (or back onto it) swaps the
        // download for the payment step, or back.
        if (covered() !== wasCovered) { showPreview({ id, step }); return; }
        syncOrder({ id, step });
        drawPreview();
      });
      body.querySelector("#ppOrder").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-wide]");
        if (!btn) return;
        const id = btn.dataset.wide;
        const wasCovered = covered();
        // Whatever it is doing now, ask for the other thing.
        state.span[id] = lastWide.has(id) ? 1 : 2;
        if (covered() !== wasCovered) { showPreview(); return; }
        drawPreview();
      });

      /* Taking a photograph out, from the preview, where the client can see
         what it was doing. The pages hold what was picked, so one fewer
         photograph is one fewer place — which is also how a client reaches a
         smaller arrangement like 2 + 4 when they had picked nine. */
      body.querySelector("#ppOrder").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-remove]");
        if (!btn) return;
        const id = btn.dataset.remove;
        if (state.count - 1 < minPicks()) {
          flashOrderNote(`Every page needs a photograph, so ${state.pages} page${state.pages > 1 ? "s" : ""} cannot go below ${minPicks()}.`);
          return;
        }
        const wasCovered = covered();
        state.picks.delete(id);
        state.order = state.order.filter((x) => x !== id);
        if (state.lead === id) state.lead = defaultLead();
        syncPages();
        if (covered() !== wasCovered) { showPreview(); return; }
        syncLayout(); syncOrder(); drawPreview();
      });

      /* Swapping one photograph for one that is not in the PDF, in place: the
         newcomer takes the same position, so an arrangement the client has
         already built is not disturbed by changing their mind about one
         picture. */
      body.querySelector("#ppOrder").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-swap]");
        if (!btn) return;
        showSwapChooser(btn.dataset.swap);
      });
      /* Air between the photographs. Both the studio and the client have this
         one, but it is still looked for rather than assumed — every other seg
         here that was wired without a guard took the client's whole preview
         down the first time the markup was gated. */
      const seg_GapSeg = body.querySelector("#ppGapSeg");
      if (seg_GapSeg) seg_GapSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-gap]");
        if (!btn || btn.dataset.gap === state.spacing) return;
        const wasCovered = covered();
        state.spacing = btn.dataset.gap;
        seg_GapSeg.querySelectorAll("[data-gap]").forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
        // A different gutter is a different PDF (see specKey), so changing it
        // after paying swaps the download back for the payment step, exactly
        // as moving a photograph does.
        if (covered() !== wasCovered) { showPreview(); return; }
        drawPreview();
      });
      /* Only the studio has this one, so it may not be on the page.
         Gating the markup without gating the wiring threw on null and
         took the client's whole preview down with it. */
      const seg_TagPlaceSeg = body.querySelector("#ppTagPlaceSeg");
      if (seg_TagPlaceSeg) seg_TagPlaceSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-tag-place]");
        if (!btn || btn.dataset.tagPlace === state.tagPlace) return;
        const wasCovered = covered();
        state.tagPlace = btn.dataset.tagPlace;
        // Where the labels sit makes a different PDF (see specKey), so
        // changing it after paying swaps the download back for the payment
        // step, exactly as moving a photograph does.
        if (covered() !== wasCovered) { showPreview(); return; }
        drawPreview();
      });
      /* Only the studio has this one, so it may not be on the page.
         Gating the markup without gating the wiring threw on null and
         took the client's whole preview down with it. */
      wireContactChips();
      wireStatChips();
      wireBrandSwitch();
      wireNameControls();
      const seg_ContactAlignSeg = body.querySelector("#ppContactAlignSeg");
      if (seg_ContactAlignSeg) seg_ContactAlignSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-contact-align]");
        if (!btn || btn.dataset.contactAlign === state.contactAlign) return;
        const wasCovered = covered();
        state.contactAlign = btn.dataset.contactAlign;
        if (covered() !== wasCovered) { showPreview(); return; }
        syncDetailsAlign();
        drawPreview();
      });
      const seg_DetailsAlignSeg = body.querySelector("#ppDetailsAlignSeg");
      if (seg_DetailsAlignSeg) seg_DetailsAlignSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-details-align]");
        if (!btn || btn.dataset.detailsAlign === state.detailsAlign) return;
        const wasCovered = covered();
        state.statsAlign = btn.dataset.detailsAlign;
        state.detailsAlign = state.statsAlign;
        // A different sheet of paper, so a PDF already paid for is a new one.
        if (covered() !== wasCovered) { showPreview(); return; }
        syncDetailsAlign();
        drawPreview();
      });
      /* Only the studio has this one, so it may not be on the page.
         Gating the markup without gating the wiring threw on null and
         took the client's whole preview down with it. */
      const seg_TagAlignSeg = body.querySelector("#ppTagAlignSeg");
      if (seg_TagAlignSeg) seg_TagAlignSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-tag-align]");
        if (!btn || btn.dataset.tagAlign === state.tagAlign) return;
        const wasCovered = covered();
        state.tagAlign = btn.dataset.tagAlign;
        if (covered() !== wasCovered) { showPreview(); return; }
        drawPreview();
      });
      /* Only the studio has this one, so it may not be on the page.
         Gating the markup without gating the wiring threw on null and
         took the client's whole preview down with it. */
      const seg_RowsSeg = body.querySelector("#ppRowsSeg");
      if (seg_RowsSeg) seg_RowsSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-fewer-on-top]");
        if (!btn || (btn.dataset.fewerOnTop === "true") === state.fewerOnTop) return;
        const wasCovered = covered();
        state.fewerOnTop = btn.dataset.fewerOnTop === "true";
        if (covered() !== wasCovered) { showPreview(); return; }
        syncRows(lastSplits);
        drawPreview();
      });
      // Which shape the pages take. It lives here rather than with the photo
      // picking, because "One big photo" and "All the same size" mean nothing
      // until you can see them: here the page below redraws as you switch.
      /* Only the studio has this one, so it may not be on the page.
         Gating the markup without gating the wiring threw on null and
         took the client's whole preview down with it. */
      const seg_LayoutSeg = body.querySelector("#ppLayoutSeg");
      if (seg_LayoutSeg) seg_LayoutSeg.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-layout]");
        if (!btn || btn.dataset.layout === state.layout) return;
        const wasCovered = covered();
        state.layout = btn.dataset.layout;
        // Answering for the whole PDF clears what individual pages were told,
        // or the control in the rail would appear to do nothing to them.
        state.layouts = [];
        // Big photo pins the big one first in Photo order; All the same size
        // frees it, so the list is rebuilt rather than just redrawn.
        if (covered() !== wasCovered) { showPreview(); return; }
        syncLayout();
        syncOrder();
        drawPreview();
      });
      let detailsTimer = 0;
      body.querySelectorAll("#ppLocation, #ppPhone").forEach((input) => input.addEventListener("input", (e) => {
        state[e.target.id === "ppLocation" ? "location" : "phone"] = e.target.value;
        clearTimeout(detailsTimer);
        detailsTimer = setTimeout(drawPreview, 300);
      }));
      // A tap on a photo in the preview opens it in Adjust photo; a tap on a
      // number under a page changes how many photographs that page carries.
      body.querySelector(".pp-preview").addEventListener("click", (e) => {
        const tagBtn = e.target.closest("[data-page-tags]");
        if (tagBtn) {
          const i = Number(tagBtn.dataset.pageTags);
          const wasCovered = covered();
          state.tags[i] = !tagsPerPage()[i];
          if (covered() !== wasCovered) { showPreview(); return; }
          drawPreview();
          return;
        }
        /* A different photograph for the cover, chosen while looking at the
           cover. It could only be changed back on the picking screen, where
           the cover is a thumbnail — so the one place it is shown at full
           size was the one place it could not be changed. */
        // Where this page's big photograph sits.
        const ba = e.target.closest("[data-page-bigat]");
        if (ba) {
          const i = Number(ba.dataset.pageBigat), want = ba.dataset.bigat || "";
          if (bigAtOf(i) === want) return;
          const wasCovered = covered();
          if (want) state.bigAt[i] = want; else delete state.bigAt[i];
          if (covered() !== wasCovered) { showPreview(); return; }
          drawPreview();
          return;
        }
        // This page's own sizes.
        const pl = e.target.closest("[data-page-layout]");
        if (pl) {
          const i = Number(pl.dataset.pageLayout), want = pl.dataset.layoutVal;
          if (layoutOf(i) === want) return;
          const wasCovered = covered();
          state.layouts[i] = want;
          if (covered() !== wasCovered) { showPreview(); return; }
          syncLayout(); syncOrder(); drawPreview();
          return;
        }
        const zoom = e.target.closest("[data-zoom]");
        if (zoom) { showSheetZoom(Number(zoom.dataset.zoom)); return; }
        if (e.target.closest("[data-swap-cover]")) { showCoverChooser(); return; }
        // The cover's look, chosen while looking at the cover itself.
        const look = e.target.closest("[data-sheet-cover-style]");
        if (look) {
          const want = look.dataset.sheetCoverStyle;
          if (want === state.coverStyle) return;
          state.coverStyle = want;
          drawPreview();
          return;
        }
        // Photographs across this page.
        const across = e.target.closest("[data-page-cols]");
        if (across) {
          const i = Number(across.dataset.pageCols), c = Number(across.dataset.cols);
          if ((colsPerPage()[i] || 0) === c) return;
          const wasCovered = covered();
          state.cols[i] = c;
          if (covered() !== wasCovered) { showPreview(); return; }
          drawPreview();
          return;
        }
        const num = e.target.closest("[data-on-page]");
        if (num) {
          if (num.disabled) return;
          const i = Number(num.dataset.page), n = Number(num.dataset.onPage);
          if (perPage()[i] === n) return;
          const wasCovered = covered();
          // One rule for this, shared with step 1: the total stays exactly
          // what the client picked, and the other pages take up the slack.
          setOnPage(i, n);
          if (covered() !== wasCovered) { showPreview(); return; }
          syncLayout();
          syncOrder();
          drawPreview();
          return;
        }
        const canvas = e.target.closest("canvas");
        if (!canvas || !canvas._photos) return;
        const r = canvas.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width * PDF_PAGE.w;
        const y = (e.clientY - r.top) / r.height * PDF_PAGE.h;
        const hit = canvas._photos.find((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
        if (hit) showAdjust(hit);
      });
      syncLayout();
      syncOrder(focus);
      drawPreview();
    }

    // Draws the preview, and again after every change to the arrangement. A
    // PDF already made from the old arrangement is withdrawn, so what
    // downloads always matches what's on screen.
    function drawPreview() {
      const token = ++renderToken;
      const box = body.querySelector(".pp-preview");
      box.classList.add("is-busy");
      const ready = body.querySelector("#ppReady");
      if (ready) ready.replaceChildren();
      dropFiles();
      renderPortfolioPdfPages(buildSpec(), { dpi: 72, watermark: !covered(), cache }).then((pages) => {
        if (token !== renderToken) return;
        box.classList.remove("is-busy");
        // A cover is page nought: it has no count of its own.
        const offset = state.cover ? 1 : 0;
        /* Only the chosen sheet is put on screen. The full set is still built
           and still measured — the tag notes, the splits and the Wide badges
           all read from every page — so hiding one changes what is shown and
           nothing about what is known. */
        const shown = (i) => state.sheetView === "all" || String(state.sheetView) === String(i);
        box.replaceChildren(...pages.map((p, i) => {
          p.canvas._photos = p.photos;
          p.canvas.setAttribute("role", "img");
          p.canvas.setAttribute("aria-label", i < offset ? "Preview of the cover" : `Preview of page ${i - offset + 1}`);
          const item = document.createElement("figure");
          item.className = "pp-sheet-item";
          item.appendChild(p.canvas);
          const cap = document.createElement("figcaption");
          cap.className = "pp-sheet-cap";
          cap.innerHTML = i < offset
            ? `<span class="pp-sheet-head"><span class="pp-sheet-name">Cover</span>${zoomBtnHtml(i)}<button type="button" class="pp-sheet-swap" data-swap-cover aria-label="Use a different photograph for the cover" title="Use a different photograph">${iconBtn("swap", "Change")}</button></span>${coverStyleSegHtml()}`
            : `<span class="pp-sheet-head"><span class="pp-sheet-name">Page ${i - offset + 1}</span>${zoomBtnHtml(i)}${pageTagsBtnHtml(i - offset, p)}</span>${pageCountSegHtml(i - offset)}${pageLayoutSegHtml(i - offset)}${pageBigAtSegHtml(i - offset, (p.canvas && p.canvas._photos || []).length)}${pageColsSegHtml(i - offset, (p.canvas && p.canvas._photos || []).length)}`;
          item.appendChild(cap);
          item.hidden = !shown(i);
          return item;
        }));
        box.classList.toggle("is-single", state.sheetView !== "all");
        const viewHost = body.querySelector("#ppSheetView");
        if (viewHost) viewHost.innerHTML = sheetViewSegHtml(pages.length);
        syncRailForSheet();
        box.classList.toggle("two", pages.length === 2);
        box.classList.toggle("three", pages.length === 3);
        box.classList.toggle("four", pages.length > 3);
        lastSplits = pages.map((p) => p.equalRows).filter(Boolean);
        lastWide = new Set(pages.flatMap((p) => p.wide || []));
        syncRows(lastSplits);
        syncWide();
        syncTags(pages.slice(state.cover ? 1 : 0));
      }).catch((err) => {
        console.warn("Portfolio preview failed:", err);
        if (token !== renderToken) return;
        box.classList.remove("is-busy");
        box.innerHTML = `<p class="pp-rendering">Couldn't draw the preview. Check your connection and try again.</p>`;
      });
    }

    /* Adjust photo: one photo large, in the exact shape of its frame. Dragging
       moves it and zoom crops closer. It changes this PDF only; every photo
       starts from the focus point saved in Upload. */
    function showAdjust(frame) {
      const slot = slots.find((s) => s.id === frame.id);
      if (!slot) return;
      const token = ++renderToken;
      const saved = () => ({ ...photoFocus(slot.photo), zoom: 1 });
      const a = { ...(state.adjust[slot.id] || saved()) };
      const clamp01 = (v) => Math.min(1, Math.max(0, v));
      body.innerHTML = `
        <div class="pp-adjust">
          <p class="pp-hint">Drag the photo to move it in its frame. Zoom in to crop closer, or fit the whole photo in — the paper shows around it.</p>
          <div class="pp-adjust-stage"><canvas class="pp-adjust-canvas" role="img" aria-label="${esc(slot.name)}, as the PDF crops it"></canvas></div>
          <label class="pp-adjust-zoom"><span class="pp-label">Zoom</span><input type="range" id="ppZoom" min="${PDF_MIN_ZOOM}" max="${PDF_MAX_ZOOM}" step="0.01" value="${a.zoom}" /><output id="ppZoomVal"></output></label>
          <!-- The frame is a fixed shape and most photographs are not, so
               filling it always cuts something off. This is how the client
               keeps all of it. -->
          <div class="pp-adjust-fits">
            <button type="button" class="btn btn-ghost pp-adjust-fit" id="ppFitWhole">Fit the whole photo</button>
            <button type="button" class="btn btn-ghost pp-adjust-fit" id="ppFillFrame">Fill the frame</button>
          </div>
        </div>
      `;
      foot.innerHTML = `
        <button type="button" class="btn btn-ghost" id="ppAdjustReset">Reset</button>
        <button type="button" class="btn btn-dark" id="ppAdjustDone">Done</button>
      `;
      const stage = body.querySelector(".pp-adjust-stage");
      const canvas = body.querySelector(".pp-adjust-canvas");
      const zoom = body.querySelector("#ppZoom");
      const zoomVal = body.querySelector("#ppZoomVal");
      let img = null, queued = false, drag = null;

      // The frame's shape, as large as the sheet allows.
      let cw = Math.min(stage.clientWidth || 320, 520), ch = cw * frame.h / frame.w;
      const maxH = Math.max(240, window.innerHeight * 0.5);
      if (ch > maxH) { ch = maxH; cw = ch * frame.w / frame.h; }
      const dpr = window.devicePixelRatio || 1;
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);

      // The crop drawPdfPhoto makes: cover the frame, times the zoom, anchored
      // at the focus point. Worked out in screen pixels.
      // Mirrors drawPdfPhoto exactly, in screen pixels: the photograph drawn
      // whole at a scale, and placed — panned by the focus point while it
      // overflows the frame, centred once it no longer does.
      const crop = () => {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const scale = Math.max(cw / iw, ch / ih) * a.zoom;
        return { iw, ih, scale, dw: iw * scale, dh: ih * scale };
      };
      // Where this photograph stops being cropped at all, in this frame.
      const fitZoom = () => img ? pdfFitZoom(img.naturalWidth || img.width, img.naturalHeight || img.height, cw, ch) : 1;
      const draw = () => {
        queued = false;
        const fz = fitZoom();
        zoomVal.textContent = a.zoom <= fz + 0.001 ? "Whole photo" : `${a.zoom.toFixed(1)}×`;
        if (!img) return;
        const c = crop();
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        const k = canvas.width / cw;   // device pixels per CSS pixel
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // The paper the client will actually get, behind a photograph that no
        // longer reaches the frame's edges.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const dx = c.dw > cw ? -(c.dw - cw) * a.x : (cw - c.dw) / 2;
        const dy = c.dh > ch ? -(c.dh - ch) * a.y : (ch - c.dh) / 2;
        ctx.drawImage(img, dx * k, dy * k, c.dw * k, c.dh * k);
      };
      const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
      // Moves the photo by screen pixels: dragging it right shows more of its
      // left. A photograph that fits entirely has nothing hidden to pan to.
      const nudge = (from, dx, dy) => {
        const c = crop();
        if (c.dw - cw > 0.5) a.x = clamp01(from.x - dx / (c.dw - cw));
        if (c.dh - ch > 0.5) a.y = clamp01(from.y - dy / (c.dh - ch));
        redraw();
      };
      const setZoom = (z) => {
        a.zoom = Math.min(PDF_MAX_ZOOM, Math.max(fitZoom(), z));
        zoom.value = String(a.zoom);
        redraw();
      };

      canvas.addEventListener("pointerdown", (e) => {
        if (!img) return;
        canvas.setPointerCapture(e.pointerId);
        drag = { px: e.clientX, py: e.clientY, x: a.x, y: a.y };
      });
      canvas.addEventListener("pointermove", (e) => { if (drag) nudge(drag, e.clientX - drag.px, e.clientY - drag.py); });
      const stop = () => { drag = null; };
      canvas.addEventListener("pointerup", stop);
      canvas.addEventListener("pointercancel", stop);
      canvas.addEventListener("wheel", (e) => {
        if (!img) return;
        e.preventDefault();
        setZoom(a.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
      }, { passive: false });
      zoom.addEventListener("input", () => setZoom(Number(zoom.value)));
      // Every bit of the photograph, with paper around it; and the opposite,
      // which is what the frame does on its own.
      body.querySelector("#ppFitWhole").addEventListener("click", () => setZoom(fitZoom()));
      body.querySelector("#ppFillFrame").addEventListener("click", () => setZoom(1));
      foot.querySelector("#ppAdjustReset").addEventListener("click", () => {
        // Back to what the page does without being told: the whole photograph.
        Object.assign(a, saved());
        setZoom(fitZoom());
      });
      foot.querySelector("#ppAdjustDone").addEventListener("click", () => {
        const s = saved();
        /* Zoomed OUT counts as a change too. This asked only whether the
           client had zoomed in, so choosing to show the whole photograph was
           thrown away the moment they pressed Done. */
        /* Measured against what the page does on its own — showing the whole
           photograph — not against "fills the frame", or simply opening
           Adjust and pressing Done would have recorded a crop nobody asked
           for. */
        const base = fitZoom();
        const changed = Math.abs(a.x - s.x) > 0.001 || Math.abs(a.y - s.y) > 0.001 || Math.abs(a.zoom - base) > 0.001;
        if (changed) state.adjust[slot.id] = { x: a.x, y: a.y, zoom: a.zoom };
        else delete state.adjust[slot.id];
        showPreview();
      });

      draw();
      loadPdfImage(photoSrc(slot.photo.medium ? { url: slot.photo.medium } : slot.photo), cache).then((loaded) => {
        if (token !== renderToken) return;
        img = loaded;
        // Only now is the photograph's own shape known, so only now can the
        // slider stop where the whole of it fits.
        zoom.min = String(fitZoom());
        /* A photograph the client has never adjusted is drawn whole on the
           page, so this opens showing the same thing. Opening at 1 would have
           shown a crop the page does not have, and pressing Done would then
           have SAVED that crop as a deliberate choice. */
        if (!state.adjust[slot.id]) setZoom(fitZoom());
        else if (a.zoom < fitZoom()) setZoom(fitZoom());
        draw();
      }).catch(() => {
        if (token !== renderToken) return;
        stage.innerHTML = `<p class="pp-rendering">Couldn't load this photo. Check your connection and try again.</p>`;
      });
    }

    /* Arranging the pages: the print order as a strip of thumbnails, each
       moved a place at a time with arrows (dragging is fiddly on a phone),
       and, when All equal leaves a row short, whether it sits top or bottom. */
    function movePhoto(id, step) {
      const ids = printOrder().map((s) => s.id);
      const from = ids.indexOf(id), to = from + step;
      // The big photo keeps first place.
      if (from < 0 || to < (layoutOf(0) === "equal" ? 0 : 1) || to >= ids.length) return false;
      [ids[from], ids[to]] = [ids[to], ids[from]];
      state.order = ids;
      return true;
    }

    function syncOrder(focus) {
      const list = printOrder();
      // Page one decides whether a photograph is pinned as the big one.
      const fixed = layoutOf(0) === "equal" ? 0 : 1;
      /* Which page each photograph lands on, and whether it leads that page.
         "Big" belongs to a page, so the star has to be offered on every page
         laid out that way — not only when page one is — and the photograph
         already leading its own page is the big one there. */
      const per = perPage();
      const place = [];
      let at = 0;
      for (let pg = 0; pg < per.length; pg++) {
        for (let k = 0; k < per[pg] && at < list.length; k++, at++) {
          place[at] = { page: pg, leads: k === 0, big: layoutOf(pg) !== "equal" };
        }
      }
      while (at < list.length) { place[at] = { page: per.length - 1, leads: false, big: false }; at++; }
      const strip = body.querySelector("#ppOrder");
      strip.hidden = list.length - fixed < 2;
      strip.innerHTML = list.map((s, i) => `
        <li class="pp-order-item" data-id="${esc(s.id)}" data-pos="${i}">
          <!-- Dragging is on the photograph itself, so the buttons below stay
               ordinary buttons. Bringing the last photograph to the front was
               eight taps of the arrow; now it is one drag, and the arrows stay
               for the keyboard. -->
          <span class="pp-order-photo" data-drag="${esc(s.id)}" title="Drag to move ${esc(s.name)}">
            <img src="${esc(photoSrc(s.photo.small ? { url: s.photo.small } : s.photo))}" alt="" draggable="false" style="object-position: ${esc(s.photo.objectPosition || "center")};" />
            <span class="pp-order-n">${(place[i] && place[i].big && place[i].leads) ? "Big" : i + 1}</span>
            ${place[i] && place[i].big && !place[i].leads ? `<button type="button" class="pp-order-star" data-make-big aria-label="Make ${esc(s.name)} the big photo on page ${place[i].page + 1}" title="Make this the big photo on page ${place[i].page + 1}"></button>` : ""}
            <button type="button" class="pp-order-drop" data-remove="${esc(s.id)}" aria-label="Take ${esc(s.name)} out of this portfolio" title="Take this photo out">&times;</button>
          </span>
          <span class="pp-order-acts">
          <button type="button" class="pp-order-swap" data-swap="${esc(s.id)}" aria-label="Put a different photograph in place of ${esc(s.name)}" title="Swap for a photo you haven't used">${iconBtn("swap", "Swap")}</button>
          <!-- Adjust photo could only be opened by tapping the preview, so a
               keyboard user could not reach it at all (Sep 2026 audit). -->
          <button type="button" class="pp-order-adjust" data-adjust="${esc(s.id)}" aria-label="Move or zoom ${esc(s.name)}" title="Move or zoom this photo">${iconBtn("adjust", "Adjust")}</button>
          <!-- A landscape photograph takes two places of its own accord; this
               is how the client overrules that either way, which they had no
               means of doing at all (Sep 22 2026). Only "All the same size"
               has places to take: the big-photo layout already cuts every
               supporting cell to its own photograph's shape. -->
          ${layoutsPerPage().some((l) => l === "equal") ? `<button type="button" class="pp-order-wide" data-wide="${esc(s.id)}" aria-pressed="false" aria-label="Give ${esc(s.name)} two places across" title="Two places across">${iconBtn("wide", "Two across")}</button>` : ""}
          </span>
          ${i < fixed ? "" : `<span class="pp-order-move">
            <button type="button" data-move="-1" aria-label="Move ${esc(s.name)} earlier" title="Move this photo earlier"${i === fixed ? " disabled" : ""}>${iconBtn("moveBack", "Earlier")}</button>
            <button type="button" data-move="1" aria-label="Move ${esc(s.name)} later" title="Move this photo later"${i === list.length - 1 ? " disabled" : ""}>${iconBtn("moveOn", "Later")}</button>
          </span>`}
        </li>`).join("");
      syncWide();
      // The strip is rebuilt on every change, so the drag is wired to the
      // strip itself rather than to the items, and only once.
      wireOrderDrag();
      // Keep the keyboard on the photo that moved, even once it reaches an end.
      if (focus) {
        const item = [...strip.children].find((li) => li.dataset.id === focus.id);
        const btn = item && (item.querySelector(`[data-move="${focus.step}"]:not([disabled])`) || item.querySelector("[data-move]:not([disabled])"));
        if (btn) btn.focus();
      }
      syncArrange();
    }

    /* A word under the strip that fades, for the cases where a tap is
       deliberately refused — taking out the last photograph a page needs. It
       borrows the strip's own live region so a screen reader hears it. */
    let orderNoteTimer = 0;
    function flashOrderNote(text) {
      const strip = body.querySelector("#ppOrder");
      let note = body.querySelector("#ppOrderNote");
      if (!note) {
        note = document.createElement("p");
        note.id = "ppOrderNote";
        note.className = "pp-hint pp-order-note";
        note.setAttribute("aria-live", "polite");
        strip.insertAdjacentElement("afterend", note);
      }
      note.textContent = text;
      note.hidden = false;
      clearTimeout(orderNoteTimer);
      orderNoteTimer = setTimeout(() => { note.hidden = true; }, 4000);
    }

    /* The photographs this model has that are not in the PDF: what a swap can
       reach for. The cover's photograph is not among them — it is spoken for. */
    const sparePhotos = () => slots.filter((s) =>
      !state.picks.has(s.id) && !(state.cover && s.id === state.coverId));

    /* Swap: a sheet of the photographs not being used, and the one tapped
       takes the place of the one being swapped — same position in the order,
       same page, so nothing the client arranged moves around it. */
    function showSwapChooser(outId) {
      const spare = sparePhotos();
      const out = slots.find((s) => s.id === outId);
      if (!out) return;
      if (!spare.length) {
        flashOrderNote("Every photograph this model has is already in the portfolio, so there is none to swap in.");
        return;
      }
      const sheet = document.createElement("div");
      sheet.className = "pp-swap-backdrop";
      sheet.innerHTML = `
        <div class="pp-swap" role="dialog" aria-modal="true" aria-label="Swap this photograph">
          <div class="pp-swap-head">
            <p class="pp-swap-title">Put another photograph in place of ${esc(out.name)}</p>
            <button type="button" class="pp-swap-x" data-swap-close aria-label="Keep the one I have">&times;</button>
          </div>
          <div class="pp-swap-grid">
            ${spare.map((s) => `
              <button type="button" class="pp-swap-tile" data-swap-in="${esc(s.id)}" title="Use ${esc(s.name)}">
                <img src="${esc(photoSrc(s.photo.small ? { url: s.photo.small } : s.photo))}" alt="${esc(s.name)}" style="object-position: ${esc(s.photo.objectPosition || "center")};" />
                ${s.label ? `<span class="pp-swap-tag">${esc(s.label)}</span>` : ""}
              </button>`).join("")}
          </div>
        </div>`;
      const close = () => sheet.remove();
      sheet.addEventListener("click", (e) => {
        if (e.target === sheet || e.target.closest("[data-swap-close]")) { close(); return; }
        const tile = e.target.closest("[data-swap-in]");
        if (!tile) return;
        const inId = tile.dataset.swapIn;
        const wasCovered = covered();
        // In place: the newcomer inherits the position, so the order holds.
        const order = printOrder().map((s) => s.id);
        const at = order.indexOf(outId);
        state.picks.delete(outId);
        state.picks.add(inId);
        if (at >= 0) { order[at] = inId; state.order = order; }
        if (state.lead === outId) state.lead = inId;
        // Anything the client had set about the photograph leaving goes with
        // it: its crop and its width belonged to that picture, not the place.
        delete state.adjust[outId];
        delete state.span[outId];
        close();
        syncPages();
        if (covered() !== wasCovered) { showPreview(); return; }
        syncLayout(); syncOrder(); drawPreview();
      });
      document.body.appendChild(sheet);
    }

    /* A different photograph for the cover. Every photograph the model has is
       offered, not only the spare ones: the cover is a page of its own, so a
       photograph already on the pages can take it — it simply comes off the
       pages, which is what setCoverPhoto does and says. */
    function showCoverChooser() {
      const here = state.coverId;
      const sheet = document.createElement("div");
      sheet.className = "pp-swap-backdrop";
      sheet.innerHTML = `
        <div class="pp-swap" role="dialog" aria-modal="true" aria-label="Choose the cover photograph">
          <div class="pp-swap-head">
            <p class="pp-swap-title">Which photograph goes on the cover?</p>
            <button type="button" class="pp-swap-x" data-swap-close aria-label="Keep the cover I have">&times;</button>
          </div>
          <div class="pp-swap-grid">
            ${slots.map((sl) => `
              <button type="button" class="pp-swap-tile${sl.id === here ? " is-here" : ""}" data-cover-in="${esc(sl.id)}" title="${esc(sl.name)}"${sl.id === here ? " aria-current=\"true\"" : ""}>
                <img src="${esc(photoSrc(sl.photo.small ? { url: sl.photo.small } : sl.photo))}" alt="${esc(sl.name)}" style="object-position: ${esc(sl.photo.objectPosition || "center")};" />
                ${sl.id === here ? `<span class="pp-swap-tag">On the cover</span>` : state.picks.has(sl.id) ? `<span class="pp-swap-tag">On the pages</span>` : ""}
              </button>`).join("")}
          </div>
        </div>`;
      const close = () => sheet.remove();
      sheet.addEventListener("click", (e) => {
        if (e.target === sheet || e.target.closest("[data-swap-close]")) { close(); return; }
        const tile = e.target.closest("[data-cover-in]");
        if (!tile) return;
        const id = tile.dataset.coverIn;
        close();
        if (id === here) return;
        const wasCovered = covered();
        // Taking it off the pages if it was on them, and saying so.
        const note = setCoverPhoto(id);
        syncPages();
        if (covered() !== wasCovered) { showPreview(); return; }
        syncLayout(); syncOrder(); drawPreview();
        if (note) flashOrderNote(note);
      });
      document.body.appendChild(sheet);
    }

    /* Dragging a photograph to a new place, with a pointer — which is one
       gesture for a mouse, a finger and a stylus alike, where HTML5 drag never
       fires on a touch screen at all. The arrows stay: they are what a
       keyboard has, and they are still the quickest way to nudge by one. */
    function wireOrderDrag() {
      const strip = body.querySelector("#ppOrder");
      if (!strip || strip._dragWired) return;
      strip._dragWired = true;
      let drag = null;

      const itemsNow = () => [...strip.querySelectorAll(".pp-order-item")];
      // Where the dragged photograph would land: the item whose middle the
      // pointer has passed. Measured live, because the strip scrolls.
      const slotAt = (x, y) => {
        const items = itemsNow();
        for (let i = 0; i < items.length; i++) {
          const r = items[i].getBoundingClientRect();
          if (x < r.left + r.width / 2 && y < r.bottom) return i;
          if (y < r.top) return i;
        }
        return items.length - 1;
      };

      strip.addEventListener("pointerdown", (e) => {
        const grip = e.target.closest("[data-drag]");
        if (!grip || e.button > 0) return;
        /* The × and the make-big star sit ON the photograph, inside the part
           that drags. Capturing the pointer for a drag swallowed their click
           entirely, so the × could not take a photograph out at all. A press
           that starts on a button is that button's. */
        if (e.target.closest("button")) return;
        const item = grip.closest(".pp-order-item");
        // Page one decides whether a photograph is pinned as the big one.
      const fixed = layoutOf(0) === "equal" ? 0 : 1;
        // The big photograph holds first place by the layout's own rule.
        if (Number(item.dataset.pos) < fixed) return;
        drag = { id: grip.dataset.drag, from: Number(item.dataset.pos), item, moved: false, x: e.clientX, y: e.clientY };
        grip.setPointerCapture(e.pointerId);
      });

      strip.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
        // Past the slop: this is a drag, not a tap, so stop the strip
        // scrolling under the finger and show the photograph as lifted.
        if (!drag.moved) { drag.moved = true; drag.item.classList.add("is-dragging"); strip.classList.add("is-reordering"); }
        e.preventDefault();
        const to = slotAt(e.clientX, e.clientY);
        itemsNow().forEach((li, i) => li.classList.toggle("is-drop-here", i === to && i !== drag.from));
      });

      const finish = (e) => {
        if (!drag) return;
        const was = drag;
        drag = null;
        strip.classList.remove("is-reordering");
        was.item.classList.remove("is-dragging");
        itemsNow().forEach((li) => li.classList.remove("is-drop-here"));
        if (!was.moved) return;          // a tap that never travelled
        const to = slotAt(e.clientX, e.clientY);
        // Page one decides whether a photograph is pinned as the big one.
      const fixed = layoutOf(0) === "equal" ? 0 : 1;
        if (to === was.from || to < fixed) return;
        const wasCovered = covered();
        if (!dropPhoto(was.id, to)) return;
        if (covered() !== wasCovered) { showPreview(); return; }
        syncOrder(); drawPreview();
      };
      strip.addEventListener("pointerup", finish);
      strip.addEventListener("pointercancel", finish);
    }

    /* Lifts a photograph out of the order and puts it back down at `to`,
       which is what a drag means — unlike the arrows, which trade places with
       a neighbour. Carrying the last photograph to the front leaves every
       other one in its own relative order. */
    /* The big photograph belongs to the PAGE it is on, not to the portfolio.
       Each page laid out "Big" leads with whichever photograph reaches it
       first, so making one big means moving it to the front of ITS OWN run —
       not to the front of everything. Setting a single lead for the whole PDF
       pinned it at position nought, which is page one: starring a photograph
       on page two carried it off that page and made it big on page one
       instead (studio, Sep 2026). Page one still keeps `lead` as well, so an
       arrangement saved before pages could differ reopens unchanged. */
    function makeBigOnItsOwnPage(id) {
      const ids = printOrder().map((s) => s.id);
      const from = ids.indexOf(id);
      if (from < 0) return false;
      // Where this photograph's page starts and ends in the printed order.
      let start = 0, page = 0;
      const per = perPage();
      while (page < per.length && start + per[page] <= from) { start += per[page]; page++; }
      if (start === from) return false;               // already leading its page
      ids.splice(start, 0, ids.splice(from, 1)[0]);
      state.order = ids;
      if (page === 0) state.lead = id;
      return true;
    }

    function dropPhoto(id, to) {
      const ids = printOrder().map((s) => s.id);
      const from = ids.indexOf(id);
      if (from < 0 || to < 0 || to >= ids.length || from === to) return false;
      ids.splice(to, 0, ids.splice(from, 1)[0]);
      state.order = ids;
      return true;
    }

    // Shows which photographs the page actually drew two places across —
    // whichever chose it for themselves and whichever the client insisted on.
    // It runs off the drawn page rather than a second copy of the rule, so
    // the button can never disagree with the paper.
    function syncWide() {
      body.querySelectorAll("[data-wide]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(lastWide.has(btn.dataset.wide)));
      });
    }

    // Real counts when every page splits the same way ("3 on top"), words when
    // they differ.
    function syncRows(splits) {
      const seg = body.querySelector("#ppRowsSeg");
      if (!seg) return;
      seg.hidden = !splits.length;
      if (splits.length) {
        const same = splits.every((x) => x.short === splits[0].short && x.full === splits[0].full);
        const label = (fewer) => same ? `${fewer ? splits[0].short : splits[0].full} on top` : (fewer ? "Fewer on top" : "More on top");
        if (!seg.children.length) seg.innerHTML = ["false", "true"].map((v) => `<button type="button" role="radio" data-fewer-on-top="${v}"></button>`).join("");
        seg.querySelectorAll("[data-fewer-on-top]").forEach((btn) => {
          const fewer = btn.dataset.fewerOnTop === "true";
          btn.textContent = label(fewer);
          btn.setAttribute("aria-checked", String(fewer === state.fewerOnTop));
        });
      }
      syncArrange();
    }

    // Offered whenever a page holds more than one photograph. It used to be
    // held back below three, on the reasoning that two come out as equal
    // halves either way — true when that was written, and false since v381
    // gave the lead a penalty for being under 1.8x the largest photo beside
    // it. Two photographs print 1.85x apart now, so hiding the choice left no
    // way to ask for the equal pair the note promised (found Sep 22 2026).
    function syncLayout() {
      const seg = body.querySelector("#ppLayoutSeg");
      if (!seg) return;
      if (!seg) return;
      seg.hidden = printOrder().length < 2;
      seg.querySelectorAll("[data-layout]").forEach((btn) => btn.setAttribute("aria-checked", String(btn.dataset.layout === state.layout)));
      syncArrange();
    }

    /* The switch, and the one sentence that makes the rule visible.

       Without the sentence this screen lies by omission. Four of the studio's
       models have no pose on a single photograph, so their PDFs can never show
       a tag — turn the switch on, watch nothing happen, conclude the switch is
       broken. The note is read off the pages that were actually drawn
       (page.tagsBare), so it cannot claim a page printed something it didn't. */
    function syncTags(pages) {
      const place = body.querySelector("#ppTagPlaceSeg");
      syncDetailsAlign();
      const align = body.querySelector("#ppTagAlignSeg");
      const note = body.querySelector("#ppTagsNote");
      if (!place || !align || !note) return;
      const posed = printOrder().filter((s) => s.label).length;
      const total = printOrder().length;
      const anyOn = tagsPerPage().some(Boolean);
      // Nothing to offer when not one photograph has a pose, or when every
      // page has its labels switched off: the controls would govern nothing.
      // The note explains instead.
      place.hidden = align.hidden = !total || !posed || !anyOn;
      place.querySelectorAll("[data-tag-place]").forEach((btn) => btn.setAttribute("aria-checked", String(btn.dataset.tagPlace === state.tagPlace)));
      align.querySelectorAll("[data-tag-align]").forEach((btn) => btn.setAttribute("aria-checked", String(btn.dataset.tagAlign === state.tagAlign)));
      let text = "";
      if (!total) text = "";
      else if (!posed) text = total === 1
        ? "This photograph has no pose set, so no tag can print on it. Poses are set in Upload."
        : `None of these ${total} photographs has a pose set, so no tags can print. Poses are set in Upload.`;
      else if (!anyOn) text = "Pose labels are off on every page, so none will print.";
      else {
        const bare = (pages || []).map((pg, i) => ({ i, n: pg.tagsBare || 0 })).filter((x) => x.n);
        if (bare.length) {
          text = bare.map(({ i, n }) => `Page ${i + 1}: no tags — ${n} photograph${n === 1 ? " has" : "s have"} no pose.`).join(" ")
            + " A page prints tags only when every photograph on it has one.";
        }
      }
      note.textContent = text;
      note.hidden = !text;
      syncArrange();
    }

    function syncArrange() {
      /* The block folds away when it has nothing left to offer, judged on
         what is actually inside it rather than on a list of names. The list
         went stale the moment a control moved out of the block (the photo
         strip) or left it for good (the whole-PDF sizes, now the client's
         alone) — and it would have hidden Stats, Contact and Show along with
         it while all three still had something to say. */
      const arrange = body.querySelector("#ppArrange");
      if (!arrange) return;
      const showing = (el) => !el.hidden && !el.classList.contains("is-offsheet");
      /* A group whose controls have all stood down takes its heading with it,
         or the rail keeps a title over nothing. */
      arrange.querySelectorAll(".pp-group").forEach((g) => {
        const kids = [...g.querySelectorAll(".pp-seg, [data-forsheet]")];
        const live = kids.length ? kids.some(showing) : !!g.querySelector("#ppSheetView .pp-seg");
        g.hidden = !live;
      });
      const alive = [...arrange.querySelectorAll(".pp-group")].some((g) => !g.hidden);
      arrange.hidden = !alive;
    }

    /* A UPI reference (the 12-digit "UPI Ref No.", an RRN) starts with the day
       the money moved: the last digit of the year, then the day of the year.
       Any twelve digits used to unlock the PDF — 000000000000 did (Sep 2026
       audit, P1) — so obvious fakes, and references that do not date from the
       last ten days, are refused. It stays honour-based: the studio still
       matches every reference against the bank. */
    function utrProblem(utr) {
      if (/^(\d)\1{11}$/.test(utr)) return "fake";
      const d = utr.split("").map(Number);
      const steps = d.slice(1).map((x, i) => (x - d[i] + 10) % 10);
      if (steps.every((s) => s === 1) || steps.every((s) => s === 9)) return "fake";
      const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const dayOfYear = +utr.slice(1, 4);
      for (let back = -1; back <= 10; back++) {
        const day = new Date(now); day.setDate(day.getDate() - back);
        const start = new Date(day.getFullYear(), 0, 0);
        const doy = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()) - start) / 86400000);
        if (+utr[0] === day.getFullYear() % 10 && dayOfYear === doy) return "";
      }
      return "date";
    }

    let unlocking = false;
    async function unlock() {
      if (unlocking) return;
      const email = state.email.trim();
      const utr = state.utr.replace(/\s+/g, "");
      const error = body.querySelector("#ppPayError");
      const btn = body.querySelector("#ppUnlock");
      const fail = (message, field) => { error.textContent = message; error.hidden = false; if (field) body.querySelector(field).focus(); };
      if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) { fail("Enter your email, so the studio can reach you if the payment doesn't show up.", "#ppEmail"); return; }
      if (!/^\d{12}$/.test(utr)) { fail("The UPI reference number is the 12-digit number on your payment receipt.", "#ppUtr"); return; }
      const problem = utrProblem(utr);
      if (problem === "fake") { fail("That isn't a UPI reference number. It's the 12-digit “UPI Ref No.” on your payment receipt.", "#ppUtr"); return; }
      if (problem === "date") { fail("That doesn't look like a UPI reference from the last few days. Check the 12-digit “UPI Ref No.” on your receipt — or, if it's right, email it to the studio.", "#ppUtr"); return; }
      const seenRec = readPdfUtrs()[utr];
      const seen = utrStatus(seenRec);
      if (seen === "used") {
        // The same PDF again, free — the design it paid for is put back.
        if (seenRec && seenRec.spec && applySpec(seenRec.spec)) {
          error.hidden = true;
          state.paid = true; state.paidUtr = utr; state.madeKey = specKey();
          showPreview();
          toast("This reference already paid for this PDF, so it is back as you made it. Download it again for free.");
          return;
        }
        fail("That reference number has already paid for a PDF. Each payment unlocks one PDF.", "#ppUtr"); return;
      }
      error.hidden = true;
      /* The download opens only once the studio has been told. It used to open
         whether or not the sale email went — with FormSubmit blocked, offline
         or refusing, the PDF was taken and the studio heard nothing, so there
         was no reference to match against the bank (Sep 2026 audit, P1).
         Entered again after it was sent (a reload, say), it opens at once. */
      if (seen !== "sent") {
        unlocking = true;
        const label = btn ? btn.textContent : "";
        if (btn) { btn.disabled = true; btn.textContent = "Letting the studio know…"; }
        const spec = buildSpec();
        const order = printOrder();
        const counts = perPage();
        let at = 0;
        const layout = counts.map((n, i) => `Page ${i + 1}: ${order.slice(at, at += n).map((s) => `${s.label || "no pose"} (${s.id})`).join(", ")}`).join(" · ")
          + (spec.cover ? ` · Cover: ${state.coverId}` : "");
        const ok = await sendPortfolioPdfSaleEmail({
          model: name, price, upiId: sale.upiId, utr, ref: state.ref, email,
          pages: spec.pages, cover: !!spec.cover, poses: order.map((s) => s.label || "no pose").join(", "),
          layout, design: JSON.stringify(currentSpec())
        });
        unlocking = false;
        if (btn) { btn.disabled = false; btn.textContent = label; }
        if (!ok) {
          fail("We couldn't reach the studio to record your payment, so the download isn't open yet. Check your connection and press the button again — your reference number hasn't been used.");
          return;
        }
        markPdfUtr(utr, "sent");
      }
      state.paid = true;
      state.paidUtr = utr;
      state.madeKey = "";
      showPreview();
    }

    // The studio can also save a watermarked copy, to send as a sample; a
    // visitor's free PNG is that same watermarked copy.
    async function download(btn, watermark = false, format = "pdf") {
      // The clean PNG is only ever the studio's; refuse it outright otherwise,
      // so a client cannot reach an unpaid, unmarked image by calling this.
      if (format === "png" && !admin && !watermark) return;
      const asPng = format === "png";
      const token = renderToken;
      const key = specKey();
      const label = btn.textContent;
      const buttons = [...modal.querySelectorAll("[data-download]")];
      buttons.forEach((b) => { b.disabled = true; });
      btn.textContent = asPng ? "Making your images…" : "Making your PDF…";
      const ready = body.querySelector("#ppReady");
      try {
        const spec = buildSpec();
        // Full quality first. A browser short on memory (a phone after a long
        // browse, say) can refuse pages that size, so step down before giving
        // up: a slightly softer PDF beats none. A failed photo load also gets
        // retried this way, since failed loads aren't cached.
        // A watermarked copy is given away, so it starts a size down from the
        // one that is paid for: 150 dpi, where a client's clean PDF is 200.
        /* The studio's own copy is drawn at printing resolution — 300 dpi —
           because it is the one that goes to an agency, gets printed, and is
           the master every other copy is judged against. It was taking the
           same 200 a client's does, which is fine on a screen and thin on
           paper. Asked for by the studio, Sep 2026: "for admin it should
           always be 300+ dpi."
           The ladder below it stays, because a browser short of memory can
           refuse a page that size and a softer file beats none — but when it
           steps down for the studio it now says so, rather than handing over
           something quietly smaller than was asked for. */
        // A visitor's free pages are a preview, not a print: 110 dpi JPEGs
        // (P3). The studio's own watermarked sample keeps 150.
        const ladder = admin && !watermark ? [300, 220, 150, 110]
          : watermark ? (admin ? [150, 110] : [110, 90])
          : [200, 150, 110];
        let bytes = null, lastErr = null, madeAt = 0;
        for (const dpi of ladder) {
          try {
            const pages = await renderPortfolioPdfPages(spec, { dpi, watermark, markAlpha: PDF_MARK_ALPHA.file, cache });
            try {
              bytes = asPng
                ? await Promise.all(pages.map((p) => (watermark && !admin)
                  ? pdfCanvasJpeg(p.canvas, 0.84).then((b) => new Blob([withDpi(b, dpi)], { type: "image/jpeg" }))
                  : pdfCanvasPng(p.canvas).then(async (bl) => new Blob([withDpi(new Uint8Array(await bl.arrayBuffer()), dpi)], { type: "image/png" }))))
                : await buildPortfolioPdf(pages, `${spec.name} — Model Portfolio${watermark ? " (preview)" : ""}`, spec.branding === false ? { author: "", creator: "" } : undefined);
            } finally {
              // Full-resolution canvases are large; give the memory back.
              pages.forEach((p) => { p.canvas.width = 0; p.canvas.height = 0; });
            }
            madeAt = dpi;
            break;
          } catch (err) {
            lastErr = err;
            console.warn(`Portfolio PDF failed at ${dpi} dpi:`, err);
          }
          if (token !== renderToken) return;
        }
        if (!bytes) throw lastErr || new Error("unknown error");
        if (token !== renderToken) return;
        // Said out loud rather than discovered on the paper.
        if (admin && !watermark && madeAt && madeAt < 300) {
          toast(`This browser could not draw the pages at 300 dpi, so it is ${madeAt}. Closing other tabs and making it again usually gets there.`);
        }
        const fileBase = `${slugify(spec.name) || "model"}-portfolio${watermark ? "-preview" : ""}`;
        const fileTitle = `${spec.name} — Model Portfolio${watermark ? " (preview)" : ""}`;
        /* The payment is spent on this PDF once it is SAVED — a tap on Save or
           Share, or the download a computer starts by itself. It was spent the
           moment the file was made, so a phone buyer who never found the Save
           button (it sat under the sticky footer) and reloaded was told the
           reference "has already paid for a PDF", with nothing to show for it
           (Sep 2026 audit, P2). It is stored with the design, so the same
           reference opens the same PDF again. A watermarked copy spends
           nothing. */
        const paidUtr = state.paidUtr;
        const spend = (price && !watermark) ? (() => {
          let done = false;
          const design = currentSpec();
          return () => {
            if (done) return; done = true;
            markPdfUtr(paidUtr, "used", design);
          };
        })() : null;
        if (spend) {
          // From here only this same PDF stays unlocked; a different one
          // needs a new payment with a new note.
          state.madeKey = key;
          state.utr = "";
          state.ref = newSaleRef();
        }
        if (asPng) offerImages(bytes, fileBase, fileTitle, !!spec.cover);
        else offerPdf(bytes, `${fileBase}.pdf`, fileTitle, spend);
        /* Said plainly: "300 dpi" is the type and the lines. The photographs
           are the site's copies, 1,600 px on the long side, so a full-page
           photo prints at about 190 dpi however the page is drawn (Sep 2026
           audit, P12). Sharp enough for a home or office printer; for a print
           shop, the originals are what count. */
        if (admin && !watermark && madeAt >= 220 && ready && !asPng) {
          const note = document.createElement("p");
          note.className = "pp-hint";
          note.textContent = `Type and lines at ${madeAt} dpi. The photos are the site's 1,600 px copies — about 190 dpi on a full A4 page, fine for a home or office printer.`;
          ready.appendChild(note);
        }
      } catch (err) {
        console.warn("Portfolio PDF failed:", err);
        // Name the cause on screen: a client who can't open the console can
        // still send a screenshot that says what went wrong.
        const reason = (err && (err.message || err.name)) || "unknown error";
        if (ready) ready.innerHTML = `<p class="pp-error">Couldn't make the ${asPng ? "images" : "PDF"} (${esc(reason)}). Try again, or try another browser.</p>`;
      } finally {
        buttons.forEach((b) => { b.disabled = false; });
        btn.textContent = label;
      }
    }

    // One PNG per page. A computer downloads them all; a phone gets Share (which
    // is how images reach Photos, Instagram and WhatsApp) and a Save per page.
    function offerImages(blobs, fileBase, title, hasCover) {
      const ready = body.querySelector("#ppReady");
      if (!ready) return;
      dropFiles();
      const inner = blobs.length - (hasCover ? 1 : 0);
      const items = blobs.map((blob, i) => {
        const isCover = hasCover && i === 0;
        const n = i + (hasCover ? 0 : 1);
        const label = isCover ? "Cover" : inner > 1 ? `Page ${n}` : blobs.length > 1 ? "Page" : "";
        const suffix = isCover ? "-cover" : inner > 1 ? `-page-${n}` : blobs.length > 1 ? "-page" : "";
        const jpeg = blob.type === "image/jpeg";
        const fileName = `${fileBase}${suffix}.${jpeg ? "jpg" : "png"}`;
        const url = URL.createObjectURL(blob);
        return { blob, url, label, fileName, file: typeof File === "function" ? new File([blob], fileName, { type: blob.type || "image/png" }) : null };
      });
      fileUrls = items.map((x) => x.url);
      const files = items.map((x) => x.file).filter(Boolean);
      const canShare = !!(files.length === items.length && navigator.canShare && navigator.canShare({ files }));
      const size = items.reduce((sum, x) => sum + x.blob.size, 0);
      ready.innerHTML = `
        <p class="pp-hint"><strong>Your ${items.length > 1 ? `${items.length} images are` : "image is"} ready</strong> (${items[0] && items[0].blob.type === "image/jpeg" ? "JPEG" : "PNG"}, ${(size / 1048576).toFixed(1)} MB${items.length > 1 ? " in all" : ""}).</p>
        <div class="pp-ready-actions">
          ${canShare ? `<button type="button" class="btn btn-dark" id="ppShare">${items.length > 1 ? "Share or save all" : "Share or save"}</button>` : ""}
          ${items.map((x, i) => `<a class="btn ${canShare ? "btn-ghost" : "btn-dark"} pp-save-img" data-i="${i}" href="${x.url}" download="${esc(x.fileName)}">Save ${esc(x.label || "image")}</a>`).join("")}
        </div>
      `;
      const share = ready.querySelector("#ppShare");
      if (share) share.addEventListener("click", () => navigator.share({ files, title }).catch(() => {}));
      // A phone saves nothing until one of these is tapped, and they can land
      // out of sight: above the pay panel, or under a tall preview.
      ready.scrollIntoView({ block: "nearest", behavior: prefersReduced ? "auto" : "smooth" });
      // On a computer they just download, one after another: a browser asked
      // for several files in the same instant tends to keep only the first.
      // Each save gets its own address and its own anchor, so touching the
      // preview mid-run cannot revoke the files or detach the links and leave
      // the studio with only the cover — the on-screen Save buttons are still
      // withdrawn by the redraw, which is what should happen.
      if (!coarse) {
        items.forEach((x, i) => setTimeout(() => {
          const url = URL.createObjectURL(x.blob);
          Object.assign(document.createElement("a"), { href: url, download: x.fileName }).click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        }, i * 450));
      }
    }

    function offerPdf(bytes, fileName, title, onSaved = null) {
      const ready = body.querySelector("#ppReady");
      if (!ready) return;
      dropFiles();
      const blob = new Blob([bytes], { type: "application/pdf" });
      const fileUrl = URL.createObjectURL(blob);
      fileUrls = [fileUrl];
      const file = typeof File === "function" ? new File([blob], fileName, { type: "application/pdf" }) : null;
      const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
      ready.innerHTML = `
        <p class="pp-hint"><strong>Your PDF is ready</strong> (${(blob.size / 1048576).toFixed(1)} MB).</p>
        <div class="pp-ready-actions">
          <a class="btn btn-dark" id="ppSave" href="${fileUrl}" download="${esc(fileName)}">Save PDF</a>
          ${canShare ? `<button type="button" class="btn btn-ghost" id="ppShare">Share</button>` : ""}
        </div>
      `;
      const share = ready.querySelector("#ppShare");
      const saveBtn = ready.querySelector("#ppSave");
      if (onSaved) saveBtn.addEventListener("click", () => onSaved());
      if (share) share.addEventListener("click", () => { if (onSaved) onSaved(); navigator.share({ files: [file], title }).catch(() => {}); });
      // On a computer the file just downloads; a phone gets the Save and
      // Share buttons, which work from a fresh tap — brought into view, since
      // they used to appear under the sticky footer with nothing else
      // changing on screen (P2).
      if (!coarse) saveBtn.click();
      else {
        ready.scrollIntoView({ block: "center", behavior: prefersReduced ? "auto" : "smooth" });
        try { saveBtn.focus({ preventScroll: true }); } catch (e) {}
      }
    }

    /* The studio reopening a model's builder wants the portfolio they made,
       not step one. It opened on "choose photos" every time: empty, or with
       their photos ticked but the layout, spacing and cover they had just
       saved a step further on, out of sight. So a portfolio that was saved
       and updated looked lost ("when I reopen it opens the initial
       configuration", Sep 26 2026, Atharv's "Test 1"). Now the studio's own
       unfinished work opens on the preview; failing that, the model's most
       recently saved portfolio does. Clients still start empty — choosing is
       the point of the screen for them. */
    if (admin && !resumedNote && typeof window.getModelPdfs === "function") {
      try {
        const sid = (shoot && shoot.id) || "";
        const latest = window.getModelPdfs().versions.find(isMine);
        if (latest && applySpec(latest.spec)) {
          state.fromSaved = { id: latest.id, name: latest.name };
          savedSig = null; sigSettle = Date.now() + 900;
          resumedNote = true; autoOpened = true;
        }
      } catch (e) { /* opens on the photo step, as it always did */ }
    }
    // A draft written before v544 has no step: one that came from a saved
    // portfolio was that portfolio, so it opens on its preview.
    const onPreview = autoOpened || !!(resumed && (resumed.screen ? resumed.screen === "preview" : resumed.from));
    if (admin && resumedNote && onPreview && minPicks() - picked().length <= 0) showPreview();
    else showPick();
    modal.querySelector(".pp-close").focus();
  }

  // Entry point from the Model Portfolio lightbox. A unified album (one per
  // model, merged from all their shoots) has no id in SHOOTS, so the album the
  // lightbox is showing is used first.
  function printModelPortfolio(shootId) {
    const held = window.currentCompCardShootObj;
    const shoot = (held && held.id === shootId) ? held : (shootsNow().find((x) => x.id === shootId) || held);
    if (!shoot) return;
    const photos = portfolioPdfPhotos(shoot);
    if (!photos.length) { toast("None of this model's photos can go in a portfolio PDF."); return; }
    openPortfolioPdfBuilder(shoot, photos);
  }

  function triggerCompCardDownload(shootId, orientation) {
    const targetOrient = orientation || (window.compCardOrientationByShoot && window.compCardOrientationByShoot[shootId]) || "portrait";
    if (isAdmin()) {
      printCompCard(shootId, targetOrient);
      return;
    }
    
    let modal = document.getElementById("emailDownloadModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "emailDownloadModal";
      modal.style = `
        position: fixed;
        inset: 0;
        z-index: 10000;
        background: rgba(0, 0, 0, 0.75);
        backdrop-filter: blur(10px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        opacity: 0;
        transition: opacity 0.3s ease;
      `;
      modal.innerHTML = `
        <div style="background: var(--bone); border: 1px solid var(--line); padding: 32px; border-radius: 16px; width: 100%; max-width: 420px; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; gap: 20px; box-shadow: var(--shadow);">
          <div>
            <h3 style="font-family:'Archivo', sans-serif; font-size: 20px; font-weight: 700; margin: 0 0 8px; color: var(--ink);">Enter your Email</h3>
            <p style="font-size: 12px; color: var(--ink-soft); line-height: 1.5; margin: 0;">Please enter your email to proceed with downloading this talent comp card.</p>
            <p style="font-size: 10.5px; color: var(--accent-text); margin: 8px 0 0; font-family: var(--mono-font); font-weight: 600; line-height: 1.4;">
              🎲 Note: Supporting images are randomly selected from all photos tagged to this model on each export.
            </p>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px; text-align: left;">
            <label style="font-family:var(--mono-font); font-size: 9px; text-transform: uppercase; font-weight: 700; color: var(--ink-soft);">Email Address</label>
            <input type="email" id="downloadEmailInput" placeholder="name@example.com" style="width: 100%; height: 42px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 8px; padding: 0 14px; box-sizing: border-box; font-size: 14px; outline: none; transition: border-color 0.2s;" />
            <span id="downloadEmailError" style="font-size: 10px; color: var(--accent-text); display: none; margin-top: 4px;">Please enter a valid email address.</span>
          </div>
          <div style="display: flex; gap: 12px; margin-top: 8px;">
            <button id="cancelEmailDownload" class="btn btn-ghost btn-block" style="flex: 1; height: 42px;">Cancel</button>
            <button id="submitEmailDownload" class="btn btn-dark btn-block" style="flex: 1; height: 42px; font-family:var(--mono-font); font-weight: 700;">Download</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      
      modal.querySelector("#cancelEmailDownload").addEventListener("click", () => {
        modal.style.opacity = "0";
        setTimeout(() => { modal.style.display = "none"; }, 300);
      });
    }
    
    const emailInput = modal.querySelector("#downloadEmailInput");
    const errorText = modal.querySelector("#downloadEmailError");
    emailInput.value = "";
    emailInput.style.borderColor = "var(--line)";
    errorText.style.display = "none";
    
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Enter your email to download the comp card");
    errorText.setAttribute("role", "alert");
    emailInput.setAttribute("aria-describedby", errorText.id || "downloadEmailError");
    modal.style.display = "flex";
    modal.offsetHeight;
    modal.style.opacity = "1";
    emailInput.focus();

    // Tab stayed inside, Escape closes this box and not the viewer behind it,
    // and Enter in the field submits (Sep 2026 audit).
    const closeEmailModal = () => {
      modal.style.opacity = "0";
      setTimeout(() => { modal.style.display = "none"; }, 300);
      document.removeEventListener("keydown", onEmailKey, true);
      if (emailOpener && document.contains(emailOpener)) { try { emailOpener.focus(); } catch (e) {} }
    };
    const emailOpener = document.activeElement === emailInput ? null : document.activeElement;
    function onEmailKey(e) {
      if (modal.style.display === "none") return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeEmailModal(); return; }
      if (e.key === "Enter" && e.target === emailInput) { e.preventDefault(); modal.querySelector("#submitEmailDownload").click(); return; }
      if (e.key !== "Tab") return;
      const f = [...modal.querySelectorAll('button:not([disabled]), input:not([disabled])')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onEmailKey, true);
    
    const submitBtn = modal.querySelector("#submitEmailDownload");
    const newSubmitBtn = submitBtn.cloneNode(true);
    submitBtn.replaceWith(newSubmitBtn);
    
    newSubmitBtn.addEventListener("click", () => {
      const email = emailInput.value.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        emailInput.style.borderColor = "var(--accent)";
        errorText.textContent = "Please enter a valid email address.";
        errorText.style.display = "block";
        return;
      }

      errorText.style.display = "none";
      emailInput.style.borderColor = "var(--line)";

      // No download log is sent from here any more. This used to POST the
      // email, model and shoot to /api/logs on the Render backend — an
      // endpoint that answers 404 on every path, because that service was
      // never deployed. The POST was wrapped in a .catch(), so it failed
      // silently on every single download and the studio had a logging
      // feature that had never once recorded anything. Code that only
      // pretends to work is worse than no code: it stops anyone asking why
      // the log is empty. See backend/logController.js for the Aug 2026
      // decision that stranded it, and restore this deliberately alongside a
      // backend that exists if download analytics is wanted again.

      modal.style.opacity = "0";
      setTimeout(() => { modal.style.display = "none"; }, 300);

      printCompCard(shootId, targetOrient);
    });
  }

  /* ---- Handing the buttons their machinery back ------------------------
     app.js owns window.printCompCard / printModelPortfolio /
     triggerCompCardDownload: they exist from first paint, and each one
     fetches this file and then calls through to here. The rest is what
     book-builder.js borrows through window.WPS_BOOK_API, which app.js
     forwards to this object. */
  window.WPS_PDF = {
    printCompCard: (shootId, orientation) => printCompCard(shootId, orientation),
    printModelPortfolio: (shootId) => printModelPortfolio(shootId),
    triggerCompCardDownload: (shootId, orientation) => triggerCompCardDownload(shootId, orientation),
    newPdfPage: (dpi, size) => newPdfPage(dpi, size),
    photoFocus: (p) => photoFocus(p),
    loadPdfImage: (src, cache) => loadPdfImage(src, cache),
    buildPortfolioPdf: (pages, title, who) => buildPortfolioPdf(pages, title, who),
    // A talent's book prints the same measurements and contacts, under the same
    // switches, as the model's portfolio PDF (Sep 26 2026).
    modelFacts: (card) => ({ stats: portfolioPdfStatCells(card), contacts: portfolioPdfContactCells(card, {}) }),
    pdfCanvasPng: (canvas) => pdfCanvasPng(canvas),
    pdfCanvasJpeg: (canvas, q) => pdfCanvasJpeg(canvas, q),
    loadQrLibrary: () => loadQrLibrary(),
    studioMark: () => PDF_STUDIO_MARK,
  };
})();
