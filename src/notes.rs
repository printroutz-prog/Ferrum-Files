use super::*;
use std::io::Write;
use windows_sys::Win32::UI::Controls::Dialogs::*;

const MAX: usize = 4 * 1024 * 1024;
const LIMIT: &str = "Editor supports text files up to 4 MB.";
const CHANGED: &str =
    "The file changed or moved outside Editor. Use Save as to keep your edits in a separate file.";

pub(super) fn pick(hwnd: isize, folder: &str, saving: bool) -> Out {
    let mut buf = vec![0u16; 32768];
    let (label, filter) = if saving {
        let name = wide("Untitled.txt");
        buf[..name.len()].copy_from_slice(&name);
        (
            "Save a new file",
            "Text documents (*.txt)\0*.txt\0Markdown (*.md)\0*.md\0All files\0*.*\0",
        )
    } else {
        (
            "Open in Ferrum Editor",
            "All files\0*.*\0Text and Markdown\0*.txt;*.md;*.log\0",
        )
    };
    let (dir, title, types, ext) = (wide(folder), wide(label), wide(filter), wide("txt"));
    let mut spec = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: hwnd as _,
        lpstrFilter: types.as_ptr(),
        nFilterIndex: 1,
        lpstrFile: buf.as_mut_ptr(),
        nMaxFile: buf.len() as u32,
        lpstrInitialDir: dir.as_ptr(),
        lpstrTitle: title.as_ptr(),
        lpstrDefExt: if saving { ext.as_ptr() } else { null() },
        Flags: OFN_EXPLORER
            | OFN_NOCHANGEDIR
            | OFN_HIDEREADONLY
            | OFN_PATHMUSTEXIST
            | if saving {
                OFN_NOREADONLYRETURN
            } else {
                OFN_FILEMUSTEXIST
            },
        ..Default::default()
    };
    let ok = unsafe {
        if saving {
            GetSaveFileNameW(&mut spec)
        } else {
            GetOpenFileNameW(&mut spec)
        }
    };
    if ok == 0 {
        let code = unsafe { CommDlgExtendedError() };
        return if code == 0 {
            Ok(V::Null)
        } else {
            Err(format!("Windows file dialog failed ({code})."))
        };
    }
    let end = buf.iter().position(|u| *u == 0).ok_or("Invalid path.")?;
    let p = String::from_utf16(&buf[..end]).map_err(|_| "Unsupported path.")?;
    if saving && Path::new(&p).try_exists().map_err(err)? {
        return Err("Choose an unused name. Save as always creates a new file.".into());
    }
    Ok(json!(p))
}

fn read_note(p: &Path) -> Result<String, String> {
    if !fs::symlink_metadata(p).map_err(err)?.is_file() {
        return Err("Select a regular text file.".into());
    }
    let f = fs::File::open(p).map_err(err)?;
    if f.metadata().map_err(err)?.len() > MAX as u64 {
        return Err(LIMIT.into());
    }
    let mut data = Vec::new();
    f.take((MAX + 1) as u64)
        .read_to_end(&mut data)
        .map_err(err)?;
    if data.len() > MAX {
        return Err(LIMIT.into());
    }
    if data.contains(&0) {
        return Err("This file is not plain UTF-8 text.".into());
    }
    String::from_utf8(data)
        .map_err(|_| "Choose a UTF-8 text file. Other encodings cannot be edited safely.".into())
}

pub(super) fn read(p: &str) -> Out {
    let text = read_note(Path::new(p))?;
    Ok(json!({"path":p,"raw":text}))
}

pub(super) fn write(v: &V) -> Out {
    let file = path(&v["path"])?;
    let target = Path::new(file);
    checked_name(target.file_name().and_then(|s| s.to_str()).unwrap_or(""))?;
    let text = v["raw"].as_str().ok_or("Missing text.")?;
    if text.len() > MAX {
        return Err(LIMIT.into());
    }
    if text.contains('\0') {
        return Err("A note cannot contain binary data.".into());
    }
    let original = v["original"].as_str();
    let parent = target.parent().ok_or("Choose a file in a folder.")?;
    let stamp = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let tmp = parent.join(format!(".ferrum-note-{}-{stamp}.tmp", std::process::id()));
    let mut stream = fs::File::create_new(&tmp).map_err(err)?;
    let result = (|| {
        let done = stream
            .write_all(text.as_bytes())
            .and_then(|_| stream.sync_all());
        drop(stream);
        done.map_err(err)?;
        let tmp_w = wide(tmp.to_str().ok_or("Invalid file name.")?);
        let target_w = wide(file);
        let ok = if let Some(before) = original {
            let current = read_note(target).map_err(|_| CHANGED.to_string())?;
            if current != before {
                return Err(CHANGED.to_string());
            }
            if current == text {
                return Ok(json!(file));
            }
            unsafe {
                ReplaceFileW(
                    target_w.as_ptr(),
                    tmp_w.as_ptr(),
                    null(),
                    0,
                    null_mut(),
                    null_mut(),
                )
            }
        } else {
            unsafe { MoveFileW(tmp_w.as_ptr(), target_w.as_ptr()) }
        };
        if ok == 0 {
            return Err(last());
        }
        Ok(json!(file))
    })();
    let _ = fs::remove_file(tmp);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn note_roundtrip_and_conflict() {
        let root = std::env::current_dir()
            .unwrap()
            .join("target")
            .join(format!("notes-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let p = root.join("test note.txt");
        let src = "\u{feff}Café ❄\r\nTwo\r\n";
        write(&json!({"path":p,"raw":src})).unwrap();
        assert_eq!(read(p.to_str().unwrap()).unwrap()["raw"], src);
        assert!(write(&json!({"path":p,"raw":"collision"})).is_err());
        write(&json!({"path":p,"original":src,"raw":"Edited"})).unwrap();
        assert!(write(&json!({"path":p,"original":src,"raw":"stale"})).is_err());
        assert_eq!(fs::read_to_string(&p).unwrap(), "Edited");
        fs::write(&p, [0, 1, 2, 3]).unwrap();
        assert!(read_note(&p).is_err());
        assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
        fs::remove_file(p).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
