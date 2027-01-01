import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CLASSES_DIR = path.join(ROOT, 'src', 'content', 'classes');
const STAGES_PATH = path.join(ROOT, 'src', 'content', 'stages.json');
const MANIFEST_PATH = path.join(ROOT, 'src', 'content', 'items-manifest.json');
const FLAGGED_PATH = path.join(ROOT, 'sources', 'flagged.json');
const ENCHANTMENTS_PATH = path.join(ROOT, 'sources', 'enchantment-availability.json');
const ITEMS_SPRITE_DIR = path.join(ROOT, 'public', 'sprites', 'items');
const BOSSES_SPRITE_DIR = path.join(ROOT, 'public', 'sprites', 'bosses');

const MANUAL_OVERRIDES = {
  'the-destroyer': {
    wiki: 'fargos',
    canonicalTitle: 'The Destroyer (weapon)',
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/The_Destroyer_(weapon)',
    spriteFile: 'File:The Destroyer (weapon).png',
    forceDownload: true,
  },
};

const USER_AGENT =
  'FargosClassGuideBot/1.0 (https://github.com/leevanchernandez/fargos-2.0-class-guide)';
const BATCH_SIZE = 40;
const API_DELAY_MS = 250;
const DOWNLOAD_DELAY_MS = 120;

const CLASS_FILES = ['melee.json', 'ranged.json', 'magic.json', 'summoner.json'];

const BOSS_ICON_FILES = {
  'sprites/bosses/trojan-squirrel.png': 'File:Map Icon Trojan Squirrel.png',
  'sprites/bosses/king-slime.png': 'File:Map Icon King Slime (Eternity Mode).png',
  'sprites/bosses/eye-of-cthulhu.png': 'File:Map Icon Eye of Cthulhu (Eternity Mode).png',
  'sprites/bosses/cursed-coffin.png': 'File:Map Icon Cursed Coffin.png',
  'sprites/bosses/eater-of-worlds.png': 'File:Map Icon Eater of Worlds (Eternity Mode).png',
  'sprites/bosses/brain-of-cthulhu.png': 'File:Map Icon Brain of Cthulhu (Eternity Mode).png',
  'sprites/bosses/queen-bee.png': 'File:Map Icon Queen Bee (Eternity Mode).png',
  'sprites/bosses/deerclops.png': 'File:Map Icon Deerclops (Eternity Mode).png',
  'sprites/bosses/skeletron.png': 'File:Map Icon Skeletron (Eternity Mode).png',
  'sprites/bosses/deviantt.png': 'File:Map Icon Deviantt (boss).png',
  'sprites/bosses/wall-of-flesh.png': 'File:Map Icon Wall of Flesh (Eternity Mode).png',
  'sprites/bosses/queen-slime.png': 'File:Map Icon Queen Slime (Eternity Mode).png',
  'sprites/bosses/banished-baron.png': 'File:Map Icon Banished Baron.png',
  'sprites/bosses/the-destroyer.png': 'File:Map Icon The Destroyer (Eternity Mode).png',
  'sprites/bosses/retinazer.png': 'File:Map Icon Retinazer (Eternity Mode).png',
  'sprites/bosses/spazmatism.png': 'File:Map Icon Spazmatism (Eternity Mode).png',
  'sprites/bosses/skeletron-prime.png': 'File:Map Icon Skeletron Prime (Eternity Mode).png',
  'sprites/bosses/lifelight.png': 'File:Map Icon Lifelight.png',
  'sprites/bosses/plantera.png': 'File:Map Icon Plantera (Eternity Mode).png',
  'sprites/bosses/golem.png': 'File:Map Icon Golem (Eternity Mode).png',
  'sprites/bosses/duke-fishron.png': 'File:Map Icon Duke Fishron (Eternity Mode).png',
  'sprites/bosses/empress-of-light.png': 'File:Map Icon Empress of Light (Eternity Mode).png',
  'sprites/bosses/betsy.png': 'File:Map Icon Betsy (Eternity Mode).png',
  'sprites/bosses/lunatic-cultist.png': 'File:Map Icon Lunatic Cultist (Eternity Mode).png',
  'sprites/bosses/moon-lord.png': 'File:Map Icon Moon Lord (Eternity Mode).png',
  'sprites/bosses/eridanus.png': 'File:Map Icon Eridanus.png',
  'sprites/bosses/abominationn.png': 'File:Map Icon Abominationn (boss).png',
  'sprites/bosses/mutant.png': 'File:Map Icon Mutant (boss).png',
};

const WIKI_HOSTS = {
  fargos: 'fargosmods.wiki.gg',
  terraria: 'terraria.wiki.gg',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function itemSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseArgs() {
  const args = process.argv.slice(2);
  let stageFilter = null;
  let force = false;
  for (const arg of args) {
    if (arg.startsWith('--stage=')) {
      stageFilter = arg.slice('--stage='.length).trim();
    } else if (arg === '--force') {
      force = true;
    }
  }
  return { stageFilter, force };
}

async function apiQuery(wikiKey, params) {
  const host = WIKI_HOSTS[wikiKey];
  const url =
    `https://${host}/api.php?` +
    new URLSearchParams({
      action: 'query',
      format: 'json',
      ...params,
    });
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} querying ${host}`);
  }
  return res.json();
}

function followChain(inputTitle, normMap, redirMap) {
  let current = inputTitle;
  const seen = new Set();
  while (!seen.has(current)) {
    seen.add(current);
    if (normMap.has(current)) {
      current = normMap.get(current);
    } else if (redirMap.has(current)) {
      current = redirMap.get(current);
    } else {
      break;
    }
  }
  return current;
}

async function batchQuery(wikiKey, titles, extraParams) {
  const resolved = new Map();
  const uniqueTitles = [...new Set(titles)];
  for (let i = 0; i < uniqueTitles.length; i += BATCH_SIZE) {
    const chunk = uniqueTitles.slice(i, i + BATCH_SIZE);
    const json = await apiQuery(wikiKey, {
      titles: chunk.join('|'),
      redirects: '1',
      ...extraParams,
    });
    const normMap = new Map();
    for (const n of json.query?.normalized ?? []) {
      normMap.set(n.from, n.to);
    }
    const redirMap = new Map();
    for (const rd of json.query?.redirects ?? []) {
      redirMap.set(rd.from, rd.to);
    }
    const byFinalTitle = new Map();
    for (const p of Object.values(json.query?.pages ?? {})) {
      if (p.missing === undefined && p.invalid === undefined) {
        byFinalTitle.set(p.title, p);
      }
    }
    for (const inputTitle of chunk) {
      const finalTitle = followChain(inputTitle, normMap, redirMap);
      if (byFinalTitle.has(finalTitle)) {
        resolved.set(inputTitle, {
          page: byFinalTitle.get(finalTitle),
          redirected: finalTitle !== inputTitle && normMap.get(inputTitle) !== finalTitle,
          finalTitle,
        });
      }
    }
    if (i + BATCH_SIZE < uniqueTitles.length) {
      await sleep(API_DELAY_MS);
    }
  }
  return resolved;
}

async function searchWiki(wikiKey, term) {
  const json = await apiQuery(wikiKey, {
    list: 'search',
    srsearch: term,
    srlimit: '3',
  });
  await sleep(API_DELAY_MS);
  return (json.query?.search ?? []).map((entry) => entry.title);
}

async function downloadFile(url, destPath, force) {
  if (!force && fs.existsSync(destPath)) {
    return { skipped: true };
  }
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buffer);
  await sleep(DOWNLOAD_DELAY_MS);
  return { skipped: false, bytes: buffer.length };
}

function extFromFileTitle(fileTitle, fallbackUrl = '') {
  const match = fileTitle.match(/\.([a-z0-9]+)$/i);
  if (match) return match[1].toLowerCase();
  const urlMatch = fallbackUrl.match(/\.([a-z0-9]+)(?:\?|$)/i);
  return urlMatch ? urlMatch[1].toLowerCase() : 'png';
}

function collectClassData(stageFilter) {
  const allClassData = CLASS_FILES.map((f) =>
    JSON.parse(fs.readFileSync(path.join(CLASSES_DIR, f), 'utf8')),
  );
  const bySlug = new Map();

  for (const cls of allClassData) {
    for (const stage of cls.stages) {
      if (stageFilter && stage.stageId !== stageFilter) continue;
      for (const cat of stage.categories) {
        for (const item of cat.items) {
          const id = item.itemId || itemSlug(item.name);
          if (!bySlug.has(id)) {
            bySlug.set(id, {
              id,
              variantCounts: new Map(),
              occurrences: [],
            });
          }
          const rec = bySlug.get(id);
          rec.variantCounts.set(item.name, (rec.variantCounts.get(item.name) ?? 0) + 1);
          rec.occurrences.push({
            class: cls.class,
            stageId: stage.stageId,
            stageTitle: stage.stageTitle,
            category: cat.name,
            name: item.name,
            note: item.note,
            subGroup: item.subGroup ?? null,
          });
        }
      }
    }
  }

  if (!stageFilter && fs.existsSync(ENCHANTMENTS_PATH)) {
    const enchData = JSON.parse(fs.readFileSync(ENCHANTMENTS_PATH, 'utf8'));
    for (const sec of enchData.sections ?? []) {
      for (const entry of sec.entries ?? []) {
        const id = entry.slug || itemSlug(entry.name);
        if (!bySlug.has(id)) {
          bySlug.set(id, {
            id,
            variantCounts: new Map([[entry.name, 1]]),
            occurrences: [],
          });
        }
      }
    }
  }

  return { allClassData, bySlug };
}

function hasRawItemName(allClassData, targetName) {
  for (const cls of allClassData) {
    for (const st of cls.stages) {
      for (const cat of st.categories) {
        for (const it of cat.items) {
          if (it.name === targetName) return true;
        }
      }
    }
  }
  return false;
}

function buildDataAnomalies(allClassData, manifestById) {
  const anomalies = [];

  // 1. Pre-Mutant armor discrepancy (Cosmic vs Styx vs Stardust)
  const preMutantArmors = allClassData.map((cls) => {
    const st = cls.stages.find((s) => s.stageId === 'pre-mutant');
    const armor = st?.categories.find((c) => c.name === 'Armor')?.items ?? [];
    return { class: cls.class, armors: armor.map((a) => a.name) };
  });
  anomalies.push({
    id: 'pre-mutant-armor-mismatch',
    severity: 'high',
    category: 'cross_class_consistency',
    stageId: 'pre-mutant',
    summary:
      'In Pre-Mutant, Melee still lists Cosmic armor (while its own Burning Desire accessory note references Styx Armor), Ranged and Magic upgrade to Styx armor, and Summoner keeps Stardust armor.',
    details: preMutantArmors,
  });

  // 2. Monk's armor naming (only if still present)
  if (hasRawItemName(allClassData, "Monk's armor")) {
    anomalies.push({
      id: 'monks-armor-title',
      severity: 'medium',
      category: 'naming',
      items: ["Monk's armor"],
      summary:
        "Melee Pre-Plantera and Pre-Golem list \"Monk's armor\" (with possessive 's), which has no exact wiki page or sprite file; Terraria's canonical page is \"Monk armor\".",
    });
  }

  // 3. Eternal armor casing mismatch (only if still present)
  const eternalEntry = manifestById.get('eternal-armor');
  if (eternalEntry && eternalEntry.aliases.length > 1) {
    anomalies.push({
      id: 'eternal-armor-casing-and-sprite',
      severity: 'medium',
      category: 'naming_and_sprite',
      items: eternalEntry.aliases,
      summary:
        'Endgame armor appears as "Eternal armor" (melee, magic, summoner) and "Eternal Armor" (ranged). Fargo\'s wiki page has no static File:Eternal armor.png sprite (uses animated Eternalarmorfull.gif).',
    });
  }

  // 4. Obsidian Armor casing (only if still present)
  const obsidianEntry = manifestById.get('obsidian-armor');
  if (hasRawItemName(allClassData, 'Obsidian Armor') || (obsidianEntry && obsidianEntry.aliases.length > 1)) {
    anomalies.push({
      id: 'obsidian-armor-casing',
      severity: 'low',
      category: 'naming',
      items: obsidianEntry?.aliases ?? ['Obsidian Armor'],
      summary:
        'Summoner Pre-Evil Boss uses "Obsidian Armor" (capital A), while Terraria wiki\'s canonical page title is "Obsidian armor".',
    });
  }

  // 5. Gilded Sceptre spelling (only if still present)
  if (hasRawItemName(allClassData, 'Gilded Sceptre')) {
    anomalies.push({
      id: 'gilded-sceptre-spelling',
      severity: 'medium',
      category: 'spelling',
      items: ['Gilded Sceptre'],
      summary:
        'Magic Pre-Evil Boss uses British spelling "Gilded Sceptre"; Fargo\'s wiki uses American spelling "Gilded Scepter".',
    });
  }

  // 6. Miss Drakovi's Fishing Pole crafting note
  anomalies.push({
    id: 'miss-drakovis-fishing-pole-note',
    severity: 'medium',
    category: 'note_accuracy',
    items: ["Miss Drakovi's Fishing Pole"],
    stageIds: ['pre-champion-of-cosmos', 'pre-abominationn'],
    summary:
      "Melee lists \"Miss Drakovi's Fishing Pole\" with note \"Crafted at Luminite Omniforge\"; its Fargo's wiki page is a stub Patreon item whose recipe template should be verified in-game against 2.0.",
  });

  // 7. Katana crafting note (only if still wrong)
  const melee = allClassData.find((c) => c.class === 'melee');
  const preEvil = melee?.stages.find((s) => s.stageId === 'pre-evil-boss');
  const katana = preEvil?.categories
    .find((c) => c.name === 'Weapons')
    ?.items.find((it) => it.name === 'Katana');
  if (katana && /Crafted at Tinkerer/i.test(katana.note ?? '')) {
    anomalies.push({
      id: 'katana-crafting-note',
      severity: 'high',
      category: 'note_accuracy',
      items: ['Katana'],
      stageIds: ['pre-evil-boss'],
      summary:
        'Melee Pre-Evil Boss notes Katana as "Crafted at Tinkerer\'s Workshop (Traveling Merchant)". Katana is normally purchased from the Traveling Merchant (not crafted).',
    });
  }

  // 8. Accessory sub-group prefix coverage (only if any class is missing subGroups)
  const prefixStats = allClassData.map((cls) => {
    let total = 0;
    let withSubGroup = 0;
    let emptyNotesAfterSplit = 0;
    for (const s of cls.stages) {
      const acc = s.categories.find((c) => c.name === 'Accessories');
      for (const it of acc?.items ?? []) {
        total++;
        if (it.subGroup) withSubGroup++;
        if (it.subGroup && !it.note) emptyNotesAfterSplit++;
      }
    }
    return { class: cls.class, total, withSubGroup, emptyNotesAfterSplit };
  });
  if (prefixStats.some((st) => st.withSubGroup < st.total)) {
    anomalies.push({
      id: 'accessory-subgroup-coverage',
      severity: 'medium',
      category: 'schema_completeness',
      summary: 'Some accessories are missing canonical sub-group labels.',
      details: prefixStats,
    });
  }

  // 9. Empty weapon notes in Magic & Ranged-only Ammo category
  let emptyMagicWeapons = 0;
  let totalMagicWeapons = 0;
  const magic = allClassData.find((c) => c.class === 'magic');
  for (const s of magic?.stages ?? []) {
    for (const it of s.categories.find((c) => c.name === 'Weapons')?.items ?? []) {
      totalMagicWeapons++;
      if (!it.note) emptyMagicWeapons++;
    }
  }
  anomalies.push({
    id: 'magic-empty-weapon-notes',
    severity: 'low',
    category: 'schema_completeness',
    summary: `Magic leaves ${emptyMagicWeapons}/${totalMagicWeapons} weapon notes blank, while Melee/Ranged/Summoner include acquisition or ammo-testing notes.`,
  });

  // 10. Boss suffix coverage in raw stageNotes
  anomalies.push({
    id: 'stage-notes-boss-suffix-coverage',
    severity: 'low',
    category: 'schema_completeness',
    summary:
      'Only Melee raw stageNotes included explicit "Side bosses:" / "Main boss:" suffixes across all 12 combat stages (Summoner matched on Pre-Deviantt and Pre-Mechanical; Ranged and Magic omitted them). Canonical boss lists were extracted into src/content/stages.json.',
  });

  // 11. Cross-class sub-group classification differences for shared accessories
  const grpByItem = new Map();
  for (const cls of allClassData) {
    for (const s of cls.stages) {
      for (const it of s.categories.find((c) => c.name === 'Accessories')?.items ?? []) {
        if (!it.subGroup) continue;
        if (!grpByItem.has(it.itemId)) grpByItem.set(it.itemId, new Set());
        grpByItem.get(it.itemId).add(`${cls.class}:${it.subGroup}`);
      }
    }
  }
  const diffs = [];
  for (const [id, set] of grpByItem) {
    const uniqueGrps = new Set([...set].map((v) => v.split(':')[1]));
    if (uniqueGrps.size > 1) {
      diffs.push({ itemId: id, assignments: [...set] });
    }
  }
  if (diffs.length > 0) {
    anomalies.push({
      id: 'shared-accessory-subgroup-diff',
      severity: 'low',
      category: 'cross_class_consistency',
      summary: `${diffs.length} shared accessories receive different sub-group labels across classes.`,
      details: diffs,
    });
  }

  return anomalies;
}

async function resolveBossIcons(stages, force) {
  const neededIcons = new Set();
  for (const st of stages) {
    for (const boss of st.sideBosses) {
      for (const icon of boss.icons) neededIcons.add(icon);
    }
    if (st.mainBoss) {
      for (const icon of st.mainBoss.icons) neededIcons.add(icon);
    }
  }

  const fileTitles = [...neededIcons].map((icon) => {
    const title = BOSS_ICON_FILES[icon];
    if (!title) throw new Error(`No wiki File title mapped for boss icon "${icon}"`);
    return title;
  });

  console.log(`Resolving ${fileTitles.length} boss map icons on fargosmods.wiki.gg...`);
  const infoMap = await batchQuery('fargos', fileTitles, {
    prop: 'imageinfo',
    iiprop: 'url|size',
  });

  let downloaded = 0;
  let skipped = 0;
  const missing = [];

  for (const icon of neededIcons) {
    const fileTitle = BOSS_ICON_FILES[icon];
    const hit = infoMap.get(fileTitle);
    const url = hit?.page?.imageinfo?.[0]?.url;
    if (!url) {
      missing.push({ icon, fileTitle });
      continue;
    }
    const destPath = path.join(ROOT, 'public', icon);
    const res = await downloadFile(url, destPath, force);
    if (res.skipped) skipped++;
    else downloaded++;
  }

  console.log(`Boss icons: ${downloaded} downloaded, ${skipped} cached, ${missing.length} missing`);
  return missing;
}

async function main() {
  const { stageFilter, force } = parseArgs();
  fs.mkdirSync(ITEMS_SPRITE_DIR, { recursive: true });
  fs.mkdirSync(BOSSES_SPRITE_DIR, { recursive: true });

  const stages = JSON.parse(fs.readFileSync(STAGES_PATH, 'utf8'));
  const missingBossIcons = await resolveBossIcons(stages, force);

  const { allClassData, bySlug } = collectClassData(stageFilter);
  const items = [...bySlug.values()].map((rec) => {
    const sortedVariants = [...rec.variantCounts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      id: rec.id,
      name: sortedVariants[0][0],
      aliases: sortedVariants.map(([v]) => v),
      occurrences: rec.occurrences,
    };
  });
  items.sort((a, b) => a.id.localeCompare(b.id));

  console.log(
    `Resolving ${items.length} unique items${stageFilter ? ` (stage=${stageFilter})` : ''}...`,
  );

  const names = items.map((it) => it.name);

  // 1. Wiki page resolution (Fargo's first, then Terraria for unresolved)
  console.log('Querying fargosmods.wiki.gg pages...');
  const fargoPages = await batchQuery('fargos', names, {
    prop: 'info',
    inprop: 'url',
  });
  const missingOnFargo = names.filter((n) => !fargoPages.has(n));
  console.log(`Querying terraria.wiki.gg pages (${missingOnFargo.length} remaining)...`);
  const terrariaPages = await batchQuery('terraria', missingOnFargo, {
    prop: 'info',
    inprop: 'url',
  });

  // 2. Direct File:<Name>.png lookup on both wikis
  const fileTitles = names.map((n) => `File:${n}.png`);
  console.log('Querying fargosmods.wiki.gg File:<Name>.png...');
  const fargoFiles = await batchQuery('fargos', fileTitles, {
    prop: 'imageinfo',
    iiprop: 'url|size',
  });
  console.log('Querying terraria.wiki.gg File:<Name>.png...');
  const terrariaFiles = await batchQuery('terraria', fileTitles, {
    prop: 'imageinfo',
    iiprop: 'url|size',
  });

  // 2b. Manual override sprite file lookups
  const overrideFileHits = new Map();
  const overrideFilesByWiki = { fargos: [], terraria: [] };
  for (const ov of Object.values(MANUAL_OVERRIDES)) {
    if (ov.spriteFile && overrideFilesByWiki[ov.wiki]) {
      overrideFilesByWiki[ov.wiki].push(ov.spriteFile);
    }
  }
  for (const wikiKey of ['fargos', 'terraria']) {
    if (overrideFilesByWiki[wikiKey].length === 0) continue;
    const hits = await batchQuery(wikiKey, overrideFilesByWiki[wikiKey], {
      prop: 'imageinfo',
      iiprop: 'url|size',
    });
    for (const [k, v] of hits) {
      overrideFileHits.set(`${wikiKey}:${k}`, v);
    }
  }

  const unresolvedItems = [];
  const manifest = [];
  const fallbackPageLookups = { fargos: [], terraria: [] };

  // Preliminary pass to collect pages needing infobox fallback image lookup
  const interim = new Map();
  for (const it of items) {
    const override = MANUAL_OVERRIDES[it.id];
    if (override) {
      const fileHit = overrideFileHits.get(`${override.wiki}:${override.spriteFile}`) ?? null;
      interim.set(it.id, {
        wiki: override.wiki,
        pageHit: {
          finalTitle: override.canonicalTitle,
          page: { fullurl: override.wikiUrl },
          redirected: false,
        },
        ambiguousRedirectTo: null,
        fileWiki: override.wiki,
        fileHit,
        fileTitle: override.spriteFile,
        nonStandardSprite: null,
        forceDownload: Boolean(override.forceDownload),
      });
      continue;
    }

    const fPage = fargoPages.get(it.name);
    const tPage = terrariaPages.get(it.name);

    let wiki = null;
    let pageHit = null;
    if (fPage && fPage.page.ns === 0 && fPage.page.fullurl?.includes('fargosmods.wiki.gg')) {
      wiki = 'fargos';
      pageHit = fPage;
    } else if (tPage && tPage.page.ns === 0 && tPage.page.fullurl?.includes('terraria.wiki.gg')) {
      wiki = 'terraria';
      pageHit = tPage;
    }

    // Ambiguity guard: reject redirects into "(Eternity Mode)" boss pages
    let ambiguousRedirectTo = null;
    if (
      pageHit &&
      pageHit.redirected &&
      /\(Eternity Mode\)/i.test(pageHit.finalTitle) &&
      !/\(Eternity Mode\)/i.test(it.name)
    ) {
      ambiguousRedirectTo = pageHit.finalTitle;
      wiki = null;
      pageHit = null;
    }

    const fileKey = `File:${it.name}.png`;
    const fFile = fargoFiles.get(fileKey);
    const tFile = terrariaFiles.get(fileKey);
    let fileWiki = null;
    let fileHit = null;
    if (wiki === 'terraria' && tFile) {
      fileWiki = 'terraria';
      fileHit = tFile;
    } else if (fFile) {
      fileWiki = 'fargos';
      fileHit = fFile;
    } else if (tFile) {
      fileWiki = 'terraria';
      fileHit = tFile;
    }

    if (!fileHit && pageHit && wiki) {
      fallbackPageLookups[wiki].push({ item: it, title: pageHit.finalTitle });
    }

    interim.set(it.id, {
      wiki,
      pageHit,
      ambiguousRedirectTo,
      fileWiki,
      fileHit,
      fileTitle: fileHit ? fileKey : null,
      nonStandardSprite: null,
      forceDownload: false,
    });
  }

  // Fallback infobox/images inspection for items with a page but no File:<Name>.png
  for (const wikiKey of ['fargos', 'terraria']) {
    const list = fallbackPageLookups[wikiKey];
    if (list.length === 0) continue;
    const titles = list.map((x) => x.title);
    console.log(`Fallback image lookup on ${wikiKey} for ${titles.length} pages...`);
    const revMap = await batchQuery(wikiKey, titles, {
      prop: 'revisions|images',
      rvprop: 'content',
      rvslots: 'main',
      imlimit: '50',
    });

    const extraFileTitles = [];
    const candidateByItem = new Map();
    for (const { item, title } of list) {
      const hit = revMap.get(title);
      if (!hit) continue;
      const wikitext = hit.page.revisions?.[0]?.slots?.main?.['*'] ?? '';
      const imgField = wikitext.match(/\|\s*image\s*=\s*([^\n|<]+)/i);
      let fileName = null;
      if (imgField) {
        const cleaned = imgField[1].trim().replace(/\[\[File:/i, '').replace(/\]\].*$/, '').trim();
        if (cleaned) fileName = cleaned.startsWith('File:') ? cleaned : `File:${cleaned}`;
      }
      if (!fileName) {
        const slugCompact = item.id.replace(/-/g, '');
        const pageImages = (hit.page.images ?? []).map((im) => im.title);
        const fullMatch = pageImages.find((t) => {
          const base = t.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
          return base === slugCompact || base === `${slugCompact}full`;
        });
        if (fullMatch) fileName = fullMatch;
      }
      if (fileName) {
        candidateByItem.set(item.id, fileName);
        extraFileTitles.push(fileName);
      }
    }

    if (extraFileTitles.length > 0) {
      const extraInfo = await batchQuery(wikiKey, extraFileTitles, {
        prop: 'imageinfo',
        iiprop: 'url|size',
      });
      for (const [itemId, fileName] of candidateByItem) {
        const hit = extraInfo.get(fileName);
        if (hit?.page?.imageinfo?.[0]?.url) {
          const state = interim.get(itemId);
          state.fileWiki = wikiKey;
          state.fileHit = hit;
          state.fileTitle = hit.finalTitle || fileName;
          const ext = extFromFileTitle(state.fileTitle, hit.page.imageinfo[0].url);
          if (ext !== 'png') {
            state.nonStandardSprite = state.fileTitle;
          }
        }
      }
    }
  }

  // Final pass: download sprites, write manifest entries, flag issues
  let downloadedSprites = 0;
  let cachedSprites = 0;

  for (const it of items) {
    const state = interim.get(it.id);
    const stagesSeen = [...new Set(it.occurrences.map((o) => o.stageId))];
    const classesSeen = [...new Set(it.occurrences.map((o) => o.class))];

    if (it.aliases.length > 1) {
      unresolvedItems.push({
        id: it.id,
        name: it.name,
        aliases: it.aliases,
        reason: 'case_mismatch',
        stages: stagesSeen,
        classes: classesSeen,
        note: `Multiple casings found in raw JSONs; canonicalized to "${it.name}".`,
      });
    }

    let sprite = null;
    let width = null;
    let height = null;
    const imgInfo = state.fileHit?.page?.imageinfo?.[0];

    if (imgInfo?.url) {
      const ext = extFromFileTitle(state.fileTitle ?? it.name, imgInfo.url);
      sprite = `sprites/items/${it.id}.${ext}`;
      width = imgInfo.width ?? null;
      height = imgInfo.height ?? null;
      const destPath = path.join(ROOT, 'public', sprite);
      try {
        const res = await downloadFile(imgInfo.url, destPath, force || Boolean(state.forceDownload));
        if (res.skipped) cachedSprites++;
        else downloadedSprites++;
      } catch (err) {
        console.error(`Failed downloading sprite for ${it.name}: ${err.message}`);
        sprite = null;
        unresolvedItems.push({
          id: it.id,
          name: it.name,
          reason: 'download_failed',
          stages: stagesSeen,
          classes: classesSeen,
          url: imgInfo.url,
          error: err.message,
        });
      }
    }

    const wikiUrl = state.pageHit?.page?.fullurl ?? null;
    const canonicalTitle = state.pageHit?.finalTitle ?? null;

    if (state.ambiguousRedirectTo) {
      const fSearch = await searchWiki('fargos', it.name);
      const tSearch = await searchWiki('terraria', it.name);
      unresolvedItems.push({
        id: it.id,
        name: it.name,
        reason: 'ambiguous_redirect',
        stages: stagesSeen,
        classes: classesSeen,
        redirectedTo: state.ambiguousRedirectTo,
        suggestions: { fargos: fSearch, terraria: tSearch },
        note: 'Rejected redirect to Eternity Mode boss page; needs manual weapon page disambiguation.',
      });
    } else if (!wikiUrl) {
      const fSearch = await searchWiki('fargos', it.name);
      const tSearch = await searchWiki('terraria', it.name);
      unresolvedItems.push({
        id: it.id,
        name: it.name,
        reason: 'unresolved_wiki_page',
        stages: stagesSeen,
        classes: classesSeen,
        hasSprite: Boolean(sprite),
        suggestions: { fargos: fSearch, terraria: tSearch },
      });
    }

    if (state.nonStandardSprite) {
      unresolvedItems.push({
        id: it.id,
        name: it.name,
        reason: 'non_standard_sprite',
        stages: stagesSeen,
        classes: classesSeen,
        spriteFile: state.nonStandardSprite,
        downloadedTo: sprite,
      });
    } else if (!sprite) {
      unresolvedItems.push({
        id: it.id,
        name: it.name,
        reason: 'missing_sprite',
        stages: stagesSeen,
        classes: classesSeen,
        wikiUrl,
      });
    }

    let status = 'flagged';
    if (wikiUrl && sprite) status = 'verified';
    else if (sprite && !wikiUrl) status = 'sprite_only';
    else if (wikiUrl && !sprite) status = 'page_only';

    manifest.push({
      id: it.id,
      name: it.name,
      aliases: it.aliases,
      sprite,
      wikiUrl,
      wiki: state.wiki ?? state.fileWiki ?? null,
      canonicalTitle,
      width,
      height,
      status,
    });
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const manifestById = new Map(manifest.map((m) => [m.id, m]));
  const dataAnomalies = buildDataAnomalies(allClassData, manifestById);

  const summary = {
    totalUniqueItems: manifest.length,
    verified: manifest.filter((m) => m.status === 'verified').length,
    spriteOnly: manifest.filter((m) => m.status === 'sprite_only').length,
    pageOnly: manifest.filter((m) => m.status === 'page_only').length,
    flagged: manifest.filter((m) => m.status === 'flagged').length,
    spritesDownloaded: downloadedSprites,
    spritesCached: cachedSprites,
    missingBossIcons: missingBossIcons.length,
    unresolvedEntryCount: unresolvedItems.length,
    dataAnomalyCount: dataAnomalies.length,
  };

  const flaggedReport = {
    generatedAt: new Date().toISOString(),
    stageFilter: stageFilter ?? 'all',
    summary,
    missingBossIcons,
    unresolvedItems,
    dataAnomalies,
  };

  fs.writeFileSync(FLAGGED_PATH, JSON.stringify(flaggedReport, null, 2) + '\n', 'utf8');

  console.log('Done!');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
