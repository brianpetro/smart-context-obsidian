import test from 'node:test';
import assert from 'node:assert/strict';
import {
  get_context_description_input_value,
  get_context_name_input_value,
  persist_context_description,
  persist_context_name,
  resolve_name_status,
} from './actions_utils.js';

test('get_context_description_input_value normalizes stored descriptions', () => {
  const ctx = { data: { description: '  Project evidence  ' } };
  assert.equal(get_context_description_input_value(ctx), 'Project evidence');
});

test('persist_context_description uses the registered update action', async () => {
  const requests = [];
  const ctx = {
    data: { description: 'Old description' },
    actions: {
      async context_update(params) {
        requests.push(params);
        ctx.data.description = params.description;
        return { updated: ['description'] };
      },
    },
  };

  await persist_context_description(ctx, {
    input_value: '  New description  ',
    event_source: 'test.description',
  });

  assert.deepEqual(requests, [{
    description: 'New description',
    event_source: 'test.description',
  }]);
});

test('persist_context_description falls back to SmartContext data', async () => {
  const events = [];
  const ctx = {
    data: { description: '' },
    queue_save() {
      this.queued = true;
    },
    emit_event(event_key, payload) {
      events.push({ event_key, payload });
    },
  };

  await persist_context_description(ctx, {
    input_value: 'Reference workspace',
    event_source: 'test.description',
  });

  assert.equal(ctx.queued, true);
  assert.equal(ctx.data.description, 'Reference workspace');
  assert.deepEqual(events, [{
    event_key: 'context:updated',
    payload: {
      description: 'Reference workspace',
      updated: ['description'],
      event_source: 'test.description',
    },
  }]);
});

test('persist_context_description skips unchanged values', async () => {
  let called = false;
  const ctx = {
    data: { description: 'Reference workspace' },
    actions: {
      context_update() {
        called = true;
      },
    },
  };

  await persist_context_description(ctx, {
    input_value: '  Reference workspace  ',
  });

  assert.equal(called, false);
});

test('resolve_name_status hides label when name is empty', () => {
  const ctx = { data: { name: '' } };
  const result = resolve_name_status(ctx, { input_value: '' });
  assert.equal(result.is_saved, false);
  assert.equal(result.label, '');
});

test('resolve_name_status returns saved label when input matches name', () => {
  const ctx = { data: { name: 'Project Alpha' } };
  const result = resolve_name_status(ctx, { input_value: 'Project Alpha' });
  assert.equal(result.is_saved, true);
  assert.equal(result.label, 'Saved');
});

test('resolve_name_status hides label when input differs from name', () => {
  const ctx = { data: { name: 'Project Alpha' } };
  const result = resolve_name_status(ctx, { input_value: 'Project Beta' });
  assert.equal(result.is_saved, false);
  assert.equal(result.label, '');
});