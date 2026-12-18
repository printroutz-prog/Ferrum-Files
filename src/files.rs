use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value as V, json};
use std::{
    fs,
    io::{self, Read},
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
    ptr::{null, null_mut},
    sync::atomic::{AtomicBool, Ordering},
    time::UNIX_EPOCH,
};
use windows_sys::Win32::{
    Foundation::GlobalFree,
    Storage::FileSystem::*,
    System::{DataExchange::*, Memory::*},
    UI::Shell::*,
};

#[path = "archives.rs"]
mod archives;
#[path = "extras.rs"]
mod extras;
#[cfg(test)]
#[path = "features_test.rs"]
mod features_test;
#[path = "notes.rs"]
mod notes;
#[path = "shell.rs"]
mod shell;
#[path = "transfer.rs"]
mod transfer;
#[path = "workspace.rs"]
mod workspace;
use extras::*;
type Out = Result<V, String>;
#[cfg(test)]
pub fn config() -> PathBuf {
    std::env::current_dir()
        .unwrap()
        .join("target")
        .join(format!("settings-test-{}", std::process::id()))
}
#[cfg(not(test))]
pub fn config() -> PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("Ferrum Files")
}
pub fn preferences() -> Option<V> {
    fs::read(config().join("settings.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
}
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn err(e: io::Error) -> String {
    e.to_string()
}
fn last() -> String {
    err(io::Error::last_os_error())
}
fn path(v: &V) -> Result<&str, String> {
    let s = v.as_str().ok_or("Select an item first.")?;
    if !Path::new(s).is_absolute() || s.contains(['\0', '*', '?']) || s.starts_with(r"\\.\") {
        return Err("Enter the full Windows path to a folder.".into());
    }
    Ok(s)
}
fn names(v: &V) -> Result<Vec<&str>, String> {
    let list = v
        .as_array()
        .filter(|a| !a.is_empty())
        .ok_or("Select one or more items.")?;
    list.iter()
        .map(|s| {
            let p = path(s)?;
            if Path::new(p).file_name().is_none() {
                return Err("Cannot modify a drive.".into());
            }
            Ok(p)
        })
        .collect()
}
fn places() -> V {
    let home = dirs::home_dir().unwrap_or(PathBuf::from("C:\\"));
    let mut vals = vec![json!(["Home", home, "home"])];
    for (label, p, icon) in [
        ("Desktop", dirs::desktop_dir(), "desktop"),
        ("Downloads", dirs::download_dir(), "down"),
        ("Documents", dirs::document_dir(), "doc"),
        ("Pictures", dirs::picture_dir(), "photo"),
        ("Music", dirs::audio_dir(), "music"),
        ("Videos", dirs::video_dir(), "video"),
    ] {
        if let Some(dir) = p {
            vals.push(json!([label, dir, icon]));
        }
    }
    json!(vals)
}
fn drives() -> V {
    let mut items = vec![];
    let mask = unsafe { GetLogicalDrives() };
    for i in 0..26 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let root = format!("{}:\\", (65 + i) as u8 as char);
        let s = wide(&root);
        let typ = unsafe { GetDriveTypeW(s.as_ptr()) };
        let (mut free, mut total) = (0, 0);
        let mut name = [0u16; 261];
        if typ == 3 {
            unsafe {
                GetDiskFreeSpaceExW(s.as_ptr(), &mut free, &mut total, null_mut());
                GetVolumeInformationW(
                    s.as_ptr(),
                    name.as_mut_ptr(),
                    261,
                    null_mut(),
                    null_mut(),
                    null_mut(),
                    null_mut(),
                    0,
                );
            }
        }
        let title = String::from_utf16_lossy(&name)
            .trim_end_matches('\0')
            .to_string();
        let label = if title.is_empty() {
            match typ {
                2 => "Removable",
                4 => "Network",
                5 => "Disc",
                _ => "Local Disk",
            }
        } else {
            &title
        };
        items.push(json!({"name":format!("{} ({})",label,&root[..2]),"path":root,"free":free,"total":total}));
    }
    json!(items)
}
fn list(p: &str, q: &str, hidden: bool, cancel: &AtomicBool) -> Out {
    filtered_list(p, q, hidden, cancel, &V::Null)
}
fn filtered_list(p: &str, q: &str, hidden: bool, cancel: &AtomicBool, filter: &V) -> Out {
    let root = std::path::absolute(p).map_err(err)?;
    let mut pending = vec![root.clone()];
    let mut rows = vec![];
    let mut skipped = 0;
    let mut limited = false;
    let lower = q.to_lowercase();
    let terms = lower.split_whitespace().collect::<Vec<_>>();
    let deep = !terms.is_empty() || filter.is_object();
    'walk: while let Some(folder) = pending.pop() {
        if cancel.load(Ordering::Relaxed) {
            return Ok(V::Null);
        }
        let dir = match fs::read_dir(&folder) {
            Ok(d) => d,
            Err(e) if folder == root => return Err(err(e)),
            Err(_) => {
                skipped += 1;
                continue;
            }
        };
        for item in dir {
            if cancel.load(Ordering::Relaxed) {
                return Ok(V::Null);
            }
            let Ok(f) = item else {
                skipped += 1;
                continue;
            };
            let Ok(m) = f.metadata() else {
                skipped += 1;
                continue;
            };
            let attrs = m.file_attributes();
            if !hidden && attrs & 6 != 0 {
                continue;
            }
            let Ok(name) = f.file_name().into_string() else {
                skipped += 1;
                continue;
            };
            let dir = attrs & 16 != 0;
            if deep {
                if dir && attrs & 1024 == 0 {
                    pending.push(f.path())
                }
                let n = name.to_lowercase();
                if !terms.iter().all(|x| n.contains(x)) {
                    continue;
                }
            }
            let millis = |time: io::Result<std::time::SystemTime>| {
                time.ok()
                    .and_then(|v| v.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
            };
            let modified = millis(m.modified()).unwrap_or(0);
            if filter.is_object() {
                match workspace::matches_filter(filter, &f.path(), &m, modified, cancel) {
                    Ok(true) => (),
                    Ok(false) => continue,
                    Err(_) => {
                        skipped += 1;
                        continue;
                    }
                }
            }
            rows.push(json!([
                name,
                dir,
                m.len(),
                modified,
                if !deep { None } else { Some(&folder) },
                attrs & 2 != 0,
                millis(m.created())
            ]));
            if deep && rows.len() >= 5000 {
                limited = true;
                break 'walk;
            }
        }
    }
    Ok(json!({"path":root,"rows":rows,"skipped":skipped,"limited":limited}))
}
fn preview(p: &str, page: u32) -> Out {
    let ext = Path::new(p)
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    let m = fs::metadata(p).map_err(err)?;
    if m.is_dir() {
        return Ok(V::Null);
    }
    if m.file_attributes() & 0x1000 != 0 {
        return Ok(json!({"note":"Online-only file"}));
    }

    if ext == "pdf" {
        return pdf(p, page).map_err(|e| e.to_string());
    }
    if matches!(
        ext.as_str(),
        "zip" | "jar" | "docx" | "pptx" | "xlsx" | "odt" | "ods"
    ) {
        return archive(p, &ext);
    }
    if matches!(
        ext.as_str(),
        "mp3" | "wav" | "ogg" | "flac" | "m4a" | "mp4" | "webm" | "mov"
    ) {
        if m.len() > 32 * 1024 * 1024 {
            return Ok(json!({"note":"Media exceeds 32 MB"}));
        }
        let media = if matches!(ext.as_str(), "mp4" | "webm" | "mov") {
            "video"
        } else {
            "audio"
        };
        let mime = match ext.as_str() {
            "m4a" => "mp4",
            "mp3" => "mpeg",
            "mov" => "quicktime",
            _ => &ext,
        };
        let mut bytes = vec![];
        fs::File::open(p)
            .map_err(err)?
            .take(32 * 1024 * 1024)
            .read_to_end(&mut bytes)
            .map_err(err)?;
        return Ok(
            json!({"media":media,"url":format!("data:{media}/{mime};base64,{}",STANDARD.encode(bytes))}),
        );
    }
    let img = matches!(
        ext.as_str(),
        "png" | "jpg" | "jpeg" | "gif" | "bmp" | "webp" | "avif"
    );
    if img && m.len() > 12 * 1024 * 1024 {
        return Ok(json!({"note":"Image exceeds 12 MB"}));
    }
    if !img
        && !matches!(
            ext.as_str(),
            "txt"
                | "md"
                | "csv"
                | "tsv"
                | "json"
                | "xml"
                | "log"
                | "toml"
                | "rs"
                | "js"
                | "ts"
                | "tsx"
                | "jsx"
                | "css"
                | "html"
                | "py"
                | "cs"
                | "java"
                | "cpp"
                | "h"
                | "c"
                | "go"
                | "lua"
                | "ini"
                | "yaml"
                | "yml"
                | "ps1"
                | "bat"
                | "sql"
                | "sh"
                | "rb"
                | "php"
                | "svg"
                | "cfg"
                | "gitignore"
                | "lock"
                | "svelte"
                | "vue"
                | "kt"
        )
    {
        return Ok(V::Null);
    }
    let mut bytes = vec![];
    fs::File::open(p)
        .map_err(err)?
        .take(if img { 12 * 1024 * 1024 } else { 65536 })
        .read_to_end(&mut bytes)
        .map_err(err)?;
    if img {
        Ok(
            json!({"img":format!("data:image/{};base64,{}",if ext=="jpg"{"jpeg"}else{&ext},STANDARD.encode(bytes))}),
        )
    } else if bytes.contains(&0) {
        Ok(V::Null)
    } else {
        Ok(json!({"text":String::from_utf8_lossy(&bytes),"more":m.len()>65536}))
    }
}
fn checked_name(name: &str) -> Result<(), String> {
    let base = name
        .split('.')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    if name.is_empty()
        || name.ends_with([' ', '.'])
        || name.chars().any(|c| c < ' ' || r#"<>:"/\|?*"#.contains(c))
        || matches!(&*base, "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$")
        || (base.starts_with("COM") || base.starts_with("LPT"))
            && base.chars().count() == 4
            && base.ends_with(|c: char| c.is_numeric())
    {
        return Err("Choose a valid Windows file name.".into());
    }
    Ok(())
}
fn change(p: &str, name: &str, mode: &str) -> Out {
    checked_name(name)?;
    let source = Path::new(p);
    let parent = if mode == "rename" {
        source.parent().ok_or("Cannot rename a drive.")?
    } else {
        source
    };
    let dest = parent.join(name);
    match mode {
        "mkdir" => fs::create_dir(&dest).map_err(err)?,
        "touch" => {
            fs::File::create_new(&dest).map_err(err)?;
        }
        _ => {
            if unsafe { MoveFileW(wide(p).as_ptr(), wide(dest.to_str().unwrap()).as_ptr()) } == 0 {
                return Err(last());
            }
        }
    }
    Ok(json!(dest))
}
fn safe_target(src: &str, dest: &str, moving: bool) -> Result<(), String> {
    let a = fs::canonicalize(src).map_err(err)?;
    let b = fs::canonicalize(dest).map_err(err)?;
    if !b.is_dir() {
        return Err("Choose a folder as the destination.".into());
    }
    if b.starts_with(&a) {
        return Err("A folder cannot go inside itself.".into());
    }
    if moving && a.parent() == Some(&b) {
        return Err("Already in the destination folder.".into());
    }
    Ok(())
}
fn multi(values: &[&str]) -> Vec<u16> {
    values.iter().flat_map(|v| wide(v)).chain([0]).collect()
}
fn shell_op(hwnd: isize, sources: &[&str], dest: &str, kind: u32) -> Out {
    for s in sources {
        if kind != FO_DELETE {
            safe_target(s, dest, kind == FO_MOVE)?
        }
        if s.encode_utf16().count() >= 260 || dest.encode_utf16().count() >= 260 {
            return Err("This path is too long for Windows shell operations.".into());
        }
    }
    let from = multi(sources);
    let to = multi(&[dest]);
    let mut op = SHFILEOPSTRUCTW {
        hwnd: hwnd as _,
        wFunc: kind,
        pFrom: from.as_ptr(),
        pTo: if kind == FO_DELETE {
            null()
        } else {
            to.as_ptr()
        },
        fFlags: (FOF_ALLOWUNDO
            | FOF_WANTNUKEWARNING
            | FOF_RENAMEONCOLLISION
            | FOF_NO_CONNECTED_ELEMENTS) as _,
        ..Default::default()
    };
    let code = unsafe { SHFileOperationW(&mut op) };
    if op.fAnyOperationsAborted != 0 {
        return Err("Operation cancelled or partially completed.".into());
    }
    if code != 0 {
        return Err(format!(
            "Windows could not complete this operation (0x{code:X})."
        ));
    }
    Ok(V::Null)
}

// CF_HDROP carries absolute, double-null-terminated UTF-16 paths.
struct Clipboard;
impl Clipboard {
    fn open(hwnd: isize) -> Result<Self, String> {
        if unsafe { OpenClipboard(hwnd as _) } == 0 {
            return Err("Clipboard is busy. Try again.".into());
        }
        Ok(Self)
    }
    fn put(&self, fmt: u32, data: &[u8]) -> Result<(), String> {
        unsafe {
            let mem = GlobalAlloc(GMEM_MOVEABLE, data.len());
            if mem.is_null() {
                return Err(last());
            }
            let p = GlobalLock(mem);
            if p.is_null() {
                GlobalFree(mem);
                return Err(last());
            }
            std::ptr::copy_nonoverlapping(data.as_ptr(), p.cast(), data.len());
            GlobalUnlock(mem);
            if SetClipboardData(fmt, mem).is_null() {
                GlobalFree(mem);
                return Err(last());
            }
        }
        Ok(())
    }
}
impl Drop for Clipboard {
    fn drop(&mut self) {
        unsafe {
            CloseClipboard();
        }
    }
}
fn effect() -> u32 {
    unsafe { RegisterClipboardFormatW(wide("Preferred DropEffect").as_ptr()) }
}
fn set_clip(hwnd: isize, src: &[&str], action: &str) -> Out {
    let clip = Clipboard::open(hwnd)?;
    if unsafe { EmptyClipboard() } == 0 {
        return Err(last());
    }
    if action == "path" {
        clip.put(
            13,
            &wide(&src.join("\r\n"))
                .iter()
                .flat_map(|u| u.to_le_bytes())
                .collect::<Vec<_>>(),
        )?;
    } else {
        let mut bytes = vec![0; 20];
        bytes[0] = 20;
        bytes[16] = 1;
        bytes.extend(multi(src).iter().flat_map(|u| u.to_le_bytes()));
        clip.put(15, &bytes)?;
        clip.put(effect(), &[if action == "cut" { 2 } else { 1 }, 0, 0, 0])?;
    }
    Ok(V::Null)
}
fn clipboard_files(hwnd: isize) -> Out {
    let mut files = vec![];
    let mut moving = false;
    let seq;
    unsafe {
        let _clip = Clipboard::open(hwnd)?;
        let h = GetClipboardData(15);
        if h.is_null() {
            return Err("Copy or cut files before pasting.".into());
        }
        for i in 0..DragQueryFileW(h, u32::MAX, null_mut(), 0) {
            let n = DragQueryFileW(h, i, null_mut(), 0) + 1;
            let mut buf = vec![0; n as usize];
            DragQueryFileW(h, i, buf.as_mut_ptr(), n);
            files.push(
                String::from_utf16(&buf[..n as usize - 1]).map_err(|_| "Unsupported file name.")?,
            );
        }
        let e = GetClipboardData(effect());
        if !e.is_null() && GlobalSize(e) >= 4 {
            let data = GlobalLock(e);
            if !data.is_null() {
                moving = *(data as *const u32) == 2;
                GlobalUnlock(e);
            }
        }
        seq = GetClipboardSequenceNumber();
    }
    names(&json!(files))?;
    Ok(json!({"files":files,"moving":moving,"seq":seq}))
}
fn finish_cut(hwnd: isize, seq: u32) -> Out {
    if let Ok(_clip) = Clipboard::open(hwnd) {
        unsafe {
            if GetClipboardSequenceNumber() == seq {
                EmptyClipboard();
            }
        }
    }
    Ok(V::Null)
}
pub fn handle(hwnd: isize, v: &V, cancel: &AtomicBool) -> Out {
    let cmd = v["cmd"].as_str().unwrap_or_default();
    let p = || path(&v["path"]);
    match cmd {
        "boot" => Ok(
            json!({"places":places(),"start":std::env::args_os().nth(1).map(PathBuf::from).filter(|s|s.is_dir()),"prefs":preferences()}),
        ),
        "drives" => Ok(drives()),
        "editorLicenses" => Ok(json!(include_str!("EDITOR-LICENSES.txt"))),
        "pickNote" => notes::pick(hwnd, p()?, v["saving"] == true),
        "readNote" => notes::read(p()?),
        "writeNote" => notes::write(v),
        "save" => {
            fs::create_dir_all(config()).map_err(err)?;
            let tmp = config().join(format!("settings-{}.tmp", std::process::id()));
            fs::write(&tmp, v["prefs"].to_string()).map_err(err)?;
            fs::rename(tmp, config().join("settings.json")).map_err(err)?;
            Ok(V::Null)
        }
        "watch" => workspace::watch(p()?, cancel),
        "recover" => workspace::recover(),
        "drafts" => workspace::drafts(v),
        "properties" => shell::properties(hwnd, p()?),
        "bin" => shell::bin(v),
        "binSummary" => shell::summary(),
        "emptyBin" => shell::empty_bin(hwnd, v),
        "nativeBin" => shell::native_bin(hwnd),
        "thumb" => shell::thumbnail(p()?),
        "zipCreate" => archives::create(v),
        "zipBrowse" => archives::browse(p()?),
        "zipExtract" => archives::extract(v),
        "stamp" => Ok(json!(transfer::stamp(Path::new(p()?))?)),
        "undo" => transfer::undo(hwnd, v),
        "control" => transfer::control(v),
        "list" if v["filter"].is_object() => filtered_list(
            p()?,
            v["q"].as_str().unwrap_or("").trim(),
            v["hidden"] == true,
            cancel,
            &v["filter"],
        ),
        "list" => list(
            p()?,
            v["q"].as_str().unwrap_or("").trim(),
            v["hidden"] == true,
            cancel,
        ),
        "preview" => preview(p()?, v["page"].as_u64().unwrap_or(0) as u32),
        "sizeOf" => folder_size(p()?, cancel),
        "bulk" | "validate" => bulk(v),
        "index" | "stopIndex" => search(v, cancel),
        "lookup" => Ok(json!(lookup(
            names(&v["files"])?.into_iter().map(PathBuf::from).collect()
        ))),
        "mkdir" | "touch" | "rename" => change(p()?, v["name"].as_str().unwrap_or_default(), cmd),
        "open" => {
            let f = p()?;
            if !Path::new(f).is_file() {
                return Err("File is unavailable.".into());
            }
            let code =
                unsafe { ShellExecuteW(hwnd as _, null(), wide(f).as_ptr(), null(), null(), 1) };
            if code as isize <= 32 {
                return Err("Windows could not open this file.".into());
            }
            Ok(V::Null)
        }
        "copy" | "cut" | "path" => set_clip(hwnd, &names(&v["files"])?, cmd),
        "clipboardFiles" => clipboard_files(hwnd),
        "finishCut" => finish_cut(hwnd, v["seq"].as_u64().unwrap_or(0) as u32),
        "transfer" => transfer::run(v),
        "recycle" => shell_op(hwnd, &names(&v["files"])?, "", FO_DELETE),
        _ => Err("Unknown action".into()),
    }
}
