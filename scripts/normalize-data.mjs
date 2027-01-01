import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW_DIR = path.join(ROOT, 'sources', 'raw-extracts');
const OUT_CLASSES_DIR = path.join(ROOT, 'src', 'content', 'classes');
const OUT_STAGES = path.join(ROOT, 'src', 'content', 'stages.json');

export function itemSlug(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CLASS_MAP = [
  { rawFile: 'melee.json', id: 'melee', className: 'melee', label: 'Melee' },
  { rawFile: 'ranger.json', id: 'ranged', className: 'ranged', label: 'Ranged' },
  { rawFile: 'mage.json', id: 'magic', className: 'magic', label: 'Magic' },
  { rawFile: 'summoner.json', id: 'summoner', className: 'summoner', label: 'Summoner' },
];

const CANONICAL_STAGES = [
  { id: 'pre-boss', title: 'Pre-Boss' },
  { id: 'pre-evil-boss', title: 'Pre-Evil Boss' },
  { id: 'pre-deviantt', title: 'Pre-Deviantt' },
  { id: 'pre-wall-of-flesh', title: 'Pre-Wall of Flesh' },
  { id: 'pre-mechanical', title: 'Pre-Mechanical' },
  { id: 'pre-plantera', title: 'Pre-Plantera' },
  { id: 'pre-golem', title: 'Pre-Golem' },
  { id: 'pre-lunatic-cultist', title: 'Pre-Lunatic Cultist' },
  { id: 'pre-moon-lord', title: 'Pre-Moon Lord' },
  { id: 'pre-champion-of-cosmos', title: 'Pre-Champion of Cosmos' },
  { id: 'pre-abominationn', title: 'Pre-Abominationn' },
  { id: 'pre-mutant', title: 'Pre-Mutant' },
  { id: 'endgame', title: 'Endgame' },
];

const STAGE_BLURBS = {
  'pre-boss':
    'Collect basic resources and use InstaHouse for NPCs. Explore a Living Tree to find the Squirrel Coat of Arms to summon Trojan Squirrel and free the Squirrel NPC to buy an Enchanted Tree. Gather Life Crystals underground, and after defeating King Slime use a Suspicious Looking Eye to summon Eye of Cthulhu.',
  'pre-evil-boss':
    "Explore every part of the world including the Underworld, and grab Tim's Concoction so enemies drop potions. Defeat 2 Vagrant Souls from Cursed Urns in the desert pyramid to fight Cursed Coffin, then summon your evil boss by breaking 3 orbs or using a Bloody Spine / Worm Food.",
  'pre-deviantt':
    "Craft a pickaxe strong enough to mine Hellstone. Defeat Skeletron for Dungeon access and a Shadow Key for Underworld chests, then summon Deviantt using Deviantt's Curse.",
  'pre-wall-of-flesh':
    'Defeating Deviantt unlocks Deviating Energy for mixed-use accessories and equipment. Prepare your Underworld arena and throw a Guide Voodoo Doll into lava to summon the Wall of Flesh.',
  'pre-mechanical':
    'Entering Hardmode unlocks new ores, the Hallow, and souls. Smash altars to spawn Hardmode ores, place an Omnistation in your arena for buffs, and summon Banished Baron underwater in the Ocean with a Mechanical Lure before tackling the Mechanical Bosses.',
  'pre-plantera':
    "Mine Chlorophyte Ore with a Pickaxe Axe and consume Life Fruit plus a shimmered Aegis Fruit for 500 HP and +4 defense. Summon Lifelight with a Crystalline Effigy in the Hallow, then break a bulb in the Underground Jungle or use Plantera's Fruit to summon Plantera.",
  'pre-golem':
    'Use the Temple Key from Plantera to unlock the Jungle Temple. Gather Ectoplasm and open Biome Chests in the Dungeon, fight the two seasonal events for upgrades, and summon Golem using a Lihzahrd Power Cell on the Lihzahrd Altar.',
  'pre-lunatic-cultist':
    "Fight Duke Fishron and Empress of Light (plus Betsy as an optional side boss) for late-Hardmode gear. Summon Lunatic Cultist by defeating the Cultists at the Dungeon entrance or using a Zealot's Possession.",
  'pre-moon-lord':
    "Defeating Lunatic Cultist starts the Lunar Invasion and drops Mutant's Pact, granting an extra accessory slot reserved for enchantments, souls, or forces. Defeat the 4 Lunar Pillars or use a Celestial Sigil to summon Moon Lord.",
  'pre-champion-of-cosmos':
    'Use Luminite to craft the Luminite Omniforge and Crucible of the Cosmos to make Souls and Forces. Craft the Sigil of Champions to fight Champions across biomes for Force ingredients, then use it in Space to summon Eridanus, Champion of Cosmos.',
  'pre-abominationn':
    "Champion of Cosmos drops Starstep Crystal to craft upgraded armor and a new Force. Summon Abominationn using Abominationn's Curse.",
  'pre-mutant':
    "Abominationn drops Abominable Energy for new Souls and easier recipes. Craft the Soul of the Universe, Soul of Dimensions, Soul of the Master, and Soul of Terraria, then summon Mutant using Mutant's Curse.",
  endgame:
    'Combine the Soul of the Universe, Soul of Dimensions, Soul of the Master, and Soul of Terraria with 30 Eternal Energy from Mutant to craft the Soul of Eternity.',
};

const BOSS_META = {
  'Trojan Squirrel': {
    slug: 'trojan-squirrel',
    icons: ['sprites/bosses/trojan-squirrel.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Trojan_Squirrel',
  },
  'King Slime': {
    slug: 'king-slime',
    icons: ['sprites/bosses/king-slime.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/King_Slime_(Eternity_Mode)',
  },
  'Eye of Cthulhu': {
    slug: 'eye-of-cthulhu',
    icons: ['sprites/bosses/eye-of-cthulhu.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Eye_of_Cthulhu_(Eternity_Mode)',
  },
  'Cursed Coffin': {
    slug: 'cursed-coffin',
    icons: ['sprites/bosses/cursed-coffin.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Cursed_Coffin',
  },
  'Eater of Worlds': {
    slug: 'eater-of-worlds',
    icons: ['sprites/bosses/eater-of-worlds.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Eater_of_Worlds_(Eternity_Mode)',
  },
  'Brain of Cthulhu': {
    slug: 'brain-of-cthulhu',
    icons: ['sprites/bosses/brain-of-cthulhu.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Brain_of_Cthulhu_(Eternity_Mode)',
  },
  'Queen Bee': {
    slug: 'queen-bee',
    icons: ['sprites/bosses/queen-bee.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Queen_Bee_(Eternity_Mode)',
  },
  Deerclops: {
    slug: 'deerclops',
    icons: ['sprites/bosses/deerclops.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Deerclops_(Eternity_Mode)',
  },
  Skeletron: {
    slug: 'skeletron',
    icons: ['sprites/bosses/skeletron.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Skeletron_(Eternity_Mode)',
  },
  Deviantt: {
    slug: 'deviantt',
    icons: ['sprites/bosses/deviantt.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Deviantt_(boss)',
  },
  'Wall of Flesh': {
    slug: 'wall-of-flesh',
    icons: ['sprites/bosses/wall-of-flesh.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Wall_of_Flesh_(Eternity_Mode)',
  },
  'Queen Slime': {
    slug: 'queen-slime',
    icons: ['sprites/bosses/queen-slime.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Queen_Slime_(Eternity_Mode)',
  },
  'Banished Baron': {
    slug: 'banished-baron',
    icons: ['sprites/bosses/banished-baron.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Banished_Baron',
  },
  'The Mechs': {
    slug: 'the-mechs',
    icons: [
      'sprites/bosses/the-destroyer.png',
      'sprites/bosses/retinazer.png',
      'sprites/bosses/spazmatism.png',
      'sprites/bosses/skeletron-prime.png',
    ],
    wikiUrl: 'https://terraria.wiki.gg/wiki/Mechanical_bosses',
  },
  Lifelight: {
    slug: 'lifelight',
    icons: ['sprites/bosses/lifelight.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Lifelight',
  },
  Plantera: {
    slug: 'plantera',
    icons: ['sprites/bosses/plantera.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Plantera_(Eternity_Mode)',
  },
  Golem: {
    slug: 'golem',
    icons: ['sprites/bosses/golem.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Golem_(Eternity_Mode)',
  },
  'Duke Fishron': {
    slug: 'duke-fishron',
    icons: ['sprites/bosses/duke-fishron.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Duke_Fishron_(Eternity_Mode)',
  },
  'Empress of Light': {
    slug: 'empress-of-light',
    icons: ['sprites/bosses/empress-of-light.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Empress_of_Light_(Eternity_Mode)',
  },
  Betsy: {
    slug: 'betsy',
    icons: ['sprites/bosses/betsy.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Betsy_(Eternity_Mode)',
  },
  'Lunatic Cultist': {
    slug: 'lunatic-cultist',
    icons: ['sprites/bosses/lunatic-cultist.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Lunatic_Cultist_(Eternity_Mode)',
  },
  'Moon Lord': {
    slug: 'moon-lord',
    icons: ['sprites/bosses/moon-lord.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Moon_Lord_(Eternity_Mode)',
  },
  'Eridanus, Champion of Cosmos': {
    slug: 'eridanus-champion-of-cosmos',
    icons: ['sprites/bosses/eridanus.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Eridanus,_Champion_of_Cosmos',
  },
  Abominationn: {
    slug: 'abominationn',
    icons: ['sprites/bosses/abominationn.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Abominationn_(boss)',
  },
  Mutant: {
    slug: 'mutant',
    icons: ['sprites/bosses/mutant.png'],
    wikiUrl: 'https://fargosmods.wiki.gg/wiki/Mutant_(boss)',
  },
};

const CATEGORY_ORDER = ['Weapons', 'Armor', 'Accessories', 'Ammo'];

const SUBGROUP_CANONICAL = {
  'class specific': 'Class-specific',
  'class-specific': 'Class-specific',
  combat: 'Combat',
  'mixed use': 'Mixed Use',
  mobility: 'Mobility',
};

const ITEM_NAME_REWRITES = {
  'Gilded Sceptre': 'Gilded Scepter',
  "Monk's armor": 'Monk armor',
  'Obsidian Armor': 'Obsidian armor',
  'Eternal Armor': 'Eternal armor',
};

const ACCESSORY_SUBGROUP_OVERRIDES = {
  // Unified 9 conflicts
  'supreme-deathbringer-fairy': 'Mixed Use',
  'wizard-enchantment': 'Combat',
  'force-of-earth': 'Mixed Use',
  'cosmic-core': 'Combat',
  'force-of-cosmos': 'Mixed Use',
  'soul-of-the-universe': 'Class-specific',
  'anabasis-cell': 'Combat',
  'soul-of-the-master': 'Mixed Use',
  'mutant-antibodies': 'Combat',
  // Assigned 19 Magic/Summoner/Endgame accessories
  'arch-wizards-soul': 'Class-specific',
  'band-of-starpower': 'Class-specific',
  'celestial-emblem': 'Class-specific',
  'conjurists-soul': 'Class-specific',
  'master-ninja-gear': 'Mobility',
  'meteor-enchantment': 'Combat',
  'nebula-enchantment': 'Class-specific',
  'necromantic-scroll': 'Class-specific',
  'papyrus-scarab': 'Class-specific',
  'pearlwood-enchantment': 'Class-specific',
  'pygmy-necklace': 'Class-specific',
  'rotting-heart': 'Mixed Use',
  'shark-tooth-necklace': 'Combat',
  'sorcerer-emblem': 'Class-specific',
  'soul-of-eternity': 'Mixed Use',
  'spider-enchantment': 'Class-specific',
  'squires-shield': 'Class-specific',
  'summoner-emblem': 'Class-specific',
  'tiki-enchantment': 'Class-specific',
};

function parseBossSentences(notes) {
  let cleaned = notes ?? '';
  let sideBossNames = [];
  let mainBossName = null;

  const sideMatch = cleaned.match(/\s*Side bosses?:\s*([^.]+)\./i);
  if (sideMatch) {
    sideBossNames = sideMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    cleaned = cleaned.replace(sideMatch[0], '');
  }

  const mainMatch = cleaned.match(/\s*Main boss:\s*([^.]+)\./i);
  if (mainMatch) {
    mainBossName = mainMatch[1].trim();
    cleaned = cleaned.replace(mainMatch[0], '');
  }

  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  return { cleanedNotes: cleaned, sideBossNames, mainBossName };
}

function splitAccessoryNote(note) {
  const trimmed = (note ?? '').trim();
  const match = trimmed.match(/^(Class[- ]specific|Combat|Mixed Use|Mobility)(?:\s*;\s*(.*)|\s*)$/i);
  if (!match) {
    return { subGroup: undefined, note: trimmed };
  }
  const canonical = SUBGROUP_CANONICAL[match[1].toLowerCase()];
  return {
    subGroup: canonical,
    note: (match[2] ?? '').trim(),
  };
}

function toBossBadge(name) {
  const meta = BOSS_META[name];
  if (!meta) {
    throw new Error(`Missing boss metadata for "${name}"`);
  }
  return {
    name,
    slug: meta.slug,
    icons: meta.icons,
    wikiUrl: meta.wikiUrl,
  };
}

function main() {
  fs.mkdirSync(OUT_CLASSES_DIR, { recursive: true });

  const stageBossCollector = new Map();
  for (const st of CANONICAL_STAGES) {
    stageBossCollector.set(st.id, { sideBosses: [], mainBoss: null });
  }

  let totalItems = 0;
  let splitCount = 0;
  let backfilledNotes = 0;

  // Canonical accessory subGroup map seeded with explicit overrides
  const canonicalSubGroup = new Map(Object.entries(ACCESSORY_SUBGROUP_OVERRIDES));
  // Non-empty accessory notes by class for backfilling shared accessories
  const accessoryNotesByClass = new Map(CLASS_MAP.map((c) => [c.className, new Map()]));

  // Pass 1: Read and normalize all 4 classes
  const classOutputs = [];
  for (const cfg of CLASS_MAP) {
    const rawPath = path.join(RAW_DIR, cfg.rawFile);
    const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));

    if (!Array.isArray(raw.stages) || raw.stages.length !== CANONICAL_STAGES.length) {
      throw new Error(`${cfg.rawFile} has ${raw.stages?.length} stages, expected ${CANONICAL_STAGES.length}`);
    }

    const classNoteMap = accessoryNotesByClass.get(cfg.className);

    const stages = raw.stages.map((rawStage, index) => {
      const canonical = CANONICAL_STAGES[index];
      if (rawStage.stageTitle !== canonical.title) {
        throw new Error(
          `${cfg.rawFile} stage[${index}] mismatch: got "${rawStage.stageTitle}", expected "${canonical.title}"`,
        );
      }

      const { cleanedNotes, sideBossNames, mainBossName } = parseBossSentences(rawStage.stageNotes);
      const collector = stageBossCollector.get(canonical.id);
      if (sideBossNames.length > 0 && collector.sideBosses.length === 0) {
        collector.sideBosses = sideBossNames;
      }
      if (mainBossName && !collector.mainBoss) {
        collector.mainBoss = mainBossName;
      }

      const categories = [...rawStage.categories]
        .sort((a, b) => CATEGORY_ORDER.indexOf(a.name) - CATEGORY_ORDER.indexOf(b.name))
        .map((cat) => ({
          name: cat.name,
          items: cat.items.map((item) => {
            totalItems++;
            const canonicalName = ITEM_NAME_REWRITES[item.name] ?? item.name;
            const id = itemSlug(canonicalName);
            let note = (item.note ?? '').trim();

            if (cfg.className === 'melee' && canonical.id === 'pre-evil-boss' && canonicalName === 'Katana') {
              note = 'Sold by Traveling Merchant';
            }

            const normalizedItem = {
              name: canonicalName,
              itemId: id,
              note,
              timestamp: item.timestamp ?? '',
              confidence: item.confidence ?? 'high',
            };

            if (cat.name === 'Accessories') {
              const split = splitAccessoryNote(note);
              if (split.subGroup) {
                normalizedItem.subGroup = split.subGroup;
                normalizedItem.note = split.note;
                splitCount++;
                if (!canonicalSubGroup.has(id)) {
                  canonicalSubGroup.set(id, split.subGroup);
                }
              }
              if (normalizedItem.note && !classNoteMap.has(id)) {
                classNoteMap.set(id, normalizedItem.note);
              }
            }
            return normalizedItem;
          }),
        }));

      return {
        stageId: canonical.id,
        stageTitle: canonical.title,
        stageNotes: cleanedNotes,
        categories,
      };
    });

    classOutputs.push({
      id: cfg.id,
      class: cfg.className,
      label: cfg.label,
      stages,
    });
  }

  // Pass 2: Standardize accessory subGroup across all 4 classes & backfill empty accessory notes
  const backfillOrder = ['melee', 'magic', 'summoner', 'ranged'];
  const missingSubGroups = new Set();

  for (const outObj of classOutputs) {
    for (const stage of outObj.stages) {
      for (const cat of stage.categories) {
        if (cat.name !== 'Accessories') continue;
        for (const item of cat.items) {
          const subGroup = canonicalSubGroup.get(item.itemId);
          if (!subGroup) {
            missingSubGroups.add(`${item.itemId} (${item.name})`);
          } else {
            item.subGroup = subGroup;
          }

          if (!item.note) {
            for (const srcClass of backfillOrder) {
              const candidate = accessoryNotesByClass.get(srcClass)?.get(item.itemId);
              if (candidate) {
                item.note = candidate;
                backfilledNotes++;
                break;
              }
            }
          }
        }
      }
    }
  }

  if (missingSubGroups.size > 0) {
    throw new Error(`Missing canonical subGroup for accessories: ${[...missingSubGroups].join(', ')}`);
  }

  for (const outObj of classOutputs) {
    const outPath = path.join(OUT_CLASSES_DIR, `${outObj.id}.json`);
    fs.writeFileSync(outPath, JSON.stringify(outObj, null, 2) + '\n', 'utf8');
    console.log(`Wrote ${path.relative(ROOT, outPath)} (${outObj.stages.length} stages)`);
  }

  const stagesOutput = CANONICAL_STAGES.map((st, order) => {
    const collected = stageBossCollector.get(st.id);
    return {
      id: st.id,
      order,
      title: st.title,
      blurb: STAGE_BLURBS[st.id],
      sideBosses: collected.sideBosses.map(toBossBadge),
      mainBoss: collected.mainBoss ? toBossBadge(collected.mainBoss) : null,
    };
  });

  fs.writeFileSync(OUT_STAGES, JSON.stringify(stagesOutput, null, 2) + '\n', 'utf8');
  console.log(
    `Wrote ${path.relative(ROOT, OUT_STAGES)} (${stagesOutput.length} stages, ${totalItems} total item rows, ${splitCount} accessory sub-groups parsed, ${backfilledNotes} accessory notes backfilled)`,
  );
}

main();
