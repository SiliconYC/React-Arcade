import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Check, X } from 'lucide-react';
import Validate from './validate.ts?worker&inline';
import type { TestResult } from './validate';
import type { LegSpec } from '../../src/game/spec';

interface Props {
  spec: LegSpec;
  apply: (data: LegSpec) => void;
  close: () => void;
}

export function Editor({ spec, apply, close }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const [source, edit] = useState(JSON.stringify(spec, null, 2));
  const [checking, check] = useState(false);
  const [result, report] = useState<TestResult>();
  const valid = !!result?.paths;
  useEffect(() => {
    const el = box.current!;
    el.showModal();
    return () => { el.close(); };
  }, []);

  useEffect(() => {
    if (!checking) return;
    const worker = new Validate();
    const finish = (r: TestResult) => { check(false); report(r); };
    worker.onmessage = ev => finish(ev.data);
    worker.onerror = () => finish({ error: '浏览器无法运行检查，请用命令行试盘。' });
    // 防止意外粘贴极大搜索树阻塞操作。命令行工具不受此限制。
    const alarm = window.setTimeout(() => finish({ error: '计算超过 12 秒，可减少开局交换或用命令行复核。' }), 12000);
    worker.postMessage(source);
    return () => { clearTimeout(alarm); worker.terminate(); };
  }, [checking, source]);

  function download() {
    const url = URL.createObjectURL(new Blob([source], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leg.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return <dialog ref={box} onCancel={close} aria-labelledby="edit-title">
    <div className="topline">
      <h2 id="edit-title">试排这一段</h2>
      <button aria-label="关闭" className="quiet" onClick={close}><X /></button>
    </div>
    <p className="note">换一份航段 JSON，或直接改下面的行列、绣扣与风羽。只影响当前试盘，刷新后恢复原配。</p>
    <textarea aria-label="航段 JSON" autoCapitalize="off" autoComplete="off" spellCheck={false}
      value={source} onChange={e => { edit(e.currentTarget.value); check(false); report(undefined); }} />
    <div className={'status' + (result?.error ? ' warning' : '')} role="status">
      {checking ? '正在逐条模拟出砂…' : result?.error || (valid ?
        result.shortest + '–' + result.longest + ' 手 · ' + result.paths + ' 条走法 · 半秒至少 ' + result.spill + ' 粒' :
        'H 红心　L 绿叶　F 蓝花　P 紫蝶　. 空槽')}
    </div>
    <div className="bar">
      <button onClick={download} disabled={!valid}><ArrowDownToLine />导出</button>
      <button disabled={checking} onClick={() => check(true)}>检查走法</button>
      <button className="primary" disabled={!valid} onClick={() => apply(JSON.parse(source))}><Check />试走</button>
    </div>
  </dialog>;
}
