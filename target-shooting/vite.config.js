import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained dist/index.html: works from a link, offline, and inside the native app.
export default defineConfig({ base: './', plugins: [viteSingleFile()] });
