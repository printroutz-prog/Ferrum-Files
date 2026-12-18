use super::*;

// Each directory is stored once. Names are packed together instead of allocating a
// separate path for every file. Searches read immutable blocks while the scan runs.
#[derive(Default)]
struct Block {
    dirs: Vec<PathBuf>,
    names: String,
    refs: Vec<(u32, u32)>,
}
#[derive(Default)]
struct Index {
    blocks: Vec<std::sync::Arc<Block>>,
    count: usize,
    skipped: usize,
    running: bool,
    generation: u64,
}
static INDEX: std::sync::LazyLock<std::sync::Mutex<Index>> =
    std::sync::LazyLock::new(Default::default);
fn index_start(hidden: bool, reset: bool) {
    let mut ix = INDEX.lock().unwrap();
    if !reset && (ix.running || !ix.blocks.is_empty()) {
        return;
    }
    let generation = ix.generation + 1;
    *ix = Index {
        generation,
        running: true,
        ..Default::default()
    };
    std::thread::spawn(move || {
        let mut queue = std::collections::VecDeque::new();
        for d in drives().as_array().unwrap() {
            let root = d["path"].as_str().unwrap();
            if unsafe { GetDriveTypeW(wide(root).as_ptr()) } == 3 {
                queue.push_back(PathBuf::from(root));
            }
        }
        let mut block = Block::default();
        let mut skipped = 0;
        let mut start = std::time::Instant::now();
        loop {
            let folder = queue.pop_front();
            if folder.is_none() || block.refs.len() >= 8192 || start.elapsed().as_millis() > 300 {
                let mut ix = INDEX.lock().unwrap();
                if generation != ix.generation {
                    return;
                }
                if !block.refs.is_empty() {
                    ix.count += block.refs.len();
                    ix.blocks
                        .push(std::sync::Arc::new(std::mem::take(&mut block)));
                }
                ix.skipped = skipped;
                if folder.is_none() {
                    ix.running = false;
                    return;
                }
                start = std::time::Instant::now();
            }
            let dir = folder.unwrap();
            let Ok(items) = fs::read_dir(&dir) else {
                skipped += 1;
                continue;
            };
            let id = block.dirs.len() as u32;
            for f in items.flatten() {
                let Ok(m) = f.metadata() else { continue };
                let attrs = m.file_attributes();
                if !hidden && attrs & 6 != 0 {
                    continue;
                }
                if attrs & 16 != 0 && attrs & 1024 == 0 {
                    queue.push_back(f.path())
                }
                let Ok(n) = f.file_name().into_string() else {
                    continue;
                };
                if block.dirs.len() == id as usize {
                    block.dirs.push(dir.clone())
                }
                block.names.push_str(&n.to_lowercase());
                block.refs.push((block.names.len() as u32, id));
            }
        }
    });
}
pub(super) fn search(v: &V, cancel: &AtomicBool) -> Out {
    if v["cmd"] == "stopIndex" {
        let mut ix = INDEX.lock().unwrap();
        *ix = Index {
            generation: ix.generation + 1,
            ..Default::default()
        };
        return Ok(V::Null);
    }
    index_start(v["hidden"] == true, v["reset"] == true);
    let (blocks, count, skipped, running) = {
        let ix = INDEX.lock().unwrap();
        (ix.blocks.clone(), ix.count, ix.skipped, ix.running)
    };
    let q = v["q"].as_str().unwrap_or("").to_lowercase();
    let terms = q.split_whitespace().collect::<Vec<_>>();
    let mut hits = vec![];
    if !terms.is_empty() {
        'outer: for b in blocks {
            if cancel.load(Ordering::Relaxed) {
                return Ok(V::Null);
            }
            let mut start = 0;
            for &(end, id) in &b.refs {
                let name = &b.names[start..end as usize];
                start = end as usize;
                if terms.iter().all(|t| name.contains(t)) {
                    let file = b.dirs[id as usize].join(name);
                    if let Ok(p) = fs::canonicalize(&file) {
                        let s = p.to_string_lossy();
                        let actual = Path::new(s.strip_prefix(r"\\?\").unwrap_or(&s));
                        if actual.to_string_lossy().to_lowercase()
                            == file.to_string_lossy().to_lowercase()
                        {
                            hits.push(actual.to_owned());
                        }
                    }
                    if hits.len() >= 500 {
                        break 'outer;
                    }
                }
            }
        }
    }
    Ok(json!({"rows":lookup(hits),"count":count,"running":running,"skipped":skipped}))
}
pub(super) fn lookup(paths: Vec<PathBuf>) -> Vec<V> {
    paths
        .into_iter()
        .filter_map(|p| {
            let m = fs::symlink_metadata(&p).ok()?;
            let time = m
                .modified()
                .ok()?
                .duration_since(UNIX_EPOCH)
                .ok()?
                .as_millis() as u64;
            Some(json!([
                p.file_name()?.to_str()?,
                m.file_attributes() & 16 != 0,
                m.len(),
                time,
                p.parent()?,
                m.file_attributes() & 2 != 0
            ]))
        })
        .collect()
}
pub(super) fn folder_size(p: &str, cancel: &AtomicBool) -> Out {
    let mut todo = vec![PathBuf::from(p)];
    let (mut bytes, mut skipped, mut count) = (0u64, 0u64, 0u64);
    while let Some(dir) = todo.pop() {
        if cancel.load(Ordering::Relaxed) {
            return Ok(V::Null);
        }
        if fs::symlink_metadata(&dir)
            .map(|m| m.file_attributes() & 1024 != 0)
            .unwrap_or(true)
        {
            skipped += 1;
            continue;
        }
        let Ok(items) = fs::read_dir(dir) else {
            skipped += 1;
            continue;
        };
        for f in items {
            if cancel.load(Ordering::Relaxed) {
                return Ok(V::Null);
            }
            let Ok(m) = f.as_ref().ok().and_then(|e| e.metadata().ok()).ok_or(()) else {
                skipped += 1;
                continue;
            };
            if m.is_dir() {
                todo.push(f.unwrap().path())
            } else {
                bytes = bytes.saturating_add(m.len());
                count += 1;
            }
        }
    }
    Ok(json!({"size":bytes,"skipped":skipped,"count":count}))
}
pub(super) fn bulk(v: &V) -> Out {
    let mut plan = vec![];
    let mut targets = std::collections::HashSet::new();
    for item in v["plan"].as_array().ok_or("Invalid rename list.")? {
        let p = path(&item[0])?;
        let name = item[1].as_str().unwrap_or("");
        checked_name(name)?;
        let dest = Path::new(p)
            .parent()
            .ok_or("Cannot rename a drive.")?
            .join(name);
        if !Path::new(p).try_exists().map_err(err)? {
            return Err(format!("Item no longer exists: {p}"));
        }
        if dest.try_exists().map_err(err)? || !targets.insert(dest.to_string_lossy().to_lowercase())
        {
            return Err(format!("Name already exists: {name}"));
        }
        plan.push((p, dest));
    }
    if v["cmd"] == "validate" {
        return Ok(json!(plan));
    }
    for (i, (from, to)) in plan.iter().enumerate() {
        if let Err(e) = change(from, to.file_name().unwrap().to_str().unwrap(), "rename") {
            let mut partial = false;
            for (old, new) in plan[..i].iter().rev() {
                if unsafe { MoveFileW(wide(new.to_str().unwrap()).as_ptr(), wide(old).as_ptr()) }
                    == 0
                {
                    partial = true
                }
            }
            return Err(if partial {
                format!("{e} Some items were already renamed.")
            } else {
                e
            });
        }
    }
    Ok(json!(plan))
}
pub(super) fn pdf(p: &str, page: u32) -> windows::core::Result<V> {
    use windows::{
        Data::Pdf::*,
        Storage::{StorageFile, Streams::*},
        Win32::System::WinRT::*,
    };
    unsafe {
        RoInitialize(RO_INIT_MULTITHREADED)?;
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            unsafe { RoUninitialize() }
        }
    }
    let _guard = Guard;
    let f = StorageFile::GetFileFromPathAsync(&windows::core::HSTRING::from(p))?.join()?;
    let doc = PdfDocument::LoadFromFileAsync(&f)?.join()?;
    let sheet = doc.GetPage(page)?;
    let stream = InMemoryRandomAccessStream::new()?;
    let options = PdfPageRenderOptions::new()?;
    let size = sheet.Size()?;
    let scale = 1350.0 / size.Width.max(size.Height);
    options.SetDestinationWidth((size.Width * scale).max(1.) as u32)?;
    options.SetDestinationHeight((size.Height * scale).max(1.) as u32)?;
    sheet
        .RenderWithOptionsToStreamAsync(&stream, &options)?
        .join()?;
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
    let len = stream.Size()? as u32;
    reader.LoadAsync(len)?.join()?;
    let mut bytes = vec![0; len as usize];
    reader.ReadBytes(&mut bytes)?;
    sheet.Close()?;
    Ok(
        json!({"img":format!("data:image/png;base64,{}",STANDARD.encode(bytes)),"pages":doc.PageCount()?}),
    )
}
pub(super) fn archive(p: &str, ext: &str) -> Out {
    let mut z = zip::ZipArchive::new(fs::File::open(p).map_err(err)?).map_err(|e| e.to_string())?;
    let mut names = z.file_names().take(400).collect::<Vec<_>>();
    names.sort();
    let mut text = String::new();
    if ext != "zip" && ext != "jar" {
        let parts = names
            .iter()
            .filter(|n| {
                matches!(
                    **n,
                    "word/document.xml" | "xl/sharedStrings.xml" | "content.xml"
                ) || n.starts_with("ppt/slides/slide") && n.ends_with(".xml")
            })
            .map(|n| n.to_string())
            .collect::<Vec<_>>();
        for part in parts.into_iter().take(30) {
            if let Ok(item) = z.by_name(&part) {
                let mut xml = String::new();
                let _ = item.take(524288).read_to_string(&mut xml);
                for segment in xml.split('<') {
                    if let Some((tag, value)) = segment.split_once('>') {
                        if tag.starts_with("/w:p")
                            || tag.starts_with("/a:p")
                            || tag == "/si"
                            || tag == "/text:p"
                        {
                            text.push('\n')
                        }
                        if !value.trim().is_empty() {
                            text.push_str(value)
                        }
                    }
                }
            }
            if text.len() > 64000 {
                break;
            }
        }
    }
    if text.trim().is_empty() {
        return Ok(
            json!({"text":z.file_names().take(400).collect::<Vec<_>>().join("\n"),"more":z.len()>400}),
        );
    }
    Ok(json!({"text":text.replace("&lt;","<").replace("&gt;",">").replace("&amp;","&")}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scan_preview_and_rename() {
        let root = std::env::current_dir()
            .unwrap()
            .join("target")
            .join(format!("test-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let p = root.to_str().unwrap();
        let flag = AtomicBool::new(false);
        let src = root.join("Sample.txt");
        let dst = root.join("Archive");
        change(p, "Archive", "mkdir").unwrap();
        fs::write(&src, b"Hello!").unwrap();
        // A download can keep an older modification date from the server.
        let old = std::time::UNIX_EPOCH + std::time::Duration::from_secs(946684800);
        fs::File::options()
            .write(true)
            .open(&src)
            .unwrap()
            .set_modified(old)
            .unwrap();
        let listing = list(p, "", true, &flag).unwrap();
        let sample = listing["rows"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r[0] == "Sample.txt")
            .unwrap();
        assert_eq!(sample[3], 946684800000_u64);
        assert!(sample[6].as_u64().unwrap() > sample[3].as_u64().unwrap());
        assert_eq!(preview(src.to_str().unwrap(), 0).unwrap()["text"], "Hello!");
        assert!(checked_name("../x").is_err());
        assert!(checked_name("AUX.txt").is_err());
        assert!(safe_target(p, dst.to_str().unwrap(), false).is_err());
        assert!(change(p, "Sample.txt", "touch").is_err());
        let duplicate = json!({"plan":[[src,"Copy.txt"],[src,"copy.txt"]]});
        assert!(bulk(&duplicate).is_err());
        let plan = json!({"plan":[[src,"Test 01.txt"]]});
        bulk(&plan).unwrap();
        let file = root.join("Test 01.txt");
        assert!(file.is_file());
        assert_eq!(folder_size(p, &flag).unwrap()["size"], 6);
        shell_op(0, &[file.to_str().unwrap()], dst.to_str().unwrap(), FO_COPY).unwrap();
        assert_eq!(fs::read(dst.join("Test 01.txt")).unwrap(), b"Hello!");
        assert_eq!(
            list(p, "test 01", true, &flag).unwrap()["rows"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        assert_eq!(folder_size(p, &flag).unwrap()["size"], 12);
        fs::remove_file(dst.join("Test 01.txt")).unwrap();
        fs::remove_file(file).unwrap();
        fs::remove_dir(dst).unwrap();
        fs::remove_dir(root).unwrap();
    }
    #[test]
    fn performance() {
        let root = std::env::current_dir()
            .unwrap()
            .join("target")
            .join(format!("perf-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let flag = AtomicBool::new(false);
        let file = |n| root.join(format!("Item {n:05}.txt"));
        for i in 0..3000 {
            fs::File::create_new(file(i)).unwrap();
        }
        for _ in 0..3 {
            let now = std::time::Instant::now();
            let data = list(root.to_str().unwrap(), "", true, &flag).unwrap();
            assert_eq!(data["rows"].as_array().unwrap().len(), 3000);
            let payload = data.to_string();
            println!(
                "3000 files, native directory listing + JSON: {:?}, {} bytes",
                now.elapsed(),
                payload.len()
            );
        }
        let mut index = Index::default();
        for b in 0..100 {
            let mut block = Block::default();
            block.dirs.push(root.clone());
            for n in 0..10000 {
                let name = if b == 99 && n == 9999 {
                    "item 01012.txt".to_string()
                } else {
                    format!("project-file-{b:02}-{n:05}.json")
                };
                block.names.push_str(&name);
                block.refs.push((block.names.len() as u32, 0));
            }
            index.blocks.push(std::sync::Arc::new(block));
        }
        *INDEX.lock().unwrap() = index;
        for _ in 0..3 {
            let now = std::time::Instant::now();
            let hits = search(&json!({"q":"item 01012"}), &flag).unwrap();
            println!(
                "1 million synthetic names, indexed query: {:?}",
                now.elapsed()
            );
            assert_eq!(hits["rows"].as_array().unwrap().len(), 1);
        }
        for i in 0..3000 {
            fs::remove_file(file(i)).unwrap();
        }
        fs::remove_dir(root).unwrap();
    }
}
