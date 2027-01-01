import { itemSlug, withBase } from './paths';

export interface EnchantmentTierBadge {
  id: string;
  name: string;
  stageId: string;
  stageTitle: string;
  stageOrder: number;
  era: 'Pre-Hardmode' | 'Hardmode';
  availability: string;
  notes: string | null;
  activeSkill: string | null;
  description: string;
  href: string;
}

export interface EnchantmentCollectionEntry {
  data: {
    id: string;
    name: string;
    stageId: string;
    stageTitle: string;
    stageOrder: number;
    era: 'Pre-Hardmode' | 'Hardmode';
    availability: string;
    notes: string | null;
    activeSkill: string | null;
    description: string;
  };
}

export function buildEnchantmentBadgeMap(
  entries: readonly EnchantmentCollectionEntry[],
): Map<string, EnchantmentTierBadge> {
  const map = new Map<string, EnchantmentTierBadge>();

  for (const entry of entries) {
    const {
      id,
      name,
      stageId,
      stageTitle,
      stageOrder,
      era,
      availability,
      notes,
      activeSkill,
      description,
    } = entry.data;
    const badge: EnchantmentTierBadge = {
      id,
      name,
      stageId,
      stageTitle,
      stageOrder,
      era,
      availability,
      notes,
      activeSkill,
      description,
      href: withBase(`/enchantments/#${id}`),
    };

    map.set(id, badge);
    const nameSlug = itemSlug(name);
    if (nameSlug && nameSlug !== id) {
      map.set(nameSlug, badge);
    }
  }

  return map;
}

export function getEnchantmentTierBadge(
  badgeMap: ReadonlyMap<string, EnchantmentTierBadge>,
  itemIdOrName: string,
): EnchantmentTierBadge | undefined {
  if (!itemIdOrName) return undefined;
  const direct = badgeMap.get(itemIdOrName);
  if (direct) return direct;
  const slug = itemSlug(itemIdOrName);
  return slug ? badgeMap.get(slug) : undefined;
}
