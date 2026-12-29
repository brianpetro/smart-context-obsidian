import test from 'node:test';
import assert from 'node:assert/strict';
import { create_builder_fixture } from '../../test_support/context_builder.js';
import { build_html as build_builder } from './builder.js';
import { build_html as build_header } from './builder_view_header.js';
import { build_html as build_dashboard } from './list.js';
import { build_html as build_item } from './list_item.js';

test('dashboard controls match their JSDoc element types', (t) => {
  const { ctx, smart_view } = create_builder_fixture(t);
  const dashboard = smart_view.create_doc_fragment(build_dashboard()).firstElementChild;
  assert.equal(dashboard.querySelector('.sc-contexts-dashboard-list')?.tagName, 'div');
  assert.equal(dashboard.querySelector('.sc-contexts-dashboard-new')?.tagName, 'button');
  assert.equal(dashboard.querySelector('button.help')?.tagName, 'button');

  const row = smart_view.create_doc_fragment(build_item(ctx)).firstElementChild;
  assert.equal(row.querySelector('.sc-contexts-dashboard-item-header')?.tagName, 'div');
  assert.equal(row.querySelector('.sc-contexts-dashboard-item-detail')?.tagName, 'div');
  assert.equal(row.querySelector('.sc-contexts-dashboard-description-input')?.tagName, 'textarea');
  assert.equal(row.querySelector('.sc-contexts-dashboard-lock')?.tagName, 'span');
  assert.equal(row.querySelector('.sc-contexts-dashboard-count')?.tagName, 'span');
  for (const name of ['menu', 'description-preview', 'description-cancel', 'description-save']) {
    assert.equal(row.querySelector(`.sc-contexts-dashboard-${name}`)?.tagName, 'button', name);
  }
  const confirmation = row.querySelector('.sc-contexts-dashboard-delete-confirm');
  assert.equal(confirmation?.tagName, 'div');
  assert.equal(confirmation.querySelector('.sc-contexts-dashboard-delete-cancel')?.tagName, 'button');
  assert.equal(confirmation.querySelector('.sc-contexts-dashboard-delete-confirm-btn')?.tagName, 'button');
});

test('modal and review headers supply the same required Builder controls', (t) => {
  const { ctx, smart_view } = create_builder_fixture(t);
  const modal = smart_view.create_doc_fragment(build_builder(ctx)).firstElementChild;
  const review = smart_view.create_doc_fragment(build_header()).firstElementChild;
  for (const root of [modal, review]) {
    assert.equal(root.querySelector('.sc-context-builder-origin')?.tagName, 'span');
    assert.equal(root.querySelector('.sc-context-builder-origin-undo')?.tagName, 'button');
    for (const name of ['name', 'primary', 'source-modes', 'source-description']) {
      assert.equal(root.querySelector(`.sc-context-builder-${name}`)?.tagName, 'div', name);
    }
  }
  assert.equal(review.querySelector('.sc-context-builder-description-preview')?.tagName, 'button');
  assert.equal(review.querySelector('.sc-context-builder-description-editor')?.tagName, 'div');
  assert.equal(review.querySelector('.sc-context-builder-description-input')?.tagName, 'textarea');
  const actions = review.querySelector('.sc-context-builder-description-actions');
  const cancel = actions.querySelector('button');
  const save = actions.querySelector('.mod-cta');
  assert.equal(cancel?.tagName, 'button');
  assert.equal(save?.tagName, 'button');
  assert.notEqual(cancel, save);
});
