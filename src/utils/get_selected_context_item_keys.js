import { get_folder_item_keys_by_prefix, get_selected_folder_paths, normalize_folder_prefix } from './folder_selection.js';

/** Keep this list intentionally conservative (no mp4). */
const safe_image_exts = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'bmp',
  'webp',
  'svg',
  'ico',
  'avif',
]);

function is_media_extension(ext) {
  return ext === 'pdf' || safe_image_exts.has(ext);
}

/**
 * Decide visibility without expanding a folder or collecting all selected keys.
 * Only unknown file types need an index lookup.
 */
export function has_selected_context_item(files, smart_sources) {
  if (!Array.isArray(files)) return false;
  const other_paths = new Set();
  for (const file of files) {
    if (!file?.path) continue;
    if (Array.isArray(file.children)) return true;
    const ext = (file.extension?.toLowerCase?.() || '').trim();
    if (ext === 'md' || is_media_extension(ext)) return true;
    other_paths.add(file.path);
  }
  for (const path of other_paths) {
    if (smart_sources?.get?.(path)?.key) return true;
  }
  return false;
}

/** Share eligibility across Core and Pro for this selection menu only. */
export function get_context_selection_params({ env, native }) {
  const { files } = native;
  native.has_context_items ??= has_selected_context_item(files, env.smart_sources);
  return { files, has_context_items: native.has_context_items };
}

/**
 * Extract Smart Context item keys for file explorer selections.
 *
 * Supports:
 *  - Files:
 *      - Markdown: prefer smart_sources.get(path).key, fall back to the path.
 *      - Media (images + PDFs): use the path (ContextItem adapters detect by extension).
 *      - Other: only include when smart_sources.get(path) resolves.
 *  - Folders:
 *      Expands folder selections by using one Smart Sources prefix query
 *      to include items *inside* the folder.
 *
 * Folders are identified by the presence of `children` (matches Obsidian's TFolder shape).
 * Deduplicates while preserving order.
 *
 * @param {Array<{path?: string, extension?: string, children?: unknown}>} files
 * @param {{
 *   get?: (path: string) => { key: string } | null | undefined,
 *   filter?: (query: { key_starts_with?: string, key_starts_with_any?: string[] }) => Array<{ key?: string }> | null | undefined
 * }} smart_sources
 * @param {{key: string}|null} [source_item] Validated single-file source, or null for a known miss.
 * @returns {string[]}
 */
export function get_selected_context_item_keys(files = [], smart_sources, source_item) {
  if (!Array.isArray(files)) return [];

  const seen = new Set();
  const visited = new Set();
  let folder_groups;
  /** @type {string[]} */
  const keys = [];

  for (const file of files) {
    const file_path = file?.path;
    if (!file_path || visited.has(file_path)) continue;
    visited.add(file_path);
    const is_folder = Array.isArray(file.children);

    if (is_folder) {
      folder_groups ??= get_folder_item_keys_by_prefix(get_selected_folder_paths(files), smart_sources);
      const folder_item_keys = folder_groups.get(normalize_folder_prefix(file_path)) || [];
      for (const key of folder_item_keys) {
        if (!key || seen.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
      continue;
    }

    const ext = (file.extension?.toLowerCase?.() || '').trim();
    let key = file_path;
    if (!is_media_extension(ext)) {
      const src = files.length === 1 && (source_item === null || source_item?.key === file_path)
        ? source_item
        : smart_sources?.get?.(file_path);
      key = src?.key || (ext === 'md' ? file_path : null);
    }
    if (!key) continue;
    if (seen.has(key)) continue;

    seen.add(key);
    keys.push(key);
  }

  return keys;
}
