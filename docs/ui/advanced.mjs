import {button, element, site} from './common.mjs'
import {icon} from './icons.mjs'
import {controlSpecs} from './control-spec.mjs'

// 状态以作品为准。只在面板展开时读取，文字输入期间不覆盖用户正在编辑的内容。
function field(spec, read, run, notify) {
  const {type, id, label, options} = spec
  const row = element('div','control control-' + type)
  row.dataset.control = id
  let value, input, output, pending = false, broken = false
  function update() {
    if (broken) return
    let state
    try {
      state = read() ?? {}
    } catch (error) {
      // 单个扩展无法读状态时，保留其余控件和播放器的绘制循环。
      broken = true
      row.hidden = true
      notify(label + '暂时不可用')
      console.error(error)
      return
    }
    row.hidden = !!state.hidden
    if (row.hidden) return
    const disabled = pending || !!state.disabled
    value = state.value ?? value
    if (type === 'choices' || type === 'select') {
      const nodes = type === 'choices' ? input.children : input.options
      for (const node of nodes) {
        node.disabled = disabled || (Array.isArray(state.disabledOptions) && state.disabledOptions.includes(node.value))
        if (type === 'choices') node.setAttribute('aria-pressed',String(node.value === String(value)))
      }
      if (type === 'choices') return
    }
    input.disabled = disabled
    if (type === 'toggle') input.setAttribute('aria-pressed',String(!!value))
    if (value != null && !['button','toggle'].includes(type) && input.value !== String(value)
      && !(type === 'text' && input === document.activeElement)) input.value = value
    if (output) output.textContent = state.display ?? input.value
  }
  async function submit(next) {
    if (pending) return
    try {
      const result = run(next)
      if (result?.then) {
        pending = true
        update()
        await result
      }
      value = next
    } catch (error) {
      notify(label + '操作失败，请重试')
      console.error(error)
    } finally {
      pending = false
      update()
    }
  }
  if (type === 'toggle' || type === 'button') {
    input = button(label,null,() => submit(type === 'toggle' ? !value : undefined),'command',true)
    if (type === 'toggle') input.append(element('i'))
    row.append(input)
  } else if (type === 'choices') {
    input = element('div','options')
    input.setAttribute('role','group')
    input.setAttribute('aria-label',label)
    for (const option of options) {
      const btn = button(option.label,null,() => submit(option.value),'command',true)
      btn.value = option.value
      input.append(btn)
    }
    row.append(element('span','',label),input)
  } else {
    input = element(type === 'select' ? 'select' : 'input')
    input.id = 'control-' + id
    const title = element('label','',label)
    title.htmlFor = input.id
    row.append(title,input)
    if (type === 'select') {
      for (const option of options) input.add(new Option(option.label, option.value))
      input.onchange = () => submit(input.value)
    } else if (type === 'range') {
      Object.assign(input,{type,min:spec.min, max:spec.max, step:spec.step})
      output = element('output')
      row.append(output)
      input.oninput = () => submit(input.valueAsNumber)
    } else {
      input.type = 'text'
      input.maxLength = spec.maxLength
      input.oninput = () => submit(input.value)
    }
  }
  return {row,update}
}

export function advancedPanel(stage, trigger, item, api, {wake, seek, step, restore, notify, video}) {
  const specs = controlSpecs([...(item.controls ?? site.controls ?? []), ...(api.controls ?? [])])
  const close = button('收起高级控制','close',() => setOpen(false,true))
  const size = button('展开面板','expand',() => setTall(!drawer.hasAttribute('data-tall')),'icon-button drawer-size')
  const body = element('div','drawer-body')
  const heading = element('h2','',icon('settings',19),'高级控制')
  const drawer = element('aside','advanced',element('div','drawer-title',heading,size,close),body)
  drawer.id = 'advanced'
  drawer.inert = true
  drawer.setAttribute('aria-label','高级控制')
  trigger.setAttribute('aria-expanded','false')
  trigger.setAttribute('aria-controls',drawer.id)
  const groups = new Map()
  const updates = []
  function group(name) {
    if (!groups.has(name)) {
      const controls = element('div','controls')
      groups.set(name,controls)
      body.append(element('section','',element('h3','',name),controls))
    }
    return groups.get(name)
  }
  for (const spec of specs) {
    const {id,action,seconds} = spec
    if (action === 'custom' && !api.runControl) throw Error('缺少 runControl，无法执行 ' + id)
    const read = () => action === 'custom' ? api.controlState?.(id) : null
    function run(value) {
      if (action === 'seek') return seek(seconds)
      if (action === 'offset') return seek(api.position() + seconds)
      return api.runControl(id,value)
    }
    const {row,update} = field(spec,read,run,notify)
    group(spec.group).append(row)
    updates.push(update)
  }
  const playback = group('播放控制')
  if (video) {
    const loop = field({type:'toggle',id:'loop',label:'循环播放'},() => ({value:video.loop}),
      value => { video.loop = value }, notify)
    const volume = field({type:'range',id:'volume',label:'音量',min:0,max:100,step:1},
      () => ({value:Math.round(video.volume * 100)}),value => { video.volume = value / 100; video.muted = !value },notify)
    loop.row.classList.add('wide')
    playback.append(loop.row,volume.row)
    updates.push(loop.update,volume.update)
  }
  for (const direction of [-1,1]) {
    playback.append(button(direction < 0 ? '上一帧' : '下一帧', direction < 0 ? 'rew' : 'fwd',
      () => step(direction),'command frame-step',true))
  }
  for (const seconds of [-5,5]) {
    playback.append(button(seconds < 0 ? '后退 5 秒' : '前进 5 秒', null,
      () => seek(api.position() + seconds),'command',true))
  }
  if (api.resetCamera) playback.append(button('回到运镜','recenter',restore,'command origin',true))
  const keys = [['空格','播放 / 暂停'],['F','全屏'],['S','截屏']]
  if (api.resetCamera) keys.push(['R','回到运镜'])
  const hints = element('div','shortcuts')
  for (const [key,name] of keys) hints.append(element('span','',element('kbd','',key),name))
  body.append(hints)
  stage.append(drawer)
  let last = 0
  function sync(now = performance.now(), force = false) {
    if (drawer.inert || (!force && now - last < 120)) return
    last = now
    for (const update of updates) update()
  }
  function setOpen(open, focus = false) {
    if (open) setTall(false)
    drawer.inert = !open
    trigger.setAttribute('aria-expanded',String(open))
    sync(performance.now(),true)
    if (focus) (open ? close : trigger).focus({preventScroll:true})
    wake()
  }
  function setTall(tall) {
    drawer.toggleAttribute('data-tall',tall)
    size.replaceChildren(icon(tall ? 'shrink' : 'expand',18))
    size.setAttribute('aria-label',tall ? '缩小面板' : '展开面板')
  }
  trigger.onclick = e => setOpen(drawer.inert,!e.detail && e.pointerType !== 'touch')
  return {
    get open() { return !drawer.inert },
    close:focus => setOpen(false,focus),
    sync,
    outside(target) {
      if (!drawer.inert && !drawer.contains(target) && !trigger.contains(target)) setOpen(false)
    }
  }
}
