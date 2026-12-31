import {app, site, versionsOf, editionName, saveVisit, itemUrl, element, link, button, favorite} from './common.mjs'
import {details} from './panels.mjs'
import {frameUrl, returnPage} from './launch.mjs'

// 内外只通过这组公开操作衔接。画面、控制及离线直达都使用同一份正式模板。
export function mountTemplate(item) {
  const frame = element('iframe', 'template-frame')
  const title = item.title + (site.showVersions ? ' · ' + editionName(item) : '')
  const back = returnPage(item, location.href)
  document.title = title + ' · ' + site.name
  frame.title = title
  frame.allow = 'fullscreen; autoplay'
  frame.allowFullscreen = true
  const mark = element('div','load-mark',element('i'),element('i'),element('i'))
  mark.setAttribute('aria-hidden','true')
  const status = element('p', '', item.kind === 'model' ? '正在装配模型…' : '正在准备画面…')
  status.setAttribute('role','status')
  const exit = link('返回' + site.name, back, 'chip')
  const notice = element('main', 'template-notice', mark, element('h1','',title), status,
    element('div','',exit))
  frame.inert = true
  const versions = versionsOf(item).map(v => ({
    number:v.number, title:v.versionTitle, subtitle:v.subtitle, href:itemUrl(v)
  }))
  let settled = false
  function fail(reason) {
    if (settled) return
    settled = true
    clearTimeout(timeout)
    frame.remove()
    mark.remove()
    status.setAttribute('role','alert')
    status.textContent = reason || '内容未能就绪'
    notice.append(button('重新打开', null, () => location.reload(), 'primary', true))
    for (const v of versions) if (v.number !== item.number) notice.append(link('第 ' + v.number + ' 版', v.href, 'chip'))
  }
  const timeout = setTimeout(() => fail('作品加载超时，请检查资源后重试。'), 60000)
  const star = favorite(item)
  frame.baichuan = Object.freeze({
    id:item.id, number:item.number, title:item.title, home:back, versions,
    showVersions:site.showVersions, site:site.name, defaultVersion:item.defaultVersion,
    favorite(toggle) {
      if (toggle) star.click()
      return star.getAttribute('aria-pressed') === 'true'
    },
    caption(name) {
      frame.title = name
      document.title = name + ' · ' + site.name
    },
    details:() => details(item, undefined, true),
    share(hash) {
      const address = new URL(itemUrl(item))
      address.hash = hash || ''
      return address.href
    },
    ready(id, number) {
      if (settled) return
      if (id !== item.id || number !== item.number) return fail('显示的内容与所选版本不符')
      settled = true
      clearTimeout(timeout)
      frame.inert = false
      saveVisit(item)
      notice.remove()
      frame.focus({preventScroll:true})
    },
    fail
  })
  frame.src = frameUrl(item, location.href)
  frame.onerror = () => fail('无法打开作品，请检查文件。')
  app.replaceChildren(frame, notice)
}
