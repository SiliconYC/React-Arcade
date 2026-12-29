import {button, element, showPanel, site, read, save, itemLink, targetOf, versionsOf,
  editionName, relatedTo, copyActions, favorite, picture, closePanel} from './common.mjs'
import {icon} from './icons.mjs'

function options(label, key, items, current, change, className = '') {
  const row = element('div', 'choices ' + className)
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', label)
  for (const [id, value] of items) {
    const btn = button(value, null, () => {
      for (const el of row.children) el.setAttribute('aria-pressed', String(el === btn))
      save(key, id)
      change(id)
    }, 'choice', true)
    btn.setAttribute('aria-pressed', String(id === current))
    if (key === 'theme') btn.prepend(element('i', 'sample ' + id))
    row.append(btn)
  }
  return element('section', 'field', element('h3', '', label), row)
}

export function settings(redraw) {
  showPanel('显示设置',
    options('主题', 'theme', [['system','跟随系统'],['paper','浅色'],['ink','深色'],['sea','深海']],
      document.documentElement.dataset.theme, theme => { document.documentElement.dataset.theme = theme }, 'themes'),
    options('打开项目', 'target', [['blank','新标签页'],['self','当前标签页']], targetOf({}), redraw),
    site.aiCopy ? options('项目详情中的 AI 复制', 'copy', [[true,'显示'],[false,'隐藏']], read('copy', true), () => {}) : null
  )
}

function relations(item) {
  const {models, usedBy} = relatedTo(item)
  const section = (heading, entries) => {
    if (!entries.length) return null
    const rows = element('details', 'relations', element('summary', '', heading + '（' + entries.length + '）'))
    for (const entry of entries) {
      const label = entry.title + ' · ' + editionName(entry)
      const text = element('span', '', label)
      const row = entry.mode === 'preview' ? element('div', 'edition', text) : itemLink(entry, text, 'edition')
      if (row.tagName === 'A') {
        row.setAttribute('aria-label', label)
        row.append(icon(entry.mode === 'interactive' ? 'open' : 'play', 16))
      }
      rows.append(row)
    }
    return rows
  }
  return [section('使用的模型', models), section('使用本版的项目', usedBy)]
}

export function details(item, refresh, playing = false) {
  const versions = versionsOf(item)
  const visual = picture(item.banner, true)
  visual.className = 'detail-art'
  const rows = element('div', 'editions')
  if (versions.length > 1) {
    rows.append(element('h3', '', '选择版本'))
    for (const version of versions) {
      const text = element('span', '', editionName(version) + (version.number === version.defaultVersion ? '（默认）' : ''))
      if (item === version) text.prepend(icon('check', 16))
      const row = playing && version.mode !== 'preview'
        ? itemLink(version, text, 'edition', 'self')
        : button(editionName(version), null, () => {
            details(version, refresh, playing)
            document.querySelector('.edition[aria-current=true]')?.focus({preventScroll:true})
          }, 'edition')
      row.replaceChildren(text)
      row.append(icon('next', 16))
      if (item === version) row.setAttribute('aria-current', 'true')
      rows.append(row)
    }
  }
  const meta = [item.category, versions.length > 1 && editionName(item), item.subtitle, item.date].filter(Boolean)
  const actions = element('div', 'detail-actions')
  if (!playing && item.mode !== 'preview') {
    const launch = itemLink(item, item.action || '打开项目', 'primary')
    launch.prepend(icon(item.mode === 'interactive' ? 'open' : 'play', 17))
    if (launch.target === '_blank') launch.addEventListener('click', closePanel)
    actions.append(launch)
  }
  if (!playing) actions.append(favorite(item, refresh))
  showPanel(item.title, visual, element('p', 'meta', meta.join(' · ')),
    item.summary && item.summary !== item.subtitle ? element('p', 'description', item.summary) : null,
    item.guide ? element('div','guide', element('h3','','操作'), element('p','',item.guide)) : null,
    versions.length > 1 ? rows : null, ...relations(item), copyActions(item), playing ? null : actions)
}
