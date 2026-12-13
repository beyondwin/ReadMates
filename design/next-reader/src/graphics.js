const svg = (content, view = '0 0 24 24') =>
  `<svg viewBox="${view}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`
function icon(n) {
  return svg(
    '<path d="' +
      ink[n === 'previous' || n === 'external' ? 'next' : n] +
      '" stroke="none" fill="currentColor" fill-rule="evenodd" ' +
      (n === 'previous' ? 'transform="translate(24) scale(-1 1)"' : n === 'external' ? 'transform="rotate(-45 12 12)"' : '') +
      '/>',
  )
}
const brush = svg(
  '<path d="M1 9Q36 0 130 5Q168 6 195 12Q113 6 15 12L38 8Z" fill="currentColor" stroke="none"/>',
  '0 0 196 16',
).replace('<svg', '<svg preserveAspectRatio="none"')
const rays = svg(
  '<path d="M7 32L0 24L9 28ZM15 23L6 4L11 6ZM23 19L22 0L26 2Z" fill="currentColor" stroke="none"/>',
  '0 0 28 34',
)
// The gutter opens into a smile. Two tall counters stay legible at favicon size.
const smile = svg(
  '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2 6C8 3 16 3 23 8L24 17L26 8C32 3 40 2 46 4L44 34Q33 33 24 39L18 37L8 44L9 35L3 34Z M11 12Q13 11 16 12L16 20L12 20Z M32 11Q34 10 37 10L36 19L32 19Z M8 23Q23 31 40 21C35 34 17 38 8 23Z"/>',
  '0 0 48 48',
)
document.querySelector('link[rel="icon"]').href =
  'data:image/svg+xml,' +
  encodeURIComponent(smile.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" color="#c32e16"'))
