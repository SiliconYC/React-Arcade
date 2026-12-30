// 清单仅保存项目及其版本。视图复用同一批对象，选择器、播放和复制始终指向同一个版本。
export function createCatalog(site) {
  const byId = new Map()
  const aliases = new Map((site.aliases || []).map(v => [v.from,v]))
  // 迁移表只接收已归并的单版项目。旧的显式错误版号不能猜测为另一版。
  function canonical(key) {
    const [id, number] = key.split('@')
    const moved = aliases.get(id)
    if (!moved || (number && number !== '1')) return key
    return number ? moved.id + '@' + moved.number : moved.id
  }
  for (const {versions, path:projectPath, ...project} of site.projects) {
    const editions = versions.map(({title:versionTitle, ...version}) => ({
      ...project, ...version, versionTitle, projectPath
    }))
    const primary = editions.find(item => item.number === project.defaultVersion)
    byId.set(project.id, {primary, editions:site.showVersions ? editions : [primary]})
  }
  function resolve(id, number) {
    const moved = aliases.get(id)
    if (moved) {
      if (site.showVersions && number != null && String(number) !== '1') return
      id = moved.id
      number = moved.number
    }
    const project = byId.get(id)
    if (!project || !site.showVersions || number == null) return project?.primary
    return project.editions.find(v => String(v.number) === String(number))
  }
  function versionsOf(item) {
    return byId.get(item.id).editions
  }
  function select({section, category, scope, terms, ids}) {
    const rows = []
    const matches = item => {
      if (!item || item.section !== section || (category && item.category !== category)) return false
      const words = [item.title,item.id,item.subtitle,item.category,item.tags,item.summary,item.date]
      if (site.showVersions) words.push(item.versionTitle, item.script, '第' + item.number + '版')
      const text = words.join(' ').toLowerCase()
      return terms.every(term => text.includes(term))
    }
    const seen = new Set()
    for (const entry of ids ?? byId.keys()) {
      const [id, number] = canonical(entry).split('@')
      if (seen.has(id)) continue
      const project = byId.get(id)
      if (!project) continue
      const current = scope === 'recent' ? resolve(id, number) : project.primary
      const hit = matches(current) ? current : scope !== 'recent' && project.editions.find(matches)
      if (hit) {
        rows.push(hit)
        seen.add(id)
      }
    }
    return rows
  }
  // 只由每版的正向声明构造。反查展开传递依赖，同一个使用方经多条路径到达也只列一次。
  const dependencies = new Map()
  const consumers = new Map()
  function collect(item, result) {
    for (const ref of item.models ?? []) {
      const model = resolve(ref.id, ref.number)
      if (result.has(model)) continue
      result.add(model)
      collect(model, result)
    }
  }
  if (site.showVersions) {
    for (const project of byId.values()) for (const item of project.editions) {
      if (!item.models?.length) continue
      const models = new Set()
      collect(item, models)
      dependencies.set(item, [...models])
      for (const model of models) {
        if (!consumers.has(model)) consumers.set(model, [])
        consumers.get(model).push(item)
      }
    }
  }
  function relatedTo(item) {
    return {models:dependencies.get(item) ?? [], usedBy:consumers.get(item) ?? []}
  }
  return {resolve, versionsOf, select, relatedTo, canonical}
}

export function editionName(item) {
  const title = item.versionTitle !== item.title && item.versionTitle
  return '第 ' + item.number + ' 版' + (title ? ' · ' + title : '')
}

export function copyInfo(site, item) {
  const identity = ['所属仓库：' + site.repo, '分区：' + item.section, '项目名称：' + item.title, '项目 ID：' + item.id]
  const edition = []
  if (site.showVersions) {
    edition.push('版本号：' + item.number)
    if (item.versionTitle && item.versionTitle !== item.title) edition.push('本版标题：' + item.versionTitle)
    if (item.subtitle) edition.push('本版说明：' + item.subtitle)
  }
  const paths = []
  if (item.projectPath) paths.push('项目目录：' + item.projectPath)
  if (item.path && item.path !== item.scriptPath) paths.push('版本目录：' + item.path)
  if (item.scriptPath) paths.push('剧本目录：' + item.scriptPath)
  if (item.url) paths.push((item.mode === 'interactive' ? '启动入口：' : item.kind === 'model' ? '检视入口：' : '播放入口：') + (item.entryPath ?? item.url.replace(/^\.\/content\//, '')))
  const models = site.showVersions && item.models?.length
    ? ['模型依赖：' + item.models.map(model => model.id + '@' + model.number).join('、')] : []
  return [identity,edition,paths,models].filter(group => group.length).map(group => group.join('\n')).join('\n\n')
}
