const {test} = require('node:test')
const assert = require('node:assert/strict')
const {inventory, validate, inspectPng, collect} = require('./review.cjs')

test('번호와 역할, B 위치가 모두 있는 92개 화면', () => {
  validate(inventory)
  assert.equal(inventory.length, 92)
  assert.throws(() => validate(inventory.slice(1)))
  for (const patch of [{id: 2}, {key: inventory[1].key}, {role: ''}, {design: 'notAPage'}, {path: ''}]) {
    assert.throws(() => validate([{...inventory[0], ...patch}, ...inventory.slice(1)]))
  }
})

test('시안과 앱을 모두 촬영해야 한 쌍으로 센다', () => {
  const missing = collect(() => null)
  assert.equal(missing.pairs.length, 0)
  assert.equal(missing.missing.length, inventory.filter(row => row.auto).length * 2)
  assert.throws(() => collect(() => Buffer.from('truncated')))
})

test('잘린 PNG, 잘못된 폭, 변형된 픽셀 자료를 거부한다', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  assert.equal(inspectPng(png, 1, 1).height, 1)
  assert.throws(() => inspectPng(png.subarray(0, -1), 1, 1))
  assert.throws(() => inspectPng(png, 390, 1))
  png[42] ^= 1
  assert.throws(() => inspectPng(png, 1, 1))
})

test('공개·권한 제한·운영을 포함한 92개 화면의 두 폭 모두 촬영한다', () => {
  assert.equal(collect(() => null).missing.length, 184)
  const omitted = inventory.map(row => row.id === 13 ? {...row, auto: undefined} : row)
  assert.throws(() => validate(omitted))
})

test('주소만 다른 동일 화면은 명시하고 다른 역할의 중복 이미지는 차단한다', () => {
  const {sameSurface} = require('./review.cjs')
  assert.ok(sameSurface(7, 8))
  assert.equal(sameSurface(28, 31), false)
  assert.equal(sameSurface(32, 68), false)
  assert.equal(sameSurface(61, 62), false)
  assert.equal(sameSurface(22, 39), false)
  assert.equal(sameSurface(87, 88), false)
  assert.equal(sameSurface(89, 90), false)
})

test('검수본은 선택 없이 전체를 나열하고 두 너비와 전체 길이를 제공한다', () => {
  const {render} = require('./review.cjs')
  const html = render(collect(() => null))
  assert.equal(html.match(/<article id=/g).length, 92)
  assert.match(html, /href="#guest-current"/)
  assert.match(html, /href="#member-home"/)
  for (const key of ['poll', 'suggest', 'growth', 'write', 'insight', 'consent']) assert.ok(html.includes('href="#' + key + '"'))
  assert.match(html, /전체 길이/)
  assert.match(html, /미촬영/)
  assert.doesNotMatch(html, /<select/)
})

// Small monochrome PNGs keep this check independent of the local screenshot folder.
function captures() {
  const {crc32, deflateSync} = require('node:zlib')
  function chunk(type, data = Buffer.alloc(0)) {
    const bytes = Buffer.alloc(data.length + 12)
    bytes.writeUInt32BE(data.length)
    bytes.write(type, 4)
    data.copy(bytes, 8)
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
    return bytes
  }
  const cache = new Map()
  return name => {
    const [, id, width, kind, full] = /^(\d+)-(390|1360)-(design|app|example)(-full)?\.png$/.exec(name)
    if (kind === 'example' && ![76, 77, 78, 79].includes(Number(id))) return null
    const height = (width === '390' ? 844 : 880) + (full ? 120 : 0)
    const key = [width, height, kind === 'design' ? 'design' : id + kind].join('-')
    if (!cache.has(key)) {
      const header = Buffer.alloc(13)
      header.writeUInt32BE(Number(width))
      header.writeUInt32BE(height, 4)
      header[8] = 1
      const pixels = Buffer.alloc((1 + Math.ceil(Number(width) / 8)) * height)
      pixels[1] = kind === 'design' ? 0 : Number(id) + (kind === 'example' ? 100 : 0)
      cache.set(key, Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
        chunk('IDAT', deflateSync(pixels)), chunk('IEND'),
      ]))
    }
    return cache.get(key)
  }
}

test('운영 화면의 두 상태를 같은 번호에 묶어 모의 응답을 먼저 보여 준다', () => {
  const {render} = require('./review.cjs')
  const report = collect(captures())
  assert.deepEqual(report.missing, [])
  assert.equal(new Set(report.pairs.map(row => row.id)).size, 184)
  assert.equal(report.pairs.filter(row => row.files.example).length, 8)
  const html = render(report)
  assert.match(html, /모의 응답 추가 비교 8쌍/)
  assert.equal(html.match(/<article id=/g).length, 92)
  const stages = ['알림 재처리 대상 확인', 'AI 작업 지연과 저장 재시도', '지원 대상 선택 후 권한 발급 검토', '감사 기록에서 변경 내용 확인']
  for (const row of inventory.slice(75, 79)) {
    const section = html.split('<article id="' + row.key + '"')[1].split('</article>')[0]
    for (const width of [390, 1360]) {
      const id = row.id + '-' + width
      const frame = section.split('data-width="' + width + '"')[1].split('class="frame"')[0]
      assert.equal(frame.split('src="' + id + '-design.png"').length - 1, 2)
      assert.ok(frame.includes('모의 응답 · ' + stages[row.id - 76]))
      assert.match(frame, /로컬 앱 · 실제 조회/)
      assert.ok(frame.indexOf('data-source="example"') < frame.indexOf('data-source="app"'))
      for (const kind of ['example', 'app']) {
        const prefix = id + '-' + kind
        assert.ok(frame.includes('data-preview="' + prefix + '.png" data-full="' + prefix + '-full.png"'))
      }
    }
  }
})

test('시안, 기본 앱, 모의 응답 중 한 장이라도 누락되거나 같은 앱 화면을 복제한 경우를 구분한다', () => {
  const {render} = require('./review.cjs')
  const read = captures()
  const partial = collect(name => ['76-390-example-full.png', '77-1360-app.png', '78-390-design.png'].includes(name) ? null : read(name))
  assert.deepEqual(partial.missing, ['76-390', '77-1360', '78-390'])
  assert.equal(partial.pairs.length, 181)
  const html = render(partial)
  assert.match(html, /미촬영 3쌍/)
  assert.match(html, /모의 응답 추가 비교 5쌍/)
  assert.doesNotMatch(html, /src="77-1360-example.png"/)
  for (const suffix of ['', '-full']) {
    assert.throws(() => collect(name => name === '76-390-example' + suffix + '.png'
      ? read('76-390-app' + suffix + '.png') : read(name)), /76-390.*모의 응답/)
  }
  assert.throws(() => collect(name => name === '76-390-example.png' ? read('76-1360-example.png') : read(name)))
})
