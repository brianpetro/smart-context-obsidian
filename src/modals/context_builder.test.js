import test from 'node:test';
import assert from 'node:assert/strict';
import { create_builder_fixture, deferred } from '../test_support/context_builder.js';
import { post_process as compose_builder } from '../components/smart-context/builder.js';
import { ContextBuilderModal } from './context_builder.js';
import { context_suggest_blocks } from 'obsidian-smart-env/src/actions/context-suggest/blocks.js';
import {
  dispose_unmounted_builder,
} from '../components/smart-context/builder.js';

test('Builder source modes use placed suggest actions', () => {
  const calls = [];
  const modal = {
    env: {
      config: {
        actions: {
          context_suggest_sources: {
            display_description: 'Search notes.',
          },
        },
      },
    },
    get_suggest_actions(params) {
      calls.push(params);
      return [
        {
          action_key: 'context_suggest_sources',
          title: 'Notes',
          icon: 'file-text',
          run() {},
        },
      ];
    },
  };

  const modes = ContextBuilderModal.prototype.resolve_source_modes.call(modal);

  assert.deepEqual(calls, [{ surface: 'context_builder' }]);
  assert.deepEqual(modes.map((mode) => mode.action_key), [
    'context_suggest_sources',
  ]);
  assert.equal(modes[0].label, 'Notes');
  assert.equal(modes[0].description, 'Search notes.');
  assert.equal(modes[0].placeholder, 'Search notes...');
});

test('top-level suggestion loading runs the resolved placement action', async () => {
  const run_calls = [];
  const source_mode = {
    action_key: 'context_suggest_sources',
    async run(params) {
      run_calls.push(params);
      return [];
    },
  };
  const modal = {
    _request_id: 0,
    _is_closed: false,
    _source_mode_loading: false,
    _set_custom_instructions: false,
    suggestions: null,
    source_modes: [source_mode],
    env: {
      events: {
        emit() {},
      },
    },
    get_source_mode: ContextBuilderModal.prototype.get_source_mode,
    is_request_current: ContextBuilderModal.prototype.is_request_current,
    set_default_instructions() {},
    update_suggestions_view() {},
    refresh_builder_chrome() {},
  };

  const result = await ContextBuilderModal.prototype.update_suggestions.call(
    modal,
    'context_suggest_sources',
  );

  assert.deepEqual(result, []);
  assert.deepEqual(modal.suggestions, []);
  assert.equal(run_calls.length, 1);
  assert.equal(run_calls[0].modal, modal);
  assert.equal(
    run_calls[0].event_source,
    'context_builder.suggest:context_suggest_sources',
  );
});

test('notes remain the default among explicitly placed source modes', () => {
  const modal = {
    source_modes: [
      { action_key: 'context_suggest_external' },
      { action_key: 'context_suggest_sources' },
    ],
    get_source_mode: ContextBuilderModal.prototype.get_source_mode,
  };

  assert.equal(
    ContextBuilderModal.prototype.resolve_default_source_mode.call(modal),
    'context_suggest_sources',
  );
  assert.equal(
    ContextBuilderModal.prototype.resolve_default_source_mode.call(
      modal,
      'context_suggest_external',
    ),
    'context_suggest_external',
  );
});

test('closed Builder blocks new suggestion work', async () => {
  let update_calls = 0;
  const modal = {
    _is_closed: true,
    _request_id: 4,
    _source_mode_loading: false,
    active_source_mode: 'context_suggest_sources',
    suggestions: null,
    update_suggestions() {
      update_calls += 1;
    },
  };

  assert.deepEqual(
    ContextBuilderModal.prototype.get_suggestions.call(modal),
    [],
  );
  assert.equal(
    ContextBuilderModal.prototype.is_request_current.call(modal, 4), false,
  );
  assert.deepEqual(
    await ContextBuilderModal.prototype.update_suggestions.call(
      modal,
      'context_suggest_sources',
    ),
    [],
  );
  assert.equal(update_calls, 0);
});

test('late Builder disposal cannot clear a newer chrome refresh callback', () => {
  const modal = {
    _builder_chrome_refresh: null,
    set_builder_chrome_refresh:
      ContextBuilderModal.prototype.set_builder_chrome_refresh,
    clear_builder_chrome_refresh:
      ContextBuilderModal.prototype.clear_builder_chrome_refresh,
  };
  const first_refresh = () => {};
  const second_refresh = () => {};

  modal.set_builder_chrome_refresh(first_refresh);
  modal.set_builder_chrome_refresh(second_refresh);
  modal.clear_builder_chrome_refresh(first_refresh);
  assert.equal(modal._builder_chrome_refresh, second_refresh);

  modal.clear_builder_chrome_refresh(second_refresh);
  assert.equal(modal._builder_chrome_refresh, null);
});

test('discarded Builder elements get a mounted removal lifecycle', async () => {
  let appended = null;
  let removed = 0;
  const attributes = {};
  const builder = {
    dataset: {},
    hidden: false,
    isConnected: false,
    style: {},
    ownerDocument: {
      body: {
        appendChild(element) {
          appended = element;
          element.isConnected = true;
        },
      },
    },
    setAttribute(key, value) {
      attributes[key] = value;
    },
    remove() {
      removed += 1;
      this.isConnected = false;
    },
  };

  dispose_unmounted_builder(builder);

  assert.equal(appended, builder);
  assert.equal(builder.hidden, true);
  assert.equal(builder.dataset.contextBuilderDisposed, 'true');
  assert.equal(attributes['aria-hidden'], 'true');
  assert.equal(removed, 0);

  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(removed, 1);
});

test('rerender disposes the active previous Builder before replacing it', async () => {
  let removed = 0;
  const previous_builder = {
    dataset: {},
    isConnected: true,
    remove() {
      removed += 1;
      this.isConnected = false;
    },
  };
  const next_builder = {
    dataset: {},
    isConnected: false,
  };
  const prepended = [];
  const modal = {
    _is_closed: false,
    _render_id: 0,
    _builder_container: previous_builder,
    _builder_chrome_refresh: () => {},
    source_modes: [{ action_key: 'context_suggest_sources' }],
    suggestions: [],
    _source_mode_loading: false,
    active_source_mode: 'context_suggest_sources',
    smart_context: {},
    params: {},
    origin: {},
    modalEl: {
      classList: { add() {} },
      style: {},
      querySelector() { return null; },
      prepend(builder) {
        prepended.push(builder);
      },
    },
    env: {
      smart_components: {
        async render_component() {
          return next_builder;
        },
      },
    },
    update_suggestions() {},
    show_render_error() {
      assert.fail('replacement render should not show an error');
    },
  };

  await ContextBuilderModal.prototype.render.call(modal);

  assert.equal(previous_builder.dataset.contextBuilderDisposed, 'true');
  assert.equal(removed, 1);
  assert.deepEqual(prepended, [next_builder]);
  assert.equal(modal._builder_container, next_builder);
  assert.equal(modal._builder_chrome_refresh, null);
});

test('Builder preserves established context_selector transport identity', () => {
  assert.equal(ContextBuilderModal.modal_type, 'context_selector');
  assert.equal(ContextBuilderModal.event_domain, 'context_selector');
  assert.equal(ContextBuilderModal.command_id, 'context_selector');
  assert.equal(ContextBuilderModal.modal_key, 'context_selector');
  assert.equal(ContextBuilderModal.display_text, 'Context Builder');
});

test('render failures remain on the canonical Builder surface', async () => {
  const errors = [];
  const modal = {
    _is_closed: false,
    _render_id: 0,
    _builder_container: null,
    _builder_chrome_refresh: null,
    source_modes: [{ action_key: 'context_suggest_sources' }],
    smart_context: {},
    params: {},
    origin: {},
    modalEl: {
      classList: { add() {} },
      style: {},
      querySelector() { return null; },
    },
    env: {
      smart_components: {
        async render_component() {
          throw new Error('render failed');
        },
      },
    },
    show_render_error(error) {
      errors.push(error);
    },
  };

  await ContextBuilderModal.prototype.render.call(modal);

  assert.equal(errors.length, 1);
  assert.equal(errors[0].message, 'render failed');
});

test('a late Builder render cannot replace the current modal content', async () => {
  const deferred = [];
  const prepended = [];
  const create_deferred = () => {
    let resolve;
    const promise = new Promise((next_resolve) => {
      resolve = next_resolve;
    });
    return { promise, resolve };
  };
  const first = create_deferred();
  const second = create_deferred();
  deferred.push(first, second);

  const modal = {
    _is_closed: false,
    _render_id: 0,
    _builder_container: null,
    _builder_chrome_refresh: null,
    source_modes: [{ action_key: 'context_suggest_sources' }],
    suggestions: [],
    _source_mode_loading: false,
    active_source_mode: 'context_suggest_sources',
    smart_context: {},
    params: {},
    modalEl: {
      classList: { add() {} },
      style: {},
      querySelector() { return null; },
      prepend(builder) {
        prepended.push(builder);
      },
    },
    env: {
      smart_components: {
        render_component() {
          return deferred.shift().promise;
        },
      },
    },
    show_render_error() {
      assert.fail('stale renders must not show an error');
    },
    update_suggestions() {},
    origin: {},
  };
  const first_builder = {
    dataset: {},
    removed: false,
    remove() { this.removed = true; },
  };
  const second_builder = {
    dataset: {},
    removed: false,
    remove() { this.removed = true; },
  };

  const first_render = ContextBuilderModal.prototype.render.call(modal);
  const second_render = ContextBuilderModal.prototype.render.call(modal);

  second.resolve(second_builder);
  await second_render;
  first.resolve(first_builder);
  await first_render;

  assert.deepEqual(prepended, [second_builder]);
  assert.equal(first_builder.removed, true);
  assert.equal(second_builder.removed, false);
  assert.equal(modal._builder_container, second_builder);
});

test('Builder routes plain a-z input to fuzzy search at the current selection', () => {
  const dispatched_events = [];
  const input = {
    value: 'ab',
    selectionStart: 1,
    selectionEnd: 2,
    focus_called: false,
    focus() {
      this.focus_called = true;
    },
    setRangeText(text, start, end, selection_mode) {
      this.value = `${this.value.slice(0, start)}${text}${this.value.slice(end)}`;
      this.selectionStart = start + text.length;
      this.selectionEnd = this.selectionStart;
      assert.equal(selection_mode, 'end');
    },
    dispatchEvent(event) {
      dispatched_events.push(event);
    },
  };
  const modal = {
    inputEl: input,
    focus_search: ContextBuilderModal.prototype.focus_search,
  };
  let prevented = false;

  const result = ContextBuilderModal.prototype.handle_alpha_keydown.call(modal, {
    key: 'Z',
    target: {},
    preventDefault() {
      prevented = true;
    },
  });

  assert.equal(result, false);
  assert.equal(prevented, true);
  assert.equal(input.focus_called, true);
  assert.equal(input.value, 'aZ');
  assert.equal(input.selectionStart, 2);
  assert.equal(input.selectionEnd, 2);
  assert.equal(dispatched_events.length, 1);
  assert.equal(dispatched_events[0].type, 'input');
  assert.equal(dispatched_events[0].bubbles, true);
});

test('Builder leaves name input, fuzzy input, shortcuts, and non-letters unchanged', () => {
  const input = {
    value: 'query',
    selectionStart: 5,
    selectionEnd: 5,
    focus() {
      assert.fail('ignored keys must not refocus fuzzy search');
    },
    setRangeText() {
      assert.fail('ignored keys must not change fuzzy search');
    },
    dispatchEvent() {
      assert.fail('ignored keys must not refresh fuzzy suggestions');
    },
  };
  const modal = {
    inputEl: input,
    focus_search: ContextBuilderModal.prototype.focus_search,
  };
  let prevented_count = 0;
  const name_input = {
    classList: {
      contains(class_name) {
        return class_name === 'sc-context-name-input';
      },
    },
  };
  const ignored_events = [
    { key: 'a', target: name_input },
    { key: 'a', target: input },
    { key: 'a', target: {}, ctrlKey: true },
    { key: 'a', target: {}, metaKey: true },
    { key: 'a', target: {}, altKey: true },
    { key: '1', target: {} },
  ];

  ignored_events.forEach((event) => {
    const result = ContextBuilderModal.prototype.handle_alpha_keydown.call(modal, {
      ...event,
      preventDefault() {
        prevented_count += 1;
      },
    });
    assert.equal(result, undefined);
  });

  assert.equal(prevented_count, 0);
  assert.equal(input.value, 'query');
});

test('Sections back-navigation updates the Builder mode and runs the placed Notes action', async (t) => {
  const previous_window = globalThis.window;
  globalThis.window = { setTimeout: (callback) => callback() };
  t.after(() => {
    if (previous_window === undefined) delete globalThis.window;
    else globalThis.window = previous_window;
  });

  const notes = [{ key: 'notes/a.md' }];
  const run_calls = [];
  const refreshed_modes = [];
  const modal = {
    _request_id: 0,
    _is_closed: false,
    _source_mode_loading: false,
    active_source_mode: 'context_suggest_blocks',
    last_input_value: 'section',
    inputEl: { value: 'section', placeholder: '' },
    suggestions: [],
    source_modes: [{
      action_key: 'context_suggest_sources',
      placeholder: 'Search notes...',
      async run(params) {
        run_calls.push(params);
        return notes;
      },
    }],
    env: { events: { emit: () => assert.fail('Back-navigation must not emit an error') } },
    get_source_mode: ContextBuilderModal.prototype.get_source_mode,
    is_request_current: ContextBuilderModal.prototype.is_request_current,
    set_active_source_mode: ContextBuilderModal.prototype.set_active_source_mode,
    update_suggestions: ContextBuilderModal.prototype.update_suggestions,
    apply_active_source_mode_copy() {
      this.inputEl.placeholder = this.get_source_mode(this.active_source_mode).placeholder;
    },
    refresh_builder_chrome() {
      refreshed_modes.push(this.active_source_mode);
    },
    set_default_instructions() {},
    update_suggestions_view() {},
    focus_search() {},
  };
  const ctx = {
    env: {
      smart_blocks: { items: { first: { key: 'notes/a.md#First', lines: [1, 9] } } },
    },
  };
  const [suggestion] = context_suggest_blocks.call(ctx);

  const result = await ContextBuilderModal.prototype.handle_choose_action.call(
    modal,
    suggestion,
    'arrow_left_action',
  );

  assert.equal(result, notes);
  assert.equal(modal.suggestions, notes);
  assert.equal(modal.active_source_mode, 'context_suggest_sources');
  assert.equal(modal.inputEl.value, '');
  assert.equal(modal.inputEl.placeholder, 'Search notes...');
  assert.equal(modal.last_input_value, null);
  assert.equal(run_calls.length, 1);
  assert.equal(run_calls[0].modal, modal);
  assert.equal(run_calls[0].event_source, 'context_builder.suggest:context_suggest_sources');
  assert.equal(refreshed_modes.length > 0, true);
  assert.equal(refreshed_modes.every((mode) => mode === 'context_suggest_sources'), true);
  assert.equal(modal._source_mode_loading, false);
});

test('source handoff waits for the review view, then closes before opening the source', async () => {
  const pending = deferred();
  const calls = [];
  const item = {}, event = { ctrlKey: true };
  const modal = {
    _is_closed: false,
    smart_context: { actions: { context_open_builder_view(params) { calls.push(['view', params]); return pending.promise; } } },
    close() { this._is_closed = true; calls.push('close'); },
  };
  const opening = ContextBuilderModal.prototype.open_item.call(modal, item, event);
  assert.equal(modal._is_closed, false);
  assert.equal(await ContextBuilderModal.prototype.open_item.call(modal, item, event), false);
  pending.resolve({ async open_item(received_item, received_event) { calls.push(['source', received_item, received_event]); } });
  assert.equal(await opening, true);
  assert.deepEqual(calls, [['view', { active: false }], 'close', ['source', item, event]]);
  assert.equal(modal._opening_item, false);
});

test('failed or cancelled review handoff leaves an open modal available for retry', async () => {
  const modal = {
    _is_closed: false,
    smart_context: { actions: { async context_open_builder_view() { throw new Error('view failed'); } } },
    close() { assert.fail('failed handoff must not close the modal'); },
  };
  await assert.rejects(() => ContextBuilderModal.prototype.open_item.call(modal, {}, {}), { message: 'view failed' });
  assert.equal(modal._opening_item, false);
  assert.equal(modal._is_closed, false);
  modal.smart_context.actions.context_open_builder_view = async () => null;
  assert.equal(await ContextBuilderModal.prototype.open_item.call(modal, {}, {}), false);
  assert.equal(modal._opening_item, false);
});

test('closing the modal while the review opens prevents late source navigation', async () => {
  const pending = deferred();
  const modal = {
    _is_closed: false,
    smart_context: { actions: { context_open_builder_view() { return pending.promise; } } },
    close() { assert.fail('already closed modal must not close again'); },
  };
  const opening = ContextBuilderModal.prototype.open_item.call(modal, {}, {});
  modal._is_closed = true;
  pending.resolve({ open_item() { assert.fail('late source navigation'); } });
  assert.equal(await opening, false);
  assert.equal(modal._opening_item, false);
});

test('real modal-to-view handoff retains the pending-removal mask and the original Context', async (t) => {
  const fixture = create_builder_fixture(t, { data: { context_items: { 'a.md': { key: 'a.md' }, 'b.md': { key: 'b.md' } } } });
  const modal = Object.assign(Object.create(ContextBuilderModal.prototype), {
    env: fixture.env, smart_context: fixture.ctx, item_or_collection: fixture.ctx,
    _is_closed: false, _request_id: 0, _render_id: 0,
    origin: { kind: 'preselected', seeded_keys: [] },
    source_modes: [{ action_key: 'context_suggest_sources', label: 'Notes', icon: 'file' }],
    active_source_mode: 'context_suggest_sources',
    close() { this.onClose(); },
  });
  const builder = fixture.builder_element();
  fixture.doc.body.appendChild(builder);
  modal._builder_container = builder;
  await compose_builder.call(fixture.smart_view, fixture.ctx, builder, {
    modal, on_open_item: (item, event) => modal.open_item(item, event),
  });
  const tree = builder.querySelectorAll('.sc-context-builder-tree').find((element) => element.listeners.has('click'));
  const remove_button = tree.querySelectorAll('.sc-context-builder-tree-remove').find((button) => button.dataset.path === 'b.md');
  await tree.dispatch('click', { target: remove_button });
  assert.ok(fixture.ctx.data.context_items['b.md']);
  const item = fixture.ctx.context_items.filter()[0];
  const event = { shiftKey: true };
  assert.equal(await modal.open_item(item, event), true);
  const view = fixture.leaves.find((leaf) => leaf.view)?.view;
  assert.equal(view.smart_context, fixture.ctx);
  assert.equal(modal._is_closed, true);
  assert.equal(builder.isConnected, false);
  assert.ok(fixture.ctx.data.context_items['b.md']);
  assert.deepEqual(view.builder.querySelectorAll('.sc-context-builder-tree-row').map((row) => row.dataset.path), ['a.md']);
  assert.deepEqual(fixture.calls.filter((call) => call[0] === 'source'), [['source', 'a.md', event]]);
  await fixture.frame();
  assert.deepEqual(Object.keys(fixture.ctx.data.context_items), ['a.md']);
  assert.deepEqual(view.builder.querySelectorAll('.sc-context-builder-tree-row').map((row) => row.dataset.path), ['a.md']);
  assert.equal(fixture.calls.filter((call) => call[0] === 'save_context').length, 1);
});
