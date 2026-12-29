// 配置文件和运行中的适配器使用同一份控件约定。仅提取展示数据，行为由显式动作或适配器提供。
function required(value, key) {
  if (typeof value !== 'string' || !value.trim()) throw Error('高级控制缺少 ' + key)
  return value.trim()
}

export function controlSpecs(entries) {
  if (!Array.isArray(entries)) throw Error('controls 需要控件数组')
  const ids = new Set()
  return entries.map(entry => {
    const id = required(entry?.id, 'id')
    if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id) || ids.has(id)) throw Error('控制项 id 无效或重复 ' + id)
    ids.add(id)
    const type = entry.type ?? 'button'
    const action = entry.action ?? 'custom'
    const spec = {id, label:required(entry.label, 'label'), type, action, group:required(entry.group ?? '作品', 'group')}
    if (!['button','toggle','select','choices','range','text'].includes(type)) throw Error('未知控件类型 ' + id)
    if (action !== 'custom') {
      if (type !== 'button' || !['seek','offset'].includes(action) || !Number.isFinite(entry.seconds) ||
        (action === 'seek' && entry.seconds < 0)) throw Error('控制动作或秒数无效 ' + id)
      spec.seconds = entry.seconds
    }
    if (type === 'select' || type === 'choices') {
      if (!Array.isArray(entry.options) || !entry.options.length) throw Error('需要选项 ' + id)
      const values = new Set()
      spec.options = entry.options.map(option => {
        const value = required(option?.value, 'value')
        if (values.has(value)) throw Error('选项值重复 ' + id)
        values.add(value)
        return {value, label:required(option.label, 'label')}
      })
    }
    if (type === 'range') {
      const {min,max,step = 1} = entry
      if (![min,max,step].every(Number.isFinite) || min >= max || step <= 0) throw Error('滑块范围无效 ' + id)
      Object.assign(spec,{min,max,step})
    }
    if (type === 'text') {
      spec.maxLength = entry.maxLength ?? 80
      if (!Number.isSafeInteger(spec.maxLength) || spec.maxLength < 1) throw Error('文字长度无效 ' + id)
    }
    return spec
  })
}
