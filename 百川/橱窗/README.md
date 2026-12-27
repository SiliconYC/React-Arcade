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

[清单](site.mjs) 优先指向 `docs/games/` 中的已发布页面。旧检出没有绒绒岛时，可用本地已有的 `games/plush-isle/dist/index.html`。两处均无该页时只列出另外两款游戏。接入新游戏时登记真实入口、运行依赖及配图。

## 换机接入

保留当前目录层级，项目根的上两级目录下应有 `vitro_union/lab`。若布局不同，调整连接器中指向公共 `cli.mjs` 的相对路径。准备下述作品依赖后，在新设备的百川中注册本仓库的 `百川` 目录即可，卡片使用同目录的 `icon.png`。
