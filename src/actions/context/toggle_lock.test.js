import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartContext } from 'smart-contexts';
import { resolve_menu_actions } from 'obsidian-smart-env/src/utils/menu_actions.js';
import * as toggle_lock from './toggle_lock.js';

function fixture(locked) {
  const events = [];
  const env = { opts: {}, config: { actions: {
    context_toggle_lock: { ...toggle_lock, action: toggle_lock.context_toggle_lock },
  } } };
  const context = Object.create(SmartContext.prototype);
  Object.defineProperties(context, {
    env: { value: env },
    data: { value: { key: 'launch', name: 'Launch', locked, context_items: {}, description: 'Keep this' } },
    emit_event: { value(event, payload) { events.push({ event, payload }); } },
  });
  env.smart_contexts = { get(key) { return key === context.key ? context : null; }, queue_save() {} };
  return { context, env, events };
}

test('the instance action toggles the effective Boolean and queues only the lock change', () => {
  const { context, events } = fixture('true');
  const items = context.data.context_items;
  assert.deepEqual(context.actions.context_toggle_lock({ event_source: 'test.ui' }), { locked: true });
  assert.equal(context.data.locked, true);
  assert.equal(context._queue_save, true);
  assert.equal(context.data.description, 'Keep this');
  assert.equal(context.data.context_items, items);
  assert.deepEqual(events[0], { event: 'context:updated', payload: { locked: true, updated: ['locked'], event_source: 'test.ui' } });
  assert.deepEqual(context.actions.context_toggle_lock(), { locked: false });
  assert.equal(context.data.locked, false);
});

test('the registered menu uses the same action and reflects the current lock without an external Tool', async () => {
  const { context, env } = fixture(false);
  const menu = () => resolve_menu_actions(env, 'smart_context:action_menu', context);
  assert.equal(menu()[0].title, 'Lock direct updates');
  assert.equal(menu()[0].icon, 'lock');
  await menu()[0].run();
  assert.equal(context.data.locked, true);
  assert.equal(menu()[0].title, 'Unlock direct updates');
  assert.equal(menu()[0].icon, 'lock-open');
  assert.equal(toggle_lock.tool, false);
  await menu()[0].run();
  assert.equal(context.data.locked, false);
});

for (const unavailable of ['deleted', 'replaced']) {
  test(`a ${unavailable} Context cannot be toggled by an old menu`, () => {
    const { context, env, events } = fixture(false);
    const action = context.actions.context_toggle_lock;
    if (unavailable === 'deleted') context.deleted = true;
    else env.smart_contexts.get = () => ({ data: { key: context.key } });
    assert.throws(action, { message: /no longer available/ });
    assert.equal(context.data.locked, false);
    assert.ok(!context._queue_save);
    assert.deepEqual(events, []);
    assert.deepEqual(resolve_menu_actions(env, 'smart_context:action_menu', context), []);
  });
}
