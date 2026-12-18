#![windows_subsystem = "windows"]
mod collapse;
mod files;
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    platform::windows::{IconExtWindows, WindowBuilderExtWindows, WindowExtWindows},
    window::{Icon, ResizeDirection::*, WindowBuilder},
};
use wry::{DragDropEvent, WebContext, WebViewBuilder, WebViewBuilderExtWindows};
enum Msg {
    Request(Value),
    Reply(String),
    Folder(Value),
}
// Keep the parent HWND, WebView2 and document on the same colour while
// the compositor is waiting for a frame or releasing the last one.
fn surface(light: bool) -> (u8, u8, u8, u8) {
    if light {
        (241, 243, 247, 255)
    } else {
        (25, 25, 28, 255)
    }
}
fn app_html(light: bool) -> String {
    let (r, g, b, _) = surface(light);
    include_str!("index.html")
        .replace("/*STYLE*/", include_str!("style.css"))
        .replace("/*CODE*/", include_str!("app.js"))
        .replace("/*WORKSPACE*/", include_str!("workspace.js"))
        .replace("/*WORKSTYLE*/", include_str!("workspace.css"))
        .replace("/*NOTES*/", include_str!("personal.js"))
        .replace("/*PERSONAL*/", include_str!("personal.css"))
        .replace("/*COLLAPSE*/", include_str!("collapse.js"))
        .replace("/*UPDATES*/", &include_str!("updates.json").replace('<', r"\u003c"))
        .replace("__VERSION__", env!("CARGO_PKG_VERSION"))
        .replace("__SURFACE__", &format!("#{r:02x}{g:02x}{b:02x}"))
        .replace("__MARK__", &STANDARD.encode(include_bytes!("mark.png")))
}
fn instance() -> Result<Option<std::fs::File>, std::io::Error> {
    use std::fs;
    let root = files::config();
    fs::create_dir_all(&root)?;
    let lock = fs::File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(root.join("instance.lock"))?;
    if lock.try_lock().is_ok() {
        return Ok(Some(lock));
    }
    let single = fs::read(root.join("settings.json"))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .map(|v| v["single"] != false)
        .unwrap_or(true);
    if single {
        let path = std::env::args_os()
            .nth(1)
            .map(std::path::PathBuf::from)
            .filter(|p| p.is_dir())
            .and_then(|p| std::path::absolute(p).ok());
        let tmp = root.join(format!("request-{}.tmp", std::process::id()));
        fs::write(&tmp, json!(path).to_string())?;
        fs::rename(&tmp, tmp.with_extension("open"))?;
        std::process::exit(0)
    }
    Ok(None)
}
fn main() {
    let lock = instance().ok().flatten();
    let event_loop = EventLoopBuilder::<Msg>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    if let Some(guard) = lock {
        let tx = proxy.clone();
        std::thread::spawn(move || {
            let _guard = guard;
            loop {
                std::thread::sleep(std::time::Duration::from_millis(700));
                let Ok(dir) = std::fs::read_dir(files::config()) else {
                    continue;
                };
                for f in dir.flatten() {
                    let name = f.file_name().to_string_lossy().into_owned();
                    if name.starts_with("request-") && name.ends_with(".open") {
                        if let Ok(data) = std::fs::read(f.path())
                            && let Ok(v) = serde_json::from_slice::<Value>(&data)
                        {
                            let _ = tx.send_event(Msg::Folder(v));
                            let _ = std::fs::remove_file(f.path());
                        }
                    }
                }
            }
        });
    }
    let ipc = proxy.clone();
    let drag = proxy.clone();
    let light = files::preferences().is_some_and(|v| v["light"] == true);
    let window = WindowBuilder::new()
        .with_title("Ferrum Files")
        .with_background_color(surface(light))
        .with_window_icon(Icon::from_resource(1, None).ok())
        .with_inner_size(LogicalSize::new(1190., 755.))
        .with_min_inner_size(LogicalSize::new(760., 470.))
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_visible(false)
        .build(&event_loop)
        .unwrap();
    if let Some(m) = window.current_monitor() {
        let s = m.size().to_logical::<f64>(m.scale_factor());
        window.set_inner_size(LogicalSize::new(
            s.width.min(1300.) * 0.925,
            s.height.min(865.) * 0.87,
        ));
        let size = window.outer_size();
        let pos = m.position();
        window.set_outer_position(tao::dpi::PhysicalPosition::new(
            pos.x + (m.size().width as i32 - size.width as i32) / 2,
            pos.y + (m.size().height as i32 - size.height as i32) / 2 - 12,
        ));
    }
    let hwnd = window.hwnd();
    let html = app_html(light);
    let mut ctx = WebContext::new(Some(files::config().join("WebView")));
    let initial = AtomicBool::new(true);
    let view = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_background_color(surface(light))
        .with_default_context_menus(false)
        .with_browser_accelerator_keys(false)
        .with_navigation_handler(move |url| {
            initial.swap(false, Ordering::Relaxed) || url == "about:blank"
        })
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_drag_drop_handler(move |event| {
            if let DragDropEvent::Drop { paths, position } = event {
                let _ = drag.send_event(Msg::Reply(format!(
                    "externalDrop({},{},{})",
                    json!(paths),
                    position.0,
                    position.1
                )));
            }
            true
        })
        .with_ipc_handler(move |req| {
            if let Ok(v) = serde_json::from_str(req.body()) {
                let _ = ipc.send_event(Msg::Request(v));
            }
        })
        .with_html(html)
        .build(&window)
        .unwrap();
    let mut jobs = HashMap::<u64, Arc<AtomicBool>>::new();
    let mut protect_note = false;
    let mut revealed = false;
    let mut opening_frame = false;
    let mut closing_frame = false;
    let mut deferred_folders = Vec::new();
    event_loop.run(move |event, _, control| {
        *control = ControlFlow::Wait;
        match event {
            Event::UserEvent(Msg::Folder(v)) => {
                if !revealed {
                    deferred_folders.push(v);
                    return;
                }
                window.set_minimized(false);
                window.set_focus();
                let _ = view.evaluate_script(&format!("window.openExternal?.({v})"));
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                let minimized=window.is_minimized();
                if minimized && protect_note {
                    window.set_minimized(false);
                    window.set_focus();
                }
                let close_request=format!("requestExit({minimized})");
                if (!revealed || view.evaluate_script(&close_request).is_err()) && !protect_note {
                    window.set_visible(false);
                    *control = ControlFlow::Exit;
                }
            }
            Event::UserEvent(Msg::Reply(js)) => {
                let _ = view.evaluate_script(&js);
            }
            Event::UserEvent(Msg::Request(v)) => {
                let cmd = v["cmd"].as_str().unwrap_or("");
                match cmd {
                    "openingFrame" | "closingFrame" => {
                        // Only allow one pre-reveal frame and one final frame.
                        let opening = cmd == "openingFrame";
                        let taken = if opening { &mut opening_frame } else { &mut closing_frame };
                        let id = v["id"].as_u64().unwrap_or(0);
                        let size = window.inner_size();
                        let large = size.width as u64 * size.height as u64 > 2_500_000;
                        if *taken || opening == revealed || window.is_minimized() ||
                            collapse::capture(&view,proxy.clone(),id,large).is_err(){
                            let _ = view.evaluate_script(&format!("receive({id},null,null)"));
                        }
                        *taken=true;
                    }
                    "firstFrame" => {
                        if !revealed {
                            revealed=true;
                            window.set_visible(true);
                            let _=view.evaluate_script("enterFerrum()");
                            for path in deferred_folders.drain(..) {
                                let _=view.evaluate_script(&format!("openExternal({path})"));
                            }
                        }
                    }
                    "surface" => {
                        let bg=surface(v["light"]==true);
                        window.set_background_color(Some(bg));
                        let _=view.set_background_color(bg);
                    }
                    "editorEngine" => {
                        let id=v["id"].as_u64().unwrap_or(0);
                        let script=format!(
                            "try {{ {}\n window.ferrumCode=FerrumEngine; receive({id},true,null); }} catch(e) {{ receive({id},null,String(e)); }}",
                            include_str!("engine.min.js")
                        );
                        if view.evaluate_script(&script).is_err(){
                            let _=view.evaluate_script(&format!("receive({id},null,'Could not initialise the editor.')"));
                        }
                    }
                    "min" => window.set_minimized(true),
                    "max" => window.set_maximized(!window.is_maximized()),
                    "close" => {
                        // Hide the host synchronously, before the WebView is dropped.
                        window.set_visible(false);
                        *control = ControlFlow::Exit;
                    },
                    "protectNote" => protect_note = v["dirty"] == true,
                    "drag" => {
                        let _ = window.drag_window();
                    }
                    "size" => {
                        let dir = match v["dir"].as_str().unwrap_or("") {
                            "n" => North,
                            "s" => South,
                            "w" => West,
                            "e" => East,
                            "nw" => NorthWest,
                            "sw" => SouthWest,
                            "ne" => NorthEast,
                            _ => SouthEast,
                        };
                        if !window.is_maximized() {
                            let _ = window.drag_resize_window(dir);
                        }
                    }
                    _ => {
                        let channel = v["channel"].as_u64().unwrap_or(0);
                        if matches!(cmd, "list" | "index" | "sizeOf" | "watch") || cmd == "cancel" {
                            jobs.retain(|_, j| Arc::strong_count(j) > 1);
                            if let Some(old) = jobs.remove(&channel) {
                                old.store(true, Ordering::Relaxed)
                            }
                            if cmd == "cancel" {
                                return;
                            }
                        }
                        let cancel = Arc::new(AtomicBool::new(false));
                        if matches!(cmd, "list" | "index" | "sizeOf" | "watch") {
                            jobs.insert(channel, cancel.clone());
                        }
                        let tx = proxy.clone();
                        let sync = matches!(cmd, "save" | "cut" | "copy" | "path" | "drafts" | "control");
                        let action = move || {
                            let id = v["id"].as_u64().unwrap_or(0);
                            let data = match files::handle(hwnd, &v, &cancel) {
                                Ok(val) => json!([id, val, null]),
                                Err(e) => json!([id, null, e]),
                            };
                            let _ = tx.send_event(Msg::Reply(format!("receive(...{data})")));
                        };
                        if sync {
                            action()
                        } else {
                            std::thread::spawn(action);
                        }
                    }
                }
            }
            _ => {}
        }
    });
}
