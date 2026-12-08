#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Deserialize;
use std::{
    collections::HashMap,
    io::Write,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, DragDropEvent, Emitter, Manager, WebviewEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_sql::{Migration, MigrationKind};
use tauri_plugin_window_state::StateFlags;

#[derive(Clone, Deserialize)]
struct Reminder {
    id: String,
    body: String,
    at: u64,
}

type Queue = Arc<Mutex<Vec<Reminder>>>;

#[tauri::command]
fn set_reminders(reminders: Vec<Reminder>, queue: tauri::State<'_, Queue>) -> Result<(), String> {
    let mut current = queue.lock().map_err(|err| err.to_string())?;
    *current = reminders;
    Ok(())
}

fn journal_folder_record(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|err| err.to_string())?;
    Ok(dir.join("journal-pdf-folder.txt"))
}

fn read_journal_folder(app: &AppHandle) -> Result<Option<std::path::PathBuf>, String> {
    match std::fs::read_to_string(journal_folder_record(app)?) {
        Ok(value) => Ok(Some(value.into())),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.to_string()),
    }
}

fn journal_pdf_identity(name: &str) -> Option<&str> {
    let stem = name.strip_suffix(".pdf")?;
    if !stem.is_ascii() || !stem.starts_with("Daybook-") || stem.len() > 98 {
        return None;
    }
    if let Some(rest) = stem.strip_prefix("Daybook-Note-") {
        let (id, title) = rest.split_once('-')?;
        if valid_note_filename_parts(id, title) { return Some(&stem[..13 + id.len()]); }
        return None;
    }
    if stem.len() < 18 { return None; }
    let date = &stem.as_bytes()[8..18];
    if !date.iter().enumerate().all(|(i, byte)| {
        if i == 4 || i == 7 { *byte == b'-' } else { byte.is_ascii_digit() }
    }) {
        return None;
    }
    if stem.len() == 18 { return Some(stem); }
    let rest = stem[18..].strip_prefix('-')?;
    let (id, title) = rest.split_once('-')?;
    valid_note_filename_parts(id, title).then_some(&stem[..19 + id.len()])
}

fn valid_note_filename_parts(id: &str, title: &str) -> bool {
    !id.is_empty() && !title.is_empty() && id.len() <= 30 && title.len() <= 48
        && id.bytes().all(|byte| byte.is_ascii_alphanumeric())
        && title.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

fn journal_pdf_name(name: &str) -> bool {
    journal_pdf_identity(name).is_some()
}

#[tauri::command]
fn journal_folder(app: AppHandle) -> Result<Option<String>, String> {
    Ok(read_journal_folder(&app)?.and_then(|folder| Some(folder.file_name().unwrap_or(folder.as_os_str()).to_string_lossy().into_owned())))
}

#[tauri::command]
async fn choose_journal_folder(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(chosen) = app.dialog().file().blocking_pick_folder() else { return Ok(None); };
        let path = chosen.into_path().map_err(|err| err.to_string())?;
        let record = journal_folder_record(&app)?;
        if let Some(parent) = record.parent() {
            std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
        }
        std::fs::write(record, path.to_string_lossy().as_bytes()).map_err(|err| err.to_string())?;
        Ok(Some(path.file_name().unwrap_or(path.as_os_str()).to_string_lossy().into_owned()))
    }).await.map_err(|err| err.to_string())?
}

#[tauri::command]
fn disconnect_journal_folder(app: AppHandle) -> Result<(), String> {
    match std::fs::remove_file(journal_folder_record(&app)?) {
        Err(err) if err.kind() != std::io::ErrorKind::NotFound => Err(err.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command]
async fn write_journal_pdf(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let name = request.headers().get("x-daybook-filename")
        .and_then(|value| value.to_str().ok()).filter(|name| journal_pdf_name(name))
        .ok_or("Invalid journal PDF filename.")?.to_owned();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Expected a PDF.".into()); };
    if !bytes.starts_with(b"%PDF-") || bytes.len() > 32_000_000 { return Err("Invalid journal PDF.".into()); }
    let previous = request.headers().get("x-daybook-previous-filename")
        .and_then(|value| value.to_str().ok()).filter(|value| *value != name)
        .filter(|value| journal_pdf_identity(value) == journal_pdf_identity(&name))
        .map(str::to_owned);
    let pdf = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let folder = read_journal_folder(&app)?.ok_or("Choose a PDF export folder first.")?;
        let file = folder.join(name);
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|err| err.to_string())?.as_nanos();
        let temporary = file.with_extension(format!("{}.{}.daybook-tmp", std::process::id(), stamp));
        let mut output = std::fs::OpenOptions::new().write(true).create_new(true).open(&temporary).map_err(|err| err.to_string())?;
        let result = output.write_all(&pdf);
        drop(output);
        if let Err(err) = result.and_then(|_| std::fs::rename(&temporary, &file)) {
            let _ = std::fs::remove_file(temporary);
            return Err(err.to_string());
        }
        if let Some(old) = previous {
            if let Err(err) = std::fs::remove_file(folder.join(old)) {
                if err.kind() != std::io::ErrorKind::NotFound { return Err(err.to_string()); }
            }
        }
        Ok(())
    }).await.map_err(|err| err.to_string())?
}

#[tauri::command]
async fn save_file(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let name = request.headers().get("x-daybook-filename")
        .and_then(|value| value.to_str().ok()).unwrap_or("").to_owned();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected a binary export.".into());
    };
    let (label, extension) = match name.as_str() {
        "Daybook-backup.zip" => ("Daybook backup", "zip"),
        "Daybook-timelapse.gif" => ("GIF animation", "gif"),
        pdf if journal_pdf_name(pdf) => ("Daybook daily notes", "pdf"),
        _ => return Err("Unsupported export type.".into()),
    };
    if bytes.len() > 300_000_000 {
        return Err("The export exceeds 300 MB.".into());
    }
    let bytes = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(file) = app.dialog().file().set_file_name(name).add_filter(label, &[extension]).blocking_save_file() {
            let path = file.into_path().map_err(|err| err.to_string())?;
            std::fs::write(path, bytes).map_err(|err| err.to_string())?;
        }
        Ok(())
    }).await.map_err(|err| err.to_string())?
}

fn bring_forward(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn open_quick(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("quick-add") {
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit_to("quick-add", "quick-ready", ());
        return;
    }
    if let Ok(window) = WebviewWindowBuilder::new(app, "quick-add", WebviewUrl::App("app/index.html".into()))
        .title("Quick add · Daybook").inner_size(480.0, 206.0)
        .resizable(false).decorations(false).always_on_top(true).skip_taskbar(true).center().build()
    {
        round_window(&window);
        let _ = window.set_focus();
    }
}
fn queue_quick(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || open_quick(&app));
}

fn round_window(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    if let Ok(handle) = window.hwnd() {
        use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND};
        let preference = DWMWCP_ROUND;
        unsafe {
            DwmSetWindowAttribute(handle.0 as _, DWMWA_WINDOW_CORNER_PREFERENCE as _,
                (&preference as *const i32).cast(), std::mem::size_of_val(&preference) as u32);
        }
    }
}

fn run_reminders(app: AppHandle, queue: Queue) {
    std::thread::spawn(move || {
        let mut sent = HashMap::<String, u64>::new();
        loop {
            let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
            sent.retain(|_, at| now.saturating_sub(*at) < 172_800_000);
            let due: Vec<_> = queue.lock().map(|items| {
                items.iter().filter(|item| item.at <= now && now - item.at <= 90_000 && !sent.contains_key(&item.id))
                    .cloned().collect()
            }).unwrap_or_default();
            for item in due {
                if app.notification().builder().title("Daybook").body(&item.body).show().is_ok() {
                    sent.insert(item.id, item.at);
                }
            }
            std::thread::sleep(Duration::from_secs(7));
        }
    });
}

fn main() {
    let queue: Queue = Arc::new(Mutex::new(Vec::new()));
    let migration = Migration {
        version: 1,
        description: "journal, local photos and optional artwork",
        sql: "CREATE TABLE IF NOT EXISTS journal(id TEXT PRIMARY KEY, snapshot TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, image TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS artwork(id TEXT PRIMARY KEY, mood TEXT NOT NULL, image TEXT NOT NULL);",
        kind: MigrationKind::Up,
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| bring_forward(app)))
        .plugin(tauri_plugin_window_state::Builder::default()
            .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
            .with_denylist(&["quick-add"])
            .build())
        .plugin(tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, _, event| {
                if event.state() == ShortcutState::Pressed { queue_quick(app); }
            }).build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--tray"])))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_sql::Builder::default()
            .add_migrations("sqlite:daybook.db", vec![migration]).build())
        .manage(queue.clone())
        .invoke_handler(tauri::generate_handler![set_reminders, save_file, journal_folder, choose_journal_folder, disconnect_journal_folder, write_journal_pdf])
        .on_webview_event(|webview, event| {
            if webview.label() != "main" { return; }
            if let WebviewEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let app = webview.app_handle().clone();
                let path = paths.iter().find(|path| path.extension().and_then(|item| item.to_str())
                    .is_some_and(|extension| matches!(extension.to_ascii_lowercase().as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp" | "avif"))).cloned();
                if let Some(path) = path {
                    std::thread::spawn(move || {
                        let allowed = std::fs::metadata(&path).is_ok_and(|info| info.is_file() && info.len() <= 50_000_000);
                        if allowed {
                            if let Ok(bytes) = std::fs::read(&path) {
                                let name = path.file_name().and_then(|name| name.to_str()).unwrap_or("photo").to_owned();
                                let _ = app.emit_to("main", "photo-drop", (name, bytes));
                            }
                        }
                    });
                }
            }
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(move |app| {
            let _ = app.global_shortcut().register("Ctrl+Shift+Space");
            if let Some(window) = app.get_webview_window("main") { round_window(&window); }
            let open = MenuItem::with_id(app, "open", "Open today", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "quick", "Quick add task", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Daybook", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quick, &quit])?;
            let mut tray = TrayIconBuilder::new()
                .tooltip("Daybook")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => {
                        bring_forward(app);
                        let _ = app.emit_to("main", "open-today", ());
                    }
                    "quick" => queue_quick(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        bring_forward(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            if !std::env::args().any(|argument| argument == "--tray") {
                bring_forward(app.handle());
            }
            run_reminders(app.handle().clone(), queue.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not launch Daybook");
}

