// node design/workspace-redesign/verify.mjs [화면 이름 앞부분]
// 시안의 모든 화면과 상태를 다섯 폭에서 열고, 누를 수 있는 것을 하나씩 눌러 본다. build.mjs를 먼저 실행한다.
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const file = join(root, '.tmp/workspace-redesign/index.html')
const only = process.argv[2] ?? ''
const widths = [1360, 880, 650, 390, 320]

if (!existsSync(file)) {
  console.error('시안이 없습니다. node design/workspace-redesign/build.mjs를 먼저 실행하세요.')
  process.exit(1)
}

/* 브라우저 안에서 돈다. SCREENS, ACTS, LAYER, mount 같은 시안의 전역 이름을 그대로 쓴다. */
function install() {
  const BUILT_IN = ['layer', 'close', 'toast', 'account', 'noop']
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'
  }
  const rgba = (c) => {
    const n = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]
    const unit = c.startsWith('color(') ? 255 : 1
    return [n[0] * unit, n[1] * unit, n[2] * unit, n[3] ?? 1]
  }
  const over = (top, under) => [0, 1, 2].map((k) => top[k] * top[3] + under[k] * (1 - top[3])).concat(1)
  const light = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (e, stop) => {
    const layers = []
    let opacity = 1
    for (let x = e; x; x = x === stop ? null : x.parentElement) {
      opacity *= +getComputedStyle(x).opacity
      layers.push(rgba(getComputedStyle(x).backgroundColor))
      if (layers.at(-1)[3] >= 1) break
    }
    const back = layers.reverse().reduce((under, top) => over(top, under), [255, 244, 216, 1])
    const ink = rgba(getComputedStyle(e).color)
    const [a, b] = [light(over([...ink.slice(0, 3), ink[3] * opacity], back)), light(back)]
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }
  const nameOf = (e) =>
    (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.closest('label')?.textContent || '').trim()

  const look = (el, put) => {
    if (el.scrollWidth > el.clientWidth + 1) put('넘침', `${el.scrollWidth - el.clientWidth}px`)
    if (el.querySelectorAll('h1').length !== 1) put('제목', `h1이 ${el.querySelectorAll('h1').length}개`)
    const red = [...el.querySelectorAll('.btn.red')].filter((e) => visible(e) && !e.closest('[role=dialog]'))
    if (red.length > 1) put('주홍 단추', red.map(nameOf).join(', '))

    const seen = new Set()
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node; (node = texts.nextNode()); ) {
      const e = node.parentElement
      const text = node.data.trim().slice(0, 24)
      if (!text || !visible(e) || e.closest('.sr, .cover, svg')) continue
      const { color, fontSize, fontWeight } = getComputedStyle(e)
      const size = parseFloat(fontSize)
      if (size < 14 && !e.closest('.stamp, .bell')) put('작은 글자', `${size}px ${text}`)
      const key = [e.tagName, e.className, color, size].join()
      if (seen.has(key) || e.closest('[disabled], .asleep')) continue
      seen.add(key)
      const large = size >= 24 || (size >= 18.6 && fontWeight >= 700)
      if (contrast(e, el) < (large ? 3 : 4.5)) put('대비', `${contrast(e, el).toFixed(2)} ${text}`)
    }

    for (const e of el.querySelectorAll('button, [data-go], [data-act], input, textarea, [role=radio], summary')) {
      if (!visible(e) || e.disabled || e.closest('[inert]')) continue
      if (!nameOf(e)) put('이름 없음', e.outerHTML.slice(0, 80))
      const { height } = e.getBoundingClientRect()
      if (height < 43.5 && !e.closest('p')) put('누름 영역', `${Math.round(height)}px ${nameOf(e).slice(0, 20)}`)
    }
  }

  window.check = (id, time, kv) => {
    const found = []
    const open = () => {
      LIVE.clear()
      const page = document.querySelector('#root')
      page.className = 'bare'
      page.replaceChildren()
      return mount(page, id, setKV(Object.assign(fresh(), { time }), kv)).el
    }
    let el = open()
    look(el, (kind, text) => found.push([kind, text]))

    // 창이 열린 상태에서는 창 안의 것만 누를 수 있다
    const top = el.querySelector('[role=dialog]') ?? el
    const targets = [...top.querySelectorAll('[data-go], [data-act]')].filter((e) => !e.disabled && !e.closest('[inert]'))
    const keys = new Map(targets.map(({ dataset: { go, act, v } }) => [[go, act, v].join(), { go, act, v }]))
    for (const { go, act, v } of keys.values()) {
      const put = (kind, text) => found.push([kind, `${act ?? go}${v ? '/' + v : ''} ${text}`])
      if (go && !go.startsWith('host-step') && go !== '@home' && !SCREENS[fallback(go)]) put('없는 화면', '')
      if (!act) continue
      if (!BUILT_IN.includes(act) && !ACTS[act]) put('없는 동작', '')
      if (act === 'layer' && !LAYER[v.split('+')[0]]) put('없는 창', '')
      if (act === 'close') continue

      el = open()
      const hit = [...el.querySelectorAll('[data-act]')].find(
        ({ dataset: d }) => d.go === go && d.act === act && d.v === v,
      )
      if (!hit) continue
      const before = el.innerHTML
      const field = hit.matches('input, textarea')
      hit.focus({ preventScroll: true })
      if (field) {
        hit.value = '바꾼 글'
        hit.dispatchEvent(new Event('input', { bubbles: true }))
      } else hit.click()
      // 이미 고른 것을 다시 누르거나, 오류가 난 자리에서 그대로 다시 누르면 화면이 같아도 된다
      const still = '[aria-pressed=true], [aria-selected=true], [aria-checked=true]'
      if (el.innerHTML === before && !field && !hit.matches(still) && !el.querySelector('.alert, [aria-invalid=true]'))
        put('눌러도 그대로', nameOf(hit).slice(0, 20))
      look(el, put)

      const dialog = el.querySelector('[role=dialog]')
      if (!dialog) continue
      if (!dialog.contains(document.activeElement)) put('초점', '창이 열려도 초점이 밖에 있음')
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      if (el.querySelector('[role=dialog]')) put('Esc', '창이 닫히지 않음')
    }
    return found
  }
}

const { chromium } = createRequire(join(root, 'front/package.json'))('@playwright/test')
const browser = await chromium.launch()
const problems = new Map()
const add = (kind, text) => problems.set(`${kind}: ${text}`, (problems.get(`${kind}: ${text}`) ?? 0) + 1)
const openPage = async (at) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.on('pageerror', (e) => add('오류', `${at.now} ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && add('오류', `${at.now} ${m.text()}`))
  page.on('request', (r) => /^(file|blob|data):/.test(r.url()) || add('외부 요청', r.url()))
  await page.goto(pathToFileURL(file).href + '#bare/h-home/prep')
  await page.evaluate(install)
  return page
}

try {
  const first = await openPage({ now: '' })
  const states = await first.evaluate(
    (only) =>
      ORDER.filter((id) => !SCREENS[id].hidden && id.startsWith(only)).flatMap((id) =>
        statesOf(SCREENS[id]).map(([label, time, kv]) => ({ id, label, time, kv: kv ?? '' })),
      ),
    only,
  )
  await first.close()
  const jobs = widths.flatMap((width) => states.map((s) => ({ ...s, width })))
  const total = jobs.length
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      const at = { now: '' }
      const page = await openPage(at)
      for (let job; (job = jobs.shift()); ) {
        const { id, label, time, kv, width } = job
        at.now = `${id} [${label}] ${width}px`
        await page.setViewportSize({ width, height: width > 760 ? 900 : 844 })
        const found = await page.evaluate(([id, time, kv]) => check(id, time, kv), [id, time, kv])
        for (const [kind, text] of found) add(kind, `${at.now} ${text}`)
      }
    }),
  )
  console.log(`화면 ${new Set(states.map((s) => s.id)).size}개, 상태 ${states.length}개, 폭 ${widths.join('·')}px`)
  console.log(`열어 본 횟수 ${total}, 문제 ${problems.size}`)
  for (const [text, count] of problems) console.log(`- ${text}${count > 1 ? ` (${count}번)` : ''}`)
  process.exitCode = problems.size || !states.length ? 1 : 0
} finally {
  await browser.close()
}
