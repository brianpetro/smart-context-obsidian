import { get_selected_context_item_keys, get_context_selection_params } from '../../utils/get_selected_context_item_keys.js';

/**
 * @param {object} [params={}]
 * @returns {Array<object>}
 */
function get_selection(params = {}) {
  return Array.isArray(params.files) ? params.files : [];
}

/**
 * @param {import('obsidian-smart-env').SmartEnv} env
 * @param {Array<object>} files
 * @param {{key: string}|null} [source_item]
 * @returns {string[]}
 */
function get_selection_item_keys(env, files = [], source_item) {
  return get_selected_context_item_keys(files, env.smart_sources, source_item);
}

/**
 * Open a native file target or file-nav selection in Context Builder.
 *
 * @this {import('obsidian-smart-env').SmartEnv}
 * @param {object} [params={}]
 * @param {Array<object>} [params.files]
 * @param {{key: string}|null} [params.source_item]
 * @returns {boolean}
 */
export function env_open_file_selection_in_context_builder(params = {}) {
  const open_new = this.smart_contexts?.actions?.smart_contexts_open_new;
  if (typeof open_new !== 'function') return false;

  const files = get_selection(params);
  const add_items = get_selection_item_keys(this, files, params.source_item);
  const selection_count = files.filter((file) => file?.path).length;
  if (!selection_count) return false;

  return Boolean(open_new({
    add_items,
    origin: {
      kind: 'file_selection',
      selection_count,
      seeded_keys: add_items,
    },
    event_source: params.event_source
      || 'env_open_file_selection_in_context_builder',
  }));
}

const file_menu = {
  use_smart_source: true,
  title: 'Open in Context Builder',
  icon: 'layout-list',
  order: 10,
  params({ native }) {
    return { files: native.file ? [native.file] : [], source_item: native.source_item ?? null };
  },
  when() {
    const files = get_selection(this.params);
    return files.length === 1
      && !Array.isArray(files[0]?.children)
      && typeof this.scope.smart_contexts?.actions?.smart_contexts_open_new === 'function'
      && get_selection_item_keys(this.scope, files, this.params.source_item).length === 1
    ;
  },
};

export const menus = {
  'obsidian:file-menu': file_menu,
  'obsidian:link-menu': file_menu,
  'obsidian:files-menu': {
    params: get_context_selection_params,
    title: 'Open selection in Context Builder',
    icon: 'layout-list',
    order: 10,
    when() {
      return this.params.has_context_items;
    },
  },
};
