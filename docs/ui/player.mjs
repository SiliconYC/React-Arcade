import {site, app, panel, element, button, favorite, link, saveVisit, versionsOf, editionName, itemUrl} from './common.mjs'
import {details} from './panels.mjs'
import {icon} from './icons.mjs'
import {advancedPanel} from './advanced.mjs'
import {cameraControl} from './camera.mjs'
import {chooseFrame} from './snapshot.mjs'

const pad = n => String(Math.floor(n)).padStart(2,'0')
function time(t) {
  const h = Math.floor(t/3600)
  return (h ? h + ':' : '') + pad(t/60 % 60) + ':' + pad(t % 60)
}

function nativeVideo(video) {
  const speeds = [1, 1.25, 1.5, 2, .5, .75]
  return {
    playing:() => !video.paused,
    setPlaying(value) {
      if (value) video.play().catch(() => {})
      else video.pause()
    },
    position:() => video.currentTime, duration:() => video.duration,
    seek(value) { video.currentTime = value },
    step:1 / 30,
    muted:() => video.muted,
    toggleMute() { video.muted = !video.muted },
    rate:() => video.playbackRate + '×',
    cycleRate() { video.playbackRate = speeds[(speeds.indexOf(video.playbackRate) + 1) % speeds.length] }
  }
}

// 快速横滑后，浏览器有时只派发指针事件，省略紧随其后的触摸 click。
// 只接收同一按钮内结束的短触。键盘、鼠标及辅助功能仍走原有的点击路径。
function touchControls(row) {
  let down, handled
  row.addEventListener('pointerdown', e => {
    handled = null
    const button = e.target.closest('button')
    down = button && e.isPrimary && e.pointerType === 'touch' ?
      {button, id:e.pointerId, x:e.clientX, y:e.clientY} : null
  })
  row.addEventListener('pointercancel', () => { down = null })
  row.addEventListener('pointerup', e => {
    const start = down
    down = null
    if (start?.id !== e.pointerId || Math.hypot(e.clientX-start.x,e.clientY-start.y)>9) return
    if (!start.button.contains(document.elementFromPoint(e.clientX,e.clientY))) return
    handled = start.button
    handled.click()
  })
  row.addEventListener('click', e => {
    if (handled && e.detail && handled.contains(e.target)) {
      handled = null
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }, true)
}

export function mountPlayer(item) {
  saveVisit(item)
  document.title = item.title + ' · ' + site.name
  const stage = element('main','theater')
  const video = item.mode === 'video'
  const media = element(video ? 'video' : 'iframe')
  media.setAttribute('aria-label',item.title)
  const url = new URL(location.href)
  url.searchParams.delete('play')
  url.searchParams.delete('v')
  const back = link(icon('back'), url.href, 'icon-button')
  back.setAttribute('aria-label','返回' + site.name)
  const heading = element('h1','',item.title)
  const editions = versionsOf(item)
  let select
  if (editions.length > 1) {
    select = element('select')
    select.setAttribute('aria-label','切换版本')
    for (const w of editions) {
      const label = editionName(w) + (w.number === w.defaultVersion ? '（默认）' : '')
      select.add(new Option(label, w.number, false, w === item))
    }
    select.onchange = () => {
      const next = editions[select.selectedIndex]
      if (next.mode === 'preview') {
        select.value = String(item.number)
        details(next, null, true)
      } else {
        saveVisit(next)
        location.replace(itemUrl(next))
      }
    }
  }
  let heart = favorite(item)
  addEventListener('storage', event => {
    if (event.key && event.key !== 'showcase:' + site.id + ':saved') return
    const next = favorite(item)
    heart.replaceWith(next)
    heart = next
  })
  const info = button('项目详情','more', () => details(item, null, true))
  const header = element('div','player-top', back, heading, select, heart, info)
  const loading = element('div','loading','正在载入' + item.title + '…')
  loading.setAttribute('role','status')
  const toggle = button('播放','play', () => play(!api.playing()))
  const step = n => {
    api.setPlaying(false)
    seek(api.position() + n * api.step)
  }
  const rew = button('上一帧','rew', () => step(-1), 'icon-button step')
  const fwd = button('下一帧','fwd', () => step(1), 'icon-button step')
  const elapsed = element('span')
  const total = element('span','end')
  const clock = element('span','time', elapsed, total)
  const sound = button('静音','sound', () => api.toggleMute())
  const captions = button('图注','captions', () => api.toggleCaptions())
  const rate = button('切换倍速',null, () => api.cycleRate(),'rate')
  const snapshot = button('截屏','camera', capture)
  snapshot.setAttribute('aria-keyshortcuts','S')
  const settings = button('高级控制','settings')
  const full = button('进入全屏','expand', fullscreen)
  const track = element('input','track')
  track.type = 'range'
  track.min = 0
  track.step = 'any'
  track.setAttribute('aria-label','播放进度')
  const transport = element('div','transport', toggle, rew, fwd, clock, element('span','spacer'),
    sound, captions, rate, snapshot, settings, full)
  touchControls(transport)
  const footer = element('div','player-bottom',track, transport)
  footer.hidden = true
  stage.append(media, loading, header, footer)
  app.replaceChildren(stage)
  let api, scrubbing = false, resume = false, hideTimer, active = true
  let apiDocument, camera, drawer, noticeTimer
  let pendingFrame = 0

  function wake() {
    stage.classList.remove('idle')
    if (apiDocument) apiDocument.documentElement.removeAttribute('data-hide-cursor')
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (scrubbing || panel.open || drawer?.open || !api || stage.querySelector(':is(button,a,input,select):focus-visible')) return
      stage.classList.add('idle')
      if (apiDocument) apiDocument.documentElement.dataset.hideCursor = ''
    }, 2300)
  }

  function play(next) {
    wake()
    camera?.playbackChanged()
    api.setPlaying(next)
  }
  function seek(position) {
    camera?.playbackChanged()
    const duration = api.duration()
    if (Number.isFinite(duration)) {
      const playing = api.playing()
      api.seek(Math.max(0, Math.min(duration, position)))
      if (playing && position < duration && !api.playing()) api.setPlaying(true)
    }
    wake()
  }
  function iconState(el, label, name) {
    if (el.getAttribute('aria-label') === label) return
    el.setAttribute('aria-label', label)
    el.replaceChildren(icon(name))
  }
  function draw() {
    if (!active || !api) return
    camera?.sync()
    drawer?.sync()
    const position = Math.max(0, api.position() || 0)
    const duration = api.duration()
    iconState(toggle, api.playing() ? '暂停' : '播放', api.playing() ? 'pause' : 'play')
    if (api.muted) iconState(sound, api.muted() ? '打开声音' : '静音', api.muted() ? 'mute' : 'sound')
    if (api.captions && captions.getAttribute('aria-pressed') !== String(api.captions())) {
      captions.setAttribute('aria-pressed', api.captions())
    }
    if (api.rate && rate.textContent !== api.rate()) rate.textContent = api.rate()
    if (Number.isFinite(duration) && duration > 0) {
      if (track.max !== String(duration)) track.max = String(duration)
      if (!scrubbing && Number(track.value) !== position) track.value = position
      const current = scrubbing ? +track.value : position
      const value = time(current >= duration ? Math.round(duration) : current)
      if (elapsed.textContent !== value) {
        elapsed.textContent = value
        track.setAttribute('aria-valuetext', value)
      }
      const end = ' / ' + time(Math.round(duration))
      if (total.textContent !== end) total.textContent = end
      const progress = Math.min(100,100 * current / duration).toFixed(3) + '%'
      if (track.style.getPropertyValue('--progress') !== progress) track.style.setProperty('--progress', progress)
    }
    pendingFrame = requestAnimationFrame(draw)
  }

  track.onpointerdown = e => {
    camera?.playbackChanged()
    scrubbing = true
    resume = api.playing()
    api.setPlaying(false)
    track.setPointerCapture(e.pointerId)
  }
  track.oninput = () => seek(Number(track.value))
  track.onlostpointercapture = () => {
    scrubbing = false
    if (resume) api.setPlaying(true)
    resume = false
    wake()
  }
  async function capture() {
    if (snapshot.disabled || !api) return
    snapshot.disabled = true
    wake()
    try {
      await chooseFrame(media,api,item,showNotice)
    } catch (error) {
      showNotice(error.name === 'SecurityError'
        ? '此媒体未授权跨站读取画面，无法截屏'
        : '截屏失败 · ' + error.message)
    } finally { snapshot.disabled = false }
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen()
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
      else if (document.documentElement.webkitRequestFullscreen) document.documentElement.webkitRequestFullscreen()
      else if (media.webkitEnterFullscreen) media.webkitEnterFullscreen()
      else throw Error('不支持全屏')
    } catch {
      showNotice('浏览器未允许全屏，当前画面已铺满窗口。')
    }
    wake()
  }
  function fullChanged() {
    const on = document.fullscreenElement || document.webkitFullscreenElement
    iconState(full, on ? '退出全屏' : '进入全屏', on ? 'shrink' : 'expand')
    wake()
  }
  function showNotice(message, duration = 3100) {
    const notice = document.getElementById('toast')
    notice.textContent = message
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => { notice.textContent = '' }, duration)
  }
  document.addEventListener('fullscreenchange', fullChanged)
  document.addEventListener('webkitfullscreenchange', fullChanged)
  function shortcuts(e) {
    if (!api || panel.open || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (drawer?.open && e.code === 'Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      drawer.close(true)
      return
    }
    if (e.target.closest?.('select,textarea,.advanced input,[contenteditable=true]')) return
    wake()
    if (e.code === 'Space' && e.target.closest?.('button:focus-visible')) return
    const keys = {
      Space:() => play(!api.playing()), KeyK:() => play(!api.playing()),
      KeyF:fullscreen, KeyM:() => api.toggleMute?.(),
      KeyC:() => api.toggleCaptions?.(),
      KeyS:capture, KeyR:() => camera?.restore(),
      ArrowLeft:() => seek(api.position() - 5), ArrowRight:() => seek(api.position() + 5),
      Home:() => seek(0), End:() => seek(api.duration()), Comma:() => step(-1), Period:() => step(1)
    }
    if (!Object.hasOwn(keys,e.code)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!e.repeat || ['ArrowLeft','ArrowRight','Comma','Period'].includes(e.code)) keys[e.code]()
  }

  function events(doc) {
    let press, clickTimer, firstClickPlaying
    doc.addEventListener('focusin', wake)
    doc.addEventListener('pointermove', wake, {passive:true})
    doc.addEventListener('pointerdown', e => {
      // 点画面收起面板或唤回控件时，保留原来的播放状态。
      const reveal = drawer?.open || (e.pointerType !== 'mouse' && stage.classList.contains('idle'))
      if (!panel.open && !e.target.closest('.player-bottom')) drawer?.outside(e.target)
      press = e.isPrimary && e.button === 0 && e.target.matches('canvas,video') ?
        {x:e.clientX, y:e.clientY, playing:api?.playing(), reveal} : null
      wake()
    }, {capture:true,passive:true})
    // 部分场景在指针按下时暂停以便转动相机。轻触唤回和双击全屏要保留按下前的播放状态。
    doc.addEventListener('pointercancel', () => { press = null }, true)
    doc.addEventListener('click', e => {
      if (!api || !press || !e.target.matches('canvas,video')) return
      const {x,y,playing,reveal} = press
      press = null
      e.stopImmediatePropagation()
      if (Math.hypot(e.clientX-x,e.clientY-y)>6 || playing === undefined) return
      clearTimeout(clickTimer)
      if (e.detail === 1) firstClickPlaying = playing
      if (reveal) api.setPlaying(playing)
      else if (e.detail === 1) clickTimer = setTimeout(() => play(!playing), 240)
      else if (e.detail === 2) play(firstClickPlaying ?? playing)
    }, true)
    doc.addEventListener('keydown', shortcuts, true)
    doc.addEventListener('dblclick', e => {
      clearTimeout(clickTimer)
      if (!panel.open && e.target.matches('video,canvas')) {
        e.stopImmediatePropagation()
        fullscreen()
      }
    }, true)
  }
  events(document)
  panel.addEventListener('close', wake)
  addEventListener('pagehide', () => {
    active = false
    clearTimeout(hideTimer)
    cancelAnimationFrame(pendingFrame)
    api?.setPlaying(false)
  })
  addEventListener('pageshow', e => { if (e.persisted) { active = true; draw(); wake() } })
  function ready(controller) {
    api = controller
    loading.classList.add('ready')
    loading.setAttribute('aria-hidden','true')
    footer.hidden = false
    sound.hidden = !api.muted
    captions.hidden = !api.captions
    stage.classList.toggle('with-captions',!!api.captions)
    rate.hidden = !api.rate
    if (api.resetCamera) camera = cameraControl(header, apiDocument ?? document, api, wake, showNotice)
    try {
      drawer = advancedPanel(stage,settings,item,api,{
        wake, seek, step, restore:camera?.restore, notify:showNotice, video:video ? media : null
      })
    } catch (error) {
      // 配置错误不影响基础播放、截屏和全屏。
      settings.onclick = () => showNotice('高级控制配置无效 · ' + error.message)
      console.error(error)
    }
    if (active) play(true)
    // 初次装配可能阻塞主线程，首帧实际呈现后再开始计算控件的静置时间。
    requestAnimationFrame(() => requestAnimationFrame(wake))
    draw()
  }
  function failed() {
    active = false
    footer.hidden = true
    drawer?.close()
    cancelAnimationFrame(pendingFrame)
    loading.className = 'loading error'
    loading.removeAttribute('aria-hidden')
    loading.replaceChildren(element('p','','无法载入' + item.title),
      button('重新加载',null, () => location.reload(),'primary',true),
      link('返回' + site.name, url.href, ''))
  }
  if (video) {
    media.playsInline = true
    media.preload = 'auto'
    media.poster = item.banner
    media.onloadedmetadata = async () => {
      const controller = nativeVideo(media)
      try {
        if (site.adapter) {
          const {connectVideo} = await import(new URL(site.adapter,document.baseURI))
          if (connectVideo) Object.assign(controller,await connectVideo(media,item,controller))
        }
      } catch (error) {
        console.error(error)
        showNotice('视频扩展未能加载')
      }
      if (!media.error) ready(controller)
    }
    media.onerror = failed
  } else {
    media.allowFullscreen = true
    media.onload = async () => {
      try {
        if (!media.contentDocument || media.contentWindow.location.href === 'about:blank') return
        apiDocument = media.contentDocument
        const style = apiDocument.createElement('style')
        style.textContent = 'html[data-hide-cursor],html[data-hide-cursor] *{cursor:none!important}'
        apiDocument.head.append(style)
        events(apiDocument)
        const {connect} = await import(new URL(site.adapter, document.baseURI))
        ready(await connect(media, item))
      } catch (error) {
        console.error(error)
        failed()
      }
    }
  }
  media.src = item.url
}
