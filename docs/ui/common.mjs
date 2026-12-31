import {createCatalog, copyInfo} from './catalog.mjs'
export {editionName} from './catalog.mjs'
import {icon} from './icons.mjs'
import {gameLaunch} from './launch.mjs'

export const site = JSON.parse(document.getElementById('catalog').textContent)
export const {resolve, versionsOf, select, relatedTo, canonical} = createCatalog(site)
export const app = document.getElementById('app')
export const panel = document.getElementById('panel')
export const motion = matchMedia('(prefers-reduced-motion: reduce)')
const prefix = 'showcase:' + site.id + ':'
const fallback = new Map()

export function read(key, initial) {
  if (fallback.has(key)) return fallback.get(key)
  try {
    const value = localStorage.getItem(prefix + key)
    if (value !== null) return JSON.parse(value)
  } catch {}
  return initial
}
export function save(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
    fallback.delete(key)
  } catch { fallback.set(key, value) }
}

export function list(key) {
  const value = read(key, [])
  const entries = Array.isArray(value) ? value.filter(id => typeof id === 'string') : []
  return [...new Set(entries.map(canonical))]
}

export function element(tag, className, ...children) {
  const el = document.createElement(tag)
  if (className) el.className = className
  el.append(...children.filter(x => x != null))
  return el
}

export function button(label, symbol, onClick, className = 'icon-button', visible = false) {
  const el = element('button', className, symbol && icon(symbol), visible ? label : null)
  el.type = 'button'
  el.setAttribute('aria-label', label)
  el.onclick = onClick
  return el
}

export function link(text, href, className, target = 'self') {
  const el = element('a', className, text)
  el.href = href
  el.target = target === 'blank' ? '_blank' : '_self'
  el.rel = 'noopener'
  return el
}

export function picture(source, eager = false) {
  const img = element('img')
  img.alt = ''
  img.draggable = false
  if (!eager) img.loading = 'lazy'
  img.classList.add('pending')
  img.onload = () => img.classList.remove('pending')
  img.onerror = () => img.classList.replace('pending','unavailable')
  img.src = source
  return img
}

export function setQuery(changes, push = false) {
  const url = new URL(location.href)
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  history[push ? 'pushState' : 'replaceState']({}, '', url)
}

export function saveVisit(item) {
  const key = item.id + '@' + item.number
  save('recent', [key, ...list('recent').filter(id => id !== key)].slice(0, 100))
}

export function targetOf(item) {
  return item.target || (read('target', site.target) === 'self' ? 'self' : 'blank')
}

export function itemUrl(item) {
  if (item.mode === 'interactive') return item.kind === 'game' ? gameLaunch(item, location.href) : item.url
  const url = new URL(location.href)
  if (url.searchParams.get('play') !== item.id || Number(url.searchParams.get('v')) !== item.number) url.hash = ''
  url.searchParams.delete('bc')
  url.searchParams.set('play', item.id)
  if (site.showVersions) url.searchParams.set('v', item.number)
  else url.searchParams.delete('v')
  return url.href
}

export function itemLink(item, content, className, target = targetOf(item)) {
  const el = link(content, itemUrl(item), className, target)
  el.setAttribute('aria-label', (item.action || '打开') + ' · ' + item.title)
  const record = () => {
    // 精选轮播或更改筛选后，原来复用的卡片也要带上最新的大厅位置。
    if (item.kind === 'game') el.href = itemUrl(item)
    saveVisit(item)
  }
  if (item.mode !== 'template') el.addEventListener('click', record)
  if (item.mode !== 'template') el.addEventListener('auxclick', e => { if (e.button === 1) record() })
  return el
}

export function favorite(item, onChange, className = '') {
  const btn = button('', 'heart', () => {
    const ids = list('saved')
    save('saved', ids.includes(item.id) ? ids.filter(id => id !== item.id) : [item.id, ...ids])
    update()
    onChange?.()
  }, 'icon-button heart ' + className)
  function update() {
    const active = list('saved').includes(item.id)
    btn.setAttribute('aria-pressed', active)
    btn.setAttribute('aria-label', (active ? '取消收藏' : '收藏') + ' · ' + item.title)
  }
  update()
  return btn
}

let timeout
function announce(text) {
  const el = panel.open ? panel.querySelector('[role=status]') : document.getElementById('toast')
  if (!el) return
  clearTimeout(timeout)
  el.textContent = text
  timeout = setTimeout(() => { el.textContent = '' }, 1900)
}

export function showPanel(title, ...content) {
  const heading = element('h2', '', title)
  heading.id = 'panel-title'
  const status = element('small','feedback')
  status.setAttribute('role','status')
  const close = button('关闭', 'close', () => closePanel())
  panel.replaceChildren(element('div','panel-header', heading, status, close), ...content.filter(Boolean))
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
}

let closing = false
export async function closePanel() {
  if (!panel.open || closing) return
  closing = true
  if (!motion.matches) {
    panel.classList.add('closing')
    await Promise.allSettled(panel.getAnimations().map(a => a.finished))
    panel.classList.remove('closing')
  }
  panel.close()
  closing = false
}
panel.addEventListener('cancel', e => { e.preventDefault(); closePanel() })
panel.addEventListener('click', e => {
  const box = panel.getBoundingClientRect()
  if (e.target === panel && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) closePanel()
})

async function copyText(value, message) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const field = element('textarea', 'manual-copy')
    field.readOnly = true
    field.value = value
    field.setAttribute('aria-label', '手动复制')
    const focus = document.activeElement
    panel.querySelector('.manual-copy')?.remove()
    panel.append(field)
    field.select()
    let success = false
    try { success = document.execCommand('copy') } catch {}
    if (!success) {
      announce('请手动复制选中的内容')
      return
    }
    field.remove()
    focus?.focus()
  }
  announce('已复制' + message)
}

export function copyActions(item) {
  if (!site.aiCopy || !item.path || read('copy', true) === false) return null
  const copy = (text, value, label, symbol = 'copy') =>
    button(text, symbol, () => copyText(value, label), 'chip', true)
  return element('div', 'copy-row', copy('名称', item.title, '名称'),
    copy('相对路径', item.path, '相对路径'), copy('复制给 AI', copyInfo(site, item), '项目信息', 'spark'))
}
