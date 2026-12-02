# Performance measurements

Targets: spec section 9. Measure with a release build (`bun run tauri build`) on Apple Silicon.

| Date | Build | Metric | Value | Target | Notes |
| --- | --- | --- | --- | --- | --- |
| | | Hotkey → visible panel (median / p95 / max) | | ≤ 50 ms typical, ≤ 100 ms worst | Settings shows the summary |
| | | First token, Claude via LiteLLM | | measured only | Metrics line under each answer |
| | | Idle memory | | ≤ 150 MB | Activity Monitor, "Memory" |
| 2026-12-02 | release 0.0.1 | App bundle size | 19.15 MiB | ≤ 20 MB | Met, with little headroom |
| | | Cold start to tray icon | | ≤ 1 s | |
