import {mkdir, copyFile, writeFile} from 'node:fs/promises'
import {dirname, join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// 与连接器使用同一套橱窗。仅更新页面和公共 UI，游戏文件、封面及音频就地使用。
const cli = process.argv[2] ?? process.env.VITRO_SHOWCASE_CLI ?? '../../vitro_union/lab/A_应用/x100_开发组/x411_百川/橱窗/cli.mjs'
const {compile} = await import(pathToFileURL(resolve(dirname(cli), 'index.mjs')))
const {files, site} = await compile(join(import.meta.dirname, 'site.mjs'), {publicRoot:'docs'})
const root = resolve(import.meta.dirname, '../../docs')
await mkdir(join(root, 'ui'), {recursive:true})
for (const [route, entry] of files) {
  if (route.startsWith('ui/')) await copyFile(entry.file, join(root, route))
}
for (const project of site.projects) {
  // 站外分享的项目地址随显式默认版走，保留启动参数和关卡锚点。
  const version = project.versions.find(row => row.number === project.defaultVersion)
  const folder = String(version.number).padStart(2,'0')
  await writeFile(join(root, 'games', project.id, 'index.html'),
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>每日玩</title>
<script>const entry=new URL('./${folder}/',location.href);entry.search=location.search;entry.hash=location.hash;location.replace(entry.href)</script>
<a href="./${folder}/">开始游戏</a></html>\n`)
}
await writeFile(join(root,'index.html'), files.get('index.html').body)
console.log('已生成每日玩首页，共 ' + site.projects.length + ' 个项目。')
