import {button, element} from './common.mjs'

// 扩展可能在按下时自动暂停。保存的是手势开始前的意图，用户再操作时间轴时以新选择为准。
export function cameraControl(header, doc, api, wake, notify) {
  const back = button('回到运镜','recenter',restore,'return-camera',true)
  back.inert = true
  back.setAttribute('aria-keyshortcuts','R')
  back.append(element('kbd','','R'))
  header.querySelector('h1').after(back)
  let detached = false, resume = false, busy = false
  let press
  function manual(playing) {
    api.manualCamera?.()
    change(true,playing)
  }
  function change(next, playing) {
    if (next === detached) return
    detached = next
    resume = next && playing
    back.inert = !next
    wake()
  }
  const listen = (type,handler) => doc.addEventListener(type,handler,{capture:true,passive:true})
  listen('pointerdown', e => {
    if (!e.target.matches('video,canvas')) return
    if (e.isPrimary) press = {id:e.pointerId,x:e.clientX,y:e.clientY,playing:api.playing()}
    else manual(press?.playing ?? api.playing())
  })
  listen('pointermove', e => {
    if (press?.id === e.pointerId && (e.clientX !== press.x || e.clientY !== press.y)) manual(press.playing)
  })
  for (const event of ['pointerup','pointercancel']) listen(event, e => {
    if (press?.id !== e.pointerId) return
    if (!detached) api.cancelCameraGesture?.()
    press = null
  })
  listen('wheel', e => {
    if (e.target.matches('video,canvas') && !e.ctrlKey) manual(api.playing())
  })
  async function restore() {
    if (busy) return
    busy = true
    try {
      await api.resetCamera()
      if (resume && !api.playing()) api.setPlaying(true)
      change(false,false)
      wake()
    } catch (error) {
      notify('未能恢复运镜，请重试')
      console.error(error)
    } finally { busy = false }
  }
  return {
    restore,
    playbackChanged() { resume = false },
    sync() {
      if (busy || press || !api.cameraDetached) return
      const state = api.cameraDetached()
      if (typeof state === 'boolean') change(state,api.playing())
    }
  }
}
