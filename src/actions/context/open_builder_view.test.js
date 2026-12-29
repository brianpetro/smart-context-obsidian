import test from 'node:test';
import assert from 'node:assert/strict';
import { context_open_builder_view, menus } from './open_builder_view.js';
import { ContextBuilderView } from '../../views/context_builder_view.js';
import { create_builder_fixture } from '../../test_support/context_builder.js';

test('review action opens the same Context and honors background handoff', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await context_open_builder_view.call(fixture.ctx, { active: false, menu_ctx: {} });
  assert.equal(view.smart_context, fixture.ctx);
  assert.equal(fixture.calls.some((call) => call[0] === 'reveal'), false);
  assert.equal(fixture.calls.includes('expand'), true);
  assert.equal(await context_open_builder_view.call(fixture.ctx), view);
  assert.equal(fixture.calls.some((call) => call[0] === 'reveal'), true);
});

test('review action menu is hidden only on the review view', () => {
  const menu = menus['smart_context:action_menu'];
  assert.equal(menu.when.call({ params: {} }), true);
  assert.equal(menu.when.call({ params: { surface: 'context_builder' } }), true);
  assert.equal(menu.when.call({ params: { surface: 'context_builder_view' } }), false);
});

test('review action rejects a failed workspace open without claiming handoff', async (t) => {
  const fixture = create_builder_fixture(t);
  fixture.workspace.getRightLeaf = () => ({ async setViewState() { throw new Error('workspace failed'); } });
  await assert.rejects(() => context_open_builder_view.call(fixture.ctx), { message: 'workspace failed' });
  assert.equal(fixture.calls.includes('expand'), false);
});

test('review view uses the inherited registration contract without another automatic command', (t) => {
  const fixture = create_builder_fixture(t);
  const registrations = [];
  fixture.plugin.registerView = (type, factory) => registrations.push({ type, factory });
  fixture.plugin.register = () => {};
  fixture.plugin.addCommand = () => assert.fail('registration must not add a duplicate command');
  const registration = ContextBuilderView.register_item_view(fixture.plugin, { skip_command_registration: true });
  assert.equal(registrations.length, 1);
  assert.equal(registrations[0].type, 'smart-context-builder');
  assert.deepEqual(registration, {
    method_name: 'context_builder', open_method_name: 'open_context_builder', event_name: 'context_builder:open',
  });
});
