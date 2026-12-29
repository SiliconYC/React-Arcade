import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

export function withLicenses(html: string) {
  // 单独复制 HTML 时，同步带上随包字体和运行库的许可文本。
  const notices = [
    ['React / React DOM / Scheduler', 'node_modules/react/LICENSE'],
    ['Lucide', 'node_modules/lucide-react/LICENSE'],
    ['Tailwind CSS', 'node_modules/tailwindcss/LICENSE'],
    ['Plus Jakarta Sans', '../../../docs/assets/fonts/OFL-plus-jakarta.txt'],
  ].map(([label, path]) => label + '\n' + readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n\n');
  const content = notices.replaceAll('\r\n', '\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  return html.replaceAll('\r\n', '\n').replace('</body>', () => '<template id="licenses"><pre>' + content + '</pre></template></body>');
}

// 试玩包可以直接从磁盘打开。保留开发模式的资源热更新，构建时把唯一入口和样式嵌回 HTML。
function portable(): Plugin {
  return {
    name: 'plush-isle:portable',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') this.error('缺少试玩入口');
      let html = String(page.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file === page) continue;
        const before = html;
        if (file.type === 'chunk' && file.isEntry) {
          const code = file.code.replace(/<\/script/gi, '<\\/script');
          html = html.replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/, () => '<script type="module">' + code + '</script>');
        } else if (file.type === 'asset' && name.endsWith('.css')) {
          html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/, () => '<style>' + file.source + '</style>');
        }
        if (before === html) this.error('试玩包仍依赖独立文件 ' + name);
        delete bundle[name];
      }
      page.source = withLicenses(html);
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), tailwind(), portable()],
  build: {
    outDir: 'dist',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  // 与本仓库另外两个游戏共用已有的 3000 入口，一次只运行其中一个。
  server: { host: '127.0.0.1', port: 3000, strictPort: true },
  preview: { host: '127.0.0.1', port: 3000, strictPort: true },
});
