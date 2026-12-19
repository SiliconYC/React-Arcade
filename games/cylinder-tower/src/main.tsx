import {createRoot} from 'react-dom/client';
import {installTouchGuards} from '@arcade/game-ui';
import App from './App.tsx';
import './fonts.css';
import './index.css';

// 禁止长按搓动时弹出文字选择放大镜与系统菜单
installTouchGuards();
createRoot(document.getElementById('root')!).render(<App />);

// 开始画面或 3D 场景挂载后淡出 HTML 里的启动占位层
const boot = document.getElementById('boot');
if (boot) {
  const started = performance.now();
  const dismiss = () => {
    boot.classList.add('is-hidden');
    window.setTimeout(() => boot.remove(), 420);
  };
  const tick = () => {
    const ready = document.querySelector('#root canvas, #root .ui-start') !== null;
    if (ready || performance.now() - started > 10000) {
      dismiss();
    } else {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
}
