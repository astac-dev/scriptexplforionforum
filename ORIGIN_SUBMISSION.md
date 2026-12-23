<!--
================================================================================
GUÍA RÁPIDA ANTES DE PUBLICAR EN OGAME ORIGIN (BORRA ESTE BLOQUE AL PEGAR EN EL FORO)
- Este documento sigue la plantilla oficial de OGame Origin en inglés (idioma
  recomendado por los revisores para agilizar la aprobación).
- Busca todas las marcas "[COMPLETAR: ...]" y rellena tus datos personales:
  Autor, Repositorio/Web, Contacto, Licencia, Enlace de descarga y Capturas.
- Verifica que el enlace de descarga apunte a la versión v1.2.2 sin minificar
  de "ogame-expedicion-mensajes.user.js".
================================================================================
-->

# Tool Information

- **Tool Name:** OGame — Expedition, Lifeform & Orion Forum Reporter *(Extractor de Expediciones, Forma de Vida y Orión para Foro)*
- **Current Version:** 1.2.2
- **Author / Team:** astac-dev `[COMPLETAR: añadir tu nick oficial en el foro OGame ES / Origin si deseas]`
- **Website / Repository:** https://github.com/astac-dev/scriptexplforionforum
- **Support / Contact:** https://github.com/astac-dev/scriptexplforionforum/issues `[COMPLETAR: añadir tu perfil del foro OGame ES / Origin o Discord]`
- **License:** MIT License (Free to use, author attribution required — see [LICENSE](https://github.com/astac-dev/scriptexplforionforum/blob/main/LICENSE))
- **Download Link:** https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js

---

# Tool Classification

- [ ] Browser Extension
- [x] **Userscript**
- [ ] Desktop Application
- [ ] Mobile Application
- [ ] Web Tool
- [ ] Other

---

# Browser / Platform Compatibility

- **Supported Browsers / Platforms:**
  - Mozilla Firefox (Desktop) with Tampermonkey or Violentmonkey
  - Google Chrome / Chromium (Desktop) with Tampermonkey or Violentmonkey
  - Microsoft Edge / Brave / Opera (Desktop) with Tampermonkey or Violentmonkey
- **Minimum Version Requirements:**
  - Modern browser with ES6+, `BigInt`, `localStorage`, and `Clipboard API` / `GM_setClipboard` support (Firefox 90+, Chrome/Edge 90+).
  - Tampermonkey 4.13+ (or compatible userscript manager).

---

# Supported OGame Languages / Communities

- **Currently Supported Communities:**
  - **OGame ES (Hispanic communities: ES, AR, MX)** — primary target for the current release (`v1.2.2`), designed to help players format expedition, lifeform discovery, and Orion anomaly records for official community record threads.
- **Language Independence & Technical Notes:**
  - **Core detection is language-independent:** the script identifies messages primarily through OGame's native internal DOM attributes inside `.rawMessageData` (`data-raw-messagetype="41"`, `"61"`, and `"76"`, `data-raw-resourcesgained`, `data-raw-darkmatter`, `data-raw-technologiesgained`, `data-raw-discoverytype`, `data-raw-artifactsfound`, `data-raw-lifeform`, `data-raw-timestamp`) and standard `component=galaxy` / `component=messagedetails` URL parameters, rather than relying solely on localized text.
  - **Why some parts are currently Spanish-oriented:**
    1. The tool's UI labels, buttons, summary panel, and formatted forum output are currently written in Spanish for the Hispanic community.
    2. For Orion anomaly rewards (`type 76`), OGame renders item/resource names inside `.content-box .loot-item .loot-name` using the server's localized strings, and text-regex fallbacks (used only if `.rawMessageData` attributes are missing) cover Spanish and English keywords.
  - **Planned Multilingual Roadmap:** An English UI/output option and modular locale dictionary are planned for upcoming releases so players on EN and other international communities can use the tool natively.

---

# Tool Description

A lightweight, **read-only** userscript for OGame's in-game Messages page (`?page=ingame&component=messages`) that helps players quickly extract and format their **Expedition (`type 41`)**, **Lifeform Discovery (`type 61`)**, and **Orion Anomaly Reward (`type 76`)** results for posting in official community record threads on the OGame forum.

For Orion anomaly missions—whose rewards may arrive split across multiple staggered deliveries over several hours—the script keeps a strictly local, rolling **14-hour cache** in `localStorage` to sum deliveries originating from the same anomaly into a single accurate report, along with all corresponding `messagedetails` links, while **stripping sensitive player information** (nick, dates/timestamps, planet names, fleet coordinates, and anomaly coordinates) from all copied and exported outputs.

---

# Complete Feature List

- ✅ **Read-Only Passive Message Scanning:** Reads only messages already loaded in the browser DOM on `?page=ingame&component=messages` (no background loops, no `MutationObserver`, no server requests).
- ✅ **Standard Expedition Extraction (`data-raw-messagetype="41"`):**
  - Extracts Resources (Metal, Crystal, Deuterium), Dark Matter, and Found Ships (mapped from official OGame technology IDs `202`–`219`).
  - Extracts the exact `component=messagedetails&messageId=...` link for forum verification/screenshots.
  - Compatible with vanilla OGame and popular tolerated extensions (e.g., OGame Nexus / OGLight) that visually restyle or collapse `.msgContent` / `.content-box`.
- ✅ **Lifeform Discovery Extraction (`data-raw-messagetype="61"`):**
  - Extracts Artifacts found (amount and discovery size: Normal / Large / Huge / Storage Full).
  - Extracts newly discovered Lifeform species (Humans, Rock'tal, Mechas, Kaelesh) and gained Lifeform Experience (XP).
  - Separates empty discoveries and lost exploration ships from lootable findings.
- ✅ **Orion Anomaly Reward Accumulator (`data-raw-messagetype="76"`):**
  - Detects Orion anomaly reward arrivals in the *Other* (`Otros`) subtab while ignoring unrelated fleet returns (`34`), anomaly dissipation notices (`77`), and holding reports (`70`).
  - Accumulates staggered reward deliveries from the same anomaly within a rolling **14-hour local window** using exact `BigInt` addition and `messageId` deduplication.
  - Generates a combined forum report listing total rewards (Resources, Lithium, Ships, Items) and all individual `messagedetails` links for that anomaly.
- ✅ **Privacy-Safe Forum Formatting & JSON Export:**
  - Outputs clean, ready-to-paste forum text and sanitized JSON (`sanitizeForPublicExport`) that **never expose** player name, message timestamps/dates, planet names, fleet coordinates, or anomaly coordinates.
- ✅ **One-Click Inline Copy Buttons & Summary Panel:**
  - Adds a compact copy button per parsed message (`📋 Foro`, `🧬 Foro`, `🌌 Orión Foro (N)`).
  - Adds a collapsible summary modal (`🚀 Expes / FdV / Orión`) with category filter (*All*, *Orion 14h*, *Expeditions*, *Lifeforms*), manual rescan, batch copy, raw JSON copy/download, direct links to open `More details` in a new tab, and a manual *Clear Orion Cache* button.

---

# API Usage

- **Does this tool use OGame API data or ingame endpoints?** **No.**
  - **Public OGame API endpoints used:** None.
  - **In-game AJAX / `fetch` / `XMLHttpRequest` requests made:** None (`0` requests).
  - **Expected request frequency:** `0` requests/hour. The script strictly reads DOM elements already rendered by OGame when the player views their Messages tabs.

---

# UI Modifications

The script only runs on `?page=ingame&component=messages*` and introduces only three lightweight, non-intrusive visual elements (never modifying gameplay buttons, fleet dispatch, resources, galaxy view, or page scripts):

1. **Inline Copy Button per Message Card (`.ogm-expe-copy-forum-btn`):**
   - Appended inside `<message-footer-actions>` on Expedition (`41`), Lifeform (`61`), and Orion Reward (`76`) messages only.
   - Styled distinctly by type: amber (`📋 Foro`) for standard expeditions, cyan (`🧬 Foro`) for lifeform discoveries, purple (`🌌 Orión Foro (N)`) showing the count `N` of accumulated deliveries for Orion rewards, or neutral gray (`📋`) for empty results.
2. **Floating Summary Button & Modal (`#ogm-expe-ingame-fab` & `#ogm-expe-ingame-modal`):**
   - Small pill button fixed in the bottom-left corner of the Messages page (`🚀 Expes / FdV / Orión`).
   - Clicking it opens a dark-themed overlay listing detected findings, filter dropdown, *Rescan*, *Copy for Forum*, *Copy/Download JSON*, *Clear Orion 14h Cache*, and standard `target="_blank"` links to `More details`.
3. **Temporary Confirmation Toast (`#ogm-expe-ingame-toast`):**
   - Non-blocking notification in the bottom-right corner confirming copied forum text or newly cached Orion deliveries (with an explicit *Copy* and *Close* button; auto-dismisses after a few seconds).

*(Include screenshots below showing these three UI elements on the Messages page.)*

---

# Screenshots / Demo

- **Screenshot 1 — Expeditions & Lifeform Discovery inline buttons + Confirmation Toast:**

  ![Expeditions & Lifeform Discovery inline buttons and confirmation toast](https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/01-expediciones-forma-de-vida.jpg)

  Direct image URL: `https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/01-expediciones-forma-de-vida.jpg`

- **Screenshot 2 — Orion Anomaly Rewards (`Otros`) with accumulated 14h counter `🌌 Orión Foro (2)` + Confirmation Toast:**

  ![Orion Anomaly Rewards accumulated 14h button and confirmation toast](https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/02-orion-recompensas.jpg)

  Direct image URL: `https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/02-orion-recompensas.jpg`

- **Screenshot 3 — Summary Panel (`🚀 Expes / FdV / Orión`) with 14h accumulated Orion anomalies (1–3 staggered deliveries) and individual `More details` links:**

  ![Summary Panel showing 14h accumulated Orion anomalies and export actions](https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/03-panel-resumen.png)

  Direct image URL: `https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/screenshots/03-panel-resumen.png`
- **Demo / Example Output:**

```text
Universo: Zhang
Tipo: Orión — Recompensa de Anomalía (2 entregas acumuladas · 14h)
Resultado: Cristal — 403.714
Enlaces (Más detalles):
  - https://s281-es.ogame.gameforge.com/game/index.php?page=ajax&component=messagedetails&messageId=179956
  - https://s281-es.ogame.gameforge.com/game/index.php?page=ajax&component=messagedetails&messageId=184353
```

---

# Installation Instructions

1. Install **Tampermonkey** (or **Violentmonkey**) in Firefox, Chrome, Edge, Opera, or Brave.
2. Open the download link (https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js) and confirm installation in your userscript manager (or create a new script and paste the full contents of `ogame-expedicion-mensajes.user.js`).
3. Open OGame and navigate to **Messages** (`?page=ingame&component=messages`).
4. **How to use:**
   - Open the **Expeditions** subtab to copy standard Expedition (`📋 Foro`) or Lifeform Discovery (`🧬 Foro`) reports with one click.
   - Open the **Other (`Otros`)** subtab to let the script record visible Orion reward deliveries into the 14-hour local cache; click **`🌌 Orión Foro (N)`** on any delivery of an anomaly to copy the full accumulated reward and all message links for the forum.
   - Optionally click **`🚀 Expes / FdV / Orión`** (bottom-left) to filter, inspect, copy, or export all findings, or to clear the 14-hour Orion cache.

---

# Data Handling / Privacy

- **Does the tool store user data locally?**
  - **Yes (minimal and strictly local).** It stores recent Orion anomaly reward deliveries (`type 76`) in the browser's `localStorage` under a single key (`ogm_orion_rewards_cache_v1`) solely to group staggered deliveries from the same anomaly within a rolling **14-hour window**.
  - Entries older than 14 hours are automatically pruned, and the user can wipe the cache at any time via the **`🧹 Limpiar Orión`** button.
  - Internal anomaly grouping coordinates and timestamps are kept strictly inside local browser memory and are **stripped (`sanitizeForPublicExport`)** before copying to clipboard or exporting JSON.
- **Does the tool send data to external servers?**
  - **No.** Zero external requests, zero third-party libraries/CDNs, zero remote logging. Everything runs 100% locally in the user's browser.
- **Does the tool use analytics / telemetry?**
  - **No.** No analytics, crash reporting, fingerprinting, or tracking of any kind.
- **Permissions requested (`@grant`):**
  - Only `@grant GM_setClipboard` (to copy the formatted report text to the user's clipboard cleanly). Does **not** request `GM_xmlhttpRequest`, `unsafeWindow`, or cross-origin permissions.

---

# Source Availability

- [x] **Open Source**
- [ ] Closed Source
- [ ] Source available to reviewers upon request

- **Source Format:** Single, plain, unminified, unobfuscated JavaScript file (`ogame-expedicion-mensajes.user.js`) with zero external `@require` dependencies, fully readable for OGame Origin review.
- **Source Link:** https://github.com/astac-dev/scriptexplforionforum/blob/main/ogame-expedicion-mensajes.user.js

---

# Changelog

### Version 1.2.2
- **Changed:** Removed `MutationObserver` completely in favor of lightweight, passive one-shot DOM reads triggered only on page load and tab/pagination clicks (zero background polling, zero server requests).
- **Changed:** Added fast-path filtering to skip non-target message types (`!= 41/61/76`) immediately without regex overhead, and added an explicit copy button inside the Orion notification toast.

### Version 1.2.1
- **Fixed:** Resolved a high-CPU loop on the *Other* (`Otros`) subtab caused by DOM mutations re-triggering the observer while updating Orion button labels.
- **Fixed:** Prevented expired Orion deliveries (>14h) from re-triggering capture notifications.

### Version 1.2.0
- **Added:** Support for Orion Anomaly Reward messages (`data-raw-messagetype="76"`), including Lithium and multi-item loot extraction.
- **Added:** Local rolling **14-hour memory cache** (`localStorage`) to accumulate staggered Orion deliveries from the same anomaly with `BigInt` precision and `messageId` deduplication.
- **Added:** Privacy sanitizer ensuring zero exposure of player nick, timestamps, planet names, fleet coordinates, or anomaly coordinates in forum output and exported JSON.
- **Added:** *Orion (14h)* filter and *Clear Orion Cache* button in the summary panel.

### Version 1.1.0
- **Added:** Support for Lifeform Discovery messages (`data-raw-messagetype="61"`): Artifacts (amount & size), newly discovered Lifeform species, and gained Experience (XP).
- **Added:** Category filter dropdown in the summary panel and distinct `🧬 Foro` inline button.

### Version 1.0.1
- **Changed:** Removed Nick, Date, and Coordinates from all forum text and JSON exports to maximize player privacy.

### Version 1.0.0
- **Added:** Initial release supporting standard Expedition messages (`data-raw-messagetype="41"`): Resources, Dark Matter, Ships, `messagedetails` links, inline `📋 Foro` buttons, and floating summary panel.

---

# Compliance Declaration

I confirm that this tool:

- [x] Does not automate gameplay
- [x] Does not provide [forbidden functionality](https://forum.origin.ogame.gameforge.com/forum/thread/29-forbidden-features/)
- [x] Does not exceed permitted API usage *(0 API/server requests)*
- [x] Complies with all current OGame Origin tool guidelines
- [x] Is my own work, and was not derived from another developer's tool or source code
