# OGame — Expedition, Lifeform & Orion Forum Reporter (`v1.2.2`)

A lightweight, **read-only** Tampermonkey / Violentmonkey userscript for OGame's in-game **Messages** page (`?page=ingame&component=messages`) designed to help players extract and format **Expedition (`type 41`)**, **Lifeform Discovery (`type 61`)**, and **Orion Anomaly Reward (`type 76`)** results for official community record threads on the OGame forum.

- **Direct Install (Raw Userscript):** [`ogame-expedicion-mensajes.user.js`](https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js)
- **OGame Origin Review Template:** [`ORIGIN_SUBMISSION.md`](./ORIGIN_SUBMISSION.md)
- **Guía rápida en español:** [`INSTALACION.txt`](./INSTALACION.txt)

---

## Key Features

- **100% Read-Only & Zero Server Requests:** Does not make any OGame API, `fetch`, or `XMLHttpRequest` calls, does not automate gameplay, and uses no `MutationObserver` loops. Only reads messages already rendered in the user's browser DOM when viewing Messages.
- **Standard Expeditions (`data-raw-messagetype="41"`):** Extracts Resources (Metal, Crystal, Deuterium), Dark Matter, and Ships (IDs `202`–`219`) plus the exact `component=messagedetails&messageId=...` link.
- **Lifeform Discoveries (`data-raw-messagetype="61"`):** Extracts Artifacts (amount & size), newly discovered Lifeform species, and gained Experience (XP).
- **Orion Anomaly Rewards (`data-raw-messagetype="76"`):**
  - Uses a strictly local, rolling **14-hour cache** (`localStorage`, key `ogm_orion_rewards_cache_v1`) to accurately sum staggered reward deliveries originating from the same anomaly (using `BigInt` precision and `messageId` deduplication).
  - Ignores non-reward messages in the *Other* (`Otros`) subtab (`34`, `77`, `70`).
- **Privacy First:** Never exposes player nick, timestamps/dates, planet names, fleet coordinates, or anomaly coordinates in copied forum text or exported JSON.
- **Compatibility:** Works with vanilla OGame and alongside tolerated extensions such as OGame Nexus and OGLight.

---

## Installation

1. Install **Tampermonkey** or **Violentmonkey** in Firefox, Chrome, Edge, Opera, or Brave.
2. Click the direct install link:
   👉 https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js
3. Confirm installation and open **Messages** in OGame.

---

## Screenshots

### Expeditions & Lifeform Discoveries (Inline Buttons + Copy Toast)
![Expeditions & Lifeform Discovery inline buttons and confirmation toast](./screenshots/01-expediciones-forma-de-vida.jpg)

### Orion Anomaly Rewards (14h Local Accumulator + Multi-Link Copy Toast)
![Orion Anomaly Rewards accumulated 14h button and confirmation toast](./screenshots/02-orion-recompensas.jpg)

### Summary Panel (`🚀 Expes / FdV / Orión`)
![Summary Panel showing 14h accumulated Orion anomalies and export actions](./screenshots/03-panel-resumen.png)

---

## Example Output (Forum Format)

```text
Universo: Zhang
Tipo: Orión — Recompensa de Anomalía (2 entregas acumuladas · 14h)
Resultado: Cristal — 403.714
Enlaces (Más detalles):
  - https://s281-es.ogame.gameforge.com/game/index.php?page=ajax&component=messagedetails&messageId=179956
  - https://s281-es.ogame.gameforge.com/game/index.php?page=ajax&component=messagedetails&messageId=184353
```

---

## Privacy & Compliance

- **No external servers, no CDNs, no analytics/telemetry.**
- **Only permission requested:** `@grant GM_setClipboard`.
- **Unminified, unobfuscated plain JavaScript** for transparent OGame Origin review.

---

## License

Released under the **[MIT License](./LICENSE)** — free to use, with author attribution required (`Copyright (c) 2026 astac-dev`).
