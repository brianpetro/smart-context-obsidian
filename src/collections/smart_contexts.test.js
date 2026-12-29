import test from 'node:test';
import assert from 'node:assert/strict';
import { merge_env_config } from 'obsidian-smart-env';
import { SmartContexts as BaseSmartContexts } from 'obsidian-smart-env/src/collections/smart_contexts.js';
import smart_contexts, { SmartContexts } from './smart_contexts.js';

test('core SmartContexts wins collection merges over the environment base', () => {
  const config = {
    version: '9.0.0',
    collections: {
      smart_contexts: {
        class: BaseSmartContexts,
        version: BaseSmartContexts.version,
      },
    },
  };

  merge_env_config(config, {
    version: '1.0.0',
    collections: {
      smart_contexts: {
        ...smart_contexts,
      },
    },
  });

  assert.equal(smart_contexts.version, SmartContexts.version);
  assert.equal(config.collections.smart_contexts.class, SmartContexts);
});

test('open_builder preserves the context_selector compatibility event', () => {
  const emitted = [];
  const ctx = {
    emit_event(event_key, payload) {
      emitted.push({ event_key, payload });
    },
  };

  const result = SmartContexts.prototype.open_builder.call({}, ctx, {
    source_mode: 'context_suggest_sources',
  });

  assert.equal(result, true);
  assert.deepEqual(emitted, [{
    event_key: 'context_selector:open',
    payload: {
      source_mode: 'context_suggest_sources',
    },
  }]);
});

test('open_builder fails closed without an event-capable context', () => {
  assert.equal(SmartContexts.prototype.open_builder.call({}, null), false);
  assert.equal(SmartContexts.prototype.open_builder.call({}, {}), false);
});
