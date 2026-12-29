import test from 'node:test';
import assert from 'node:assert/strict';
import {
  env_open_folder_in_context_builder,
  menus,
} from './open_folder_in_context_builder.js';

function create_env() {
  const action_calls = [];
  const env = {
    smart_sources: {
      filter({ key_starts_with }) {
        return [
          { key: 'Folder/A.md' },
          { key: 'Folder/B.md' },
          { key: 'Other/C.md' },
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

test('opens a folder through the existing scoped Builder action', () => {
  const { env, action_calls } = create_env();

  assert.equal(env_open_folder_in_context_builder.call(env, {
    folder: { path: 'Folder' },
  }), true);

  assert.deepEqual(action_calls, [{
    add_items: ['Folder/A.md', 'Folder/B.md'],
    origin: {
      kind: 'folder',
      source_path: 'Folder',
      selection_count: 1,
      seeded_keys: ['Folder/A.md', 'Folder/B.md'],
    },
    event_source: 'env_open_folder_in_context_builder',
  }]);
});

test('folder action preserves an explicit empty seed set', () => {
  const { env, action_calls } = create_env();
  env.smart_sources.filter = () => [];

  assert.equal(env_open_folder_in_context_builder.call(env, {
    folder: { path: 'Empty' },
  }), true);
  assert.deepEqual(action_calls[0].add_items, []);
  assert.deepEqual(action_calls[0].origin, {
    kind: 'folder',
    source_path: 'Empty',
    selection_count: 1,
    seeded_keys: [],
  });
});

test('native file menu opens the folder action only for a folder', () => {
  const menu = menus['obsidian:file-menu'];
  const folder = { path: 'Folder', children: [] };

  assert.equal(menu.title, 'Open folder in Context Builder');
  const params = menu.params({ native: { folder } });
  assert.deepEqual(params, { folder });
  assert.equal(menu.when.call({ params }), true);
  const file_params = menu.params({ native: { file: { path: 'A.md' } } });
  assert.equal(menu.when.call({ params: file_params }), false);
});
