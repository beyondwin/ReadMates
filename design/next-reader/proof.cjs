const { chromium } = require(
  require.resolve('playwright', {
    paths: [require.resolve('../../front/node_modules/@playwright/test')],
  }),
)
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const dir = path.resolve(__dirname, '../../.tmp/reader-check')
fs.mkdirSync(dir, { recursive: true }),
  url = process.env.REVIEW_URL || require('node:url').pathToFileURL(dir + '/../next-reader/index.html').href
const pnpm = path.resolve(__dirname, '../../node_modules/.pnpm')
const axe = path.join(
  pnpm,
  fs.readdirSync(pnpm).find((n) => n.startsWith('axe-core@')),
  'node_modules/axe-core/axe.min.js',
)
const dims = [
  [390, 844],
  [1360, 880],
  [320, 640],
  [430, 932],
  [650, 940],
  [768, 1024],
  [900, 740],
  [1024, 768],
  [1440, 900],
]
;(async () => {
  const b = await chromium.launch(),
    errors = []
  try {
    await Promise.all(
      dims.slice(0, process.argv[2] ? dims.length : 2).map(async ([width, height]) => {
        const p = await b.newPage({
          viewport: { width, height },
          offline: url.startsWith('file:'),
          reducedMotion: 'reduce',
          hasTouch: true,
        })
        p.on('pageerror', (e) => errors.push(e.message))
        p.setDefaultTimeout(3000)
        await new Promise((resolve) =>
          setTimeout(resolve, 150 * dims.findIndex((pair) => pair[0] === width)),
        )
        await p.goto(url)
        await p.evaluate(() => document.fonts.ready)
        const ids = await p.evaluate(() => Object.keys(titles))
        const nightly = await p.evaluate(() =>
          Object.keys(nightViews)
            .filter((k) => k !== 'night')
            .map((k) => 'night/' + k),
        )
        const scan = !!process.env.AXE && [390, 1360].includes(width)
        if (scan) await p.addScriptTag({ path: axe })
        for (const id of [...ids, ...nightly]) {
          await p.evaluate((id) => {
            location.hash = id
          }, id)
          await p.waitForFunction(
            (id) =>
              page === id.split('/').at(-1) && night === (id === 'night' || id.startsWith('night/')),
            id,
          )
          await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
          const problems = await p.evaluate(() => {
            const bad = [
              ...document.querySelectorAll('main,a,button,h1,h2,nav,.words,.row,.questionRow'),
            ]
              .filter(
                (el) =>
                  !el.matches('main.table,nav a,.miniShelf a,.lineup button') &&
                  el.clientWidth &&
                  el.scrollWidth > el.clientWidth + 3,
              )
              .map((el) => el.tagName + '.' + el.className)
            const nav = document.querySelector('nav')?.getBoundingClientRect()
            if (
              nav?.width &&
              nav.top < document.querySelector('header').getBoundingClientRect().bottom &&
              (nav.left < document.querySelector('.brand').getBoundingClientRect().right ||
                nav.right > document.querySelector('.tools').getBoundingClientRect().left)
            )
              bad.push('nav')
            for (const pane of document.querySelectorAll('.rack button[aria-pressed=false] .spine')) {
              const [num, label, mark] = [...pane.children].map((c) => c.getBoundingClientRect())
              if (label.top < num.bottom + 2 || label.bottom > mark.top - 2) bad.push('spine spacing')
            }
            if (document.documentElement.scrollWidth > innerWidth) bad.push('overflow')
            return bad
          })
          if (['home', 'login'].includes(id) && [390, 1360].includes(width)) {
            const variant = id === 'home' ? 'prep' : 'apply'
            if (id === 'home') await p.tap('.prepButton')
            else await p.evaluate(() => (location.hash = 'login/2'))
            await p.waitForSelector(
              id === 'home' ? 'dialog.prepSheet[open]' : '.quiet [href="#pending"]',
            )
            if (scan) {
              const violations = await p.evaluate(async () =>
                (
                  await axe.run({
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                  })
                ).violations.map((v) => v.id),
              )
              if (violations.length) errors.push([width, variant, violations])
            }
            await p.screenshot({ path: dir + '/' + variant + width + '.png', fullPage: id !== 'home' })
            if (id === 'home') await p.tap('dialog [data-act="close"]')
            else await p.evaluate((id) => (location.hash = id), id)
            await p.waitForFunction(() => number === 1 && !dialog.open)
          }
          if (id === 'feedback' && [390, 1360].includes(width)) {
            await p.click('[data-act="group"]')
            await p.click('details.evidence summary')
            await p.screenshot({ path: dir + '/group' + width + '.png', fullPage: true })
            await p.click('[data-act="reader:6"]')
            await p.evaluate(() => scrollTo(0, 0))
          }
          if (id === 'jobs' && [390, 1360].includes(width)) {
            for (const [role, view] of [
              ['OPERATOR', 'operator'],
              ['SUPPORT', 'readonly'],
              ['OWNER', ''],
            ]) {
              await p.evaluate(
                (hash) => (location.hash = hash),
                'jobs/' + { OWNER: 1, OPERATOR: 2, SUPPORT: 3 }[role],
              )
              await p.waitForFunction((role) => ops.role === role, role)
              if (view) await p.screenshot({ path: dir + '/' + view + width + '.png', fullPage: true })
            }
          }
          if (problems.length) errors.push([width, id, problems])
          if (scan) {
            const v = await p.evaluate(async () => {
              const a = await axe.run({
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })
              return a.violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target).slice(0, 3))
            })
            if (v.length) errors.push([width, id, v])
          }
          if ([390, 1360].includes(width) && ['home', 'support', 'club'].includes(id)) {
            const [action, filename] = {
              home: ['switch', 'quick'],
              support: ['ops:grant', 'grant'],
              club: ['ops:suspend', 'suspend'],
            }[id]
            await p.locator('[data-act="' + action + '"]').click()
            await p.screenshot({ path: dir + '/' + filename + width + '.png' })
            if (scan) {
              const result = await p.evaluate(async () =>
                (
                  await axe.run({
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                  })
                ).violations.map((v) => v.id),
              )
              if (result.length) errors.push([width, filename, result])
            }
            await p.keyboard.press('Escape')
            await p.evaluate(() => scrollTo(0, 0))
          }
          await p.mouse.move(1, 1)
          await p.evaluate(() => document.querySelector('main').focus({ preventScroll: true }))
          if ([390, 1360].includes(width) || ['home', 'many'].includes(id))
            await p.screenshot({
              path: dir + '/' + id.replace('/', '-') + width + '.png',
              fullPage: width > 880 || !(await p.locator('.memberTabs').count()),
            })
        }
        console.log(width, ids.length, 'screens', nightly.length, 'night club routes')
        await p.close()
      }),
    )
  } finally {
    await b.close()
  }
  if (errors.length) console.log(JSON.stringify(errors))
  assert.equal(errors.length, 0)
})()
