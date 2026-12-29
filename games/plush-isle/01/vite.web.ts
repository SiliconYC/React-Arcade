import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { withLicenses } from './vite.config.ts';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const output = fileURLToPath(new URL('../../../docs/games/plush-isle/01/', import.meta.url));

// 网页和离线试玩使用同一份关卡路线、图集与音频。发布时只写入口和代码，不能清空共享资源。
function publishedAssets(): Plugin {
  return {
    name: 'plush-isle:published-assets',
    enforce: 'pre',
    resolveId(id) {
      if (id.endsWith('/plush-isle/01/routes.json')) return '\0plush:routes';
    },
    load(id) {
      if (id === '\0plush:routes') return `
        const response = await fetch(new URL(/* @vite-ignore */ '../routes.json', import.meta.url));
        if (!response.ok) throw Error('路线表读取失败 ' + response.status);
        export default await response.json();
      `;
    },
    transformIndexHtml: { order: 'post', handler: withLicenses },
    generateBundle(_, bundle) {
      for (const name of Object.keys(bundle)) {
        if (name.startsWith('art/')) delete bundle[name];
      }
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [publishedAssets(), react(), tailwind()],
  build: {
    target: 'es2022',
    outDir: output,
    emptyOutDir: false,
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: 'app/main.js',
        assetFileNames: asset => /\.(webp|mp3)$/.test(asset.names[0]) ? 'art/[name][extname]' : 'app/[name][extname]',
      },
    },
  },
});
