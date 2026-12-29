import test from 'node:test';
import assert from 'node:assert/strict';
import {
  build_copy_context_depth_filter,
  is_copy_context_depth_available,
} from '../../utils/copy_context_depth.js';
import {
  action_scope as copy_at_depth_action_scope,
  context_copy_at_depth,
  menus as copy_at_depth_menus,
} from './copy_at_depth.js';
import {
  context_open_copy_depth_selector,
  menus as depth_selector_menus,
} from './open_copy_depth_selector.js';

const copy_depth_menu_key = 'smart_context:copy_depth_menu';

function build_context(items = []) {
  const ctx = {
    env: {
      config: {
        actions: {},
        modals: {},
      },
    },
    collection: null,
    actions: {},
    context_items: {
      filter(filter) {
        return typeof filter === 'function'
          ? items.filter(filter)
          : [...items]
        ;
      },
    },
  };
  ctx.collection = {
    env: ctx.env,
  };
  return ctx;
}

function build_depth_menu_items(spec, ctx) {
  const runs = [];
  const create_menu = () => ({
    items: [],
    addItem(callback) {
      const item = {
        title: '',
        icon: '',
        disabled: false,
        submenu: null,
        on_click: null,
        setTitle(title) {
          this.title = title;
          return this;
        },
        setIcon(icon) {
          this.icon = icon;
          return this;
        },
        setDisabled(disabled) {
          this.disabled = Boolean(disabled);
          return this;
        },
        setSubmenu() {
          this.submenu = create_menu();
          return this.submenu;
        },
        onClick(on_click) {
          this.on_click = on_click;
          return this;
        },
      };
      callback(item);
      this.items.push(item);
    },
  });
  const menu = create_menu();
  const menu_ctx = {
    menu,
    scope: ctx,
    async run(params) {
      runs.push(params);
      return true;
    },
  };

  spec.build.call(menu_ctx);
  return {
    items: menu.items,
    runs,
  };
}

test('copy-depth availability uses the active context maximum depth', () => {
  const ctx = build_context([
    { key: 'root', data: { d: 0 } },
    { key: 'out-1', data: { d: 1 } },
    { key: 'in-3', data: { d: 3, inlink: true } },
    { key: 'media-5', data: { d: 5 }, is_media: true },
  ]);

  assert.equal(is_copy_context_depth_available(ctx, 0), true);
  assert.equal(is_copy_context_depth_available(ctx, 1), true);
  assert.equal(is_copy_context_depth_available(ctx, 2), true);
  assert.equal(is_copy_context_depth_available(ctx, 3), true);
  assert.equal(is_copy_context_depth_available(ctx, 4), true);
  assert.equal(is_copy_context_depth_available(ctx, 5), true);
  assert.equal(is_copy_context_depth_available(ctx, 6), false);
  assert.equal(is_copy_context_depth_available(ctx, -1), false);
  assert.equal(is_copy_context_depth_available(build_context(), 0), false);
});

test('Core copy-at-depth action routes text, ZIP, and tree output through the supplied context', async () => {
  const text_calls = [];
  const zip_calls = [];
  const tree_calls = [];
  const ctx = build_context([
    { key: 'root', data: { d: 0 } },
  ]);
  ctx.actions.context_copy_to_clipboard = async (params) => {
    text_calls.push(params);
    return true;
  };
  ctx.actions.context_export_zip = async (params) => {
    zip_calls.push(params);
    return true;
  };
  ctx.actions.context_copy_link_tree = async (params) => {
    tree_calls.push(params);
    return true;
  };

  const event_source =
    'menu:smart_context:copy_depth_menu:context_copy_at_depth';
  const exclusions = {
    'Excluded.md': {
      key: 'Excluded.md',
    },
  };
  const copied = await context_copy_at_depth.call(ctx, {
    max_depth: 2,
    event_source,
    exclusions,
    filter(item) {
      return item?.key !== 'user-filtered';
    },
    action_key: 'context_copy_at_depth',
    click_args: [],
    click_event: {},
    menu_ctx: {},
    menu_key: copy_depth_menu_key,
  });

  assert.equal(copied, true);
  assert.equal(text_calls.length, 1);
  assert.equal(text_calls[0].event_source, event_source);
  assert.equal(text_calls[0].exclusions, exclusions);
  assert.equal(text_calls[0].max_depth, 2);
  assert.equal(text_calls[0].include_inlinks, false);
  assert.equal(text_calls[0].with_media, false);
  assert.equal(Object.prototype.hasOwnProperty.call(text_calls[0], 'action_key'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(text_calls[0], 'click_args'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(text_calls[0], 'click_event'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(text_calls[0], 'menu_ctx'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(text_calls[0], 'menu_key'), false);

  const filter = text_calls[0].filter;
  assert.equal(filter({ key: 'root', data: { d: 0 } }), true);
  assert.equal(filter({ key: 'out-2', data: { d: 2 } }), true);
  assert.equal(filter({ key: 'out-3', data: { d: 3 } }), false);
  assert.equal(filter({ key: 'in-1', data: { d: 1, inlink: true } }), false);
  assert.equal(filter({ key: 'media', data: { d: 0 }, is_media: true }), false);
  assert.equal(filter({ key: 'user-filtered', data: { d: 0 } }), false);

  assert.equal(await context_copy_at_depth.call(ctx, {
    max_depth: 2,
    include_inlinks: true,
    copy_type: 'zip',
  }), true);
  assert.equal(zip_calls.length, 1);
  assert.equal(zip_calls[0].include_inlinks, true);
  assert.equal(Object.prototype.hasOwnProperty.call(zip_calls[0], 'with_media'), false);
  assert.equal(zip_calls[0].filter({
    key: 'in-1',
    data: { d: 1, inlink: true },
  }), true);
  assert.equal(zip_calls[0].filter({
    key: 'media',
    data: { d: 2 },
    is_media: true,
  }), true);

  assert.equal(await context_copy_at_depth.call(ctx, {
    max_depth: 1,
    copy_type: 'tree',
  }), true);
  assert.equal(tree_calls.length, 1);
  assert.equal(tree_calls[0].include_inlinks, false);
  assert.equal(tree_calls[0].filter({
    key: 'media',
    data: { d: 1 },
    is_media: true,
  }), true);
  assert.equal(tree_calls[0].filter({
    key: 'in-1',
    data: { d: 1, inlink: true },
  }), false);

  assert.equal(await context_copy_at_depth.call(ctx, {
    max_depth: 1,
    copy_type: 'unsupported',
  }), false);

  assert.equal(await context_copy_at_depth.call(ctx, {
    max_depth: 3,
  }), false);
  assert.equal(text_calls.length, 1);
  assert.equal(zip_calls.length, 1);
  assert.equal(tree_calls.length, 1);
});

test('Core copy-at-depth placement exposes output submenus for both policies through depth 2', async () => {
  const ctx = build_context([
    { key: 'root', data: { d: 0 } },
    { key: 'out-1', data: { d: 1 } },
    { key: 'out-2', data: { d: 2 } },
    { key: 'in-3', data: { d: 3, inlink: true } },
  ]);
  ctx.actions.context_export_zip = () => true;
  const spec = copy_at_depth_menus[copy_depth_menu_key];
  const {
    items,
    runs,
  } = build_depth_menu_items(spec, ctx);

  assert.deepEqual(copy_at_depth_action_scope, {
    type: 'item',
    collection_key: 'smart_contexts',
    item_arg: 'context_key',
  });
  assert.equal(spec.when.call({ scope: ctx }), true);
  assert.deepEqual(
    items.map((item) => item.title),
    [
      'Depth 0 - current note',
      'Depth 1 - outlinks only',
      'Depth 1 - include backlinks',
      'Depth 2 - outlinks only',
      'Depth 2 - include backlinks',
    ],
  );
  assert.equal(items.some((item) => item.title.startsWith('Depth 3')), false);
  assert.equal(items.every((item) => item.submenu), true);
  assert.equal(items.every((item) => !item.disabled), true);
  assert.equal(items.every((item) => {
    return item.submenu.items.map((copy_item) => copy_item.title).join('|')
      === 'Copy text|Copy ZIP|Copy link tree'
    ;
  }), true);

  const depth_2_backlinks = items.find((item) => {
    return item.title === 'Depth 2 - include backlinks';
  });
  assert.ok(depth_2_backlinks);
  const copy_zip = depth_2_backlinks.submenu.items.find((item) => {
    return item.title === 'Copy ZIP';
  });
  assert.ok(copy_zip);
  assert.equal(await copy_zip.on_click(), true);
  assert.deepEqual(runs, [
    {
      max_depth: 2,
      include_inlinks: true,
      copy_type: 'zip',
    },
  ]);

  const core_only_ctx = build_context([
    { key: 'root', data: { d: 0 } },
  ]);
  const core_only_menu = build_depth_menu_items(spec, core_only_ctx);
  assert.deepEqual(
    core_only_menu.items[0].submenu.items.map((item) => item.title),
    [
      'Copy text',
      'Copy link tree',
    ],
  );
});

test('copy-depth filter validates depth and combines a caller filter', () => {
  assert.throws(
    () => build_copy_context_depth_filter({ max_depth: -1 }),
    TypeError,
  );

  const filter = build_copy_context_depth_filter({
    max_depth: 1,
    include_inlinks: true,
    filter(item) {
      return item?.key !== 'skip';
    },
  });

  assert.equal(filter({ key: 'in', data: { d: 1, inlink: true } }), true);
  assert.equal(filter({ key: 'deep', data: { d: 2 } }), false);
  assert.equal(filter({ key: 'skip', data: { d: 0 } }), false);

  const media_filter = build_copy_context_depth_filter({
    max_depth: 1,
    include_media: true,
  });
  assert.equal(media_filter({
    key: 'media',
    data: { d: 1 },
    is_media: true,
  }), true);
});

test('choose-link-depth depth-menu action opens the configured selector on the exact context', () => {
  const opened = [];
  class CopyContextModal {
    constructor(ctx) {
      this.ctx = ctx;
    }

    open() {
      opened.push(this.ctx);
    }
  }

  const ctx = build_context([
    { key: 'root', data: { d: 0 } },
  ]);
  ctx.env.config.modals.copy_context_modal = {
    class: CopyContextModal,
  };

  const spec = depth_selector_menus[copy_depth_menu_key];
  assert.equal(depth_selector_menus['smart_context:copy_menu'], undefined);
  assert.equal(spec.title, 'Choose link depth...');
  assert.equal(spec.order, -1);
  assert.equal(spec.order < copy_at_depth_menus[copy_depth_menu_key].order, true);
  assert.equal(spec.when.call({ scope: ctx }), true);
  assert.equal(context_open_copy_depth_selector.call(ctx), true);
  assert.deepEqual(opened, [ctx]);
});

test('copy-at-depth placement composes its configured variants into a submenu', () => {
  const calls = [];
  const submenu = {
    items: [],
  };
  const item = {
    title: '',
    icon: '',
    disabled: false,
    setTitle(title) {
      this.title = title;
      return this;
    },
    setIcon(icon) {
      this.icon = icon;
      return this;
    },
    setSubmenu() {
      return submenu;
    },
    setDisabled(disabled) {
      this.disabled = disabled;
      return this;
    },
  };
  const menu = {
    addItem(callback) {
      callback(item);
    },
  };
  const ctx = build_context([
    { key: 'root', data: { d: 0 } },
  ]);
  const params = {
    origin: 'ribbon',
  };
  const env = {
    build_menu(menu_key, supplied_menu, scope, supplied_params) {
      calls.push({
        menu_key,
        menu: supplied_menu,
        scope,
        params: supplied_params,
      });
      supplied_menu.items.push({
        action_key: 'context_copy_at_depth',
      });
    },
  };
  const menu_ctx = {
    env,
    menu,
    scope: ctx,
    params,
  };
  const spec = copy_at_depth_menus['smart_context:copy_menu'];

  assert.equal(spec.when.call({
    ...menu_ctx,
    params: {
      ...params,
      include_copy_depth_submenu: false,
    },
  }), false);
  assert.equal(spec.when.call(menu_ctx), true);
  spec.build.call(menu_ctx);

  assert.equal(item.title, 'Copy by depth');
  assert.equal(item.icon, 'git-branch');
  assert.equal(item.disabled, false);
  assert.deepEqual(calls, [
    {
      menu_key: copy_depth_menu_key,
      menu: submenu,
      scope: ctx,
      params,
    },
  ]);
});
