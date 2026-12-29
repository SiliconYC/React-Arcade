import { cast } from './game/levels';

// Vite 在构建时内联资源。分镜和背景只在对应页面挂载时解码。
const sources = import.meta.glob<string>('../../../../docs/games/plush-isle/01/art/*.webp', { eager: true, import: 'default' });
export const files = Object.fromEntries(Object.entries(sources).map(([path, src]) =>
  [path.slice(path.lastIndexOf('/') + 1, -5), src] as const));

const sheetKeys = ['patches', 'crescent', 'frame', 'storm', 'loom', 'friends', 'charms', 'cargo'] as const;
export type Art = Record<typeof sheetKeys[number], HTMLImageElement> & { crew: Record<string, HTMLImageElement> };

async function picture(id: string): Promise<[string, HTMLImageElement]> {
  const img = new Image();
  if (!files[id]) throw new Error('缺少图片 ' + id);
  img.src = files[id];
  await img.decode();
  return [id, img];
}
export async function loadArt(): Promise<Art> {
  for (const id of ['sky', 'evening', 'clouds', 'patches', 'storm', 'charms', 'cargo']) {
    document.documentElement.style.setProperty('--' + id, 'url("' + files[id] + '")');
  }
  const actors = new Set(Object.values(cast).flatMap(c => [c.portrait, c.happy, c.fleet ?? 'minis']));
  const [sheets, portraits] = await Promise.all([
    Promise.all(sheetKeys.map(picture)), Promise.all(Array.from(actors, picture)),
  ]);
  return { ...Object.fromEntries(sheets), crew: Object.fromEntries(portraits) } as Art;
}
