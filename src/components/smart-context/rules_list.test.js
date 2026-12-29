import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartContext } from 'smart-contexts/smart_context.js';
import {
  get_named_context_rules,
  remove_named_context_rule,
} from './rules_list.js';

test('get_named_context_rules returns direct named-context rules', () => {
  const ctx = {
    data: {
      context_items: {
        Alpha: {
          key: 'Alpha',
          named_context: true,
        },
        'note.md': {
          key: 'note.md',
        },
      },
    },
  };

  assert.deepEqual(get_named_context_rules(ctx), [{
    storage_key: 'Alpha',
    name: 'Alpha',
  }]);
});

test('remove_named_context_rule removes the stored rule and emits one update', () => {
  const emitted = [];
  const ctx = {
    data: {
      context_items: {
        Alpha: {
          key: 'Alpha',
          named_context: true,
        },
        'note.md': {
          key: 'note.md',
        },
      },
    },
    remove_calls: [],
    save_count: 0,
    remove_item(key, params) {
      this.remove_calls.push({ key, params });
      return SmartContext.prototype.remove_item.call(this, key, params);
    },
    queue_save() {
      this.save_queued = true;
      this.save_count += 1;
    },
    emit_event(event_key, payload) {
      emitted.push({ event_key, payload });
    },
  };

  assert.equal(remove_named_context_rule(ctx, 'Alpha'), true);
  assert.equal(Object.prototype.hasOwnProperty.call(ctx.data.context_items, 'Alpha'), false);
  assert.equal(ctx.save_queued, true);
  assert.equal(ctx.save_count, 1);
  assert.deepEqual(ctx.remove_calls, [{ key: 'Alpha', params: { emit_updated: false } }]);
  assert.deepEqual(emitted, [{
    event_key: 'context:updated',
    payload: {
      removed_key: 'Alpha',
      removed_keys: ['Alpha'],
      removed_inclusion: 'Alpha',
      event_source: 'context_rules.remove_named_context',
    },
  }]);
  assert.equal(Object.prototype.hasOwnProperty.call(ctx.data.context_items, 'note.md'), true);
  assert.equal(remove_named_context_rule(ctx, 'Alpha'), false);
  assert.equal(ctx.remove_calls.length, 1);
  assert.equal(ctx.save_count, 1);
  assert.equal(emitted.length, 1);
});

test('remove_named_context_rule does not remove a direct source', () => {
  const ctx = {
    data: {
      context_items: {
        'note.md': {
          key: 'note.md',
        },
      },
    },
  };

  assert.equal(remove_named_context_rule(ctx, 'note.md'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(ctx.data.context_items, 'note.md'), true);
});

test('remove_named_context_rule uses the storage key without deleting descendants or exclusions', () => {
  const exclusion = { key: 'Stored', exclude: true };
  const calls = [];
  const ctx = {
    data: {
      context_items: {
        Stored: { key: 'Display name', named_context: true },
        'Stored/note.md': { key: 'Stored/note.md' },
      },
      exclusions: { Stored: exclusion },
    },
    queue_save() {},
    remove_item(key, params) {
      calls.push({ key, params });
      return SmartContext.prototype.remove_item.call(this, key, params);
    },
  };

  assert.equal(remove_named_context_rule(ctx, 'Stored'), true);
  assert.deepEqual(calls, [{ key: 'Stored', params: { emit_updated: false } }]);
  assert.equal('Stored' in ctx.data.context_items, false);
  assert.equal('Stored/note.md' in ctx.data.context_items, true);
  assert.equal(ctx.data.exclusions.Stored, exclusion);
  assert.equal(remove_named_context_rule(ctx, 'missing'), false);
  assert.equal(remove_named_context_rule(ctx, ''), false);
  assert.equal(calls.length, 1);
});
