use super::*;
use windows_sys::Win32::Graphics::Gdi::*;
use windows61::{
    Win32::{
        Foundation::SIZE,
        System::{
            Com::*,
            Variant::{VARIANT, VT_DATE},
        },
        UI::Shell::{
            FolderItem2, IShellDispatch, IShellItemImageFactory, SHCreateItemFromParsingName,
            SIIGBF_THUMBNAILONLY, Shell,
        },
    },
    core::{Interface, PCWSTR},
};
struct Apartment;
impl Apartment {
    fn enter() -> Result<Self, String> {
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED)
                .ok()
                .map_err(|e| e.to_string())?
        }
        Ok(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() }
    }
}

pub(super) fn properties(hwnd: isize, p: &str) -> Out {
    let _apt = Apartment::enter()?;
    if unsafe { SHObjectProperties(hwnd as _, SHOP_FILEPATH as _, wide(p).as_ptr(), null()) } == 0 {
        return Err("Windows could not open Properties.".into());
    }
    Ok(V::Null)
}
// A null root queries the current user's bin across all drives, including folders.
fn bin_totals() -> Out {
    let mut info = SHQUERYRBINFO {
        cbSize: size_of::<SHQUERYRBINFO>() as _,
        ..Default::default()
    };
    let hr = unsafe { SHQueryRecycleBinW(null(), &mut info) };
    let (count, bytes) = (info.i64NumItems, info.i64Size);
    if hr < 0 || count < 0 || bytes < 0 {
        return Err("Windows could not read the Recycle Bin total.".into());
    }
    Ok(json!({"count":count,"bytes":bytes}))
}
pub(super) fn summary() -> Out {
    let _apt = Apartment::enter()?;
    bin_totals()
}
fn check_confirmation(v: &V, current: &V) -> Result<(), String> {
    if v["confirmed"] != true
        || current["count"].as_u64().unwrap_or(0) == 0
        || &v["summary"] != current
    {
        return Err("The Recycle Bin changed. Review its contents and try again.".into());
    }
    Ok(())
}
pub(super) fn empty_bin(hwnd: isize, v: &V) -> Out {
    let _apt = Apartment::enter()?;
    check_confirmation(v, &bin_totals()?)?;
    // Ferrum has already asked for explicit confirmation. Keep Windows progress UI.
    let hr = unsafe { SHEmptyRecycleBinW(hwnd as _, null(), SHERB_NOCONFIRMATION) };
    if hr < 0 {
        return Err(
            "Windows did not finish emptying the Recycle Bin. Review the remaining items.".into(),
        );
    }
    bin_totals()
}

#[cfg(test)]
#[test]
fn empty_guard_requires_confirmation_and_unchanged_totals() {
    let before = json!({"count":4,"bytes":12500});
    let ok = json!({"confirmed":true,"summary":before});
    assert!(check_confirmation(&ok, &before).is_ok());
    assert!(check_confirmation(&json!({"summary":before}), &before).is_err());
    assert!(check_confirmation(&ok, &json!({"count":5,"bytes":12500})).is_err());
    assert!(check_confirmation(&ok, &json!({"count":4,"bytes":999})).is_err());
    let empty = json!({"count":0,"bytes":0});
    assert!(check_confirmation(&json!({"confirmed":true,"summary":empty}), &empty).is_err());
}

pub(super) fn bin(v: &V) -> Out {
    let _apt = Apartment::enter()?;
    let op = v["op"].as_str().unwrap_or("list");
    // Resolve the item in the current user's virtual Recycle Bin on every action.
    let result = (|| -> windows61::core::Result<V> {
        unsafe {
            let shell: IShellDispatch = CoCreateInstance(&Shell, None, CLSCTX_ALL)?;
            let folder = shell.NameSpace(&VARIANT::from(10i32))?;
            let items = folder.Items()?;
            let mut rows = vec![];
            for i in 0..items.Count()? {
                let Ok(item) = items.Item(&VARIANT::from(i)) else {
                    continue;
                };
                let Ok(path) = item.Path() else { continue };
                let path = path.to_string();
                let name = item.Name()?.to_string();
                if op != "list" {
                    if !path.is_empty()
                        && v["item"] == path
                        && v["name"] == name
                        && matches!(op, "restore" | "delete")
                    {
                        item.InvokeVerb(&VARIANT::from(if op == "restore" {
                            "undelete"
                        } else {
                            "delete"
                        }))?;
                        return Ok(json!(true));
                    }
                    continue;
                }
                let variant = VARIANT::from(item.cast::<IDispatch>()?);
                let detail = |n| {
                    folder
                        .GetDetailsOf(&variant, n)
                        .unwrap_or_default()
                        .to_string()
                };
                let props = item.cast::<FolderItem2>().ok();
                let property = |key: &str| props.as_ref()?.ExtendedProperty(&key.into()).ok();
                let deleted = property("System.Recycle.DateDeleted")
                    .and_then(|v| {
                        // A Shell deletion date is an OLE DATE. Read its native numeric
                        // representation only when the VARIANT holds that type.
                        let value = &v.Anonymous.Anonymous;
                        if value.vt == VT_DATE {
                            Some(value.Anonymous.date)
                        } else {
                            f64::try_from(&v).ok()
                        }
                    })
                    .filter(|d| *d > 0.);
                let bytes = property("System.Size")
                    .filter(|v| !v.is_empty())
                    .and_then(|v| u64::try_from(&v).ok());
                let dir = item.IsFolder().is_ok_and(|b| b.0 != 0);
                rows.push(
                    json!({"name":name,"item":path,"origin":detail(1),"date":detail(2),
                    "size":detail(3),"dir":dir,"bytes":bytes,"deleted":deleted}),
                );
            }
            Ok(if op == "list" { json!(rows) } else { V::Null })
        }
    })();
    result.map_err(|e| e.to_string())
}
pub(super) fn native_bin(hwnd: isize) -> Out {
    let code = unsafe {
        ShellExecuteW(
            hwnd as _,
            null(),
            wide("shell:RecycleBinFolder").as_ptr(),
            null(),
            null(),
            1,
        )
    };
    if code as isize <= 32 {
        return Err("Windows could not open the Recycle Bin.".into());
    }
    Ok(V::Null)
}
struct Bitmap(HBITMAP);
impl Drop for Bitmap {
    fn drop(&mut self) {
        unsafe {
            DeleteObject(self.0);
        }
    }
}
pub(super) fn thumbnail(p: &str) -> Out {
    let m = fs::symlink_metadata(p).map_err(err)?;
    if m.is_dir() || m.file_attributes() & (0x1000 | 0x40000 | 0x400000) != 0 {
        return Ok(V::Null);
    }
    let _apt = Apartment::enter()?;
    unsafe {
        let file = wide(&p.replace('/', "\\"));
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(PCWSTR(file.as_ptr()), None).map_err(|e| e.to_string())?;
        let Ok(pic) = factory.GetImage(SIZE { cx: 144, cy: 144 }, SIIGBF_THUMBNAILONLY) else {
            return Ok(V::Null);
        };
        let bmp = Bitmap(pic.0);
        let mut b = BITMAP::default();
        if GetObjectW(
            bmp.0,
            size_of::<BITMAP>() as _,
            (&mut b as *mut BITMAP).cast(),
        ) == 0
        {
            return Ok(V::Null);
        }
        let (w, h) = (b.bmWidth, b.bmHeight);
        if !(1..=512).contains(&w) || !(1..=512).contains(&h) {
            return Ok(V::Null);
        }
        let len = (w * h * 4) as u32;
        let mut info = BITMAPINFO::default();
        info.bmiHeader = BITMAPINFOHEADER {
            biSize: 40,
            biWidth: w,
            biHeight: h,
            biPlanes: 1,
            biBitCount: 32,
            biSizeImage: len,
            ..Default::default()
        };
        let dc = CreateCompatibleDC(null_mut());
        if dc.is_null() {
            return Ok(V::Null);
        }
        let mut pixels = vec![0u8; len as usize];
        let lines = GetDIBits(
            dc,
            bmp.0,
            0,
            h as _,
            pixels.as_mut_ptr().cast(),
            &mut info,
            DIB_RGB_COLORS,
        );
        DeleteDC(dc);
        if lines != h {
            return Ok(V::Null);
        }
        let mut out = b"BM".to_vec();
        for n in [
            54 + len,
            0,
            54,
            40,
            w as u32,
            h as u32,
            0x200001,
            0,
            len,
            0,
            0,
            0,
            0,
        ] {
            out.extend(n.to_le_bytes())
        }
        out.extend(pixels);
        Ok(json!(format!(
            "data:image/bmp;base64,{}",
            STANDARD.encode(out)
        )))
    }
}
