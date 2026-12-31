// 百川橱窗公共入口 · 由 cli.mjs init 同步，请勿分叉
import {existsSync} from 'node:fs'
import {isAbsolute, join} from 'node:path'
import {pathToFileURL} from 'node:url'

function locate() {
  const root = process.env.VITRO_SHOWCASE_ROOT
  if (root) {
    if (!isAbsolute(root)) throw Error('VITRO_SHOWCASE_ROOT 须是橱窗包目录的绝对路径')
    return pathToFileURL(join(root,'index.mjs'))
  }
  try {
    return new URL(import.meta.resolve('@vitro/baichuan-showcase'))
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
  }
  // 开发机上的外部工具从仓库根上两级定位，不属于作品的离线资源。
  const workspace = join(import.meta.dirname, '..', '..', '..', '..')
  return pathToFileURL(join(workspace,'vitro_union/lab/A_应用/x100_开发组/x411_百川/橱窗/index.mjs'))
}

const url = locate()
if (!existsSync(url)) throw Error('找不到百川橱窗，请将 VITRO_SHOWCASE_ROOT 指向橱窗包目录。查找位置 ' + url.href)
const api = await import(url.href)
if (typeof api.run !== 'function') throw Error('请更新百川橱窗至 2.1 或更新版本 ' + url.href)
export const {compile, build, serve, handler, prepareBanners, publishShell} = api
if (import.meta.main) await api.run(process.argv.slice(2))
