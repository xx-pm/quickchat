<p align="center">
  <img src="assets/icon.png" width="128" height="128" alt="Quickchat icon">
</p>

<h1 align="center">Quickchat</h1>

<p align="center">
  A fast, minimal AI chat for macOS. Press <kbd>⌥</kbd> <kbd>Space</kbd> anywhere, ask, paste a screenshot, get a streamed answer, press <kbd>Esc</kbd>.
</p>

---

Quickchat brings back the quick-access chat panel of the classic ChatGPT desktop app: a floating window that opens over any app, including full-screen apps, and gets out of the way again. Next to it is a normal chat app with a history of all conversations.

It talks to your own model gateway. There is no Quickchat account, no backend, and no telemetry. Your chats stay on your Mac in a local SQLite database.

> **Status: early development.** The panel, the main window, chat history, screenshots, and web search work. MCP tools and MCP Apps are next. Expect rough edges and breaking changes. See the [roadmap](#roadmap).

## Features

- **Hotkey panel.** <kbd>⌥</kbd> <kbd>Space</kbd> opens a floating panel on the screen with your mouse, above full-screen apps and on every Space. It hides on <kbd>Esc</kbd> or when you click elsewhere, and keeps your draft.
- **Screenshots in one step.** <kbd>⌥</kbd> <kbd>⇧</kbd> <kbd>Space</kbd> opens the native region selection and attaches the capture. Paste (<kbd>⌘</kbd> <kbd>V</kbd>) and drag and drop work too. Images are downscaled before upload, so answers start sooner and cost fewer tokens.
- **Chat app with history.** A main window with a sidebar of all chats, grouped by date. Every panel chat is saved there as well; <kbd>⌘</kbd> <kbd>O</kbd> moves a panel chat into the window.
- **Streaming answers.** Text streams as it is generated, with Markdown, tables, and code blocks. A collapsible "Thinking" section shows the model's reasoning summary when available.
- **Web search with sources.** A web search tool backed by [Tavily](https://tavily.com). The model decides when to search; citations in the answer link to their source, and sources appear as numbered chips under the answer.
- **Your gateway, your keys.** Works with an Anthropic-compatible endpoint such as a [LiteLLM](https://github.com/BerriAI/litellm) proxy, so you can use Claude on AWS Bedrock or any other model your gateway routes. Keys are stored in the macOS Keychain.
- **Small and quick.** Built with [Tauri 2](https://tauri.app): a native shell in Rust and a lightweight React UI, instead of a bundled Chromium.

## Requirements

- macOS 13 or later (developed and tested on Apple Silicon)
- A model gateway that speaks the Anthropic Messages API (`POST /v1/messages`) and accepts a bearer token, for example a LiteLLM proxy with a virtual key
- Optional: a Tavily API key for web search

To build from source you also need [Rust](https://rustup.rs), [Bun](https://bun.sh), and the Xcode command line tools (`xcode-select --install`).

## Getting started

There are no prebuilt releases yet. Build and run from source:

```bash
git clone <this repository>
cd quickchat
bun install --frozen-lockfile
bun run tauri dev
```

The first build compiles the Rust dependencies and takes a few minutes. Later starts are fast.

To build a standalone app:

```bash
bun run tauri build
# → src-tauri/target/release/bundle/macos/Quickchat.app
```

### First run

1. Open settings with <kbd>⌘</kbd> <kbd>,</kbd> (in the panel or the main window).
2. Enter your **gateway URL** without `/v1`, for example `https://llm.example.com`, and your **virtual key**.
3. Click **Load list** and pick a model, or type the model alias your gateway uses.
4. Optional: enter a **Tavily API key** to turn on web search.
5. Click **Test request**. It sends a tiny request and reports whether the gateway accepts the Claude-specific fields (reasoning effort, thinking summary, prompt caching). If one is rejected, switch it off in the same view.
6. Save.

macOS asks for one permission along the way:

- **Screen recording**, the first time you take a screenshot. Allow it in System Settings → Privacy & Security → Screen & System Audio Recording.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| <kbd>⌥</kbd> <kbd>Space</kbd> | Show or hide the panel (global) |
| <kbd>⌥</kbd> <kbd>⇧</kbd> <kbd>Space</kbd> | Region screenshot, then the panel (global) |
| <kbd>↩</kbd> / <kbd>⇧</kbd> <kbd>↩</kbd> | Send / new line |
| <kbd>Esc</kbd> | Stop the answer, close settings, or hide the panel |
| <kbd>⌘</kbd> <kbd>O</kbd> | Open the panel chat in the main window |
| <kbd>⌘</kbd> <kbd>↩</kbd> | Open the panel chat in the main window (empty input) |
| <kbd>⌘</kbd> <kbd>N</kbd> | New chat |
| <kbd>⌘</kbd> <kbd>K</kbd> | Toggle web search |
| <kbd>⌘</kbd> <kbd>,</kbd> | Settings |

Closing the main window only hides it. Click the Dock icon to bring it back, and quit with <kbd>⌘</kbd> <kbd>Q</kbd> or from the menu bar icon.

## Privacy and security

- **No backend, no telemetry.** Quickchat only talks to the gateway URL you configure and, for web search, to `api.tavily.com`.
- **Keys in the Keychain.** The gateway key and the Tavily key are stored in the macOS Keychain (service `Quickchat`, accounts `litellm_key` and `tavily_key`). They never touch disk in plain text, logs, or the database. Quickchat reads and writes them through Apple's `security` tool, so unsigned builds work without a Keychain prompt after every rebuild. The trade-off: other programs running as your user can read these two items through the same tool without a prompt.
- **Local history.** Chats are stored in `~/Library/Application Support/io.github.xx-pm.quickchat/quickchat.db`. Delete a chat in the sidebar, or delete the file to remove everything.
- **What leaves your Mac:** your messages, attached images, and search results go to your gateway (and from there to the model provider it routes to). Search queries go to Tavily.

## How it works

```
┌──────────── Rust (Tauri) ────────────┐
│ NSPanel window · global shortcuts    │
│ screencapture · Keychain · SQLite    │
└──────────────────┬───────────────────┘
                   │ commands and events
┌──────────────────┴───────────────────┐
│ React UI (panel + main window)       │
│ tool loop · web search · images      │
└──────────────────┬───────────────────┘
                   │ HTTPS, streaming
     your gateway (/v1/messages) · Tavily
```

- Rust stays a thin native layer: the floating panel ([tauri-nspanel](https://github.com/ahkohd/tauri-nspanel)), global shortcuts, the native screenshot tool, the Keychain, and the SQLite database.
- The UI is one React bundle that renders either the panel or the main window, depending on the window.
- Requests use the official [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) with a custom base URL. The app runs the tool loop itself, so web search (and later MCP tools) works with streaming on.

The full design, decisions, and milestones are in [docs/spec.md](docs/spec.md).

```
src-tauri/src/   panel, shortcuts, screenshot, Keychain, tray, database migrations
src/panel/       panel UI and shared chat components
src/main/        main window and sidebar
src/chat/        conversation state, tool loop, attachments
src/model/       gateway client
src/tools/       web search (Tavily)
src/images/      downscaling before upload
src/store/       SQLite access
```

## Development

| Task | Command |
| --- | --- |
| Run the app with hot reload | `bun run tauri dev` |
| Type check | `bun run typecheck` |
| Unit tests | `bun test` |
| Rust lint and format | `cargo clippy` and `cargo fmt --check` in `src-tauri/` |
| Release build | `bun run tauri build` |

Performance budgets (hotkey to visible panel, idle memory, bundle size) are in [spec section 9](docs/spec.md#9-performance-budgets); measurements go to [docs/perf.md](docs/perf.md).

## Troubleshooting

- **The hotkey does nothing.** Another app may already use <kbd>⌥</kbd> <kbd>Space</kbd>, for example the ChatGPT desktop app. Quit it and restart Quickchat.
- **Screenshots are black or fail.** Grant the screen recording permission (see [First run](#first-run)), then restart Quickchat.
- **"Gateway error 400" when sending.** Your gateway or model may reject one of the Claude-specific fields. Use **Test request** in settings and switch off the field it reports.

## Roadmap

- [x] Hotkey panel over full-screen apps, screenshots, image paste
- [x] Streaming through an Anthropic-compatible gateway, web search with sources
- [x] Main window, several chats, local history (SQLite), Dock icon
- [ ] MCP tools from MCP servers, with confirmation for tools that change things
- [ ] MCP Apps: interactive `ui://` interfaces rendered in a sandbox inside the chat
- [ ] Images stored as files instead of inline in the database
- [ ] Configurable hotkeys, launch at login
- [ ] Direct Anthropic API support (API key header) next to gateways
- [ ] Signed and notarized releases

## Contributing

Issues and pull requests are welcome. Please read [docs/spec.md](docs/spec.md) first: it explains the scope and the non-goals. Keep changes small, keep the performance budgets, and run the type check, tests, and Clippy before opening a pull request.

## License

[MIT](LICENSE)

Quickchat is an independent project and is not affiliated with OpenAI, Anthropic, Tavily, or BerriAI.
