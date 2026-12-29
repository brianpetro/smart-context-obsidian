import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { merge_env_config } from '../../../../jsbrains/smart-environment/utils/merge_env_config.js';
import {
  connections_list_send_to_context as placeholder_action,
  menus as placeholder_menus,
  version as placeholder_version,
} from '../../../../smart-connections-obsidian/src/actions/connections-list/send_to_context.js';
import {
  connections_list_send_to_context as context_action,
  menus as context_menus,
  version as context_version,
} from './send_to_context.js';

const dir_name = path.dirname(fileURLToPath(import.meta.url));
const menu_key = 'connections:list_menu';

function build_action_config(root_version, action, menus, version) {
  return {
    version: root_version,
    actions: {
      connections_list_send_to_context: {
        action,
        menus: {
          [menu_key]: {
            ...menus[menu_key],
          },
        },
        version,
      },
    },
  };
}

test('Context override owns result normalization and delegates Context lifecycle', () => {
  const open_new_calls = [];
  const emitted_events = [];
  const visible_result = {
    item: {
      key: 'Notes/Visible.md',
    },
    score: 0.75,
  };
  const hidden_result = {
    item: {
      key: 'Notes/Hidden.md',
    },
    score: 0.6,
  };
  const smart_context = {
    key: 'context:test',
  };
  const smart_contexts = {
    actions: {
      smart_contexts_open_new(params) {
        open_new_calls.push(params);
        return smart_context;
      },
    },
    new_context() {
      assert.fail('The integration action must use smart_contexts_open_new.');
    },
    open_builder() {
      assert.fail('The integration action must not open the Builder directly.');
    },
  };
  const scope = {
    env: {
      events: {
        emit(event_key, event) {
          emitted_events.push({ event_key, event });
        },
      },
      smart_contexts,
    },
    item: {
      key: 'Notes/Source.md',
      score: 0.9,
    },
    results: [visible_result, hidden_result],
    emit_event(event_key) {
      emitted_events.push({ event_key });
    },
  };

  const result = context_action.call(scope, {
    visible_results: [
      visible_result,
      {
        item: {
          key: 'Notes/Source.md',
        },
        score: 0.5,
      },
      {
        item: {
          key: 'Notes/Visible.md',
        },
        score: 0.4,
      },
    ],
    event_source: 'connections_codeblock.send_to_smart_context',
  });

  assert.equal(result, true);
  assert.deepEqual(open_new_calls, [{
    add_items: [
      {
        key: 'Notes/Source.md',
        score: 0.9,
      },
      {
        key: 'Notes/Visible.md',
        score: 0.75,
      },
    ],
    event_source: 'connections_codeblock.send_to_smart_context',
  }]);
  assert.deepEqual(emitted_events, [{
    event_key: 'connections:sent_to_context',
  }]);
});

test('Context override handles empty input without creating or opening a Context', () => {
  const emitted_events = [];
  const scope = {
    env: {
      events: {
        emit(event_key, event) {
          emitted_events.push({ event_key, event });
        },
      },
      smart_contexts: {
        actions: {
          smart_contexts_open_new() {
            assert.fail('Empty input must not invoke Context lifecycle.');
          },
        },
      },
    },
    item: {
      key: 'Notes/Source.md',
    },
    results: [{
      item: {
        key: 'Notes/Cached.md',
      },
      score: 0.5,
    }],
    emit_event() {
      assert.fail('Empty input must not emit success.');
    },
  };

  const result = context_action.call(scope, {
    visible_results: [],
    event_source: 'test.empty_connections_context',
  });

  assert.equal(result, false);
  assert.equal(context_menus[menu_key].disabled.call({
    scope,
    params: {
      visible_results: [],
    },
  }), true);
  assert.deepEqual(emitted_events, [{
    event_key: 'connections:send_to_context_empty',
    event: {
      level: 'warning',
      message: 'No connection results to send to context.',
      event_source: 'test.empty_connections_context',
    },
  }]);
});

test('Context action version wins placeholder and legacy convergence in either load order', () => {
  const legacy_connections_action = () => 'legacy';
  const legacy_menus = {
    [menu_key]: {
      ...placeholder_menus[menu_key],
      disabled() {
        return false;
      },
    },
  };
  const placeholder_config = build_action_config(
    '4.5.3',
    placeholder_action,
    placeholder_menus,
    placeholder_version,
  );
  const legacy_config = build_action_config(
    '4.5.3',
    legacy_connections_action,
    legacy_menus,
    '2.4.6',
  );
  const context_config = build_action_config(
    '3.1.2',
    context_action,
    context_menus,
    context_version,
  );

  [placeholder_config, legacy_config].forEach((connections_config) => {
    [
      [connections_config, context_config],
      [context_config, connections_config],
    ].forEach((configs) => {
      const merged = {};
      configs.forEach((config) => merge_env_config(merged, config));

      const action_entry =
        merged.actions.connections_list_send_to_context
      ;
      assert.equal(action_entry.action, context_action);
      assert.equal(action_entry.version, '3.0.0');
      assert.equal(
        action_entry.menus[menu_key].disabled,
        context_menus[menu_key].disabled,
      );
      assert.equal(action_entry.menus[menu_key].title, context_menus[menu_key].title);
    });
  });
});

test('generated configs preserve explicit placeholder and override versions', () => {
  const external_dir = path.resolve(dir_name, '../../../..');
  const connections_config = fs.readFileSync(
    path.join(
      external_dir,
      'smart-connections-obsidian/smart_env.config.js',
    ),
    'utf8',
  );
  const context_config = fs.readFileSync(
    path.join(
      external_dir,
      'smart-context-obsidian/smart_env.config.js',
    ),
    'utf8',
  );
  const version_entry =
    'version: connections_list_send_to_context_action_version'
  ;

  assert.equal(connections_config.includes(
    'version as connections_list_send_to_context_action_version',
  ), true);
  assert.equal(connections_config.includes(version_entry), true);
  assert.equal(context_config.includes(
    "from './src/actions/connections-list/send_to_context.js';",
  ), true);
  assert.equal(context_config.includes(
    'version as connections_list_send_to_context_action_version',
  ), true);
  assert.equal(context_config.includes(version_entry), true);
});


test('Context handoff requires an explicit visible operand and stays synchronous', () => {
  const calls = [];
  const scope = {
    item: { key: 'Target.md' },
    results: [{ item: { key: 'Hidden.md' }, score: 0.99 }],
    get_visible_results() { assert.fail('Actions do not reconstruct presentation.'); },
    env: {
      events: { emit() {} },
      smart_contexts: { actions: { smart_contexts_open_new(params) { calls.push(params); return {}; } } },
    },
    emit_event() {},
  };
  assert.equal(context_action.call(scope, { event_source: 'test.standalone' }), false);
  assert.deepEqual(calls, []);
  assert.equal(context_action.call(scope, { visible_results: [{ item: { key: 'Pinned.md' }, score: 0.2 }] }), true);
  assert.deepEqual(calls[0].add_items.map(item => item.key), ['Target.md', 'Pinned.md']);
});
