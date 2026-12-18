# React-Arcade

一个 React 小游戏合集。每个游戏独立开发，共用一个 pnpm 工作区和一个 [GitHub Pages 橱窗](https://siliconyc.github.io/React-Arcade/)。两款游戏通过 `packages/game-ui` 复用简体中文的开始画面、选关、对局工具栏和结算界面。

## 当前游戏

| 游戏 | 源码目录 | 静态产物 | 在线试玩 |
| --- | --- | --- | --- |
| Prism Link · 棱镜连线（3D 魔方连线解谜，32 关） | `games/prism-link/` | `docs/games/prism-link/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/prism-link/) |
| 圆塔方块 · Cylinder Tower（3D 圆柱砖塔消除，13 关） | `games/cylinder-tower/` | `docs/games/cylinder-tower/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/cylinder-tower/) |

橱窗首页为 `docs/index.html`（样式内联在页面里，根据实机画面绘制的 3D 封面位于 `docs/assets/banners/`，字体位于 `docs/assets/fonts/`），同一份 `docs/` 目录同时发布到两个站点：

- GitHub Pages：<https://siliconyc.github.io/React-Arcade/>
- WorkBuddy 页面（中国大陆网络可直连）：<https://wbapp-kilbbvjqoqqbsmilwtmqyx.apps.workbuddy.host/?sharecode=H6YEU5A6YT>

点击橱窗卡片进入开始画面，点击「立即游玩」通过 `?autostart=1` 跳过开始画面。开始画面复用橱窗封面，进入关卡后才创建 3D 场景。

两个游戏运行时不发起任何外部网络请求，字体随构建产物自托管。

`docs/` 目录里带一个零依赖的 `server.js`：GitHub Pages 会忽略它，WorkBuddy 页面则以 Node 运行时执行 `node server.js`，启动时把 JS / HTML 预压缩为 brotli / gzip，并下发 ETag 与 `Cache-Control`（哈希资源 `immutable`）。这是因为 WorkBuddy 网关不压缩 `text/javascript`，900KB 的 3D 引擎脚本原样传输要一两分钟；配合 brotli 与 `three` / `react` 分包后，单个游戏首次加载约 235–270KB、可并行下载。另外两个游戏都把构建产出的 CSS 内联进 `index.html`（少一个渲染阻塞请求），橱窗的访问统计脚本改为在 `load` 后动态注入，避免 jsDelivr 在大陆不可达时拖住页面加载。本地预览直接 `node docs/server.js`（默认 3000 端口）。

## 新增游戏

1. 在 `games/<game-id>/` 新建子目录，放该游戏的源码、素材和 `package.json`。只声明本游戏使用的依赖（如 `react`、`react-dom`）。在仓库根目录运行 `pnpm install`，共用根目录的 `pnpm-lock.yaml`，不为每个游戏另建锁文件。当前初始化以 Node.js 24 与 pnpm 11 验证。
2. 只运行或构建需要的游戏，例如 `pnpm --filter ./games/<game-id> dev` 或 `pnpm --filter ./games/<game-id> build`；命令由各游戏的 `scripts` 定义。
3. 将可独立打开的静态产物放进 `docs/games/<game-id>/`，入口为 `index.html`。用相对资源路径（Vite 可设置 `base: './'`），从项目站点子路径直接访问也应正常工作。
4. 在 `docs/index.html` 的游戏卡片区加入 `./games/<game-id>/` 链接并补充玩法说明。GitHub Pages 从默认分支 `dev` 的 `/docs` 发布，无需引入共享运行时。

两款游戏共用的按钮和图标选自 Kenney 的 [UI Pack 2.0](https://kenney.nl/assets/ui-pack) 与 [Game Icons](https://kenney.nl/assets/game-icons)。所用 PNG 和两份 CC0 授权说明随源码保存在 `packages/game-ui/kenney/`，构建时将小图内联到游戏页面，无需访问素材网站。

仓库代码使用 MIT 许可证；各游戏使用的第三方素材须保留来源和相应授权。
