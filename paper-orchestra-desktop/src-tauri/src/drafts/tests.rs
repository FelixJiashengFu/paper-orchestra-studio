use super::*;

fn project(conn: &Connection) -> Project {
    create_with_materials(
        conn,
        "试验",
        "cvpr2025",
        Materials {
            idea_markdown: "最初的想法".into(),
            experimental_log_markdown: "# 原始测量".into(),
        },
    )
    .unwrap()
}

fn edit(project: &Project, text: &str) -> SaveProjectInput {
    let mut data = serde_json::to_value(project).unwrap();
    data["ideaMarkdown"] = text.into();
    data["expectedUpdatedAt"] = project.updated_at.clone().into();
    serde_json::from_value(data).unwrap()
}

#[test]
fn autosaves_are_coalesced_and_replacements_can_be_undone() {
    let conn = db::init_db(Path::new(":memory:")).unwrap();
    let first = project(&conn);
    let second = db::save_project(&conn, &edit(&first, "修订的想法")).unwrap();
    assert!(db::save_project(&conn, &edit(&first, "过期的编辑")).is_err());
    let third = db::save_project(&conn, &edit(&second, "修订的想法 2")).unwrap();
    let list = versions(&conn, &first.id).unwrap();
    assert_eq!(list.len(), 1);
    let original = version(&conn, &first.id, list[0].id).unwrap();
    assert_eq!(original.idea_markdown, first.idea_markdown);
    let mut restore = edit(&third, &original.idea_markdown);
    restore.preserve_previous = true;
    let restored = db::save_project(&conn, &restore).unwrap();
    assert_eq!(
        restored.experimental_log_markdown,
        first.experimental_log_markdown
    );
    let list = versions(&conn, &first.id).unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(
        version(&conn, &first.id, list[0].id).unwrap().idea_markdown,
        third.idea_markdown
    );
    assert!(version(&conn, &project(&conn).id, list[0].id).is_err());
    db::delete_project(&conn, &first.id).unwrap();
    assert!(versions(&conn, &first.id).unwrap().is_empty());
}

#[test]
fn storage_limits_are_per_project_and_independent() {
    let conn = db::init_db(Path::new(":memory:")).unwrap();
    let first = project(&conn);
    let other = project(&conn);
    record(&conn, &other, "manual", "other").unwrap();
    for i in 0..30 {
        record(&conn, &first, "manual", &i.to_string()).unwrap();
        record(&conn, &first, "auto", "").unwrap();
    }
    let list = versions(&conn, &first.id).unwrap();
    assert_eq!(list.len() as i64, KEEP_AUTO + KEEP_MANUAL);
    assert_eq!(
        list.iter().filter(|x| x.kind == "manual").count() as i64,
        KEEP_MANUAL
    );
    assert_eq!(list[1].label, "29");
    assert_eq!(versions(&conn, &other.id).unwrap().len(), 1);
}

#[test]
fn invalid_caption_rolls_back_text_and_history() {
    let conn = db::init_db(Path::new(":memory:")).unwrap();
    let first = project(&conn);
    conn.execute(
        "INSERT INTO project_figures(id,project_id,file_name,source_path,caption,created_at)
         VALUES ('figure',?1,'figure.png','figure.png','旧','now')",
        [&first.id],
    )
    .unwrap();
    let mut update = edit(&first, "新文字");
    update.figure_captions.insert("figure".into(), "新".into());
    update
        .figure_captions
        .insert("missing".into(), "不可用".into());
    assert!(db::save_project(&conn, &update).is_err());
    let unchanged = db::get_project(&conn, &first.id).unwrap();
    assert_eq!(unchanged.idea_markdown, first.idea_markdown);
    assert_eq!(unchanged.figures[0].caption, "旧");
    assert!(versions(&conn, &first.id).unwrap().is_empty());
    update.figure_captions.remove("missing");
    let saved = db::save_project(&conn, &update).unwrap();
    assert_eq!(saved.figures[0].caption, "新");
    assert_eq!(saved.idea_markdown, "新文字");
}

#[test]
fn export_writes_utf8_and_will_not_replace_an_existing_file() {
    let path = std::env::temp_dir().join(format!("paper-{}.md", uuid::Uuid::new_v4()));
    let dest = path.to_string_lossy().into_owned();
    assert!(export_materials("relative.md".into(), "".into()).is_err());
    assert!(export_materials(format!("{dest}.exe"), "".into()).is_err());
    export_materials(dest.clone(), "材料\nα".into()).unwrap();
    assert!(export_materials(dest, "other".into()).is_err());
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "材料\nα");
    std::fs::remove_file(path).unwrap();
}
