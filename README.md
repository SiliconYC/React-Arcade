# 每日玩

各款游戏独立开发，共用 pnpm 工作区和[百川橱窗](百川/橱窗/README.md)。

## 当前游戏

| 游戏 | 源码目录 | 静态产物 | 在线试玩 |
| --- | --- | --- | --- |
| [绒绒岛 · 星砂救援](games/plush-isle/01/README.md)（三消，60 关、110 个航段） | `games/plush-isle/01/` | `docs/games/plush-isle/01/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/plush-isle/) |
| 虫虫魔方（3D 魔方连线解谜，32 关） | `games/prism-link/01/` | `docs/games/prism-link/01/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/prism-link/) |
| 旋转高塔（3D 圆柱砖塔消除，13 关） | `games/cylinder-tower/01/` | `docs/games/cylinder-tower/01/` | [GitHub Pages](https://siliconyc.github.io/React-Arcade/games/cylinder-tower/) |

源码和公开产物均按两位版本号归档。`games/<id>/01/` 是工作包，`docs/games/<id>/01/` 是公开入口，`docs/games/<id>/index.html` 将项目链接和参数转到默认版。`docs/index.html` 使用公共百川橱窗。

- GitHub 仓库：<https://github.com/SiliconYC/React-Arcade>（`dev` 分支）
- GitHub Pages：<https://siliconyc.github.io/React-Arcade/>
- Firebase Hosting：<https://reactarcade-3808f.web.app> / <https://reactarcade-3808f.firebaseapp.com>（`firebase deploy --only hosting:react-arcade`，配置见 `firebase.json` 与 `.firebaserc`）
- WorkBuddy 页面（中国大陆网络可直连）：<https://wbapp-kilbbvjqoqqbsmilwtmqyx.apps.workbuddy.host/?sharecode=H6YEU5A6YT>

从项目地址进入默认版，保留关卡参数和锚点。橱窗的「开始游戏」链接带 `?autostart=1`，支持快速开始的游戏会直接开局。

运行资源和字体随站点提供。绒绒岛离线包单独生成，公开版直接复用 `docs/games/plush-isle/01/` 内的图集、音频和关卡。

虫虫魔方和旋转高塔可以添加到手机主屏幕：各自提供 180×180 的 `apple-touch-icon.png`（iPhone）、`favicon-32/16.png`、`icon-192/512.png` 与 `manifest.webmanifest`（Android / 桌面浏览器）。主屏幕名称取短名：`虫虫魔方`、`旋转高塔`（`apple-mobile-web-app-title` 与 manifest 的 `short_name`），浏览器标签标题同名。图标为项目自有素材：512×512 源图为各 `icons/` 目录下的 `icon-512.png`，其余尺寸由源图缩放生成，并压平为不透明背景以适配 iOS 主屏幕，详见各 `icons/NOTICE.txt`。游戏图标源文件在 `games/<game-id>/01/static/icons/`，由构建复制到 `docs/games/<game-id>/01/icons/`，首页图标位于 `docs/assets/手柄.svg`。页面与 manifest 里的图标、manifest 链接带 `?v=2` 版本号：以后更换图标或主屏幕名称时，把两处游戏页的图标与 manifest 链接以及两份 manifest 的图标 `src` 一起递增 `?v=`，避免 iOS 主屏幕和浏览器沿用旧缓存；Firebase 上 `.webmanifest` 与 `icons/*.png` 已设为 `no-cache`。

虫虫魔方和旋转高塔配置为可安装的全屏 Web App：`viewport-fit=cover`、`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style`（游戏页 `black-translucent`，让 3D 天空/渐变延伸到刘海与底部指示条后面；首页浅色底用 `default`），manifest 为 `display: standalone`。布局用 `env(safe-area-inset-*)` 避让安全区；旋转高塔相机把 `--hud-inset-top` 计入顶部预留；iOS Safari 标签页内底部悬浮地址栏由 `display-mode: browser` 下的额外下边距避让。修改这些配置后，需要删除旧的主屏幕图标并重新「添加到主屏幕」才会以独立全屏模式启动。游戏目录与 URL 路径沿用 `games/prism-link/01/`、`games/cylinder-tower/01/`，中文名用于页面标题、文案与主屏幕名称。

**发布规矩：每次改动网站后，都要把 `dev` 分支推送到 GitHub（仓库与 GitHub Pages 随之更新）、执行 `firebase deploy --only hosting:react-arcade` 更新 Firebase Hosting，并同步 WorkBuddy 页面（以 Node 运行时执行 `node server.js` 发布 `docs/`），确认三端内容一致。发布包体积按实际运行资源统计，避免加入本地原件及重复的离线单页。**

独立预览和导出请见[橱窗说明](百川/橱窗/README.md)。

## 绒绒岛与参考资料

用 `pnpm --filter plush-isle build` 构建本地单页，双击 `games/plush-isle/01/dist/index.html` 游玩。用 `pnpm --filter plush-isle build:web` 更新公开版。参阅[大盘远航](games/plush-isle/01/design/大盘远航.md)和[逐关难度](games/plush-isle/01/design/大盘难度实测.md)。

[游戏视频参考](references/README.md)介绍共用的采集配置。看片笔记放在各版的 `design/research/`，原片、截帧与音频母带保留在项目根的 `本地/`，试绘原图与 `本地/原始画稿/` 的美术母版只留在本机。

## 按游戏选测

先在根目录用 `pnpm install --frozen-lockfile` 准备依赖。浏览器验证在 Windows 默认用本机 Chrome，其他环境使用 Playwright 可用的 Chromium。用 `PLAYWRIGHT_CHANNEL` 明确指定本机浏览器。每个用例只启动自己需要的 Vite 实例，用完即关闭。

已分发 `vitro-test-scope` 的工作站可以直接运行下列任一条命令。`select` 查询、`plan` 预览，`quick` 运行选中的逻辑测试。交互变更用 `check`，包含相关规则、类型检查和真实浏览器。没有提供路径时按 `--base HEAD` 取当前改动，多文件可重复 `--changed`。切换机器时，可用 `VITRO_SCOPE_LAUNCHER`、`VITRO_SCOPE_PYTHON`、`VITRO_SCOPE_CLI` 指定已信任的启动脚本、解释器与筛选器路径。

```powershell
pnpm scope select --changed games/cylinder-tower/01/src/game/engine.ts
pnpm scope plan --stage check --changed games/cylinder-tower/01/src/game/engine.ts
pnpm scope quick --changed games/cylinder-tower/01/src/game/engine.ts
pnpm scope check --changed games/cylinder-tower/01/src/game/engine.ts
```

选定并暂存提交内容后运行 `pnpm scope verify`。它使用[提交约定](.test-verify.json) 自动选中相关游戏的规则、类型和浏览器检查。全局输入或该约定变化时使用完整门禁。可加 `--plan` 只预览。检查实际运行的 `ok_to_commit` 和各动作结果，紧邻提交用 `pnpm scope verify --check 回执编号` 复核。发布页面和离线包另按交付要求验证。

`pnpm scope gate --target full-gate` 依次检查各包类型、规则、橱窗清单和三个游戏的浏览器交互。也可单独运行 `pnpm -r lint`、`pnpm -r test`、`node --test 百川/橱窗/清单.test.mjs` 和 `pnpm test:browser`。用 `pnpm exec playwright test --config playwright.published.config.mjs` 验证已经生成的 `docs`。

共享 `packages/game-ui` 影响所有引用它的游戏。新增游戏时同步[范围声明](.test-scope.json)、浏览器规格和[网页交付流程](百川/橱窗/README.md#更新网页)。零候选或收集不一致需要核对实际入口。

## 新增游戏

虫虫魔方的关卡设计、参考游戏和后续玩法见[游戏设计档案](games/prism-link/01/design/README.md)。

接入开始画面、暂停结算和底部五键栏时，参见 [公共组件 Skill](.agents/skills/arcade-game-ui/SKILL.md)。两款游戏共用 `GameDock`，新增游戏只需配置五个图标和操作。底部五键栏按游戏开关：虫虫魔方开启；旋转高塔在 `games/cylinder-tower/01/src/components/PlayingHud.tsx` 里以 `SHOW_DOCK = false` 关闭，手机端不渲染按钮排、也不再预留 `--hud-bottom`，画面用满整屏。

1. 在 `games/<game-id>/01/` 新建子目录，放该游戏的源码、素材和 `package.json`。只声明本游戏使用的依赖（如 `react`、`react-dom`）。在仓库根目录运行 `pnpm install`，共用根目录的 `pnpm-lock.yaml`，不为每个游戏另建锁文件。当前初始化以 Node.js 24 与 pnpm 11 验证。
2. 只运行或构建需要的游戏，例如 `pnpm --filter ./games/<game-id>/01 dev` 或 `pnpm --filter ./games/<game-id>/01 build`；命令由各游戏的 `scripts` 定义。
3. 将可独立打开的静态产物放进 `docs/games/<game-id>/01/`，入口为 `index.html`。用相对资源路径（Vite 可设置 `base: './'`），从项目站点子路径直接访问也应正常工作。
4. 在 `百川/橱窗/site.mjs` 登记游戏、版本、封面和静态资源目录，运行 `node 百川/橱窗/同步首页.mjs`。新增版本时为包名和锁文件工作区分配唯一标识，按需切换 `defaultVersion`。

仓库代码使用 MIT 许可证；各游戏使用的第三方素材须保留来源和相应授权。
