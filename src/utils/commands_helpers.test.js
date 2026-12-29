import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartContext } from 'smart-contexts/smart_context.js';
import { copy_to_clipboard } from 'obsidian-smart-env/src/actions/context/copy_to_clipboard.js';
import { CopyContextModal } from '../modals/copy_context_modal.js';
import {
  build_copy_current_filter,
  build_current_copy_context,
  copy_current_as_link_tree,
} from './commands_helpers.js';

class TestSmartContext {
  constructor(env, data = {}) {
    this.env = env;
    this.data = {
      key: '',
      context_items: {},
      exclusions: {},
      ...data,
    };
    this.actions = {
      context_copy_to_clipboard: (params) => {
        this.env.copied_context = this;
        return copy_to_clipboard.call(this, params);
      },
    };
  }

  record_usage = SmartContext.prototype.record_usage;

  emit_event() {}

  async get_text() {
    return Object.keys(this.data.context_items).join('\n');
  }

  get key() {
    return this.data.key;
  }

  get context_items() {
    const ctx = this;
    return {
      filter(predicate) {
        const items = Object.entries(ctx.data.context_items || {})
          .map(([key, item_data]) => ({
            key,
            data: {
              key,
              ...(item_data && typeof item_data === 'object' ? item_data : {}),
            },
          }))
        ;
        return typeof predicate === 'function'
          ? items.filter(predicate)
          : items
        ;
      },
    };
  }
}

function parse_test_codeblock(cb_content = '') {
  const context_items = {};
  const exclusions = {};

  cb_content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      if (line.startsWith('!')) {
        const key = line.slice(1).trim();
        exclusions[key] = {
          key,
          exclude: true,
        };
        return;
      }

      if (line.startsWith('ctx:: ')) {
        const key = line.slice(6).trim();
        context_items[key] = {
          key,
          named_context: true,
        };
        return;
      }

      context_items[line] = { key: line };
    })
  ;

  return {
    context_items,
    exclusions,
  };
}

function build_plugin() {
  const codeblock_contexts = new Map();
  const env = {
    smart_contexts: {
      get(key) {
        return codeblock_contexts.get(key) || null;
      },
      new_context(data = {}) {
        const ctx = new TestSmartContext(env, data);
        ctx.actions = {
          context_parse_codeblock({ cb_content }) {
            const parsed = parse_test_codeblock(cb_content);
            ctx.data.context_items = parsed.context_items;
            ctx.data.exclusions = parsed.exclusions;
          },
        };
        codeblock_contexts.set(ctx.key, ctx);
        return ctx;
      },
    },
  };

  return {
    env,
    plugin: {
      env,
      app: {},
    },
  };
}

test('build_current_copy_context preserves direct codeblock exclusions even without codeblock items', async () => {
  const { env, plugin } = build_plugin();
  const base_ctx = new TestSmartContext(env, {
    key: 'Note.md',
    context_items: {
      'Note.md': { key: 'Note.md', d: 0 },
      'alpha.md': { key: 'alpha.md', d: 1 },
    },
  });
  const source = {
    actions: {
      async source_get_context() {
        return base_ctx;
      },
    },
  };

  const copy_ctx = await build_current_copy_context(plugin, {
    source_path: 'Note.md',
    source,
    markdown: [
      '```ctx',
      '!alpha.md',
      '```',
    ].join('\n'),
  });

  assert.ok(copy_ctx);
  assert.notEqual(copy_ctx, base_ctx);
  assert.deepEqual(copy_ctx.data.exclusions, {
    'alpha.md': {
      key: 'alpha.md',
      exclude: true,
    },
  });
  assert.deepEqual(copy_ctx.data.context_items, {
    'Note.md': {
      key: 'Note.md',
      d: 0,
      base_context: true,
      base_d: 0,
      base_inlink: false,
    },
    'alpha.md': {
      key: 'alpha.md',
      d: 1,
      base_context: true,
      base_d: 1,
      base_inlink: false,
    },
  });
});

test('build_current_copy_context keeps direct exclusions when codeblock also adds named contexts', async () => {
  const { env, plugin } = build_plugin();
  const base_ctx = new TestSmartContext(env, {
    key: 'Note.md',
    exclusions: {
      'base-ignore.md': {
        key: 'base-ignore.md',
        exclude: true,
      },
    },
    context_items: {
      'Note.md': { key: 'Note.md', d: 0 },
      'alpha.md': { key: 'alpha.md', d: 1 },
    },
  });
  const source = {
    actions: {
      async source_get_context() {
        return base_ctx;
      },
    },
  };

  const copy_ctx = await build_current_copy_context(plugin, {
    source_path: 'Note.md',
    source,
    markdown: [
      '```ctx',
      'ctx:: Shared',
      '!alpha.md',
      '```',
    ].join('\n'),
  });

  assert.ok(copy_ctx);
  assert.notEqual(copy_ctx, base_ctx);
  assert.deepEqual(copy_ctx.data.exclusions, {
    'base-ignore.md': {
      key: 'base-ignore.md',
      exclude: true,
    },
    'alpha.md': {
      key: 'alpha.md',
      exclude: true,
    },
  });
  assert.deepEqual(copy_ctx.data.context_items.Shared, {
    key: 'Shared',
    named_context: true,
    d: 0,
    inlink: false,
    from_codeblock: true,
    base_context: false,
    base_d: Number.POSITIVE_INFINITY,
    base_inlink: false,
  });
});

test('build_current_copy_context forces explicit codeblock items to depth 0 when base context linked them deeper', async () => {
  const { env, plugin } = build_plugin();
  const base_ctx = new TestSmartContext(env, {
    key: '+Outcome/🌐 page/Loop - page.md',
    context_items: {
      '+Outcome/🌐 page/Loop - page.md': {
        key: '+Outcome/🌐 page/Loop - page.md',
        d: 0,
      },
      '+📥 inbox/core-loop-meeting-step.md': {
        key: '+📥 inbox/core-loop-meeting-step.md',
        d: 0,
      },
      '+📥 inbox/core-loop-pkm-basics-step.md': {
        key: '+📥 inbox/core-loop-pkm-basics-step.md',
        d: 0,
      },
      '+Outcome/🧩 messaging/Chat - messaging.md': {
        key: '+Outcome/🧩 messaging/Chat - messaging.md',
        d: 1,
      },
      '+Outcome/🧩 messaging/Connections - messaging.md': {
        key: '+Outcome/🧩 messaging/Connections - messaging.md',
        d: 2,
        inlink: true,
      },
    },
  });
  const source = {
    actions: {
      async source_get_context() {
        return base_ctx;
      },
    },
  };

  const copy_ctx = await build_current_copy_context(plugin, {
    source_path: '+Outcome/🌐 page/Loop - page.md',
    source,
    markdown: [
      '```smart-context',
      '+📥 inbox/core-loop-meeting-step.md',
      '+📥 inbox/core-loop-pkm-basics-step.md',
      '+Outcome/🧩 messaging/Chat - messaging.md',
      '+Outcome/🧩 messaging/Connections - messaging.md',
      '+Outcome/🧩 messaging/Context - messaging.md',
      '+Outcome/🧩 messaging/Lookup - messaging.md',
      '+Outcome/🧩 messaging/Plugins  messaging.md',
      '+Outcome/🧩 messaging/Plugins - Pro messaging.md',
      '+Outcome/🧩 messaging/Smart Loop - messaging.md',
      '```',
    ].join('\n'),
  });

  assert.ok(copy_ctx);
  const chat_item = copy_ctx.data.context_items['+Outcome/🧩 messaging/Chat - messaging.md'];
  const connections_item = copy_ctx.data.context_items['+Outcome/🧩 messaging/Connections - messaging.md'];

  assert.equal(chat_item.d, 0);
  assert.equal(chat_item.inlink, false);
  assert.equal(chat_item.from_codeblock, true);
  assert.equal(chat_item.base_d, 1);

  assert.equal(connections_item.d, 0);
  assert.equal(connections_item.inlink, false);
  assert.equal(connections_item.from_codeblock, true);
  assert.equal(connections_item.base_d, 2);
  assert.equal(connections_item.base_inlink, true);

  const depth_0_filter = build_copy_current_filter({ max_depth: 0 });
  const copied_keys = copy_ctx.context_items
    .filter(depth_0_filter)
    .map((item) => item.key)
    .sort()
  ;

  assert.deepEqual(copied_keys, [
    '+Outcome/🌐 page/Loop - page.md',
    '+Outcome/🧩 messaging/Chat - messaging.md',
    '+Outcome/🧩 messaging/Connections - messaging.md',
    '+Outcome/🧩 messaging/Context - messaging.md',
    '+Outcome/🧩 messaging/Lookup - messaging.md',
    '+Outcome/🧩 messaging/Plugins  messaging.md',
    '+Outcome/🧩 messaging/Plugins - Pro messaging.md',
    '+Outcome/🧩 messaging/Smart Loop - messaging.md',
    '+📥 inbox/core-loop-meeting-step.md',
    '+📥 inbox/core-loop-pkm-basics-step.md',
  ].sort());
});

test('current-note tree copies update both source-context usage fields only after success', async (t) => {
  let reject_copy = false;
  let writes = 0;
  const globals = {
    navigator: { clipboard: { writeText: async () => {
      if (reject_copy) throw new Error('Clipboard denied');
      writes += 1;
    } } },
    window: undefined,
    document: undefined,
  };
  const originals = Object.fromEntries(Object.keys(globals).map((key) => [
    key, Object.getOwnPropertyDescriptor(globalThis, key),
  ]));
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }

  const { env, plugin } = build_plugin();
  const base_ctx = env.smart_contexts.new_context({
    key: 'Note.md',
    usage_ct: 7,
    last_used_at: 42,
    context_items: { 'Note.md': { key: 'Note.md', d: 0 } },
  });
  let save_calls = 0;
  base_ctx.record_usage = SmartContext.prototype.record_usage;
  base_ctx.queue_save = () => { save_calls += 1; };
  base_ctx.emit_event = () => {};
  const params = {
    source_path: 'Note.md',
    source: { actions: { source_get_context: async () => base_ctx } },
    markdown: '',
  };

  const before_copy = Date.now();
  assert.equal(await copy_current_as_link_tree(plugin, params), true);
  assert.equal(writes, 1);
  assert.equal(save_calls, 1);
  assert.equal(base_ctx.data.last_used_at >= before_copy, true);
  assert.equal(base_ctx.data.usage_ct, 8);

  const used_at = base_ctx.data.last_used_at;
  reject_copy = true;
  assert.equal(await copy_current_as_link_tree(plugin, params), false);
  assert.equal(base_ctx.data.last_used_at, used_at);
  assert.equal(base_ctx.data.usage_ct, 8);
  assert.equal(save_calls, 1);

  base_ctx.data.context_items = {};
  assert.equal(await copy_current_as_link_tree(plugin, params), null);
  assert.equal(base_ctx.data.last_used_at, used_at);
  assert.equal(save_calls, 1);

  base_ctx.data.context_items = { 'Note.md': { key: 'Note.md', d: 0 } };
  params.markdown = '```ctx\nExtra.md\n```';
  reject_copy = false;
  assert.equal(await copy_current_as_link_tree(plugin, params), true);
  assert.equal(base_ctx.data.usage_ct, 9);
  assert.equal(save_calls, 2);

  const temp_ctx = await build_current_copy_context(plugin, params);
  assert.notEqual(temp_ctx, base_ctx);
  assert.equal(env.smart_contexts.get(base_ctx.key), base_ctx);
  assert.equal(env.smart_contexts.get(temp_ctx.key), null);
  const modal = { ctx: temp_ctx, env, params: {} };
  await CopyContextModal.prototype.onChooseSuggestion.call(modal, { without_codeblock: true, d: 0 });
  assert.equal(base_ctx.data.usage_ct, 10);
  assert.equal(save_calls, 3);
  assert.equal(temp_ctx.data.usage_ct, undefined);
  assert.equal(temp_ctx.data.last_used_at, undefined);
  assert.equal(env.copied_context.data.usage_ct, undefined);
  assert.equal(env.copied_context.data.last_used_at, undefined);
  assert.equal(env.smart_contexts.get(env.copied_context.key), null);

  const final_used_at = base_ctx.data.last_used_at;
  reject_copy = true;
  await CopyContextModal.prototype.onChooseSuggestion.call(modal, { without_codeblock: true, d: 0 });
  assert.equal(base_ctx.data.usage_ct, 10);
  assert.equal(base_ctx.data.last_used_at, final_used_at);
  assert.equal(save_calls, 3);
});
