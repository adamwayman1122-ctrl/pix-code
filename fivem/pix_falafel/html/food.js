// Draws the dish itself. The same picture is used by the customer when ordering and by the cook when assembling.
function renderFood(base, extras, sides, balls) {
  const has = id => extras.includes(id)
  const plate = base === 'plate'
  const top = plate ? 205 : 150            // height of the line the filling sits on
  const half = { half: 78, pita: 112, laffa: 92, plate: 128 }[base] || 112
  const wob = i => Math.sin(i * 12.9898) * 0.5 // fixed pseudo-random, so the picture does not jump on redraw
  const across = (n, i, w) => 200 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * w)
  let g = ''

  if (has('chips')) for (let i = 0; i < 11; i++) {
    const x = across(11, i, half * 0.86), h = 78 + wob(i) * 34
    g += `<rect x="${x - 6}" y="${top - h}" width="12" height="${h + 26}" rx="2" fill="${i % 2 ? '#f2c14b' : '#e8ae35'}" transform="rotate(${wob(i + 3) * 34} ${x} ${top})"/>`
  }
  if (has('cabbage')) for (let i = 0; i < 9; i++) {
    const x = across(9, i, half * 0.84)
    g += `<path d="M${x - 14} ${top - 8} q8 ${-44 + wob(i) * 18} 24 ${-26 + wob(i + 5) * 14}" fill="none" stroke="${i % 2 ? '#8b2f6b' : '#a9508c'}" stroke-width="7" stroke-linecap="round"/>`
  }
  if (has('salad')) for (let i = 0; i < 8; i++) {
    const x = across(8, i, half * 0.88), y = top - 20 + wob(i) * 18
    g += i % 2
      ? `<rect x="${x - 11}" y="${y - 12}" width="22" height="22" rx="4" fill="#d3402b" transform="rotate(${wob(i) * 80} ${x} ${y})"/>`
      : `<circle cx="${x}" cy="${y}" r="14" fill="#5f9e3f"/><circle cx="${x}" cy="${y}" r="10" fill="#cfe3a4"/>`
  }
  if (has('hummus')) g += `<path d="M${200 - half * 0.9} ${top + 14} q${half * 0.4} -78 ${half * 0.9} -44 q${half * 0.6} -34 ${half * 0.9} 44 z" fill="#dcc08a"/>`

  const rows = [Math.ceil(balls / 2), Math.floor(balls / 2)]
  let k = 0
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++, k++) {
      const r = plate ? 22 : 24, x = across(n, i, half * (row ? 0.42 : 0.68)), y = top - 8 - row * 32 + wob(k) * 6
      g += `<g><circle cx="${x}" cy="${y}" r="${r}" fill="#8a4b1c"/><circle cx="${x - 4}" cy="${y - 5}" r="${r * 0.72}" fill="#a9632a"/>`
      for (let d = 0; d < 6; d++) g += `<circle cx="${x + Math.cos(d * 2.4 + k) * r * 0.6}" cy="${y + Math.sin(d * 2.4 + k) * r * 0.6}" r="2.4" fill="${d % 3 ? '#6d3812' : '#7f9a3c'}"/>`
      g += '</g>'
    }
  })
  if (has('pickles')) for (let i = 0; i < 4; i++) {
    const x = across(4, i, half * 0.66), y = top - 24 + wob(i + 9) * 22
    g += `<rect x="${x - 7}" y="${y - 24}" width="14" height="44" rx="7" fill="#7c8f2c" transform="rotate(${wob(i) * 70} ${x} ${y})"/>`
  }
  const drip = (color, shift, w) => {
    let d = `M${200 - half * 0.75} ${top - 34 + shift}`
    for (let i = 1; i <= 6; i++) d += ` q${half * 0.125} ${i % 2 ? 34 : -30} ${half * 0.25} ${wob(i) * 8}`
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  if (has('tahini')) g += drip('#fbf3dc', 0, 12)
  if (has('amba')) g += drip('#e59a12', 16, 8)
  if (has('harif')) g += drip('#b3200f', -14, 6)

  const spots = pts => pts.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#b9793a" opacity=".55"/>`).join('')
  let back = '', front = ''
  if (base === 'plate') {
    back = `<ellipse cx="200" cy="232" rx="186" ry="58" fill="#c9d3cf"/><ellipse cx="200" cy="224" rx="186" ry="58" fill="#f4f7f3"/><ellipse cx="200" cy="224" rx="146" ry="40" fill="#e2e9e3"/>`
  } else if (base === 'laffa') {
    back = `<ellipse cx="200" cy="150" rx="104" ry="24" fill="#c99656"/>`
    front = `<path d="M96 150 Q200 188 304 150 L246 336 Q200 356 154 336 Z" fill="#e7bf82"/><path d="M304 150 L246 336 Q232 344 214 346 Q256 250 250 168 Z" fill="#d3a262"/>${spots([[150, 214, 12], [186, 262, 15], [172, 312, 9], [222, 208, 10]])}<path d="M136 278 L264 278 L246 336 Q200 356 154 336 Z" fill="#f7f1e4"/><path d="M141 294 L259 294" stroke="#2f6b3a" stroke-width="6"/>`
  } else {
    const w = base === 'half' ? 92 : 128, h = base === 'half' ? 128 : 158
    back = `<ellipse cx="200" cy="150" rx="${w}" ry="24" fill="#c99656"/>`
    front = `<path d="M${200 - w} 150 Q200 188 ${200 + w} 150 Q${200 + w} ${150 + h} 200 ${150 + h} Q${200 - w} ${150 + h} ${200 - w} 150 Z" fill="#e7bf82"/><path d="M${200 + w} 150 Q${200 + w} ${150 + h} 200 ${150 + h} Q${200 + w * 0.7} ${120 + h} ${200 + w * 0.78} 163 Z" fill="#d3a262"/>${spots([[200 - w * 0.45, 210, 15], [205, 236, 11], [200 + w * 0.35, 200, 10], [200 - w * 0.12, 146 + h * 0.8, 9]])}`
  }
  let extra = ''
  if (sides.includes('sidechips')) {
    for (let i = 0; i < 6; i++) extra += `<rect x="${14 + i * 11}" y="${262 - wob(i) * 22}" width="9" height="60" fill="${i % 2 ? '#f2c14b' : '#e8ae35'}"/>`
    extra += '<path d="M8 292 h72 l-8 58 h-56 z" fill="#c8361d"/><path d="M12 316 h64" stroke="#fbf3dc" stroke-width="6"/>'
  }
  if (sides.includes('drink')) extra += '<path d="M362 232 l10 -34" stroke="#c8361d" stroke-width="6" stroke-linecap="round"/><path d="M322 236 h68 l-9 114 h-50 z" fill="#2f6b3a"/><path d="M318 230 h76 v12 h-76 z" fill="#fbf3dc"/><circle cx="356" cy="296" r="15" fill="#f2c14b"/>'
  return `<svg viewBox="0 0 400 360" aria-hidden="true">${back}${g}${front}${extra}</svg>`
}
