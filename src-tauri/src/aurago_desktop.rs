use crate::ws::origin::canonical_http_origin;
use sha2::{Digest, Sha256};
use tauri::{webview::NewWindowResponse, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use url::Url;

fn desktop_url(server_url: &str) -> Result<Url, String> {
    let origin = canonical_http_origin(server_url.trim())?;
    Url::parse(&format!("{origin}/desktop")).map_err(|error| error.to_string())
}

fn window_label(url: &Url) -> String {
    // Keep an open desktop alive when the chat switches to another server.
    let key = Sha256::digest(url.origin().ascii_serialization());
    format!("aurago-desktop-{}", hex::encode(&key[..12]))
}

fn allow_navigation(desktop: &Url, next: &Url) -> bool {
    next.scheme() == desktop.scheme() && next.origin() == desktop.origin()
}

// Creating a WebView2 window in a synchronous command can deadlock on Windows.
#[tauri::command(rename_all = "camelCase")]
pub async fn open_aurago_desktop(app: AppHandle, server_url: String) -> Result<(), String> {
    let url = desktop_url(&server_url)?;
    let label = window_label(&url);
    if let Some(window) = app.get_webview_window(&label) {
        window.unminimize().map_err(|error| error.to_string())?;
        window.show().map_err(|error| error.to_string())?;
        return window.set_focus().map_err(|error| error.to_string());
    }

    // /desktop forbids framing. Keep it in a top-level webview with no Agodesk
    // capabilities, independent of the always-on-top integration preview.
    let builder = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(url.clone()))
        .title(format!(
            "AuraGo Desktop — {}",
            url.origin().ascii_serialization()
        ))
        .min_inner_size(600.0, 400.0)
        .disable_drag_drop_handler()
        .on_navigation(move |next| allow_navigation(&url, next))
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .initialization_script(include_str!("aurago_desktop_fullscreen.js"));

    // Leave room for window decorations and the OS taskbar on scaled displays.
    let monitor = app
        .get_webview_window("main")
        .and_then(|main| main.current_monitor().ok().flatten());
    let builder = if let Some(monitor) = monitor {
        let area = monitor.work_area();
        let size = area.size.to_logical::<f64>(monitor.scale_factor());
        let start = area.position.to_logical::<f64>(monitor.scale_factor());
        let width = (size.width * 0.9).min(1440.0);
        let height = (size.height * 0.88).min(960.0);
        builder.inner_size(width, height).position(
            start.x + (size.width - width) / 2.0,
            start.y + (size.height - height) / 2.0,
        )
    } else {
        builder.inner_size(1024.0, 640.0).center()
    };

    // WebView2 shares browser flags within a profile. Use its normal certificate
    // checks even when another integration has opted into custom browser flags.
    #[cfg(windows)]
    let builder = builder.data_directory(
        app.path()
            .app_local_data_dir()
            .map_err(|error| error.to_string())?
            .join("AuraGoDesktop"),
    );

    builder.build().map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_uses_only_the_configured_origin() {
        for (server, expected) in [
            (
                "ws://localhost:8080/api/agodesk/ws?insecure_loopback=1",
                "http://localhost:8080/desktop",
            ),
            (
                "wss://user:pass@AuraGo.Example:443/ws?token=private#fragment",
                "https://aurago.example/desktop",
            ),
            ("wss://[::1]:8443/ws", "https://[::1]:8443/desktop"),
        ] {
            assert_eq!(desktop_url(server).unwrap().as_str(), expected);
        }
        for invalid in ["", "/desktop", "file:///test", "javascript:void(0)"] {
            assert!(desktop_url(invalid).is_err());
        }
    }

    #[test]
    fn login_stays_in_the_same_server_window() {
        let desktop = desktop_url("wss://example.org/ws").unwrap();
        let login = desktop.join("/auth/login?next=/desktop").unwrap();
        assert!(allow_navigation(&desktop, &login));
        assert_eq!(window_label(&desktop), window_label(&login));
        for other in [
            "https://other.example.org/desktop",
            "https://example.org:8443/desktop",
            "http://example.org/desktop",
            "tauri://localhost/",
        ] {
            let other = Url::parse(other).unwrap();
            assert!(!allow_navigation(&desktop, &other));
            assert_ne!(window_label(&desktop), window_label(&other));
        }
    }
}
