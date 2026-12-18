use super::*;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::{Mutex, atomic::AtomicU64};
use std::time::Duration;
use windows_sys::Win32::Foundation::HANDLE;

static PAUSED: AtomicBool = AtomicBool::new(false);
static CANCELLED: AtomicBool = AtomicBool::new(false);
static TOTAL: AtomicU64 = AtomicU64::new(0);
static DONE: AtomicU64 = AtomicU64::new(0);
static LABEL: Mutex<String> = Mutex::new(String::new());
static JOB: Mutex<()> = Mutex::new(());
pub(super) fn control(v: &V) -> Out {
    match v["op"].as_str() {
        Some("pause") => PAUSED.store(true, Ordering::Relaxed),
        Some("resume") => PAUSED.store(false, Ordering::Relaxed),
        Some("cancel") => CANCELLED.store(true, Ordering::Relaxed),
        _ => (),
    }
    Ok(
        json!({"done":DONE.load(Ordering::Relaxed),"total":TOTAL.load(Ordering::Relaxed),"label":*LABEL.lock().unwrap(),"paused":PAUSED.load(Ordering::Relaxed)}),
    )
}
fn check() -> Result<(), String> {
    while PAUSED.load(Ordering::Relaxed) && !CANCELLED.load(Ordering::Relaxed) {
        std::thread::sleep(Duration::from_millis(80))
    }
    if CANCELLED.load(Ordering::Relaxed) {
        Err("Cancelled".into())
    } else {
        Ok(())
    }
}
unsafe extern "system" fn progress(
    _: i64,
    current: i64,
    _: i64,
    _: i64,
    _: u32,
    _: u32,
    _: HANDLE,
    _: HANDLE,
    base: *const std::ffi::c_void,
) -> u32 {
    let start = unsafe { *base.cast::<u64>() };
    DONE.store(
        start.saturating_add(current.max(0) as u64),
        Ordering::Relaxed,
    );
    if check().is_err() {
        PROGRESS_CANCEL
    } else {
        PROGRESS_CONTINUE
    }
}
#[cfg(test)]
pub(super) fn test_progress() -> u32 {
    let start = 0u64;
    unsafe {
        progress(
            100,
            10,
            0,
            0,
            0,
            0,
            null_mut(),
            null_mut(),
            (&start as *const u64).cast(),
        )
    }
}
#[cfg(test)]
pub(super) fn test_reset() {
    PAUSED.store(false, Ordering::Relaxed);
    CANCELLED.store(false, Ordering::Relaxed);
}
fn walk(
    src: &Path,
    files: &mut Vec<(PathBuf, u64)>,
    dirs: &mut Vec<PathBuf>,
) -> Result<(), String> {
    check()?;
    let m = fs::symlink_metadata(src).map_err(err)?;
    if m.file_attributes() & 1024 != 0 {
        return Err(format!(
            "Links or reparse points cannot be transferred safely: {}",
            src.display()
        ));
    }
    if m.is_dir() {
        dirs.push(src.to_owned());
        for f in fs::read_dir(src).map_err(err)? {
            walk(&f.map_err(err)?.path(), files, dirs)?
        }
    } else {
        files.push((src.to_owned(), m.len()))
    }
    Ok(())
}
fn stamp_into(p: &Path, s: &mut DefaultHasher) -> Result<(), String> {
    let m = fs::symlink_metadata(p).map_err(err)?;
    m.creation_time().hash(s);
    m.file_attributes().hash(s);
    if m.is_dir() && m.file_attributes() & 1024 == 0 {
        let mut entries = fs::read_dir(p)
            .map_err(err)?
            .map(|e| e.map(|v| v.path()))
            .collect::<io::Result<Vec<_>>>()
            .map_err(err)?;
        entries.sort();
        for child in entries {
            child.file_name().hash(s);
            stamp_into(&child, s)?
        }
    } else {
        m.len().hash(s);
        m.last_write_time().hash(s);
    }
    Ok(())
}
pub(super) fn stamp(p: &Path) -> Result<String, String> {
    let mut state = DefaultHasher::new();
    stamp_into(p, &mut state)?;
    Ok(format!("{:016x}", state.finish()))
}
fn to_w(p: &Path) -> Result<Vec<u16>, String> {
    Ok(wide(p.to_str().ok_or("Unsupported path")?))
}
fn single(src: &Path, to: &Path, moving: bool, size: u64) -> Result<(), String> {
    check()?;
    *LABEL.lock().unwrap() = src.file_name().unwrap().to_string_lossy().into_owned();
    let start = DONE.load(Ordering::Relaxed);
    let base = (&start as *const u64).cast();
    let from = to_w(src)?;
    let dest = to_w(to)?;
    let ok = unsafe {
        if moving {
            MoveFileWithProgressW(
                from.as_ptr(),
                dest.as_ptr(),
                Some(progress),
                base,
                MOVEFILE_COPY_ALLOWED,
            )
        } else {
            CopyFileExW(
                from.as_ptr(),
                dest.as_ptr(),
                Some(progress),
                base,
                null_mut(),
                COPY_FILE_FAIL_IF_EXISTS,
            )
        }
    };
    if ok == 0 {
        let msg = last();
        if CANCELLED.load(Ordering::Relaxed) {
            return Err("Cancelled".into());
        }
        return Err(msg);
    }
    DONE.store(start + size, Ordering::Relaxed);
    if moving && src.exists() {
        return Err(format!(
            "Windows left the source in place. Check both copies of {}",
            src.display()
        ));
    }
    Ok(())
}
struct Plan {
    src: PathBuf,
    files: Vec<(PathBuf, u64)>,
    dirs: Vec<PathBuf>,
    size: u64,
}
impl Plan {
    fn new(src: &str, folder: &str, moving: bool) -> Result<Self, String> {
        safe_target(src, folder, moving)?;
        let mut plan = Self {
            src: PathBuf::from(src),
            files: vec![],
            dirs: vec![],
            size: 0,
        };
        walk(&plan.src, &mut plan.files, &mut plan.dirs)?;
        plan.size = plan.files.iter().map(|(_, n)| *n).sum();
        Ok(plan)
    }
    fn run(&self, to: &Path, moving: bool) -> Result<(), String> {
        check()?;
        if self.dirs.is_empty() {
            return single(&self.src, to, moving, self.size);
        }
        if moving {
            let from = to_w(&self.src)?;
            let dest = to_w(to)?;
            if unsafe { MoveFileExW(from.as_ptr(), dest.as_ptr(), 0) } != 0 {
                DONE.fetch_add(self.size, Ordering::Relaxed);
                return Ok(());
            }
            let e = io::Error::last_os_error();
            if e.raw_os_error() != Some(17) {
                return Err(err(e));
            }
        }
        // A new destination tree is always exclusive. Never merge or replace files.
        let target = |p: &Path| to.join(p.strip_prefix(&self.src).unwrap());
        let mut made = vec![];
        let mut completed = vec![];
        let result = (|| {
            for dir in &self.dirs {
                check()?;
                let new = target(dir);
                fs::create_dir(&new).map_err(err)?;
                made.push(new);
            }
            for (src, size) in &self.files {
                let dest = target(src);
                single(src, &dest, moving, *size)?;
                let copy_stamp = if moving { None } else { stamp(&dest).ok() };
                completed.push((src, dest, copy_stamp));
            }
            Ok(())
        })();
        if let Err(e) = result {
            // Roll back cross-volume moves without overwriting new arrivals.
            // Remove only copies whose metadata still matches what we just wrote.
            if moving {
                for (old, new, _) in completed.iter().rev() {
                    if unsafe {
                        MoveFileExW(
                            to_w(new)?.as_ptr(),
                            to_w(old)?.as_ptr(),
                            MOVEFILE_COPY_ALLOWED,
                        )
                    } == 0
                    {
                        return Err(format!(
                            "{e}. Some files remain in {}. Check both locations.",
                            to.display()
                        ));
                    }
                }
            } else {
                for (_, new, expected) in &completed {
                    if expected.is_some() && &stamp(new).ok() == expected {
                        let _ = fs::remove_file(new);
                    }
                }
            }
            for d in made.iter().rev() {
                let _ = fs::remove_dir(d);
            }
            if !made.is_empty() && to.exists() {
                return Err(format!("{e}. Partial copy retained in {}", to.display()));
            }
            return Err(e);
        }
        if moving {
            for d in self.dirs.iter().rev() {
                let _ = fs::remove_dir(d);
            }
            if self.src.exists() {
                return Err(format!(
                    "Items moved to {}. The original folder could not be removed. Check both locations.",
                    to.display()
                ));
            }
        }
        Ok(())
    }
}
fn available(folder: &Path, p: &Path) -> Result<PathBuf, String> {
    let name = p.file_name().ok_or("Cannot transfer a drive")?;
    let mut to = folder.join(name);
    let stem = if p.is_dir() {
        name
    } else {
        p.file_stem().unwrap_or(name)
    }
    .to_string_lossy();
    let ext = if p.is_dir() {
        String::new()
    } else {
        p.extension()
            .map(|s| format!(".{}", s.to_string_lossy()))
            .unwrap_or_default()
    };
    let mut i = 2;
    while to.try_exists().map_err(err)? {
        to = folder.join(format!("{stem} ({i}){ext}"));
        i += 1;
    }
    Ok(to)
}
pub(super) fn run(v: &V) -> Out {
    let _job = JOB.try_lock().map_err(|_| "Another transfer is running")?;
    let folder = path(&v["path"])?;
    let moving = v["moving"] == true;
    let sources = names(&v["files"])?;
    PAUSED.store(false, Ordering::Relaxed);
    CANCELLED.store(false, Ordering::Relaxed);
    TOTAL.store(0, Ordering::Relaxed);
    DONE.store(0, Ordering::Relaxed);
    *LABEL.lock().unwrap() = "Preparing…".into();
    let mut plans = vec![];
    for src in sources {
        plans.push(Plan::new(src, folder, moving)?)
    }
    TOTAL.store(plans.iter().map(|p| p.size).sum(), Ordering::Relaxed);
    let mut done = vec![];
    for plan in plans {
        let r = available(Path::new(folder), &plan.src).and_then(|dest| {
            plan.run(&dest, moving)?;
            done.push(json!([plan.src, dest, stamp(&dest).ok()]));
            Ok(())
        });
        if let Err(e) = r {
            return Ok(json!({"done":done,"error":e}));
        }
    }
    Ok(json!({"done":done}))
}
pub(super) fn undo(hwnd: isize, v: &V) -> Out {
    let _job = JOB.try_lock().map_err(|_| "Another transfer is running")?;
    let mut plan = vec![];
    for row in v["rows"].as_array().ok_or("No undo history")? {
        let from = path(&row[1])?;
        if row[2] != stamp(Path::new(from))? {
            return Err(format!(
                "{} changed since the operation. Undo stopped.",
                from
            ));
        }
        let to = if row[0].is_null() {
            None
        } else {
            Some(path(&row[0])?)
        };
        if let Some(old) = to
            && Path::new(old).try_exists().map_err(err)?
        {
            return Err(format!("Name already in use: {old}"));
        }
        plan.push((from, to))
    }
    if plan.is_empty() {
        return Err("Nothing to undo".into());
    }
    if plan.iter().all(|(_, old)| old.is_none()) {
        return shell_op(
            hwnd,
            &plan.iter().map(|r| r.0).collect::<Vec<_>>(),
            "",
            FO_DELETE,
        );
    }
    CANCELLED.store(false, Ordering::Relaxed);
    PAUSED.store(false, Ordering::Relaxed);
    let mut completed = vec![];
    for (from, to) in plan.iter().rev() {
        let old = to.ok_or("Invalid undo plan")?;
        let folder = Path::new(old)
            .parent()
            .and_then(|p| p.to_str())
            .ok_or("Invalid original folder")?;
        let result = Plan::new(from, folder, false).and_then(|p| p.run(Path::new(old), true));
        if let Err(error) = result {
            return Ok(json!({"done":completed,"error":error}));
        }
        completed.push(json!([from, old]));
    }
    Ok(json!({"done":completed}))
}
