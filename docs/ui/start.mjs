import {site, app, resolve, setQuery, itemLink, element, link} from './common.mjs'

import {resumeLobby} from './launch.mjs'

const returning = resumeLobby(location.href)
if (returning) history.replaceState(null, '', returning.page)
const query = new URL(location.href).searchParams
const id = query.get('play')
if (id) {
  const item = resolve(id, query.get('v'))
  if (item && item.id !== id) setQuery({play:item.id, v:site.showVersions ? item.number : null})
  if (!site.showVersions && query.has('v')) setQuery({v:null})
  if (item?.mode === 'template') {
    const {mountTemplate} = await import('./template.mjs')
    mountTemplate(item)
  } else if (item?.mode === 'video') {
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
  if (returning?.card) {
    const card = Array.from(app.querySelectorAll('.gallery .card[data-id]')).find(node => node.dataset.id === returning.card)
    const opener = card?.querySelector('a')
    opener?.focus({preventScroll:true})
    opener?.scrollIntoView({block:'nearest'})
  }
}
