import {site, app, resolve, setQuery, itemLink, element, link} from './common.mjs'

const query = new URL(location.href).searchParams
const id = query.get('play')
if (id) {
  const item = resolve(id, query.get('v'))
  if (!site.showVersions && query.has('v')) setQuery({v:null})
  if (item && ['scene','video'].includes(item.mode)) {
    const {mountPlayer} = await import('./player.mjs')
    mountPlayer(item)
  } else {
    const primary = resolve(id)
    const fallback = item ?? primary
    app.append(element('main', 'description',
      element('p', '', item?.title ?? (primary ? '此版本不可用' : '项目不存在')),
      fallback && fallback.mode !== 'preview' ? itemLink(fallback, item ? '打开项目' : '打开默认版', 'primary', 'self') : null,
      link('返回' + site.name, './', 'chip')))
  }
} else {
  const {mountGallery} = await import('./gallery.mjs')
  mountGallery()
}
