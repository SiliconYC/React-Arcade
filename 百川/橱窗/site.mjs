import {existsSync} from 'node:fs'

// 已发布的游戏优先。绒绒岛在旧检出也可以直接使用本机已有的离线试玩页。
const has = path => existsSync(new URL('../../' + path + '/index.html', import.meta.url))
const island = has('docs/games/plush-isle') ? 'docs/games/plush-isle' :
  has('games/plush-isle/dist') ? 'games/plush-isle/dist' : null

function game(id, title, category, subtitle, summary, guide, art, dir = 'docs/games/' + id) {
  return {
    id, title, category, subtitle, summary, guide, section:'游戏', mode:'interactive', featured:true,
    action:'开始游戏', url:dir + '/index.html?autostart=1',
    path:has('games/' + id) ? 'games/' + id : dir,
    banner:'百川/橱窗/banners/' + id + '.webp',
    source:art && 'docs/assets/banners/' + art + '.webp', crop:{y:id === 'cylinder-tower' ? 0 : 0.45}
  }
}

export default {
  version:1, root:'../..', id:'react-arcade', name:'每日玩', port:54143,
  repo:'React-Arcade', theme:'paper', accent:'blue', icon:'百川/橱窗/手柄.svg',
  include:['docs/assets/banners','docs/games/prism-link', 'docs/games/cylinder-tower', ...(island ? [island] : [])],
  items:[
    ...(island ? [game('plush-isle', '绒绒岛', '三消', '星砂救援 · 60 关',
      '挪动绣片，让星砂落出吊篮，带姐姐和兔兔飞过云海。',
      '滑动绣片，或依次点相邻的两枚，凑齐三个同色绣片消除。为金星打开通往袋底的路。', null, island)] : []),
    game('prism-link', '虫虫魔方', '连线', '空间连线 · 32 关',
      '转动魔方，让小虫沿着棱边找到自己的同伴。',
      '从圆点拖到同色圆点，路径不能交叉。拖动空白处旋转魔方，双击端点清除连线。', 'prism-3d'),
    game('cylinder-tower', '旋转高塔', '方块', '环形消除 · 13 关',
      '转动高塔，接住方块，填满整圈就能消除。',
      '左右滑动转塔，点按旋转方块，向下滑动瞬降。键盘可用左右键转塔，上键旋转，下键加速，空格瞬降。', 'tower-3d')
  ]
}
