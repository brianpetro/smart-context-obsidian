/** Whether the action still belongs to the live Context shown by the UI. */
function is_current_context(context) {
  return Boolean(context && !context.deleted && context.collection?.get(context.key) === context);
}

/**
 * Toggle the direct Tool update policy using the existing human-edit save queue.
 * This does not prevent Builder edits or approved Inbox proposals.
 *
 * @this {import('smart-contexts').SmartContext}
 * @param {object} [params={}]
 * @returns {{locked: boolean}}
 */
export function context_toggle_lock(params = {}) {
  if (!is_current_context(this)) throw new Error('Smart Context is no longer available');

  const locked = this.data.locked !== true;
  this.data.locked = locked;
  this.queue_save();
  this.emit_event('context:updated', {
    locked,
    updated: ['locked'],
    event_source: params.event_source || 'context_toggle_lock',
  });
  return { locked };
}

export const display_name = 'Toggle Context lock';
export const action_scope = { type: 'item', collection_key: 'smart_contexts', item_arg: 'context_key' };
export const menus = {
  'smart_context:action_menu': {
    title() { return this.scope.data.locked === true ? 'Unlock direct updates' : 'Lock direct updates'; },
    icon() { return this.scope.data.locked === true ? 'lock-open' : 'lock'; },
    order: 20,
    when() { return is_current_context(this.scope); },
  },
};
// Human UI policy control, never an external Tool that could bypass the lock.
export const tool = false;
export const version = '1.0.0';
