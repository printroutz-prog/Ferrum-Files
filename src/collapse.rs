// Source pixels come from Ferrum's own WebView. The stream, encoded image
// and texture live only for the opening or closing transition.
use crate::Msg;
use base64::{Engine, engine::general_purpose::STANDARD};
use tao::event_loop::EventLoopProxy;
use webview2_com::{
    CapturePreviewCompletedHandler,
    Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG,
        COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
    },
};
use windows61::Win32::{
    System::Com::{IStream, STREAM_SEEK_END, STREAM_SEEK_SET},
    UI::Shell::SHCreateMemStream,
};
use wry::{WebView, WebViewExtWindows};

fn read_image(stream: &IStream) -> Option<Vec<u8>> {
    let mut size = 0;
    // SAFETY: the stream has finished writing. Its reported length is checked
    // before allocating and Read is limited to the size of that allocation.
    unsafe {
        stream.Seek(0, STREAM_SEEK_END, Some(&mut size)).ok()?;
        if !(1..=12_582_912).contains(&size) {
            return None;
        }
        stream.Seek(0, STREAM_SEEK_SET, None).ok()?;
        let mut data = vec![0u8; size as usize];
        let mut read = 0;
        stream
            .Read(data.as_mut_ptr().cast(), size as u32, Some(&mut read))
            .ok()
            .ok()?;
        (read as u64 == size).then_some(data)
    }
}

pub(super) fn capture(
    view: &WebView,
    proxy: EventLoopProxy<Msg>,
    id: u64,
    large: bool,
) -> Result<(), ()> {
    let stream = unsafe { SHCreateMemStream(None) }.ok_or(())?;
    let image = stream.clone();
    let (codec, mime) = if large {
        (COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG, "jpeg")
    } else {
        (COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG, "png")
    };
    let done = CapturePreviewCompletedHandler::create(Box::new(move |result| {
        let data = result.ok().and_then(|_| read_image(&image));
        let script = match data {
            Some(bytes) => format!(
                "receive({id},'data:image/{mime};base64,{}',null)",
                STANDARD.encode(bytes)
            ),
            None => format!("receive({id},null,null)"),
        };
        let _ = proxy.send_event(Msg::Reply(script));
        Ok(())
    }));
    // WebView2 retains the handler until completion. The cloned COM stream
    // stays on the app's UI thread until its callback runs.
    unsafe { view.webview().CapturePreview(codec, &stream, &done) }.map_err(|_| ())
}
