import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(rootDir, '../../../docs/games/cylinder-tower/01');
const staticDir = path.resolve(rootDir, 'static');

const STATIC_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

/**
 * 站点文件（图标、manifest）：publicDir 已被占用为共享封面目录，所以单独管理。
 * 开发时由中间件直接提供，构建结束后把 static/ 复制到产物根目录。
 */
function siteFiles(): Plugin {
  return {
    name: 'react-arcade:site-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (!url.startsWith('/icons/') && url !== '/manifest.webmanifest') return next();
        const file = path.resolve(staticDir, '.' + url);
        if (!file.startsWith(staticDir + path.sep) || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', STATIC_MIME[path.extname(file)] || 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      if (fs.existsSync(staticDir)) fs.cpSync(staticDir, outDir, { recursive: true });
    },
  };
}

/**
 * 把构建产物里的 CSS 内联进 index.html。
 * 外链 CSS 是渲染阻塞资源，慢速链路上一次首字节抖动就会让首屏（加载动画）迟迟不出现；
 * 内联后 HTML 到达即可绘制，同时少一个请求。CSS 里的相对字体路径同步补上 assets/ 前缀。
 */
function inlineCss(): Plugin {
  return {
    name: 'react-arcade:inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== 'asset' || !item.fileName.endsWith('.html')) continue;
        let html = typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8');
        let changed = false;
        for (const [key, cssItem] of Object.entries(bundle)) {
          if (cssItem.type !== 'asset' || !cssItem.fileName.endsWith('.css')) continue;
          const name = cssItem.fileName.split('/').pop()!;
          const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRe = new RegExp(`<link[^>]*href="[^"]*${escaped}"[^>]*>`);
          if (!linkRe.test(html)) continue;
          const dir = path.posix.dirname(cssItem.fileName);
          let css = typeof cssItem.source === 'string' ? cssItem.source : Buffer.from(cssItem.source).toString('utf8');
          if (dir && dir !== '.') {
            const prefix = `./${dir}/`;
            css = css.replace(/url\((['"]?)\.\//g, (_m, quote: string) => `url(${quote}${prefix}`);
          }
          html = html.replace(linkRe, `<style>${css}</style>`);
          delete bundle[key];
          changed = true;
        }
        if (changed) item.source = html.replaceAll('\r\n', '\n');
      }
    },
  };
}

// 静态产物直接输出到仓库的 docs/games/<game-id>/01/，GitHub Pages 与 WorkBuddy 页面共用同一份构建。
export default defineConfig({
  // 相对路径，保证从 /React-Arcade/games/<game-id>/01/ 这类子路径访问时资源仍可解析。
  base: './',
  // 开发时提供共享封面，生产环境直接复用橱窗资源。
  publicDir: path.resolve(rootDir, '../../../docs/assets/banners'),
  plugins: [react(), tailwindcss(), inlineCss(), siteFiles()],
  build: {
    copyPublicDir: false,
    outDir,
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
