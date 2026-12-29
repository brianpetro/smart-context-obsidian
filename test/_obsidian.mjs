// Extend the shared desktop fixture with the Context Builder's host boundary.
export * from '../../obsidian-smart-env/test/_obsidian.mjs';
import { ItemView as BaseItemView } from '../../obsidian-smart-env/test/_obsidian.mjs';
import { registerHooks } from 'node:module';

globalThis.window = { setTimeout, clearTimeout };

registerHooks({
  resolve(id, context, next) {
    if (id === 'obsidian') return { shortCircuit: true, url: import.meta.url };
    if (id === 'obsidian-smart-env') id += '/index.js';
    if (id.startsWith('obsidian-smart-env/')) return next(new URL('../../' + id, import.meta.url).href, context);
    return next(id, context);
  },
});

export class MarkdownView {}
export class HoverPopover {}
export class SuggestModal {}
export class ItemView extends BaseItemView {
  async setState() {}
  async onClose() {}
}
export class Menu {
  items = [];
  addItem(configure) {
    const item = {};
    configure(item);
    this.items.push(item);
    return this;
  }
  addSeparator() {}
  showAtMouseEvent() {}
}
export const setIcon = (element, icon) => element.setAttribute('data-icon', icon);
