import test from 'node:test';
import assert from 'node:assert/strict';
import {
  action_scope,
  build_copy_menu,
  build_no_current_source_menu,
  get_copy_menu_position,
  get_open_copy_menu_placement_params,
  ribbon_icons,
  show_copy_menu,
} from './open_copy_current_menu.js';

function create_menu() {
  return {
    items: [],
    addItem(callback) {
      const item = {
        title: '',
        icon: '',
        disabled: false,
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
        onClick(on_click) {
          this.on_click = on_click;
          return this;
        },
      };
      callback(item);
      this.items.push(item);
      return this;
    },
    addSeparator() {
      this.items.push({ separator: true });
      return this;
    },
  };
}

test('copy-current ribbon resolves only launcher params', () => {
  const click_event = {
    clientX: 12,
    clientY: 34,
  };
  const active_view = {
    file: {
      path: 'Current.md',
    },
    editor: {
      getValue() {
        return '# Current';
      },
    },
  };
  const plugin = {
    app: {
      workspace: {
        getActiveViewOfType() {
          return active_view;
        },
        getActiveFile() {
          return active_view.file;
        },
      },
    },
  };

  const params = get_open_copy_menu_placement_params({
    plugin,
    click_event,
  });

  assert.equal(params.plugin, plugin);
  assert.equal(params.source_path, 'Current.md');
  assert.equal(params.markdown, '# Current');
  assert.equal(params.click_event, click_event);
  assert.equal(Object.prototype.hasOwnProperty.call(params, 'mode'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(params, 'max_depth'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(params, 'with_media'), false);
});

test('copy-current ribbon belongs to the menu launcher action', () => {
  assert.deepEqual(action_scope, {
    type: 'collection',
    collection_key: 'smart_sources',
  });

  const spec = ribbon_icons.copy_context;
  assert.equal(spec.icon_name, 'smart-copy-note');
  assert.equal(spec.description, 'Smart Context: Copy current');
  assert.equal(spec.description.toLowerCase().includes('depth'), false);
  assert.equal(typeof spec.register_when, 'function');
  assert.equal(typeof spec.params, 'function');
  assert.equal(typeof spec.when, 'function');
  assert.equal(spec.get_scope, undefined);
});

test('copy-current ribbon remains available without a current source', () => {
  const app = {};
  const env = {
    obsidian_app: app,
    smart_contexts: {},
    build_menu() {},
  };
  const scope = {
    env,
    get(source_path) {
      return source_path === 'Current.md'
        ? { file_type: 'md' }
        : source_path === 'Unsupported.pdf'
          ? { file_type: 'pdf' }
          : null
      ;
    },
  };
  const spec = ribbon_icons.copy_context;
  const base_ctx = {
    env,
    scope,
    params: {
      plugin: { app },
      allowed_file_types: ['md'],
    },
  };

  assert.equal(spec.when({
    ...base_ctx,
    params: {
      ...base_ctx.params,
      source_path: '',
    },
  }), true);
  assert.equal(spec.when({
    ...base_ctx,
    params: {
      ...base_ctx.params,
      source_path: 'Current.md',
    },
  }), true);
  assert.equal(spec.when({
    ...base_ctx,
    params: {
      ...base_ctx.params,
      source_path: 'Unsupported.pdf',
    },
  }), false);
});

test('build_copy_menu uses the temporary Smart Context as exact depth-menu scope', () => {
  const calls = [];
  const menu = {
    items: [],
  };
  const ctx = {
    env: {
      build_menu(menu_key, provided_menu, scope, params) {
        calls.push({
          menu_key,
          provided_menu,
          scope,
          params,
        });
        menu.items.push({ title: 'Depth 0 - current note' });
      },
    },
  };

  assert.equal(build_copy_menu(ctx, menu), menu);
  assert.deepEqual(calls, [
    {
      menu_key: 'smart_context:copy_depth_menu',
      provided_menu: menu,
      scope: ctx,
      params: {},
    },
  ]);
});

test('no-current-source menu explains the disabled copy state and opens Builder', () => {
  const calls = [];
  const opened_context = {
    key: 'new-context',
  };
  const env = {
    smart_contexts: {
      actions: {
        smart_contexts_open_new(params) {
          calls.push(params);
          return opened_context;
        },
      },
    },
  };
  const menu = create_menu();

  assert.equal(build_no_current_source_menu(env, menu, {
    event_source: 'ribbon:smart-context:copy_context',
  }), menu);
  assert.deepEqual(menu.items.map((item) => ({
    title: item.title,
    icon: item.icon,
    disabled: item.disabled,
    separator: item.separator === true,
  })), [
    {
      title: 'No source is currently open',
      icon: 'smart-copy-note',
      disabled: true,
      separator: false,
    },
    {
      title: undefined,
      icon: undefined,
      disabled: undefined,
      separator: true,
    },
    {
      title: 'Open Context Builder',
      icon: 'smart-context-builder',
      disabled: false,
      separator: false,
    },
  ]);

  assert.equal(menu.items[2].on_click(), opened_context);
  assert.deepEqual(calls, [
    {
      event_source:
        'ribbon:smart-context:copy_context:open_builder',
    },
  ]);
});

test('copy menu uses pointer coordinates and ribbon geometry fallback', () => {
  const calls = [];
  const pointer_event = {
    clientX: 12,
    clientY: 34,
    currentTarget: {
      getBoundingClientRect() {
        return {
          left: 5,
          bottom: 25,
        };
      },
    },
  };
  const menu = {
    showAtMouseEvent(event) {
      calls.push({ type: 'mouse', event });
    },
    showAtPosition(position) {
      calls.push({ type: 'position', position });
    },
  };

  const pointer_position = get_copy_menu_position(pointer_event);
  assert.deepEqual(pointer_position, {
    x: 5,
    y: 25,
  });
  assert.equal(show_copy_menu(menu, pointer_event, pointer_position), true);
  assert.deepEqual(calls, [
    {
      type: 'mouse',
      event: pointer_event,
    },
  ]);

  calls.length = 0;
  const keyboard_click = {
    clientX: 0,
    clientY: 0,
    currentTarget: pointer_event.currentTarget,
  };
  const keyboard_position = get_copy_menu_position(keyboard_click);

  assert.equal(show_copy_menu(menu, keyboard_click, keyboard_position), true);
  assert.deepEqual(calls, [
    {
      type: 'position',
      position: {
        x: 5,
        y: 25,
      },
    },
  ]);
});
