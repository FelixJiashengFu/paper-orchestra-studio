mod artifacts;
mod commands;
mod codex_actions;
mod codex_bridge;
mod db;
mod diagnostics;
mod drafts;
mod env_config;
mod export;
mod live_edit;
mod models;
mod process_tree;
mod providers;
mod runner;
mod skills_store;
mod ssh_hosts;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

use db::{claim_instance, open_db, DbState};
use runner::ActiveRunsState;

pub(crate) fn app_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Some(path) = std::env::var_os("PAPER_ORCHESTRA_STUDIO_DATA_DIR") {
        if !path.is_empty() {
            let path = PathBuf::from(path);
            if !path.is_absolute() {
                return Err("PAPER_ORCHESTRA_STUDIO_DATA_DIR must be absolute.".into());
            }
            return Ok(path);
        }
    }
    app.path().app_local_data_dir().map_err(|error| error.to_string())
}

/// The default menu, with a Quit that asks the window to close. The system's
/// own item ends the process at once: nothing would save the open draft or ask
/// about a running paper (src/windowClose.ts).
#[cfg(target_os = "macos")]
fn app_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem};
    let menu = Menu::default(app)?;
    let items = menu.items()?;
    if let Some(own) = items.first().and_then(|item| item.as_submenu()) {
        // Quit is the last item of the application menu.
        if let Some(last) = own.items()?.len().checked_sub(1) {
            if let Some(system) = own.remove_at(last)? {
                let text = system.as_predefined_menuitem().map_or(Ok("Quit".into()), |item| item.text())?;
                own.append(&MenuItem::with_id(app, QUIT_ITEM, text, true, Some("Cmd+Q"))?)?;
            }
        }
    }
    Ok(menu)
}

#[cfg(target_os = "macos")]
const QUIT_ITEM: &str = "quit-after-asking";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(app_menu).on_menu_event(|app, event| {
        if event.id() == QUIT_ITEM {
            match app.get_webview_window("main") {
                Some(window) => drop(window.close()),
                None => app.exit(0),
            }
        }
    });
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app_data_dir(app.handle())?;
            let db_path = app_data_dir.join("paper_orchestra_studio.db");
            let instance = claim_instance(&app_data_dir);
            let conn = open_db(&db_path, instance.is_only)?;

            app.manage(DbState {
                conn: Mutex::new(conn),
                db_path: db_path.to_string_lossy().to_string(),
            });
            app.manage(ActiveRunsState::new());
            app.manage(diagnostics::ActiveStudioJobsState::new());
            app.manage(live_edit::LiveCompileState::default());
            // A second copy leaves the plugins connected to the first one.
            if instance.is_only {
                if let Err(error) = codex_bridge::start(app.handle().clone(), &app_data_dir) {
                    eprintln!("PaperOrchestra Codex bridge unavailable: {error}");
                }
            }
            app.manage(instance);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::update_settings,
            commands::get_env_config,
            commands::save_env_config,
            commands::check_environment,
            commands::check_connections,
            commands::validate_providers_json,
            commands::list_projects,
            commands::get_project,
            commands::create_project,
            drafts::create_writing_project,
            drafts::list_draft_versions,
            drafts::get_draft_version,
            drafts::keep_draft_version,
            drafts::export_materials,
            commands::save_project,
            commands::delete_project,
            commands::import_cvpr_example,
            commands::add_project_figure,
            commands::update_project_figure_caption,
            commands::delete_project_figure,
            commands::start_run,
            runner::review::review_writing,
            runner::start_reviewed_run,
            commands::stop_run,
            commands::list_runs,
            commands::delete_run,
            commands::get_run_logs,
            commands::get_log_page,
            commands::get_run_artifacts_summary,
            commands::read_run_text_artifact,
            commands::export_run_latex,
            commands::save_pdf_copy,
            commands::read_file_base64,
            commands::read_file_bytes,
            commands::open_path_in_system,
            commands::reveal_path_in_explorer,
            commands::resolve_picked_python,
            commands::parse_intake_form,
            commands::run_submission_tool,
            commands::live_edit_open,
            commands::live_edit_read,
            commands::live_edit_save,
            commands::live_edit_restore,
            commands::live_edit_compile,
            commands::live_edit_sync_view,
            commands::live_edit_sync_edit,
            commands::resume_run,
            commands::cancel_studio_job,
            commands::run_figure_studio,
            commands::run_data_profile,
            commands::run_data_analysis,
            commands::run_sop_workflow,
            commands::run_custom_skill,
            commands::list_library_items,
            commands::save_library_item,
            commands::import_library_items,
            commands::save_reference_export,
            commands::delete_library_item,
            commands::run_library_tool,
            commands::run_latex_copilot,
            commands::list_research_memories,
            commands::save_research_memory,
            commands::delete_research_memory,
            commands::get_research_preferences,
            commands::save_research_preferences,
            commands::list_ssh_hosts,
            commands::save_ssh_host,
            commands::delete_ssh_host,
            commands::test_ssh_host,
            commands::exec_ssh_command,
            commands::scp_transfer,
            commands::list_skills,
            commands::save_skill,
            commands::delete_skill,
            commands::import_skill_from_file,
            commands::import_skill_from_url,
            commands::get_export_environment,
            commands::export_markdown_document,
            commands::export_markdown_to_google_drive,
        ])
        .build(tauri::generate_context!())
        .expect("error while running PaperOrchestra Studio")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                process_tree::kill_all();
            }
        });
}
