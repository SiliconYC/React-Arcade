# 旋转高塔

一款 3D 圆柱砖塔俄罗斯方块解谜游戏：方块绕着圆柱塔身下落，在环形砖层上消除整圈，并应对裂隙、爆破等特殊砖块，一路攻克主题各异的塔层。

- 战役共 13 关（`src/game/levels.ts`），分为陶土暖金、青瓷釉玉、砂岩白石、玄武熔金四套视觉主题，并逐步引入特殊砖块与教学引导。
- 数据驱动关卡：关卡以 JSON Schema 校验（`src/game/levelSchema.ts`），游戏内可导入 / 导出自定义关卡配置。
- 支持旋转、横移、硬降、暂存（Hold）、下一块预览、撤销式进度存档、程序化音效与原创循环配乐。
- 纯前端静态站点，运行时不发起任何外部网络请求，字体随产物自托管。

## 操作

| 平台 | 操作 |
| --- | --- |
| 键盘 | 方向键 / A D 横移，↑ / W / X 顺时针旋转，Z 逆时针旋转，↓ / S 软降，空格 硬降，C / Shift 暂存，P / Esc 暂停，R 重开，M 静音 |
| 触屏 | 左右滑动转塔，点按旋转方块，快速向下甩落，点「暂存」收起或交换方块 |

手指向下拖动时，方块跟随手势预览下落，途中可以直接改向左右转塔。转塔后松手不会触发快速下落。只有松手时仍明显向下快甩才会加速落到投影位置，慢拖和停住不会触发硬降。

对局中播放 96 BPM 的五声音阶配乐。暂停、打开教学或选关、进入结算时配乐淡出。右上角的声音按钮或 M 键同时控制音乐和音效，静音偏好保存在本机。直接进入对局时，首次交互后才开始播放。

## 开发与构建

在仓库根目录执行（依赖与锁文件由根目录统一管理）：

```bash
pnpm install
pnpm --filter ./games/cylinder-tower dev     # 本地开发，http://localhost:3000
pnpm --filter ./games/cylinder-tower build   # 产物直接输出到 docs/games/cylinder-tower/01/
pnpm --filter ./games/cylinder-tower lint    # 类型检查
pnpm --filter ./games/cylinder-tower test    # 引擎与关卡可解性测试
```

## 第三方素材

- 字体 Chakra Petch、JetBrains Mono：SIL Open Font License 1.1，授权文本见 `src/assets/fonts/OFL-*.txt`。
- 其余模型、纹理、音效与配乐均由代码（Three.js 程序化几何 / 纹理与 Web Audio）实时生成，无外部素材。
