# Prism Link · 棱镜连线

一款触感十足的 3D 魔方连线解谜游戏：在可自由旋转的六面魔方上，从一个端点拖拽出发，跨过棱边把同色图标两两连通。只有立交桥允许两条线路分层交叉。

- 4 组关卡（初识六面、晶体中继、轨道与桥、棱镜大师），共 32 关，关卡数据位于 `src/game/courses.json`。
- 支持拖拽连线、旋转视角、撤销、提示、回正、步数与用时统计、本地进度存档与音效。
- 简体中文界面，开始画面和关卡菜单与圆塔方块共用。
- 纯前端静态站点，运行时不发起任何外部网络请求，字体随产物自托管。

[设计档案](design/README.md) 收录初版复盘、同类玩法调研、[逐关设计和生成工具](design/levels/phase-1.md) 以及尚未开发的玩法构想。

## 操作

| 操作 | 说明 |
| --- | --- |
| 拖拽端点或晶体 | 可分别起笔，从开放的线头续画，拖到同色线头汇合。双击端点清除该色全部线段 |
| 拖拽空白处 / 双指捏合或滚轮 | 横竖方向均可连续翻转，捏合或滚轮缩放，回正恢复初始方向 |
| 提示 | 逐段预览参考路线，保留当前线路 |
| 菱形晶体 | 对应颜色必须经过这里 |
| 定向槽 | 顺着槽口双向通过 |
| 立交桥 | 上下两层各容纳一条线，直行通过 |

## 开发与构建

在仓库根目录执行（依赖与锁文件由根目录统一管理）：

```bash
pnpm install
pnpm --filter ./games/prism-link dev     # 本地开发，http://localhost:3000
pnpm --filter ./games/prism-link build   # 产物直接输出到 docs/games/prism-link/
pnpm --filter ./games/prism-link lint    # 类型检查
```

## 第三方素材

- 字体 Plus Jakarta Sans、JetBrains Mono：SIL Open Font License 1.1，授权文本见 `src/assets/fonts/OFL-*.txt`。
- 其余图形与音效均由代码（Three.js 程序化纹理 / Web Audio）实时生成，无外部素材。
