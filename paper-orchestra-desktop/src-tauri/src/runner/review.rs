//! Preflight a saved revision without creating a run or contacting a model.
use super::{get_project, get_settings, secret_values, DbState, RunOptions};
use crate::models::{EnvironmentStatus, Project};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::Path;
use std::time::Duration;
use tauri::State;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WritingReview {
    revision: String,
    preferences: String,
    environment: EnvironmentStatus,
    missing_figures: Vec<String>,
    duplicate_figures: Vec<String>,
    template_complete: bool,
    output_conflict: bool,
    model: Value,
}

/// The user approved an exact snapshot, not future changes from another client.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Selection {
    pub(super) revision: String,
    preferences: Option<String>,
    writing_note: String,
}

impl Selection {
    pub(super) fn render(&self, current: &str) -> Result<String, String> {
        if self
            .preferences
            .as_ref()
            .is_some_and(|seen| seen != current)
        {
            return Err("研究偏好或记忆在检查后有改动。请重新检查后再生成。".into());
        }
        let mut text = self.preferences.clone().unwrap_or_default();
        let note = self.writing_note.trim();
        if note.chars().count() > 1500 {
            return Err("本次写作要求超过 1500 字，请精简后再生成。".into());
        }
        if !note.is_empty() {
            if !text.is_empty() {
                text.push_str("\n\n");
            }
            text.push_str("#### Writing instructions for this run only\n");
            text.push_str(note);
        }
        Ok(text)
    }
}

pub(super) fn review_figures(project: &Project) -> (Vec<String>, Vec<String>) {
    let mut missing = Vec::new();
    let mut duplicates = Vec::new();
    let mut names = HashSet::new();
    for fig in &project.figures {
        let path = Path::new(&fig.source_path);
        if !path.is_file()
            || Path::new(&fig.file_name).file_name() != Some(fig.file_name.as_ref())
            || fig.file_name.eq_ignore_ascii_case("info.json")
        {
            missing.push(fig.file_name.clone());
        }
        if !names.insert(fig.file_name.to_lowercase()) {
            duplicates.push(fig.file_name.clone());
        }
    }
    (missing, duplicates)
}

#[tauri::command]
pub async fn review_writing(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<WritingReview, String> {
    let (project, settings, preferences) = {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        (
            get_project(&conn, &project_id)?,
            get_settings(&conn, &state.db_path)?,
            crate::db::build_research_preferences_markdown(&conn)?,
        )
    };
    // Never hold the SQLite mutex across version probes, slow volumes or Python.
    let (settings, project, environment, (missing_figures, duplicate_figures)) =
        tauri::async_runtime::spawn_blocking(move || {
            let env = crate::env_config::check_environment(&settings);
            let figures = review_figures(&project);
            (settings, project, env, figures)
        })
        .await
        .map_err(|e| e.to_string())?;

    let repo = Path::new(&settings.paper_orchestra_dir);
    let template_complete = environment.templates.contains(&project.template_name)
        && repo
            .join("templates")
            .join(&project.template_name)
            .join("guidelines.md")
            .is_file();
    let output = Path::new(&settings.output_root_dir);
    let output_conflict = settings.output_root_dir.trim().is_empty()
        || output
            .ancestors()
            .find(|p| p.exists())
            .is_some_and(|p| !p.is_dir());
    let model = if !environment.python_exists
        || !environment.cli_script_exists
        || !environment.providers_json_error.is_empty()
    {
        json!({"status":"unavailable"})
    } else if !repo.join("tools/check_writing.py").is_file() {
        // Older installations still run. Never equate missing diagnostics with a usable key.
        json!({"status":"legacy"})
    } else {
        let options = RunOptions::from_project(&project);
        let mut refs = vec![options.writer_model, options.reflection_model];
        if options.use_plotting {
            refs.push(options.plotting_model);
        }
        let args: Vec<_> = refs.into_iter().map(|m| format!("--model={m}")).collect();
        crate::diagnostics::run_json_cli(
            &settings.python_path,
            repo,
            "tools/check_writing.py",
            "写作环境检查",
            &args,
            Duration::from_secs(30),
            &secret_values(&settings.paper_orchestra_dir),
        )
        .await
        .unwrap_or_else(|_| json!({"status":"unavailable"}))
    };
    Ok(WritingReview {
        revision: project.updated_at,
        preferences,
        environment,
        missing_figures,
        duplicate_figures,
        template_complete,
        output_conflict,
        model,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{create_project, init_db};
    use crate::models::ProjectFigure;

    #[test]
    fn preference_opt_out_is_per_run_and_cannot_include_new_memories() {
        let mut selection = Selection {
            revision: "1".into(),
            preferences: None,
            writing_note: "".into(),
        };
        assert_eq!(selection.render("private").unwrap(), "");
        selection.writing_note = "Keep units.".into();
        let note = selection.render("private").unwrap();
        assert!(note.contains("Keep units.") && !note.contains("private"));
        selection.preferences = Some("reviewed".into());
        assert!(selection.render("changed").is_err());
        assert!(selection.render("reviewed").unwrap().contains("reviewed"));
    }

    #[test]
    fn preflight_detects_missing_and_colliding_names_before_copying() {
        let conn = init_db(Path::new(":memory:")).unwrap();
        let mut project = create_project(&conn, "paper", "acl").unwrap();
        let here = std::env::current_exe()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        for (name, path) in [
            ("Figure.png", here.as_str()),
            ("figure.PNG", here.as_str()),
            ("lost.png", ""),
            ("../other.png", here.as_str()),
        ] {
            project.figures.push(ProjectFigure {
                id: name.into(),
                project_id: project.id.clone(),
                file_name: name.into(),
                source_path: path.into(),
                caption: String::new(),
                sort_order: 0,
                created_at: String::new(),
            });
        }
        let (missing, duplicates) = review_figures(&project);
        assert_eq!(missing, ["lost.png", "../other.png"]);
        assert_eq!(duplicates, ["figure.PNG"]);
    }
}
