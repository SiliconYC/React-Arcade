import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import config from './site.mjs'

const root = resolve(import.meta.dirname,config.root)
const read = file => readFileSync(resolve(root,file),'utf8')
const catalog = JSON.parse(read('docs/index.html').match(/id="catalog">([^<]+)<\/script>/)[1])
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
