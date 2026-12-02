use tauri_plugin_sql::{Migration, MigrationKind};

pub const DB_URL: &str = "sqlite:quickchat.db";

/// Schema migrations. Never edit a released migration; add a new version instead.
pub fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "conversations and messages",
        sql: r#"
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
              seq             INTEGER NOT NULL,
              role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
              ui              TEXT NOT NULL,
              api             TEXT NOT NULL,
              created_at      INTEGER NOT NULL
            );
            CREATE INDEX messages_by_conversation ON messages(conversation_id, seq);
            CREATE INDEX conversations_by_update ON conversations(updated_at DESC);
        "#,
        kind: MigrationKind::Up,
    }]
}
