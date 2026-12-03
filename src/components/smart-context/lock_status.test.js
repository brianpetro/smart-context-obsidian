import test from 'ava';
import { context_toggle_lock } from '../../actions/context/toggle_lock.js';
import { render as render_list_item } from './list_item.js';
import { post_process as initialize_primary_control } from './builder_primary_control.js';
import { create_builder_fixture, create_element } from '../../test_support/context_builder.js';

test.serial('mounted dashboard, Builder, and review controls share live lock state without replacing description inputs', async (t) => {
  const f = create_builder_fixture(t, { data: { name: 'Launch', locked: false } });
  const create_fragment = f.smart_view.create_doc_fragment;
  f.smart_view.create_doc_fragment = (html) => {
    const fragment = create_fragment(html);
    return { ...fragment, querySelector: (selector) => fragment.firstElementChild.querySelector(selector) };
  };
  f.ctx.actions.context_toggle_lock = context_toggle_lock.bind(f.ctx);
  const row = await render_list_item.call(f.smart_view, f.ctx);
  f.doc.body.appendChild(row);
  const input = row.querySelector('.sc-contexts-dashboard-description-input');
  await row.querySelector('.sc-contexts-dashboard-description-preview').dispatch('click');
  input.value = 'Keep my draft';

  const surfaces = ['context_builder', 'context_builder_view'].map((surface) => {
    const control = create_element('div');
    f.doc.body.appendChild(control);
    initialize_primary_control.call(f.smart_view, f.ctx, control, { surface });
    return control;
  });
  const states = () => [row.querySelector('.sc-contexts-dashboard-lock'),
    ...surfaces.map((control) => control.querySelector('[data-context-lock]'))];
  const assert_icons = (locked) => {
    for (const state of states()) {
      t.is(state.hidden, !locked);
      t.is(state.getAttribute('data-icon'), 'lock');
      t.is(state.textContent, '');
      t.is(state.getAttribute('role'), 'img');
      t.is(state.getAttribute('aria-label'), 'Direct updates locked');
      t.falsy(state.getAttribute('title'));
      t.falsy(state.title);
    }
  };
  assert_icons(false);

  f.ctx.actions.context_toggle_lock();
  assert_icons(true);
  t.is(row.querySelector('.sc-contexts-dashboard-description-input'), input);
  t.is(input.value, 'Keep my draft');
  t.false(input.disabled === true);

  f.ctx.actions.context_toggle_lock();
  assert_icons(false);
  t.is(input.value, 'Keep my draft');
});
