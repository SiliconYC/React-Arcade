# 每日玩橱窗

百川通过仓库中的 [连接器](../connector.json) 启动统一橱窗。游戏直接使用本仓库的静态作品页，无需再安装一套前端框架。

从仓库根执行 `node 百川/橱窗/入口.mjs check`。入口由百川 2.1+ 生成，本轮大厅与公共模板使用 2.2 或更新版本，禁止手改或根据连接器参数推算工具路径。程序只从这个入口导入公开方法，禁止跨仓导入内部文件。定位优先级为 `VITRO_SHOWCASE_ROOT`（橱窗包绝对目录）、本项目安装的 `@vitro/baichuan-showcase`、约定的相邻工作区。

使用 Node.js 22.18 或以上版本。隔离工作树请预先指定公共包目录。以下第一行在对应 lab 根执行，后续在作品仓库根执行。

```powershell
$env:VITRO_SHOWCASE_ROOT = (Resolve-Path 'A_应用/x100_开发组/x411_百川/橱窗').Path
```

升级入口执行 `node "$env:VITRO_SHOWCASE_ROOT/cli.mjs" init` 并审阅差异。运行服务的百川进程也要能找到这个包。

```powershell
node 百川/橱窗/入口.mjs check
node 百川/橱窗/入口.mjs serve
```

打开终端打印的地址。停止预览用 Ctrl+C。要导出静态站点，运行 `node 百川/橱窗/入口.mjs build --out dist/showcase`，目标须为新目录或空目录。构建产物无需提交。

每个条目都须提供一张 1280 × 720 静态 WebP。清单已声明原图的条目可用 `node 百川/橱窗/入口.mjs banners` 补齐缺图，需先安装 FFmpeg。已有图保留。站点默认支持复制给 AI，默认新开标签页，在 [site.mjs](site.mjs) 的站点或单项上设置 `aiCopy: false`、`target: 'self'` 可分别调整。

[清单](site.mjs) 使用 `version: 2`，三个项目各有显式的第 1 版。设置 `showVersions: false` 时界面只用默认版，AI 复制仍会给出源码目录和含 `?autostart=1` 的真实入口。进程连接器仍使用格式 1。

## 更新网页

### 局部更新

有[选测入口](../../README.md#按游戏选测)时，日常交互使用 `pnpm scope check --changed 路径` 在开发服务器上验证。无需反复改写 `docs`。确需产物时先看 `pnpm scope plan --stage publish --changed 路径`。

- `pnpm scope build --changed 路径` 只核对受影响的游戏。绒绒岛的 `offline` 与 `site-plush-isle` 分开。`routes.json` 供网页运行时读取，关卡变动需要重做嵌入数据的离线页。另有 `--target trial` 和 `--target sandbox` 两个显式目标。
- `pnpm scope publish --changed 路径` 在本地准备相应的公开版，核对清单并在选中的游戏上从 `docs` 打开页面。首页登记、跳转或横幅变化时再同步首页。首次发布须备齐所有游戏和首页。
- 提交网页前运行约定的类型、规则、橱窗和浏览器检查。检查 `node 百川/橱窗/入口.mjs check`、`git diff --stat`，确认需交付的文件和未受影响的共享资源。更新文件不会自动推送或部署站点。

### 完整重建

1. 在仓库根运行 `pnpm install --frozen-lockfile`、`pnpm -r lint` 和 `pnpm -r test`。
2. `pnpm -r build` 构建虫虫魔方、旋转高塔的公开版与绒绒岛的本机单页。另运行 `pnpm --filter plush-isle build:web` 更新绒绒岛公开版。
3. `node 百川/橱窗/同步首页.mjs` 更新 `docs/index.html`、`docs/ui/` 和项目跳转页。提交这些生成文件，浏览器无需访问本机的 lab。不要在 `docs/ui/` 另改一套界面。最后运行 `node 百川/橱窗/入口.mjs check` 和 `node --test 百川/橱窗/清单.test.mjs`。

绒绒岛的 `docs/games/plush-isle/01/art/` 和 `routes.json` 是源码、离线包、工具和公开游戏共用的资源。发布仅覆盖同版 `app/` 与 `index.html`。不得清空整个 `docs/` 或把 `dist/` 再提交一份。多版的项目链接按 `defaultVersion` 转到对应数字目录。

## 大厅搜索与精选

精选项目在下方保留一张小卡片。切换精选时列表顺序与项目数不变。验证时用 `.feature` 操作精选，用 `.gallery .card` 统计和操作项目。收藏状态在两处同步。按 `/` 搜索当前分区，空格分隔的词都需命中，顺序不限。方向键选择，回车打开，`Esc` 清空。从搜索结果或收藏启动游戏，再按游戏内的返回入口，核对原条件和卡片。保留每次启动独有的 `bc`，不可将它写死在登记表中。

## 游戏的启动与返回

每款游戏保留自己的暂停、继续、设置、玩法与进度。百川只约定大厅、启动与返回。`packages/game-ui/lobby.ts` 从当前部署定位大厅，原样带回 `bc` 浏览状态。它不接受外部返回地址。项目分享入口保留原查询和片段，选关与开场由游戏自己判断。绒绒岛先回本作首页，再点「每日玩」。另外两款也可以在暂停菜单点击「返回大厅」。纯离线单页不显示不存在的大厅。

改公共界面时从搜索结果打开每款游戏，分别在本机橱窗和公开子路径核对返回原卡片、快速启动、分享与刷新。用 `pnpm scope verify --mode audit` 核查受影响范围，再按 `AGENTS.md` 复核回执。

## 换机接入

标准布局从仓库根使用 `../../vitro_union/lab`。自定义布局设置上述目录或在项目安装公共包。更换连接器命令后先停站，保留原 ID 重新登记。准备下述作品依赖后，在新设备的百川中注册本仓库的 `百川` 目录即可，卡片使用同目录的 `icon.png`。
