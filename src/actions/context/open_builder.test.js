import test from 'node:test';
import assert from 'node:assert/strict';
import {
  context_open_builder,
  menus,
} from './open_builder.js';

test('context_open_builder delegates to the canonical collection Builder', () => {
  const calls = [];
  const ctx = {
    collection: {
      open_builder(received_ctx, params) {
        calls.push({ received_ctx, params });
        return true;
      },
    },
  };

  assert.equal(context_open_builder.call(ctx, {
    menu_ctx: {},
    source_mode: 'context_suggest_sources',
  }), true);
  assert.deepEqual(calls, [{
    received_ctx: ctx,
    params: {
      source_mode: 'context_suggest_sources',
      event_source: 'context_open_builder',
    },
  }]);
});

test('context_open_builder fails closed without the collection Builder', () => {
  assert.equal(context_open_builder.call({}), false);
});

test('open action hides while the Context Builder is already open', () => {
  const menu = menus['smart_context:action_menu'];

  assert.equal(menu.when.call({ params: {} }), true);
  assert.equal(menu.when.call({
    params: { surface: 'context_builder' },
  }), false);
});
