use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewWindow};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeInfo {
    is_desktop: bool,
    os: String,
    app_version: String,
}

fn resolve_data_file(app: &AppHandle, key: &str) -> Result<PathBuf, String> {
    if key.is_empty()
        || key.len() > 64
        || !key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("Invalid storage key".to_string());
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join(format!("{key}.json")))
}

#[tauri::command]
fn get_runtime_info(app: AppHandle) -> RuntimeInfo {
    RuntimeInfo {
        is_desktop: true,
        os: std::env::consts::OS.to_string(),
        app_version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
fn set_window_mode(window: WebviewWindow, mode: String) -> Result<(), String> {
    match mode.as_str() {
        "fullscreen" => {
            window.set_decorations(true).map_err(|e| e.to_string())?;
            window.set_fullscreen(true).map_err(|e| e.to_string())?;
        }
        "borderless" => {
            window.set_fullscreen(false).map_err(|e| e.to_string())?;
            window.set_decorations(false).map_err(|e| e.to_string())?;
            window.maximize().map_err(|e| e.to_string())?;
        }
        _ => {
            window.set_fullscreen(false).map_err(|e| e.to_string())?;
            window.set_decorations(true).map_err(|e| e.to_string())?;
            window.unmaximize().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn save_user_data(app: AppHandle, key: String, json: String) -> Result<(), String> {
    let path = resolve_data_file(&app, &key)?;
    fs::write(path, json).map_err(|e| format!("Write failed: {e}"))
}

#[tauri::command]
fn load_user_data(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let path = resolve_data_file(&app, &key)?;
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(path).map_err(|e| format!("Read failed: {e}"))?;
    Ok(Some(content))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_runtime_info,
            set_window_mode,
            save_user_data,
            load_user_data
        ])
        .run(tauri::generate_context!())
        .expect("error while running AMIGOS desktop application");
}
