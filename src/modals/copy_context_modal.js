import { SuggestModal, setIcon } from 'obsidian';
import './copy_context_modal.css';
import {
  build_depth_suggestions,
  build_without_codeblock_depth_zero_context_items,
  estimate_tokens,
  format_context_estimate,
} from '../utils/context_suggestions.js';

/**
 * Add grouping metadata to depth suggestions.
 *
 * @param {Array<any>} suggestions
 * @returns {Array<any>}
 */
function decorate_depth_suggestions(suggestions = []) {
  if (!Array.isArray(suggestions)) {
    return [];
  }

  const depth_values = suggestions
    .map((s) => (typeof s?.d === 'number' ? s.d : null))
    .filter((d) => typeof d === 'number');

  const min_depth = depth_values.length ? Math.min(...depth_values) : 0;

  for (let i = 0; i < suggestions.length; i += 1) {
    const item = suggestions[i];
    if (!item) continue;

    const prev = suggestions[i - 1];
    const next = suggestions[i + 1];

    const group_start = !prev || prev.d !== item.d;
    const group_end = !next || next.d !== item.d;

    item._group_start = group_start;
    item._group_end = group_end;
    item._group_gap = group_start && typeof item.d === 'number' && item.d !== min_depth;
  }

  return suggestions;
}

/**
 * Build the special temp context used for "depth 0 without codeblock".
 *
 * @param {import('smart-contexts').SmartContext} ctx
 * @returns {import('smart-contexts').SmartContext|null}
 */
function build_without_codeblock_depth_zero_context(ctx) {
  const raw_context_items = Object.values(ctx?.data?.context_items || {});
  const context_items = build_without_codeblock_depth_zero_context_items(raw_context_items);
  if (!Object.keys(context_items).length) {
    return null;
  }

  const Class = ctx?.constructor;
  if (typeof Class !== 'function') {
    return null;
  }

  const temp_ctx = new Class(ctx.env, {
    key: `${ctx.key}#temp_copy_current_without_codeblock_depth_0`,
    context_items,
  });
  temp_ctx.record_usage = ctx.record_usage.bind(ctx);
  return temp_ctx;
}

/**
 * @param {number} count
 * @returns {string}
 */
function format_items_count(count) {
  const value = Number(count) || 0;
  return value.toLocaleString();
}

/**
 * @param {object} item
 * @param {object} [params={}]
 * @param {boolean} [params.with_media=false]
 * @returns {{ icon: string, text: string, title: string }}
 */
function get_suggestion_badge(item, params = {}) {
  if (item?.without_codeblock) {
    return {
      icon: 'minus-circle',
      text: 'No codeblock',
      title: 'Copy the depth 0 context without items added by the note codeblock.',
    };
  }

  if (item?.include_inlinks) {
    return {
      icon: 'arrow-left-right',
      text: 'Include backlinks',
      title: 'Include inlinks (backlinks) in addition to outlinks.',
    };
  }

  if (params.with_media) {
    if (item?.d === 0) {
      return {
        icon: 'image-file',
        text: 'Current media',
        title: 'Only include media from the root note.',
      };
    }

    return {
      icon: 'image-file',
      text: 'Linked media',
      title: 'Only include media from outgoing links within the selected depth.',
    };
  }

  if (item?.d === 0) {
    return {
      icon: 'dot',
      text: 'Current note',
      title: 'Only include context items from the root note.',
    };
  }

  return {
    icon: 'arrow-right',
    text: 'Outlinks only',
    title: 'Only include outgoing links from the root note.',
  };
}

/**
 * @param {object} item
 * @param {object} [params={}]
 * @param {boolean} [params.with_media=false]
 * @returns {string}
 */
function build_suggestion_stats_text(item, params = {}) {
  const item_text = `${format_items_count(item?.count || 0)} ${params.with_media ? 'media item(s)' : 'items'}`;
  if (params.with_media) {
    const size_text = `${format_context_estimate(item?.size || 0)} bytes`;
    return `${size_text} | ${item_text}`;
  }

  const char_text = `${format_context_estimate(item?.size || 0)} chars`;
  const token_text = `${format_context_estimate(estimate_tokens(item?.size || 0))} tokens`;
  return `${char_text} | ${token_text} | ${item_text}`;
}

export class CopyContextModal extends SuggestModal {
  constructor(ctx, params = {}) {
    const env = ctx.env;
    const plugin = env.plugin;
    const app = plugin.app;
    super(app);
    this.app = app;
    env.create_env_getter(this);
    this.plugin = plugin;
    this.ctx = ctx;
    this.params = params;
    this.suggestions = [];
    this.use_mod_select = false;
    this.use_shift_select = false;

    this.scope.register(['Shift'], 'Enter', (evt) => {
      this.use_shift_select = true;
      this.selectActiveSuggestion(evt);
      return false;
    });

    this.scope.register(['Mod'], 'Enter', (evt) => {
      this.use_mod_select = true;
      this.selectActiveSuggestion(evt);
      return false;
    });

    this.modalEl.classList.add('sc-copy-context-modal');

    const instructions = params.with_media
      ? [
        {
          command: 'Select',
          purpose: 'Copy media using the selected depth. Use Copy text when you need text context.',
        },
      ]
      : [
        {
          command: 'Select',
          purpose: 'Copy text using the selected depth (0 = only the current note, 1 = include linked notes, 2 = links of links).',
        },
        {
          command: 'Shift + Select',
          purpose: 'Copy media using the selected depth (PRO)',
        }
      ]
    ;
    instructions.push({
      command: 'CMD/CTRL + Select',
      purpose: 'Open items through the selected depth in a new Context Builder.',
    });
    this.setInstructions(instructions);

    // add heading to this.titleEl
    this.modalEl.prepend(this.titleEl);
    this.setTitle(params.with_media ? 'Copy media' : 'Copy context');

    const button = this.titleEl.createEl('button');
    button.classList.add('clickable-icon');
    button.setAttribute('aria-label', 'Help');
    setIcon(button, 'help-circle');
    button.addEventListener('click', () => {
      window.open(
        'https://smartconnections.app/smart-context/clipboard/?utm_source=copy-modal',
        '_external',
      );
    });

    this.titleEl.classList.add('sc-copy-context-modal__title');

    window.setTimeout(() => this.inputEl.focus(), 0); // make sure input is focused (otherwise unfocussed after adding titleEl with button)
  }

  /* ------------------------------------------------------ */

  async onOpen() {
    // const ctx_items = Object.values(this.ctx.context_items.items);
    const ctx_items = this.ctx.context_items.filter((item) => {
      if (this.params.with_media) return item.is_media;
      if (item.is_media) return false;
      return true;
    });
    const raw_context_items = Object.values(this.ctx?.data?.context_items || {});

    this.suggestions = decorate_depth_suggestions(build_depth_suggestions(ctx_items, {
      raw_context_items,
    }));
    super.onOpen();
  }

  /* SuggestModal overrides                                  */
  getSuggestions() {
    return this.suggestions;
  }

  renderSuggestion(item, el) {
    el.textContent = '';
    el.classList.add('sc-copy-modal__suggestion');

    if (item.without_codeblock) {
      el.classList.add('sc-copy-modal__suggestion--without-codeblock');
    } else if (item.include_inlinks) {
      el.classList.add('sc-copy-modal__suggestion--include-inlinks');
    } else {
      el.classList.add('sc-copy-modal__suggestion--outlinks-only');
    }

    if (item._group_start) {
      el.classList.add('sc-copy-modal__suggestion--group-start');
    }
    if (item._group_end) {
      el.classList.add('sc-copy-modal__suggestion--group-end');
    }
    if (item._group_gap) {
      el.classList.add('sc-copy-modal__suggestion--group-gap');
    }

    const row = el.createDiv({ cls: 'sc-copy-modal__row' });

    const left = row.createDiv({ cls: 'sc-copy-modal__left' });
    left.createSpan({ text: `Depth ${item.d}`, cls: 'sc-copy-modal__depth' });

    const badge_meta = get_suggestion_badge(item, {
      with_media: this.params.with_media === true,
    });
    const badge = left.createSpan({ cls: 'sc-copy-modal__badge' });
    const badge_icon = badge.createSpan({ cls: 'sc-copy-modal__badge-icon' });
    setIcon(badge_icon, badge_meta.icon);

    badge.setAttribute('title', badge_meta.title);
    badge.createSpan({ text: badge_meta.text });

    row.createDiv({
      cls: 'sc-copy-modal__right',
      text: build_suggestion_stats_text(item, {
        with_media: this.params.with_media === true,
      }),
    });
  }

  async onChooseSuggestion(item, evt) {
    const open_in_builder = this.use_mod_select
      || evt?.metaKey
      || evt?.ctrlKey
    ;
    const copy_media = this.params.with_media === true
      || this.use_shift_select === true
      || evt?.shiftKey === true
    ;
    this.use_mod_select = false;
    this.use_shift_select = false;
    if (copy_media && !this.env.is_pro) {
      this?.env?.events?.emit?.('context:pro_required', {
        level: 'warning',
        message: 'Media copying is a PRO feature. Please upgrade to PRO to use this feature.',
        event_source: 'copy_context_modal.onChooseSuggestion',
        link: 'https://smartconnections.app/pro-plugins/?utm_source=context-select-copy-media',
        hide_mute_button: true,
      });
      return;
    }

    const filter = (ctx_item) => {
      if (ctx_item.data.d > item.d) return false;
      if (!item.include_inlinks && ctx_item.data.inlink) return false;
      if (copy_media && !ctx_item.is_media) return false;
      if (!copy_media && ctx_item.is_media) return false;
      return true;
    };

    if (open_in_builder) {
      const selected_ctx = item?.without_codeblock
        ? build_without_codeblock_depth_zero_context(this.ctx)
        : this.ctx
      ;
      if (!selected_ctx) {
        this?.env?.events?.emit?.('context:copy_empty', {
          level: 'warning',
          message: 'No context items to open.',
          event_source: 'copy_context_modal.onChooseSuggestion',
        });
        return;
      }

      const add_items = selected_ctx.context_items
        .filter(filter)
        .map((ctx_item) => ctx_item.key)
      ;
      this.env.smart_contexts.actions.smart_contexts_open_new({
        add_items,
        event_source: 'copy_context_modal.onChooseSuggestion',
      });
      return;
    }

    this?.env?.events?.emit?.('context:copy_started', {
      // level: 'info',
      message: copy_media ? 'Copying media...' : 'Copying text...',
      event_source: 'copy_context_modal.onChooseSuggestion',
    });

    if (item?.without_codeblock) {
      const without_codeblock_ctx = build_without_codeblock_depth_zero_context(this.ctx);
      if (!without_codeblock_ctx) {
        this?.env?.events?.emit?.('context:copy_empty', {
          level: 'warning',
          message: 'No non-codeblock depth 0 context items to copy.',
          event_source: 'copy_context_modal.onChooseSuggestion',
        });
        return;
      }

      await without_codeblock_ctx.actions.context_copy_to_clipboard({
        ...this.params,
        with_media: copy_media,
        max_depth: 0,
      });
      return;
    }

    await this.ctx.actions.context_copy_to_clipboard({
      ...this.params,
      with_media: copy_media,
      filter,
      max_depth: item.d, // for stats notification
    });
  }
}

