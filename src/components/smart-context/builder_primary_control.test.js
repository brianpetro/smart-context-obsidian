import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve_primary_control } from './builder_primary_control.js';

const action = (params = {}) => ({
  action_key: params.action_key || 'copy_text',
  disabled: params.disabled === true,
  menu_only: params.menu_only === true,
  order: params.order || 0,
  run: params.run || (() => true),
});

test('empty context resolves Add sources', () => {
  const state = resolve_primary_control({ item_count: 0 });

  assert.equal(state.intent, 'add_sources');
  assert.equal(state.mode, 'direct');
  assert.equal(state.label, 'Add sources');
});

test('one runnable copy action resolves a direct primary action', () => {
  const copy_action = action();
  const state = resolve_primary_control({ item_count: 1 }, {
    copy_actions: [copy_action],
  });

  assert.equal(state.intent, 'copy_context');
  assert.equal(state.mode, 'direct');
  assert.equal(state.primary_action, copy_action);
});

test('multiple visible actions resolve a split button', () => {
  const first = action({ action_key: 'copy_text' });
  const second = action({ action_key: 'copy_tree' });
  const state = resolve_primary_control({ item_count: 1 }, {
    copy_actions: [first, second],
  });

  assert.equal(state.mode, 'split');
  assert.equal(state.primary_action, first);
  assert.equal(state.copy_actions.length, 2);
});

test('disabled and menu-only actions cannot become primary', () => {
  const disabled = action({ action_key: 'disabled', disabled: true });
  const menu_only = action({ action_key: 'submenu', menu_only: true });
  const enabled = action({ action_key: 'enabled' });
  const state = resolve_primary_control({ item_count: 1 }, {
    copy_actions: [disabled, menu_only, enabled],
  });

  assert.equal(state.primary_action, enabled);
});

test('menu-only actions remain available as copy options', () => {
  const menu_only = action({ action_key: 'submenu', menu_only: true });
  const state = resolve_primary_control({ item_count: 1 }, {
    copy_actions: [menu_only],
  });

  assert.equal(state.intent, 'copy_options');
  assert.equal(state.mode, 'menu');
  assert.equal(state.primary_action, null);
});

test('copy capability is unavailable only when no copy actions exist', () => {
  const state = resolve_primary_control({ item_count: 1 }, {
    copy_actions: [],
  });

  assert.equal(state.intent, 'copy_unavailable');
  assert.equal(state.mode, 'none');
});

test('resolved source count can mark an empty expanded selection', () => {
  const state = resolve_primary_control({ item_count: 1 }, {
    source_count: 0,
    copy_actions: [action()],
  });

  assert.equal(state.intent, 'add_sources');
  assert.equal(state.mode, 'direct');
});
