// 游戏只需把 bc 原样带回自己的大厅。这个值从来不包含导航目标或启动命令。
const filters = ['section', 'category', 'filter', 'q', 'focus']

function browse(params) {
  const saved = new URLSearchParams()
  for (const k of filters) {
    const value = params.get(k)
    if (value) saved.set(k, value.slice(0, 300))
  }
  return saved
}

export function gameLaunch(item, location) {
  const page = new URL(location)
  const game = new URL(item.url, page)
  if (game.origin !== page.origin || !item.url.startsWith('./')) return item.url
  const state = browse(page.searchParams)
  state.set('card', item.id)
  game.searchParams.set('bc', state.toString())
  return game.href
}

export function resumeLobby(location) {
  const page = new URL(location)
  const raw = page.searchParams.get('bc')
  if (!raw || raw.length > 8192 || page.searchParams.has('play')) return
  const saved = new URLSearchParams(raw)
  page.search = browse(saved).toString()
  page.hash = ''
  return {page, card:saved.get('card')}
}

export function returnPage(item, location) {
  const page = new URL(location)
  const state = browse(page.searchParams)
  state.set('card', item.id)
  page.search = new URLSearchParams({bc:state.toString()}).toString()
  page.hash = ''
  return page.href
}

export function frameUrl(item, location) {
  const page = new URL(location)
  const url = new URL(item.url, page)
  if (url.origin !== page.origin) throw Error('作品需要本站入口')
  // 片段仅对本次打开的内容有效。换版后由新入口重新解释时间和镜位。
  if (page.hash) url.hash = page.hash
  return url.href
}
