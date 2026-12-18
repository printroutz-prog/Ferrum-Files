use super::*;

struct Fixture(PathBuf);
impl Fixture {
    fn new(id: &str) -> Self {
        let p = std::env::current_dir()
            .unwrap()
            .join("target")
            .join(format!("ferrum-{id}-{}", std::process::id()));
        fs::create_dir(&p).unwrap();
        Fixture(p)
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn request(v: V) -> Out {
    handle(0, &v, &AtomicBool::new(false))
}
#[test]
fn transfer_undo_and_conflicts() {
    let r = Fixture::new("transfer");
    // Exercise native progress callbacks while paused, then cancel and retry.
    let control = |op: &str| request(json!({"cmd":"control","op":op})).unwrap();
    let source = r.0.join("pause.bin");

    fs::write(&source, vec![42; 2 * 1024 * 1024]).unwrap();
    for op in ["cancel", "resume"] {
        control("pause");
        let held = std::thread::spawn(|| transfer::test_progress());
        std::thread::sleep(std::time::Duration::from_millis(110));
        assert!(!held.is_finished());
        control(op);
        assert_eq!(
            held.join().unwrap(),
            if op == "cancel" {
                PROGRESS_CANCEL
            } else {
                PROGRESS_CONTINUE
            }
        );
        transfer::test_reset();
    }
    let completed = request(json!({"cmd":"transfer","path":r.0,"files":[source]})).unwrap();
    assert_eq!(completed["error"], V::Null);
    assert_eq!(control("status")["done"], 2 * 1024 * 1024);
    assert_eq!(
        fs::metadata(r.0.join("pause (2).bin")).unwrap().len(),
        2097152
    );
    let from = r.0.join("hello.txt");
    let out = r.0.join("out");
    fs::create_dir(&out).unwrap();
    fs::write(&from, b"original").unwrap();
    fs::write(out.join("hello.txt"), b"protected").unwrap();
    let res = request(json!({"cmd":"transfer","path":out,"files":[from],"moving":true})).unwrap();
    assert!(res["error"].is_null(), "{res}");
    let moved = out.join("hello (2).txt");
    assert_eq!(fs::read(&moved).unwrap(), b"original");
    let undo = json!({"cmd":"undo","rows":res["done"]});
    fs::write(&from, b"new").unwrap();
    assert!(request(undo.clone()).is_err());
    fs::remove_file(&from).unwrap();
    assert!(request(undo).unwrap()["error"].is_null());
    assert_eq!(fs::read(&from).unwrap(), b"original");
    assert_eq!(fs::read(out.join("hello.txt")).unwrap(), b"protected");
    let copy = request(json!({"cmd":"transfer","path":r.0,"files":[out],"moving":false})).unwrap();
    assert!(copy["error"].is_null(), "{copy}");
    let dest = r.0.join("out (2)").join("hello.txt");
    assert_eq!(fs::read(&dest).unwrap(), b"protected");
    fs::write(&dest, b"external change").unwrap();
    assert!(
        request(json!({"cmd":"undo","rows":[[null,copy["done"][0][1],copy["done"][0][2]]]}))
            .is_err()
    );
    assert!(dest.exists());
    assert!(request(json!({"cmd":"transfer","path":out,"files":[out]})).is_err());
}
#[test]
fn zip_roundtrip_and_traversal() {
    use std::io::Write;
    let r = Fixture::new("zip");
    let src = r.0.join("folder");
    fs::create_dir(&src).unwrap();
    fs::write(src.join("hello.txt"), b"text").unwrap();
    let file =
        request(json!({"cmd":"zipCreate","path":r.0,"name":"test.zip","files":[src]})).unwrap();
    let rows = request(json!({"cmd":"zipBrowse","path":file})).unwrap();
    assert_eq!(rows[1][0], "folder/hello.txt");
    let extract = json!({"cmd":"zipExtract","path":file,"name":"unzipped"});
    request(extract.clone()).unwrap();
    assert!(request(extract).is_err());
    assert_eq!(
        fs::read(r.0.join("unzipped/folder/hello.txt")).unwrap(),
        b"text"
    );
    let bad = r.0.join("bad.zip");
    let mut zip = zip::ZipWriter::new(fs::File::create(&bad).unwrap());
    zip.start_file("../outside.txt", zip::write::SimpleFileOptions::default())
        .unwrap();
    zip.write_all(b"bad").unwrap();
    zip.finish().unwrap();
    assert!(request(json!({"cmd":"zipExtract","path":bad,"name":"unsafe"})).is_err());
    assert!(!r.0.join("outside.txt").exists());
}
#[test]
fn advanced_search_boundary() {
    let r = Fixture::new("search");
    let dir = r.0.join("nested");
    fs::create_dir(&dir).unwrap();
    fs::write(dir.join("Notes.TXT"), "x".repeat(65533) + "woRDs on disk").unwrap();
    fs::write(dir.join("other.csv"), "words on disk").unwrap();
    let mut q = json!({"cmd":"list","path":r.0,"filter":{"contains":"Words on disk","ext":".txt,md","min":65535,"from":1}});
    assert_eq!(request(q.clone()).unwrap()["rows"][0][0], "Notes.TXT");
    q["filter"]["max"] = json!(65535);
    assert_eq!(request(q.clone()).unwrap()["rows"], json!([]));
    q["filter"] = json!({"until":1});
    assert_eq!(request(q).unwrap()["rows"], json!([]));
}
#[test]
fn folder_notification() {
    let r = Fixture::new("watch");
    let path = r.0.clone();
    let flag = std::sync::Arc::new(AtomicBool::new(false));
    let cancel = flag.clone();
    let t = std::thread::spawn(move || workspace::watch(path.to_str().unwrap(), &cancel));
    for i in 0..15 {
        std::thread::sleep(std::time::Duration::from_millis(100));
        if t.is_finished() {
            break;
        }
        fs::write(r.0.join(i.to_string()), b"hi").unwrap()
    }
    flag.store(true, Ordering::Relaxed);
    assert_eq!(t.join().unwrap().unwrap(), true)
}
#[test]
fn recover_only_abandoned_drafts() {
    let config = config();
    let scratch = json!([{"path":null,"text":"unsaved document"}]);
    request(json!({"cmd":"drafts","docs":scratch})).unwrap();
    fs::write(config.join("draft-test.lock"), b"").unwrap();
    fs::write(config.join("draft-test.json"), scratch.to_string()).unwrap();
    let stale = request(json!({"cmd":"recover"})).unwrap();
    assert_eq!(stale.as_array().unwrap().len(), 1);
    assert_eq!(stale[0]["docs"], scratch);
    request(json!({"cmd":"drafts","docs":[],"consumed":["draft-test.json"]})).unwrap();
    assert_eq!(request(json!({"cmd":"recover"})).unwrap(), json!([]));
    assert!(
        fs::read_dir(config)
            .unwrap()
            .flatten()
            .all(|f| f.path().extension().unwrap() != "json")
    );
}
#[test]
#[ignore = "Requires a desktop shell. Reads only, no file names logged."]
fn recycle_namespace() {
    let summary = request(json!({"cmd":"binSummary"})).unwrap();
    assert!(summary["bytes"].is_u64() && summary["count"].is_u64());
    let listing = request(json!({"cmd":"bin"})).unwrap();
    assert!(listing.is_array());
    let rows = listing.as_array().unwrap();
    println!(
        "Recycle Bin totals {summary}, {} visible entries with {} sizes and {} timestamps",
        rows.len(),
        rows.iter().filter(|r| r["bytes"].is_number()).count(),
        rows.iter().filter(|r| r["deleted"].is_number()).count()
    );
    for r in listing.as_array().unwrap() {
        assert!(r["item"].is_string() && r["name"].is_string())
    }
}
#[test]
fn video_thumbnail_if_available() {
    if let Some(p) = std::env::var_os("FERRUM_TEST_VIDEO") {
        let result = request(json!({"cmd":"thumb","path":PathBuf::from(p)})).unwrap();
        assert!(
            result
                .as_str()
                .is_some_and(|s| s.starts_with("data:image/bmp;base64,Qk"))
        )
    }
}
#[test]
fn thumbnail_bitmap() {
    let p = std::env::current_dir().unwrap().join("src/mark.png");
    let result = request(json!({"cmd":"thumb","path":p})).unwrap();
    assert!(
        result
            .as_str()
            .is_some_and(|s| s.starts_with("data:image/bmp;base64,Qk"))
    );
}
