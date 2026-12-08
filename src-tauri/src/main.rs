#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{State, WebviewUrl, WebviewWindowBuilder};

struct Trial {
    output: PathBuf,
    updates: u32,
    smoke: bool,
}

#[tauri::command]
fn bench_settings(trial: State<'_, Trial>) -> Value {
    json!({ "updates": trial.updates, "smoke": trial.smoke })
}

#[tauri::command]
fn bench_event(trial: State<'_, Trial>, event: String, payload: Value) -> Result<(), String> {
    let file = match event.as_str() {
        "ready" => "ready.json",
        "complete" => "complete.json",
        "error" => "error.json",
        _ => return Err("unsupported benchmark event".into()),
    };
    let at_unix_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis() as u64;
    let bytes = serde_json::to_vec(&json!({ "atUnixMs": at_unix_ms, "data": payload }))
        .map_err(|e| e.to_string())?;
    // The launcher only observes a finalized receipt, never a partial write.
    let temporary = trial.output.join(format!("{file}.tmp"));
    std::fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(temporary, trial.output.join(file)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn bench_wait_for_start(trial: State<'_, Trial>) -> Result<(), String> {
    let signal = trial.output.join("start");
    tauri::async_runtime::spawn_blocking(move || {
        let began = Instant::now();
        while began.elapsed() < Duration::from_secs(360) {
            if signal.is_file() {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        Err("launcher did not signal the animation phase".into())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn main() {
    let Some(output) = std::env::var_os("MOTION_LAB_TRIAL_DIR").map(PathBuf::from) else {
        eprintln!("Run this benchmark with pnpm benchmark:windows.");
        std::process::exit(2);
    };
    let updates: u32 = std::env::var("MOTION_LAB_UPDATES")
        .ok()
        .and_then(|value| value.parse().ok())
        .filter(|value| (1..=30).contains(value))
        .unwrap_or(8);

    let smoke = std::env::var("MOTION_LAB_SMOKE").as_deref() == Ok("1");

    tauri::Builder::default()
        .manage(Trial { output, updates, smoke })
        .invoke_handler(tauri::generate_handler![
            bench_settings,
            bench_event,
            bench_wait_for_start
        ])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Motion Lab Benchmark")
                .inner_size(1280.0, 900.0)
                .resizable(false)
                .initialization_script(include_str!("../../bench/probe.js"))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to launch Motion Lab Benchmark");
}
