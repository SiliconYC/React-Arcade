---
name: arcade-game-ui
description: 在每日玩工作区新增游戏、接入或修改游戏公共界面时使用。涵盖 @arcade/game-ui 的开始、选关、暂停、结算和手机底部五键栏 GameDock，适用于统一触控布局和验证跨游戏一致性。
---

# 接入游戏公共界面

以下路径从仓库根目录算起。先读 `packages/game-ui/index.tsx` 的导出和 `packages/game-ui/GameDock.tsx` 的类型。两款实现在 `games/prism-link/01/src/components/GameHud.tsx` 和 `games/cylinder-tower/01/src/components/PlayingHud.tsx`。

## 接入条件

- 在游戏的 `package.json` 中声明 `"@arcade/game-ui": "workspace:*"`，在根目录执行 `pnpm install`。包直接导出 TSX，由各游戏的 Vite 编译，样式随入口导入。沿用仓库的 React 19、Tailwind 4 基础样式和本地字体。
- 使用铺满视口的 `<main>` 作为游戏根节点，公共颜色和毛玻璃变量在此继承。新游戏可以用自己的类覆盖 `--mist`、`--action` 来适配封面。保留对局按键的统一高亮。画布、相机和关卡状态由游戏自己管理。
- 项目地址进入默认版，橱窗「开始游戏」通过 `?autostart=1` 请求直接开局。大厅链接由 `packages/game-ui/index.tsx` 根据挂载路径统一生成。游戏入口在 `docs/games/<游戏目录>/01/`。保持子路径发布、资源本地化和已有分包策略。
- 在 `main.tsx` 入口调用一次 `installTouchGuards()`（来自 `@arcade/game-ui`）：配合 `ui.css` 的 `user-select: none` / `-webkit-touch-callout: none`，屏蔽 iOS / Android 长按搓动时的文字选择、放大镜与系统菜单；按钮、链接、输入框和 `.ui-start` / `.ui-panel` 滚动面板不受影响。

## 底部五键栏

直接渲染 `GameDock`。它生成五个纯图标按钮，手机竖屏居中排列，短横屏自动分为左二右三。容器由游戏放在底部，预留安全区和操作高度。下面的示例可放在游戏的 `main` 中，父组件传入实际操作。五键栏不是必选项：按游戏在 HUD 里用开关控制是否渲染（虫虫魔方开启；旋转高塔 `SHOW_DOCK = false` 关闭）。关闭时同步撤掉为该栏预留的底部空间（旋转高塔的 `--hud-bottom` 随 `.has-dock` 生效），让画面用满整屏。

```tsx
import { GameDock, GameIcon, type DockActions } from '@arcade/game-ui';

type Controls = {
  move: (direction: -1 | 1) => void;
  rotate: () => void;
  setFast: (held: boolean) => void;
  drop: () => void;
  canDrop: boolean;
};

export function PlayControls({ move, rotate, setFast, drop, canDrop }: Controls) {
  const actions: DockActions = [
    { label: '左移', icon: <GameIcon name="left" />, onClick: () => move(-1) },
    { label: '旋转', icon: <GameIcon name="rotate" />, onClick: rotate },
    { label: '加速', icon: <GameIcon name="down" />, onHoldChange: setFast },
    { label: '瞬降', icon: <GameIcon name="drop" />, primary: true, disabled: !canDrop, onClick: drop },
    { label: '右移', icon: <GameIcon name="right" />, onClick: () => move(1) },
  ];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center px-3"
         style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
      <GameDock actions={actions} />
    </div>
  );
}
```

- `DockActions` 固定五项。每项使用唯一且稳定的简体中文 `label`，供读屏、悬停提示和 React 键使用。传入 `GameIcon` 或项目本地的线性 SVG。保留禁用位置，用 `disabled` 表达不可用。
- 点击传 `onClick`。持续操作传 `onHoldChange`，按下收到 `true`，松开、取消或失焦收到 `false`。两种回调互斥。游戏暂停时也要清理持续输入，避免游戏引擎在恢复后继续加速。
- 单次主动作可设 `primary: true`。模式切换使用受控的 `pressed`，例如 `pressed: tool === 'draw'`。通常同时只突出一个键。保留原功能顺序。
- `className` 用于游戏特有的定位或显隐。公共外观和横屏分组在 `packages/game-ui/glass.css`。避免给单款游戏重复添加按钮文字、单独调整图标大小或覆盖键距。横屏中间的空白需要允许触摸穿透到画布。

## 其余公共组件

- `StartScreen` 传入 `title`、本地 `cover`、简短 `rules`、`completed`、`total`、`onStart`。与 `StatusPanel` 共用 `level`、`muted`、`onSound`、`onLevels`。有自定义关卡时再传 `onCustom`。
- `LevelTitle` 放在 `.ui-score` 内，接收 `name` 和可选 `id`。`GameActions` 接收 `muted`、`onSound`、`onRestart`、`onPause`，可选 `onResult`。键盘提示使用 `ControlsHint`，触屏隐藏。
- `LevelPicker` 接收 `onClose` 和 `levels`。每关传入字符串 `id`、`name`、`group`、`detail`、`cleared`、`current`、`onSelect`，可选 `record`。专属说明用 `Panel`，保留关闭和返回逻辑。
- `StatusPanel` 的 `state` 使用 `paused`、`victory` 或 `defeat`。传入 `stats` 和 `onRestart`，用 `formatDuration(seconds)` 显示用时。暂停时提供 `onResume`，通关且有下一关时提供 `onNext`。保留实时场景，隐藏对局控件，直接返回大厅。

## 验证

运行 `pnpm -r lint`、`pnpm -r test`、`pnpm -r build`。按 `百川/橱窗/README.md` 预览构建产物。以手机竖屏为主，至少对比小屏、常用竖屏和短横屏，例如 320×568、390×844、568×320。

对照旋转高塔检查五键的数量、坐标、图标线宽、选中态和至少 44×44 CSS 像素的触控范围。实际点击每个键，检查长按释放、取消、暂停恢复、末关重玩及返回大厅。确认手势不被透明层拦截，游戏不依赖外部资源。
