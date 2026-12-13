const fs = require('node:fs')
process.chdir(__dirname)
const out = '../../.tmp/next-reader',
  cache = '../../.tmp/illustrations'
fs.mkdirSync(out, { recursive: true })
const read = (p) => fs.readFileSync(p, 'utf8')
const data = (p, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(p).toString('base64')
const books = JSON.parse(read('covers.json'))
for (const b of books) {
  const file = cache + '/' + b.file
  // Local review covers are optional. A clean checkout needs no external network.
  const title = b.title.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  const jacket = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600"><rect width="400" height="600" fill="#f4e8c9"/><path d="M24 0v600M58 86H355M58 507H355" stroke="#211d15" stroke-width="3"/><path d="M90 344Q160 315 207 355Q260 315 325 345L320 430Q250 409 207 450Q160 410 94 429Z" fill="#c32e16"/><text x="58" y="166" font-size="28" textLength="285" lengthAdjust="spacingAndGlyphs">${title}</text><text x="58" y="554" font-size="21">ReadMates</text></svg>`
  b.cover = fs.existsSync(file) ? data(file, 'image/jpeg') : 'data:image/svg+xml;base64,' + Buffer.from(jacket).toString('base64')
}
const documents = require('./documents.cjs')
const { ink } = require('../system/src/components/reader-ink.ts')
const { READER_PORTRAITS } = require('../../front/shared/ui/book-club-avatar.ts')
const illustrations = {
  'readers.webp': '../system/src/styles/readers.webp',
  'evening.webp': 'assets/evening.webp',
}
const css = ['table', 'style', 'edition', 'spaces', 'rhythm', 'journey', 'renewal']
  .map((k) => read('src/' + k + '.css'))
  .join('\n')
  .replaceAll(
    /@(readers.webp|evening.webp|online.webp|ensemble.webp|club.webp|letters.webp|pretendard)/g,
    (_, n) =>
      n === 'pretendard'
        ? data(
            '../../front/node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2',
            'font/woff2',
          )
        : data(illustrations[n] ?? '../../front/public/assets/reader/' + n, 'image/webp'),
  )
const script = ['story', 'graphics', 'screens', 'reading', 'letters', 'spaces', 'desk', 'renewal', 'events']
  .map((k) => read('src/' + k + '.js'))
  .join('\n')
const html =
  '<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#fff4d8"><link rel="icon" href="data:,"><title>ReadMates · 다음 사람</title><style>' +
  css +
  '</style><body><div id="reviewBar" role="region" aria-label="시안 탐색"></div><main tabindex="-1"></main><dialog aria-labelledby="caption"></dialog><div id="toast" role="status"></div><script>const books=' +
  JSON.stringify(books) +
  ',readerPortraits=' + JSON.stringify(READER_PORTRAITS.map(({ cell, label }) => ({ cell, label }))) +
  ',ink=' + JSON.stringify(ink) +
  ',manual=' + JSON.stringify(documents).replaceAll('<', '\\u003c') +
  ',wordmark=' +
  JSON.stringify(read('assets/b.svg')) +
  ';\n' +
  script +
  '</script></body></html>'
fs.writeFileSync(out + '/index.html', html)
console.log('ReadMates ·', out + '/index.html', Math.round(Buffer.byteLength(html) / 1024), 'KB')
