/**
 * Extract Smart Context keys for markdown files selected in the file explorer.
 *
 * @param {Array<{path?: string, extension?: string}>} files
 * @param {{ get(path: string): { key: string } | null | undefined }} smart_sources
 * @param {number} [limit] Stop once menu eligibility is known.
 * @returns {string[]}
 */
export function get_selected_note_keys(files = [], smart_sources, limit = Infinity) {
  if (!Array.isArray(files) || !smart_sources?.get) return [];

  const seen = new Set();

  const keys = [];
  for (const file of files) {
    const ext = file?.extension?.toLowerCase?.();
    if (ext !== 'md') continue;

    const path = file?.path;
    if (!path || seen.has(path)) continue;

    seen.add(path);
    const source = smart_sources.get(path);
    if (!source?.key) continue;

    keys.push(source.key);
    if (keys.length >= limit) break;
  }
  return keys;
}
