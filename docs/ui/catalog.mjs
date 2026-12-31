// 清单仅保存项目及其版本。视图复用同一批对象，选择器、播放和复制始终指向同一个版本。
const fold = value => value.normalize('NFKC').toLowerCase()
export function keywords(query) {
  return [...new Set(fold(query).split(/\s+/).filter(Boolean))]
}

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
  // 以可见版本为索引单位。跨字段可以命中，跨版本不能凑词，也不能通过旧 ID 探出隐藏版。
  const names = new Map()
  for (const {from, id, number} of aliases.values()) {
    const key = id + '@' + number
    if (!names.has(key)) names.set(key, [])
    names.get(key).push(from)
  }
  const index = new Map()
  for (const {editions} of byId.values()) for (const item of editions) {
    const key = item.id + '@' + item.number
    const main = [item.title, item.id]
    if (site.showVersions) main.push(item.versionTitle, item.script, '第' + item.number + '版', key)
    const extra = [item.subtitle, item.category, item.tags, item.summary, item.date, names.get(key)]
    index.set(item, {key:fold(key), main:fold(main.join(' ')), extra:fold(extra.flat().join(' '))})
  }
  function score(item, terms) {
    const {key, main, extra} = index.get(item)
    let points = 0
    for (const term of terms) {
      if (/^[^@]+@\d+$/.test(term)) {
        if (!site.showVersions || term !== key) return -1
        points++
      } else if (main.includes(term)) points++
      else if (!extra.includes(term)) return -1
    }
    return points
  }
  function select({section, category, scope, terms = [], ids}) {
    const words = keywords(terms.join(' '))
    const rows = []
    const seen = new Set()
    for (const entry of ids ?? byId.keys()) {
      const [id, number] = canonical(entry).split('@')
      if (seen.has(id)) continue
      const project = byId.get(id)
      if (!project || project.primary.section !== section || (category && project.primary.category !== category)) continue
      let item = scope === 'recent' ? resolve(id, number) : project.primary
      if (!item) continue
      let rank = score(item, words)
      if (scope !== 'recent' && rank < words.length) {
        for (const edition of project.editions) {
          const next = score(edition, words)
          if (next > rank) { rank = next; item = edition }
          if (rank === words.length) break
        }
      }
      if (rank < 0) continue
      seen.add(id)
      rows.push({item, rank})
    }
    // 同分保留登记、收藏或访问顺序，默认版同分优先。
    if (words.length) rows.sort((a,b) => b.rank - a.rank)
    return rows.map(row => row.item)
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
