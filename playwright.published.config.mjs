import base from './playwright.config.mjs'

// 沿用同一组用例，发布核验始终从 docs 打开本轮产物。
export default { ...base, metadata: { site: 'published' } }
