# 每日玩橱窗

百川通过仓库中的 [连接器](../connector.json) 启动统一橱窗。游戏直接使用本仓库的静态作品页，无需再安装一套前端框架。

公共工具来自 lab 仓库的 `A_应用/x100_开发组/x411_百川/橱窗/`。使用 Node.js 22.18 或更新版本。先在 lab 根目录的 PowerShell 中取得工具路径。

```powershell
$window = (Resolve-Path 'A_应用/x100_开发组/x411_百川/橱窗/cli.mjs').Path
```

在同一终端切到本仓库根目录，运行以下命令。

```powershell
node $window check
node $window serve
```

打开 [本机预览](http://127.0.0.1:54143/)。停止预览用 Ctrl+C。要导出静态站点，运行 `node $window build --out dist/showcase`，目标须为新目录或空目录。构建产物无需提交。

每个条目都须提供一张 1280 × 720 静态 WebP。清单已声明原图的条目可用 `node $window banners` 补齐缺图，需先安装 FFmpeg。已有图保留。站点默认支持复制给 AI，默认新开标签页，在 [site.mjs](site.mjs) 的站点或单项上设置 `aiCopy: false`、`target: 'self'` 可分别调整。

[清单](site.mjs) 使用 `version: 2`，三个项目各有显式的第 1 版。设置 `showVersions: false` 时界面只用默认版，AI 复制仍会给出源码目录和含 `?autostart=1` 的真实入口。进程连接器仍使用格式 1。

## 更新网页

1. 在仓库根运行 `pnpm install --frozen-lockfile`、`pnpm -r lint` 和 `pnpm -r test`。
2. `pnpm -r build` 构建虫虫魔方、旋转高塔的公开版与绒绒岛的本机单页。另运行 `pnpm --filter plush-isle build:web` 更新绒绒岛公开版。
3. `node 百川/橱窗/同步首页.mjs $window` 更新 `docs/index.html`、`docs/ui/` 和项目跳转页。提交这些生成文件，浏览器无需访问本机的 lab。不要在 `docs/ui/` 另改一套界面。最后运行 `node $window check` 和 `node --test 百川/橱窗/清单.test.mjs`。

绒绒岛的 `docs/games/plush-isle/01/art/` 和 `routes.json` 是源码、离线包、工具和公开游戏共用的资源。发布仅覆盖同版 `app/` 与 `index.html`。不得清空整个 `docs/` 或把 `dist/` 再提交一份。多版的项目链接按 `defaultVersion` 转到对应数字目录。

## 换机接入

保留当前目录层级，项目根的上两级目录下应有 `vitro_union/lab`。若布局不同，调整连接器中指向公共 `cli.mjs` 的相对路径。准备下述作品依赖后，在新设备的百川中注册本仓库的 `百川` 目录即可，卡片使用同目录的 `icon.png`。
