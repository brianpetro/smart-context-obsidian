import test from 'node:test';
import assert from 'node:assert/strict';
import { parse_codeblock_line } from './parse_codeblock.js';

test('parse_codeblock_line adds explicit source and block identity', () => {
  assert.partialDeepStrictEqual(parse_codeblock_line('README'), {
    key: 'README',
    kind: 'source',
    source_path: 'README',
  });

  assert.partialDeepStrictEqual(parse_codeblock_line('notes/a.md#Heading#{1}'), {
    key: 'notes/a.md#Heading#{1}',
    kind: 'block',
    source_path: 'notes/a.md',
    subpath: 'Heading#{1}',
  });
});

test('parse_codeblock_line identifies named contexts explicitly', () => {
  assert.deepEqual(parse_codeblock_line('ctx:: Shared'), {
    key: 'Shared',
    kind: 'named_context',
    named_context: true,
  });
});
