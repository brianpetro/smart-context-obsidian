import test from 'node:test';
import assert from 'node:assert/strict';
import { context_make_copy } from './make_copy.js';

test('make copy opens the configured Builder', () => {
  const opened = [];
  const collection = {
    new_context(data) {
      return {
        key: 'copy-key',
        collection,
        data,
        emit_event() {},
      };
    },
    open_builder(ctx, params) {
      opened.push({ ctx, params });
      return true;
    },
  };
  const ctx = {
    collection,
    data: {
      name: 'Shared',
      context_items: {
        'Evidence.md': { key: 'Evidence.md' },
      },
      settings: {
        context_items: {
          headings: {
            Draft: { include: false },
          },
        },
      },
    },
    emit_event() {},
  };

  const copied_ctx = context_make_copy.call(ctx, {
    event_source: 'test.copy',
  });

  assert.equal(opened.length, 1);
  assert.equal(opened[0].ctx, copied_ctx);
  assert.deepEqual(opened[0].params, {
    event_source: 'test.copy',
  });
  assert.equal(copied_ctx.data.name, 'Shared copy');
  assert.deepEqual(copied_ctx.data.settings, ctx.data.settings);
  assert.notEqual(copied_ctx.data.settings, ctx.data.settings);
  assert.notEqual(
    copied_ctx.data.settings.context_items.headings,
    ctx.data.settings.context_items.headings,
  );
});
