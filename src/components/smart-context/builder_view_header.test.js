import test from 'node:test';
import assert from 'node:assert/strict';
import { post_process } from './builder.js';
import { build_html, render, post_process as post_process_header } from './builder_view_header.js';
import { create_builder_fixture, deferred } from '../../test_support/context_builder.js';

async function mount_header(fixture) {
  const container = fixture.builder_element({ surface: 'context_builder_view' });
  fixture.doc.body.appendChild(container);
  await post_process.call(fixture.smart_view, fixture.ctx, container, { surface: 'context_builder_view' });
  return {
    container,
    header: container.querySelector('.sc-context-builder-header'),
    preview: container.querySelector('.sc-context-builder-description-preview'),
    editor: container.querySelector('.sc-context-builder-description-editor'),
    input: container.querySelector('.sc-context-builder-description-input'),
    cancel: container.querySelector('.sc-context-builder-description-actions').children[0],
    save: container.querySelector('.sc-context-builder-description-actions').children[1],
  };
}

test('review header reuses name, summary and actions and exposes safe description text', async (t) => {
  const description = '<b>Literal text</b>\nUse for source review';
  const fixture = create_builder_fixture(t, { data: { name: 'Review', description } });
  const ui = await mount_header(fixture);
  assert.equal(ui.preview.textContent, description);
  assert.equal(ui.preview.title, description);
  assert.equal(ui.preview.children.length, 0);
  assert.equal(ui.preview.getAttribute('aria-label'), 'Edit context description');
  assert.equal(ui.preview.getAttribute('aria-expanded'), 'false');
  assert.equal(ui.editor.hidden, true);
  assert.equal(ui.header.querySelector('.sc-context-builder-summary').parentElement, ui.header.querySelector('.sc-context-builder-view-meta'));
  assert.equal(ui.header.querySelector('.sc-context-builder-source-nav').parentElement, ui.header.querySelector('.sc-context-builder-view-meta'));
  assert.equal(ui.container.querySelector('.sc-context-name-input').value, 'Review');
  assert.ok(ui.header.querySelector('.sc-context-builder-primary'));
});

test('description edits use registered persistence, trim values and restore focus on save', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Original' } });
  const updates = [];
  fixture.ctx.actions.context_update = async (params) => {
    updates.push(params);
    fixture.ctx.data.description = params.description;
    fixture.ctx.emit_event('context:updated');
  };
  const ui = await mount_header(fixture);
  await ui.preview.dispatch('click');
  assert.equal(ui.input.value, 'Original');
  assert.equal(fixture.doc.activeElement, ui.input);
  assert.equal(ui.editor.hidden, false);
  assert.equal(ui.preview.hidden, true);
  ui.input.value = '  New purpose\nWith details  ';
  await ui.save.dispatch('click');
  assert.deepEqual(updates, [{ description: 'New purpose\nWith details', event_source: 'context_builder_view.description' }]);
  assert.equal(ui.editor.hidden, true);
  assert.equal(ui.preview.hidden, false);
  assert.equal(ui.preview.textContent, 'New purpose\nWith details');
  assert.equal(fixture.doc.activeElement, ui.preview);
  assert.equal(ui.save.disabled, false);
});

test('Core description fallback saves on Ctrl/Cmd Enter and allows clearing', async (t) => {
  const fixture = create_builder_fixture(t);
  const ui = await mount_header(fixture);
  assert.equal(ui.preview.textContent, 'Add description');
  for (const modifier of ['ctrlKey', 'metaKey']) {
    await ui.preview.dispatch('click');
    ui.input.value = modifier === 'ctrlKey' ? 'A purpose' : '   ';
    let prevented = false;
    await ui.input.dispatch('keydown', { key: 'Enter', [modifier]: true, preventDefault() { prevented = true; } });
    await fixture.settle();
    assert.equal(prevented, true);
    assert.equal(ui.editor.hidden, true);
  }
  assert.equal(fixture.ctx.data.description, '');
  assert.equal(ui.preview.textContent, 'Add description');
  assert.equal(fixture.calls.filter((call) => call[0] === 'save_context').length, 2);
});

test('Escape and Cancel discard drafts, plain Enter and IME never save', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Saved' } });
  const ui = await mount_header(fixture);
  await ui.preview.dispatch('click');
  ui.input.value = 'Draft';
  await ui.input.dispatch('keydown', { key: 'Enter' });
  await ui.input.dispatch('keydown', { key: 'Enter', metaKey: true, isComposing: true });
  assert.equal(ui.editor.hidden, false);
  assert.equal(fixture.ctx.data.description, 'Saved');
  await ui.input.dispatch('keydown', { key: 'Escape' });
  assert.equal(ui.editor.hidden, true);
  assert.equal(ui.input.value, 'Saved');
  await ui.preview.dispatch('click');
  ui.input.value = 'Another draft';
  await ui.cancel.dispatch('click');
  assert.equal(ui.editor.hidden, true);
  assert.equal(ui.preview.textContent, 'Saved');
  assert.equal(fixture.calls.filter((call) => call[0] === 'save_context').length, 0);
});

test('Context updates refresh previews without replacing unsaved description drafts or trees', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Before' } });
  const first = await mount_header(fixture);
  const second = await mount_header(fixture);
  await first.preview.dispatch('click');
  first.input.value = 'Draft';
  const tree = first.container.querySelector('.sc-context-builder-tree');
  fixture.ctx.data.description = 'External update';
  fixture.ctx.emit_event('context:updated');
  assert.equal(first.input.value, 'Draft');
  assert.equal(second.preview.textContent, 'External update');
  assert.equal(second.input.value, 'External update');
  assert.equal(first.container.querySelector('.sc-context-builder-tree'), tree);
  await first.cancel.dispatch('click');
  assert.equal(first.preview.textContent, 'External update');
});

test('description save failure keeps the draft and supports retry without double writes', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Original' } });
  const pending = deferred();
  let writes = 0;
  fixture.ctx.actions.context_update = async (params) => {
    writes += 1;
    await pending.promise;
    fixture.ctx.data.description = params.description;
  };
  const ui = await mount_header(fixture);
  await ui.preview.dispatch('click');
  ui.input.value = 'Retry this';
  const saving = ui.save.dispatch('click');
  assert.equal(ui.input.disabled, true);
  assert.equal(ui.editor.getAttribute('aria-busy'), 'true');
  await ui.save.dispatch('click');
  await ui.input.dispatch('keydown', { key: 'Escape' });
  assert.equal(writes, 1);
  pending.reject(new Error('Save failed'));
  await saving;
  assert.equal(ui.editor.hidden, false);
  assert.equal(ui.input.value, 'Retry this');
  assert.equal(ui.input.disabled, false);
  assert.equal(fixture.doc.activeElement, ui.input);
  assert.equal(fixture.notifications.at(-1).event_source, 'context_builder_view.description');
  fixture.ctx.actions.context_update = async ({ description }) => { fixture.ctx.data.description = description; };
  await ui.save.dispatch('click');
  assert.equal(ui.editor.hidden, true);
  assert.equal(fixture.ctx.data.description, 'Retry this');
});

test('disposed review header drops subscriptions and ignores stale edits or late focus', async (t) => {
  const fixture = create_builder_fixture(t);
  const pending = deferred();
  let writes = 0;
  fixture.ctx.actions.context_update = async () => { writes += 1; await pending.promise; };
  const ui = await mount_header(fixture);
  await ui.preview.dispatch('click');
  ui.input.value = 'Pending';
  const saving = ui.save.dispatch('click');
  ui.container.remove();
  fixture.doc.activeElement = null;
  pending.resolve();
  await saving;
  await ui.preview.dispatch('click');
  await ui.save.dispatch('click');
  assert.equal(writes, 1);
  assert.equal(fixture.doc.activeElement, null);
  assert.equal(fixture.listeners.get('context:updated').size, 0);
});


test('review branding and drop guidance remain local to the mounted review header', async (t) => {
  const fixture = create_builder_fixture(t, { data: { context_items: {} } });
  const ui = await mount_header(fixture);
  const brand = ui.header.querySelector('.sc-context-builder-view-brand');
  assert.equal(brand.textContent, 'Smart Context');
  assert.equal(brand.parentElement, ui.header.querySelector('.sc-context-builder-primary'));
  assert.equal(brand.tagName, 'div');
  assert.equal(ui.container.querySelector('.sc-context-builder-empty-title').textContent, 'Add sources to this context');
  assert.equal(ui.container.querySelector('.sc-context-builder-empty-description').textContent.trim(),
    'Drop notes or folders here, or use Add sources above. Review the sources before copying.');
  fixture.ctx.emit_event('context:updated');
  assert.equal(ui.header.querySelectorAll('.sc-context-builder-view-brand').length, 1);
  assert.equal(ui.header.querySelector('.sc-context-builder-view-brand'), brand);
  assert.equal(fixture.calls.filter((call) => call[0] === 'save_context').length, 0);

  const modal_container = fixture.builder_element();
  fixture.doc.body.appendChild(modal_container);
  const empty_title = modal_container.querySelector('.sc-context-builder-empty-title');
  const empty_description = modal_container.querySelector('.sc-context-builder-empty-description');
  // Seed custom modal copy to check that composition leaves it untouched.
  empty_title.textContent = 'Start with useful evidence';
  empty_description.textContent = 'Original modal guidance';
  await post_process.call(fixture.smart_view, fixture.ctx, modal_container, {
    modal: { source_modes: [], set_builder_chrome_refresh() {}, clear_builder_chrome_refresh() {} },
  });
  assert.equal(modal_container.querySelector('.sc-context-builder-view-brand'), null);
  assert.equal(empty_title.textContent, 'Start with useful evidence');
  assert.equal(empty_description.textContent, 'Original modal guidance');
});


test('header build_html contains only static markup and supports independent fragment creation', () => {
  const html = build_html();
  assert.equal(html, build_html());
  assert.equal(html.startsWith('<div class="sc-context-builder-header">'), true);
  assert.equal(html.includes('Smart Context'), true);
  assert.equal(html.includes('aria-expanded="false"'), true);
  assert.equal(html.includes('class="sc-context-builder-description-editor" hidden'), true);
  assert.equal(html.includes('aria-label="Context description"'), true);
  assert.equal(html.includes('sc-context-builder-empty'), false);
  assert.equal(html.includes('sc-context-builder-review'), false);
});

test('header render returns its own root and post_process binds only that root', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: '<script>literal</script>' } });
  const untouched = fixture.builder_element();
  fixture.doc.body.appendChild(untouched);
  const empty_title = untouched.querySelector('.sc-context-builder-empty-title').textContent;
  const header = await render.call(fixture.smart_view, fixture.ctx);
  fixture.doc.body.appendChild(header);
  assert.equal(header.classList.contains('sc-context-builder-header'), true);
  assert.equal(header.querySelector('.sc-context-builder-description-preview').textContent, '<script>literal</script>');
  assert.equal(header.querySelector('.sc-context-builder-description-preview').children.length, 0);
  assert.equal(header.querySelector('.sc-context-builder-description-input').rows, 3);
  assert.equal(header.querySelector('.sc-context-builder-description-actions').children[0].type, 'button');
  assert.equal(untouched.querySelector('.sc-context-builder-empty-title').textContent, empty_title);
  assert.equal(untouched.querySelector('.sc-context-builder-description-preview'), null);
  assert.equal(fixture.renders.length, 0);
  header.remove();
  assert.equal(fixture.listeners.get('context:updated').size, 0);

  const fragment = fixture.smart_view.create_doc_fragment(build_html()).firstElementChild;
  assert.equal(post_process_header.call(fixture.smart_view, fixture.ctx, fragment), fragment);
  fixture.doc.body.appendChild(fragment);
  assert.equal(fragment.querySelector('.sc-context-builder-description-preview').textContent, fixture.ctx.data.description);
  fragment.remove();
  assert.equal(fixture.listeners.get('context:updated').size, 0);
});


test('description editor owns a full-width header row after actions, before summary', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Review purpose' } });
  const ui = await mount_header(fixture);
  const identity = ui.header.querySelector('.sc-context-builder-header-copy');
  assert.deepEqual(Array.from(ui.header.children, (child) => child.className), [
    'sc-context-builder-header-copy',
    'sc-context-builder-primary',
    'sc-context-builder-description-editor',
    'sc-context-builder-view-meta',
  ]);
  assert.equal(ui.preview.parentElement, identity);
  assert.equal(identity.contains(ui.editor), false);
  assert.equal(ui.editor.hidden, true);
});

test('description editing preserves mounted actions, summary and tree on open, cancel and save', async (t) => {
  const fixture = create_builder_fixture(t, { data: { description: 'Before' } });
  const ui = await mount_header(fixture);
  const primary = ui.header.querySelector('.sc-context-builder-primary');
  const summary = ui.header.querySelector('.sc-context-builder-summary');
  const tree = ui.container.querySelector('.sc-context-builder-tree');
  const rendered = fixture.renders.length;
  for (const button of [ui.cancel, ui.save]) {
    await ui.preview.dispatch('click');
    ui.input.value = 'After';
    assert.equal(ui.editor.parentElement === ui.header, true);
    assert.equal(ui.header.querySelector('.sc-context-builder-primary'), primary);
    assert.equal(ui.header.querySelector('.sc-context-builder-summary'), summary);
    assert.equal(ui.container.querySelector('.sc-context-builder-tree'), tree);
    await button.dispatch('click');
    assert.equal(ui.editor.hidden, true);
    assert.equal(fixture.doc.activeElement, ui.preview);
  }
  assert.equal(fixture.ctx.data.description, 'After');
  assert.equal(fixture.renders.length, rendered);
});

test('the review header rejects an invalid first description input even when a valid one follows', (t) => {
  const fixture = create_builder_fixture(t);
  const header = fixture.smart_view.create_doc_fragment(build_html()).firstElementChild;
  const input = header.querySelector('.sc-context-builder-description-input');
  const editor = input.parentElement;
  editor.createEl('textarea', { cls: input.className });
  input.tagName = 'input';
  assert.throws(() => post_process_header.call(fixture.smart_view, fixture.ctx, header), {
    message: 'Expected <textarea> for .sc-context-builder-description-input',
  });
});

test('the review header rejects a non-HTML textarea before binding events', (t) => {
  const fixture = create_builder_fixture(t);
  const header = fixture.smart_view.create_doc_fragment(build_html()).firstElementChild;
  header.querySelector('textarea').namespaceURI = 'http://www.w3.org/2000/svg';
  assert.throws(() => post_process_header.call(fixture.smart_view, fixture.ctx, header), {
    message: 'Expected <textarea> for .sc-context-builder-description-input',
  });
  assert.equal(header.querySelector('.sc-context-builder-description-preview').listeners.size, 0);
});
