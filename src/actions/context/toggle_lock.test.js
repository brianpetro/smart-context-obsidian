import test from 'ava';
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

test('the instance action toggles the effective Boolean and queues only the lock change', (t) => {
  const { context, events } = fixture('true');
  const items = context.data.context_items;
  t.deepEqual(context.actions.context_toggle_lock({ event_source: 'test.ui' }), { locked: true });
  t.true(context.data.locked);
  t.true(context._queue_save);
  t.is(context.data.description, 'Keep this');
  t.is(context.data.context_items, items);
  t.deepEqual(events[0], { event: 'context:updated', payload: { locked: true, updated: ['locked'], event_source: 'test.ui' } });
  t.deepEqual(context.actions.context_toggle_lock(), { locked: false });
  t.false(context.data.locked);
});

test('the registered menu uses the same action and reflects the current lock without an external Tool', async (t) => {
  const { context, env } = fixture(false);
  const menu = () => resolve_menu_actions(env, 'smart_context:action_menu', context);
  t.is(menu()[0].title, 'Lock direct updates');
  t.is(menu()[0].icon, 'lock');
  await menu()[0].run();
  t.true(context.data.locked);
  t.is(menu()[0].title, 'Unlock direct updates');
  t.is(menu()[0].icon, 'lock-open');
  t.false(toggle_lock.tool);
  await menu()[0].run();
  t.false(context.data.locked);
});

for (const unavailable of ['deleted', 'replaced']) {
  test(`a ${unavailable} Context cannot be toggled by an old menu`, (t) => {
    const { context, env, events } = fixture(false);
    const action = context.actions.context_toggle_lock;
    if (unavailable === 'deleted') context.deleted = true;
    else env.smart_contexts.get = () => ({ data: { key: context.key } });
    t.throws(action, { message: /no longer available/ });
    t.false(context.data.locked);
    t.falsy(context._queue_save);
    t.deepEqual(events, []);
    t.deepEqual(resolve_menu_actions(env, 'smart_context:action_menu', context), []);
  });
}
