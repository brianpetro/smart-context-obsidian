import {
  Menu,
  Platform,
  setIcon,
} from 'obsidian';
import { build_path_tree } from 'obsidian-smart-env/src/utils/smart-context/build_path_tree.js';
import { create_render_scheduler } from 'obsidian-smart-env/src/utils/render_utils.js';
import {
  item_matches_remove_path,
  normalize_remove_targets,
} from 'obsidian-smart-env/src/utils/smart-context/remove_path_utils.js';
import { register_item_hover_popover } from 'obsidian-smart-env/src/utils/register_item_hover_popover.js';
import { get_truncated_context_selections } from '../../utils/context_output_guard.js';
import './builder_tree.css';

export const version = '3.1.8';

export const BUILDER_TREE_COLLAPSE_THRESHOLD = 50;
export const BUILDER_TREE_CHILD_BATCH_SIZE = 100;
const ROOT_LIST_PATH = '__root__';
const removal_queues = new WeakMap();

export function build_html() {
  return '<div class="sc-context-builder-tree"></div>';
}

/**
 * @this {any}
 * @param {import('smart-contexts').SmartContext} ctx
 * @param {object} [params={}]
 * @returns {Promise<HTMLElement>}
 */
export async function render(ctx, params = {}) {
  const frag = this.create_doc_fragment(build_html());
  const container = frag.firstElementChild;
  container.dataset.contextKey = String(ctx?.data?.key || '');
  post_process.call(this, ctx, container, params);
  return container;
}

/**
 * Render the Builder review tree directly from one canonical ContextItems hydration.
 *
 * The full path tree stays in memory for summaries, removal semantics, and
 * named-context provenance. Only expanded branches are materialized as DOM,
 * keeping the Builder component's single render/event boundary rather than
 * delegating each visible leaf through the legacy component tree.
 *
 * @this {any}
 * @param {import('smart-contexts').SmartContext} ctx
 * @param {HTMLElement} container
 * @param {object} [params={}]
 * @returns {HTMLElement}
 */
export function post_process(ctx, container, params = {}) {
  let context_item_by_key = new Map();
  let included_context_keys = new Set();
  let has_named_context_selections = false;
  let render_error_reported = false;
  let schedule_render = null;
  let disposed = false;
  let tree_root = null;
  let tree_render_params = null;
  let expanded_paths = new Set();
  let folder_paths = new Set();
  const visible_child_limits = new Map();
  let did_initialize_expansion = false;
  let previous_item_count = null;
  let resolved_items = [];
  const removal_queue = get_removal_queue(ctx);

  const render_tree_dom = () => {
    const all_expanded = folder_paths.size > 0
      && Array.from(folder_paths).every((path) => expanded_paths.has(path))
    ;
    const list = tree_root && tree_render_params
      ? render_tree_list(tree_root, {
        ...tree_render_params,
        expanded_paths,
        visible_child_limits,
      }, ROOT_LIST_PATH)
      : null
    ;

    container.replaceChildren();
    if (folder_paths.size > 0) {
      const toggle_all_button = activeDocument.createElement('button');
      toggle_all_button.type = 'button';
      toggle_all_button.className = 'sc-context-builder-tree-toggle-all';
      toggle_all_button.textContent = all_expanded ? 'Collapse all' : 'Expand all';
      container.appendChild(toggle_all_button);
    }
    if (list) container.appendChild(list);
  };

  // Reuse the last hydration for immediate hiding; canonical updates still reload it.
  const render_tree = (items = ctx.context_items.filter(params.filter)) => {
    resolved_items = items;
    const pending_targets = [...removal_queue.pending, ...removal_queue.in_flight];
    const context_items = items.filter((item) => {
      return !pending_targets.some((target) => {
        return item_matches_remove_path(get_item_key(item), target.path);
      });
    });
    context_item_by_key = new Map(
      context_items.map((item) => [get_item_key(item), item]),
    );
    included_context_keys = new Set(get_named_contexts_to_watch(ctx).keys());
    has_named_context_selections = Object.values(
      ctx?.data?.context_items || {},
    ).some((item_data) => item_data?.named_context === true);

    tree_root = build_path_tree(context_items);
    const size_totals = get_context_size_totals(context_items);
    tree_render_params = {
      ctx,
      surface: params.surface,
      context_item_by_key,
      named_context_cache: new WeakMap(),
      tree_stats_cache: new WeakMap(),
      text_total_size: size_totals.text_total_size,
      media_total_size: size_totals.media_total_size,
      truncated_selections: get_truncated_selection_map(ctx),
    };

    const next_folder_paths = get_tree_folder_paths(tree_root);
    const crossed_collapse_threshold = Number.isFinite(previous_item_count)
      && previous_item_count <= BUILDER_TREE_COLLAPSE_THRESHOLD
      && context_items.length > BUILDER_TREE_COLLAPSE_THRESHOLD
    ;
    if (!did_initialize_expansion || crossed_collapse_threshold) {
      expanded_paths = get_default_expanded_paths(
        tree_root,
        context_items.length,
      );
      did_initialize_expansion = true;
    } else {
      expanded_paths = get_next_expanded_paths(
        expanded_paths,
        folder_paths,
        next_folder_paths,
        context_items.length <= BUILDER_TREE_COLLAPSE_THRESHOLD,
      );
    }
    folder_paths = next_folder_paths;
    previous_item_count = context_items.length;

    render_tree_dom();
    render_error_reported = false;

    try {
      params.on_resolved_items?.(context_items);
    } catch (error) {
      console.error('Context Builder: Failed to report resolved tree items', error);
    }
  };

  const render_tree_safely = (items) => {
    if (disposed) return;
    try {
      render_tree(items);
    } catch (error) {
      console.error('Context Builder: Failed to refresh content tree', error);
      if (render_error_reported) return;
      render_error_reported = true;
      ctx?.env?.events?.emit?.('notification:error', {
        level: 'error',
        message: 'Context Builder could not refresh the content tree.',
        details: error instanceof Error ? error.message : String(error || ''),
        event_source: 'context_builder.tree_refresh',
      });
    }
  };
  schedule_render = create_render_scheduler(() => render_tree_safely());

  const removal_listener = {
    hide: () => render_tree_safely(resolved_items),
    refresh: () => {
      schedule_render.cancel();
      render_tree_safely();
    },
  };

  const queue_remove_path = (remove_button) => {
    if (disposed) return;
    if (remove_button.classList.contains('is-disabled')) {
      emit_named_context_remove_blocked_notice(ctx, remove_button.dataset.namedContext);
      return;
    }

    removal_queue.pending = normalize_remove_targets([
      ...removal_queue.pending,
      {
        path: remove_button.dataset.path,
        folder: remove_button.dataset.folder === 'true',
      },
    ]).filter((target) => {
      // An in-flight request covers repeats, but not a stronger folder exclusion.
      return !removal_queue.in_flight.some((active) => {
        return item_matches_remove_path(target.norm_key, active.norm_key)
          && (target.norm_key !== active.norm_key || active.folder || !target.folder)
        ;
      });
    });
    removal_queue.listeners.forEach((listener) => listener.hide());
    removal_queue.schedule_flush();
  };

  const render_tree_dom_safely = () => {
    if (disposed) return;
    try {
      render_tree_dom();
    } catch (error) {
      console.error('Context Builder: Failed to update visible tree rows', error);
      ctx?.env?.events?.emit?.('notification:error', {
        level: 'error',
        message: 'Context Builder could not update the content tree.',
        details: error instanceof Error ? error.message : String(error || ''),
        event_source: 'context_builder.tree_visible_refresh',
      });
    }
  };

  const reveal_missing_items = () => {
    const found_missing = reveal_missing_tree_items(
      tree_root,
      context_item_by_key,
      expanded_paths,
      visible_child_limits,
    );
    if (found_missing) render_tree_dom_safely();
    return found_missing;
  };

  const on_related_context_updated = (payload = {}) => {
    const context_key = String(payload.item_key || '').trim();
    if (!context_key || !included_context_keys.has(context_key)) return;
    schedule_render();
  };

  const on_named_context_lifecycle = () => {
    if (has_named_context_selections) schedule_render();
  };

  const open_context_item = (context_item, event) => {
    if (disposed) return;
    return Promise.resolve()
      .then(() => params.on_open_item
        ? params.on_open_item(context_item, event)
        : context_item.open(event)
      )
      .catch((error) => {
        console.error('Context Builder: Failed to open context item', error);
        ctx?.env?.events?.emit?.('notification:error', {
          level: 'error',
          message: 'Failed to open context item.',
          details: error instanceof Error ? error.message : String(error || ''),
          event_source: 'context_builder.tree_open_item',
        });
      })
    ;
  };

  const on_click = (event) => {
    const exclusions_button = event.target?.closest?.('.sc-context-builder-tree-env-excluded');
    if (exclusions_button && container.contains(exclusions_button)) {
      event.preventDefault();
      event.stopPropagation();
      const app = ctx.env.obsidian_app;
      app.setting.open();
      app.setting.openTabById('smart-environment');
      return;
    }

    const toggle_all_button = event.target?.closest?.(
      '.sc-context-builder-tree-toggle-all',
    );
    if (toggle_all_button && container.contains(toggle_all_button)) {
      event.preventDefault();
      event.stopPropagation();

      const all_expanded = Array.from(folder_paths).every(
        (path) => expanded_paths.has(path),
      );
      expanded_paths = all_expanded ? new Set() : new Set(folder_paths);
      render_tree_dom_safely();
      return;
    }

    const toggle_button = event.target?.closest?.('.sc-context-builder-tree-toggle');
    if (toggle_button && container.contains(toggle_button)) {
      event.preventDefault();
      event.stopPropagation();

      const path = String(toggle_button.dataset.path || '').trim();
      if (!path) return;
      if (expanded_paths.has(path)) expanded_paths.delete(path);
      else expanded_paths.add(path);
      render_tree_dom_safely();
      return;
    }

    const show_more_button = event.target?.closest?.('.sc-context-builder-tree-show-more');
    if (show_more_button && container.contains(show_more_button)) {
      event.preventDefault();
      event.stopPropagation();

      const list_path = show_more_button.dataset.listPath || ROOT_LIST_PATH;
      const current_limit = visible_child_limits.get(list_path)
        || BUILDER_TREE_CHILD_BATCH_SIZE
      ;
      visible_child_limits.set(
        list_path,
        current_limit + BUILDER_TREE_CHILD_BATCH_SIZE,
      );
      render_tree_dom_safely();
      return;
    }

    const remove_button = event.target?.closest?.('.sc-context-builder-tree-remove');
    if (remove_button && container.contains(remove_button)) {
      event.preventDefault();
      event.stopPropagation();

      queue_remove_path(remove_button);
      return;
    }

    const named_context_button = event.target?.closest?.(
      '.sc-context-builder-tree-origin-named-context',
    );
    if (named_context_button && container.contains(named_context_button)) {
      event.preventDefault();
      event.stopPropagation();
      open_named_context(ctx, named_context_button.dataset.namedContext);
      return;
    }

    const item_name = event.target?.closest?.('.sc-context-builder-tree-name[data-item-key]');
    if (!item_name || !container.contains(item_name)) return;

    const context_item = context_item_by_key.get(item_name.dataset.itemKey);
    if (typeof context_item?.open !== 'function') return;

    void open_context_item(context_item, event);
  };

  const on_context_menu = (event) => {
    const row = event.target?.closest?.('.sc-context-builder-tree-row[data-item-key]');
    if (!row || !container.contains(row)) return;

    const context_item = context_item_by_key.get(row.dataset.itemKey);
    if (!context_item) return;

    const app = ctx?.env?.obsidian_app
      || ctx?.env?.plugin?.app
      || activeWindow?.app
    ;
    if (!app) return;

    const remove_button = row.querySelector('.sc-context-builder-tree-remove');
    const remove_disabled = remove_button.classList.contains('is-disabled');
    const menu = new Menu(app);
    const menu_params = {
      ...params,
      context_item,
      smart_context: ctx,
      remove_disabled,
      on_remove: () => queue_remove_path(remove_button),
      on_remove_disabled: () => {
        emit_named_context_remove_blocked_notice(ctx, remove_button.dataset.namedContext);
      },
    };

    try {
      const item_ref = get_item_ref(context_item);
      if (item_ref) {
        ctx.env.build_menu?.('source:menu', menu, item_ref, menu_params);
        if (params.on_open_item) {
          // Keep the configured source actions; only route Open through this host.
          menu.items.find((item) => item._action_key === 'source_open')
            ?.onClick((event) => open_context_item(context_item, event));
        }
        if (menu.items?.length) menu.addSeparator();
      }
      ctx.env.build_menu?.(
        'context_item:action_menu',
        menu,
        context_item,
        menu_params,
      );
    } catch (error) {
      console.error('Context Builder: Failed to build context item menu', error);
      ctx?.env?.events?.emit?.('notification:error', {
        level: 'error',
        message: 'Context item actions could not be opened.',
        details: error instanceof Error ? error.message : String(error || ''),
        event_source: 'context_builder.tree_context_menu',
      });
      return;
    }

    if (!menu.items?.length) return;
    event.preventDefault();
    event.stopPropagation();
    menu.showAtMouseEvent(event);
  };

  render_tree();
  params.on_ready?.(reveal_missing_items);
  container.addEventListener('click', on_click);
  container.addEventListener('contextmenu', on_context_menu);

  this.attach_disposer(container, [
    ctx.on_event('context:updated', schedule_render),
    ctx.env?.events?.on?.('context:updated', on_related_context_updated),
    ctx.env?.events?.on?.('context:created', on_named_context_lifecycle),
    ctx.env?.events?.on?.('context:deleted', on_named_context_lifecycle),
    ctx.env?.events?.on?.('context:named', on_named_context_lifecycle),
    ctx.env?.events?.on?.('context:renamed', on_named_context_lifecycle),
    () => {
      disposed = true;
      schedule_render.cancel();
      removal_queue.listeners.delete(removal_listener);
      // Closing the last tree must not discard accepted removal requests.
      if (!removal_queue.listeners.size) void removal_queue.schedule_flush.flush();
      params.on_ready?.(null);
    },
    () => container.removeEventListener('click', on_click),
    () => container.removeEventListener('contextmenu', on_context_menu),
  ]);
  removal_queue.listeners.add(removal_listener);
  return container;
}

/**
 * @param {object} node
 * @param {object} params
 * @param {string} [list_path=ROOT_LIST_PATH]
 * @returns {HTMLUListElement|null}
 */
function render_tree_list(node, params, list_path = ROOT_LIST_PATH) {
  const children = get_child_nodes(node).sort(sort_tree_items);
  if (!children.length) return null;

  const limit = params.visible_child_limits.get(list_path)
    || BUILDER_TREE_CHILD_BATCH_SIZE
  ;
  const visible_children = children.slice(0, limit);
  const list = activeDocument.createElement('ul');
  list.className = 'sc-context-builder-tree-list';
  visible_children.forEach((child) => {
    list.appendChild(render_tree_item(child, params));
  });

  const remaining = children.length - visible_children.length;
  if (remaining > 0) {
    const show_more_item = activeDocument.createElement('li');
    show_more_item.className = 'sc-context-builder-tree-more-item';

    const show_more_button = activeDocument.createElement('button');
    show_more_button.type = 'button';
    show_more_button.className = 'sc-context-builder-tree-show-more';
    show_more_button.dataset.listPath = list_path;
    show_more_button.textContent = `Show ${Math.min(remaining, BUILDER_TREE_CHILD_BATCH_SIZE).toLocaleString()} more`;
    show_more_button.setAttribute(
      'aria-label',
      `Show more context items. ${remaining.toLocaleString()} remaining.`,
    );
    show_more_item.appendChild(show_more_button);
    list.appendChild(show_more_item);
  }

  return list;
}

function create_tree_button() {
  const button = activeDocument.createElement('button');
  button.type = 'button';
  return button;
}

/**
 * @param {object} tree_item
 * @param {object} params
 * @returns {HTMLLIElement}
 */
function render_tree_item(tree_item, params) {
  const path = get_item_key(tree_item);
  const context_item = params.context_item_by_key.get(path);
  const is_folder = tree_item.is_file !== true;
  const child_count = get_child_nodes(tree_item).length;
  const has_children = child_count > 0;
  const is_expanded = has_children && params.expanded_paths.has(path);
  const child_list = is_expanded
    ? render_tree_list(tree_item, params, path)
    : null
  ;
  const is_missing = tree_item.exists === false || context_item?.exists === false;
  const is_env_excluded = context_item?.is_env_excluded === true;
  const missing_message = is_env_excluded
    ? 'Excluded by Smart Environment settings. Review excluded files and folders in Settings > Smart Environment > Sources, then reopen this context, or remove the item from this context.'
    : 'Missing source'
  ;
  const remove_state = resolve_tree_item_remove_state(
    params.ctx,
    tree_item,
    params.context_item_by_key,
    params.named_context_cache,
  );
  const truncation = params.truncated_selections.get(normalize_tree_path(path));

  const item = activeDocument.createElement('li');
  item.className = `sc-context-builder-tree-item ${is_folder ? 'is-folder' : 'is-file'}`;
  if (is_expanded) item.classList.add('is-expanded');

  const row = activeDocument.createElement('div');
  row.className = 'sc-context-builder-tree-row';
  row.dataset.path = path;
  row.dataset.folder = String(is_folder);
  if (context_item) row.dataset.itemKey = context_item.key;
  if (is_missing) row.classList.add('is-missing');
  if (is_env_excluded) row.classList.add('is-env-excluded');
  if (truncation) row.classList.add('is-truncated');
  item.appendChild(row);

  if (has_children) {
    const toggle_button = activeDocument.createElement('button');
    toggle_button.type = 'button';
    toggle_button.className = 'clickable-icon sc-context-builder-tree-toggle';
    toggle_button.dataset.path = path;
    toggle_button.setAttribute('aria-expanded', String(is_expanded));
    toggle_button.setAttribute(
      'aria-label',
      `${is_expanded ? 'Collapse' : 'Expand'} ${tree_item.name || path}`,
    );
    setIcon(toggle_button, is_expanded ? 'chevron-down' : 'chevron-right');
    row.appendChild(toggle_button);
  } else {
    const toggle_spacer = activeDocument.createElement('span');
    toggle_spacer.className = 'sc-context-builder-tree-toggle-spacer';
    row.appendChild(toggle_spacer);
  }

  const remove_button = activeDocument.createElement('button');
  remove_button.type = 'button';
  remove_button.className = 'sc-context-builder-tree-remove';
  remove_button.dataset.path = path;
  remove_button.dataset.folder = String(is_folder);
  if (remove_state.named_context) {
    remove_button.dataset.namedContext = remove_state.named_context;
  }
  if (remove_state.disabled) {
    remove_button.classList.add('is-disabled');
    remove_button.setAttribute('aria-disabled', 'true');
    remove_button.setAttribute(
      'title',
      'Open the named context to remove included items.',
    );
  }
  remove_button.setAttribute(
    'aria-label',
    remove_state.disabled
      ? 'Open named context to edit included items'
      : (is_folder
        ? `Remove ${tree_item.name || path} and its contents`
        : `Remove ${tree_item.name || path}`),
  );
  remove_button.textContent = '×';
  if (params.surface !== 'context_builder_view') row.appendChild(remove_button);

  const icon = activeDocument.createElement('span');
  icon.className = 'sc-context-builder-tree-type-icon';
  setIcon(icon, get_context_item_icon(context_item, tree_item));
  row.appendChild(icon);

  const name_button = context_item ? create_tree_button() : null;
  const name = name_button ?? activeDocument.createElement('span');
  name.className = 'sc-context-builder-tree-name';
  name.textContent = context_item
    ? get_context_item_label(context_item, tree_item)
    : (tree_item.name || path)
  ;
  if (context_item) {
    name.dataset.itemKey = context_item.key;
    register_context_item_preview(name, context_item);
  }
  if (is_missing) {
    name.classList.add('is-missing');
    name.setAttribute('title', missing_message);
    if (is_env_excluded && name_button) name_button.disabled = true;
  }
  if (params.surface === 'context_builder_view') {
    const preview_hint = name.getAttribute('title');
    name.setAttribute('title', preview_hint ? `${path}\n${preview_hint}` : path);
  }
  row.appendChild(name);

  if (is_folder) {
    const descendant_count = get_tree_item_leaf_count(
      tree_item,
      params.tree_stats_cache,
    );
    if (descendant_count > 0) {
      const count = activeDocument.createElement('span');
      count.className = 'sc-context-builder-tree-count';
      count.textContent = `${descendant_count.toLocaleString()} item${descendant_count === 1 ? '' : 's'}`;
      row.appendChild(count);
    }
  }

  if (context_item) {
    const total_size = is_media_context_item(context_item)
      ? params.media_total_size
      : params.text_total_size
    ;
    const size_label = format_size_label(
      get_item_size(context_item),
      total_size,
    );
    if (size_label) {
      const size = activeDocument.createElement('span');
      size.className = 'sc-context-builder-tree-size';
      size.textContent = size_label;
      if (params.surface === 'context_builder_view') {
        const bytes_start = size_label.indexOf('(');
        size.setAttribute('title', size_label);
        size.textContent = size_label.slice(0, bytes_start);
        const bytes = activeDocument.createElement('span');
        bytes.className = 'sc-context-builder-tree-size-bytes';
        bytes.textContent = size_label.slice(bytes_start);
        size.appendChild(bytes);
      }
      row.appendChild(size);
    }

    render_origin_badges(row, context_item);
  }

  if (truncation) {
    const truncated = activeDocument.createElement('span');
    truncated.className = 'sc-context-builder-tree-truncated';
    const max_items = Number(truncation.max_items) || 0;
    truncated.textContent = max_items
      ? `First ${max_items.toLocaleString()} files`
      : 'Truncated'
    ;
    truncated.setAttribute(
      'aria-label',
      'Folder contents were truncated while resolving context.',
    );
    truncated.setAttribute(
      'title',
      'This folder reached the context scan safety cap. Output requires confirmation because it will be incomplete.',
    );
    row.appendChild(truncated);
  }

  if (is_missing) {
    const warning = is_env_excluded ? create_tree_button() : activeDocument.createElement('span');
    warning.className = 'sc-context-builder-tree-warning';
    warning.setAttribute('aria-label', missing_message);
    warning.setAttribute('title', missing_message);
    if (is_env_excluded) {
      warning.classList.add('sc-context-builder-tree-env-excluded');
      warning.textContent = 'Environment exclusion - Review';
    } else {
      setIcon(warning, 'alert-triangle');
    }
    row.appendChild(warning);
  }

  // Review rows read source-first; keep DOM and keyboard order aligned.
  if (params.surface === 'context_builder_view') row.appendChild(remove_button);
  if (child_list) item.appendChild(child_list);
  return item;
}

/**
 * @param {HTMLElement} row
 * @param {any} context_item
 * @returns {void}
 */
function render_origin_badges(row, context_item) {
  const data = context_item?.data || {};
  const folder_source = typeof data.from_folder === 'string'
    ? data.from_folder
    : (typeof data.folder === 'string' ? data.folder : '')
  ;
  if (folder_source) {
    row.appendChild(create_origin_badge({
      icon: 'folder',
      label: `Included from folder: ${folder_source}`,
      class_name: 'sc-context-builder-tree-origin-folder',
    }));
  }

  const named_context = get_context_item_named_context(context_item);
  if (named_context) {
    const badge = create_origin_badge({
      icon: 'smart-named-contexts',
      label: `Included from named context: ${named_context}`,
      class_name: 'sc-context-builder-tree-origin-named-context',
      interactive: true,
    });
    badge.dataset.namedContext = named_context;
    row.appendChild(badge);
  }
}

/**
 * @param {object} params
 * @param {string} params.icon
 * @param {string} params.class_name
 * @param {string} params.label
 * @param {boolean} [params.interactive]
 * @returns {HTMLButtonElement|HTMLSpanElement}
 */
function create_origin_badge(params) {
  const badge = params.interactive ? create_tree_button() : activeDocument.createElement('span');
  badge.className = `sc-context-builder-tree-origin ${params.class_name || ''}`;
  badge.setAttribute('aria-label', params.label);
  setIcon(badge, params.icon);
  return badge;
}

/**
 * @param {HTMLElement} target
 * @param {any} context_item
 * @returns {void}
 */
function register_context_item_preview(target, context_item) {
  const item_ref = get_item_ref(context_item);
  if (!item_ref || context_item?.exists === false) return;

  target.setAttribute(
    'title',
    `Hold ${Platform.isMacOS ? '⌘' : 'Ctrl'} to preview`,
  );
  register_item_hover_popover(target, item_ref);
}

/**
 * @param {any} context_item
 * @returns {any|null}
 */
function get_item_ref(context_item) {
  try {
    return context_item?.item_ref || null;
  } catch {
    return null;
  }
}

/**
 * @param {any} context_item
 * @param {object} tree_item
 * @returns {string}
 */
export function get_context_item_icon(context_item, tree_item = {}) {
  const item_kind = tree_item?.kind || context_item?.data?.kind || '';
  if (item_kind === 'block') return 'heading';

  const is_folder = tree_item?.is_file !== true;
  try {
    return context_item?.icon_type || (is_folder ? 'folder' : 'file-text');
  } catch {
    return is_folder ? 'folder' : 'file-text';
  }
}

/**
 * Share pending and in-flight removals across Builder trees for the same Context.
 * This state is UI-local and never persisted on the Context.
 *
 * @param {import('smart-contexts').SmartContext} ctx
 * @returns {object}
 */
function get_removal_queue(ctx) {
  if (removal_queues.has(ctx)) return removal_queues.get(ctx);

  const queue = { pending: [], in_flight: [], listeners: new Set() };
  queue.schedule_flush = create_render_scheduler(async () => {
    if (queue.in_flight.length || !queue.pending.length) return;
    queue.in_flight = queue.pending;
    queue.pending = [];
    try {
      await ctx.remove_by_paths(queue.in_flight.map(({ path, folder }) => ({ path, folder })));
    } catch (error) {
      console.error('Context Builder: Failed to remove tree items', error);
      ctx?.env?.events?.emit?.('notification:error', {
        level: 'error',
        message: 'Context Builder could not remove the selected items.',
        details: error instanceof Error ? error.message : String(error || ''),
        event_source: 'context_builder.tree_remove',
      });
    } finally {
      queue.in_flight = [];
      // Read actual membership after success, no-op, or partial failure; never reinsert rows.
      queue.listeners.forEach((listener) => listener.refresh());
      if (queue.pending.length) queue.schedule_flush();
    }
  });
  removal_queues.set(ctx, queue);
  return queue;
}

/**
 * @param {import('smart-contexts').SmartContext} ctx
 * @param {string} context_name
 * @returns {void}
 */
function open_named_context(ctx, context_name = '') {
  const named_ctx = ctx?.env?.smart_contexts?.get_named_context?.(context_name);
  if (!named_ctx) return;

  if (typeof named_ctx.collection?.open_builder === 'function') {
    named_ctx.collection.open_builder(named_ctx, {
      event_source: 'context_builder.tree_named_context',
    });
    return;
  }
  named_ctx.emit_event?.('context_selector:open');
}

/**
 * @param {import('smart-contexts').SmartContext} ctx
 * @param {string} [named_context_name='']
 * @returns {void}
 */
function emit_named_context_remove_blocked_notice(ctx, named_context_name = '') {
  const context_name = String(named_context_name || '').trim();
  const named_ctx = context_name
    ? ctx?.env?.smart_contexts?.get_named_context?.(context_name)
    : null
  ;
  const message = context_name
    ? `This item is included from named context "${context_name}". Open that named context to remove it there.`
    : 'This item is included from a named context. Open the named context to remove it there.'
  ;

  ctx?.emit_event?.('context:named_context_remove_blocked', {
    level: 'warning',
    message,
    event_source: 'context_builder.tree_remove_named_context_child',
    named_context_name: context_name,
    ...(named_ctx ? {
      btn_text: 'Open named context',
      btn_callback: 'context_selector:open',
      btn_event_key: 'context_selector:open',
      btn_event_payload: {
        collection_key: 'smart_contexts',
        item_key: named_ctx.key,
      },
    } : {}),
  });
}

/**
 * @param {any} context_item
 * @returns {string}
 */
function get_context_item_named_context(context_item) {
  const named_context = context_item?.data?.from_named_context;
  return typeof named_context === 'string' ? named_context.trim() : '';
}

/**
 * @param {import('smart-contexts').SmartContext} ctx
 * @returns {boolean}
 */
function is_core_context(ctx) {
  return ctx?.env?.is_pro !== true;
}

/**
 * Resolve whether a tree row can remove its represented path in the current
 * product tier.
 *
 * @param {import('smart-contexts').SmartContext} ctx
 * @param {object} tree_item
 * @param {Map<string, any>} context_item_by_key
 * @param {WeakMap<object, Set<string>>} [cache]
 * @returns {{disabled:boolean, named_context:string}}
 */
export function resolve_tree_item_remove_state(
  ctx,
  tree_item,
  context_item_by_key,
  cache = new WeakMap(),
) {
  if (!is_core_context(ctx)) {
    return { disabled: false, named_context: '' };
  }

  const named_contexts = get_tree_item_named_contexts(
    tree_item,
    context_item_by_key,
    cache,
  );
  return {
    disabled: named_contexts.size > 0,
    named_context: named_contexts.size === 1
      ? Array.from(named_contexts)[0]
      : '',
  };
}

/**
 * @param {object} tree_item
 * @param {Map<string, any>} context_item_by_key
 * @param {WeakMap<object, Set<string>>} cache
 * @returns {Set<string>}
 */
function get_tree_item_named_contexts(tree_item, context_item_by_key, cache) {
  const cached = cache.get(tree_item);
  if (cached) return cached;

  const named_contexts = new Set();
  const context_item = context_item_by_key.get(get_item_key(tree_item));
  const named_context = get_context_item_named_context(context_item);
  if (named_context) named_contexts.add(named_context);

  get_child_nodes(tree_item).forEach((child) => {
    get_tree_item_named_contexts(child, context_item_by_key, cache)
      .forEach((context_name) => named_contexts.add(context_name));
  });

  cache.set(tree_item, named_contexts);
  return named_contexts;
}

/**
 * Collect direct and nested named contexts whose updates affect the rendered
 * content tree.
 *
 * @param {import('smart-contexts').SmartContext} ctx
 * @returns {Map<string, import('smart-contexts').SmartContext>}
 */
export function get_named_contexts_to_watch(ctx) {
  const named_contexts = new Map();
  const visited_contexts = new Set();

  const collect = (source_ctx) => {
    if (!source_ctx || visited_contexts.has(source_ctx)) return;
    visited_contexts.add(source_ctx);

    const add_named_context = (named_ctx, fallback_key = '') => {
      if (!named_ctx || visited_contexts.has(named_ctx)) return;
      const context_key = String(named_ctx.key || fallback_key || '').trim();
      if (!context_key) return;
      if (!named_contexts.has(context_key)) {
        named_contexts.set(context_key, named_ctx);
      }
      collect(named_ctx);
    };

    const direct_named_contexts = Array.isArray(source_ctx.named_contexts)
      ? source_ctx.named_contexts
      : []
    ;
    direct_named_contexts.forEach((named_ctx) => {
      add_named_context(named_ctx);
    });

    Object.entries(source_ctx?.data?.context_items || {})
      .forEach(([key, item_data = {}]) => {
        if (item_data.named_context !== true) return;

        const context_name = String(item_data.key || key || '').trim();
        if (!context_name) return;
        const named_ctx = source_ctx?.env?.smart_contexts
          ?.get_named_context?.(context_name)
        ;
        add_named_context(named_ctx, context_name);
      });
  };

  collect(ctx);
  return named_contexts;
}

/**
 * Expand every branch needed to show missing context items. Lazy child lists
 * are widened only far enough to include the last missing item in each branch.
 *
 * @param {object} tree_root
 * @param {Map<string, any>} context_item_by_key
 * @param {Set<string>} expanded_paths
 * @param {Map<string, number>} visible_child_limits
 * @returns {boolean}
 */
export function reveal_missing_tree_items(
  tree_root,
  context_item_by_key,
  expanded_paths,
  visible_child_limits,
) {
  const reveal_node = (node, list_path) => {
    const children = get_child_nodes(node).sort(sort_tree_items);
    let found_missing = false;

    for (let index = 0; index < children.length; index += 1) {
      const child = children[index];
      const path = get_item_key(child);
      const context_item = context_item_by_key.get(path);
      const child_is_missing = child.exists === false
        || context_item?.exists === false
      ;
      const child_has_missing = reveal_node(child, path);
      if (!child_is_missing && !child_has_missing) continue;

      found_missing = true;
      const current_limit = visible_child_limits.get(list_path)
        || BUILDER_TREE_CHILD_BATCH_SIZE
      ;
      if (index >= current_limit) {
        const required_limit = Math.ceil(
          (index + 1) / BUILDER_TREE_CHILD_BATCH_SIZE,
        ) * BUILDER_TREE_CHILD_BATCH_SIZE;
        visible_child_limits.set(list_path, required_limit);
      }
      if (get_child_nodes(child).length) expanded_paths.add(path);
    }

    return found_missing;
  };

  return reveal_node(tree_root, ROOT_LIST_PATH);
}

/**
 * Expand every folder only while the resolved context is small. Larger
 * contexts render collapsed and materialize descendants on demand.
 *
 * @param {object} tree_root
 * @param {number} item_count
 * @param {number} [collapse_threshold=BUILDER_TREE_COLLAPSE_THRESHOLD]
 * @returns {Set<string>}
 */
export function get_default_expanded_paths(
  tree_root,
  item_count,
  collapse_threshold = BUILDER_TREE_COLLAPSE_THRESHOLD,
) {
  if (item_count > collapse_threshold) return new Set();
  return get_tree_folder_paths(tree_root);
}

/**
 * Preserve the user's expansion state while expanding newly introduced
 * branches in small contexts so added block leaves are immediately visible.
 *
 * @param {Set<string>} expanded_paths
 * @param {Set<string>} previous_folder_paths
 * @param {Set<string>} next_folder_paths
 * @param {boolean} [expand_new_paths=false]
 * @returns {Set<string>}
 */
export function get_next_expanded_paths(
  expanded_paths,
  previous_folder_paths,
  next_folder_paths,
  expand_new_paths = false,
) {
  const next_expanded_paths = new Set(
    Array.from(expanded_paths || [])
      .filter((path) => next_folder_paths?.has(path)),
  );

  if (expand_new_paths) {
    next_folder_paths?.forEach((path) => {
      if (!previous_folder_paths?.has(path)) next_expanded_paths.add(path);
    });
  }

  return next_expanded_paths;
}

/**
 * @param {object} tree_root
 * @returns {Set<string>}
 */
function get_tree_folder_paths(tree_root) {
  const paths = new Set();
  const collect = (node) => {
    get_child_nodes(node).forEach((child) => {
      if (!get_child_nodes(child).length) return;
      const path = get_item_key(child);
      if (path) paths.add(path);
      collect(child);
    });
  };
  collect(tree_root);
  return paths;
}

/**
 * @param {object} tree_item
 * @param {WeakMap<object, number>} cache
 * @returns {number}
 */
export function get_tree_item_leaf_count(tree_item, cache = new WeakMap()) {
  const cached = cache.get(tree_item);
  if (Number.isFinite(cached)) return cached;

  const children = get_child_nodes(tree_item);
  const count = children.length
    ? children.reduce((sum, child) => {
      return sum + get_tree_item_leaf_count(child, cache);
    }, 0)
    : 1
  ;
  cache.set(tree_item, count);
  return count;
}

/**
 * @param {Array<any>} context_items
 * @returns {{text_total_size:number,media_total_size:number}}
 */
export function get_context_size_totals(context_items = []) {
  return (Array.isArray(context_items) ? context_items : [])
    .reduce((totals, item) => {
      if (is_media_context_item(item)) {
        totals.media_total_size += get_item_size(item);
      } else {
        totals.text_total_size += get_item_size(item);
      }
      return totals;
    }, {
      text_total_size: 0,
      media_total_size: 0,
    })
  ;
}

/**
 * @param {import('smart-contexts').SmartContext} ctx
 * @returns {Map<string, {key:string,max_items:number}>}
 */
function get_truncated_selection_map(ctx) {
  const selections = new Map();
  get_truncated_context_selections(ctx).forEach((item) => {
    const item_key = normalize_tree_path(item.key);
    if (!item_key) return;
    selections.set(item_key, {
      key: item_key,
      max_items: item.max_items,
    });
  });
  return selections;
}

/**
 * @param {string} path
 * @returns {string}
 */
function normalize_tree_path(path = '') {
  return String(path || '').trim().replace(/\\+/g, '/').replace(/\/+$/g, '');
}

/**
 * @param {any} context_item
 * @returns {boolean}
 */
function is_media_context_item(context_item) {
  try {
    return context_item?.is_media === true;
  } catch {
    return false;
  }
}

/**
 * @param {any} item
 * @returns {string}
 */
function get_item_key(item) {
  return String(item?.key || item?.path || '').trim();
}

/**
 * @param {object} node
 * @returns {object[]}
 */
function get_child_nodes(node) {
  if (!node?.children || Array.isArray(node.children)) return [];
  return Object.values(node.children);
}

/**
 * @param {object} left
 * @param {object} right
 * @returns {number}
 */
function sort_tree_items(left, right) {
  if (left.is_file !== right.is_file) return left.is_file ? 1 : -1;
  return String(left.name || '').localeCompare(String(right.name || ''));
}

/**
 * @param {any} item
 * @returns {number}
 */
function get_item_size(item) {
  const size = Number(item?.size ?? item?.data?.size);
  return Number.isFinite(size) && size > 0 ? size : 0;
}

/**
 * @param {any} context_item
 * @param {object|null} [tree_item=null]
 * @returns {string}
 */
export function get_context_item_label(context_item, tree_item = null) {
  const key = get_item_key(context_item);
  const data = context_item?.data && typeof context_item.data === 'object'
    ? context_item.data
    : {}
  ;
  const block_idx = key.indexOf('#');
  const is_block = data.kind === 'block'
    || typeof data.subpath === 'string'
    || block_idx !== -1
  ;
  const source_path = typeof data.source_path === 'string' && data.source_path
    ? data.source_path
    : (block_idx === -1 ? key : key.slice(0, block_idx))
  ;
  const source_name = source_path.split('/').pop() || source_path;
  if (!is_block) return source_name;

  const subpath = typeof data.subpath === 'string'
    ? data.subpath
    : (block_idx === -1 ? '' : key.slice(block_idx + 1))
  ;
  const tree_name = String(tree_item?.name || '');
  const block_name = tree_name
    || subpath.split('#').filter(Boolean).pop()
    || ''
  ;
  if (!block_name || block_name === '#') return 'Root block';
  if (/^#?\{/.test(block_name)) {
    const item_ref = get_item_ref(context_item);
    const lines = Array.isArray(item_ref?.lines)
      ? item_ref.lines.join('-')
      : ''
    ;
    return lines ? `Lines ${lines}` : block_name;
  }
  return block_name.replace(/^#+/, '');
}

/**
 * @param {number} size
 * @param {number} total_size
 * @returns {string}
 */
export function format_size_label(size, total_size) {
  const numeric_size = Number(size);
  if (!Number.isFinite(numeric_size) || numeric_size <= 0) return '';

  const percent = Number.isFinite(total_size) && total_size > 0
    ? `${format_percent((numeric_size / total_size) * 100)}% `
    : ''
  ;
  return `${percent}(${format_bytes(numeric_size)})`;
}

/**
 * @param {number} value
 * @returns {string}
 */
function format_percent(value) {
  if (value > 0 && value < 0.1) return '<0.1';
  const precision = value >= 10 || Number.isInteger(value) ? 0 : 1;
  return Number.parseFloat(value.toFixed(precision)).toString();
}

/**
 * @param {number} bytes
 * @returns {string}
 */
function format_bytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit_index = 0;
  while (value >= 1024 && unit_index < units.length - 1) {
    value /= 1024;
    unit_index += 1;
  }

  const precision = value >= 10 || Number.isInteger(value) ? 0 : 1;
  return `${Number.parseFloat(value.toFixed(precision))} ${units[unit_index]}`;
}
