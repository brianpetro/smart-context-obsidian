# Smart Context Core v3.3

> [!NOTE] What's new in `v3.3.3`
> ### Read a note without losing your place in the Builder
>
> Which meeting note has the final decision? Open a note from the source tree to check. The Builder moves to the sidebar with your selection intact. On mobile, you can return to it in a document tab.
>
> Drop in the project brief, remove the earlier drafts, or choose **Add sources** to find another note. If a note came from a saved Context, click its badge to edit that Context. The tree updates as you go.
>
> ![Context Builder showing the source tree, estimated size and copy controls](https://smartconnections.app/assets/context-builder-current-sanitized-documentation-1280x450-desktop-2026-08-06.png)
>
> *Check the size of your selection before copying. Some source options shown here require Pro.*
>
> ### Follow the links, then choose what to keep
>
> Compare the item count and estimated size at each link depth when copying from the current note. Hold **Cmd** (Mac) or **Ctrl** (Windows and Linux) as you choose a depth to open those sources in a new Context. Trim the selection before you copy.
>
> ![Link depth choices with character and token estimates and the number of items at each depth](https://smartconnections.app/assets/context-depth-current-documentation-1200x800-desktop-2026-08-05.png)
>
> Spot a mistake in a note? Fix it and copy again. Smart Context finishes processing pending edits before copying the text.
>
> ### Keep the final say over a saved Context
>
> To prevent an AI assistant from changing your selection directly, choose **Lock direct updates** from the Context actions menu. You can keep editing the selection yourself. If you use Smart Context Pro with Smart Connect Pro, an assistant can still propose changes for you to review in Smart Inbox.
>
> ### Full release notes
>
> #### Building and reviewing a Context
>
> - The redesigned Builder brings the source tree, size estimates and copy controls together in Core and Pro.
> - Open a source to continue reviewing the same Context in the sidebar, or in a document tab on mobile. You can also choose **Open in review view** from the Context actions menu.
> - Edit the name and description in the review view. **Add sources** reopens suggestions for that Context.
> - The review view has a compact Smart Context header, clearer indentation for top-level items, and spacing between rules that adapts to the pane width.
> - Drag files from Obsidian's File explorer or drop notes and blocks from supported Smart Plugins into the review view. Folder drops add the files currently in the folder. Dynamic folder rules are a separate Pro option.
> - Drops into text fields keep their usual editing behavior. Drop highlights clear when the window loses focus.
> - Right-click a tree item to see actions for both the item in this Context and its original source.
> - Source suggestions now respect the file types for the option you choose. For example, **Notes** shows Markdown notes, Bases, and Canvas files.
>
> #### Removing items and resolving warnings
>
> - Remove several items in a row using the inline controls or menu. Pending removals stay hidden when the tree refreshes or you switch to the review view.
> - If a removal fails, the tree shows what remains in the Context.
> - Core and Pro now recognize equivalent file paths more reliably and keep folder information when combining duplicate removal requests.
> - Removing a direct selection and restoring an exclusion are separate actions. Saved Contexts now store exclusions separately from included items.
> - Open a named Context from its badge to edit items it contributes. In Core, remove those items in the named Context itself. The parent tree refreshes when the included Context changes.
> - The Builder highlights missing sources and offers to remove them in a notification.
> - Sources excluded by Smart Environment have a distinct warning. Click it to open Smart Environment settings and review the exclusions under **Sources**.
>
> #### Saved Contexts and AI updates
>
> - Start a Context with **New context** in the saved Contexts list.
> - Edit descriptions directly in the list. **Add description** no longer cuts off the Context name.
> - Choose **Lock direct updates** from the Context actions menu to block direct AI edits. Use **Unlock direct updates** to allow them again. The lock saves with the Context, and assistants can't change it.
> - You can still edit a locked Context yourself. With Smart Context Pro and Smart Connect Pro, you can also approve proposed changes in Smart Inbox.
> - Only locked Contexts show a lock icon in the list, Builder and review view. The icon has a screen reader label, with no extra tooltip. Locking or unlocking a Context leaves draft descriptions intact.
>
> #### Opening and copying sources
>
> - Right-click a note, supported image or PDF and choose **Open in Context Builder**. Use the same action on a link to add its target without leaving your note. Copying media requires Pro.
> - Open a folder in the Builder or copy its contents directly from a folder breadcrumb. Large file and folder selections are faster to work with.
> - In Connections, **Save as Smart Context** replaces **Send to Smart Context**. It brings the original source and visible results into the Builder without duplicates.
> - Hold **Cmd** (Mac) or **Ctrl** (Windows and Linux) while choosing a link depth to open the matching items through that depth in a new Context.
> - Context menus now offer **Clear this context**, **Copy link tree** and **Copy text**. Clearing a Context removes both inclusions and exclusions.
> - Text copies finish processing queued source updates first. An update notice appears only when changes are waiting.
> - Copied text and Markdown link trees identify the current file. Output templates preserve links to specific sections of a note.
> - Markdown link trees now respect filters. New checks cover filtered output and matching equivalent paths during removal.
> - Successful copies from the copy dialog and **Copy current as link tree** update the usage count and last-used time, including for temporary selections.
>
> #### Startup and commands
>
> - Open Smart Context while your vault data loads. Opening a note with an embedded Context no longer starts a full Smart Environment load.
> - Commands handle text selections and insertion points more reliably while Smart Context loads.
> - Setup stops if Smart Context is no longer active.
> - Ribbon icons keep their order at startup, and commands now have icons.

## Build context by sight, not by guesswork

Before context leaves Obsidian, you should be able to answer four questions: What is included? Where did it come from? How large is it? What rules changed the result?

The redesigned Context Builder puts those answers in one place. Assemble sources from across the vault, inspect the actual tree, remove what does not belong, and copy or save only when the package looks right.

![](https://smartconnections.app/assets/context-builder-newsletter-overview-documentation-1280x720-desktop-2026-08-04.png)

> Update all installed Smart Plugins together, then restart Obsidian. Smart Context Core v3.3 requires Smart Environment v3.

## The Builder is now the workflow

The top of the Builder shows the source count, number of selections, estimated token size, and active rules. The tree shows how the package expands, how much each source contributes, and which items came from a folder, section, or saved Context.

That makes Context useful before the copy action. You can see an overgrown folder, a source that dominates the payload, or a nested section that should be removed while the structure is still easy to change.

## Add from the vault without flattening the source

Start with the current note, one block, a folder, linked notes, similar notes, a saved Context, or selected Lookup results. Drag supported items into the Builder or start typing from most places to search for the next source.

The tree keeps the origin visible. A section remains nested under its note. A named Context remains recognizable as a reusable source. The current note is easier to spot, and section or embedded-item detail stays attached when you add it.

![](https://smartconnections.app/assets/context-builder-mixed-source-types-crop-source-dark-v3.3.2.png)

## Problems surface before the handoff

Missing items are now counted and highlighted instead of disappearing quietly. When a note moved or was deleted, the Builder gives you a direct removal path. You can clean up several broken references in succession without waiting for a complete background rerender after every click.

Include and exclude rules remain visible beside the package they shape. Expand or collapse the tree, inspect the source menu on any leaf, and understand why an item is present before it becomes part of a prompt.

![](https://smartconnections.app/assets/context-builder-missing-source-actions-crop-source-dark-v3.3.2.png)

## Copy only when it looks right

When the source set is ready, choose the output that matches the next step:

- Copy the compiled text for a one-off prompt.
- Copy a Markdown link tree when the destination needs the source structure.
- Save the reviewed package as a [named Context](https://smartconnections.app/docs/context/?utm_source=smart-context-release#smart-context-named-contexts) when the same evidence will support later work.

The copy menu, source menus, file menus, commands, and ribbon actions now use the same Smart Environment action system, so the handoff feels less like a collection of plugin-specific shortcuts.

![](https://smartconnections.app/assets/connections-context-io-to-output-100x-b05-context-codeblock-controls-editorial-publication-srgb-8df9ea54b554-2026-07-29.png)

## Smart Environment v3 makes the Builder part of the suite

The redesigned Builder sits on the same v3 foundation as Connections, Lookup, Chat, and Graph. Startup is faster, drag-and-drop preserves the source you moved, and shared menus make it easier to continue from the note or result set already in front of you.

The broader built-in embedding-model catalog and non-destructive model switching improve the semantic workflows that feed Context, while the new Environment Stats and source inspector help explain when a note was skipped, is stale, or is not embedded as expected.

Learn more about the release of [Smart Environment v3](https://smartconnections.app/smart-environment/releases/3-0/?utm_source=smart-context-release).

## Before / After

| Before | With the redesigned Context Builder |
| --- | --- |
| Context assembly and review felt like separate steps. | Add, inspect, remove, copy, and save from one visible workspace. |
| A large package was difficult to explain at a glance. | Source counts, token estimates, rules, contribution sizes, and the tree show what is actually present. |
| Nested sources could lose the reason they were included. | Notes, sections, folders, and named Contexts keep their visible origin. |
| Missing sources could fail quietly or require cleanup elsewhere. | Missing items are highlighted with a direct removal path. |
| Reusing a source set meant remembering how it was assembled. | Save the reviewed result as a named Context and use it again. |

## Supporting improvements

- Direct handoff from [Smart Lookup results](https://smartconnections.app/docs/lookup/?utm_source=smart-context-release#context-handoff) into the Builder.
- Identity-preserving drag and drop for supported Context and Obsidian items.
- Clearer context-management, source, file, command, ribbon, and codeblock actions.
- More consistent named-context identity across Smart Plugin workflows.
- Queued source re-imports complete before direct context copying when needed.

## Learn more

- [Smart Context overview](https://smartconnections.app/smart-context/?utm_source=smart-context-release)
- [Smart Context documentation](https://smartconnections.app/docs/context/?utm_source=smart-context-release)
- [Smart Context getting started](https://smartconnections.app/smart-context/getting-started/?utm_source=smart-context-release)
- [Smart Context FAQ](https://smartconnections.app/smart-context/faq/?utm_source=smart-context-release)

Updated: 2026-12-28

[More details about the latest releases](https://smartconnections.app/smart-context/releases/3-3/?utm_source=smart-context-release)
