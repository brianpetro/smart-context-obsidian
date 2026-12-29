import test from 'node:test';
import assert from 'node:assert/strict';
import { get_selected_note_keys } from './get_selected_note_keys.js';
import { get_selected_context_item_keys } from './get_selected_context_item_keys.js';

const create_sources = (entries) => ({
  get(path) {
    return entries.get(path) ?? null;
  },
});

test('get_selected_note_keys collects unique markdown paths with smart source keys', () => {
  const sources = create_sources(new Map([
    ['A.md', { key: 'source:a' }],
    ['B.md', { key: 'source:b' }],
  ]));

  const keys = get_selected_note_keys([
    { path: 'A.md', extension: 'md' },
    { path: 'A.md', extension: 'MD' },
    { path: 'B.md', extension: 'md' },
    { path: 'nope.txt', extension: 'txt' },
    { path: null, extension: 'md' },
  ], sources);

  assert.deepEqual(keys, ['source:a', 'source:b']);
});

test('get_selected_note_keys returns empty array on invalid inputs', () => {
  assert.deepEqual(get_selected_note_keys(null, null), []);
  assert.deepEqual(get_selected_note_keys([], null), []);
  assert.deepEqual(get_selected_note_keys([{ path: 'A.md', extension: 'md' }], {}), []);
});

test('get_selected_note_keys skips files without matching smart source entries', () => {
  const sources = create_sources(new Map([
    ['A.md', { key: 'source:a' }],
  ]));

  const keys = get_selected_note_keys([
    { path: 'Missing.md', extension: 'md' },
    { path: 'A.md', extension: 'md' },
    { path: 'Missing.md', extension: 'md' },
  ], sources);

  assert.deepEqual(keys, ['source:a']);
});

test('get_selected_context_item_keys expands folders without partial matches', () => {
  const smart_sources = {
    get(path) { return { key: `source:${path}` }; },
    filter({ key_starts_with, key_starts_with_any = [key_starts_with] }) {
      return [
        { key: 'folder/note-a.md' },
        { key: 'folder/nested/note-b.md' },
        { key: 'folderish/note-c.md' },
      ].filter((src) => key_starts_with_any.some(prefix => src.key.startsWith(prefix)));
    },
  };

  const keys = get_selected_context_item_keys([
    { path: 'folder', children: [] },
    { path: 'folderish', children: [] },
    { path: 'folder/note-a.md', extension: 'md' },
    { path: 'folderish/note-c.md', extension: 'md' },
  ], smart_sources);

  assert.deepEqual(keys, [
    'folder/note-a.md',
    'folder/nested/note-b.md',
    'folderish/note-c.md',
    'source:folder/note-a.md',
    'source:folderish/note-c.md',
  ]);
});
