# Quickchat

Hotkey chat panel for macOS (Tauri 2 + Vite + React + TypeScript). Read [docs/spec.md](docs/spec.md) before changing anything; it holds the decisions (section 3), the requirements, and the milestones.

## Commands

Run from the repository root with [Bun](https://bun.sh).

| Task | Command |
| --- | --- |
| Install | `bun install --frozen-lockfile` |
| Run the app | `bun run tauri dev` |
| Type check | `bun run typecheck` |
| Tests | `bun test` |
| Frontend build | `bun run build` |
| Rust lint | `cargo clippy` and `cargo fmt --check` in `src-tauri/` |
| Release build | `bun run tauri build` |

If Cargo fails with "Permission denied" while cleaning `~/.cargo`, prefix the command with `CARGO_CACHE_AUTO_CLEAN_FREQUENCY=never`.

## Rules

- Rust stays a thin native layer (panel, hotkeys, screenshot, Keychain). Chat logic, tool loop, and MCP live in TypeScript.
- AppKit panel calls run on the main thread: synchronous Tauri commands or `run_on_main_thread`.
- Secrets (LiteLLM virtual key, Tavily key) live only in the macOS Keychain. Never in files, logs, localStorage, or Git.
- All model traffic goes through the LiteLLM gateway in the Anthropic Messages format (`/v1/messages`).
- No native `<select>` or other native popups in the panel: they take key focus and the panel hides on blur.
- Keep the performance budgets in spec section 9. New dependencies need a reason.
- Documentation, identifiers, and comments in English.
