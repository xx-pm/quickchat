import Database from "@tauri-apps/plugin-sql";

// Must match `DB_URL` in src-tauri/src/db.rs, which runs the migrations.
const DB_URL = "sqlite:quickchat.db";

let connection: Promise<Database> | null = null;

export function db(): Promise<Database> {
  connection ??= Database.load(DB_URL);
  return connection;
}
