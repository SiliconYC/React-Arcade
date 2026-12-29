const paths = {
  search:'M17 17l4.5 4.5M19 10.75a8.25 8.25 0 1 1-16.5 0 8.25 8.25 0 1 1 16.5 0',
  heart:'M12 21C9 18.5 2 14 2 8.6 2 3 8 1 12 6c4-5 10-3 10 2.6 0 5.4-7 9.9-10 12.4Z',
  history:'M3.4 10A9 9 0 1 1 5 18M3 4v6h5.5M12 7v5l3.5 2',
  settings:'M3 6h3m5 0h10M3 18h8m5 0h5M3 12h12m5 0h1M11 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M16 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M20 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  play:'M6 4.4Q6 2.7 7.6 3.5L21 11.1Q22.4 12 21 12.9L7.6 20.5Q6 21.3 6 19.6Z',
  pause:'M5 4h4v16H5zM15 4h4v16h-4z',
  game:'M8 5h8c3.2 0 4 2.5 4.8 5.7l1.5 6.1c.7 3.6-2.3 4.6-4.5 2L15.3 16H8.7l-2.5 2.8c-2.2 2.6-5.2 1.6-4.5-2l1.5-6.1C4 7.5 4.8 5 8 5ZM6 10.5h4m-2-2v4m7-1h.1m2.4-2h.1',
  cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  next:'m9 5 7 7-7 7', prev:'m15 5-7 7 7 7', back:'M20 12H4m7-7-7 7 7 7',
  more:'M5 12a.9.9 0 1 1-1.8 0A.9.9 0 1 1 5 12m8 0a.9.9 0 1 1-1.8 0 .9.9 0 1 1 1.8 0m8 0a.9.9 0 1 1-1.8 0 .9.9 0 1 1 1.8 0',
  grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  close:'M6 6l12 12M6 18 18 6',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-2-2-2H5Q3 2 3 4v9q0 2 2 2',
  spark:'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2v5m-2.5-2.5h5M19 17v4m-2-2h4',
  open:'M10 5H5a2 2 0 0 0-2 2v12q0 2 2 2h12q2 0 2-2v-5M13 3h8v8m0-8L10 14',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  sound:'M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m-6 0 6-6',
  captions:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM10 10H8a2 2 0 0 0 0 4h2m8-4h-2a2 2 0 0 0 0 4h2',
  camera:'M3 6.5h4.4L9.3 4h5.4l1.9 2.5H21q1 0 1 1V19q0 1-1 1H3q-1 0-1-1V7.5q0-1 1-1ZM16.1 13a4.1 4.1 0 1 1-8.2 0 4.1 4.1 0 1 1 8.2 0',
  recenter:'M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m12-6v4a2 2 0 0 1-2 2h-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  check:'m4 12 5 5L20 6',
  fwd:'M4 5v14l11-7ZM19 5v14', rew:'M20 5v14L9 12ZM5 5v14',
  info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v6m0-10v.2',
  monitor:'M3 4h18v13H3zM12 17v4m-4 0h8'
}

export function icon(name, size = 20) {
  const ns = 'http://www.w3.org/2000/svg'
  const el = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  el.setAttribute('viewBox', '0 0 24 24')
  el.setAttribute('width', size)
  el.setAttribute('height', size)
  el.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', paths[name])
  if (['play','pause','more'].includes(name)) path.setAttribute('fill','currentColor')
  if (name === 'grid') path.setAttribute('stroke-width','1.9')
  el.append(path)
  return el
}
