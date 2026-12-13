const { chromium } = require(
  require.resolve('playwright', {
    paths: [require.resolve('../../front/node_modules/@playwright/test')],
  }),
)
const { pathToFileURL } = require('node:url')
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const dir = path.resolve(__dirname, '../../.tmp/reader-check')
fs.mkdirSync(dir, { recursive: true })
const url = pathToFileURL(dir + '/../next-reader/index.html').href
;(async () => {
  const b = await chromium.launch()
  const failures = []
  try {
    await Promise.all(
      [
        [320, 640],
        [390, 844],
        [430, 932],
        [650, 940],
        [768, 1024],
        [900, 740],
        [1024, 768],
        [1360, 880],
        [1440, 900],
      ].map(async ([width, height]) => {
        const p = await b.newPage({
          viewport: { width, height },
          reducedMotion: 'reduce',
          offline: true,
        })
        await p.goto(url)
        await p.evaluate(() => document.fonts.ready)
        const rows = await p.evaluate(async () => {
          function measureControls(root) {
            if (!root.querySelector('.write')) return []
            const out = []
            const rect = (el) => el.getBoundingClientRect()
            const visible = (el) => el.offsetWidth && el.offsetHeight
            const all = [...root.querySelectorAll('*')].filter(visible)
            const borders = []
            for (const el of all) {
              const s = getComputedStyle(el),
                r = rect(el)
              if (r.width < 100 || s.position === 'fixed') continue
              for (const edge of ['Top', 'Bottom']) {
                const n = parseFloat(s['border' + edge + 'Width'])
                if (n > 0 && s['border' + edge + 'Color'] !== 'rgba(0, 0, 0, 0)')
                  borders.push({
                    el,
                    r,
                    top: edge === 'Top' ? r.top : r.bottom - n,
                    bottom: edge === 'Top' ? r.top + n : r.bottom,
                  })
              }
            }
            for (const button of all.filter((el) => el.matches('.write'))) {
              const b = rect(button)
              const id = button.textContent.trim().slice(0, 20)
              for (const { el, r, top, bottom } of borders) {
                if (el === button || button.contains(el) || r.right <= b.left || r.left >= b.right)
                  continue
                const gap = Math.round(Math.max(top - b.bottom, b.top - bottom))
                if (gap < 16) out.push([id, el.className || el.tagName, gap])
              }
            }
            return out
          }
          const coords = (el) => {
            if (!el) return null
            const r = el.getBoundingClientRect(),
              s = getComputedStyle(el)
            return [r.x, r.y, r.height, parseFloat(s.fontSize), parseFloat(s.lineHeight)].map(Math.round)
          }
          const rows = {}
          for (const id of [
            ...Object.keys(titles),
            ...Object.keys(nightViews)
              .filter((k) => k !== 'night')
              .map((k) => 'night/' + k),
          ]) {
            location.hash = id
            load()
            await Promise.all([...document.images].map((i) => i.decode()))
            const first = $('main> :nth-child(2)')
            rows[id] = {
              kind: first.className,
              spacing: measureControls(main),
              primary: coords($('.gathering .between .write')),
              passages: coords($('.passageTools')),

              title: coords($('h1')),
              section: coords($('.sub h2')),
              sectionTitle: coords($('.chapterBody h1')),
              body: coords(first),
              tab: coords($('.switchTalk')),
              row: coords($('.row')),
              top: coords($('header')),
              nav: coords($('.memberTabs')),
              note: coords($('.heading>p')),
              art: coords($('.quiet>.portrait')),
              lineup: coords($('.lineup')),
              who: coords($('.who')),
              date: coords($('.datebox')),
            }
            if (id === 'document') {
              const original = state
              state = { ...original, preview: '검토할 예시' }
              for (const phase of ['edit', 'shared']) {
                if (phase === 'shared') state.report = state.preview
                render()
                rows[id + '-' + phase] = { spacing: measureControls(main) }
              }
              state = original
            }
            if (id === 'jobs') {
              for (const role of ['OPERATOR', 'SUPPORT', 'OWNER']) {
                location.hash = 'jobs/' + { OWNER: 1, OPERATOR: 2, SUPPORT: 3 }[role]
                load()
                rows[id + '-' + role] = {
                  ...rows[id],
                  section: coords($('.sub h2')),
              sectionTitle: coords($('.chapterBody h1')),
                  title: coords($('h1')),
                  role: coords($('.opsRole')),
                }
              }
            }
            if (id === 'home' || id === 'night') {
              for (let i = 0; i < questions().length; i++) {
                pick(i)
                rows[id + '-' + i] = {
                  who: coords($('.who')),
                  lineup: coords($('.lineup')),
                  footer: coords($('footer')),
                }
              }
              pick(2)
            }
          }
          return rows
        })
        fs.writeFileSync(dir + '/layout' + width + '.json', JSON.stringify(rows, null, 2))
        for (const [id, row] of Object.entries(rows)) {
          if (row.spacing?.length) failures.push([width, id, ...row.spacing])
        }
        if ([390, 430].includes(width)) {
          for (const id of ['current', 'night/current']) {
            const { primary, passages, nav: tabs } = rows[id]
            assert(
              passages && passages[1] + passages[2] + 8 <= tabs[1],
              id + ' passage controls below tab bar at ' + width,
            )
            assert(
              primary && primary[1] + primary[2] + 16 <= tabs[1],
              id + ' primary action below tab bar at ' + width,
            )
          }
        }
        function equal(group, selector, indices = [0, 1, 3, 4]) {
          const keys = group.split(' ')
          const base = rows[keys[0]][selector]
          for (const key of keys.slice(1)) {
            const current = rows[key]?.[selector]
            if (!current || !base || indices.some((i) => Math.abs(current[i] - base[i]) > 1))
              failures.push([width, keys[0], key, selector, base, current])
          }
        }
        equal('home lines night night/lines', 'tab', [0, 1, 2])
        equal('jobs-OWNER jobs-OPERATOR jobs-SUPPORT', 'role', [1, 2])
        const questions = Object.keys(rows).filter((k) => /^(home|night)-\d+$/.test(k))
        assert(questions.length >= 12)
        for (const field of ['who', 'lineup', 'footer']) equal(questions.join(' '), field, [1])
        equal('home night', 'lineup', [1])
        equal('home night', 'who', [1])
        equal('current night/current', 'date', [0, 1])
        equal('switcher records guide year', 'title')
        equal('wave forest', 'title')
        equal('detail record', 'title')
        equal('feedback print', 'title')
        equal('roadmap parity adminPlan journeys auditPlan designSpec implementation', 'sectionTitle')
        if (width <= 880) equal('sessions host board', 'title')
        equal('home lines night night/lines', 'title', [0, 1, 2, 3, 4])
        equal('guest viewer', 'title')
        equal('write timeout night/write', 'title')
        equal('home current me archive night night/me night/archive', 'nav')
        for (const cls of ['narrow', 'ledger', 'quiet']) {
          const list = Object.keys(rows).filter((k) => rows[k].kind === cls)
          equal(list.join(' '), 'title')
          if (cls !== 'quiet') equal(list.filter((k) => rows[k].section).join(' '), 'section', [1, 3, 4])
        }
        await p.close()
      }),
    )
  } finally {
    await b.close()
  }
  console.log('Layout checks:', failures.length, 'differences')
  if (failures.length)
    console.log(failures.filter((x) => x[0] === 390 || x[0] === 1360).slice(0, 18), failures.slice(0, 4))
  assert.equal(failures.length, 0)
})()
