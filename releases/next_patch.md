### See exactly what you are about to copy

The redesigned Builder puts your source tree, estimated size, and copy controls in one place. Open an included saved Context from its badge, see it refresh when it changes, remove several items one after another, and clean up missing sources before copying.

![[context-builder-current-sanitized-documentation-1280x450-desktop-2026-08-06.png]]

*Review the source tree, estimated size, and copy controls together before using the Context. This capture also shows Pro source modes.*

Saved Contexts are easier to scan and maintain, too: edit descriptions directly in the list without the description control cutting off their names.

### Copy the latest version of your Context

Before copying to the clipboard, Smart Context processes queued note updates so the compiled text reflects your latest changes. Context output and the link tree also identify the current file, making its role in the selection explicit.

### Follow links, then fine-tune the selection

Hold Cmd on macOS or Ctrl on Windows/Linux while choosing a link depth to open everything through that depth as a new Context in the Builder. Review the estimated size first, then adjust the selection before copying.

![[context-depth-current-documentation-1200x800-desktop-2026-08-05.png]]

*Compare the expected characters, tokens, and item count at each depth before opening the selection in the Builder.*

### Full release notes

#### Builder and saved Contexts

- Redesigned the Context Builder with the v2 interface used by Core and Pro.
- Named Context badges in the tree now open the included Context.
- The tree refreshes when an included named Context changes.
- Remove several items in succession without waiting for background processing and a full redraw after each removal.
- Missing items are highlighted in the Builder, with a notification that offers to remove them.
- Item removal now handles differences in path formatting more consistently, with automated checks for path normalization and matching.
- Hold Cmd on macOS or Ctrl on Windows/Linux while selecting a link depth to open all items through that depth as a new Context in the Builder.
- Edit descriptions directly in the named Contexts list. The **Add description** control no longer cuts off Context names.
- Context suggestions now support source filters.

#### Copying and output

- Clipboard copies process queued source updates before compiling the text. An information notice appears only when updates are waiting.
- Context output and the link tree now identify the current file.
- Context-output templates preserve the section reference when an item links to a specific part of a note.
- Context menus now include options to clear the selection, copy the link tree, and copy the text to the clipboard.
- Individual items in the context tree now provide context-item and source menus.
- Markdown context-tree output now supports filtering, with automated checks.

#### Integrations and maintenance

- Updated the Connections-to-Context handoff to remain compatible with the revised Connections integration.
- Removed exclusion metadata from stored context items.


Improved: drag-and-drop functionality by adding window blur event handling in post_process



- Added a reusable Context Builder review view bound to the same SmartContext as the modal. Opening a source hands review to the sidebar; mobile uses a document-tab fallback. Add sources reopens the existing suggestion modal.
- Added review-view name/description editing, compact action controls, Smart Context branding, responsive rules spacing, and clearer root-item indentation. The registered header follows build_html, render, and post_process; styles are scoped to the review view.
- Added native File Navigator and Smart source/block drops through the shared resolver and configured Context add action. Folder drops add resolved files, not dynamic Pro folder rules; text-editor drops retain editor behavior.
- Canonical Builder inline/menu removal shares a pending queue, preserves folder metadata, batches at the render boundary, and keeps pending rows hidden across updates and view handoff. Failures reconcile from actual membership rather than inventing rollback.
- Direct inclusion removal is separate from exclusion restoration. Core and Pro reuse the shared target normalizer, which preserves folder:true when duplicate targets are merged. Core named-context removal restrictions remain intact.



Improved: enhance environment exclusion handling in context builder tree with visual indicators and settings link


feat: enhance onload sequence by registering ribbon actions before initializing (resolved: preserve ribbon icon ordering)


Added: new context button to contexts list view


Added: Context actions menus can lock or unlock direct AI updates. The named Contexts list, Builder, and Context review view show a lock icon only when locked, with an aria-label and no title attribute, without replacing active description inputs. Human edits and approved proposals remain available; the toggle uses the existing Context save queue and is not a public Tool.


fix: update menu title from 'Send to Smart Context' to 'Save as Smart Context'


Added: bind record_usage method to temp context in copy context modal and update usage fields in copy_current_as_link_tree function


- Right-click notes, images, and PDFs to open them directly in Context Builder.
- Add linked notes to Context Builder without leaving your current note.
- Open or copy entire folders directly from folder breadcrumbs.
- Improved performance when selecting large groups of files and folders.


fix: improve registration checks and refactor onload initialization


- Open Smart Context immediately without waiting for your vault data to load.
- Notes containing embedded Contexts can open without triggering a full Smart Environment load.
- Improved handling of editor selections and insertion locations when running commands during loading.


feat: add icons to commands for improved UI clarity
