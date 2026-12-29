import {element, site, app, button, picture, link, itemLink, itemUrl, favorite, versionsOf, select, editionName, setQuery,
  list, save, read, panel, motion} from './common.mjs'
import {details, settings} from './panels.mjs'
import {icon} from './icons.mjs'

const sections = [...new Set(site.projects.map(item => item.section))]
const nav = element('nav', 'sections')
const search = element('input')
const saved = button('我的收藏', 'heart', () => changeScope('saved'))
const recent = button('最近打开', 'history', () => changeScope('recent'))
const config = button('显示设置', 'settings', () => settings(() => render({force:true})))
const stage = element('section','stage')
const rail = element('div', 'rail')
const viewport = element('div','viewport', rail)
const counter = element('span','counter')
const prev = button('上一项','prev', () => cycle(-1))
const next = button('下一项','next', () => cycle(1))
const controls = element('div','stage-controls', counter, prev, next)
const heading = element('h2')
const count = element('span','count')
const filters = element('div','filters')
const gridView = button('网格视图','grid', () => transition(() => changeView('grid')))
const listView = button('列表视图','list', () => transition(() => changeView('list')))
const views = element('div','view-controls', gridView, listView)
const tools = element('div','toolbar', element('div','heading',heading,count), filters, views)
const grid = element('div','gallery')
const empty = element('section','empty')
const state = {}
let featured = []
let drag = null
let animated = false
let transitionJob

function transition(change) {
  if (motion.matches || !document.startViewTransition) return change()
  transitionJob?.skipTransition()
  transitionJob = document.startViewTransition(change)
}

function readRoute() {
  const params = new URL(location.href).searchParams
  state.section = sections.includes(params.get('section')) ? params.get('section') : sections[0]
  state.scope = ['saved','recent'].includes(params.get('filter')) ? params.get('filter') : ''
  state.query = params.get('q') || ''
  state.category = params.get('category') || ''
  state.lead = params.get('focus')
  search.value = state.query
  changeView(read('view','grid'))
}
function writeRoute(push = false) {
  setQuery({
    section:state.section === sections[0] ? '' : state.section, filter:state.scope, q:state.query,
    category:state.category, focus:state.lead === featured[0]?.id ? '' : state.lead
  }, push)
}
function reset(section = state.section, scope = '') {
  Object.assign(state, {section, scope, category:'', query:'', lead:''})
  search.value = ''
  writeRoute(true)
  transition(() => render({force:true}))
}
function changeScope(target) {
  reset(state.section, state.scope === target ? '' : target)
}
function changeView(view) {
  const list = view === 'list'
  grid.classList.toggle('list', list)
  gridView.setAttribute('aria-pressed', !list)
  listView.setAttribute('aria-pressed', list)
  save('view', list ? 'list' : 'grid')
}
function updateFavorites() {
  if (state.scope === 'saved') render()
  else syncHearts()
}
function syncHearts() {
  const ids = list('saved')
  for (const el of app.querySelectorAll('[data-id]')) {
    const btn = el.querySelector('.heart')
    if (!btn) continue
    const active = ids.includes(el.dataset.id)
    btn.setAttribute('aria-pressed', active)
    btn.setAttribute('aria-label', (active ? '取消收藏' : '收藏') + ' · ' + el.dataset.name)
  }
}
function actionIcon(item) {
  return item.mode === 'preview' ? 'info' : item.mode === 'interactive' ? 'open' : 'play'
}
function openDetails(item) { details(item, updateFavorites) }
function action(item, content, css) {
  if (item.mode !== 'preview') return itemLink(item, content, css)
  const el = button('查看详情 · ' + item.title, null, () => openDetails(item), css)
  el.append(content)
  return el
}
function more(item) {
  return button('项目详情 · ' + item.title, 'more', () => openDetails(item), 'icon-button more')
}
function identify(el, item) {
  el.dataset.id = item.id
  el.dataset.number = item.number
  el.dataset.name = item.title
  return el
}
function versions(item) {
  const n = versionsOf(item).length
  return n > 1 ? button(n + ' 个版本', 'layers', () => openDetails(item), 'versions', true) : null
}

function caption(item) {
  return versionsOf(item).length > 1 ? editionName(item) : item.subtitle
}

function card(item) {
  const img = picture(item.banner)
  const media = element('div', 'cover', img, element('i','launch',icon(actionIcon(item),19)))
  const title = element('h3', '', item.title)
  const meta = element('p', '', [...new Set([item.category, caption(item)].filter(Boolean))].join(' · '))
  const copy = element('div', 'card-text', title, meta)
  const open = action(item, media, 'card-link')
  open.append(copy)
  return identify(element('article','card', open, favorite(item, updateFavorites), versions(item), more(item)), item)
}

function slide(item) {
  const img = picture(item.banner, true)
  img.fetchPriority = 'high'
  if (item.focusY !== undefined) img.style.objectPosition = '50% ' + item.focusY + '%'
  const label = element('div','eyebrow', element('i','signal'), item.category, element('em'), caption(item) || item.section)
  const title = element('h1','', item.title)
  if (item.title.length > 10) title.classList.add('long')
  const btn = action(item, element('span','',item.action || '打开项目'), 'primary')
  btn.prepend(icon(actionIcon(item),18))
  const row = element('div','actions', btn, favorite(item, updateFavorites), more(item))
  const copy = element('div','lead', label, title,
    item.summary && item.summary !== item.subtitle ? element('p','',item.summary) : null, row)
  const art = element('div','art',img)
  // 用封面自身的色彩衔接文字区。浅色、深色都保留大面积的稳定对比度。
  img.addEventListener('load', () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 8
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(img,0,0,8,8)
    const data = ctx.getImageData(0,0,4,8).data
    const sums = [0,0,0]
    for (let i = 0; i < data.length; i+=4) for (let j=0; j<3; j++) sums[j] += data[i+j]
    const [r,g,b] = sums.map(value => Math.round(value/32))
    art.style.setProperty('--tint','rgb(' + r + ' ' + g + ' ' + b + ')')
  }, {once:true})
  const open = action(item, art, 'stage-open')
  open.tabIndex = -1
  return identify(element('article','feature',open,copy,versions(item)), item)
}
function currentIndex() {
  return Math.max(0, featured.findIndex(w => w.id === state.lead))
}
function relative(step) {
  return featured[(currentIndex() + step + featured.length) % featured.length]
}
function updateStage(lead, force = false) {
  stage.hidden = !lead
  if (!lead) { rail.replaceChildren(); return }
  if (force || rail.firstElementChild?.dataset.id !== lead.id) rail.replaceChildren(slide(lead))
  const num = value => String(value).padStart(2, '0')
  counter.replaceChildren(num(currentIndex()+1), element('i'), num(featured.length))
  controls.hidden = featured.length < 2
}
function neighbor(direction) {
  const item = relative(direction)
  const incoming = slide(item)
  incoming.inert = true
  rail.append(incoming)
  return incoming
}

async function cycle(step, offset = 0, neighborSlide = null) {
  if (animated || drag || featured.length < 2 || stage.hidden) return
  animated = true
  const target = relative(step)
  const old = rail.firstElementChild
  const incoming = neighborSlide || neighbor(step)
  const duration = motion.matches ? 0 : step ? 440 - Math.min(200,Math.abs(offset) / viewport.offsetWidth * 310) : 260
  const width = viewport.offsetWidth
  const move = (node, from, to) => node.animate(
    [{transform:'translate3d(' + from + 'px,0,0)'},{transform:'translate3d(' + to + 'px,0,0)'}],
    {duration, easing:'cubic-bezier(.22,.75,.2,1)', fill:'forwards'})
  const animations = [move(old,offset,-step*width)]
  const side = (step || -Math.sign(offset)) * width
  animations.push(move(incoming, side + offset, step ? 0 : side))
  await Promise.allSettled(animations.map(a => a.finished))
  for (const animation of animations) animation.cancel()
  if (old.isConnected) {
    old.style.transform = ''
    if (step) {
      old.remove()
      incoming.style.transform = ''
      incoming.inert = false
      state.lead = target.id
      writeRoute()
      for (const link of incoming.querySelectorAll('a')) link.href = itemUrl(target)
      render({moved:true})
    } else incoming.remove()
  }
  animated = false
}

function enableGestures() {
  let suppress = false
  viewport.onpointerdown = event => {
    suppress = false
    if (event.button || !event.isPrimary || animated || featured.length < 2 || event.target.closest('.actions,button.versions')) return
    drag = {x:event.clientX, y:event.clientY, offset:0, time:event.timeStamp, id:event.pointerId}
  }
  viewport.onpointermove = event => {
    if (!drag || event.pointerId !== drag.id) return
    if (!event.buttons) { drag.neighbor?.remove(); drag = null; rail.firstElementChild?.style.removeProperty('transform'); return }
    const dx = event.clientX - drag.x
    if (!drag.offset && Math.abs(dx) < 7) return
    if (!drag.offset && Math.abs(event.clientY - drag.y) > Math.abs(dx)) { drag = null; return }
    if (stage.hidden || !rail.firstElementChild) { drag = null; return }
    viewport.setPointerCapture(event.pointerId)
    suppress = true
    const direction = dx < 0 ? 1 : -1
    if (direction !== drag.direction) {
      drag.neighbor?.remove()
      drag.direction = direction
      drag.neighbor = neighbor(direction)
    }
    drag.offset = Math.min(0.65 * viewport.offsetWidth, Math.abs(dx)) * Math.sign(dx)
    drag.neighbor.style.transform = 'translate3d(' + (direction * viewport.offsetWidth + drag.offset) + 'px,0,0)'
    rail.firstElementChild.style.transform = 'translate3d(' + drag.offset + 'px,0,0)'
  }
  viewport.onpointerup = viewport.onpointercancel = viewport.onlostpointercapture = event => {
    if (!drag || event.pointerId !== drag.id) return
    // 触屏先由命中的图片隐式捕获。移交到视口时，子元素的释放事件仍会冒泡上来。
    if (event.type === 'lostpointercapture' && event.target !== viewport) return
    const {offset, time, neighbor:incoming} = drag
    drag = null
    if (!offset) { incoming?.remove(); return }
    const travel = Math.abs(offset)
    const advance = event.type === 'pointerup' && (travel > viewport.offsetWidth * .15 ||
      travel > 32 && travel / (event.timeStamp - time) > .45)
    cycle(advance ? -Math.sign(offset) : 0, offset, incoming)
  }
  viewport.addEventListener('click', e => {
    if (suppress && e.detail) { e.preventDefault(); e.stopPropagation(); suppress = false }
  }, true)
  viewport.ondragstart = () => false
  viewport.onpointerleave = () => { if (drag && !drag.offset) drag = null }
}

function filterButtons(categories) {
  filters.hidden = categories.length < 2
  filters.replaceChildren(...['', ...categories].map(category => {
    const btn = button(category || '全部', null, () => {
      state.category = category
      writeRoute()
      transition(() => {
        render()
        filters.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
      })
    }, 'filter', true)
    btn.setAttribute('aria-pressed', category === state.category)
    return btn
  }))
  const selected = filters.querySelector('[aria-pressed=true]')
  if (selected && filters.scrollWidth > filters.clientWidth) {
    const bounds = filters.getBoundingClientRect()
    const rect = selected.getBoundingClientRect()
    if (rect.left < bounds.left) filters.scrollLeft -= bounds.left - rect.left + 3
    if (rect.right > bounds.right) filters.scrollLeft += rect.right - bounds.right + 3
  }
}

// 精选翻页时保留位置和内容均未变化的卡片，避免整馆图片闪动或重新加载。
function updateCards(shown, moved) {
  if (!moved || grid.children.length !== shown.length) {
    grid.replaceChildren(...shown.map(card))
    return
  }
  shown.forEach((item,index) => {
    const old = grid.children[index]
    if (old.dataset.id === item.id && old.dataset.number === String(item.number)) {
      // 播放页的返回链接要包含刚刚选中的精选项。
      if (['scene','video'].includes(item.mode)) old.querySelector('a.card-link').href = itemUrl(item)
      return
    }
    const incoming = card(item)
    old.replaceWith(incoming)
    if (!motion.matches) incoming.animate(
      [{opacity:0, transform:'translateY(6px)'},{opacity:1, transform:'none'}],
      {duration:310, easing:'cubic-bezier(.2,.74,.22,1)'})
  })
}

function render({force = false, moved = false} = {}) {
  const section = state.section
  const entries = site.projects.filter(item => item.section === section)
  const categories = [...new Set(entries.map(w => w.category))]
  if (!categories.includes(state.category)) state.category = ''
  const terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const ids = state.scope ? list(state.scope) : null
  const all = select({...state, terms, ids})
  featured = all.filter(w => w.featured)
  const lead = !ids && !terms.length && !state.category ? featured[currentIndex()] : null
  const shown = all.filter(w => w !== lead)
  for (const btn of nav.children) btn.setAttribute('aria-current', section === btn.textContent ? 'page' : 'false')
  saved.setAttribute('aria-pressed', state.scope === 'saved')
  recent.setAttribute('aria-pressed', state.scope === 'recent')
  search.placeholder = '搜索' + section
  search.setAttribute('aria-label', search.placeholder)
  updateStage(lead, force)
  filterButtons(categories)
  heading.textContent = state.scope === 'saved' ? '我的收藏' : state.scope === 'recent' ? '最近打开' :
    terms.length ? '搜索结果' : state.category || (lead ? '更多' + section : '全部' + section)
  count.textContent = shown.length
  tools.hidden = !!lead && !shown.length
  updateCards(shown, moved)
  grid.dataset.columns = Math.min(4, Math.max(2, entries.length - (lead ? 1 : 0)))
  grid.classList.toggle('pair', Boolean(lead) && shown.length === 2)
  empty.hidden = all.length > 0
  if (!all.length) {
    const label = terms.length || state.category ? '没有匹配的' + section :
      state.scope === 'saved' ? '还没有收藏' + section : '还没有打开过' + section
    empty.replaceChildren(icon(state.scope === 'saved' ? 'heart' : 'search', 30), element('h3', '', label),
      button('浏览全部' + section, null, () => reset(), 'chip', true))
  }
}

export function mountGallery() {
  const brand = link(picture(site.icon, true), './','brand')
  brand.append(site.name)
  nav.setAttribute('aria-label', '分区')
  nav.hidden = sections.length === 1
  for (const section of sections) nav.append(button(section, null, () => reset(section), 'tab', true))
  search.type = 'search'
  search.autocomplete = 'off'
  const find = element('label','search',icon('search',18),search,element('kbd','','/'))
  const header = element('header','header',element('div','wrap top',brand,nav,
    element('div','utilities',find, saved, recent, element('i','divider'), config)))
  stage.setAttribute('aria-label', '精选')
  rail.setAttribute('aria-live', 'polite')
  stage.append(viewport, controls)
  app.append(header, element('main', 'wrap', stage, tools, grid, empty))
  search.oninput = () => {
    const changing = Boolean(state.query.trim()) !== Boolean(search.value.trim())
    state.query = search.value
    writeRoute()
    if (changing) transition(() => render())
    else render()
  }
  document.addEventListener('keydown', e => {
    if (panel.open || e.target === search || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === '/') { e.preventDefault(); search.focus() }
    if (stage.contains(e.target) && ['ArrowLeft','ArrowRight'].includes(e.key)) cycle(e.key === 'ArrowRight' ? 1 : -1)
  })
  addEventListener('popstate', () => { readRoute(); render({force:true}) })
  addEventListener('pageshow', e => { if (e.persisted) render({force:true}) })
  addEventListener('storage', event => {
    if (!event.key?.startsWith('showcase:' + site.id + ':')) return
    if (event.key === 'showcase:' + site.id + ':theme') return
    readRoute()
    render({force:true})
  })
  enableGestures()
  readRoute()
  render()
}
