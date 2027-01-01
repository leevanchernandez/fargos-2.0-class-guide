import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://leevanchernandez.github.io',
  base: '/fargos-2.0-class-guide',
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
});
