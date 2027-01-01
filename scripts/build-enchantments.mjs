#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const AVAILABILITY_TO_STAGE = {
  'Always available': { stageId: 'pre-boss', availabilityOrder: 0 },
  'Goblin Army': { stageId: 'pre-boss', availabilityOrder: 1 },
  'King Slime': { stageId: 'pre-boss', availabilityOrder: 2 },
  'Eater of Worlds or Brain of Cthulhu': { stageId: 'pre-deviantt', availabilityOrder: 3 },
  'Queen Bee': { stageId: 'pre-deviantt', availabilityOrder: 4 },
  'Skeletron': { stageId: 'pre-deviantt', availabilityOrder: 5 },
  'Wall of Flesh': { stageId: 'pre-mechanical', availabilityOrder: 6 },
  'Queen Slime': { stageId: 'pre-mechanical', availabilityOrder: 7 },
  'Any Mechanical Boss': { stageId: 'pre-mechanical', availabilityOrder: 8 },
  'The Twins': { stageId: 'pre-mechanical', availabilityOrder: 9 },
  'All Mechanical Bosses': { stageId: 'pre-plantera', availabilityOrder: 10 },
  'Plantera': { stageId: 'pre-golem', availabilityOrder: 11 },
  'Golem': { stageId: 'pre-lunatic-cultist', availabilityOrder: 12 },
  'Betsy': { stageId: 'pre-lunatic-cultist', availabilityOrder: 13 },
  'Moon Lord': { stageId: 'pre-champion-of-cosmos', availabilityOrder: 14 },
};

function itemSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function main() {
  const [availabilityRaw, descriptionsRaw, stagesRaw, manifestRaw] = await Promise.all([
    readFile(path.join(ROOT, 'sources/enchantment-availability.json'), 'utf8'),
    readFile(path.join(ROOT, 'sources/enchantment-descriptions.json'), 'utf8'),
    readFile(path.join(ROOT, 'src/content/stages.json'), 'utf8'),
    readFile(path.join(ROOT, 'src/content/items-manifest.json'), 'utf8'),
  ]);

  const availabilityData = JSON.parse(availabilityRaw);
  const descriptionsData = JSON.parse(descriptionsRaw);
  const descriptionEntries = descriptionsData.entries ?? {};
  const stagesData = JSON.parse(stagesRaw);
  const manifestData = JSON.parse(manifestRaw);

  const stageById = new Map(stagesData.map((s) => [s.id, s]));
  const manifestById = new Map();
  for (const item of manifestData) {
    manifestById.set(item.id, item);
    if (Array.isArray(item.aliases)) {
      for (const alias of item.aliases) {
        const aliasSlug = itemSlug(alias);
        if (aliasSlug && !manifestById.has(aliasSlug)) {
          manifestById.set(aliasSlug, item);
        }
      }
    }
  }

  const unmapped = [];
  const missingSprites = [];
  const missingDescriptions = [];
  const built = [];

  for (const section of availabilityData.sections) {
    const era = section.era;
    for (const entry of section.entries) {
      const mapping = AVAILABILITY_TO_STAGE[entry.availability];
      if (!mapping) {
        unmapped.push(`${entry.name} (${entry.availability})`);
        continue;
      }

      const stage = stageById.get(mapping.stageId);
      if (!stage) {
        throw new Error(`Mapped stageId "${mapping.stageId}" not found in src/content/stages.json`);
      }

      const id = entry.slug || itemSlug(entry.name);
      const manifestItem = manifestById.get(id) ?? manifestById.get(itemSlug(entry.name));

      if (!manifestItem || !manifestItem.sprite) {
        missingSprites.push(`${entry.name} (id: ${id})`);
        continue;
      }

      const descEntry = descriptionEntries[id];
      const description = descEntry?.description?.trim() ?? '';
      if (!description) {
        missingDescriptions.push(`${entry.name} (id: ${id})`);
        continue;
      }

      built.push({
        id,
        name: entry.name,
        era,
        availability: entry.availability,
        stageId: stage.id,
        stageTitle: stage.title,
        stageOrder: stage.order,
        notes: entry.notes ?? null,
        activeSkill: descEntry.activeSkill ?? null,
        description,
        wikiUrl: entry.wikiUrl,
        sprite: manifestItem.sprite,
        width: manifestItem.width ?? null,
        height: manifestItem.height ?? null,
        _availabilityOrder: mapping.availabilityOrder,
      });
    }
  }

  if (unmapped.length > 0) {
    throw new Error(`Unmapped enchantment availability values:\n  - ${unmapped.join('\n  - ')}`);
  }

  if (missingSprites.length > 0) {
    throw new Error(
      `Enchantments missing sprites in src/content/items-manifest.json (${missingSprites.length}):\n  - ${missingSprites.join('\n  - ')}`,
    );
  }

  if (missingDescriptions.length > 0) {
    throw new Error(
      `Enchantments missing descriptions in sources/enchantment-descriptions.json (${missingDescriptions.length}):\n  - ${missingDescriptions.join('\n  - ')}`,
    );
  }

  built.sort((a, b) => {
    if (a.stageOrder !== b.stageOrder) return a.stageOrder - b.stageOrder;
    if (a._availabilityOrder !== b._availabilityOrder) {
      return a._availabilityOrder - b._availabilityOrder;
    }
    return a.name.localeCompare(b.name);
  });

  const output = built.map(({ _availabilityOrder, ...rest }) => rest);

  if (output.length !== 67) {
    throw new Error(`Expected 67 enchantments, got ${output.length}`);
  }

  const outPath = path.join(ROOT, 'src/content/enchantments.json');
  await writeFile(outPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${output.length} enchantments to src/content/enchantments.json`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
