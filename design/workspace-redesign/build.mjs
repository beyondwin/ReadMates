// node design/workspace-redesign/build.mjs → .tmp/workspace-redesign/index.html
// 글꼴과 그림까지 한 파일에 넣는다. 만든 파일은 외부 요청 없이 열린다.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const out = join(root, '.tmp/workspace-redesign')
const font = join(root, 'front/node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2')

if (!existsSync(font)) {
  console.error('글꼴이 없습니다. 저장소 루트에서 corepack pnpm install --frozen-lockfile을 먼저 실행하세요.')
  process.exit(1)
}

const src = (name) => readFileSync(join(here, 'src', name), 'utf8')
const base64 = (path) => readFileSync(path).toString('base64')
const images = (dir) =>
  existsSync(dir)
    ? Object.fromEntries(
        readdirSync(dir)
          .filter((file) => file.endsWith('.webp'))
          .sort()
          .map((file) => [file.replace('.webp', ''), base64(join(dir, file))]),
      )
    : {}

// 화면 파일은 이름 앞의 번호 순서로 이어 붙인다. 뒤의 파일이 앞의 이름을 쓴다.
const screens = readdirSync(join(here, 'src/screens')).sort()
const style = ['system.css', 'patterns.css', ...screens.filter((f) => f.endsWith('.css')).map((f) => 'screens/' + f), 'board.css']
const script = [
  'lib.js',
  'data.js',
  'patterns.js',
  ...screens.filter((f) => f.endsWith('.js')).map((f) => 'screens/' + f),
  'run.js',
  'board.js',
  'board-parts.js',
]

// 표지와 지금 화면 캡처는 저장소에 두지 않는다. 로컬 폴더에 있을 때만 넣고, 없으면 그린 표지를 쓰고 비교를 숨긴다.
const code = script.map(src).join('\n')
const covers = images(join(out, 'covers'))
const was = Object.fromEntries(
  Object.entries(images(join(out, 'was'))).filter(([name]) => code.includes(`'${name.replace(/-[dm]$/, '')}'`)),
)

const logo = readFileSync(join(root, 'front/public/assets/reader/logo.svg'), 'utf8')
  .replace('color="#c32e16"', 'style="color:var(--logo-mark,#c32e16)"')
  .replace('color="#211d15"', '')
  .replaceAll('\n', '')

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>ReadMates 화면 시안</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<style>@font-face{font-family:Pretendard;src:url(data:font/woff2;base64,${base64(font)}) format("woff2");font-weight:45 920;font-display:block}
${style.map(src).join('\n')}</style></head><body>
<div id="root"></div>
<script>
const ARTD=${JSON.stringify(images(join(here, 'assets/art')))},COVERD=${JSON.stringify(covers)},WASD=${JSON.stringify(was)};
const blob=(s)=>URL.createObjectURL(new Blob([Uint8Array.from(atob(s),(c)=>c.charCodeAt(0))],{type:'image/webp'}));
const lazy=(d)=>new Proxy({},{get:(t,k)=>typeof k==='string'&&d[k]?(t[k]??=blob(d[k])):undefined});
const ART=lazy(ARTD),COVER=lazy(COVERD),WAS=lazy(WASD),MASK=(k)=>'data:image/webp;base64,'+ARTD[k];
${code.replace('__LOGO__', () => JSON.stringify(logo))}
</script></body></html>`

mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'index.html'), html)
console.log('.tmp/workspace-redesign/index.html', (Buffer.byteLength(html) / 1048576).toFixed(1) + 'MB')
