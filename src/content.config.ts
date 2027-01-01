import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

const bossBadgeSchema = z.object({
  name: z.string(),
  slug: z.string(),
  icons: z.array(z.string()),
  wikiUrl: z.url(),
});

const itemEntrySchema = z.object({
  name: z.string(),
  itemId: z.string(),
  note: z.string(),
  subGroup: z.enum(['Class-specific', 'Combat', 'Mixed Use', 'Mobility']).optional(),
  timestamp: z.string(),
  confidence: z.string(),
});

const categorySchema = z.object({
  name: z.enum(['Weapons', 'Armor', 'Accessories', 'Ammo']),
  items: z.array(itemEntrySchema),
});

const classStageSchema = z.object({
  stageId: z.string(),
  stageTitle: z.string(),
  stageNotes: z.string(),
  categories: z.array(categorySchema),
});

const classes = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/classes' }),
  schema: z.object({
    id: z.enum(['melee', 'ranged', 'magic', 'summoner']),
    class: z.enum(['melee', 'ranged', 'magic', 'summoner']),
    label: z.enum(['Melee', 'Ranged', 'Magic', 'Summoner']),
    stages: z.array(classStageSchema),
  }),
});

const stages = defineCollection({
  loader: file('src/content/stages.json'),
  schema: z.object({
    id: z.string(),
    order: z.number().int().min(0),
    title: z.string(),
    blurb: z.string(),
    sideBosses: z.array(bossBadgeSchema),
    mainBoss: bossBadgeSchema.nullable(),
  }),
});

const items = defineCollection({
  loader: file('src/content/items-manifest.json'),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    aliases: z.array(z.string()),
    sprite: z.string().nullable(),
    wikiUrl: z.url().nullable(),
    wiki: z.enum(['fargos', 'terraria']).nullable(),
    canonicalTitle: z.string().nullable(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    status: z.enum(['verified', 'sprite_only', 'page_only', 'flagged']),
  }),
});

const enchantments = defineCollection({
  loader: file('src/content/enchantments.json'),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    era: z.enum(['Pre-Hardmode', 'Hardmode']),
    availability: z.string(),
    stageId: z.enum([
      'pre-boss',
      'pre-evil-boss',
      'pre-deviantt',
      'pre-wall-of-flesh',
      'pre-mechanical',
      'pre-plantera',
      'pre-golem',
      'pre-lunatic-cultist',
      'pre-moon-lord',
      'pre-champion-of-cosmos',
      'pre-abominationn',
      'pre-mutant',
      'endgame',
    ]),
    stageTitle: z.string(),
    stageOrder: z.number().int().min(0).max(12),
    notes: z.string().nullable(),
    activeSkill: z.string().nullable(),
    description: z.string().min(1),
    wikiUrl: z.url(),
    sprite: z.string(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
  }),
});

export const collections = { classes, stages, items, enchantments };
