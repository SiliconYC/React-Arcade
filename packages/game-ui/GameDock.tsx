import { useEffect, useRef, type ReactElement } from 'react';

export type DockAction = {
  label: string;
  icon: ReactElement;
  disabled?: boolean;
  primary?: boolean;
  pressed?: boolean;
} & (
  | { onClick: () => void; onHoldChange?: never }
  | { onClick?: never; onHoldChange: (held: boolean) => void }
);

export type DockActions = readonly [DockAction, DockAction, DockAction, DockAction, DockAction];

function DockButton({ action }: { action: DockAction }) {
  const { onHoldChange, disabled, label } = action;
  const active = useRef<number | string | null>(null);
  const notify = useRef(onHoldChange);
  notify.current = onHoldChange;

  // 只让发起长按的手指或按键结束操作，避免多点触控和切出页面后卡住。
  function begin(id: number | string) {
    if (disabled || active.current !== null) return;
    active.current = id;
    notify.current?.(true);
  }

  function release(id: number | string | null) {
    if (id === null || active.current !== id) return;
    active.current = null;
    notify.current?.(false);
  }

  const hold = !!onHoldChange;
  useEffect(() => {
    if (!hold || disabled) return;
    const stop = () => release(active.current);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('blur', stop);
      stop();
    };
  }, [hold, disabled]);

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={action.primary ? 'ui-primary' : undefined}
      aria-pressed={action.pressed}
      disabled={disabled}
      onClick={action.onClick}
      onPointerDown={hold ? e => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        begin(e.pointerId);
      } : undefined}
      onLostPointerCapture={hold ? e => release(e.pointerId) : undefined}
      onPointerCancel={hold ? e => release(e.pointerId) : undefined}
      onPointerUp={hold ? e => release(e.pointerId) : undefined}
      onKeyDown={hold ? e => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) begin(e.key);
        }
      } : undefined}
      onKeyUp={hold ? e => release(e.key) : undefined}
      onBlur={hold ? () => release(active.current) : undefined}
    >
      {action.icon}
    </button>
  );
}

export function GameDock({ actions, className = '' }: { actions: DockActions; className?: string }) {
  return (
    <div role="group" aria-label="游戏操作" className={('ui-dock ' + className).trim()}>
      {actions.map(action => <DockButton key={action.label} action={action} />)}
    </div>
  );
}
