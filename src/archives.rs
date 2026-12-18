use super::*;
use std::{collections::HashSet, io::Write};
use zip::{ZipArchive, ZipWriter, write::SimpleFileOptions};

fn zip_err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn add(
    writer: &mut ZipWriter<fs::File>,
    p: &Path,
    prefix: &str,
    seen: &mut HashSet<String>,
) -> Result<(), String> {
    let name = p
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("Unsupported file name")?;
    checked_name(name)?;
    let entry = format!("{prefix}{name}");
    if !seen.insert(entry.to_lowercase()) {
        return Err(format!("Duplicate archive entry: {entry}"));
    }
    let m = fs::symlink_metadata(p).map_err(err)?;
    if m.file_attributes() & 1024 != 0 {
        return Err(format!("Links cannot be archived: {entry}"));
    }
    let options = SimpleFileOptions::default().large_file(m.len() >= u32::MAX as u64);
    if m.is_dir() {
        let folder = format!("{entry}/");
        writer.add_directory(&folder, options).map_err(zip_err)?;
        for child in fs::read_dir(p).map_err(err)? {
            add(writer, &child.map_err(err)?.path(), &folder, seen)?
        }
    } else {
        writer.start_file(entry, options).map_err(zip_err)?;
        io::copy(&mut fs::File::open(p).map_err(err)?, writer).map_err(err)?;
    }
    Ok(())
}
pub(super) fn create(v: &V) -> Out {
    let root = path(&v["path"])?;
    let name = v["name"].as_str().unwrap_or_default();
    checked_name(name)?;
    let out = Path::new(root).join(name);
    let sources = names(&v["files"])?;
    for src in &sources {
        safe_target(src, root, false)?
    }
    let file = fs::File::create_new(&out).map_err(err)?;
    let result = (|| {
        let mut w = ZipWriter::new(file);
        let mut seen = HashSet::new();
        for src in sources {
            add(&mut w, Path::new(src), "", &mut seen)?
        }
        let mut f = w.finish().map_err(zip_err)?;
        f.flush().and_then(|_| f.sync_all()).map_err(err)?;
        Ok(json!(out))
    })();
    if result.is_err() {
        let _ = fs::remove_file(out);
    }
    result
}
fn open(p: &str) -> Result<ZipArchive<fs::File>, String> {
    let zip = ZipArchive::new(fs::File::open(p).map_err(err)?).map_err(zip_err)?;
    if zip.len() > 100000 {
        return Err("This archive exceeds the 100,000 entry limit.".into());
    }
    Ok(zip)
}
pub(super) fn browse(p: &str) -> Out {
    let mut zip = open(p)?;
    let mut rows = Vec::new();
    for i in 0..zip.len() {
        let f = zip.by_index_raw(i).map_err(zip_err)?;
        rows.push(json!([f.name().replace('\\', "/"), f.size(), f.is_dir()]));
    }
    Ok(json!(rows))
}
fn clean(raw: &str) -> Result<PathBuf, String> {
    let mut rel = PathBuf::new();
    for part in raw.trim_end_matches(['/', '\\']).split(['/', '\\']) {
        checked_name(part).map_err(|_| format!("Unsafe or unsupported ZIP path: {raw}"))?;
        rel.push(part);
    }
    if rel.is_absolute() || rel.as_os_str().is_empty() {
        return Err("Unsafe ZIP path".into());
    }
    Ok(rel)
}
fn folder(root: &Path, rel: &Path) -> Result<(), String> {
    let mut here = root.to_owned();
    for part in rel.iter() {
        here.push(part);
        match fs::create_dir(&here) {
            Ok(()) => (),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {
                let m = fs::symlink_metadata(&here).map_err(err)?;
                if !m.is_dir() || m.file_attributes() & 1024 != 0 {
                    return Err("Unsafe directory in ZIP".into());
                }
            }
            Err(e) => return Err(err(e)),
        }
    }
    Ok(())
}
pub(super) fn extract(v: &V) -> Out {
    let src = path(&v["path"])?;
    let name = v["name"].as_str().unwrap_or_default();
    checked_name(name)?;
    let out = Path::new(src)
        .parent()
        .ok_or("Missing directory")?
        .join(name);
    let mut zip = open(src)?;
    let mut total = 0u64;
    let mut entries = Vec::new();
    for i in 0..zip.len() {
        let f = zip.by_index_raw(i).map_err(zip_err)?;
        if f.is_symlink() {
            return Err("ZIP links are not supported.".into());
        }
        total = total.saturating_add(f.size());
        if total > 32 * 1024 * 1024 * 1024 {
            return Err("The uncompressed size exceeds 32 GB.".into());
        }
        entries.push((clean(f.name())?, f.is_dir()));
    }
    fs::create_dir(&out).map_err(err)?;
    let result = (|| {
        for (i, (relative, dir)) in entries.iter().enumerate() {
            if *dir {
                folder(&out, relative)?;
                continue;
            }
            folder(&out, relative.parent().unwrap())?;
            let mut f = zip.by_index(i).map_err(zip_err)?;
            let size = f.size();
            let mut dest = fs::File::create_new(out.join(relative)).map_err(err)?;
            let copied = io::copy(&mut (&mut f).take(size + 1), &mut dest).map_err(err)?;
            if copied != size {
                return Err("Incorrect uncompressed size.".into());
            }
            dest.flush().map_err(err)?;
        }
        Ok(json!(out))
    })();
    if result.is_err() {
        return Err(format!(
            "{} Partial extraction left in {}.",
            result.unwrap_err(),
            out.display()
        ));
    }
    result
}
