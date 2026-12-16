const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const {crc32} = require('node:zlib')
const inventory = require('./review.json')
const output = path.resolve(__dirname, '../../.tmp/reader-review')
const sizes = [[390, 844], [1360, 880]]
// These public aliases have the same visible destination.
const aliases = [[1, 4], [5, 6], [7, 8], [9, 10], [11, 12]]
const sameSurface = (a, b) => a !== b && aliases.some(group => group.includes(a) && group.includes(b))

function validate(rows) {
  const story = fs.readFileSync(path.join(__dirname, 'src/story.js'), 'utf8')
  const groups = story.slice(story.indexOf('const pagesByGroup'), story.indexOf('const titles'))
  const pages = new Set(Array.from(groups.matchAll(/^    (\w+):/gm), match => match[1]))
  assert.deepEqual(rows.map(r => r.id), Array.from({length: 92}, (_, i) => i + 1), '화면 번호 누락 또는 순서 변경')
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length, '중복 화면')
  for (const r of rows) {
    assert.match(r.key, /^[a-zA-Z0-9-]+$/)
    assert.match(r.path, /^\/(?!\/)[A-Za-z0-9?=&:/-]*$/)
    assert.ok(r.role && r.title && r.state, r.key)
    assert.equal(r.auto, r.id === 86 ? '503' : [91, 92].includes(r.id) ? 'fixture' : 'e2e')
    assert.match(r.design, /^\w+(?:\/\d+)?$/)
    assert.ok(pages.has(r.design.split('/')[0]), r.key + ' 시안 위치 누락')
  }
}

function inspectPng(data, width, height) {
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(data.toString('ascii', 12, 16), 'IHDR')
  assert.equal(data.readUInt32BE(16), width)
  const actual = data.readUInt32BE(20)
  if (height) assert.equal(actual, height)
  assert.ok(actual > 0)
  let pos = 8, pixels = false
  while (pos < data.length) {
    const end = pos + 8 + data.readUInt32BE(pos)
    const type = data.toString('ascii', pos + 4, pos + 8)
    assert.equal(crc32(data.subarray(pos + 4, end)), data.readUInt32BE(end))
    if (type === 'IDAT') pixels = true
    pos = end + 4
    if (type === 'IEND') break
  }
  assert.ok(pixels && pos === data.length && data.toString('ascii', -8 + pos, pos - 4) === 'IEND')
  return {width, height: actual, sha256: createHash('sha256').update(data).digest('hex')}
}

const exampleStages = {
  76: '알림 재처리 대상 확인',
  77: 'AI 작업 지연과 저장 재시도',
  78: '지원 대상 선택 후 권한 발급 검토',
  79: '감사 기록에서 변경 내용 확인',
}
const required = ['design', 'design-full', 'app', 'app-full']
const withExample = [...required, 'example', 'example-full']

function collect(read) {
  const pairs = [], missing = [], seen = new Map()
  for (const row of inventory) {
    for (const [width, height] of sizes) {
      const id = row.id + '-' + width
      const files = {}
      const kinds = exampleStages[row.id] ? withExample : required
      for (const kind of kinds) {
        const name = id + '-' + kind + '.png'
        const bytes = read(name)
        if (!bytes) continue
        files[kind] = {name, ...inspectPng(bytes, width, kind.endsWith('-full') ? null : height)}
      }
      if (Object.keys(files).length !== kinds.length) {
        missing.push(id)
        continue
      }
      if (files.example) {
        for (const suffix of ['', '-full']) {
          assert.notEqual(files['app' + suffix].sha256, files['example' + suffix].sha256,
            id + ' 모의 응답과 로컬 앱 화면 중복 ' + suffix)
        }
      }
      const sameAs = seen.get(files.app.sha256)
      assert.ok(!sameAs || sameSurface(sameAs, row.id), id + ' 앱 첫 화면 중복 · ' + sameAs)
      if (!sameAs) seen.set(files.app.sha256, row.id)
      pairs.push({id, key: row.key, source: row.auto, files, sameAs})
    }
  }
  return {pairs, missing}
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function render({pairs, missing}) {
  function picture(files, kind, title) {
    const image = files[kind]
    const full = files[kind + '-full']
    return `<figure><figcaption>${title} · ${image.width}px</figcaption>
      <a href="${full.name}" target="_blank" rel="noopener" aria-label="${title} 전체 길이 원본 열기">
        <img loading="lazy" alt="${title}" width="${image.width}" height="${image.height}" src="${image.name}"
          data-preview="${image.name}" data-full="${full.name}" data-short="${image.height}" data-tall="${full.height}">
      </a></figure>`
  }
  function pair(files, kind, heading) {
    const title = kind === 'example' ? '앱 · 모의 응답' : heading ? '앱 · 로컬' : '앱'
    return `<div class="pair" data-source="${kind}" style="max-width:${2 * files.app.width + 20}px">
      ${heading ? '<h3>' + escape(heading) + '</h3>' : ''}
      ${picture(files, 'design', 'B 시안')}${picture(files, kind, title)}</div>`
  }
  function section(row) {
    const captures = pairs.filter(p => p.key === row.key)
    const source = exampleStages[row.id] ? '모의 응답과 로컬 앱' :
      row.auto === '503' ? '조회 실패 재현' : row.auto === 'fixture' ? '모의 응답' : '로컬 예시'
    const state = captures.length === sizes.length ? source : '미촬영 ' + (sizes.length - captures.length) + '쌍'
    const label = escape(row.title)
    return `<article id="${row.key}" data-role="${row.role}">
      <header><small>${escape(row.role)} · ${state}</small>
      <h2><a href="#${row.key}">${String(row.id).padStart(2, '0')}</a> ${label}</h2>
      <p>${escape(row.state)} · #${row.design} · ${escape(row.path)}</p></header>
      ${captures.map(({files, sameAs}) => `<div class="frame" data-width="${files.app.width}">
        ${sameAs ? '<p>같은 화면으로 연결되는 ' + sameAs + '번과 첫 화면이 같습니다.</p>' : ''}
        ${files.example ? pair(files, 'example', '모의 응답 · ' + exampleStages[row.id]) : ''}
        ${pair(files, 'app', files.example ? '로컬 앱 · 실제 조회' : '')}</div>`).join('')}
      <a class="back" href="#contents">목차로 ↑</a></article>`
  }
  const index = inventory.map(row => `<a data-role="${row.role}" href="#${row.key}"><b>${String(row.id).padStart(2, '0')}</b> ${escape(row.title)}</a>`).join('')
  const roles = ['전체', ...new Set(inventory.map(row => row.role))]
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>ReadMates · 시안과 앱 비교</title><link rel="icon" href="data:,">
    <style>
    *{box-sizing:border-box}[hidden]{display:none!important}
    body{font:16px/1.55 system-ui,sans-serif;color:#211d15;background:#fff4d8;margin:auto;word-break:keep-all}
    main,.intro,.controls,nav,article header,.frame>p,.back{width:min(100% - 36px,1050px);margin:auto}
    main{width:min(100% - 24px,1600px)}article{padding:30px 0 44px;scroll-margin-top:65px}
    header{border-top:2px solid;padding-top:20px}.intro{padding:36px 0 22px}
    h1,h2{line-height:1.2;letter-spacing:-.05em;margin:10px 0}h1{font-size:clamp(32px,5vw,54px)}h2{font-size:clamp(24px,3vw,36px)}
    p{overflow-wrap:anywhere;margin:8px 0}.intro b{font:bold italic 27px Georgia;color:#b02910}a,b{color:#a42b13}
    a{text-underline-offset:4px}small,figcaption{font-size:14px;font-weight:700}figure{margin:0;min-width:0}
    .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:22px auto}
    .pair h3{grid-column:1/-1;margin:10px 0 -10px;font-size:18px;line-height:1.4}
    .pair[data-source=example] h3{color:#a42b13}
    img{display:block;width:100%;height:auto;outline:1px solid #b9ad8c;margin-top:8px}
    .bar{position:sticky;top:0;z-index:1;background:#fff4d8;border-block:1px solid #988b71}
    .controls,.roles{display:flex;gap:5px;align-items:center;overflow:auto;white-space:nowrap;padding:6px 0}
    button,.controls a,.back{font:inherit;font-size:14px;font-weight:700;color:inherit}
    button{padding:8px 11px;border:0;background:none;border-radius:24px;cursor:pointer}
    button[aria-pressed=true]{background:#211d15;color:#fff4d8}
    .controls a{margin-left:auto}.back{display:block;text-align:right;padding:8px 0}
    nav{scroll-margin-top:68px}.index{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:0 16px}
    .index a{color:inherit;text-decoration:none;padding:8px 0;border-bottom:1px solid #211d1526;font-weight:600;font-size:14px}
    .index b{margin-right:5px;font-variant-numeric:tabular-nums}.index a:hover{text-decoration:underline}
    :focus-visible{outline:2px solid #ad2914;outline-offset:2px}
    @media(max-width:620px){.pair{grid-template-columns:1fr}figure{max-width:100%}.index{grid-template-columns:repeat(2,1fr)}}
    </style>
    <div class="intro"><b>ReadMates</b><h1>시안과 앱 비교</h1>
    <p>전체 ${inventory.length}개 화면 · 촬영 ${pairs.length}쌍 · 미촬영 ${missing.length}쌍 · 모의 응답 추가 비교 ${pairs.filter(p => p.files.example).length}쌍</p>
    <p>아래로 스크롤하며 두 화면을 비교하세요. 이미지를 누르면 전체 길이 원본이 열립니다.
    책과 참여자, 날짜는 검사용 데이터입니다. 촬영 수는 시안과 일치하는 화면 수를 뜻하지 않습니다.</p></div>
    <div class="bar"><div class="controls">
    <button data-size="390">390px</button><button data-size="1360">1360px</button>
    <button id="length" aria-pressed="false">전체 길이</button><a href="#contents">목차 ↑</a></div></div>
    <nav id="contents" aria-label="화면 목차"><div class="roles">${roles.map(role => `<button data-filter="${role}">${role}</button>`).join('')}</div>
    <div class="index">${index}</div></nav><main>${inventory.map(section).join('')}</main>
    <script>
    const all = selector => Array.from(document.querySelectorAll(selector))
    const lengthButton = document.getElementById('length')
    const current = () => document.elementFromPoint(innerWidth/2,Math.min(130,innerHeight/2))?.closest('article')
    function size(width){
      all('[data-size]').forEach(btn => btn.setAttribute('aria-pressed',btn.dataset.size === width))
      all('.frame').forEach(el => el.hidden = el.dataset.width !== width)
    }
    function filter(role){
      all('[data-filter]').forEach(btn => btn.setAttribute('aria-pressed',btn.dataset.filter === role))
      all('[data-role]').forEach(el => el.hidden = role !== '전체' && el.dataset.role !== role)
    }
    function remember(target){
      if(!/^https?:$/.test(location.protocol)) return
      const url = new URL(location.href)
      const width = document.querySelector('[data-size][aria-pressed=true]').dataset.size
      const role = document.querySelector('[data-filter][aria-pressed=true]').dataset.filter
      if(width==='390') url.searchParams.delete('w')
      else url.searchParams.set('w',width)
      if(role==='전체') url.searchParams.delete('filter')
      else url.searchParams.set('filter',role)
      if(lengthButton.getAttribute('aria-pressed')==='true') url.searchParams.set('full','1')
      else url.searchParams.delete('full')
      if(target) url.hash = target.id
      history.replaceState(null,'',url)
    }
    function reveal(){
      const target = document.getElementById(location.hash.slice(1))
      if(target?.hidden){filter('전체');remember(target)}
      target?.scrollIntoView()
    }
    all('[data-size]').forEach(btn => btn.onclick = () => {
      const here = current()
      size(btn.dataset.size)
      remember(here)
      here?.scrollIntoView()
    })
    all('[data-filter]').forEach(btn => btn.onclick = () => {
      filter(btn.dataset.filter)
      remember(document.getElementById('contents'))
    })
    function lengthMode(full){
      lengthButton.setAttribute('aria-pressed',full)
      all('img').forEach(img => {
        img.height = Number(full ? img.dataset.tall : img.dataset.short)
        img.src = full ? img.dataset.full : img.dataset.preview
      })
    }
    lengthButton.onclick = () => {
      const here = current()
      lengthMode(lengthButton.getAttribute('aria-pressed') !== 'true')
      remember(here)
      here?.scrollIntoView()
    }
    function restore(){
      const params = new URLSearchParams(location.search)
      size(params.get('w') === '1360' ? '1360' : '390')
      filter(all('[data-filter]').find(btn=>btn.dataset.filter===params.get('filter'))?.dataset.filter || '전체')
      const full = params.get('full') === '1'
      if(lengthButton.getAttribute('aria-pressed') !== String(full)) lengthMode(full)
      reveal()
    }
    addEventListener('popstate',restore)
    addEventListener('hashchange',reveal)
    restore()
    </script></html>`
}

if (require.main === module) {
  validate(inventory)
  console.log(inventory.length + '개 화면 · 390px 및 1360px')
  if (process.argv.includes('--report')) {
    const report = collect(name => {
      const file = path.join(output, name)
      return fs.existsSync(file) ? fs.readFileSync(file) : null
    })
    fs.mkdirSync(output, {recursive: true})
    fs.writeFileSync(path.join(output, 'index.html'), render(report))
    fs.writeFileSync(path.join(output, 'pairs.json'), JSON.stringify(report, null, 2))
    assert.deepEqual(report.missing, [], '화면 촬영 누락')
    console.log(report.pairs.length + '쌍 · .tmp/reader-review/index.html')
  }
}
module.exports = {inventory, validate, inspectPng, collect, render, sameSurface}
