// 站点根只取自游戏的实际部署目录。bc 是大厅自己的筛选快照，不能指定返回网址。
export function lobbyAddress(address: string): string | undefined {
  const page = new URL(address);
  if (page.protocol === 'file:') return;
  const hosted = page.pathname.lastIndexOf('/content/docs/games/');
  const index = hosted >= 0 ? hosted : page.pathname.lastIndexOf('/games/');
  if (index < 0) return;
  const state = page.searchParams.get('bc');
  page.pathname = page.pathname.slice(0, index + 1);
  page.search = '';
  page.hash = '';
  if (state) page.searchParams.set('bc', state);
  return page.href;
}
