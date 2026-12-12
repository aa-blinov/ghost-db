import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// A relative base keeps the built site working wherever it is served from,
// including the repository sub-path GitHub Pages puts a project site under.
export default defineConfig({
  base: './',
  plugins: [svelte()],
});
