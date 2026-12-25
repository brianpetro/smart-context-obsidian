import { default_context_codeblock_type } from '../../utils/context_codeblock_constants.js';
import {
  ensure_context_codeblock_in_editor,
  get_context_codeblock_ctx_key,
  open_context_builder_for_codeblock,
} from '../../utils/context_codeblock_utils.js';

/**
 * Insert a Smart Context codeblock and open its Context Builder.
 *
 * @this {import('smart-contexts').SmartContexts}
 * @param {object} [params={}]
 * @param {CodeMirror.Editor} params.editor
 * @param {string} params.source_path
 * @param {import('obsidian').EditorPosition} [params.cursor] Cursor captured before loading.
 * @returns {boolean}
 */
export function smart_contexts_insert_codeblock(params = {}) {
  const {
    editor,
    source_path,
    event_source,
  } = params;

  if (!editor || !source_path) return false;

  ensure_context_codeblock_in_editor(editor, {
    codeblock_type: default_context_codeblock_type,
    cursor: params.cursor,
  });

  const ctx_key = get_context_codeblock_ctx_key(source_path);
  const ctx = this.get(ctx_key) || this.new_context({ key: ctx_key });
  ctx.data.codeblock_type = default_context_codeblock_type;

  open_context_builder_for_codeblock(ctx, {
    event_source,
  });
  return true;
}

export const commands = {
  'context-codeblock': {
    name: 'Insert codeblock',
    icon: 'file-code',
    context: 'editor',

    register_when({ plugin }) {
      return plugin.manifest.id === 'smart-context';
    },

    params({ editor, editor_ctx, checking }) {
      return {
        editor,
        cursor: !checking && editor?.getCursor ? { ...editor.getCursor() } : undefined,
        source_path: editor_ctx?.file?.path || '',
      };
    },

    get_scope({ env }) {
      return env.smart_contexts;
    },

    when({ params, scope, editor_ctx }) {
      return Boolean(
        scope
        && params.editor
        && params.source_path
        && editor_ctx?.file?.path === params.source_path
        && (!editor_ctx.editor || editor_ctx.editor === params.editor)
      );
    },
  },
};
