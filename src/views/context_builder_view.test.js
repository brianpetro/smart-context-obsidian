import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartContext } from 'obsidian-smart-env/src/items/smart_context.js';
import { context_add_items } from 'obsidian-smart-env/src/actions/context/add_items.js';
import { SMART_DRAG_DATA_TYPE, write_smart_drag_data } from 'obsidian-smart-env/src/utils/smart_drag_drop.js';
import { ContextBuilderView, CONTEXT_BUILDER_VIEW_TYPE } from './context_builder_view.js';
import { create_builder_fixture, deferred } from '../test_support/context_builder.js';
import { render as render_summary } from '../components/smart-context/builder_summary.js';

const open_view = (fixture, ctx = fixture.ctx, params = {}) => ContextBuilderView.open(
  fixture.workspace, { smart_context: ctx, ...params },
);

test('review view binds the exact unnamed Context and composes the configured review components', async (t) => {
  const fixture = create_builder_fixture(t, { is_pro: true });
  // Live identity must not depend on finding an already-persisted row.
  fixture.contexts.delete(fixture.ctx.key);
  const view = await open_view(fixture);
  assert.equal(view.smart_context, fixture.ctx);
  assert.equal(view.getViewType(), CONTEXT_BUILDER_VIEW_TYPE);
  assert.equal(view.builder.classList.contains('sc-context-builder-view'), true);
  assert.deepEqual(fixture.renders.map((entry) => entry.key), [
    'smart_context_builder', 'smart_context_builder_view_header', 'smart_context_builder_tree', 'smart_context_rules_list',
    'smart_context_builder_summary', 'smart_context_builder_primary_control',
  ]);
  assert.equal(fixture.renders.every((entry) => entry.ctx === fixture.ctx), true);
  assert.equal(fixture.renders.every((entry) => entry.params.surface === 'context_builder_view'), true);
  assert.equal(fixture.renders.every((entry) => !Object.hasOwn(entry.params, 'view')), true);
  assert.equal(fixture.calls.includes('right'), true);
  assert.equal(fixture.calls.includes('deferred_load'), true);
  assert.equal(fixture.calls.some((call) => call[0] === 'suggestions'), false);
});

test('reopening the same Context reuses the view and mounted tree with its review position', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const builder = view.builder;
  const tree = fixture.renders.find((entry) => entry.key === 'smart_context_builder_tree');
  builder.querySelector('.sc-context-builder-review').scrollTop = 87;
  assert.equal(await open_view(fixture), view);
  assert.equal(view.builder, builder);
  assert.equal(fixture.renders.filter((entry) => entry.key === tree.key).length, 1);
  assert.deepEqual(view.getState(), { context_key: fixture.ctx.key, scroll_top: 87 });
  assert.equal(fixture.calls.filter((call) => call === 'right').length, 1);
});

test('switching Contexts replaces only the review surface and removes the old subscriptions', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const previous = view.builder;
  const second = fixture.create_context('second', { name: 'Second' });
  const count_before = fixture.listeners.get('context:updated').size;
  previous.querySelector('.sc-context-builder-review').scrollTop = 50;
  assert.equal(await open_view(fixture, second), view);
  assert.equal(view.smart_context, second);
  assert.equal(previous.isConnected, false);
  assert.equal(fixture.listeners.get('context:updated').size, count_before);
  assert.equal(view.getState().scroll_top, 0);
  fixture.ctx.deleted = true;
  fixture.ctx.emit_event('context:deleted');
  assert.equal(view.smart_context, second);
  assert.equal(view.builder.querySelector('input').value, 'Second');
});

test('view restoration stores only identity and scroll, and deleted Contexts do not resurrect', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  await view.setState({ context_key: fixture.ctx.key, scroll_top: 12, context_items: { private: true } }, {});
  assert.deepEqual(Object.keys(view.getState()), ['context_key', 'scroll_top']);
  fixture.ctx.deleted = true;
  fixture.ctx.emit_event('context:deleted');
  await fixture.settle();
  assert.equal(view.smart_context, null);
  assert.equal(view.builder, null);
  assert.match(view.container.children[0].textContent, /unavailable/);
  await view.setState({ context_key: 'missing', scroll_top: 33 }, {});
  assert.equal(view.smart_context, null);
  assert.deepEqual(view.getState(), { context_key: 'missing', scroll_top: 33 });
  assert.equal(fixture.listeners.get('context:updated').size, 0);
});

test('a restored named Context resolves by key and restores its review scroll', async (t) => {
  const fixture = create_builder_fixture(t, { data: { name: 'Saved review' } });
  const view = await ContextBuilderView.open(fixture.workspace, {
    state: { context_key: fixture.ctx.key, scroll_top: 42 },
  });
  assert.equal(view.smart_context, fixture.ctx);
  assert.equal(view.getState().scroll_top, 42);
  assert.equal(view.builder.querySelector('input').value, 'Saved review');
});

test('review source opening focuses a document leaf and preserves the original event', async (t) => {
  const fixture = create_builder_fixture(t);
  const source_leaf = fixture.workspace.getLeaf('tab');
  fixture.workspace.setActiveLeaf(source_leaf, { focus: true });
  const view = await open_view(fixture);
  const event = { ctrlKey: true, altKey: true };
  const item = fixture.ctx.context_items.filter()[0];
  await view.open_item(item, event);
  const active = fixture.calls.filter((call) => call[0] === 'active').at(-1);
  assert.equal(active[1], source_leaf);
  assert.deepEqual(active[2], { focus: true });
  assert.deepEqual(fixture.calls.at(-1), ['source', 'a.md', event]);
  assert.ok(view.builder);
});

test('mobile review uses a reusable document tab and never replaces itself with a source', async (t) => {
  const fixture = create_builder_fixture(t, { mobile: true });
  const view = await open_view(fixture);
  assert.equal(fixture.calls.includes('right'), false);
  assert.equal(fixture.calls.includes('expand'), false);
  assert.equal(fixture.workspace.recent, view.leaf);
  await view.open_item(fixture.ctx.context_items.filter()[0], {});
  assert.notEqual(fixture.workspace.recent, view.leaf);
  assert.equal(await open_view(fixture), view);
  assert.ok(view.builder);
  assert.equal(fixture.leaves.length, 2);
});

test('closing during review rendering disposes the late surface without mounting it', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const pending = deferred();
  const late = fixture.builder_element();
  const second = fixture.create_context('second');
  fixture.env.smart_components.render_component = () => pending.promise;
  view.smart_context = second;
  const rendering = view.render_view();
  await view.onClose();
  pending.resolve(late);
  assert.equal(await rendering, false);
  assert.equal(late.dataset.contextBuilderDisposed, 'true');
  assert.equal(view.builder, null);
  assert.equal(view.container.children.length, 0);
  assert.equal(await view.render_view(), false);
});

test('late render completion cannot replace a newer Context surface', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const pending = deferred();
  const render_component = fixture.env.smart_components.render_component;
  const delayed_ctx = fixture.create_context('delayed');
  const next_ctx = fixture.create_context('next');
  fixture.env.smart_components.render_component = (key, ctx, params) => {
    if (key === 'smart_context_builder' && ctx === delayed_ctx) return pending.promise;
    return render_component(key, ctx, params);
  };
  view.smart_context = delayed_ctx;
  const delayed_render = view.render_view();
  view.smart_context = next_ctx;
  assert.equal(await view.render_view(), true);
  const next_builder = view.builder;
  pending.resolve(fixture.builder_element());
  assert.equal(await delayed_render, false);
  assert.equal(view.builder, next_builder);
  assert.equal(view.smart_context, next_ctx);
});

test('render failure remains visible and retry can use the same Context', async (t) => {
  const fixture = create_builder_fixture(t);
  const render_component = fixture.env.smart_components.render_component;
  fixture.env.smart_components.render_component = () => { throw new Error('render failed'); };
  assert.equal(await open_view(fixture), null);
  const view = fixture.leaves[0].view;
  assert.match(view.container.children[0].textContent, /could not render/);
  assert.equal(view.builder, null);
  assert.equal(fixture.notifications.length > 0, true);
  fixture.env.smart_components.render_component = render_component;
  assert.equal(await view.render_view(), true);
  assert.equal(view.smart_context, fixture.ctx);
  assert.ok(view.builder);
});

test('close during initialization prevents later DOM and hover registrations', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const pending = deferred();
  view.initializing = null;
  view.render_mobile_status_bar = () => pending.promise;
  const initializing = view.initialize();
  await fixture.settle();
  await view.onClose();
  const count = fixture.calls.filter((call) => call === 'register_hover').length;
  pending.resolve();
  await initializing;
  assert.equal(fixture.calls.filter((call) => call === 'register_hover').length, count);
  assert.equal(view.container.children.length, 0);
});

test('closed view rejects source navigation and repeated close leaves no Context subscriptions', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  await view.onClose();
  const count = fixture.calls.length;
  assert.equal(await view.open_item(fixture.ctx.context_items.filter()[0], {}), false);
  assert.equal(fixture.calls.length, count);
  await view.onClose();
  for (const key of ['context:updated', 'context:deleted', 'context:named', 'context:renamed']) {
    assert.equal(fixture.listeners.get(key)?.size || 0, 0);
  }
});

test('a later open supersedes a slow earlier request instead of returning the wrong Context', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const pending = deferred();
  const second = fixture.create_context('second');
  const third = fixture.create_context('third');
  const render_component = fixture.env.smart_components.render_component;
  fixture.env.smart_components.render_component = (key, ctx, params) => {
    if (key === 'smart_context_builder' && ctx === second) return pending.promise;
    return render_component(key, ctx, params);
  };
  const earlier = open_view(fixture, second);
  await fixture.settle();
  assert.equal(await open_view(fixture, third), view);
  pending.resolve(fixture.builder_element());
  assert.equal(await earlier, null);
  assert.equal(view.smart_context, third);
  assert.equal(view.getState().context_key, 'third');
});

test('same-Context view state restoration updates the mounted scroll without rerendering', async (t) => {
  const fixture = create_builder_fixture(t);
  const view = await open_view(fixture);
  const builder = view.builder;
  await view.setState({ context_key: fixture.ctx.key, scroll_top: 73 }, {});
  assert.equal(view.builder, builder);
  assert.equal(view.getState().scroll_top, 73);
});

function data_transfer(data = {}) {
  return {
    data: { ...data }, files: [],
    get types() { return Object.keys(this.data); },
    getData(type) { return this.data[type] || ''; },
    setData(type, value) { this.data[type] = value; },
  };
}

/** Real shared native/Smart resolver and Core add mutation; no filesystem IO. */
function prepare_drop(fixture, ctx = fixture.ctx) {
  const items = Object.fromEntries(['Projects/Alpha.md', 'Projects/Nested/Beta.md', 'ProjectsExtra/Other.md'].map((key) => [key, {
    key, collection_key: 'smart_sources',
  }]));
  fixture.env.smart_sources = {
    items,
    fs: { base_path: '/vault', file_paths: [...Object.keys(items), 'Images/Diagram.png', 'Files/Reference.pdf'], folder_paths: ['Projects', 'Projects/Nested', 'ProjectsExtra'] },
    get(key) { return items[key]; },
    filter({ key_starts_with }) { return Object.values(items).filter((item) => item.key.startsWith(key_starts_with)); },
  };
  fixture.env.smart_blocks = { get(key) {
    return key === 'Projects/Alpha.md#Heading' ? { key, collection_key: 'smart_blocks' } : null;
  } };
  ctx.add_item = SmartContext.prototype.add_item;
  ctx.add_items = SmartContext.prototype.add_items;
  const additions = [];
  ctx.actions.context_add_items = (params) => {
    additions.push(params);
    return context_add_items.call(ctx, params);
  };
  return additions;
}

test('native navigator file/URI batches add once through the configured action and refresh the same view', async (t) => {
  const fixture = create_builder_fixture(t, { data: { context_items: {} } });
  const additions = prepare_drop(fixture);
  const original_render = fixture.env.smart_components.render_component;
  fixture.env.smart_components.render_component = (key, ctx, params) => key === 'smart_context_builder_summary'
    ? render_summary.call(fixture.smart_view, ctx, params)
    : original_render(key, ctx, params)
  ;
  const view = await open_view(fixture);
  const builder = view.builder;
  assert.equal(builder.querySelector('.sc-context-builder-empty').hidden, false);
  const transfer = data_transfer({
    'text/plain': 'Projects/Alpha.md\nProjects/Alpha.md',
    'text/uri-list': 'obsidian://open?vault=Notes&file=Projects%2FNested%2FBeta',
  });
  let prevented = false, stopped = false;
  await builder.dispatch('drop', {
    dataTransfer: transfer,
    preventDefault() { prevented = true; }, stopPropagation() { stopped = true; },
  });
  await fixture.frame();
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.deepEqual(additions, [{ items: ['Projects/Nested/Beta.md', 'Projects/Alpha.md'] }]);
  assert.deepEqual(Object.keys(fixture.ctx.data.context_items), additions[0].items);
  assert.equal(view.builder, builder);
  assert.ok(builder.querySelector('[data-item-key="Projects/Alpha.md"]'));
  assert.equal(fixture.notifications.length, 0);
  assert.equal(builder.querySelector('.sc-context-builder-empty').hidden, true);
  assert.equal(builder.querySelector('.sc-context-builder-tree').hidden, false);
  assert.equal(builder.querySelector('.sc-context-builder-ui-summary').children[0].textContent, '2 sources');
});

test('native folder drop expands the existing file selection contract without adding a folder rule', async (t) => {
  const fixture = create_builder_fixture(t, { is_pro: true });
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  await view.builder.dispatch('drop', { dataTransfer: data_transfer({ 'text/plain': 'Projects' }) });
  assert.deepEqual(additions, [{ items: ['Projects/Alpha.md', 'Projects/Nested/Beta.md'] }]);
  assert.equal(Object.hasOwn(fixture.ctx.data.context_items, 'Projects'), false);
  assert.equal(Object.hasOwn(fixture.ctx.data.context_items, 'ProjectsExtra/Other.md'), false);
});

test('native image/PDF paths and in-vault file-list entries keep the shared resolver behavior', async (t) => {
  const fixture = create_builder_fixture(t);
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  const transfer = data_transfer({ 'text/plain': 'Images/Diagram.png\nFiles/Reference.pdf' });
  transfer.files = [{ path: '/vault/Projects/Alpha.md' }];
  await view.builder.dispatch('drop', { dataTransfer: transfer });
  assert.deepEqual(additions[0].items, ['Projects/Alpha.md', 'Images/Diagram.png', 'Files/Reference.pdf']);
});

test('Smart source/block identities take precedence over native text and deduplicate', async (t) => {
  const fixture = create_builder_fixture(t);
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  const transfer = data_transfer({ 'text/plain': 'ProjectsExtra/Other.md' });
  const source = fixture.env.smart_sources.get('Projects/Alpha.md');
  write_smart_drag_data(transfer, [source, source, fixture.env.smart_blocks.get('Projects/Alpha.md#Heading')]);
  await view.builder.dispatch('drop', { dataTransfer: transfer });
  assert.deepEqual(additions, [{ items: ['Projects/Alpha.md', 'Projects/Alpha.md#Heading'] }]);
});

test('invalid/unsupported Smart data fails closed and never falls back to native file data', async (t) => {
  const fixture = create_builder_fixture(t);
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  const unsupported = data_transfer({ 'text/plain': 'Projects/Alpha.md' });
  write_smart_drag_data(unsupported, { collection_key: 'smart_contexts', key: fixture.ctx.key });
  for (const transfer of [
    data_transfer({ [SMART_DRAG_DATA_TYPE]: '{bad-json', 'text/plain': 'Projects/Alpha.md' }),
    unsupported,
    data_transfer({ 'text/plain': '/outside/Projects/Alpha.md' }),
    data_transfer({ 'text/plain': 'Unknown path' }),
  ]) await view.builder.dispatch('drop', { dataTransfer: transfer });
  assert.equal(additions.length, 0);
  assert.deepEqual(Object.keys(fixture.ctx.data.context_items), ['a.md']);
});

test('drag feedback uses copy, does not read protected dragover data, and resets on leave/end/blur', async (t) => {
  const fixture = create_builder_fixture(t);
  prepare_drop(fixture);
  const view = await open_view(fixture);
  const transfer = { getData() { throw new Error('Protected until drop'); } };
  await view.builder.dispatch('dragenter', { dataTransfer: transfer });
  assert.equal(view.builder.classList.contains('is-drag-over'), true);
  assert.equal(transfer.dropEffect, 'copy');
  await view.builder.dispatch('dragleave', { relatedTarget: view.builder.querySelector('.sc-context-builder-review') });
  assert.equal(view.builder.classList.contains('is-drag-over'), true);
  await view.builder.dispatch('dragleave');
  assert.equal(view.builder.classList.contains('is-drag-over'), false);
  for (const event_name of ['dragend', 'blur']) {
    await view.builder.dispatch('dragover', { dataTransfer: transfer });
    await fixture.doc.defaultView.dispatch(event_name);
    assert.equal(view.builder.classList.contains('is-drag-over'), false);
  }
});

test('dropping into name or description editors keeps native editing and never mutates membership', async (t) => {
  const fixture = create_builder_fixture(t);
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  for (const selector of ['.sc-context-name-input', '.sc-context-builder-description-input', '.sc-context-builder-description-actions']) {
    let prevented = false;
    const target = view.builder.querySelector(selector);
    const event = { target, dataTransfer: data_transfer({ 'text/plain': 'Projects/Alpha.md' }), preventDefault() { prevented = true; } };
    await view.builder.dispatch('dragover', event);
    await view.builder.dispatch('drop', event);
    assert.equal(prevented, false);
    assert.equal(view.builder.classList.contains('is-drag-over'), false);
  }
  assert.equal(additions.length, 0);
});

test('failed add actions report errors without inventing rollback or leaving drag feedback', async (t) => {
  const fixture = create_builder_fixture(t);
  prepare_drop(fixture);
  const view = await open_view(fixture);
  fixture.ctx.actions.context_add_items = async ({ items }) => {
    fixture.ctx.add_item(items[0]);
    throw new Error('Partial write failure');
  };
  const transfer = data_transfer({ 'text/plain': 'Projects/Alpha.md\nProjects/Nested/Beta.md' });
  await view.builder.dispatch('dragenter', { dataTransfer: transfer });
  await view.builder.dispatch('drop', { dataTransfer: transfer });
  await fixture.frame();
  assert.equal(view.builder.classList.contains('is-drag-over'), false);
  assert.ok(fixture.ctx.data.context_items['Projects/Alpha.md']);
  assert.ok(!fixture.ctx.data.context_items['Projects/Nested/Beta.md']);
  assert.equal(fixture.notifications.at(-1).event_source, 'context_builder_view.drop');
  assert.equal(fixture.notifications.at(-1).details, 'Partial write failure');
  assert.ok(view.builder.querySelector('[data-item-key="Projects/Alpha.md"]'));
});

test('closing or switching views removes drop handlers, window listeners and stale mutation callbacks', async (t) => {
  const fixture = create_builder_fixture(t);
  const additions = prepare_drop(fixture);
  const view = await open_view(fixture);
  const previous = view.builder;
  const stale_drop = [...previous.listeners.get('drop')][0];
  await open_view(fixture); // reuse must not duplicate handlers
  assert.equal(previous.listeners.get('drop').size, 1);
  const second = fixture.create_context('second');
  const second_additions = prepare_drop(fixture, second);
  await open_view(fixture, second);
  assert.equal(previous.listeners.get('drop').size, 0);
  assert.equal(fixture.doc.defaultView.listeners.get('blur').size, 1);
  const event = { target: previous, dataTransfer: data_transfer({ 'text/plain': 'Projects/Alpha.md' }) };
  await stale_drop(event);
  assert.equal(additions.length, 0);
  const mounted = view.builder;
  await mounted.dispatch('drop', { dataTransfer: event.dataTransfer });
  assert.equal(second_additions.length, 1);
  await view.onClose();
  assert.equal(mounted.listeners.get('drop').size, 0);
  assert.equal(fixture.doc.defaultView.listeners.get('blur').size, 0);
  assert.equal(fixture.doc.defaultView.listeners.get('dragend').size, 0);
});

test('an accepted asynchronous drop remains bound to the originating Context across a switch', async (t) => {
  const fixture = create_builder_fixture(t);
  prepare_drop(fixture);
  const pending = deferred();
  fixture.ctx.actions.context_add_items = async (params) => {
    await pending.promise;
    context_add_items.call(fixture.ctx, params);
  };
  const view = await open_view(fixture);
  const dropping = view.builder.dispatch('drop', { dataTransfer: data_transfer({ 'text/plain': 'Projects/Alpha.md' }) });
  const second = fixture.create_context('second');
  await open_view(fixture, second);
  pending.resolve();
  await dropping;
  assert.ok(fixture.ctx.data.context_items['Projects/Alpha.md']);
  assert.ok(!second.data.context_items['Projects/Alpha.md']);
  assert.equal(view.smart_context, second);
});
