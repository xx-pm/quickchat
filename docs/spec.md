# Quickchat: Project Spec

Status: Draft v0.4 (2026-12-02)
Working title: Quickchat

Changes from v0.1: all model traffic goes through the LiteLLM gateway (Claude on AWS Bedrock), web search becomes a client-side tool backed by Tavily, the app becomes an MCP client that renders MCP Apps, a design direction is added, and the panel hides on blur.

## 1. Problem

The classic ChatGPT macOS app reaches end of life. Its best feature was a global hotkey that opens a small floating chat window over any app, including full-screen apps. You can type, paste a screenshot, get an answer, and close it again in seconds. No other app has matched that flow.

Quickchat rebuilds that flow as a minimal, fast macOS app. It talks to models through the user's LiteLLM gateway, can use tools from MCP servers, and renders interactive MCP App interfaces inside the chat.

## 2. Goals and non-goals

### Goals

- A global hotkey opens a floating chat panel with the cursor in the input field. It must feel instant.
- Screenshots go into the chat with one hotkey, by paste, or by drag and drop.
- Answers stream token by token, including answers that use web search or tools.
- Web search works and shows its sources.
- The app uses tools from MCP servers and renders MCP Apps (interactive `ui://` interfaces) inline.
- The look and feel is that of a modern chat app in the style of current Claude and ChatGPT clients.
- Conversations are saved locally and can be continued in a full main window.
- The app stays minimal: few dependencies, few settings, no own backend.

### Non-goals (for now)

- Windows or Linux
- Own server, sync, or multiple users
- Local stdio MCP servers (only servers behind the gateway)
- Autonomous agents, scheduled tasks, file system access
- Image generation, voice output
- App Store distribution

## 3. Decisions

| # | Topic | Decision | Status |
| --- | --- | --- | --- |
| D1 | Platform | macOS only (Apple Silicon) | Confirmed 2026-12-02 |
| D2 | Shell | Tauri 2 (Rust) | Confirmed 2026-12-02 |
| D3 | Frontend | Vite + React + TypeScript, no Next.js | Recommended, not contested |
| D4 | Model access | Everything through the LiteLLM gateway. Claude runs on AWS Bedrock behind it. No direct provider keys in the app | Confirmed 2026-12-02 |
| D5 | Repository | Own repository, open source | Confirmed 2026-12-02 |
| D6 | Name | "Quickchat" as working title | Confirmed 2026-12-02 |
| D7 | Panel hides on blur | Yes, by default. A setting turns it off | Confirmed 2026-12-02 |
| D8 | Wire format to LiteLLM | Anthropic Messages format (`/v1/messages`) for all models | Confirmed 2026-12-02, verify in M0 |
| D9 | Web search | Client-side `web_search` tool that calls the Tavily API directly with the user's Tavily key | Confirmed 2026-12-02 |
| D10 | MCP Apps in the MVP | Yes, part of M1 | Confirmed 2026-12-02 |
| D11 | App type | A full native chat app with Dock icon, main window, chat history, and several chats, plus the hotkey panel | Confirmed 2026-12-02 |
| D12 | Local storage | SQLite only (no server, no sync) | Confirmed 2026-12-02 |
| D13 | Panel look | Opaque white background (dark mode: opaque dark), no translucent blur: blur over busy backgrounds was hard to read | Confirmed 2026-12-02 |

Why no Next.js: Next.js is mainly a server framework. A desktop app has no server, so Next.js would run as a static export and add build overhead without benefit.

### Why D8: one wire format

Claude is the main model family. LiteLLM's Anthropic-compatible endpoint keeps Claude's features intact: thinking blocks, prompt caching, images, and `tool_use`. LiteLLM translates the same format for other models it routes. So the app needs only one adapter. If M0 shows that non-Claude models break on this endpoint, a second adapter for `/v1/chat/completions` is added.

### Why D9: web search as a client tool

Facts checked on 2026-12-02:

- Anthropic's server-side web search tool is not available on AWS Bedrock.
- LiteLLM has a "websearch interception" feature for Bedrock. It runs the search loop on the gateway, but it converts streaming requests into non-streaming ones (LiteLLM `integrations/websearch_interception/ARCHITECTURE.md`, v1.84.0). The answer would arrive in one block after all searches. That breaks the "snappy" goal.
So the app defines its own `web_search` tool, runs the tool loop itself (it needs one for MCP anyway), and calls the Tavily search API directly with the user's Tavily key. Streaming stays on for every step, and sources come back in a known format. (LiteLLM's own search API, `/v1/search/{search_tool_name}`, would also work but adds gateway configuration without a benefit for a single user.)

## 4. Core flows

### F1: Quick question

1. The user presses `⌥Space` in any app, including a full-screen app.
2. The panel appears centred in the upper third of the active screen. The input field has focus.
3. The user types and presses `↩`.
4. The panel opens to its maximum height when the message is sent, so it does not resize (and flicker) while the answer streams. The answer streams into it and scrolls.
5. The user presses `Esc` or clicks outside the panel. The panel hides. The previous app gets focus back.
6. Pressing `⌥Space` again shows the same conversation and any unsent draft.

### F2: Question about the screen

1. The user presses `⌥⇧Space`.
2. The native macOS region selection appears (crosshair).
3. After the selection, the panel opens with the screenshot attached as a thumbnail. The input field has focus.
4. If the user cancels the selection with `Esc`, nothing opens.

### F3: Continue in the main window

1. In the panel, the user presses `⌘O`, presses `⌘↩` with empty input, or clicks "Open in window".
2. The main window opens with the same conversation. The panel hides.

### F4: New conversation

- `⌘N` starts a new conversation.
- A panel conversation idle for longer than a configurable time (default: 30 minutes) starts fresh on the next `⌥Space`. The old one stays in the history.

### F5: Answer with tools

1. The user asks something that needs a tool, for example "Show my open Linear issues".
2. The model calls an MCP tool. The chat shows a compact step line: "Linear · list_issues".
3. Read-only tools run at once. Tools with side effects show an inline confirmation ("Run" / "Deny") first.
4. If the tool has an MCP App, its interface renders inline below the step line. The user can interact with it.
5. The model continues streaming its answer after the tool result.

## 5. Functional requirements

### Chat

- FR1: Send with `↩`. `⇧↩` inserts a line break.
- FR2: Responses stream. Markdown is rendered, including code blocks with a copy button, tables, and lists.
- FR3: `Esc` while streaming stops the response. The partial answer is kept.
- FR4: Regenerate the last answer (`⌘R`).
- FR5: Copy the last answer (`⌘⇧C`).
- FR6: Edit and resend the last user message (`↑` in empty input).

### Attachments

- FR7: Paste images from the clipboard with `⌘V`.
- FR8: Drag and drop images onto the panel or main window.
- FR9: Region screenshot via hotkey (F2) or a button in the composer.
- FR10: Attachments show as thumbnails that can be removed before sending.
- FR11: Images are downscaled before sending (see 8.7).
- FR12: Formats: PNG, JPEG, WebP, GIF (first frame). PDFs are out of scope for the MVP.

### Models

- FR13: The app reads the model list from the gateway (`GET /v1/models`). The user picks which models appear in the picker and in which order.
- FR14: The user picks a model per conversation in the composer. `⌘1` to `⌘9` switch between the first nine models.
- FR15: Each model entry has a display name and a reasoning level (low, medium, high). The panel defaults to low for speed.
- FR16: The model can change within a conversation (see 8.4 for history replay).

### Web search

- FR17: Web search is available by default and can be turned off per message (`⌘K` or a toggle in the composer). The model decides whether to search.
- FR18: While searching, a step line shows the query ("Searching: <query>").
- FR19: Sources appear as compact chips under the answer and open in the default browser.
- FR19a: Citations `[n]` in the answer render as small links to source n. Numbers stay unique within one answer, also across several searches, and match the numbered chips.

### MCP tools

- FR20: The app connects to MCP servers that the gateway exposes. The settings list which servers are on.
- FR21: Tools of enabled servers are offered to the model. The tool list is loaded at app start and cached.
- FR22: Each tool call shows as a collapsible step line with server, tool name, input, and result.
- FR23: Tools marked read-only (`readOnlyHint`) run without asking. All other tools ask for confirmation inline. The user can choose "Always allow" per tool.
- FR24: A tool loop runs at most 10 steps per answer, then stops with a note.

### MCP Apps

- FR25: If a tool declares a UI resource (`ui://`), the app fetches it and renders it inline in a sandboxed iframe below the step line.
- FR26: The app passes the tool input and result to the MCP App and handles its requests: calling tools of the same server, sending a follow-up message into the chat, opening links in the browser, and resizing.
- FR27: Tool calls requested by an MCP App follow the same confirmation rules as FR23.
- FR28: In the panel, an MCP App renders at panel width with a maximum height. A button opens the conversation in the main window for more space.
- FR29: Old conversations show the MCP App again from a cached copy of the UI resource. Interaction needs a live server connection; without it, the App shows as read-only.

### History

- FR30: All conversations are saved locally (SQLite).
- FR31: The main window lists conversations by last activity, grouped (Today, Yesterday, Previous 7 days, Older).
- FR32: The title is the first user message, shortened to 60 characters. Model-generated titles come in M2.
- FR33: Delete a conversation (with confirmation).

### Settings

- FR34: Gateway base URL and LiteLLM virtual key. The key is stored in the macOS Keychain.
- FR35: Hotkeys for the panel and the screenshot.
- FR36: Model picker list (FR13), default model, reasoning level per model.
- FR37: Web search default and the Tavily API key (stored in the macOS Keychain).
- FR38: MCP servers on or off, and the per-tool "Always allow" list.
- FR39: An optional system prompt.
- FR40: Hide panel on blur (default on), launch at login. The app has a Dock icon (D11). Clicking it shows the main window; closing the main window only hides it.

## 6. Design

The look follows the pattern of current Claude and ChatGPT clients: calm, text first, lots of space. It takes over the patterns, not the brands: no logos, no proprietary fonts, no copied colours.

### Principles

- Content first. Chrome (borders, toolbars, labels) is reduced to what the user needs right now.
- Assistant answers have no bubble. They are plain text in a reading column. User messages sit in a soft, right-aligned bubble.
- Tool use and search are visible but quiet: one-line steps that expand on click.
- One accent colour. Everything else is neutral greys.
- Full light and dark mode, following the system.

### Elements

| Element | Pattern |
| --- | --- |
| Reading column | Max. 720 px wide in the main window, centred. Body text 15 to 16 px, line height about 1.6 |
| Composer | Rounded container at the bottom with the text field, attachment thumbnails above the text, and a bottom row with attach button, model picker, web search toggle, and send/stop button |
| User message | Soft grey bubble, right-aligned, max. about 80 % of the column |
| Assistant message | No bubble, full column width, Markdown with clear heading and list spacing |
| Step line | Small grey text with icon: "Searched the web · 4 sources", "Linear · list_issues". Click expands input and result |
| Thinking | When the model streams a thinking summary, a collapsed "Thinking …" line with a subtle shimmer while active |
| Sources | Small chips with favicon and domain under the answer |
| Code block | Dark surface, language label, copy button, horizontal scroll |
| MCP App | Card with a thin border and the server name as a small label; the iframe fills the card |
| Sidebar | Narrow, grouped by date, "New chat" at the top, search field in M2 |
| Panel | Same components as the main window, compact spacing, opaque white (dark: opaque dark) background, rounded corners, no title bar |

### Typography and motion

- System font (SF Pro) for the UI and text, SF Mono for code. No web fonts, so nothing loads at start.
- Motion is short and functional: the panel fades and scales in within 120 ms; new content appears without layout jumps; no decorative animation.

### Accessibility

- Every action has a keyboard shortcut and a visible focus state.
- Contrast meets WCAG AA in both modes.
- Respect "Reduce motion".

## 7. Keyboard shortcuts

| Shortcut | Action | Scope |
| --- | --- | --- |
| `⌥Space` | Show or hide the panel | Global |
| `⌥⇧Space` | Region screenshot, then panel | Global |
| `↩` / `⇧↩` | Send / line break | Input |
| `Esc` | Stop streaming, otherwise hide the panel | Panel |
| `⌘N` | New conversation | App |
| `⌘O` | Open conversation in main window | Panel |
| `⌘↩` | Open conversation in main window (empty input) | Panel |
| `⌘K` | Toggle web search for the next message | App |
| `⌘1` to `⌘9` | Switch model | App |
| `⌘R` | Regenerate last answer | App |
| `⌘⇧C` | Copy last answer | App |
| `⌘,` | Settings | App |

## 8. Architecture

### 8.1 Overview

```
┌──────────────── Rust (thin native layer) ────────────────┐
│ global shortcuts · panel window (NSPanel) · screenshot    │
│ Keychain · SQLite · app data folder · tray · sandbox origin│
└────────────────────────────┬──────────────────────────────┘
                             │ Tauri commands and events
┌────────────────────────────┴──────────────────────────────┐
│ React app (one bundle, two windows: "panel", "main")      │
│ chat UI · conversation store · image pipeline              │
│ model adapter · tool loop · MCP client · MCP App host      │
└────────────────────────────┬──────────────────────────────┘
                             │ HTTPS
┌────────────────────────────┴──────────────────────────────┐
│ LiteLLM gateway                                            │
│  /v1/messages ──► Claude on AWS Bedrock (+ other models)   │
│  /mcp/… ──► MCP servers (Linear, Jira, …)                  │
└────────────────────────────────────────────────────────────┘
            Tavily search API (direct, for web_search)
```

Principle: Rust does only what the web view cannot do. Chat logic, tool loop, and MCP live in TypeScript.

### 8.2 Tech stack

| Area | Choice |
| --- | --- |
| Shell | Tauri 2 |
| Frontend | Vite, React, TypeScript (strict), Tailwind CSS |
| Package manager | Bun |
| Model API | Official `@anthropic-ai/sdk` with `baseURL` set to the gateway |
| MCP | Official `@modelcontextprotocol/sdk` client (Streamable HTTP transport) |
| MCP Apps | Host side of the MCP Apps extension SDK (package name to verify in M0) |
| Markdown | `react-markdown` + `remark-gfm`, memoised per block; syntax highlighting loaded lazily |
| Storage | SQLite via `tauri-plugin-sql` |
| Hotkeys | `tauri-plugin-global-shortcut` |
| Panel | `tauri-nspanel` (community plugin), verify in M0 |
| Keychain | Apple's `/usr/bin/security` tool behind a Tauri command (see 8.9) |
| Autostart | `tauri-plugin-autostart` |
| HTTP fallback | `tauri-plugin-http` fetch, only if CORS or WebKit streaming fails |

New dependencies need a reason. No UI component library, no state library unless React state becomes a real problem.

### 8.3 Rust commands

| Command | Purpose |
| --- | --- |
| `capture_region() -> Option<path>` | Runs `screencapture -i -x <tmp>.png`. Returns `None` if the user cancelled. |
| `get_secret(name)` / `set_secret(name, value)` | Keychain read and write through `/usr/bin/security` (LiteLLM virtual key, Tavily key), see 8.9. |
| `show_panel()` / `hide_panel()` | Panel visibility, focus, and hide on blur. |
| `open_in_main(conversation_id)` | Shows the main window and routes it to the conversation. |
| `save_attachment(bytes, mime) -> path` | Stores an image in the app data folder. |

Rust also serves a separate custom-protocol origin for the MCP App sandbox (see 8.6).

Events from Rust to the web view: `panel:shown`, `panel:hidden`, `screenshot:captured(path)`.

### 8.4 Model adapter

One adapter talks to the gateway in the Anthropic Messages format:

```ts
interface ModelAdapter {
  stream(request: ChatRequest, signal: AbortSignal): AsyncIterable<ModelEvent>;
}

type ModelEvent =
  | { type: "text"; delta: string }
  | { type: "thinking"; delta: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "done"; stopReason: string; usage?: Usage; raw: unknown }
  | { type: "error"; error: ChatError };
```

- `ChatRequest` holds the history, the model entry, the system prompt, and the tool definitions (web search plus enabled MCP tools).
- Reasoning level maps to `output_config.effort` for Claude models. M0 checks that LiteLLM passes this field to Bedrock.
- Thinking display is set to `summarized` so the UI can show the "Thinking …" line instead of a silent pause.
- Prompt caching is on (automatic `cache_control`), so long conversations stay fast. M0 checks it works through the gateway.
- `stop_reason: "refusal"` shows a clear message in the UI.

History replay: each assistant message stores the raw content blocks as returned. For the same model, the adapter sends them back unchanged (this keeps thinking blocks valid). After a model switch, it sends them back too; the API drops blocks the new model cannot read.

### 8.5 Tool loop

```
send request
  └─ stream text / thinking
  └─ stop_reason == "tool_use"?
       ├─ for each tool call (in parallel):
       │    web_search  → POST https://api.tavily.com/search
       │    MCP tool    → confirmation (if needed) → tools/call via MCP
       ├─ append all tool results in one user message
       └─ send again (max. 10 rounds)
```

- `web_search` has a fixed schema (`query`, optional `max_results`). Results go back to the model as text with numbered sources; the same sources feed the UI chips.
- Tool errors go back to the model as an error result, not as a crash.
- Stopping (`Esc`) aborts the current request and any running tool calls.

### 8.6 MCP client and MCP Apps host

**Connections**

- The app opens one MCP session per enabled server through the gateway. Reason: LiteLLM v1.84.0 answers `resources/read` only when exactly one server is in scope ("read_resource currently supports exactly one allowed server"), and MCP Apps need `resources/read`.
- Sessions connect in the background at app start and reconnect on demand. The tool list is cached.
- Tool names are prefixed with the server name so they stay unique for the model.

**MCP Apps rendering**

MCP Apps is the official MCP extension (since 2026-01-26) that grew out of MCP-UI. A tool declares a `ui://` resource; the host renders it in a sandboxed iframe and talks to it with JSON-RPC over `postMessage`.

1. A tool result arrives for a tool that declares a UI resource.
2. The host reads the resource (`resources/read`) and caches the HTML by server and URI.
3. The HTML renders in an iframe on a separate origin served by Rust, with `sandbox` set to allow scripts only. It gets no access to the app's origin, Tauri APIs, or the Keychain.
4. The host bridge sends the tool input and result to the App, and handles its requests (FR26). Every request is checked against the server the App belongs to.
5. The iframe's content security policy follows the resource's declared domains. Anything not declared is blocked.

M0 verifies that the gateway keeps the `_meta` fields that link a tool to its UI resource.

### 8.7 Image pipeline

1. Get the image (paste, drop, or `capture_region`).
2. Downscale in the web view to a long edge of at most 1568 px.
3. Screenshots stay PNG (sharp text). Photos become JPEG at quality 85 if that is smaller.
4. Save the file with `save_attachment` and show the thumbnail.
5. When sending, base64-encode the stored file into the request.

### 8.8 Data model (SQLite)

```sql
CREATE TABLE conversations (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  model       TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,  -- order within the conversation
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  ui              TEXT NOT NULL,     -- JSON: the message as the UI shows it (text, steps, sources, metrics)
  api             TEXT NOT NULL,     -- JSON: the API messages this UI message produced, replayed unchanged
  created_at      INTEGER NOT NULL
);

CREATE TABLE ui_resources (
  server     TEXT NOT NULL,
  uri        TEXT NOT NULL,
  html       TEXT NOT NULL,
  meta       TEXT,                -- JSON: declared domains, sizing hints
  fetched_at INTEGER NOT NULL,
  PRIMARY KEY (server, uri)
);

CREATE INDEX messages_by_conversation ON messages(conversation_id, seq);
CREATE INDEX conversations_by_update ON conversations(updated_at DESC);
```

A user row's `api` holds its user message. An assistant row's `api` holds the assistant and tool-result messages of that turn. Loading a conversation concatenates all `api` arrays into the request history.

Migration 1 (built) creates `conversations` and `messages`. `ui_resources` follows with the MCP work.

Images are stored inline as base64 in `api` for now. Before the history grows large, they move to files in the app data folder with a reference in `api` (open task for M1).

The database lives in `~/Library/Application Support/io.github.xx-pm.quickchat/quickchat.db`. Settings (without secrets) are in the web view's localStorage during the spike and move to a JSON file in M1.

### 8.9 Security and privacy

- The LiteLLM virtual key and the Tavily key live only in the macOS Keychain, never in files, logs, SQLite, or Git. They are stored as generic passwords (service `Quickchat`, accounts `litellm_key`, `tavily_key`) through Apple's `/usr/bin/security` tool and cached in Rust after the first read. Reason: the Keychain checks access against the caller's code signature. Ad-hoc signed development builds change it with every rebuild, so macOS kept asking and "Always Allow" did not stick. `security` keeps a stable Apple signature and, as the creator of the items, reads them without a dialog. Trade-off: any program running as the same user can read the items through `security`. Signed releases can move back to the Keychain API with a per-app access list. Keys go to `security` on stdin, never as arguments, so they do not appear in the process list.
- The app's content security policy allows connections only to the configured gateway host and `api.tavily.com`.
- MCP Apps run on a separate origin in a sandboxed iframe, without access to the app or its secrets (8.6).
- Tools with side effects need confirmation (FR23, FR27).
- Markdown rendering does not execute HTML from model output. Links open in the default browser.
- No telemetry, no analytics, no crash reporting to third parties. Usage is logged only by the gateway, as it already is.

## 9. Performance budgets

"Snappy" is the main product requirement. Targets, measured on an Apple Silicon Mac with a release build:

| Metric | Target |
| --- | --- |
| Hotkey to visible panel with focused input | ≤ 50 ms typical, ≤ 100 ms worst case |
| Keystroke to rendered character | ≤ 16 ms |
| `↩` to request on the wire (text only) | ≤ 30 ms |
| Typing indicator after sending | ≤ 100 ms |
| Downscaling a 5K screenshot | ≤ 150 ms |
| Rendering streamed tokens | No dropped frames at 60 fps |
| MCP App visible after its tool result (cached resource) | ≤ 200 ms |
| Cold start to tray icon | ≤ 1 s |
| Idle memory | ≤ 150 MB |
| App bundle | ≤ 20 MB |

Time to first token depends on the gateway, Bedrock, and the model, and is measured but not budgeted.

Rules that keep the budgets:

- The panel window is created once and kept alive.
- MCP sessions and tool lists are ready before the first message.
- Streamed tokens are batched per animation frame. Finished Markdown blocks are memoised.
- Syntax highlighting loads only when the first code block appears.
- SQLite writes happen after a step ends, not per token.

## 10. Error handling

| Case | Behaviour |
| --- | --- |
| No gateway URL or key | Inline message with a button to open Settings |
| 401 / invalid key | Inline message: "Key rejected", link to Settings |
| 429 / rate limit | Inline message with the retry time; one automatic retry |
| Gateway unreachable | Inline message; the draft stays in the input |
| Stream breaks mid-answer | Keep the partial answer, mark it incomplete, offer "Retry" |
| Model refusal | "The model declined this request" |
| Search fails | Error result to the model; step line shows "Search failed" |
| MCP server unreachable | Its tools are left out of the request; a quiet notice in the step line if the model asked for one |
| MCP tool error | Error result to the model; step line shows the error |
| MCP App fails to load | Card shows "Interface could not be loaded"; the text result stays visible |
| Tool loop limit reached | Stop with a note and a "Continue" button |
| Screenshot permission missing | Explain the macOS setting and offer a button that opens it |

## 11. Milestones

### M0: Spike (answers the risky questions)

Progress (2026-12-02): panel, hotkeys, screenshot, Keychain, streaming through LiteLLM, Tavily web search, image paste, and a settings view with a "Test request" check are built. The maintainer confirmed a streamed answer through the gateway (Claude Sonnet 5.5, first token 703 ms). Not yet built: the MCP part (last three criteria).

Pulled forward from M1 on the maintainer's request (D11, D12): main window with sidebar, several chats, chat history in SQLite, Dock icon, and "Open in window" from the panel.

Acceptance criteria:

- [ ] The panel opens over a full-screen app and on another Space, with keyboard focus in the input, and hides on blur.
- [ ] Hotkey to visible panel is measured and within the 100 ms worst case.
- [ ] `screencapture -i` works from the app, including the permission prompt; cancelling returns nothing.
- [ ] A streamed answer from a Claude model on Bedrock comes through LiteLLM `/v1/messages`, with an image, from the web view.
- [ ] `output_config.effort`, thinking summaries, and prompt caching pass through the gateway (or the gaps are written down).
- [ ] A non-Claude model works on the same endpoint, or D8 is revised.
- [ ] The client-side `web_search` tool works through the Tavily API, with streaming on before and after the search.
- [ ] One MCP server through the gateway: list tools, call a tool, read a `ui://` resource, and keep the tool's UI `_meta`.
- [ ] A sample MCP App renders in a sandboxed iframe on a separate origin in WebKit, and receives the tool result.
- [ ] Decision recorded: SDK fetch in the web view, or `tauri-plugin-http`.

### M1: MVP

Scope: flows F1 to F5; FR1 to FR40 except FR4, FR6, FR14 shortcuts, and FR32 model titles (these move to M2); design as in section 6.

Acceptance criteria:

- [ ] Flows F1 to F5 work end to end.
- [ ] All performance budgets in section 9 are met and the measurements are in `docs/perf.md`.
- [ ] Error cases in section 10 are handled.
- [ ] Neither key appears in any file, log, or the SQLite database.
- [ ] An MCP App cannot reach the app's origin or Tauri APIs (manual test with a hostile sample App).
- [ ] Type check, lint, unit tests, and a release build pass.

### M2: Polish

- Regenerate, edit last message, model shortcuts (FR4, FR6, FR14).
- Model-generated titles, search in the history.
- Launch at login and a stable code-signing setup.

### Later (not planned)

Voice input, PDF attachments, automatic screenshot of the frontmost window as context, prompt presets, local stdio MCP servers, A2UI rendering, Homebrew cask.

## 12. Testing

- Model adapter and tool loop: unit tests with recorded SSE streams (`bun test`), including tool calls, refusals, aborted streams, and the step limit.
- MCP client and App bridge: tests against a small local MCP test server with one tool and one `ui://` resource.
- Image pipeline: unit tests for size limits and format choice.
- Rust: `cargo test` only where logic exists.
- Performance: manual checklist with measured values per release in `docs/perf.md`.
- Manual smoke test per release: flows F1 to F5.

## 13. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| `tauri-nspanel` does not give reliable focus over full-screen apps | Core flow broken | Test first in M0; Electron as fallback |
| LiteLLM drops Claude-specific fields (effort, thinking, caching) on the way to Bedrock | Slower or weaker answers | Check in M0; adjust gateway config or accept the gap |
| LiteLLM MCP gateway drops the UI `_meta` or limits `resources/read` | No MCP Apps | One session per server (8.6); check in M0; LiteLLM upgrade or a direct connection per server as fallback |
| MCP App sandbox in WebKit behaves differently from Chromium | Apps break or escape the sandbox | Separate origin plus `sandbox`; hostile sample App test in M1 |
| macOS asks again for screen recording permission after every rebuild | Annoying during development | Sign builds with a stable local development certificate |
| Tools with side effects run by mistake | Real changes in Linear, Jira, … | Confirmation by default (FR23) |
| Scope creep toward a full chat platform | The app loses speed | Non-goals in section 2; new features must keep the budgets in section 9 |

## 14. Repository layout

```
quickchat/
├── src/
│   ├── windows/panel/      # panel entry and layout
│   ├── windows/main/       # main window entry and layout
│   ├── chat/               # shared chat components (messages, composer, steps)
│   ├── model/              # gateway adapter, types
│   ├── tools/              # tool loop, web_search
│   ├── mcp/                # MCP sessions, App host bridge
│   ├── images/             # downscale and encode
│   └── store/              # conversations, SQLite access
├── src-tauri/              # Rust: commands, panel, shortcuts, tray, sandbox origin
├── tests/
├── docs/
│   ├── spec.md             # this document
│   └── perf.md             # measured performance values
├── .gitignore
├── CLAUDE.md
└── README.md
```
