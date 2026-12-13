// Offline reading copy. Keep one Markdown source per chapter.
const fs = require('node:fs')
const files = {
  roadmap: 'ROADMAP', parity: 'PARITY-PLAN', adminPlan: 'ADMIN', journeys: 'JOURNEYS',
  auditPlan: 'FEATURE-AUDIT', designSpec: 'DESIGN', implementation: 'IMPLEMENTATION',
}
const routes = Object.fromEntries(Object.entries(files).map(([key, file]) => [file + '.md', key]))
function inline(s) {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, path) => {
      const id = routes[path] || (path.startsWith('#') && path.slice(1))
      return id ? '<a href="#' + id + '">' + label + '</a>' : label
    })
    .replace(/\*\*([^*]+)\*\* `#([a-zA-Z][a-zA-Z0-9/-]*)`/g, '<a href="#$2">$1</a>')
    .replace(/`#([a-zA-Z][a-zA-Z0-9/-]*)`/g, '<a href="#$1">#$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}
function chapter(file) {
  const [h1, ...rows] = fs.readFileSync(file + '.md', 'utf8').trim().split(/\r?\n/)
  const title = h1.replace(/^# /, '')
  let body = ''
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!row.trim()) continue
    if (row.startsWith('|')) {
      const columns = s => s.split('|').slice(1, -1).map(cell => inline(cell.trim()))
      const names = columns(row)
      body += '<table><thead><tr>' + names.map(n => '<th scope="col">' + n + '</th>').join('') + '</tr></thead><tbody>'
      i++
      while (rows[i + 1]?.startsWith('|')) {
        const cells = columns(rows[++i])
        if (cells.length !== names.length) throw Error(file + ' table line ' + (i + 2))
        body += '<tr>' + cells.map((c, j) => '<td><small aria-hidden="true">' + names[j] + '</small><div>' + c + '</div></td>').join('') + '</tr>'
      }
      body += '</tbody></table>'
    } else if (row.startsWith('## ')) body += '<h2>' + inline(row.slice(3)) + '</h2>'
    else if (row.startsWith('### ')) body += '<h3>' + inline(row.slice(4)) + '</h3>'
    else body += '<p>' + inline(row.replace(/^- /, '· ')) + '</p>'
  }
  return {title, body}
}
module.exports = Object.fromEntries(Object.entries(files).map(([id, file]) => [id, chapter(file)]))
