export function formatVersion(version: string | undefined, development: boolean): string {
  const label = version?.trim() ? `v${version.trim()}` : "Unversioned build";
  return development ? `${label} (development)` : label;
}
