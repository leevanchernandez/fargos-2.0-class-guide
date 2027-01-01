#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const AVAILABILITY_PATH = path.join(ROOT, 'sources', 'enchantment-availability.json');
const OUT_PATH = path.join(ROOT, 'sources', 'enchantment-descriptions.json');
const API_BASE = 'https://fargosmods.wiki.gg/api.php';
const USER_AGENT =
  'FargosClassGuideBot/1.0 (https://github.com/leevanchernandez/fargos-2.0-class-guide)';
const BATCH_SIZE = 40;

function itemSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseTooltipLines(wikitext) {
  const match = wikitext.match(/\|\s*tooltip\s*=\s*([\s\S]*?)(?=\n\s*\||\n\s*\}\})/);
  if (!match) return [];

  let raw = match[1].trim();
  raw = raw.replace(/\{\{color\|([\s\S]*?)\|#[0-9a-fA-F]+\}\}/gi, '$1');
  raw = raw.replace(/<\/?span[^>]*>/gi, '');

  const lines = raw
    .split(/<br\s*\/?>/i)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // Drop trailing flavor quote line (e.g. 'It's the quenchiest!')
  if (lines.length > 0 && /^['‘]/.test(lines[lines.length - 1]) && /['’]$/.test(lines[lines.length - 1])) {
    lines.pop();
  }

  // Drop dynamic in-game placeholder lines
  return lines.filter((line) => !/^Current discount:\s*\[DISCOUNT\]%$/i.test(line));
}

function extractActiveSkill(tooltipLines) {
  for (const line of tooltipLines) {
    const m = line.match(/^Grants Active Skill:\s*(.+)$/i);
    if (m) return m[1].trim();
  }
  return null;
}

async function fetchBatch(titles) {
  const params = new URLSearchParams({
    action: 'query',
    titles: titles.join('|'),
    redirects: '1',
    prop: 'revisions',
    rvprop: 'content|ids',
    rvslots: 'main',
    format: 'json',
    formatversion: '2',
  });
  const res = await fetch(`${API_BASE}?${params}`, {
    headers: { 'User-Agent': USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching wiki tooltips batch`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(`MediaWiki error: ${JSON.stringify(json.error)}`);
  }
  return json.query;
}

async function main() {
  const availability = JSON.parse(fs.readFileSync(AVAILABILITY_PATH, 'utf8'));
  const existing = fs.existsSync(OUT_PATH)
    ? JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'))
    : { entries: {} };
  const existingEntries = existing.entries ?? {};

  const enchantments = availability.sections.flatMap((section) => section.entries);
  const byTitle = new Map();
  const redirectMap = new Map();

  for (let i = 0; i < enchantments.length; i += BATCH_SIZE) {
    const batchNames = enchantments.slice(i, i + BATCH_SIZE).map((e) => e.name);
    const query = await fetchBatch(batchNames);

    if (Array.isArray(query.normalized)) {
      for (const n of query.normalized) {
        redirectMap.set(n.from, n.to);
      }
    }
    if (Array.isArray(query.redirects)) {
      for (const r of query.redirects) {
        redirectMap.set(r.from, r.to);
      }
    }
    for (const page of query.pages ?? []) {
      byTitle.set(page.title, page);
    }
  }

  const missingPages = [];
  const missingDescriptions = [];
  const changedTooltips = [];
  const entries = {};

  for (const item of enchantments) {
    const id = item.slug || itemSlug(item.name);
    let resolvedTitle = item.name;
    for (let hop = 0; hop < 5 && redirectMap.has(resolvedTitle); hop++) {
      resolvedTitle = redirectMap.get(resolvedTitle);
    }
    const page = byTitle.get(resolvedTitle) ?? byTitle.get(item.name);
    if (!page || page.missing || !page.revisions?.[0]?.slots?.main?.content) {
      missingPages.push(item.name);
      continue;
    }

    const rev = page.revisions[0];
    const wikitext = rev.slots.main.content;
    const tooltipLines = parseTooltipLines(wikitext);
    const activeSkill = extractActiveSkill(tooltipLines);
    const prev = existingEntries[id];

    if (
      prev &&
      Array.isArray(prev.tooltipLines) &&
      prev.tooltipLines.length > 0 &&
      JSON.stringify(prev.tooltipLines) !== JSON.stringify(tooltipLines)
    ) {
      changedTooltips.push(item.name);
    }

    const description = prev?.description?.trim() || '';
    if (!description) {
      missingDescriptions.push(item.name);
    }

    entries[id] = {
      name: item.name,
      activeSkill,
      description,
      wikiRevId: rev.revid ?? null,
      tooltipLines,
    };
  }

  if (missingPages.length > 0) {
    throw new Error(`Missing wiki pages (${missingPages.length}): ${missingPages.join(', ')}`);
  }

  const sortedEntries = {};
  for (const key of Object.keys(entries).sort()) {
    sortedEntries[key] = entries[key];
  }

  const output = {
    source: `${API_BASE} (item infobox tooltips)`,
    fetchedAt: new Date().toISOString(),
    totalCount: Object.keys(sortedEntries).length,
    entries: sortedEntries,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const activeCount = Object.values(sortedEntries).filter((e) => e.activeSkill !== null).length;
  console.log(
    `Wrote ${path.relative(ROOT, OUT_PATH)} (${output.totalCount} enchantments, ${activeCount} with active skills)`,
  );
  if (changedTooltips.length > 0) {
    console.warn(`Tooltips changed since last fetch (${changedTooltips.length}): ${changedTooltips.join(', ')}`);
  }
  if (missingDescriptions.length > 0) {
    console.warn(`Missing curated descriptions (${missingDescriptions.length}): ${missingDescriptions.join(', ')}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
