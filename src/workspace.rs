use super::*;
use std::io::Write;
use std::sync::{Mutex, OnceLock};
use windows_sys::Win32::{
    Foundation::INVALID_HANDLE_VALUE, System::Threading::WaitForSingleObject,
};

pub(super) fn watch(p: &str, cancel: &AtomicBool) -> Out {
    let mask = FILE_NOTIFY_CHANGE_FILE_NAME
        | FILE_NOTIFY_CHANGE_DIR_NAME
        | FILE_NOTIFY_CHANGE_SIZE
        | FILE_NOTIFY_CHANGE_LAST_WRITE
        | FILE_NOTIFY_CHANGE_ATTRIBUTES;
    let h = unsafe { FindFirstChangeNotificationW(wide(p).as_ptr(), 0, mask) };
    if h == INVALID_HANDLE_VALUE {
        return Err(last());
    }
    let result = loop {
        if cancel.load(Ordering::Relaxed) {
            break Ok(V::Null);
        }
        match unsafe { WaitForSingleObject(h, 300) } {
            0 => break Ok(json!(true)),
            258 => continue,
            _ => break Err(last()),
        }
    };
    unsafe {
        FindCloseChangeNotification(h);
    }
    result
}

pub(super) fn matches_filter(
    f: &V,
    p: &Path,
    m: &fs::Metadata,
    modified: u64,
    cancel: &AtomicBool,
) -> io::Result<bool> {
    if !f.is_object() {
        return Ok(true);
    }
    if m.is_dir()
        || m.len() < f["min"].as_u64().unwrap_or(0)
        || m.len() > f["max"].as_u64().unwrap_or(u64::MAX)
        || modified < f["from"].as_u64().unwrap_or(0)
        || modified >= f["until"].as_u64().unwrap_or(u64::MAX)
    {
        return Ok(false);
    }
    if let Some(ext) = f["ext"].as_str().filter(|s| !s.is_empty()) {
        let actual = p.extension().and_then(|n| n.to_str()).unwrap_or_default();
        if !ext
            .split([',', ';', ' '])
            .map(|s| s.trim_start_matches(['*', '.']))
            .any(|s| !s.is_empty() && s.eq_ignore_ascii_case(actual))
        {
            return Ok(false);
        }
    }
    let Some(needle) = f["contains"].as_str().filter(|s| !s.is_empty()) else {
        return Ok(true);
    };
    if m.file_attributes() & (1024 | 4096 | 0x40000 | 0x400000) != 0 {
        return Ok(false);
    }
    let mut file = fs::File::open(p)?;
    let needle = needle.to_lowercase();
    let mut buf = [0u8; 65536];
    let mut tail = Vec::new();
    while !cancel.load(Ordering::Relaxed) {
        let n = file.read(&mut buf)?;
        if n == 0 || buf[..n].contains(&0) {
            break;
        }
        tail.extend_from_slice(&buf[..n]);
        if String::from_utf8_lossy(&tail)
            .to_lowercase()
            .contains(&needle)
        {
            return Ok(true);
        }
        let skip = tail.len().saturating_sub(needle.len() * 4 + 4);
        tail.drain(..skip);
    }
    Ok(false)
}

// Each editor window owns a locked recovery file. A second window skips live editors.
static DRAFT: OnceLock<PathBuf> = OnceLock::new();
static LOCK: Mutex<Option<fs::File>> = Mutex::new(None);
fn draft_path() -> &'static PathBuf {
    DRAFT.get_or_init(|| {
        config().join(format!(
            "draft-{}-{}.json",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ))
    })
}
pub(super) fn drafts(v: &V) -> Out {
    let mut lock = LOCK.lock().map_err(|e| e.to_string())?;
    let dest = draft_path();
    if lock.is_none() {
        fs::create_dir_all(config()).map_err(err)?;
        let guard = fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(dest.with_extension("lock"))
            .map_err(err)?;
        guard.try_lock().map_err(|e| e.to_string())?;
        *lock = Some(guard);
    }
    let items = v["docs"].as_array().ok_or("Missing recovery data")?;
    if items.is_empty() {
        if dest.exists() {
            fs::remove_file(dest).map_err(err)?
        }
    } else {
        let mut file = fs::File::create(dest.with_extension("tmp")).map_err(err)?;
        serde_json::to_writer(&mut file, items).map_err(|e| e.to_string())?;
        file.flush().and_then(|_| file.sync_all()).map_err(err)?;
        drop(file);
        fs::rename(dest.with_extension("tmp"), dest).map_err(err)?;
    }
    if let Some(old) = v["consumed"].as_array() {
        for id in old.iter().filter_map(V::as_str) {
            if id.starts_with("draft-") && id.ends_with(".json") && checked_name(id).is_ok() {
                let f = config().join(id);
                if f != *dest
                    && let Ok(guard) = fs::OpenOptions::new()
                        .write(true)
                        .open(f.with_extension("lock"))
                    && guard.try_lock().is_ok()
                {
                    let _ = fs::remove_file(&f);
                    drop(guard);
                    let _ = fs::remove_file(f.with_extension("lock"));
                }
            }
        }
    }
    Ok(V::Null)
}
pub(super) fn recover() -> Out {
    let mut result = vec![];
    for e in fs::read_dir(config()).map_err(err)?.flatten() {
        let f = e.path();
        let name = e.file_name().to_string_lossy().into_owned();
        if !name.starts_with("draft-")
            || !name.ends_with(".lock")
            || f == draft_path().with_extension("lock")
        {
            continue;
        }
        let Ok(guard) = fs::OpenOptions::new().write(true).open(&f) else {
            continue;
        };
        if guard.try_lock().is_err() {
            continue;
        }
        let file = f.with_extension("json");
        if !file.exists() {
            drop(guard);
            let _ = fs::remove_file(f);
            continue;
        }
        let docs: V =
            serde_json::from_slice(&fs::read(&file).map_err(err)?).map_err(|e| e.to_string())?;
        result.push(json!({"id":file.file_name().and_then(|s|s.to_str()),"docs":docs}));
    }
    Ok(json!(result))
}
