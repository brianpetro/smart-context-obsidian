import test from 'ava';
import { setImmediate } from 'node:timers/promises';
import { register_command_actions } from 'obsidian-smart-env/src/utils/command_actions.js';
import { commands, smart_contexts_insert_codeblock } from './insert_codeblock.js';

test('Insert codeblock uses the cursor at invocation even if it moves during loading', async (t) => {
  const cursor = { line: 1, ch: 2 };
  const inserted = [];
  const editor = {
    getCursor: () => cursor,
    getValue: () => 'first\nsecond\nthird\nlast',
    replaceRange(text, position) { inserted.push(position); },
  };
  const view = { editor, file: { path: 'Note.md' } };
  const env = {
    state: 'init',
    config: { actions: { smart_contexts_insert_codeblock: { action: smart_contexts_insert_codeblock, commands } } },
  };
  const loading = Promise.withResolvers();
  let command;
  register_command_actions({
    env,
    manifest: { id: 'smart-context' },
    register_actions_onload: true,
    addCommand(value) { command = value; },
    ensure_loaded: () => loading.promise,
  });

  t.true(command.editorCheckCallback(false, editor, view));
  t.deepEqual(inserted, []);
  cursor.line = 3;
  env.smart_contexts = { env, get: () => ({ data: {} }) };
  env.state = 'loaded';
  loading.resolve(env);
  await setImmediate();
  t.deepEqual(inserted, [{ line: 1, ch: 2 }]);
});
