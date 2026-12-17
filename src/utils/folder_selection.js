/**
 * Ensure folder prefix matches only items inside the folder.
 * Prevents accidental matches like:
 *   folder "foo" matching "foobar/file.md"
 *
 * @param {string} folder_path
 * @returns {string}
 */
export function normalize_folder_prefix(folder_path) {
  const raw = String(folder_path ?? '').trim();
  if (!raw) return '';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

/**
 * Extract unique folder paths selected in the file explorer.
 *
 * Obsidian supplies an array of TAbstractFile entries to the `files-menu` event.
 * TFolder instances include a `children` array; TFile instances do not.
 *
 * Kept dependency-free so it can be unit tested without Obsidian runtime.
 *
 * @param {Array<{path?: string, children?: unknown}>} files
 * @param {number} [limit] Stop once menu eligibility is known.
 * @returns {string[]}
 */
export function get_selected_folder_paths(files = [], limit = Infinity) {
  if (!Array.isArray(files)) return [];

  const seen = new Set();
  /** @type {string[]} */
  const paths = [];

  for (const file of files) {
    const is_folder = Array.isArray(file?.children);
    if (!is_folder) continue;

    const folder_path = file?.path;
    if (!folder_path || seen.has(folder_path)) continue;

    seen.add(folder_path);
    paths.push(folder_path);
    if (paths.length >= limit) break;
  }

  return paths;
}

/**
 * Match all folder prefixes in one collection scan. A key belongs to the
 * first selected matching folder, preserving the order of mixed selections.
 *
 * @param {string[]} folder_paths
 * @param {{filter?: (query: {key_starts_with?: string, key_starts_with_any?: string[]}) => Array<{key?: string}>}} smart_sources
 * @returns {Map<string, string[]>}
 */
export function get_folder_item_keys_by_prefix(folder_paths, smart_sources) {
  const groups = new Map();
  if (!Array.isArray(folder_paths) || typeof smart_sources?.filter !== 'function') return groups;
  for (const path of folder_paths) {
    const prefix = normalize_folder_prefix(path);
    if (prefix) groups.set(prefix, []);
  }
  if (!groups.size) return groups;

  const prefixes = [...groups.keys()];
  const seen = new Set();
  try {
    const matches = smart_sources.filter(prefixes.length === 1
      ? { key_starts_with: prefixes[0] }
      : { key_starts_with_any: prefixes }
    );
    if (!Array.isArray(matches)) return groups;
    for (const match of matches) {
      const key = match?.key;
      if (!key || seen.has(key)) continue;
      const prefix = prefixes.find(candidate => key.startsWith(candidate));
      if (!prefix) continue;
      groups.get(prefix).push(key);
      seen.add(key);
    }
  } catch (err) {
    console.warn('expand_folders_to_item_keys: smart_sources.filter failed', err);
    groups.clear();
  }
  return groups;
}

/**
 * Expand folder selections into Smart Source item keys.
 *
 * @param {string[]} folder_paths
 * @param {Parameters<typeof get_folder_item_keys_by_prefix>[1]} smart_sources
 * @returns {string[]}
 */
export function expand_folders_to_item_keys(folder_paths = [], smart_sources) {
  const groups = get_folder_item_keys_by_prefix(folder_paths, smart_sources);
  return Array.from(groups.values()).flat();
}
