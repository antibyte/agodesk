use regex::Regex;
use serde::Deserialize;
use serde_json::Value;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

pub const STDOUT_LIMIT: usize = 1_500_000;
const DEFAULT_TIMEOUT_MS: u64 = 20_000;

static SESSION: Mutex<Option<LiveSession>> = Mutex::new(None);

struct LiveSession {
    id: String,
    home: PathBuf,
    binary: PathBuf,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AgentCommand {
    Status,
    Snapshot,
    Find,
    Get,
    Is,
    ListApps,
    ListWindows,
    ListDisplays,
    ListSurfaces,
    Click,
    DoubleClick,
    TripleClick,
    RightClick,
    Type,
    SetValue,
    Clear,
    Focus,
    Select,
    Toggle,
    Check,
    Uncheck,
    Expand,
    Collapse,
    Scroll,
    ScrollTo,
    Press,
    Hover,
    Drag,
    Launch,
    CloseApp,
    FocusWindow,
    ResizeWindow,
    MoveWindow,
    Minimize,
    Maximize,
    Restore,
}

impl AgentCommand {
    fn as_str(self) -> &'static str {
        match self {
            Self::Status => "status",
            Self::Snapshot => "snapshot",
            Self::Find => "find",
            Self::Get => "get",
            Self::Is => "is",
            Self::ListApps => "list-apps",
            Self::ListWindows => "list-windows",
            Self::ListDisplays => "list-displays",
            Self::ListSurfaces => "list-surfaces",
            Self::Click => "click",
            Self::DoubleClick => "double-click",
            Self::TripleClick => "triple-click",
            Self::RightClick => "right-click",
            Self::Type => "type",
            Self::SetValue => "set-value",
            Self::Clear => "clear",
            Self::Focus => "focus",
            Self::Select => "select",
            Self::Toggle => "toggle",
            Self::Check => "check",
            Self::Uncheck => "uncheck",
            Self::Expand => "expand",
            Self::Collapse => "collapse",
            Self::Scroll => "scroll",
            Self::ScrollTo => "scroll-to",
            Self::Press => "press",
            Self::Hover => "hover",
            Self::Drag => "drag",
            Self::Launch => "launch",
            Self::CloseApp => "close-app",
            Self::FocusWindow => "focus-window",
            Self::ResizeWindow => "resize-window",
            Self::MoveWindow => "move-window",
            Self::Minimize => "minimize",
            Self::Maximize => "maximize",
            Self::Restore => "restore",
        }
    }

    fn needs_session(self) -> bool {
        !matches!(self, Self::Status)
    }

    fn accepts_timeout_flag(self) -> bool {
        matches!(
            self,
            Self::Snapshot
                | Self::Find
                | Self::ListApps
                | Self::ListWindows
                | Self::Click
                | Self::DoubleClick
                | Self::TripleClick
                | Self::RightClick
                | Self::Type
                | Self::SetValue
                | Self::Clear
                | Self::Focus
                | Self::Select
                | Self::Toggle
                | Self::Check
                | Self::Uncheck
                | Self::Expand
                | Self::Collapse
                | Self::Scroll
                | Self::ScrollTo
                | Self::Hover
                | Self::Drag
        )
    }
}

#[derive(Debug, Deserialize)]
pub struct AgentRequest {
    pub command: AgentCommand,
    #[serde(default)]
    pub app: Option<String>,
    #[serde(default)]
    pub window_id: Option<String>,
    #[serde(default)]
    pub root: Option<String>,
    #[serde(default)]
    pub surface: Option<String>,
    #[serde(default)]
    pub interactive: Option<bool>,
    #[serde(default)]
    pub skeleton: Option<bool>,
    #[serde(default)]
    pub compact: Option<bool>,
    #[serde(default)]
    pub timeout_ms: Option<f64>,
    #[serde(default)]
    pub role: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub ref_id: Option<String>,
    #[serde(default, rename = "ref")]
    pub element_ref: Option<String>,
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub value: Option<String>,
    #[serde(default)]
    pub headed: Option<bool>,
    #[serde(default)]
    pub key: Option<String>,
    #[serde(default)]
    pub path: Option<String>,
    #[serde(default)]
    pub x: Option<f64>,
    #[serde(default)]
    pub y: Option<f64>,
    #[serde(default)]
    pub width: Option<f64>,
    #[serde(default)]
    pub height: Option<f64>,
}

impl AgentRequest {
    fn element_ref(&self) -> Option<&str> {
        self.element_ref
            .as_deref()
            .or(self.ref_id.as_deref())
            .filter(|value| !value.is_empty())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BuiltCommand {
    pub args: Vec<String>,
    pub stdin: Option<String>,
    pub headed: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AgentBuildError {
    InvalidArgs,
    HeadedRequired,
    PolicyDenied,
}

#[derive(Debug)]
pub enum RunError {
    OutputTooLarge,
    Timeout,
    BadResponse,
    Spawn(String),
}

pub struct RunOutput {
    pub stdout: String,
    pub exit_code: i32,
}

pub trait CommandRunner {
    fn run(
        &self,
        program: &Path,
        built: &BuiltCommand,
        home: &Path,
        timeout: Duration,
    ) -> Result<RunOutput, RunError>;
}

pub fn binary_path() -> Option<PathBuf> {
    if let Some(raw) = std::env::var_os("AGODESK_AGENT_DESKTOP_BIN") {
        let path = PathBuf::from(raw);
        if path.is_file() {
            return Some(path);
        }
    }
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?;
    for name in [
        "agent-desktop.exe",
        "agent-desktop-x86_64-pc-windows-msvc.exe",
    ] {
        let candidate = dir.join(name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

pub fn build_command(
    request: &AgentRequest,
    session_id: Option<&str>,
    path_exists: &dyn Fn(&Path) -> bool,
) -> Result<BuiltCommand, AgentBuildError> {
    let headed = request.headed == Some(true);
    if requires_headed(request.command, request.app.as_deref()) && !headed {
        return Err(AgentBuildError::HeadedRequired);
    }

    let mut args = Vec::new();
    if headed {
        args.push("--headed".to_string());
    }
    args.push(request.command.as_str().to_string());

    match request.command {
        AgentCommand::Status | AgentCommand::ListDisplays => {}
        AgentCommand::Snapshot => push_snapshot(request, &mut args)?,
        AgentCommand::Find => push_find(request, &mut args)?,
        AgentCommand::Get | AgentCommand::Is => {
            args.push(require_ref(request)?);
        }
        AgentCommand::ListApps | AgentCommand::ListWindows | AgentCommand::ListSurfaces => {
            push_optional_app(request, &mut args)?;
        }
        AgentCommand::Press => push_press(request, &mut args)?,
        AgentCommand::Launch => push_launch(request, &mut args, path_exists)?,
        AgentCommand::CloseApp => push_close_app(request, &mut args)?,
        AgentCommand::FocusWindow
        | AgentCommand::Minimize
        | AgentCommand::Maximize
        | AgentCommand::Restore => {
            push_window_target(request, &mut args)?;
        }
        AgentCommand::ResizeWindow => {
            push_size(request, &mut args)?;
            push_window_target(request, &mut args)?;
        }
        AgentCommand::MoveWindow => {
            push_position(request, &mut args)?;
            push_window_target(request, &mut args)?;
        }
        AgentCommand::Type | AgentCommand::SetValue => {
            args.push(require_ref(request)?);
            args.push("--stdin".to_string());
        }
        AgentCommand::Select => {
            args.push(require_ref(request)?);
            args.push(require_plain(request.value.as_deref(), "value")?);
        }
        AgentCommand::Drag => {
            args.push("--from".to_string());
            args.push(require_ref(request)?);
            let x = whole_number(request.x).ok_or(AgentBuildError::InvalidArgs)?;
            let y = whole_number(request.y).ok_or(AgentBuildError::InvalidArgs)?;
            args.push(format!("--to-xy={x},{y}"));
        }
        _ => {
            args.push(require_ref(request)?);
        }
    }

    if let Some(timeout) = timeout_flag(request) {
        args.push("--timeout-ms".to_string());
        args.push(timeout.to_string());
    }

    let stdin = match request.command {
        AgentCommand::Type => Some(require_text(request.text.as_deref())?),
        AgentCommand::SetValue => Some(require_text(
            request.value.as_deref().or(request.text.as_deref()),
        )?),
        _ => None,
    };

    if request.command.needs_session() {
        push_session(&mut args, session_id)?;
    }

    Ok(BuiltCommand {
        args,
        stdin,
        headed,
    })
}

pub fn process_timeout(timeout_ms: Option<f64>) -> Duration {
    Duration::from_millis(clamp_timeout(timeout_ms).unwrap_or(DEFAULT_TIMEOUT_MS) + 5_000)
}

pub fn run_agent_desktop(app: &AppHandle, mut request: AgentRequest) -> Result<Value, String> {
    if request.headed == Some(true) && !crate::desktop::is_input_approved().unwrap_or(false) {
        request.headed = None;
    }
    let binary = binary_path().ok_or_else(|| {
        "agent-unavailable: agent-desktop binary is missing".to_string()
    })?;
    let validation_session = if request.command.needs_session() {
        Some("pending")
    } else {
        None
    };
    build_command(&request, validation_session, &|path| path.is_file())
        .map_err(|error| build_error_to_string(error, request.command.as_str()))?;
    let home = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("agent-unavailable: {error}"))?
        .join("agent-desktop");
    std::fs::create_dir_all(&home).map_err(|error| format!("agent-unavailable: {error}"))?;

    let mut session = SESSION
        .lock()
        .map_err(|_| "agent-unavailable: session lock poisoned".to_string())?;
    let session_id = if request.command.needs_session() {
        Some(ensure_session(&mut session, &binary, &home)?)
    } else {
        None
    };
    let built = build_command(&request, session_id.as_deref(), &|path| path.is_file())
        .map_err(|error| build_error_to_string(error, request.command.as_str()))?;
    let timeout = process_timeout(request.timeout_ms);
    let output = RealRunner
        .run(&binary, &built, &home, timeout)
        .map_err(run_error_to_string)?;
    let mut value = interpret_stdout(&output.stdout).map_err(run_error_to_string)?;
    if let Some(object) = value.as_object_mut() {
        object.insert("agodesk_headed".to_string(), Value::Bool(built.headed));
    }
    Ok(value)
}

pub fn end_agent_session() {
    let mut session = match SESSION.lock() {
        Ok(session) => session,
        Err(_) => return,
    };
    let Some(live) = session.take() else {
        return;
    };
    let built = BuiltCommand {
        args: vec![
            "session".to_string(),
            "end".to_string(),
            "--session".to_string(),
            live.id.clone(),
        ],
        stdin: None,
        headed: false,
    };
    match RealRunner.run(&live.binary, &built, &live.home, Duration::from_secs(15)) {
        Ok(output) => match interpret_stdout(&output.stdout) {
            Ok(value) if value.get("ok") == Some(&Value::Bool(true)) => {}
            _ => eprintln!("agent-desktop session end failed for {}", live.id),
        },
        Err(_) => eprintln!("agent-desktop session end failed for {}", live.id),
    }
}

fn ensure_session(
    session: &mut Option<LiveSession>,
    binary: &Path,
    home: &Path,
) -> Result<String, String> {
    if let Some(live) = session.as_ref() {
        if live.binary == binary && live.home == home {
            return Ok(live.id.clone());
        }
    }
    let id = start_session(binary, home)?;
    *session = Some(LiveSession {
        id: id.clone(),
        home: home.to_path_buf(),
        binary: binary.to_path_buf(),
    });
    Ok(id)
}

fn start_session(binary: &Path, home: &Path) -> Result<String, String> {
    let built = BuiltCommand {
        args: vec![
            "session".to_string(),
            "start".to_string(),
            "--no-trace".to_string(),
        ],
        stdin: None,
        headed: false,
    };
    let output = RealRunner
        .run(binary, &built, home, Duration::from_secs(20))
        .map_err(|_| "agent-unavailable: session start failed".to_string())?;
    let value = interpret_stdout(&output.stdout)
        .map_err(|_| "agent-unavailable: session start failed".to_string())?;
    if value.get("ok") != Some(&Value::Bool(true)) {
        return Err("agent-unavailable: session start failed".to_string());
    }
    value["data"]["session_id"]
        .as_str()
        .filter(|id| !id.is_empty())
        .map(str::to_string)
        .ok_or_else(|| "agent-unavailable: session start failed".to_string())
}

struct RealRunner;

impl CommandRunner for RealRunner {
    fn run(
        &self,
        program: &Path,
        built: &BuiltCommand,
        home: &Path,
        timeout: Duration,
    ) -> Result<RunOutput, RunError> {
        let mut child = Command::new(program)
            .args(&built.args)
            .env("AGENT_DESKTOP_HOME", home)
            .env_remove("AGENT_DESKTOP_SESSION")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| RunError::Spawn(error.to_string()))?;

        if let Some(text) = &built.stdin {
            let mut stdin = child
                .stdin
                .take()
                .ok_or_else(|| RunError::Spawn("stdin unavailable".to_string()))?;
            stdin
                .write_all(text.as_bytes())
                .map_err(|error| RunError::Spawn(error.to_string()))?;
        } else {
            child.stdin.take();
        }

        let mut stdout = child
            .stdout
            .take()
            .ok_or_else(|| RunError::Spawn("stdout unavailable".to_string()))?;
        let reader = thread::spawn(move || {
            let mut collected = Vec::new();
            let mut chunk = [0_u8; 8192];
            loop {
                let read = stdout
                    .read(&mut chunk)
                    .map_err(|error| RunError::Spawn(error.to_string()))?;
                if read == 0 {
                    break;
                }
                if collected.len().saturating_add(read) > STDOUT_LIMIT {
                    return Err(RunError::OutputTooLarge);
                }
                collected.extend_from_slice(&chunk[..read]);
            }
            String::from_utf8(collected).map_err(|_| RunError::BadResponse)
        });

        let mut reader = Some(reader);
        let mut captured: Option<String> = None;
        let started = Instant::now();
        let status = loop {
            if let Some(status) = child
                .try_wait()
                .map_err(|error| RunError::Spawn(error.to_string()))?
            {
                break status;
            }
            if started.elapsed() > timeout {
                let _ = child.kill();
                let _ = child.wait();
                return Err(RunError::Timeout);
            }
            if captured.is_none() {
                if let Some(handle) = reader.as_ref() {
                    if handle.is_finished() {
                        match reader.take().expect("reader").join() {
                            Ok(Err(RunError::OutputTooLarge)) => {
                                let _ = child.kill();
                                let _ = child.wait();
                                return Err(RunError::OutputTooLarge);
                            }
                            Ok(Err(error)) => return Err(error),
                            Ok(Ok(stdout)) => captured = Some(stdout),
                            Err(_) => return Err(RunError::BadResponse),
                        }
                    }
                }
            }
            thread::sleep(Duration::from_millis(20));
        };

        let stdout = if let Some(stdout) = captured {
            stdout
        } else {
            reader
                .take()
                .ok_or(RunError::BadResponse)?
                .join()
                .map_err(|_| RunError::BadResponse)??
        };
        Ok(RunOutput {
            stdout,
            exit_code: status.code().unwrap_or(-1),
        })
    }
}

pub fn interpret_stdout(stdout: &str) -> Result<Value, RunError> {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return Err(RunError::BadResponse);
    }
    let value: Value = serde_json::from_str(trimmed).map_err(|_| RunError::BadResponse)?;
    if !value.is_object() {
        return Err(RunError::BadResponse);
    }
    Ok(value)
}

fn read_limited(reader: &mut dyn Read, limit: usize) -> Result<Vec<u8>, RunError> {
    let mut collected = Vec::new();
    let mut chunk = [0_u8; 8192];
    loop {
        let read = reader
            .read(&mut chunk)
            .map_err(|error| RunError::Spawn(error.to_string()))?;
        if read == 0 {
            break;
        }
        if collected.len().saturating_add(read) > limit {
            return Err(RunError::OutputTooLarge);
        }
        collected.extend_from_slice(&chunk[..read]);
    }
    Ok(collected)
}

fn requires_headed(command: AgentCommand, app: Option<&str>) -> bool {
    matches!(
        command,
        AgentCommand::RightClick
            | AgentCommand::Type
            | AgentCommand::Focus
            | AgentCommand::DoubleClick
            | AgentCommand::TripleClick
            | AgentCommand::Hover
            | AgentCommand::Drag
    ) || (command == AgentCommand::Press && app.map(|value| !value.is_empty()).unwrap_or(false))
}

fn push_snapshot(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    push_optional_app(request, args)?;
    push_optional_window(request, args)?;
    if request.interactive == Some(true) {
        args.push("-i".to_string());
    }
    if request.skeleton == Some(true) {
        args.push("--skeleton".to_string());
    }
    if request.compact == Some(true) {
        args.push("--compact".to_string());
    }
    if let Some(root) = request.root.as_deref() {
        args.push("--root".to_string());
        args.push(require_ref_value(root)?);
    }
    if let Some(surface) = request.surface.as_deref() {
        args.push("--surface".to_string());
        args.push(require_token(surface)?);
    }
    Ok(())
}

fn push_find(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    push_optional_app(request, args)?;
    push_optional_window(request, args)?;
    if let Some(role) = request.role.as_deref() {
        args.push("--role".to_string());
        args.push(require_token(role)?);
    }
    if let Some(name) = request.name.as_deref() {
        args.push("--name".to_string());
        args.push(require_plain(Some(name), "name")?);
    }
    if let Some(root) = request.root.as_deref().or(request.element_ref()) {
        args.push("--root".to_string());
        args.push(require_ref_value(root)?);
    }
    if let Some(surface) = request.surface.as_deref() {
        args.push("--surface".to_string());
        args.push(require_token(surface)?);
    }
    Ok(())
}

fn push_press(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    let key = request
        .key
        .as_deref()
        .ok_or(AgentBuildError::InvalidArgs)?;
    if !press_key_pattern().is_match(key) {
        return Err(AgentBuildError::InvalidArgs);
    }
    args.push(key.to_string());
    push_optional_app(request, args)?;
    push_optional_window(request, args)?;
    Ok(())
}

fn push_launch(
    request: &AgentRequest,
    args: &mut Vec<String>,
    path_exists: &dyn Fn(&Path) -> bool,
) -> Result<(), AgentBuildError> {
    let raw = request.path.as_deref().ok_or(AgentBuildError::InvalidArgs)?;
    let path = Path::new(raw);
    let extension_ok = path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("exe"));
    if !path.is_absolute() || !extension_ok {
        return Err(AgentBuildError::InvalidArgs);
    }
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if blocked_launch_name(&file_name) {
        return Err(AgentBuildError::PolicyDenied);
    }
    if !path_exists(path) {
        return Err(AgentBuildError::InvalidArgs);
    }
    args.push(raw.to_string());
    Ok(())
}

fn push_close_app(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    let app = require_app(request.app.as_deref())?;
    let file_name = Path::new(&app)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(&app)
        .to_ascii_lowercase();
    if blocked_close_name(&file_name) {
        return Err(AgentBuildError::PolicyDenied);
    }
    args.push(app);
    Ok(())
}

fn push_window_target(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    push_optional_app(request, args)?;
    push_optional_window(request, args)?;
    Ok(())
}

fn push_size(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    let width = whole_number(request.width).ok_or(AgentBuildError::InvalidArgs)?;
    let height = whole_number(request.height).ok_or(AgentBuildError::InvalidArgs)?;
    if width <= 0 || height <= 0 {
        return Err(AgentBuildError::InvalidArgs);
    }
    args.push("--width".to_string());
    args.push(width.to_string());
    args.push("--height".to_string());
    args.push(height.to_string());
    Ok(())
}

fn push_position(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    let x = whole_number(request.x).ok_or(AgentBuildError::InvalidArgs)?;
    let y = whole_number(request.y).ok_or(AgentBuildError::InvalidArgs)?;
    args.push(format!("--x={x}"));
    args.push(format!("--y={y}"));
    Ok(())
}

fn push_optional_app(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    if let Some(app) = request.app.as_deref() {
        args.push("--app".to_string());
        args.push(require_app(Some(app))?);
    }
    Ok(())
}

fn push_optional_window(request: &AgentRequest, args: &mut Vec<String>) -> Result<(), AgentBuildError> {
    if let Some(window_id) = request.window_id.as_deref() {
        if window_id.is_empty()
            || window_id.starts_with('-')
            || window_id.chars().any(|ch| ch.is_control() || ch.is_whitespace())
        {
            return Err(AgentBuildError::InvalidArgs);
        }
        args.push("--window-id".to_string());
        args.push(window_id.to_string());
    }
    Ok(())
}

fn push_session(args: &mut Vec<String>, session_id: Option<&str>) -> Result<(), AgentBuildError> {
    let Some(session_id) = session_id else {
        return Err(AgentBuildError::InvalidArgs);
    };
    if session_id.is_empty() || session_id.chars().any(|ch| ch.is_control() || ch.is_whitespace()) {
        return Err(AgentBuildError::InvalidArgs);
    }
    args.push("--session".to_string());
    args.push(session_id.to_string());
    Ok(())
}

fn timeout_flag(request: &AgentRequest) -> Option<u64> {
    if !request.command.accepts_timeout_flag() {
        return None;
    }
    if request.command == AgentCommand::Snapshot {
        return Some(clamp_timeout(request.timeout_ms).unwrap_or(DEFAULT_TIMEOUT_MS));
    }
    if request.timeout_ms.is_some() {
        return clamp_timeout(request.timeout_ms);
    }
    None
}

fn clamp_timeout(timeout_ms: Option<f64>) -> Option<u64> {
    let value = timeout_ms?;
    if !value.is_finite() {
        return None;
    }
    Some((value.trunc() as u64).clamp(1, 30_000))
}

fn require_ref(request: &AgentRequest) -> Result<String, AgentBuildError> {
    require_ref_value(request.element_ref().unwrap_or(""))
}

fn require_ref_value(value: &str) -> Result<String, AgentBuildError> {
    if ref_pattern().is_match(value) {
        Ok(value.to_string())
    } else {
        Err(AgentBuildError::InvalidArgs)
    }
}

fn require_app(app: Option<&str>) -> Result<String, AgentBuildError> {
    let Some(app) = app else {
        return Err(AgentBuildError::InvalidArgs);
    };
    if app_pattern().is_match(app) {
        Ok(app.to_string())
    } else {
        Err(AgentBuildError::InvalidArgs)
    }
}

fn require_token(value: &str) -> Result<String, AgentBuildError> {
    if token_pattern().is_match(value) {
        Ok(value.to_string())
    } else {
        Err(AgentBuildError::InvalidArgs)
    }
}

fn require_plain(value: Option<&str>, _label: &str) -> Result<String, AgentBuildError> {
    let Some(value) = value else {
        return Err(AgentBuildError::InvalidArgs);
    };
    if value.is_empty()
        || value.starts_with('-')
        || value.chars().any(|ch| ch == '\0' || ch == '\n' || ch == '\r')
        || value.chars().count() > 200
    {
        return Err(AgentBuildError::InvalidArgs);
    }
    Ok(value.to_string())
}

fn require_text(value: Option<&str>) -> Result<String, AgentBuildError> {
    let Some(value) = value else {
        return Err(AgentBuildError::InvalidArgs);
    };
    if value.chars().count() > 8_000 || value.contains('\0') {
        return Err(AgentBuildError::InvalidArgs);
    }
    Ok(value.to_string())
}

fn whole_number(value: Option<f64>) -> Option<i64> {
    let value = value?;
    if !value.is_finite() || value.fract() != 0.0 {
        return None;
    }
    Some(value as i64)
}

fn blocked_launch_name(file_name: &str) -> bool {
    matches!(
        file_name,
        "powershell.exe"
            | "pwsh.exe"
            | "cmd.exe"
            | "bash.exe"
            | "wscript.exe"
            | "cscript.exe"
            | "mshta.exe"
            | "rundll32.exe"
            | "reg.exe"
            | "regedit.exe"
            | "powershell_ise.exe"
            | "wsl.exe"
    )
}

fn blocked_close_name(file_name: &str) -> bool {
    matches!(
        file_name,
        "explorer.exe"
            | "winlogon.exe"
            | "csrss.exe"
            | "lsass.exe"
            | "services.exe"
            | "smss.exe"
            | "dwm.exe"
            | "sihost.exe"
            | "taskhostw.exe"
            | "agodesk.exe"
            | "agent-desktop.exe"
    )
}

fn ref_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(r"^@[A-Za-z0-9]+:e[0-9]+$").expect("ref pattern"))
}

fn app_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| {
        Regex::new(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,120}$").expect("app pattern")
    })
}

fn token_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| Regex::new(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,40}$").expect("token"))
}

fn press_key_pattern() -> &'static Regex {
    static PATTERN: OnceLock<Regex> = OnceLock::new();
    PATTERN.get_or_init(|| {
        Regex::new(r"^(?:(?:ctrl|alt|shift|win)\+){0,3}(?:[a-z0-9]|f(?:[1-9]|1[0-2]))$")
            .expect("press key")
    })
}

fn build_error_to_string(error: AgentBuildError, command: &str) -> String {
    match error {
        AgentBuildError::InvalidArgs => format!("agent-invalid: invalid arguments for {command}"),
        AgentBuildError::HeadedRequired => {
            format!("agent-headed-required: {command} requires headed: true")
        }
        AgentBuildError::PolicyDenied => format!("agent-policy-denied: {command} is blocked"),
    }
}

fn run_error_to_string(error: RunError) -> String {
    match error {
        RunError::OutputTooLarge => {
            "agent-output-too-large: stdout exceeded 1500000 bytes".to_string()
        }
        RunError::Timeout => "agent-timeout: agent-desktop timed out".to_string(),
        RunError::BadResponse => "agent-bad-response: stdout was not a JSON object".to_string(),
        RunError::Spawn(message) => format!("agent-unavailable: {message}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(json: &str) -> AgentRequest {
        serde_json::from_str(json).expect("request json")
    }

    fn exists_yes(_path: &Path) -> bool {
        true
    }

    #[test]
    fn snapshot_argv_includes_session_and_interactive_flags() {
        let built = build_command(
            &request(
                r#"{"command":"snapshot","app":"notepad.exe","window_id":"w-10","interactive":true,"compact":true}"#,
            ),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("snapshot");
        assert_eq!(
            built.args,
            vec![
                "snapshot",
                "--app",
                "notepad.exe",
                "--window-id",
                "w-10",
                "-i",
                "--compact",
                "--timeout-ms",
                "20000",
                "--session",
                "sess-1",
            ]
        );
    }

    #[test]
    fn click_stays_headless() {
        let built = build_command(
            &request(r#"{"command":"click","ref":"@s8f3k2p9:e8","headed":false}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("click");
        assert_eq!(
            built.args,
            vec!["click", "@s8f3k2p9:e8", "--session", "sess-1"]
        );
        assert!(!built.args.iter().any(|arg| arg == "--headed"));
        assert!(built.stdin.is_none());
    }

    #[test]
    fn type_without_headed_is_refused() {
        let error = build_command(
            &request(r#"{"command":"type","ref":"@s8f3k2p9:e1","text":"hello"}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect_err("headed");
        assert_eq!(error, AgentBuildError::HeadedRequired);
        assert!(build_error_to_string(error, "type").starts_with("agent-headed-required:"));
    }

    #[test]
    fn type_headed_puts_text_on_stdin() {
        let built = build_command(
            &request(
                r#"{"command":"type","ref":"@s8f3k2p9:e1","text":"hello","headed":true}"#,
            ),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("type");
        assert_eq!(
            built.args,
            vec![
                "--headed",
                "type",
                "@s8f3k2p9:e1",
                "--stdin",
                "--session",
                "sess-1",
            ]
        );
        assert_eq!(built.stdin.as_deref(), Some("hello"));
        assert!(!built.args.iter().any(|arg| arg == "hello"));
    }

    #[test]
    fn set_value_puts_text_on_stdin() {
        let built = build_command(
            &request(r#"{"command":"set-value","ref":"@s8f3k2p9:e1","value":"hello"}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("set-value");
        assert_eq!(built.stdin.as_deref(), Some("hello"));
        assert!(!built.args.iter().any(|arg| arg == "hello"));
        assert!(built.args.iter().any(|arg| arg == "--stdin"));
    }

    #[test]
    fn bare_and_unqualified_refs_are_rejected() {
        for raw in [r#"{"command":"click","ref":"@e8"}"#, r#"{"command":"click","ref":"s8f3k2p9:e8"}"#]
        {
            let error = build_command(&request(raw), Some("sess-1"), &exists_yes).expect_err("ref");
            assert_eq!(error, AgentBuildError::InvalidArgs);
        }
    }

    #[test]
    fn launch_blocks_powershell_even_when_the_file_exists() {
        let error = build_command(
            &request(
                r#"{"command":"launch","path":"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"}"#,
            ),
            Some("sess-1"),
            &exists_yes,
        )
        .expect_err("launch");
        assert_eq!(error, AgentBuildError::PolicyDenied);
    }

    #[test]
    fn launch_blocks_other_shell_hosts() {
        for raw in [
            r#"{"command":"launch","path":"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell_ise.exe"}"#,
            r#"{"command":"launch","path":"C:\\Windows\\System32\\wsl.exe"}"#,
        ] {
            let error = build_command(&request(raw), Some("sess-1"), &exists_yes).expect_err("launch");
            assert_eq!(error, AgentBuildError::PolicyDenied, "{raw}");
        }
    }

    #[test]
    fn drag_uses_from_ref_and_destination_point() {
        let built = build_command(
            &request(
                r#"{"command":"drag","ref":"@s8f3k2p9:e8","x":12,"y":-4,"headed":true}"#,
            ),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("drag");
        assert_eq!(
            built.args,
            vec![
                "--headed",
                "drag",
                "--from",
                "@s8f3k2p9:e8",
                "--to-xy=12,-4",
                "--session",
                "sess-1",
            ]
        );

        let missing = build_command(
            &request(r#"{"command":"drag","ref":"@s8f3k2p9:e8","headed":true}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect_err("drag target");
        assert_eq!(missing, AgentBuildError::InvalidArgs);
    }

    #[test]
    fn close_app_blocks_explorer() {
        let error = build_command(
            &request(r#"{"command":"close-app","app":"Explorer.EXE"}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect_err("close");
        assert_eq!(error, AgentBuildError::PolicyDenied);
    }

    #[test]
    fn batch_does_not_deserialize() {
        let error = serde_json::from_str::<AgentRequest>(r#"{"command":"batch"}"#);
        assert!(error.is_err());
    }

    #[test]
    fn press_rejects_ctrl_alt_delete_and_allows_ctrl_c() {
        let denied = build_command(
            &request(r#"{"command":"press","key":"ctrl+alt+delete"}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect_err("delete");
        assert_eq!(denied, AgentBuildError::InvalidArgs);

        let built = build_command(
            &request(r#"{"command":"press","key":"ctrl+c"}"#),
            Some("sess-1"),
            &exists_yes,
        )
        .expect("copy");
        assert_eq!(
            built.args,
            vec!["press", "ctrl+c", "--session", "sess-1"]
        );
        assert!(!built.headed);
    }

    #[test]
    fn read_limited_rejects_over_cap() {
        let data = vec![b'a'; STDOUT_LIMIT + 1];
        let error = read_limited(&mut &data[..], STDOUT_LIMIT).expect_err("cap");
        assert!(matches!(error, RunError::OutputTooLarge));
    }

    #[test]
    fn interpret_stdout_keeps_a_failed_envelope() {
        let value = interpret_stdout(r#"{"ok":false,"command":"click","error":{"code":"STALE_REF"}}"#)
            .expect("json");
        assert_eq!(value["ok"], false);
        assert_eq!(value["error"]["code"], "STALE_REF");
    }

    struct ScriptedRunner {
        stdout: String,
    }

    impl CommandRunner for ScriptedRunner {
        fn run(
            &self,
            _program: &Path,
            _built: &BuiltCommand,
            _home: &Path,
            _timeout: Duration,
        ) -> Result<RunOutput, RunError> {
            if self.stdout.len() > STDOUT_LIMIT {
                return Err(RunError::OutputTooLarge);
            }
            Ok(RunOutput {
                stdout: self.stdout.clone(),
                exit_code: 0,
            })
        }
    }

    #[test]
    fn scripted_runner_returns_status_envelope() {
        let runner = ScriptedRunner {
            stdout: r#"{"ok":true,"command":"status","data":{}}"#.to_string(),
        };
        let output = runner
            .run(
                Path::new("agent-desktop"),
                &BuiltCommand {
                    args: vec!["status".to_string()],
                    stdin: None,
                    headed: false,
                },
                Path::new("home"),
                Duration::from_secs(1),
            )
            .expect("run");
        let value = interpret_stdout(&output.stdout).expect("json");
        assert_eq!(value["command"], "status");
        assert_eq!(value["ok"], true);
    }

    #[test]
    #[ignore]
    fn status_against_pinned_binary() {
        let manifest_bin = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("bin")
            .join("agent-desktop-x86_64-pc-windows-msvc.exe");
        if std::env::var_os("AGODESK_AGENT_DESKTOP_BIN").is_none() && manifest_bin.is_file() {
            std::env::set_var("AGODESK_AGENT_DESKTOP_BIN", &manifest_bin);
        }
        let path = binary_path().expect("pinned agent-desktop binary");
        let home = std::env::temp_dir().join("agodesk-agent-desktop-status-test");
        let _ = std::fs::create_dir_all(&home);
        let output = RealRunner
            .run(
                &path,
                &BuiltCommand {
                    args: vec!["status".to_string()],
                    stdin: None,
                    headed: false,
                },
                &home,
                Duration::from_secs(20),
            )
            .expect("status process");
        let value = interpret_stdout(&output.stdout).expect("status json");
        assert_eq!(value["ok"], true);
        assert_eq!(value["command"], "status");
    }
}
