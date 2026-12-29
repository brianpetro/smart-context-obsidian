import test from 'node:test';
import assert from 'node:assert/strict';
import {
  env_open_file_selection_in_context_builder,
  menus,
} from './open_file_selection_in_context_builder.js';

function create_env() {
  const action_calls = [];
  const env = {
    smart_sources: {
      get(path) {
        return { key: `source:${path}` };
      },
      filter({ key_starts_with }) {
        return [
          { key: 'Folder/A.md' },
          { key: 'Folder/B.md' },
        ].filter((source) => source.key.startsWith(key_starts_with));
      },
    },
    smart_contexts: {
      actions: {
        smart_contexts_open_new(params) {
          action_calls.push(params);
          return { key: 'new-context' };
        },
      },
    },
  };
  return { env, action_calls };
}

test('opens selected file-nav items through the existing scoped Builder action', () => {
  const { env, action_calls } = create_env();

  assert.equal(env_open_file_selection_in_context_builder.call(env, {
    files: [
      { path: 'A.md', extension: 'md' },
      { path: 'Folder', children: [] },
    ],
  }), true);

  assert.deepEqual(action_calls, [{
    add_items: [
      'source:A.md',
      'Folder/A.md',
      'Folder/B.md',
    ],
    origin: {
      kind: 'file_selection',
      selection_count: 2,
      seeded_keys: [
        'source:A.md',
        'Folder/A.md',
        'Folder/B.md',
      ],
    },
    event_source: 'env_open_file_selection_in_context_builder',
  }]);
});

test('selection action preserves an explicit empty seed set', () => {
  const { env, action_calls } = create_env();
  env.smart_sources.get = () => null;
  env.smart_sources.filter = () => [];

  assert.equal(env_open_file_selection_in_context_builder.call(env, {
    files: [{ path: 'Empty', children: [] }],
  }), true);
  assert.deepEqual(action_calls[0].add_items, []);
  assert.deepEqual(action_calls[0].origin, {
    kind: 'file_selection',
    selection_count: 1,
    seeded_keys: [],
  });
});

test('native selection menu uses the supplied files', () => {
  const { env } = create_env();
  const menu = menus['obsidian:files-menu'];
  const files = [{ path: 'A.md', extension: 'md' }];

  assert.equal(menu.title, 'Open selection in Context Builder');
  const params = menu.params({ env, native: { files } });
  assert.equal(params.files, files);
  assert.equal(menu.when.call({ scope: env, params }), true);
});

test('file and link menus reuse the resolved source, including a known miss', () => {
  const { env } = create_env();
  const menu = menus['obsidian:file-menu'];
  assert.equal(menu, menus['obsidian:link-menu']);
  env.smart_sources.get = () => assert.fail('The native menu already resolved the source.');
  const show = (native) => menu.when.call({ scope: env, params: menu.params({ native }) });
  const file = { path: 'A.txt', extension: 'txt' };
  assert.equal(show({ folder: { path: 'Folder', children: [] } }), false);
  assert.equal(show({ link_path: 'Missing' }), false);
  assert.equal(show({ file, source_item: null }), false);
  assert.equal(show({ file, source_item: { key: file.path } }), true);
  assert.equal(show({ file: { path: 'A.md', extension: 'md' }, source_item: null }), true);
});
