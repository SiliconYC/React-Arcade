import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gameLaunch, resumeLobby} from '../../docs/ui/launch.mjs'
import config from './site.mjs'
import {lobbyAddress} from '../../packages/game-ui/lobby.ts'

test('回到所属大厅并保留查找位置，移除游戏启动参数，独立单页不导航',()=>{
  const base='https://example.org/games-archive/sub/'
  for (const path of ['games/leaf/01/index.html', 'content/docs/games/leaf/02/']) {
    const url=new URL(path+'?autostart=1&level=4#end',base)
    assert.equal(lobbyAddress(url.href),base)
    url.searchParams.set('bc','q=叶&card=leaf&play=wrong&next=//example.net')
    const home=new URL(lobbyAddress(url.href))
    assert.equal(home.origin+home.pathname,base)
    assert.equal(home.searchParams.get('bc'),url.searchParams.get('bc'))
    assert.equal(home.searchParams.size,1)
    assert.equal(home.hash,'')
  }
  assert.equal(lobbyAddress('file:///games/leaf/01/index.html'),undefined)
  assert.equal(lobbyAddress('http://localhost:5173/'),undefined)
})

const root = resolve(import.meta.dirname,config.root)
const read = file => readFileSync(resolve(root,file),'utf8')
const catalog = JSON.parse(read('docs/index.html').match(/id="catalog">([^<]+)<\/script>/)[1])
test('公开资源从子路径启动各版，返回原列表并定位卡片',()=>{
  const address = new URL('https://example.org/sub/arcade/?category=relax&q=一局&play=old')
  for (const project of catalog.projects) {
    for (const version of project.versions) {
      const launched = new URL(gameLaunch({...version,id:project.id},address))
      const original = new URL(version.url,address)
      assert.equal(launched.pathname,original.pathname)
      for(const [key,value] of original.searchParams) assert.equal(launched.searchParams.get(key),value)
      const {page,card} = resumeLobby(lobbyAddress(launched.href))
      assert.equal(page.pathname,address.pathname)
      assert.deepEqual(Object.fromEntries(page.searchParams),{category:'relax',q:'一局'})
      assert.equal(card,project.id)
    }
  }
})

test('静态首页与本机清单同源，源码、入口、封面和默认版跳转可用',()=>{
  assert.equal(config.version,2)
  assert.equal(config.showVersions,false)
  assert.equal(catalog.showVersions,config.showVersions)
  assert.deepEqual(catalog.projects.map(p=>p.id),config.projects.map(p=>p.id))
  for(const project of config.projects) {
    const card = catalog.projects.find(p=>p.id === project.id)
    assert.equal(card.defaultVersion,project.defaultVersion)
    assert.deepEqual(card.versions.map(v=>v.number),project.versions.map(v=>v.number).sort((a,b)=>a-b))
    for(const v of project.versions){
      const published = card.versions.find(x=>x.number === v.number)
      assert.equal(v.path, project.path + '/' + String(v.number).padStart(2,'0'))
      assert.equal(published.url, v.url.replace(/^docs\//,'./'))
      assert.equal(published.entryPath,v.url)
      for(const path of [v.path+'/package.json',v.url.split('?')[0],v.banner])assert.ok(existsSync(resolve(root,path)),path)
    }
    const page = read('docs/games/' + project.id + '/index.html')
    assert.ok(page.includes('./' + String(project.defaultVersion).padStart(2,'0') + '/'))
  }
})
test('绒绒岛的公开包共用关卡和图集，避免内联第二份资源',()=>{
  const path='docs/games/plush-isle/01/'
  const bundle=read(path+'app/main.js')
  assert.ok(bundle.includes('routes.json') && bundle.includes('art/'))
  assert.ok(!bundle.includes('data:audio/mpeg;base64,'))
  assert.ok(!bundle.includes('data:image/webp;base64,'))
  const routes = JSON.parse(read(path+'routes.json'))
  const chapters = JSON.parse(read('games/plush-isle/01/src/data/campaign.json'))
  for (const {levels} of chapters) {
    for (const level of levels) assert.equal(routes[level.id]?.length, level.legs.length, level.id)
  }
})
