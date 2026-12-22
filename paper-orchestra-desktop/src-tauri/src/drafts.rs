//! Local writing history. Only manuscript text is checkpointed. Attachments,
//! routing and credentials never travel with a restored version.
use crate::db::{self, DbState};
use crate::models::{Project, SaveProjectInput};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::Path;
use tauri::State;

#[cfg(test)]
mod tests;

const KEEP_AUTO: i64 = 24;
const KEEP_MANUAL: i64 = 10;

pub fn init_history(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS draft_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            created_at TEXT NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL,
            idea TEXT NOT NULL, log TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_draft_versions_project
             ON draft_versions(project_id, id DESC);",
    )
    .map_err(|e| format!("无法打开材料历史记录：{e}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    id: i64,
    created_at: String,
    kind: String,
    label: String,
    idea_length: i64,
    log_length: i64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Materials {
    idea_markdown: String,
    experimental_log_markdown: String,
}

fn record(conn: &Connection, project: &Project, kind: &str, label: &str) -> Result<(), String> {
    let manual = kind == "manual";
    conn.execute(
        "INSERT INTO draft_versions (project_id,created_at,kind,label,idea,log)
         VALUES (?1,?2,?3,?4,?5,?6)",
        params![
            project.id,
            db::now_iso(),
            kind,
            label,
            project.idea_markdown,
            project.experimental_log_markdown
        ],
    )
    .map_err(|e| format!("无法保存材料版本：{e}"))?;
    conn.execute(
        "DELETE FROM draft_versions WHERE id IN (
            SELECT id FROM draft_versions WHERE project_id=?1 AND (kind='manual')=?2
            ORDER BY id DESC LIMIT -1 OFFSET ?3
         )",
        params![
            project.id,
            manual,
            if manual { KEEP_MANUAL } else { KEEP_AUTO }
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn before_change(
    conn: &Connection,
    old: &Project,
    new: &SaveProjectInput,
) -> Result<(), String> {
    let empty = old.idea_markdown.is_empty() && old.experimental_log_markdown.is_empty();
    if empty
        || (old.idea_markdown == new.idea_markdown
            && old.experimental_log_markdown == new.experimental_log_markdown)
    {
        return Ok(());
    }
    let replaced = new.preserve_previous
        || old.idea_markdown.len() / 2 > new.idea_markdown.len()
        || old.experimental_log_markdown.len() / 2 > new.experimental_log_markdown.len();
    // Coalesce typing, except large deletions and deliberate replacements.
    let last: Option<(bool, bool)> = conn
        .query_row(
            "SELECT idea=?2 AND log=?3, unixepoch('now') - unixepoch(created_at) < 120
         FROM draft_versions WHERE project_id=?1 AND kind!='manual' ORDER BY id DESC LIMIT 1",
            params![old.id, old.idea_markdown, old.experimental_log_markdown],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if let Some((duplicate, recent)) = last {
        if duplicate || (recent && !replaced) {
            return Ok(());
        }
    }
    record(conn, old, if replaced { "replace" } else { "auto" }, "")
}

#[tauri::command]
pub fn create_writing_project(
    state: State<'_, DbState>,
    title: String,
    template_name: String,
    materials: Materials,
) -> Result<Project, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    create_with_materials(&conn, &title, &template_name, materials)
}

fn create_with_materials(
    conn: &Connection,
    title: &str,
    template: &str,
    materials: Materials,
) -> Result<Project, String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let project = db::create_project(&tx, title, template)?;
    tx.execute(
        "UPDATE projects SET idea_markdown=?2, experimental_log_markdown=?3 WHERE id=?1",
        params![
            project.id,
            materials.idea_markdown,
            materials.experimental_log_markdown
        ],
    )
    .map_err(|e| e.to_string())?;
    let saved = db::get_project(&tx, &project.id)?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(saved)
}

#[tauri::command]
pub fn keep_draft_version(
    state: State<'_, DbState>,
    project_id: String,
    expected_updated_at: String,
    label: String,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    let project = db::get_project(&tx, &project_id)?;
    if project.updated_at != expected_updated_at {
        return Err("项目已在其他窗口更新，请重新载入后再保留版本。".into());
    }
    if project.idea_markdown.is_empty() && project.experimental_log_markdown.is_empty() {
        return Err("请先写一点内容，再保留版本。".into());
    }
    record(
        &tx,
        &project,
        "manual",
        &label.trim().chars().take(80).collect::<String>(),
    )?;
    tx.commit().map_err(|e| e.to_string())
}

fn versions(conn: &Connection, project_id: &str) -> Result<Vec<Version>, String> {
    let mut query = conn
        .prepare(
            "SELECT id,created_at,kind,label,length(idea),length(log)
         FROM draft_versions WHERE project_id=?1 ORDER BY id DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = query
        .query_map([project_id], |row| {
            Ok(Version {
                id: row.get(0)?,
                created_at: row.get(1)?,
                kind: row.get(2)?,
                label: row.get(3)?,
                idea_length: row.get(4)?,
                log_length: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_draft_versions(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<Version>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    versions(&conn, &project_id)
}

fn version(conn: &Connection, project_id: &str, version_id: i64) -> Result<Materials, String> {
    conn.query_row(
        "SELECT idea,log FROM draft_versions WHERE project_id=?1 AND id=?2",
        params![project_id, version_id],
        |row| {
            Ok(Materials {
                idea_markdown: row.get(0)?,
                experimental_log_markdown: row.get(1)?,
            })
        },
    )
    .map_err(|_| "这个版本已不可用，请重新打开版本记录。".into())
}

#[tauri::command]
pub fn get_draft_version(
    state: State<'_, DbState>,
    project_id: String,
    version_id: i64,
) -> Result<Materials, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    version(&conn, &project_id, version_id)
}

/// Save even a conflicted in-memory draft. Never truncate a file chosen in the picker.
#[tauri::command]
pub fn export_materials(path: String, text: String) -> Result<(), String> {
    let path = Path::new(&path);
    if !path.is_absolute()
        || !path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("md"))
    {
        return Err("请使用 .md 扩展名保存写作材料。".into());
    }
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::AlreadyExists {
                "同名文件已存在，请换一个文件名。".to_string()
            } else {
                format!("无法创建文件：{e}")
            }
        })?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| format!("写入未完成，请检查磁盘空间并换一个文件名重试。{e}"))
}
