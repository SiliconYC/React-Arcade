// 同一项目可增加不同编号的入口。发布目录与源码目录从同一个编号推导。
function game(id, title, category, defaultVersion, versions) {
  const path = 'games/' + id
  return {
    id, title, path, category, section:'游戏', kind:'game', mode:'interactive', featured:true, defaultVersion,
    versions:versions.map(({number, title, subtitle, summary, guide, art, banner}) => {
      const folder = path + '/' + String(number).padStart(2, '0')
      const published = 'docs/' + folder
      return {
        number, title, path:folder, subtitle, summary, guide, action:'开始游戏',
        url:published + '/index.html?autostart=1', include:[published],
        banner:banner ?? 'docs/assets/showcase/' + id + '.webp',
        source:art && 'docs/assets/banners/' + art + '.webp', crop:{y:id === 'cylinder-tower' ? 0 : 0.45}
      }
    })
  }
}

export default {
  version:2, showVersions:false, root:'../..', id:'react-arcade', name:'每日玩', port:54143,
  repo:'React-Arcade', theme:'paper', accent:'blue', icon:'docs/assets/手柄.svg',
  include:['docs/assets/banners'],
  projects:[
    game('plush-isle', '绒绒岛', '三消', 1, [{
      number:1, subtitle:'星砂救援 · 60 关',
      summary:'挪动绣片，让星砂落出吊篮，带姐姐和兔兔飞过云海。',
      guide:'滑动绣片，或依次点相邻的两枚，凑齐三个同色绣片消除。为金星打开通往袋底的路。'
    }]),
    game('prism-link', '虫虫魔方', '连线', 1, [{
      number:1, subtitle:'空间连线 · 32 关', art:'prism-3d',
      summary:'转动魔方，让小虫沿着棱边找到自己的同伴。',
      guide:'从圆点拖到同色圆点，路径不能交叉。拖动空白处旋转魔方，双击端点清除连线。'
    }]),
    game('cylinder-tower', '旋转高塔', '方块', 1, [{
      number:1, subtitle:'环形消除 · 13 关', art:'tower-3d',
      summary:'转动高塔，接住方块，填满整圈就能消除。',
      guide:'左右滑动转塔，点按旋转方块，向下滑动瞬降。键盘可用左右键转塔，上键旋转，下键加速，空格瞬降。'
    }])
  ]
}
