### Read a note without losing your place in the Builder

Which meeting note has the final decision? Open a note from the source tree to check. The Builder moves to the sidebar with your selection intact. On mobile, you can return to it in a document tab.

Drop in the project brief, remove the earlier drafts, or choose **Add sources** to find another note. If a note came from a saved Context, click its badge to edit that Context. The tree updates as you go.

![Context Builder showing the source tree, estimated size and copy controls](https://smartconnections.app/assets/context-builder-current-sanitized-documentation-1280x450-desktop-2026-08-06.png)

*Check the size of your selection before copying. Some source options shown here require Pro.*

### Follow the links, then choose what to keep

Compare the item count and estimated size at each link depth when copying from the current note. Hold **Cmd** (Mac) or **Ctrl** (Windows and Linux) as you choose a depth to open those sources in a new Context. Trim the selection before you copy.

![Link depth choices with character and token estimates and the number of items at each depth](https://smartconnections.app/assets/context-depth-current-documentation-1200x800-desktop-2026-08-05.png)

Spot a mistake in a note? Fix it and copy again. Smart Context finishes processing pending edits before copying the text.

### Keep the final say over a saved Context

To prevent an AI assistant from changing your selection directly, choose **Lock direct updates** from the Context actions menu. You can keep editing the selection yourself. If you use Smart Context Pro with Smart Connect Pro, an assistant can still propose changes for you to review in Smart Inbox.

### Full release notes

#### Building and reviewing a Context

- The redesigned Builder brings the source tree, size estimates and copy controls together in Core and Pro.
- Open a source to continue reviewing the same Context in the sidebar, or in a document tab on mobile. You can also choose **Open in review view** from the Context actions menu.
- Edit the name and description in the review view. **Add sources** reopens suggestions for that Context.
- The review view has a compact Smart Context header, clearer indentation for top-level items, and spacing between rules that adapts to the pane width.
- Drag files from Obsidian's File explorer or drop notes and blocks from supported Smart Plugins into the review view. Folder drops add the files currently in the folder. Dynamic folder rules are a separate Pro option.
- Drops into text fields keep their usual editing behavior. Drop highlights clear when the window loses focus.
- Right-click a tree item to see actions for both the item in this Context and its original source.
- Source suggestions now respect the file types for the option you choose. For example, **Notes** shows Markdown notes, Bases, and Canvas files.

#### Removing items and resolving warnings

- Remove several items in a row using the inline controls or menu. Pending removals stay hidden when the tree refreshes or you switch to the review view.
- If a removal fails, the tree shows what remains in the Context.
- Core and Pro now recognize equivalent file paths more reliably and keep folder information when combining duplicate removal requests.
- Removing a direct selection and restoring an exclusion are separate actions. Saved Contexts now store exclusions separately from included items.
- Open a named Context from its badge to edit items it contributes. In Core, remove those items in the named Context itself. The parent tree refreshes when the included Context changes.
- The Builder highlights missing sources and offers to remove them in a notification.
- Sources excluded by Smart Environment have a distinct warning. Click it to open Smart Environment settings and review the exclusions under **Sources**.

#### Saved Contexts and AI updates

- Start a Context with **New context** in the saved Contexts list.
- Edit descriptions directly in the list. **Add description** no longer cuts off the Context name.
- Choose **Lock direct updates** from the Context actions menu to block direct AI edits. Use **Unlock direct updates** to allow them again. The lock saves with the Context, and assistants can't change it.
- You can still edit a locked Context yourself. With Smart Context Pro and Smart Connect Pro, you can also approve proposed changes in Smart Inbox.
- Only locked Contexts show a lock icon in the list, Builder and review view. The icon has a screen reader label, with no extra tooltip. Locking or unlocking a Context leaves draft descriptions intact.

#### Opening and copying sources

- Right-click a note, supported image or PDF and choose **Open in Context Builder**. Use the same action on a link to add its target without leaving your note. Copying media requires Pro.
- Open a folder in the Builder or copy its contents directly from a folder breadcrumb. Large file and folder selections are faster to work with.
- In Connections, **Save as Smart Context** replaces **Send to Smart Context**. It brings the original source and visible results into the Builder without duplicates.
- Hold **Cmd** (Mac) or **Ctrl** (Windows and Linux) while choosing a link depth to open the matching items through that depth in a new Context.
- Context menus now offer **Clear this context**, **Copy link tree** and **Copy text**. Clearing a Context removes both inclusions and exclusions.
- Text copies finish processing queued source updates first. An update notice appears only when changes are waiting.
- Copied text and Markdown link trees identify the current file. Output templates preserve links to specific sections of a note.
- Markdown link trees now respect filters. New checks cover filtered output and matching equivalent paths during removal.
- Successful copies from the copy dialog and **Copy current as link tree** update the usage count and last-used time, including for temporary selections.

#### Startup and commands

- Open Smart Context while your vault data loads. Opening a note with an embedded Context no longer starts a full Smart Environment load.
- Commands handle text selections and insertion points more reliably while Smart Context loads.
- Setup stops if Smart Context is no longer active.
- Ribbon icons keep their order at startup, and commands now have icons.
