// ==UserScript==
// @name         OGame — Extractor de Expediciones, Forma de Vida y Orión (Mensajes In-Game para Foro)
// @namespace    https://github.com/astac-dev/scriptexplforionforum
// @version      1.2.2
// @description  Analiza el área de mensajes de OGame (solo lectura DOM): extrae Expediciones (41), Forma de Vida (61) y Recompensas de Orión (76) con memoria local de 14 horas para acumular entregas desfasadas de la misma anomalía, sin exponer Nick, Fecha ni Coordenadas.
// @author       astac-dev
// @license      MIT
// @homepageURL  https://github.com/astac-dev/scriptexplforionforum
// @supportURL   https://github.com/astac-dev/scriptexplforionforum/issues
// @downloadURL  https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js
// @updateURL    https://raw.githubusercontent.com/astac-dev/scriptexplforionforum/main/ogame-expedicion-mensajes.user.js
// @match        https://*.ogame.gameforge.com/game/index.php?page=ingame&component=messages*
// @match        https://*.ogame.gameforge.com/game/index.php?*component=messages*
// @grant        GM_setClipboard
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  var ORION_STORAGE_KEY = 'ogm_orion_rewards_cache_v1';
  var ORION_WINDOW_HOURS = 14;
  var ORION_WINDOW_MS = ORION_WINDOW_HOURS * 60 * 60 * 1000;

  // Mapa oficial de IDs de tecnología de naves OGame -> Nombre en Español (compatible con Top Expediciones)
  var SHIP_ID_NAMES = {
    '202': 'Nave Pequeña de Carga',
    '203': 'Nave Grande de Carga',
    '204': 'Cazador Ligero',
    '205': 'Cazador Pesado',
    '206': 'Crucero',
    '207': 'Nave de batalla',
    '208': 'Colonizador',
    '209': 'Reciclador',
    '210': 'Sonda de Espionaje',
    '211': 'Bombardero',
    '212': 'Satélite Solar',
    '213': 'Destructor',
    '214': 'Estrella de la Muerte',
    '215': 'Acorazado',
    '217': 'Taladrador',
    '218': 'Segador',
    '219': 'Explorador'
  };

  // Claves de naves en inglés/interno que OGame usa en data-raw-* o clases
  var SHIP_KEY_NAMES = {
    transportersmall: 'Nave Pequeña de Carga',
    smallcargo: 'Nave Pequeña de Carga',
    transporterlarge: 'Nave Grande de Carga',
    largecargo: 'Nave Grande de Carga',
    fighterlight: 'Cazador Ligero',
    lightfighter: 'Cazador Ligero',
    fighterheavy: 'Cazador Pesado',
    heavyfighter: 'Cazador Pesado',
    cruiser: 'Crucero',
    battleship: 'Nave de batalla',
    colonyship: 'Colonizador',
    recycler: 'Reciclador',
    espionageprobe: 'Sonda de Espionaje',
    probe: 'Sonda de Espionaje',
    bomber: 'Bombardero',
    destroyer: 'Destructor',
    interceptor: 'Acorazado',
    battlecruiser: 'Acorazado',
    reaper: 'Segador',
    explorer: 'Explorador',
    pathfinder: 'Explorador'
  };

  var RESOURCE_KEY_NAMES = {
    metal: 'Metal',
    crystal: 'Cristal',
    cristal: 'Cristal',
    deuterium: 'Deuterio',
    deuterio: 'Deuterio',
    lithium: 'Litio',
    litio: 'Litio',
    darkmatter: 'Materia Oscura',
    dark_matter: 'Materia Oscura',
    mo: 'Materia Oscura'
  };

  var LIFEFORM_ID_NAMES = {
    '1': 'Humanos',
    '2': "Rock'tal",
    '3': 'Mecas',
    '4': 'Kaelesh'
  };

  var ARTIFACT_SIZE_LABELS = {
    normal: 'Normal',
    large: 'Grande',
    huge: 'Enorme',
    full: 'Almacén lleno'
  };

  function formatNumberDots(num) {
    var digits = String(num === null || num === undefined ? '0' : num).replace(/[^\d]/g, '');
    if (!digits) return '0';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function cleanInt(raw) {
    var d = String(raw === null || raw === undefined ? '' : raw).replace(/[^\d]/g, '');
    return d ? parseInt(d, 10) : 0;
  }

  function normalizeAbsoluteUrl(rawUrl, originFallback) {
    var u = String(rawUrl || '').trim();
    if (!u) return '';
    try {
      var base =
        originFallback ||
        (typeof window !== 'undefined' && window.location && window.location.origin) ||
        'https://s281-es.ogame.gameforge.com';
      return new URL(u, base).href;
    } catch (e) {
      return u;
    }
  }

  function safeJsonParse(str) {
    if (!str) return null;
    try {
      return JSON.parse(str);
    } catch (e) {
      return null;
    }
  }

  function mapLootKeyToSpanish(rawKey) {
    var k = String(rawKey || '').trim();
    if (!k) return '';
    if (SHIP_ID_NAMES[k]) return SHIP_ID_NAMES[k];
    var low = k.toLowerCase().replace(/[\s_-]+/g, '');
    if (RESOURCE_KEY_NAMES[low]) return RESOURCE_KEY_NAMES[low];
    if (SHIP_KEY_NAMES[low]) return SHIP_KEY_NAMES[low];
    return k;
  }

  function detectCategoryKind(keyName, resultAttr) {
    var lowKey = String(keyName || '').toLowerCase();
    var lowRes = String(resultAttr || '').toLowerCase();
    if (
      lowKey.indexOf('materia oscura') !== -1 ||
      lowKey.indexOf('darkmatter') !== -1 ||
      lowRes === 'darkmatter'
    ) {
      return 'darkmatter';
    }
    if (
      lowKey === 'metal' ||
      lowKey === 'cristal' ||
      lowKey === 'crystal' ||
      lowKey === 'deuterio' ||
      lowKey === 'deuterium' ||
      lowKey === 'litio' ||
      lowKey === 'lithium' ||
      lowRes === 'ressources' ||
      lowRes === 'resources'
    ) {
      return 'resources';
    }
    if (lowRes === 'fleet' || lowRes === 'ships') {
      return 'ships';
    }
    return 'other';
  }

  function readPageMeta(rootDoc) {
    var doc = rootDoc || document;
    var uniMeta = doc.querySelector && doc.querySelector('meta[name="ogame-universe-name"]');
    var playerMeta = doc.querySelector && doc.querySelector('meta[name="ogame-player-name"]');
    var host =
      typeof window !== 'undefined' && window.location && window.location.hostname
        ? window.location.hostname
        : '';
    return {
      universeName: (uniMeta && uniMeta.getAttribute('content')) || '',
      playerName: (playerMeta && playerMeta.getAttribute('content')) || '',
      serverHost: host
    };
  }

  /**
   * Analiza un mensaje de expedición de Forma de Vida (data-raw-messagetype="61").
   */
  function parseLifeformDiscoveryMessage(msgEl, rawDataEl, msgId, detailsUrl, rootDoc) {
    var discoveryType = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-discoverytype') || '').trim().toLowerCase()
      : '';
    var artifactsFoundRaw = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-artifactsfound') || '').trim()
      : '';
    var artifactsSizeRaw = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-artifactssize') || '').trim().toLowerCase()
      : '';
    var lfId = rawDataEl ? String(rawDataEl.getAttribute('data-raw-lifeform') || '').trim() : '';
    var lfName = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-lifeformdiscovered') || '').trim()
      : '';
    if (!lfName && lfId && LIFEFORM_ID_NAMES[lfId]) {
      lfName = LIFEFORM_ID_NAMES[lfId];
    }
    var lfAlreadyOwnedRaw = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-lifeformalreadyowned') || '').trim().toLowerCase()
      : '';
    var lfAlreadyOwned =
      lfAlreadyOwnedRaw === '1' || lfAlreadyOwnedRaw === 'true' || lfAlreadyOwnedRaw === 'yes';

    var xpRaw = rawDataEl
      ? rawDataEl.getAttribute('data-raw-lifeformgainedexperience') ||
        rawDataEl.getAttribute('data-raw-lifeformexperience') ||
        rawDataEl.getAttribute('data-raw-experience') ||
        rawDataEl.getAttribute('data-raw-xp') ||
        ''
      : '';

    var contentEl = msgEl.querySelector('.msgContent');
    var contentText = contentEl ? contentEl.textContent.trim() : '';

    var artifactsAmount = cleanInt(artifactsFoundRaw);
    if (artifactsAmount <= 0 && contentText) {
      var artM = contentText.match(
        /(?:Artefactos\s+hallados|Artifacts\s+found)\s*[:.]?\s*([\d.,]+)/i
      );
      if (artM) artifactsAmount = cleanInt(artM[1]);
    }

    var xpAmount = cleanInt(xpRaw);
    if (xpAmount <= 0 && contentText) {
      var xpM = contentText.match(
        /(?:experiencia(?:\s+obtenida|\s+ganada)?\s*[:.]?\s*([\d.,]+)|([\d.,]+)\s*(?:puntos\s+de\s+)?experiencia|([\d.,]+)\s*XP\b)/i
      );
      if (xpM) xpAmount = cleanInt(xpM[1] || xpM[2] || xpM[3]);
    }

    if (!lfName && contentText) {
      var lfM = contentText.match(
        /(?:forma\s+de\s+vida|lifeform)\s+(Humanos|Rock['’]?tal|Mecas|Kaelesh|Humans|Mechas)/i
      );
      if (lfM) lfName = lfM[1];
    }

    var findings = [];
    var resultKind = 'nothing';
    var resultLabel = 'Forma de Vida — Sin hallazgo';
    var sizeLabel = ARTIFACT_SIZE_LABELS[artifactsSizeRaw] || artifactsSizeRaw || '';

    if (discoveryType === 'artifacts' || artifactsAmount > 0) {
      resultKind = 'artifacts';
      resultLabel = 'Forma de Vida — Artefactos';
      if (artifactsAmount > 0) {
        findings.push({
          name: 'Artefactos',
          amount: artifactsAmount,
          formatted:
            formatNumberDots(artifactsAmount) + (sizeLabel ? ' (' + sizeLabel + ')' : ''),
          kind: 'artifacts',
          size: sizeLabel
        });
      }
    } else if (
      discoveryType === 'lifeform-found' ||
      discoveryType === 'lifeform-xp' ||
      discoveryType === 'lifeform' ||
      discoveryType === 'experience' ||
      xpAmount > 0 ||
      Boolean(lfName)
    ) {
      resultKind = 'lifeform';
      if (xpAmount > 0) {
        resultLabel = 'Forma de Vida — Experiencia';
        findings.push({
          name: lfName ? 'Experiencia (' + lfName + ')' : 'Experiencia de Forma de Vida',
          amount: xpAmount,
          formatted: formatNumberDots(xpAmount) + ' XP',
          kind: 'lifeform',
          lifeformName: lfName
        });
      } else {
        resultLabel = lfAlreadyOwned
          ? 'Forma de Vida — Contacto (Ya conocida)'
          : 'Forma de Vida — Descubrimiento';
        var displaySpecies = lfName || 'Forma de vida';
        findings.push({
          name: 'Forma de vida: ' + displaySpecies,
          amount: 1,
          formatted: displaySpecies + (lfAlreadyOwned ? ' (Ya conocida)' : ' (Nueva especie)'),
          kind: 'lifeform',
          lifeformName: displaySpecies
        });
      }
    } else if (discoveryType === 'ship-lost' || discoveryType === 'destroyed') {
      resultKind = 'ship-lost';
      resultLabel = 'Forma de Vida — Nave perdida';
    }

    var pageMeta = readPageMeta(rootDoc);

    return {
      isExpedition: true,
      isLifeform: true,
      expeditionType: 'lifeform',
      source: 'ogame-ingame-lifeform',
      version: 1,
      messageId: msgId,
      universeName: pageMeta.universeName,
      serverHost: pageMeta.serverHost,
      discoveryType: discoveryType || resultKind,
      lifeformId: lfId,
      lifeformName: lfName,
      artifactSize: sizeLabel,
      resultCode: discoveryType || resultKind,
      resultKind: resultKind,
      resultLabel: resultLabel,
      hasLoot: findings.length > 0,
      findings: findings,
      detailsUrl: detailsUrl,
      summaryText:
        findings.length > 0
          ? findings
            .map(function (f) {
              return f.name + ': ' + f.formatted;
            })
            .join(' | ')
          : resultLabel
    };
  }

  function addBigIntStrings(a, b) {
    var da = String(a === null || a === undefined ? '0' : a).replace(/[^\d]/g, '') || '0';
    var db = String(b === null || b === undefined ? '0' : b).replace(/[^\d]/g, '') || '0';
    try {
      return (BigInt(da) + BigInt(db)).toString();
    } catch (e) {
      return String((parseInt(da, 10) || 0) + (parseInt(db, 10) || 0));
    }
  }

  function extractTimestampMs(rawDataEl, nowMs) {
    if (rawDataEl) {
      var tsRaw = rawDataEl.getAttribute('data-raw-timestamp');
      if (tsRaw && /^\d+$/.test(String(tsRaw).trim())) {
        var n = parseInt(tsRaw, 10);
        if (n > 0) return n > 1e12 ? n : n * 1000;
      }
      var dateRaw = rawDataEl.getAttribute('data-raw-date');
      if (dateRaw) {
        var parsed = Date.parse(dateRaw);
        if (!isNaN(parsed)) return parsed;
      }
    }
    return typeof nowMs === 'number' ? nowMs : Date.now();
  }

  function inferOriginFromDocOrElement(msgEl, rootDoc) {
    if (typeof window !== 'undefined' && window.location && window.location.origin && /^https?:/i.test(window.location.origin)) {
      return window.location.origin;
    }
    var links = msgEl && msgEl.querySelectorAll ? msgEl.querySelectorAll('a[href]') : [];
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || '';
      var m = h.match(/^(https?:\/\/[^/]+)/i);
      if (m) return m[1];
    }
    var uniMeta = rootDoc && rootDoc.querySelector && rootDoc.querySelector('meta[name="ogame-universe"]');
    if (uniMeta && uniMeta.getAttribute('content')) {
      return 'https://' + uniMeta.getAttribute('content').trim();
    }
    return 'https://s281-es.ogame.gameforge.com';
  }

  function extractOrionAnomalyInternalKey(msgEl, msgId) {
    var contentEl = msgEl && msgEl.querySelector ? msgEl.querySelector('.msgContent') : null;
    if (contentEl && contentEl.querySelectorAll) {
      var links = contentEl.querySelectorAll('a[href*="component=galaxy"]');
      // El PRIMER enlace de galaxia en "La recompensa de tu misión de anomalía [G:S:P] ha llegado a [destino]" es el origen de la anomalía
      if (links && links.length > 0) {
        var firstHref = links[0].getAttribute('href') || '';
        var gm = firstHref.match(/galaxy=(\d+)/i);
        var sm = firstHref.match(/system=(\d+)/i);
        var pm = firstHref.match(/position=(\d+)/i);
        if (gm && sm && pm) {
          return gm[1] + ':' + sm[1] + ':' + pm[1];
        }
        var linkText = links[0].textContent || '';
        var cm = linkText.match(/\[(\d+:\d+:\d+)\]/);
        if (cm) return cm[1];
      }
      var cText = contentEl.textContent || '';
      var cm2 = cText.match(/anomal[ií]a[^[]*\[(\d+:\d+:\d+)\]/i);
      if (cm2) return cm2[1];
    }
    return 'msg:' + String(msgId || 'unknown');
  }

  /**
   * Analiza un mensaje de recompensa de anomalía de Orión (data-raw-messagetype="76").
   * Nota: _internalAnomalyKey y _timestampMs se usan SOLO internamente para agrupar en memoria
   * local (ventana 14h) y NUNCA se exponen en el texto del foro ni en el JSON exportado.
   */
  function parseOrionRewardMessage(msgEl, rawDataEl, msgId, detailsUrl, rootDoc, nowMs) {
    var origin = inferOriginFromDocOrElement(msgEl, rootDoc);
    var resolvedDetailsUrl = detailsUrl;
    if (!resolvedDetailsUrl && msgId) {
      resolvedDetailsUrl = normalizeAbsoluteUrl(
        '/game/index.php?page=ajax&component=messagedetails&messageId=' + encodeURIComponent(msgId),
        origin
      );
    }

    var findings = [];
    var seenKeys = {};

    function addOrionFinding(rawName, rawAmt) {
      var mapped = mapLootKeyToSpanish(rawName);
      if (!mapped) return;
      var amtDigits = String(rawAmt === null || rawAmt === undefined ? '' : rawAmt).replace(/[^\d]/g, '');
      var amtStr = amtDigits || '1';
      var k = mapped.toLowerCase();
      if (seenKeys[k]) {
        var prev = seenKeys[k];
        prev.amountStr = addBigIntStrings(prev.amountStr, amtStr);
        prev.amount = Number(prev.amountStr);
        prev.formatted = formatNumberDots(prev.amountStr);
        return;
      }
      var entry = {
        name: mapped,
        amount: Number(amtStr),
        amountStr: amtStr,
        formatted: formatNumberDots(amtStr),
        kind: detectCategoryKind(mapped, '')
      };
      seenKeys[k] = entry;
      findings.push(entry);
    }

    var lootItems = msgEl.querySelectorAll('.content-box .loot-item');
    if (lootItems && lootItems.length > 0) {
      lootItems.forEach(function (item) {
        var nameEl = item.querySelector('.loot-name');
        var amtEl = item.querySelector('.amount');
        var rawName = nameEl ? nameEl.textContent.trim() : '';
        var rawAmt = amtEl ? amtEl.textContent.trim() : '';
        if (!rawName) {
          var iconEl = item.querySelector('[aria-description], [data-tooltip-title]');
          if (iconEl) {
            var aria = iconEl.getAttribute('aria-description') || '';
            var am = aria.match(/^([^:]+):\s*([\d.,]+)/);
            if (am) {
              rawName = am[1].trim();
              if (!rawAmt) rawAmt = am[2].trim();
            } else {
              rawName = (iconEl.getAttribute('data-tooltip-title') || '').trim();
            }
          }
        }
        if (rawName) {
          addOrionFinding(rawName, rawAmt || '1');
        }
      });
    }

    var pageMeta = readPageMeta(rootDoc);
    var hostFromOrigin = '';
    try {
      hostFromOrigin = new URL(origin).hostname;
    } catch (e) {
      hostFromOrigin = pageMeta.serverHost || '';
    }
    var timestampMs = extractTimestampMs(rawDataEl, nowMs);
    var internalAnomalyKey = extractOrionAnomalyInternalKey(msgEl, msgId);

    return {
      isExpedition: true,
      isLifeform: false,
      isOrion: true,
      expeditionType: 'orion',
      source: 'ogame-ingame-orion',
      version: 1,
      messageId: String(msgId || ''),
      universeName: pageMeta.universeName,
      serverHost: pageMeta.serverHost || hostFromOrigin,
      resultCode: 'orion-reward',
      resultKind: 'orion',
      resultLabel: 'Orión — Recompensa de Anomalía',
      hasLoot: findings.length > 0,
      findings: findings,
      detailsUrl: resolvedDetailsUrl,
      summaryText:
        findings.length > 0
          ? findings
            .map(function (f) {
              return f.name + ': ' + f.formatted;
            })
            .join(' | ')
          : 'Sin recompensa detectada',
      _internalAnomalyKey: internalAnomalyKey,
      _timestampMs: timestampMs
    };
  }

  /* ================= MEMORIA LOCAL ORIÓN (VENTANA HASTA 14 HORAS) ================= */

  function getStorageBackend(storageOverride) {
    if (storageOverride) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {
      // ignorar
    }
    return null;
  }

  function loadOrionMemory(nowMs, storageOverride) {
    var store = getStorageBackend(storageOverride);
    var refNow = typeof nowMs === 'number' ? nowMs : Date.now();
    if (!store) return { version: 1, entries: {} };
    try {
      var raw = store.getItem(ORION_STORAGE_KEY);
      if (!raw) return { version: 1, entries: {} };
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.entries) {
        return { version: 1, entries: {} };
      }
      var pruned = {};
      var changed = false;
      Object.keys(parsed.entries).forEach(function (k) {
        var e = parsed.entries[k];
        if (!e || typeof e !== 'object' || !e.messageId) {
          changed = true;
          return;
        }
        var ts = typeof e._timestampMs === 'number' ? e._timestampMs : 0;
        if (ts > 0 && refNow - ts > ORION_WINDOW_MS) {
          changed = true;
          return;
        }
        pruned[k] = e;
      });
      var out = { version: 1, entries: pruned };
      if (changed) {
        try {
          store.setItem(ORION_STORAGE_KEY, JSON.stringify(out));
        } catch (e2) {
          // ignorar
        }
      }
      return out;
    } catch (e) {
      return { version: 1, entries: {} };
    }
  }

  function saveOrionMemory(mem, storageOverride) {
    var store = getStorageBackend(storageOverride);
    if (!store || !mem) return false;
    try {
      store.setItem(ORION_STORAGE_KEY, JSON.stringify(mem));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearOrionMemory(universeName, serverHost, storageOverride) {
    var store = getStorageBackend(storageOverride);
    if (!store) return;
    if (!universeName && !serverHost) {
      try {
        store.removeItem(ORION_STORAGE_KEY);
      } catch (e) {}
      return;
    }
    var mem = loadOrionMemory(Date.now(), store);
    Object.keys(mem.entries).forEach(function (k) {
      var e = mem.entries[k];
      var matchHost = serverHost && e.serverHost && e.serverHost === serverHost;
      var matchUni = universeName && e.universeName && e.universeName === universeName;
      if (matchHost || matchUni) {
        delete mem.entries[k];
      }
    });
    saveOrionMemory(mem, store);
  }

  function registerOrionDeliveryInMemory(orionParsed, nowMs, storageOverride) {
    if (!orionParsed || !orionParsed.isOrion || !orionParsed.messageId) {
      return { isNew: false, expired: false, memory: loadOrionMemory(nowMs, storageOverride) };
    }
    var refNow =
      typeof nowMs === 'number'
        ? nowMs
        : Math.max(Date.now(), orionParsed._timestampMs || 0);
    var mem = loadOrionMemory(refNow, storageOverride);
    var ts = typeof orionParsed._timestampMs === 'number' ? orionParsed._timestampMs : refNow;
    if (ts > 0 && refNow - ts > ORION_WINDOW_MS) {
      return { isNew: false, expired: true, memory: mem };
    }
    var scope = (orionParsed.serverHost || orionParsed.universeName || 'default') + '::' + orionParsed.messageId;
    var isNew = !Object.prototype.hasOwnProperty.call(mem.entries, scope);
    mem.entries[scope] = {
      messageId: orionParsed.messageId,
      universeName: orionParsed.universeName || '',
      serverHost: orionParsed.serverHost || '',
      findings: Array.isArray(orionParsed.findings) ? orionParsed.findings : [],
      detailsUrl: orionParsed.detailsUrl || '',
      _internalAnomalyKey: orionParsed._internalAnomalyKey || ('msg:' + orionParsed.messageId),
      _timestampMs: ts
    };
    saveOrionMemory(mem, storageOverride);
    return { isNew: isNew, expired: false, memory: mem };
  }

  /**
   * Agrupa entregas de Orión almacenadas en memoria local dentro de la ventana de 14 horas
   * por el mismo origen (anomalía), sumando recursos/naves/objetos sin exponer coordenadas ni fechas.
   */
  function buildOrionGroupsFromMemory(options) {
    var opts = options || {};
    var refNow = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
    var mem = opts.memory || loadOrionMemory(refNow, opts.storage);
    var targetUni = String(opts.universeName || '').trim();
    var targetHost = String(opts.serverHost || '').trim();
    var anchorTs = typeof opts.anchorTimestampMs === 'number' ? opts.anchorTimestampMs : null;
    var filterAnomalyKey = opts.internalAnomalyKey ? String(opts.internalAnomalyKey) : '';

    var buckets = {};
    Object.keys(mem.entries).forEach(function (k) {
      var e = mem.entries[k];
      if (!e || !e.messageId) return;
      if (targetHost && e.serverHost && e.serverHost !== targetHost) return;
      if (targetUni && e.universeName && e.universeName !== targetUni) return;

      var ts = typeof e._timestampMs === 'number' ? e._timestampMs : 0;
      if (anchorTs !== null) {
        if (Math.abs(anchorTs - ts) > ORION_WINDOW_MS) return;
      } else if (ts > 0 && refNow - ts > ORION_WINDOW_MS) {
        return;
      }

      var aKey = e._internalAnomalyKey || ('msg:' + e.messageId);
      if (filterAnomalyKey && aKey !== filterAnomalyKey) return;

      if (!buckets[aKey]) buckets[aKey] = [];
      buckets[aKey].push(e);
    });

    var groups = [];
    Object.keys(buckets).forEach(function (aKey) {
      var list = buckets[aKey].slice().sort(function (a, b) {
        if ((a._timestampMs || 0) !== (b._timestampMs || 0)) {
          return (a._timestampMs || 0) - (b._timestampMs || 0);
        }
        return cleanInt(a.messageId) - cleanInt(b.messageId);
      });

      var totalsMap = {};
      var totalsOrder = [];
      var messageIds = [];
      var detailsUrls = [];
      var seenUrls = {};
      var latestTs = 0;
      var uniName = targetUni;
      var srvHost = targetHost;

      list.forEach(function (e) {
        if (e.universeName && !uniName) uniName = e.universeName;
        if (e.serverHost && !srvHost) srvHost = e.serverHost;
        if ((e._timestampMs || 0) > latestTs) latestTs = e._timestampMs || 0;
        messageIds.push(String(e.messageId));
        if (e.detailsUrl && !seenUrls[e.detailsUrl]) {
          seenUrls[e.detailsUrl] = true;
          detailsUrls.push(e.detailsUrl);
        }
        (e.findings || []).forEach(function (f) {
          if (!f || !f.name) return;
          var fk = f.name.toLowerCase();
          var amtStr = String(f.amountStr || f.amount || '1').replace(/[^\d]/g, '') || '1';
          if (!totalsMap[fk]) {
            totalsMap[fk] = {
              name: f.name,
              amountStr: amtStr,
              amount: Number(amtStr),
              formatted: formatNumberDots(amtStr),
              kind: f.kind || detectCategoryKind(f.name, '')
            };
            totalsOrder.push(fk);
          } else {
            totalsMap[fk].amountStr = addBigIntStrings(totalsMap[fk].amountStr, amtStr);
            totalsMap[fk].amount = Number(totalsMap[fk].amountStr);
            totalsMap[fk].formatted = formatNumberDots(totalsMap[fk].amountStr);
          }
        });
      });

      var combinedFindings = totalsOrder.map(function (fk) {
        return totalsMap[fk];
      });
      var n = list.length;
      var labelSuffix =
        n === 1 ? ' (1 entrega)' : ' (' + n + ' entregas acumuladas · 14h)';

      groups.push({
        isExpedition: true,
        isLifeform: false,
        isOrion: true,
        expeditionType: 'orion',
        source: 'ogame-ingame-orion-group',
        version: 1,
        messageId: messageIds[messageIds.length - 1] || '',
        messageIds: messageIds,
        deliveryCount: n,
        windowHours: ORION_WINDOW_HOURS,
        universeName: uniName,
        serverHost: srvHost,
        resultCode: 'orion-reward',
        resultKind: 'orion',
        resultLabel: 'Orión — Recompensa de Anomalía' + labelSuffix,
        hasLoot: combinedFindings.length > 0,
        findings: combinedFindings,
        detailsUrl: detailsUrls[0] || '',
        detailsUrls: detailsUrls,
        summaryText:
          combinedFindings.length > 0
            ? combinedFindings
              .map(function (f) {
                return f.name + ': ' + f.formatted;
              })
              .join(' | ')
            : 'Sin recompensa detectada',
        _sortLatestTs: latestTs
      });
    });

    groups.sort(function (a, b) {
      return (b._sortLatestTs || 0) - (a._sortLatestTs || 0);
    });

    return groups;
  }

  /**
   * Devuelve una copia limpia (sin claves internas ni coordenadas/fechas) apta para exportar JSON.
   */
  function sanitizeForPublicExport(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    var clean = {};
    Object.keys(obj).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      clean[k] = obj[k];
    });
    return clean;
  }

  /**
   * Analiza un elemento `.msg` del área de mensajes de OGame.
   * Soporta Expediciones estándar (tipo 41), Forma de Vida (tipo 61) y Recompensas de Orión (tipo 76).
   * Compatible con OGame nativo y cuando OGame Nexus / OGLight ocultan `.msgContent` y `.content-box`.
   */
  function parseExpeditionMessage(msgEl, rootDoc, nowMs) {
    if (!msgEl) return null;

    var rawDataEl = msgEl.querySelector('.rawMessageData');
    var msgId =
      msgEl.getAttribute('data-msg-id') ||
      (msgEl.querySelector('[data-message-id]') &&
        msgEl.querySelector('[data-message-id]').getAttribute('data-message-id')) ||
      '';

    var rawType = rawDataEl ? String(rawDataEl.getAttribute('data-raw-messagetype') || '') : '';
    var titleEl = msgEl.querySelector('.msgTitle');
    var titleText = titleEl ? titleEl.textContent.trim().replace(/\s+/g, ' ') : '';

    var detailsLinkEl =
      msgEl.querySelector('message-footer-details a.msg_action_link') ||
      msgEl.querySelector('a[href*="component=messagedetails"]');
    var detailsUrl = detailsLinkEl
      ? normalizeAbsoluteUrl(detailsLinkEl.getAttribute('href') || '', inferOriginFromDocOrElement(msgEl, rootDoc))
      : '';

    var isOrion =
      rawType === '76' ||
      /recompensa\s+de\s+la\s+anomal[ií]a|anomaly\s+reward/i.test(titleText);

    if (isOrion) {
      return parseOrionRewardMessage(msgEl, rawDataEl, msgId, detailsUrl, rootDoc, nowMs);
    }

    var isLifeform =
      rawType === '61' ||
      /informe\s+de\s+forma\s+de\s+vida|lifeform\s+discovery/i.test(titleText);

    if (isLifeform) {
      return parseLifeformDiscoveryMessage(msgEl, rawDataEl, msgId, detailsUrl, rootDoc);
    }

    // Expedición estándar (tipo 41 o título "Resultado de la expedición")
    var isExpedition =
      rawType === '41' ||
      /resultado\s+de\s+la\s+expedici[oó]n|expedition\s+result/i.test(titleText);

    if (!isExpedition) {
      return {
        isExpedition: false,
        isLifeform: false,
        isOrion: false,
        messageId: msgId,
        rawMessageType: rawType,
        title: titleText
      };
    }

    var resultCode = rawDataEl
      ? String(rawDataEl.getAttribute('data-raw-expeditionresult') || '').toLowerCase()
      : '';
    var depletion = rawDataEl ? String(rawDataEl.getAttribute('data-raw-depletion') || '') : '';
    var size = rawDataEl ? String(rawDataEl.getAttribute('data-raw-size') || '') : '';

    var findings = [];
    var seenFindingKeys = {};

    function addFinding(name, amount, kind) {
      var amt = cleanInt(amount);
      if (!name || amt <= 0) return;
      var k = name.toLowerCase();
      if (seenFindingKeys[k]) return;
      seenFindingKeys[k] = true;
      findings.push({
        name: name,
        amount: amt,
        formatted: formatNumberDots(amt),
        kind: kind || detectCategoryKind(name, resultCode)
      });
    }

    // 1. Leer atributos JSON nativos de .rawMessageData (fuente más confiable)
    if (rawDataEl) {
      // Recursos ganados: data-raw-resourcesgained='{"crystal":37500}'
      var resGained = safeJsonParse(rawDataEl.getAttribute('data-raw-resourcesgained'));
      if (resGained && typeof resGained === 'object') {
        Object.keys(resGained).forEach(function (k) {
          var mapped = mapLootKeyToSpanish(k);
          var kind =
            mapped.toLowerCase().indexOf('materia oscura') !== -1
              ? 'darkmatter'
              : 'resources';
          addFinding(mapped, resGained[k], kind);
        });
      }

      // Materia Oscura directa (algunas versiones usan data-raw-darkmatter / data-raw-darkmattergained)
      var dmAttr =
        rawDataEl.getAttribute('data-raw-darkmatter') ||
        rawDataEl.getAttribute('data-raw-darkmattergained') ||
        rawDataEl.getAttribute('data-raw-darkmatterfound');
      if (dmAttr) {
        addFinding('Materia Oscura', dmAttr, 'darkmatter');
      }

      // Naves ganadas: data-raw-technologiesgained o data-raw-shipsgained o data-raw-ships
      var shipsAttrNames = [
        'data-raw-technologiesgained',
        'data-raw-shipsgained',
        'data-raw-ships',
        'data-raw-fleetgained',
        'data-raw-fleet'
      ];
      for (var sIdx = 0; sIdx < shipsAttrNames.length; sIdx++) {
        var sRaw = rawDataEl.getAttribute(shipsAttrNames[sIdx]);
        var sObj = safeJsonParse(sRaw);
        if (sObj && typeof sObj === 'object') {
          Object.keys(sObj).forEach(function (k) {
            addFinding(mapLootKeyToSpanish(k), sObj[k], 'ships');
          });
        }
      }
    }

    // 2. Fallback: leer .content-box .loot-item (funciona incluso con display:none de Nexus)
    var lootItems = msgEl.querySelectorAll('.content-box .loot-item');
    if (lootItems && lootItems.length > 0) {
      lootItems.forEach(function (item) {
        var nameEl = item.querySelector('.loot-name');
        var amtEl = item.querySelector('.amount');
        var rawName = nameEl ? nameEl.textContent.trim() : '';
        var rawAmt = amtEl ? amtEl.textContent.trim() : '';
        if (rawName && rawAmt) {
          var mappedName = mapLootKeyToSpanish(rawName);
          addFinding(mappedName, rawAmt, detectCategoryKind(mappedName, resultCode));
        }
      });
    }

    // 3. Fallback texto plano en .msgContent (para Materia Oscura o Naves cuando falten data-raw)
    var contentEl = msgEl.querySelector('.msgContent');
    var contentText = contentEl ? contentEl.textContent.trim() : '';
    if (findings.length === 0 && contentText) {
      var dmMatch = contentText.match(
        /(?:Materia\s+Oscura|Dark\s+Matter)\s*[:.]?\s*([\d.,]+)|([\d.,]+)\s*(?:unidades\s+de\s+)?(?:Materia\s+Oscura|Dark\s+Matter)/i
      );
      if (dmMatch) {
        addFinding('Materia Oscura', dmMatch[1] || dmMatch[2], 'darkmatter');
      }
      var resMatch = contentText.match(
        /(?:Metal|Cristal|Crystal|Deuterio|Deuterium)\s*[:.]?\s*([\d.,]+)/gi
      );
      if (resMatch) {
        resMatch.forEach(function (tok) {
          var m = tok.match(/(Metal|Cristal|Crystal|Deuterio|Deuterium)\s*[:.]?\s*([\d.,]+)/i);
          if (m) addFinding(mapLootKeyToSpanish(m[1]), m[2], 'resources');
        });
      }
    }

    var resultKind = 'nothing';
    var resultLabel = 'Sin hallazgo';
    if (findings.length > 0) {
      var firstKind = findings[0].kind;
      resultKind = firstKind;
      if (firstKind === 'resources') resultLabel = 'Recursos';
      else if (firstKind === 'darkmatter') resultLabel = 'Materia Oscura';
      else if (firstKind === 'ships') resultLabel = 'Naves';
      else resultLabel = 'Hallazgo';
    } else if (resultCode && resultCode !== 'nothing') {
      resultKind = resultCode;
      resultLabel = resultCode;
    }

    var pageMeta = readPageMeta(rootDoc);

    return {
      isExpedition: true,
      isLifeform: false,
      expeditionType: 'standard',
      source: 'ogame-ingame-expe',
      version: 1,
      messageId: msgId,
      universeName: pageMeta.universeName,
      serverHost: pageMeta.serverHost,
      depletion: depletion,
      size: size,
      resultCode: resultCode || resultKind,
      resultKind: resultKind,
      resultLabel: resultLabel,
      hasLoot: findings.length > 0,
      findings: findings,
      detailsUrl: detailsUrl,
      summaryText:
        findings.length > 0
          ? findings
            .map(function (f) {
              return f.name + ': ' + f.formatted;
            })
            .join(' | ')
          : resultLabel
    };
  }

  /**
   * Formatea una expedición (estándar, Forma de Vida o grupo acumulado de Orión) en texto crudo
   * limpio listo para pegar en el foro (sin incluir Nick, Fecha ni Coordenadas de flota/anomalía).
   */
  function formatExpeditionForForum(expe) {
    if (!expe) return '';
    var lines = [];
    if (expe.universeName) lines.push('Universo: ' + expe.universeName);
    lines.push('Tipo: ' + expe.resultLabel);
    if (expe.findings && expe.findings.length > 0) {
      if (expe.findings.length === 1) {
        var f0 = expe.findings[0];
        if (f0.kind === 'lifeform' && f0.name.indexOf('Forma de vida:') === 0) {
          lines.push('Resultado: ' + f0.formatted);
        } else {
          lines.push('Resultado: ' + f0.name + ' — ' + f0.formatted);
        }
      } else {
        lines.push('Resultados:');
        expe.findings.forEach(function (f) {
          lines.push('  - ' + f.name + ': ' + f.formatted);
        });
      }
    } else {
      lines.push('Resultado: ' + expe.resultLabel);
    }
    var urls =
      Array.isArray(expe.detailsUrls) && expe.detailsUrls.length > 0
        ? expe.detailsUrls
        : expe.detailsUrl
          ? [expe.detailsUrl]
          : [];
    if (urls.length === 1) {
      lines.push('Enlace (Más detalles): ' + urls[0]);
    } else if (urls.length > 1) {
      lines.push('Enlaces (Más detalles):');
      urls.forEach(function (u) {
        lines.push('  - ' + u);
      });
    }
    return lines.join('\n');
  }

  /**
   * Escanea todos los mensajes de expedición (41), forma de vida (61) y recompensas de Orión (76)
   * visibles en `.messagesHolder`, registrando las entregas de Orión en memoria local (14h)
   * y devolviendo también los grupos acumulados de Orión.
   */
  function scanVisibleExpeditions(rootDoc, options) {
    var doc = rootDoc || document;
    var opts = options || {};
    var nowMs = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
    var msgEls = doc.querySelectorAll('.messagesHolder .msg');
    var all = [];
    var withLoot = [];
    var orionDeliveriesVisible = [];
    var newOrionCount = 0;
    var counts = {
      total: 0,
      standard: 0,
      lifeform: 0,
      orionDeliveries: 0,
      orionGroups: 0,
      resources: 0,
      darkmatter: 0,
      ships: 0,
      artifacts: 0,
      lifeformFound: 0,
      shipLost: 0,
      empty: 0
    };

    var pageMeta = readPageMeta(doc);
    var detectedHost = pageMeta.serverHost || '';

    msgEls.forEach(function (el) {
      var parsed = parseExpeditionMessage(el, doc, nowMs);
      if (!parsed || !parsed.isExpedition) return;
      counts.total++;
      if (parsed.serverHost && !detectedHost) detectedHost = parsed.serverHost;

      if (parsed.isOrion) {
        counts.orionDeliveries++;
        orionDeliveriesVisible.push(parsed);
        var reg = registerOrionDeliveryInMemory(parsed, nowMs, opts.storage);
        if (reg.isNew) newOrionCount++;
        all.push(sanitizeForPublicExport(parsed));
        return;
      }

      if (parsed.isLifeform) counts.lifeform++;
      else counts.standard++;
      all.push(parsed);
      if (parsed.hasLoot) {
        withLoot.push(parsed);
        if (parsed.resultKind === 'resources') counts.resources++;
        else if (parsed.resultKind === 'darkmatter') counts.darkmatter++;
        else if (parsed.resultKind === 'ships') counts.ships++;
        else if (parsed.resultKind === 'artifacts') counts.artifacts++;
        else if (parsed.resultKind === 'lifeform') counts.lifeformFound++;
      } else if (parsed.resultKind === 'ship-lost') {
        counts.shipLost++;
      } else {
        counts.empty++;
      }
    });

    var orionGroups = buildOrionGroupsFromMemory({
      nowMs: nowMs,
      storage: opts.storage,
      universeName: pageMeta.universeName,
      serverHost: detectedHost
    });
    counts.orionGroups = orionGroups.length;

    orionGroups.forEach(function (grp) {
      if (grp.hasLoot) {
        withLoot.push(sanitizeForPublicExport(grp));
      }
    });

    return {
      counts: counts,
      all: all,
      withLoot: withLoot,
      orionGroups: orionGroups.map(sanitizeForPublicExport),
      newOrionCount: newOrionCount
    };
  }

  /* ================= UTILIDADES UI (PORTAPAPELES, TOAST Y PANEL) ================= */

  function copyText(text) {
    if (typeof GM_setClipboard === 'function') {
      try {
        GM_setClipboard(text, 'text');
        return Promise.resolve(true);
      } catch (e) {
        // continuar con fallback
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return fallbackCopy(text);
        }
      );
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function showGameToast(msg, isError, durationMs, actionBtn) {
    var id = 'ogm-expe-ingame-toast';
    var prev = document.getElementById(id);
    if (prev) prev.remove();

    var toast = document.createElement('div');
    toast.id = id;
    toast.style.cssText =
      'position:fixed;right:20px;bottom:20px;z-index:999999;max-width:500px;white-space:pre-line;' +
      'padding:12px 16px;border-radius:8px;font-family:Segoe UI,Verdana,sans-serif;font-size:12.5px;' +
      'line-height:1.45;font-weight:700;box-shadow:0 10px 28px rgba(0,0,0,.6);border:1px solid ' +
      (isError ? '#ef4444;background:#2a0e12;color:#fecaca;' : '#a855f7;background:#160d26;color:#f3e8ff;');

    var textNode = document.createElement('div');
    textNode.textContent = msg;
    toast.appendChild(textNode);

    if (actionBtn && actionBtn.label && typeof actionBtn.onClick === 'function') {
      var bar = document.createElement('div');
      bar.style.cssText = 'margin-top:8px;display:flex;gap:8px;justify-content:flex-end;';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionBtn.label;
      btn.style.cssText =
        'background:#9333ea;color:#faf5ff;border:1px solid #c084fc;border-radius:5px;' +
        'padding:5px 11px;font-size:12px;font-weight:700;cursor:pointer;';
      btn.addEventListener('click', function () {
        actionBtn.onClick();
      });
      var closeB = document.createElement('button');
      closeB.type = 'button';
      closeB.textContent = 'Cerrar';
      closeB.style.cssText =
        'background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:5px;' +
        'padding:5px 9px;font-size:11.5px;font-weight:600;cursor:pointer;';
      closeB.addEventListener('click', function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      });
      bar.appendChild(btn);
      bar.appendChild(closeB);
      toast.appendChild(bar);
    }

    document.body.appendChild(toast);
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, durationMs || 5200);
  }

  function downloadJson(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
  }

  var _isInjectingButtons = false;
  var _loadTimer1 = null;
  var _loadTimer2 = null;

  function injectButtonsIntoMessages() {
    if (_isInjectingButtons) return;
    _isInjectingButtons = true;

    try {
      var msgEls = document.querySelectorAll('.messagesHolder .msg');
      if (!msgEls || msgEls.length === 0) return;

      var parsedEntries = [];
      var newlyCapturedOrion = [];
      var hasAnyOrion = false;

      // 1. Filtro ultra-rápido por tipo y registro en memoria (14h) solo para Orión nuevo
      for (var i = 0; i < msgEls.length; i++) {
        var msgEl = msgEls[i];
        var alreadyDone = msgEl.getAttribute('data-ogm-expe-processed') === '1';
        var cachedKind = msgEl.getAttribute('data-ogm-expe-kind') || '';

        if (alreadyDone && cachedKind !== 'orion') {
          continue;
        }

        // Descarte instantáneo (sin regex ni parseo) si data-raw-messagetype no es 41, 61 ni 76
        var rawDataEl = msgEl.querySelector('.rawMessageData');
        var fastType = rawDataEl ? String(rawDataEl.getAttribute('data-raw-messagetype') || '') : '';
        if (fastType && fastType !== '41' && fastType !== '61' && fastType !== '76') {
          msgEl.setAttribute('data-ogm-expe-processed', '1');
          msgEl.setAttribute('data-ogm-expe-kind', 'other');
          continue;
        }

        var parsed = parseExpeditionMessage(msgEl, document);
        if (!parsed || !parsed.isExpedition) {
          msgEl.setAttribute('data-ogm-expe-processed', '1');
          msgEl.setAttribute('data-ogm-expe-kind', 'other');
          continue;
        }

        if (parsed.isOrion) {
          hasAnyOrion = true;
          if (!alreadyDone) {
            var reg = registerOrionDeliveryInMemory(parsed);
            if (reg.isNew) {
              newlyCapturedOrion.push(parsed);
            }
          }
          parsedEntries.push({ el: msgEl, parsed: parsed, alreadyDone: alreadyDone });
        } else {
          parsedEntries.push({ el: msgEl, parsed: parsed, alreadyDone: alreadyDone });
        }
      }

      if (parsedEntries.length === 0) return;

      // Cargar memoria Orión UNA sola vez si hay mensajes de Orión visibles
      var sharedOrionMem = hasAnyOrion ? loadOrionMemory(Date.now()) : null;

      // 2. Inyectar botones nuevos y actualizar etiqueta de Orión SOLO si realmente cambió el texto
      for (var j = 0; j < parsedEntries.length; j++) {
        var row = parsedEntries[j];
        var el = row.el;
        var p = row.parsed;
        var actionsBox = el.querySelector('message-footer-actions');
        if (!actionsBox) {
          el.setAttribute('data-ogm-expe-processed', '1');
          continue;
        }

        if (p.isOrion) {
          var groups = buildOrionGroupsFromMemory({
            memory: sharedOrionMem,
            universeName: p.universeName,
            serverHost: p.serverHost,
            anchorTimestampMs: p._timestampMs,
            internalAnomalyKey: p._internalAnomalyKey
          });
          var grp = groups[0] || sanitizeForPublicExport(p);
          var count = grp.deliveryCount || 1;
          var desiredLabel = '🌌 Orión Foro (' + count + ')';
          var existingOrionBtn = actionsBox.querySelector('.ogm-expe-copy-forum-btn');

          el.setAttribute('data-ogm-expe-processed', '1');
          el.setAttribute('data-ogm-expe-kind', 'orion');

          if (existingOrionBtn) {
            if (existingOrionBtn.textContent !== desiredLabel) {
              existingOrionBtn.textContent = desiredLabel;
            }
            continue;
          }

          var oBtn = document.createElement('button');
          oBtn.type = 'button';
          oBtn.className = 'ogm-expe-copy-forum-btn';
          oBtn.title =
            'Copiar recompensa acumulada de esta anomalía de Orión (ventana 14h, con todos los enlaces y sin coordenadas)';
          oBtn.textContent = desiredLabel;
          oBtn.style.cssText =
            'margin-left:6px;padding:4px 10px;border-radius:4px;cursor:pointer;' +
            'font-family:Segoe UI,Verdana,sans-serif;font-size:11px;font-weight:700;' +
            'background:#9333ea;color:#faf5ff;border:1px solid #c084fc;';

          (function (targetEl) {
            oBtn.addEventListener('click', function (e) {
              e.preventDefault();
              e.stopPropagation();
              var latest = parseExpeditionMessage(targetEl, document);
              registerOrionDeliveryInMemory(latest);
              var latestGroups = buildOrionGroupsFromMemory({
                universeName: latest.universeName,
                serverHost: latest.serverHost,
                anchorTimestampMs: latest._timestampMs,
                internalAnomalyKey: latest._internalAnomalyKey
              });
              var targetGrp = latestGroups[0] || sanitizeForPublicExport(latest);
              var txt = formatExpeditionForForum(targetGrp);
              copyText(txt).then(function (ok) {
                if (ok) {
                  showGameToast(
                    '✓ Orión copiado para el foro (' +
                      (targetGrp.deliveryCount || 1) +
                      ' entrega(s) · 14h):\n' +
                      txt,
                    false,
                    6800
                  );
                } else {
                  window.prompt('Copia estos datos de Orión (Ctrl+C) para el foro:', txt);
                }
              });
            });
          })(el);

          actionsBox.appendChild(oBtn);
          continue;
        }

        el.setAttribute('data-ogm-expe-processed', '1');
        el.setAttribute('data-ogm-expe-kind', p.isLifeform ? 'lifeform' : 'standard');
        if (actionsBox.querySelector('.ogm-expe-copy-forum-btn')) continue;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ogm-expe-copy-forum-btn';
        btn.title = p.isLifeform
          ? 'Copiar hallazgo de Forma de Vida y enlace "Más detalles" listos para el foro'
          : 'Copiar datos y enlace "Más detalles" de esta expedición listos para postear en el foro';
        btn.textContent = p.hasLoot ? (p.isLifeform ? '🧬 Foro' : '📋 Foro') : '📋';
        btn.style.cssText =
          'margin-left:6px;padding:4px 9px;border-radius:4px;cursor:pointer;' +
          'font-family:Segoe UI,Verdana,sans-serif;font-size:11px;font-weight:700;' +
          (p.hasLoot
            ? p.isLifeform
              ? 'background:#06b6d4;color:#042f2e;border:1px solid #22d3ee;'
              : 'background:#f59e0b;color:#1c1103;border:1px solid #fbbf24;'
            : 'background:#1e293b;color:#94a3b8;border:1px solid #334155;');

        (function (targetEl) {
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var latest = parseExpeditionMessage(targetEl, document);
            var txt = formatExpeditionForForum(latest);
            copyText(txt).then(function (ok) {
              if (ok) {
                showGameToast(
                  '✓ ' +
                    (latest.isLifeform ? 'Forma de Vida' : 'Expedición') +
                    ' copiada para el foro:\n' +
                    txt,
                  false
                );
              } else {
                window.prompt('Copia estos datos (Ctrl+C) para el foro:', txt);
              }
            });
          });
        })(el);

        actionsBox.appendChild(btn);
      }

      // 3. Al registrar nuevas misiones de Orión en memoria 14h, mostrar aviso en pantalla con botón de copiado (sin secuestrar foco)
      if (newlyCapturedOrion.length > 0) {
        var newest = newlyCapturedOrion[0];
        var newestGroups = buildOrionGroupsFromMemory({
          memory: sharedOrionMem,
          universeName: newest.universeName,
          serverHost: newest.serverHost,
          anchorTimestampMs: newest._timestampMs,
          internalAnomalyKey: newest._internalAnomalyKey
        });
        var newestGrp = newestGroups[0];
        if (newestGrp && newestGrp.hasLoot) {
          var forumOut = formatExpeditionForForum(newestGrp);
          var autoCopied = false;
          if (typeof GM_setClipboard === 'function') {
            try {
              GM_setClipboard(forumOut, 'text');
              autoCopied = true;
            } catch (eCp) {
              autoCopied = false;
            }
          }
          showGameToast(
            '🌌 Orión guardado en memoria 14h (+' +
              newlyCapturedOrion.length +
              ' nueva(s) · ' +
              newestGrp.deliveryCount +
              ' entrega(s) acumuladas)' +
              (autoCopied ? ' — ¡Copiado al portapapeles!' : '') +
              ':\n' +
              forumOut,
            false,
            9000,
            {
              label: '📋 Copiar Orión',
              onClick: function () {
                copyText(forumOut).then(function (ok) {
                  showGameToast(
                    ok ? '✓ Orión copiado para el foro:\n' + forumOut : 'No se pudo copiar.',
                    !ok,
                    5000
                  );
                });
              }
            }
          );
        }
      }
    } finally {
      _isInjectingButtons = false;
    }
  }

  function injectScannerPanel() {
    if (document.getElementById('ogm-expe-ingame-fab')) return;

    var fab = document.createElement('button');
    fab.id = 'ogm-expe-ingame-fab';
    fab.type = 'button';
    fab.textContent = '🚀 Expes / FdV / Orión';
    fab.title = 'Analizar Expediciones, Forma de Vida y Recompensas de Orión (memoria 14h)';
    fab.style.cssText =
      'position:fixed;left:16px;bottom:16px;z-index:999990;' +
      'padding:9px 14px;border-radius:999px;border:1px solid #f59e0b;' +
      'background:linear-gradient(135deg,#1c1406,#0f172a);color:#fde68a;' +
      'font-family:Segoe UI,Verdana,sans-serif;font-size:12px;font-weight:700;' +
      'cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.55);';
    document.body.appendChild(fab);

    var modal = document.createElement('div');
    modal.id = 'ogm-expe-ingame-modal';
    modal.style.cssText =
      'display:none;position:fixed;inset:0;z-index:999995;' +
      'background:rgba(2,6,23,.8);align-items:center;justify-content:center;padding:16px;' +
      'font-family:Segoe UI,Verdana,sans-serif;color:#e2e8f0;';

    modal.innerHTML =
      '<div style="width:100%;max-width:820px;max-height:86vh;display:flex;flex-direction:column;background:#0f172a;border:1px solid #334155;border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,.65);overflow:hidden;">' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 18px;background:#1e293b;border-bottom:1px solid #334155;">' +
      '    <div>' +
      '      <div style="font-size:15px;font-weight:700;color:#fbbf24;">🚀 Analizador de Expediciones, Forma de Vida y Orión (14h)</div>' +
      '      <div id="ogm-expe-scan-summary" style="font-size:12px;color:#94a3b8;">Escaneando mensajes visibles...</div>' +
      '    </div>' +
      '    <button type="button" id="ogm-expe-modal-close" style="background:transparent;border:none;color:#cbd5e1;font-size:20px;cursor:pointer;padding:2px 8px;">×</button>' +
      '  </div>' +
      '  <div style="padding:12px 18px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-bottom:1px solid #1e293b;">' +
      '    <select id="ogm-expe-type-filter" style="background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:6px;padding:6px 9px;font-size:12px;font-weight:600;">' +
      '      <option value="all">Todas con hallazgo</option>' +
      '      <option value="orion">Solo Orión (Anomalías acumuladas 14h)</option>' +
      '      <option value="standard">Solo Expediciones (Recursos / MO / Naves)</option>' +
      '      <option value="lifeform">Solo Forma de Vida (Artefactos / Especies / XP)</option>' +
      '    </select>' +
      '    <button type="button" id="ogm-expe-rescan" style="background:#334155;color:#e2e8f0;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;">🔄 Re-escanear</button>' +
      '    <button type="button" id="ogm-expe-copy-all-forum" style="background:#f59e0b;color:#1c1103;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">📋 Copiar Visibles (Foro)</button>' +
      '    <button type="button" id="ogm-expe-copy-all-json" style="background:#0ea5e9;color:#031525;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">{ } JSON</button>' +
      '    <button type="button" id="ogm-expe-clear-orion" style="background:#3f1d1d;color:#fecaca;border:1px solid #7f1d1d;border-radius:6px;padding:6px 10px;font-size:11.5px;font-weight:600;cursor:pointer;" title="Vaciar historial local de 14 horas de recompensas de Orión">🧹 Limpiar Orión</button>' +
      '    <button type="button" id="ogm-expe-dl-json" style="margin-left:auto;background:#22c55e;color:#052e16;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">⬇ Descargar JSON</button>' +
      '  </div>' +
      '  <div id="ogm-expe-scan-list" style="padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;"></div>' +
      '</div>';

    document.body.appendChild(modal);

    var closeBtn = modal.querySelector('#ogm-expe-modal-close');
    var summaryEl = modal.querySelector('#ogm-expe-scan-summary');
    var listEl = modal.querySelector('#ogm-expe-scan-list');
    var typeFilterSel = modal.querySelector('#ogm-expe-type-filter');
    var rescanBtn = modal.querySelector('#ogm-expe-rescan');
    var copyAllForumBtn = modal.querySelector('#ogm-expe-copy-all-forum');
    var copyAllJsonBtn = modal.querySelector('#ogm-expe-copy-all-json');
    var clearOrionBtn = modal.querySelector('#ogm-expe-clear-orion');
    var dlJsonBtn = modal.querySelector('#ogm-expe-dl-json');

    var lastScan = null;

    function getFilteredLoot() {
      if (!lastScan) return [];
      var mode = typeFilterSel ? typeFilterSel.value : 'all';
      return lastScan.withLoot.filter(function (ex) {
        if (mode === 'orion') return Boolean(ex.isOrion);
        if (mode === 'standard') return !ex.isLifeform && !ex.isOrion;
        if (mode === 'lifeform') return Boolean(ex.isLifeform);
        return true;
      });
    }

    function renderScan() {
      lastScan = scanVisibleExpeditions(document);
      var c = lastScan.counts;
      summaryEl.textContent =
        'Mensajes analizados: ' +
        c.total +
        ' (Expes: ' +
        c.standard +
        ', Forma de Vida: ' +
        c.lifeform +
        ', Orión visibles: ' +
        c.orionDeliveries +
        ') · Hallazgos: ' +
        lastScan.withLoot.length +
        ' [Rec: ' +
        c.resources +
        ', MO: ' +
        c.darkmatter +
        ', Naves: ' +
        c.ships +
        ', Artefactos: ' +
        c.artifacts +
        ', FdV/XP: ' +
        c.lifeformFound +
        ', Anomalías Orión (14h): ' +
        c.orionGroups +
        ']';

      var visible = getFilteredLoot();
      if (visible.length === 0) {
        listEl.innerHTML =
          '<div style="padding:18px;text-align:center;color:#94a3b8;font-size:13px;">No se encontraron hallazgos con el filtro actual. Abre las pestañas Expediciones u Otros (Orión) y pulsa Re-escanear.</div>';
        return;
      }

      listEl.innerHTML = '';
      visible.forEach(function (ex) {
        var row = document.createElement('div');
        row.style.cssText =
          'display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;' +
          'padding:10px 12px;border-radius:8px;background:#020617;border:1px solid ' +
          (ex.isOrion ? '#581c87' : ex.isLifeform ? '#164e63' : '#1e293b') +
          ';';

        var left = document.createElement('div');
        left.style.cssText = 'min-width:220px;flex:1;';
        var kindColor =
          ex.isOrion
            ? '#c084fc'
            : ex.resultKind === 'resources'
              ? '#fbbf24'
              : ex.resultKind === 'darkmatter'
                ? '#c084fc'
                : ex.resultKind === 'artifacts'
                  ? '#22d3ee'
                  : ex.resultKind === 'lifeform'
                    ? '#34d399'
                    : '#38bdf8';
        var iconPrefix = ex.isOrion ? '🌌 ' : ex.isLifeform ? '🧬 ' : '🚀 ';
        var idSub =
          ex.isOrion && Array.isArray(ex.messageIds)
            ? 'Entregas en memoria (14h): ' +
              ex.deliveryCount +
              ' · Mensajes: #' +
              ex.messageIds.join(', #')
            : 'Mensaje ID #' + ex.messageId;
        left.innerHTML =
          '<div style="font-size:13px;font-weight:700;color:' +
          kindColor +
          ';">' +
          iconPrefix +
          ex.resultLabel +
          ' — ' +
          ex.summaryText +
          '</div>' +
          '<div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">' +
          idSub +
          '</div>';

        var right = document.createElement('div');
        right.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';

        var btnForum = document.createElement('button');
        btnForum.type = 'button';
        btnForum.textContent = ex.isOrion
          ? '🌌 Copiar p/ Foro'
          : ex.isLifeform
            ? '🧬 Copiar p/ Foro'
            : '📋 Copiar p/ Foro';
        btnForum.style.cssText =
          (ex.isOrion
            ? 'background:#9333ea;color:#faf5ff;'
            : ex.isLifeform
              ? 'background:#06b6d4;color:#042f2e;'
              : 'background:#f59e0b;color:#1c1103;') +
          'border:none;border-radius:5px;padding:5px 9px;font-size:11.5px;font-weight:700;cursor:pointer;';
        btnForum.addEventListener('click', function () {
          var txt = formatExpeditionForForum(ex);
          copyText(txt).then(function (ok) {
            showGameToast(
              ok ? '✓ Copiado para el foro:\n' + txt : 'No se pudo copiar.',
              !ok,
              6000
            );
          });
        });

        var btnJson = document.createElement('button');
        btnJson.type = 'button';
        btnJson.textContent = '{ } JSON';
        btnJson.style.cssText =
          'background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:5px;padding:5px 8px;font-size:11.5px;font-weight:600;cursor:pointer;';
        btnJson.addEventListener('click', function () {
          copyText(JSON.stringify(sanitizeForPublicExport(ex), null, 2)).then(function (ok) {
            showGameToast(ok ? '✓ JSON crudo copiado.' : 'No se pudo copiar.', !ok);
          });
        });

        right.appendChild(btnForum);
        right.appendChild(btnJson);

        var detailLinks =
          Array.isArray(ex.detailsUrls) && ex.detailsUrls.length > 0
            ? ex.detailsUrls
            : ex.detailsUrl
              ? [ex.detailsUrl]
              : [];
        detailLinks.forEach(function (u, idx) {
          var openLink = document.createElement('a');
          openLink.href = u;
          openLink.target = '_blank';
          openLink.rel = 'noopener noreferrer';
          openLink.textContent =
            detailLinks.length > 1 ? '🔗 #' + ((ex.messageIds && ex.messageIds[idx]) || (idx + 1)) : '🔗 Más detalles';
          openLink.title = 'Abrir en nueva pestaña (útil para captura oficial del foro)';
          openLink.style.cssText =
            'background:#0f2942;color:#7dd3fc;border:1px solid #0284c7;border-radius:5px;padding:4px 8px;font-size:11.5px;font-weight:600;text-decoration:none;';
          right.appendChild(openLink);
        });

        row.appendChild(left);
        row.appendChild(right);
        listEl.appendChild(row);
      });
    }

    fab.addEventListener('click', function () {
      var open = modal.style.display === 'flex';
      modal.style.display = open ? 'none' : 'flex';
      if (!open) renderScan();
    });
    closeBtn.addEventListener('click', function () {
      modal.style.display = 'none';
    });
    if (typeFilterSel) {
      typeFilterSel.addEventListener('change', renderScan);
    }
    rescanBtn.addEventListener('click', function () {
      injectButtonsIntoMessages();
      renderScan();
    });
    if (clearOrionBtn) {
      clearOrionBtn.addEventListener('click', function () {
        if (!window.confirm('¿Vaciar el historial acumulado de 14 horas de Orión para este universo?')) return;
        var pm = readPageMeta(document);
        clearOrionMemory(pm.universeName, pm.serverHost);
        renderScan();
        showGameToast('🧹 Memoria local de Orión (14h) limpiada.', false);
      });
    }
    copyAllForumBtn.addEventListener('click', function () {
      var list = getFilteredLoot();
      if (list.length === 0) return;
      var text = list
        .map(formatExpeditionForForum)
        .join('\n\n----------------------------------------\n\n');
      copyText(text).then(function (ok) {
        showGameToast(
          ok
            ? '✓ Copiados ' + list.length + ' hallazgos listos para el foro.'
            : 'No se pudo copiar.',
          !ok
        );
      });
    });
    copyAllJsonBtn.addEventListener('click', function () {
      var list = getFilteredLoot();
      if (list.length === 0) return;
      copyText(JSON.stringify(list, null, 2)).then(function (ok) {
        showGameToast(
          ok ? '✓ JSON crudo de ' + list.length + ' hallazgos copiado.' : 'No se pudo copiar.',
          !ok
        );
      });
    });
    dlJsonBtn.addEventListener('click', function () {
      if (!lastScan || lastScan.all.length === 0) return;
      var d = new Date();
      var ts =
        d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0');
      downloadJson(
        {
          source: 'ogame-ingame-expeditions-export',
          version: 1,
          exportedAt: d.toISOString(),
          counts: lastScan.counts,
          withLoot: lastScan.withLoot,
          all: lastScan.all
        },
        'ogame-expediciones-mensajes_' + ts + '.json'
      );
      showGameToast('✓ JSON descargado con ' + lastScan.withLoot.length + ' hallazgos.', false);
    });
  }

  /**
   * Dispara una lectura única (sin MutationObserver ni peticiones al servidor)
   * justo después de cargar los mensajes en pantalla.
   */
  function scheduleAfterMessagesLoad() {
    if (_loadTimer1) clearTimeout(_loadTimer1);
    if (_loadTimer2) clearTimeout(_loadTimer2);
    _loadTimer1 = setTimeout(function () {
      _loadTimer1 = null;
      injectButtonsIntoMessages();
    }, 650);
    // Segundo intento puntual por si la pestaña tarda más de 650ms en pintar mensajes vía AJAX
    _loadTimer2 = setTimeout(function () {
      _loadTimer2 = null;
      if (document.querySelector('.messagesHolder .msg:not([data-ogm-expe-processed="1"])')) {
        injectButtonsIntoMessages();
      }
    }, 1800);
  }

  function startObserver() {
    injectScannerPanel();
    scheduleAfterMessagesLoad();

    // Cero MutationObserver: solo lee el DOM ya cargado cuando el usuario cambia de pestaña/subpestaña/página
    var container = document.getElementById('messagescomponent') || document.body;
    container.addEventListener(
      'click',
      function (e) {
        var t = e && e.target;
        if (!t || !t.closest) return;
        if (t.closest('#ogm-expe-ingame-modal, #ogm-expe-ingame-fab, #ogm-expe-ingame-toast, .ogm-expe-copy-forum-btn')) {
          return;
        }
        if (
          t.closest(
            '.singleTab, .innerTabItem, .paginator, .pagination, .pageButton, .newMessagesCount, [onclick*="loadSubTab"], [onclick*="loadTab"], [onclick*="loadPage"]'
          )
        ) {
          scheduleAfterMessagesLoad();
        }
      },
      true
    );
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SHIP_ID_NAMES: SHIP_ID_NAMES,
      LIFEFORM_ID_NAMES: LIFEFORM_ID_NAMES,
      ORION_WINDOW_HOURS: ORION_WINDOW_HOURS,
      ORION_WINDOW_MS: ORION_WINDOW_MS,
      mapLootKeyToSpanish: mapLootKeyToSpanish,
      parseExpeditionMessage: parseExpeditionMessage,
      registerOrionDeliveryInMemory: registerOrionDeliveryInMemory,
      buildOrionGroupsFromMemory: buildOrionGroupsFromMemory,
      loadOrionMemory: loadOrionMemory,
      clearOrionMemory: clearOrionMemory,
      sanitizeForPublicExport: sanitizeForPublicExport,
      formatExpeditionForForum: formatExpeditionForForum,
      scanVisibleExpeditions: scanVisibleExpeditions
    };
  } else {
    startObserver();
  }
})();
