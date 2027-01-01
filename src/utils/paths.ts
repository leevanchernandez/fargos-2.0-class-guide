export function withBase(path: string): string {
  if (!path) {
    const rawBase = import.meta.env.BASE_URL ?? '/';
    const trimmedBase = rawBase.replace(/\/+$/, '');
    return trimmedBase ? `${trimmedBase}/` : '/';
  }
  if (/^https?:\/\//i.test(path) || path.startsWith('#')) {
    return path;
  }
  const rawBase = import.meta.env.BASE_URL ?? '/';
  const trimmedBase = rawBase.replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  if (!cleanPath) {
    return trimmedBase ? `${trimmedBase}/` : '/';
  }
  return `${trimmedBase}/${cleanPath}`;
}

export function spriteUrl(relativePath: string): string {
  return withBase(relativePath);
}

export function itemSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
