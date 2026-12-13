// Keep normalization in sync with PlatformAdminService.validateHostname.
export function clubHostname(raw: string): string | null {
  const host = raw.trim().toLowerCase().replace(/\.$/, "");
  const labels = host.split(".");
  if (host.length > 253 || labels.length < 2 || host === "readmates.pages.dev") return null;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
  return labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ? host : null;
}
