import {writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {compile, publishShell} from './入口.mjs'

// 只刷新门户与跳转。游戏子目录仍由各自的构建任务维护。
const projectSite = await compile(join(import.meta.dirname, 'site.mjs'), {publicRoot:'docs'})
const root = resolve(import.meta.dirname, '../../docs')
await publishShell(projectSite, root)
for (const project of projectSite.site.projects) {
  // 站外分享的项目地址随显式默认版走，保留启动参数和关卡锚点。
  const version = project.versions.find(row => row.number === project.defaultVersion)
  const folder = String(version.number).padStart(2,'0')
  await writeFile(join(root, 'games', project.id, 'index.html'),
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>每日玩</title>
<script>const entry=new URL('./${folder}/',location.href);entry.search=location.search;entry.hash=location.hash;location.replace(entry.href)</script>
<a href="./${folder}/">开始游戏</a></html>\n`)
}
console.log('已生成每日玩首页，共 ' + projectSite.site.projects.length + ' 个项目。')
