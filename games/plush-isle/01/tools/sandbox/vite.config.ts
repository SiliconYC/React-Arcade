import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import game from '../../vite.config.ts';

// 各自的 dist 独立。复用游戏的本地单文件打包逻辑，双击即可试盘。
export default defineConfig({ ...game, root: fileURLToPath(new URL('.', import.meta.url)) });
