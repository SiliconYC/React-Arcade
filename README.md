# 每日玩

一个 React 小游戏合集，站点名「每日玩」。每个游戏独立开发，共用一个 pnpm 工作区和一个 [GitHub Pages 橱窗](https://siliconyc.github.io/React-Arcade/)。两款游戏通过 `packages/game-ui` 复用简体中文的开始画面、选关、对局工具栏和结算界面。

## 当前游戏

| 游戏 | 源码目录 | 静态产物 | 在线试玩 |
| --- | --- | --- | --- |
| 虫虫魔方（3D 魔方连线解谜，32 关） | `games/prism-link/` | `docs/games/prism-link/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/prism-link/) |
| 旋转高塔（3D 圆柱砖塔消除，13 关） | `games/cylinder-tower/` | `docs/games/cylinder-tower/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/cylinder-tower/) |

橱窗首页为 `docs/index.html`（样式内联在页面里，根据实机画面绘制的 3D 封面位于 `docs/assets/banners/`，字体位于 `docs/assets/fonts/`，图标位于 `docs/assets/icons/`），同一份 `docs/` 目录同时发布到三端，并以 `dev` 分支的 GitHub 仓库为唯一来源：

- GitHub 仓库：<https://github.com/SiliconYC/React-Arcade>（`dev` 分支）
- GitHub Pages：<https://siliconyc.github.io/React-Arcade/>
- Firebase Hosting：<https://reactarcade-3808f.web.app> / <https://reactarcade-3808f.firebaseapp.com>（`firebase deploy --only hosting:react-arcade`，配置见 `firebase.json` 与 `.firebaserc`）
- WorkBuddy 页面（中国大陆网络可直连）：<https://wbapp-kilbbvjqoqqbsmilwtmqyx.apps.workbuddy.host/?sharecode=H6YEU5A6YT>

点击橱窗卡片进入开始画面，点击「立即游玩」通过 `?autostart=1` 跳过开始画面。开始画面复用橱窗封面，进入关卡后才创建 3D 场景。

两个游戏运行时不发起任何外部网络请求，字体随构建产物自托管。

三个页面（每日玩、虫虫魔方、旋转高塔）都可以添加到手机主屏幕：各自提供 180×180 的 `apple-touch-icon.png`（iPhone）、`favicon-32/16.png`、`icon-192/512.png` 与 `manifest.webmanifest`（Android / 桌面浏览器）。主屏幕名称取短名：`每日玩`、`虫虫魔方`、`旋转高塔`（`apple-mobile-web-app-title` 与 manifest 的 `short_name`），浏览器标签标题同名。图标为项目自有素材：512×512 源图为各 `icons/` 目录下的 `icon-512.png`，其余尺寸由源图缩放生成，并压平为不透明背景以适配 iOS 主屏幕，详见各 `icons/NOTICE.txt`。游戏图标源文件在 `games/<game-id>/static/icons/`，由构建复制到 `docs/games/<game-id>/icons/`；首页图标直接放在 `docs/assets/icons/`。页面与 manifest 里的图标、manifest 链接带 `?v=2` 版本号：以后更换图标或主屏幕名称时，把三处页面的图标与 manifest 链接以及两份 manifest 的图标 `src` 一起递增 `?v=`，避免 iOS 主屏幕和浏览器沿用旧缓存；Firebase 上 `.webmanifest` 与 `icons/*.png` 已设为 `no-cache`。

三个页面都配置为可安装的全屏 Web App：`viewport-fit=cover`、`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style`（游戏页 `black-translucent`，让 3D 天空/渐变延伸到刘海与底部指示条后面；首页浅色底用 `default`），manifest 为 `display: standalone`。布局用 `env(safe-area-inset-*)` 避让安全区；旋转高塔相机把 `--hud-inset-top` 计入顶部预留；iOS Safari 标签页内底部悬浮地址栏由 `display-mode: browser` 下的额外下边距避让。修改这些配置后，需要删除旧的主屏幕图标并重新「添加到主屏幕」才会以独立全屏模式启动。游戏目录与 URL 路径沿用 `games/prism-link/`、`games/cylinder-tower/`，中文名用于页面标题、文案与主屏幕名称。

**发布规矩：每次改动网站后，都要把 `dev` 分支推送到 GitHub（仓库与 GitHub Pages 随之更新）、执行 `firebase deploy --only hosting:react-arcade` 更新 Firebase Hosting，并同步 WorkBuddy 页面（以 Node 运行时执行 `node server.js` 发布 `docs/`），确认三端内容一致、`docs/` 压缩包保持在 1MB 以内。**

`docs/` 目录里带一个零依赖的 `server.js`：GitHub Pages 会忽略它，WorkBuddy 页面则以 Node 运行时执行 `node server.js`，启动时把 JS / HTML 预压缩为 brotli / gzip，并下发 ETag 与 `Cache-Control`（哈希资源 `immutable`）。这是因为 WorkBuddy 网关不压缩 `text/javascript`，900KB 的 3D 引擎脚本原样传输要一两分钟；配合 brotli 与 `three` / `react` 分包后，单个游戏首次加载约 235–270KB、可并行下载。另外两个游戏都把构建产出的 CSS 内联进 `index.html`（少一个渲染阻塞请求），橱窗的访问统计脚本改为在 `load` 后动态注入，避免 jsDelivr 在大陆不可达时拖住页面加载。本地预览直接 `node docs/server.js`（默认 3000 端口）。

## 新增游戏

虫虫魔方的关卡设计、参考游戏和后续玩法见[游戏设计档案](games/prism-link/design/README.md)。

接入开始画面、暂停结算和底部五键栏时，参见 [公共组件 Skill](.agents/skills/arcade-game-ui/SKILL.md)。两款游戏共用 `GameDock`，新增游戏只需配置五个图标和操作。底部五键栏按游戏开关：虫虫魔方开启；旋转高塔在 `games/cylinder-tower/src/components/PlayingHud.tsx` 里以 `SHOW_DOCK = false` 关闭，手机端不渲染按钮排、也不再预留 `--hud-bottom`，画面用满整屏。

1. 在 `games/<game-id>/` 新建子目录，放该游戏的源码、素材和 `package.json`。只声明本游戏使用的依赖（如 `react`、`react-dom`）。在仓库根目录运行 `pnpm install`，共用根目录的 `pnpm-lock.yaml`，不为每个游戏另建锁文件。当前初始化以 Node.js 24 与 pnpm 11 验证。
2. 只运行或构建需要的游戏，例如 `pnpm --filter ./games/<game-id> dev` 或 `pnpm --filter ./games/<game-id> build`；命令由各游戏的 `scripts` 定义。
3. 将可独立打开的静态产物放进 `docs/games/<game-id>/`，入口为 `index.html`。用相对资源路径（Vite 可设置 `base: './'`），从项目站点子路径直接访问也应正常工作。
4. 在 `docs/index.html` 的游戏卡片区加入 `./games/<game-id>/` 链接并补充玩法说明。GitHub Pages 从默认分支 `dev` 的 `/docs` 发布，无需引入共享运行时。

仓库代码使用 MIT 许可证；各游戏使用的第三方素材须保留来源和相应授权。
