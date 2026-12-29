import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalize_folder_prefix,
  get_selected_folder_paths,
  expand_folders_to_item_keys,
} from './folder_selection.js';

const create_sources = (keys) => ({
  filter({ key_starts_with, key_starts_with_any = [key_starts_with] }) {
    return keys
      .filter((key) => key_starts_with_any.some(prefix => key.startsWith(prefix)))
      .map((key) => ({ key }));
  },
});

test('normalize_folder_prefix enforces trailing slashes and trims input', () => {
  assert.equal(normalize_folder_prefix('folder'), 'folder/');
  assert.equal(normalize_folder_prefix('folder/'), 'folder/');
  assert.equal(normalize_folder_prefix('  nested/folder  '), 'nested/folder/');
  assert.equal(normalize_folder_prefix(null), '');
});

test('get_selected_folder_paths collects unique folder entries', () => {
  const paths = get_selected_folder_paths([
    { path: 'folder', children: [] },
    { path: 'folder', children: [] },
    { path: 'file.md' },
    { path: 'nested/space', children: [1] },
    { path: null, children: [] },
  ]);

  assert.deepEqual(paths, ['folder', 'nested/space']);
});

test('expand_folders_to_item_keys matches only normalized folder prefixes', () => {
  const sources = create_sources([
    'folder/note-a.md',
    'folder/nested/note-b.md',
    'folder-archive/note-c.md',
    'folderish/note-d.md',
    'folder/note-a.md',
  ]);

  const keys = expand_folders_to_item_keys(['folder', 'folder-archive'], sources);

  assert.deepEqual(keys, ['folder/note-a.md', 'folder/nested/note-b.md', 'folder-archive/note-c.md']);
});

test('expand_folders_to_item_keys handles invalid inputs gracefully', () => {
  assert.deepEqual(expand_folders_to_item_keys(null, null), []);
  assert.deepEqual(expand_folders_to_item_keys([], {}), []);
  assert.deepEqual(expand_folders_to_item_keys(['folder'], { filter: () => null }), []);
});
