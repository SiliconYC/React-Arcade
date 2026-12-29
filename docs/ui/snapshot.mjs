import {button, element, showPanel, closePanel, panel} from './common.mjs'

// 在同一次绘制里复制像素。异步编码和下载不会再触碰正在播放的画面。
function copy(source) {
  const width = source.videoWidth ?? source.width
  const height = source.videoHeight ?? source.height
  if (!width || !height) throw Error('还没有可用的画面')
  const frame = document.createElement('canvas')
  frame.width = width
  frame.height = height
  frame.getContext('2d').drawImage(source,0,0)
  return frame
}

function defaultFrame(media) {
  if (media.tagName === 'VIDEO') {
    if (media.readyState < 2 || media.seeking) throw Error('请等待视频画面就绪后再截屏')
    return copy(media)
  }
  const canvases = [...media.contentDocument.querySelectorAll('canvas')].filter(el => el.getClientRects().length)
  if (canvases.length !== 1) throw Error('多层场景需要配置 captureFrame')
  const source = canvases[0]
  const gl = source.getContext('webgl2') || source.getContext('webgl')
  if (gl && !gl.getContextAttributes()?.preserveDrawingBuffer) throw Error('此场景需要在渲染时提供 captureFrame')
  return copy(source)
}

export async function chooseFrame(media, api, item, notify) {
  const stamp = Math.round(api.position() * 1000)
  const frame = api.captureFrame ? await api.captureFrame(copy) : defaultFrame(media)
  const blob = await new Promise(resolve => frame.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('图片编码失败，请重试')
  if (panel.open) return
  frame.className = 'frame-preview'
  const error = element('p')
  error.setAttribute('role','alert')
  error.hidden = true
  const save = button('保存文件',null,() => {
    download(blob,item,stamp)
    finish('已开始下载')
  },'choice',true)
  const clipboard = button('复制到剪贴板',null,async () => {
    save.disabled = clipboard.disabled = true
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
      finish('已复制到剪贴板')
    } catch {
      error.textContent = '无法写入剪贴板，请允许浏览器复制图片，或选择保存文件。'
      error.hidden = false
      save.disabled = clipboard.disabled = false
    }
  },'choice',true)
  async function finish(message) {
    if (!panel.open || !frame.isConnected) return
    save.disabled = clipboard.disabled = true
    await closePanel()
    notify(message + ' · PNG · ' + frame.width + ' × ' + frame.height,1600)
  }
  showPanel('截屏',frame,element('div','choices',save,clipboard),error)
  panel.addEventListener('close',() => {
    if (frame.isConnected && !panel.open) panel.replaceChildren()
  },{once:true})
}

function download(blob,item,stamp) {
  const anchor = document.createElement('a')
  const name = [item.title, item.script, stamp + 'ms'].filter(Boolean).join('-')
  anchor.download = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_') + '.png'
  anchor.href = URL.createObjectURL(blob)
  try { anchor.click() } finally { setTimeout(() => URL.revokeObjectURL(anchor.href), 30000) }
}
