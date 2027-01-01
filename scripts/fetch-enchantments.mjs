import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_PATH = path.join(ROOT, 'sources', 'enchantment-availability.json');
const SOURCE_URL = 'https://fargosmods.wiki.gg/wiki/Guide:Enchantment_Availability';
const API_URL =
  'https://fargosmods.wiki.gg/api.php?' +
  new URLSearchParams({
    action: 'parse',
    page: 'Guide:Enchantment_Availability',
    prop: 'wikitext|revid|displaytitle',
    format: 'json',
    formatversion: '2',
  });
const USER_AGENT =
  'FargosClassGuideBot/1.0 (https://github.com/leevanchernandez/fargos-2.0-class-guide)';

function itemSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanWikiText(raw) {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/''+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNote(cell) {
  const noteMatch = cell.match(/\{\{note\|([^}]+)\}\}/i);
  if (!noteMatch) return { availabilityRaw: cell, note: null };

  const params = noteMatch[1].split('|').map((p) => p.trim());
  const textParam = params.find((p) => !/^(small|block|paren|indent)=/i.test(p)) ?? '';
  const availabilityRaw = cell.replace(noteMatch[0], '');
  return {
    availabilityRaw,
    note: cleanWikiText(textParam),
  };
}

function parseSections(wikitext) {
  const sectionRegex = /^==\s*([^=]+?)\s*==$/gm;
  const headers = [];
  let m;
  while ((m = sectionRegex.exec(wikitext)) !== null) {
    headers.push({ title: m[1].trim(), start: m.index + m[0].length, headerStart: m.index });
  }

  const sections = [];
  for (let i = 0; i < headers.length; i++) {
    const end = i + 1 < headers.length ? headers[i + 1].headerStart : wikitext.length;
    const body = wikitext.slice(headers[i].start, end);
    const entries = [];

    const rowChunks = body.split(/^\|-/m);
    for (const chunk of rowChunks) {
      const itemMatch = chunk.match(/\{\{item\|([^|}]+)(?:\|[^}]*)?\}\}/i);
      if (!itemMatch) continue;
      const name = itemMatch[1].trim();
      const afterItem = chunk.slice(chunk.indexOf(itemMatch[0]) + itemMatch[0].length);
      const cellSplit = afterItem.split('||');
      const rawAvailabilityCell = (cellSplit[1] ?? '').split('||')[0].replace(/\|\}\s*[\s\S]*$/, '').trim();
      const { availabilityRaw, note } = extractNote(rawAvailabilityCell);
      const availability = cleanWikiText(availabilityRaw);

      const wikiTitle = encodeURIComponent(name.replace(/ /g, '_')).replace(/%2F/g, '/');
      entries.push({
        name,
        slug: itemSlug(name),
        availability,
        notes: note,
        wikiUrl: `https://fargosmods.wiki.gg/wiki/${wikiTitle}`,
      });
    }

    sections.push({
      era: headers[i].title,
      entries,
    });
  }

  return sections;
}

async function main() {
  const res = await fetch(API_URL, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching Enchantment Availability`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(`MediaWiki error: ${JSON.stringify(json.error)}`);
  }

  const wikitext = json.parse.wikitext;
  const revid = json.parse.revid;
  const introMatch = wikitext.match(/As of[\s\S]*?for easy reference\./i);
  const versionNote = introMatch ? cleanWikiText(introMatch[0]) : null;
  const sections = parseSections(wikitext);
  const totalCount = sections.reduce((sum, s) => sum + s.entries.length, 0);

  const snapshot = {
    sourceUrl: SOURCE_URL,
    fetchedAt: new Date().toISOString(),
    revid,
    versionNote,
    totalCount,
    sections,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  console.log(
    `Wrote ${path.relative(ROOT, OUT_PATH)} (revid ${revid}, ${totalCount} enchantments across ${sections.map((s) => `${s.era}:${s.entries.length}`).join(', ')})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
