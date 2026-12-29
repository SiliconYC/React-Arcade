import { compileLeg } from '../../src/game/levels';
import { inspectDraft } from '../wet-run';

export interface TestResult {
  error?: string;
  shortest?: number;
  longest?: number;
  paths?: number;
  spill?: number;
}

/** 任意草稿可能有大量分支。隔离在独立线程，关闭编辑器即可终止。 */
self.onmessage = (ev: MessageEvent<string>) => {
  try {
    const l = compileLeg(JSON.parse(ev.data));
    const { stats: s, actual, error } = inspectDraft(l);
    if (error) throw new Error(error);
    self.postMessage({ shortest: s.shortest, longest: s.longest, paths: actual.paths, spill: actual.minSpill } satisfies TestResult);
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : '数据格式错误' } satisfies TestResult);
  }
};
