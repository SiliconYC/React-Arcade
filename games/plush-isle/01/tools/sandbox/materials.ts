import type { Art } from '../../src/art';
import crescent from '../../../../../docs/games/plush-isle/01/art/crescent.webp';
import patches from '../../../../../docs/games/plush-isle/01/art/patches.webp';
import frame from '../../../../../docs/games/plush-isle/01/art/frame.webp';
import storm from '../../../../../docs/games/plush-isle/01/art/storm.webp';
import loom from '../../../../../docs/games/plush-isle/01/art/loom.webp';
import friends from '../../../../../docs/games/plush-isle/01/art/friends.webp';
import charms from '../../../../../docs/games/plush-isle/01/art/charms.webp';
import cargo from '../../../../../docs/games/plush-isle/01/art/cargo.webp';

// 试盘只绘制布袋和机关，不把全部连环画、背景、人物和音频打入工具单文件。
export async function materials(): Promise<Art> {
  const art: Art = { crew: {}, crescent: new Image(), patches: new Image(), frame: new Image(), storm: new Image(),
    loom: new Image(), friends: new Image(), charms: new Image(), cargo: new Image() };
  const sheets = { crescent, patches, frame, storm, loom, friends, charms, cargo };
  await Promise.all((Object.keys(sheets) as (keyof typeof sheets)[]).map(id => {
    art[id].src = sheets[id];
    return art[id].decode();
  }));
  return art;
}
