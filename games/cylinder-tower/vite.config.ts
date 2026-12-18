import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath} from 'node:url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// 静态产物直接输出到仓库的 docs/games/<game-id>/，GitHub Pages 与 WorkBuddy 页面共用同一份构建。
export default defineConfig({
  // 相对路径，保证从 /React-Arcade/games/<game-id>/ 这类子路径访问时资源仍可解析。
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.resolve(rootDir, '../../docs/games/cylinder-tower'),
    emptyOutDir: true,
    // 把 three / react 拆成独立 chunk：浏览器可并行下载，且引擎与框架可被长期缓存。
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /node_modules[\\/]three[\\/]build[\\/]three\.core\.js/ },
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});
