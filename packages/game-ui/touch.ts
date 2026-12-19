/**
 * 触屏长按保护：屏蔽 iOS / Android 上长按搓动时弹出的文字选择、放大镜与系统菜单。
 *
 * 样式层已在 ui.css 用 `user-select: none` 与 `-webkit-touch-callout: none` 禁止选中；
 * 这里再拦截会唤起系统手势的事件，覆盖 iOS Safari 仍可能触发放大镜的情况。
 * 按钮、链接、输入框以及可滚动的开始画面 / 弹层面板（.ui-start、.ui-panel）不受影响。
 */
const EDITABLE_SELECTOR = 'textarea, input, select, [contenteditable="true"]';
const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, select, label, [role="button"], .ui-start, .ui-panel';

function matches(target: EventTarget | null, selector: string): boolean {
  return target instanceof Element && target.closest(selector) !== null;
}

export function installTouchGuards(): void {
  // 系统长按菜单与文字选择起点：输入框除外，保证仍可长按粘贴
  const blockUnlessEditable = (event: Event) => {
    if (!matches(event.target, EDITABLE_SELECTOR)) event.preventDefault();
  };
  document.addEventListener('contextmenu', blockUnlessEditable);
  document.addEventListener('selectstart', blockUnlessEditable);

  // 触摸手势：只在非交互、非滚动区域阻止默认行为，
  // 避免系统把长按搓动解释成文字选择放大镜或页面拖动。
  const blockUnlessInteractive = (event: Event) => {
    if (!matches(event.target, INTERACTIVE_SELECTOR)) event.preventDefault();
  };
  document.addEventListener('touchstart', blockUnlessInteractive, { passive: false });
  document.addEventListener('touchmove', blockUnlessInteractive, { passive: false });

  // 旧版 iOS Safari 的双指缩放手势
  document.addEventListener('gesturestart', blockUnlessInteractive);
  document.addEventListener('gesturechange', blockUnlessInteractive);
}
