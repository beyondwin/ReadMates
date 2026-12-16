// Keep the parent tab selected when reading a question or taking part in a club poll.
export function readerSection(path: string) {
  if (/^\/app\/sessions\/[^/]+\/round\/?$/.test(path)) return "/app/session/current";
  if (/^\/app\/host\/sessions\/[^/]+\/round\/?$/.test(path)) return "/app/host";
  if (/^\/app\/book-polls\/?$/.test(path)) return "/app/archive";
  return path;
}
