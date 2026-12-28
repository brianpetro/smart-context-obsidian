import test from 'ava';
import { create_builder_fixture } from '../../test_support/context_builder.js';
import { build_html as build_builder } from './builder.js';
import { build_html as build_header } from './builder_view_header.js';
import { build_html as build_dashboard } from './list.js';
import { build_html as build_item } from './list_item.js';

test.serial('dashboard controls match their JSDoc element types', (t) => {
  const { ctx, smart_view } = create_builder_fixture(t);
  const dashboard = smart_view.create_doc_fragment(build_dashboard()).firstElementChild;
  t.is(dashboard.querySelector('.sc-contexts-dashboard-list')?.tagName, 'div');
  t.is(dashboard.querySelector('.sc-contexts-dashboard-new')?.tagName, 'button');
  t.is(dashboard.querySelector('button.help')?.tagName, 'button');

  const row = smart_view.create_doc_fragment(build_item(ctx)).firstElementChild;
  t.is(row.querySelector('.sc-contexts-dashboard-item-header')?.tagName, 'div');
  t.is(row.querySelector('.sc-contexts-dashboard-item-detail')?.tagName, 'div');
  t.is(row.querySelector('.sc-contexts-dashboard-description-input')?.tagName, 'textarea');
  t.is(row.querySelector('.sc-contexts-dashboard-lock')?.tagName, 'span');
  t.is(row.querySelector('.sc-contexts-dashboard-count')?.tagName, 'span');
  for (const name of ['menu', 'description-preview', 'description-cancel', 'description-save']) {
    t.is(row.querySelector(`.sc-contexts-dashboard-${name}`)?.tagName, 'button', name);
  }
  const confirmation = row.querySelector('.sc-contexts-dashboard-delete-confirm');
  t.is(confirmation?.tagName, 'div');
  t.is(confirmation.querySelector('.sc-contexts-dashboard-delete-cancel')?.tagName, 'button');
  t.is(confirmation.querySelector('.sc-contexts-dashboard-delete-confirm-btn')?.tagName, 'button');
});

test.serial('modal and review headers supply the same required Builder controls', (t) => {
  const { ctx, smart_view } = create_builder_fixture(t);
  const modal = smart_view.create_doc_fragment(build_builder(ctx)).firstElementChild;
  const review = smart_view.create_doc_fragment(build_header()).firstElementChild;
  for (const root of [modal, review]) {
    t.is(root.querySelector('.sc-context-builder-origin')?.tagName, 'span');
    t.is(root.querySelector('.sc-context-builder-origin-undo')?.tagName, 'button');
    for (const name of ['name', 'primary', 'source-modes', 'source-description']) {
      t.is(root.querySelector(`.sc-context-builder-${name}`)?.tagName, 'div', name);
    }
  }
  t.is(review.querySelector('.sc-context-builder-description-preview')?.tagName, 'button');
  t.is(review.querySelector('.sc-context-builder-description-editor')?.tagName, 'div');
  t.is(review.querySelector('.sc-context-builder-description-input')?.tagName, 'textarea');
  const actions = review.querySelector('.sc-context-builder-description-actions');
  const cancel = actions.querySelector('button');
  const save = actions.querySelector('.mod-cta');
  t.is(cancel?.tagName, 'button');
  t.is(save?.tagName, 'button');
  t.not(cancel, save);
});
