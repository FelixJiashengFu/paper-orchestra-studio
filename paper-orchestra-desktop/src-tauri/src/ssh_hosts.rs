use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};

use tokio::io::{AsyncRead, AsyncReadExt};
use tokio::process::Command;

use crate::diagnostics::mask_secrets;
use crate::env_config::expand_home;
use crate::models::{SshExecResult, SshGpuInfo, SshHost, SshTestResult};
use crate::process_tree;

const SSH_TEST_TIMEOUT: Duration = Duration::from_secs(20);
const SSH_EXEC_TIMEOUT: Duration = Duration::from_secs(120);
/// A checkpoint or dataset takes far longer than a command. A dead connection
/// is noticed much earlier (`ServerAlive*` below).
const SCP_TIMEOUT: Duration = Duration::from_secs(6 * 3600);
/// Per stream; the end of the output is kept.
const MAX_OUTPUT_BYTES: usize = 1024 * 1024;

pub fn validate_host_fields(alias: &str, host: &str, port: i64, username: &str) -> Result<(), String> {
    let bad_chars = |s: &str| s.chars().any(|c| c.is_control() || c.is_whitespace() || c == ';');
    if alias.trim().is_empty() {
        return Err("请填写主机别名。".to_string());
    }
    let h = host.trim();
    if h.is_empty() || bad_chars(h) || h.starts_with('-') {
        return Err("主机地址格式无效（不能包含空格或控制字符）。".to_string());
    }
    if !(1..=65535).contains(&port) {
        return Err("SSH 端口必须在 1 到 65535 之间。".to_string());
    }
    let u = username.trim();
    if u.is_empty() || bad_chars(u) || u.starts_with('-') {
        return Err("用户名格式无效。".to_string());
    }
    Ok(())
}

/// Where a pasted private key of this host is kept.
fn managed_key_path(app_data_dir: &Path, host_id: &str) -> Result<PathBuf, String> {
    let safe_id: String = host_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        .collect();
    if safe_id.is_empty() {
        return Err("无效的主机 ID。".to_string());
    }
    Ok(app_data_dir.join("ssh_keys").join(format!("{safe_id}.key")))
}

pub fn save_ssh_private_key(app_data_dir: &Path, host_id: &str, pem_content: &str) -> Result<PathBuf, String> {
    let cleaned = pem_content.trim();
    if cleaned.is_empty() {
        return Err("私钥内容不能为空。".to_string());
    }
    let path = managed_key_path(app_data_dir, host_id)?;
    let dir = path.parent().unwrap_or(app_data_dir);
    fs::create_dir_all(dir).map_err(|e| format!("创建 SSH 密钥目录失败：{e}"))?;
    // Created readable by the owner only: tightening the mode after writing
    // leaves a moment in which every local user can read the key.
    crate::env_config::atomic_write(&path, &format!("{cleaned}\n"))
        .map_err(|e| format!("保存私钥文件失败：{e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // Keys saved by earlier versions keep their mode when replaced.
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600))
            .map_err(|e| format!("设置私钥文件权限 (0600) 失败：{e}"))?;
    }
    Ok(path)
}

/// Removes the pasted key kept for a host. A key file the user pointed to is
/// not in this folder and is never touched.
pub fn delete_ssh_private_key(app_data_dir: &Path, host_id: &str) -> Result<(), String> {
    let path = managed_key_path(app_data_dir, host_id)?;
    match fs::remove_file(&path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("主机已删除，但保存的私钥没能删掉（{}）：{e}", path.display()))
        }
        _ => Ok(()),
    }
}

/// The key to log in with; `None` leaves the choice to ssh. The form suggests
/// "~/.ssh/id_ed25519", and no shell expands the "~" here.
fn identity_file(key_path: &str, home: Option<&Path>) -> Result<Option<String>, String> {
    let key = expand_home(key_path.trim(), home);
    if key.is_empty() {
        return Ok(None);
    }
    if !Path::new(&key).is_file() {
        return Err(format!("找不到 SSH 私钥文件：{key}"));
    }
    Ok(Some(key))
}

/// Options shared by ssh and scp, which only differ in the port flag.
fn connection_args(host: &SshHost, port_flag: &str, connect_timeout: u32) -> Result<(Vec<String>, String), String> {
    validate_host_fields(&host.alias, &host.host, host.port, &host.username)?;
    let mut args = vec![port_flag.to_string(), host.port.to_string()];
    for option in [
        "BatchMode=yes".to_string(),
        format!("ConnectTimeout={connect_timeout}"),
        "StrictHostKeyChecking=accept-new".to_string(),
        "ServerAliveInterval=15".to_string(),
        "ServerAliveCountMax=4".to_string(),
    ] {
        args.extend(["-o".to_string(), option]);
    }
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .filter(|h| !h.is_empty())
        .map(PathBuf::from);
    if let Some(key) = identity_file(&host.key_path, home.as_deref())? {
        args.extend(["-i".to_string(), key, "-o".to_string(), "IdentitiesOnly=yes".to_string()]);
    }
    Ok((args, format!("{}@{}", host.username.trim(), host.host.trim())))
}

pub fn parse_nvidia_smi_csv(raw: &str) -> Vec<SshGpuInfo> {
    let mut out = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "NO_GPU" || trimmed.starts_with("NVIDIA-SMI has failed") {
            continue;
        }
        let parts: Vec<&str> = trimmed.split(',').map(str::trim).collect();
        if parts.len() < 4 {
            continue;
        }
        let num = |s: &str| -> f64 {
            s.split_whitespace()
                .next()
                .and_then(|tok| tok.trim_end_matches('%').parse::<f64>().ok())
                .unwrap_or(0.0)
        };
        out.push(SshGpuInfo {
            name: parts[0].to_string(),
            utilization_pct: num(parts[1]),
            mem_used_mb: num(parts[2]),
            mem_total_mb: num(parts[3]),
        });
    }
    out
}

fn shell_quote_single(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\"'\"'"))
}

/// Quotes a remote folder but leaves a leading `~/` or `~name/` outside the
/// quotes, where the remote shell still expands it.
fn quote_remote_dir(dir: &str) -> String {
    match dir.split_once('/') {
        Some((home, rest))
            if home.strip_prefix('~').is_some_and(|name| {
                name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
            }) =>
        {
            format!("{home}/{}", shell_quote_single(rest))
        }
        _ => shell_quote_single(dir),
    }
}

/// Reads to the end, keeping the last `limit` bytes: `cat` on a training log
/// must not fill the memory and then the window.
async fn read_tail(stream: Option<impl AsyncRead + Unpin>, limit: usize) -> String {
    let Some(mut stream) = stream else {
        return String::new();
    };
    let mut kept = Vec::new();
    let mut dropped = 0;
    while matches!(stream.read_buf(&mut kept).await, Ok(n) if n > 0) {
        if kept.len() > 2 * limit {
            dropped += kept.len() - limit;
            kept.drain(..kept.len() - limit);
        }
    }
    if kept.len() > limit {
        dropped += kept.len() - limit;
        kept.drain(..kept.len() - limit);
    }
    let text = String::from_utf8_lossy(&kept);
    if dropped == 0 {
        text.into_owned()
    } else {
        format!("…（输出太长，前面 {dropped} 字节没有显示）\n{text}")
    }
}

async fn run_command_with_timeout(mut cmd: Command, timeout: Duration) -> Result<(bool, Option<i32>, String, String), String> {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    let (mut child, tree) = process_tree::spawn(&mut cmd)
        .map_err(|e| format!("无法启动 SSH/SCP 进程：{e}"))?;
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let all = async {
        tokio::join!(
            read_tail(stdout, MAX_OUTPUT_BYTES),
            read_tail(stderr, MAX_OUTPUT_BYTES),
            child.wait()
        )
    };
    let Ok((stdout, stderr, status)) = tokio::time::timeout(timeout, all).await else {
        tree.kill().await;
        let _ = child.kill().await;
        return Err(format!("SSH 操作超时（超过 {} 秒）。", timeout.as_secs()));
    };
    let status = status.map_err(|e| format!("等待 SSH 进程失败：{e}"))?;
    Ok((status.success(), status.code(), stdout, stderr))
}

pub async fn test_ssh_host(host: &SshHost, secrets: &[String]) -> SshTestResult {
    let (mut args, target) = match connection_args(host, "-p", 10) {
        Ok(v) => v,
        Err(e) => {
            return SshTestResult {
                ok: false,
                system_info: String::new(),
                gpus: Vec::new(),
                raw_output: String::new(),
                error: Some(e),
            }
        }
    };
    let probe = "uname -snrm && (nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader 2>/dev/null || echo NO_GPU)";
    args.push(target);
    args.push(probe.to_string());

    let mut cmd = Command::new("ssh");
    cmd.args(&args);
    match run_command_with_timeout(cmd, SSH_TEST_TIMEOUT).await {
        Ok((ok, _code, stdout, stderr)) => {
            let out_masked = mask_secrets(&stdout, secrets);
            let err_masked = mask_secrets(&stderr, secrets);
            if !ok {
                return SshTestResult {
                    ok: false,
                    system_info: String::new(),
                    gpus: Vec::new(),
                    raw_output: out_masked,
                    error: Some(if err_masked.trim().is_empty() {
                        "SSH 连接失败（请检查主机地址、端口与私钥权限）".to_string()
                    } else {
                        err_masked.trim().to_string()
                    }),
                };
            }
            let mut lines = out_masked.lines();
            let sys_info = lines.next().unwrap_or("").trim().to_string();
            let gpu_body: String = lines.collect::<Vec<_>>().join("\n");
            let gpus = parse_nvidia_smi_csv(&gpu_body);
            SshTestResult {
                ok: true,
                system_info: sys_info,
                gpus,
                raw_output: out_masked.trim().to_string(),
                error: None,
            }
        }
        Err(e) => SshTestResult {
            ok: false,
            system_info: String::new(),
            gpus: Vec::new(),
            raw_output: String::new(),
            error: Some(mask_secrets(&e, secrets)),
        },
    }
}

pub async fn exec_ssh_command(
    host: &SshHost,
    command: &str,
    work_dir: Option<&str>,
    secrets: &[String],
) -> Result<SshExecResult, String> {
    let trimmed = command.trim();
    if trimmed.is_empty() {
        return Err("请输入要在远程主机执行的命令。".to_string());
    }
    let (mut args, target) = connection_args(host, "-p", 10)?;
    let remote_cmd = match work_dir.map(str::trim).filter(|s| !s.is_empty() && *s != "~") {
        Some(dir) => format!("cd {} && {}", quote_remote_dir(dir), trimmed),
        None => trimmed.to_string(),
    };
    args.push(target);
    args.push(remote_cmd);

    let t0 = Instant::now();
    let mut cmd = Command::new("ssh");
    cmd.args(&args);
    let (ok, code, stdout, stderr) = run_command_with_timeout(cmd, SSH_EXEC_TIMEOUT).await?;
    Ok(SshExecResult {
        ok,
        exit_code: code,
        stdout: mask_secrets(&stdout, secrets),
        stderr: mask_secrets(&stderr, secrets),
        duration_ms: t0.elapsed().as_millis() as u64,
    })
}

pub async fn scp_transfer(
    host: &SshHost,
    direction: &str,
    local_path: &str,
    remote_path: &str,
) -> Result<String, String> {
    let local = local_path.trim();
    let remote = remote_path.trim();
    if local.is_empty() || remote.is_empty() {
        return Err("本地路径与远程路径均不能为空。".to_string());
    }
    if remote.chars().any(char::is_control) {
        return Err("远程路径包含非法字符。".to_string());
    }
    let (mut args, target) = connection_args(host, "-P", 15)?;
    args.push("-r".to_string());
    let spec = format!("{target}:{remote}");
    match direction {
        "upload" => {
            if !Path::new(local).exists() {
                return Err(format!("本地路径不存在：{local}"));
            }
            args.push(local.to_string());
            args.push(spec);
        }
        "download" => {
            args.push(spec);
            args.push(local.to_string());
        }
        _ => return Err(format!("不支持的传输方向：{direction}")),
    }

    let mut cmd = Command::new("scp");
    cmd.args(&args);
    let (ok, _code, _out, err) = run_command_with_timeout(cmd, SCP_TIMEOUT).await?;
    if !ok {
        return Err(if err.trim().is_empty() {
            "SCP 文件传输失败。".to_string()
        } else {
            format!("SCP 传输失败：{}", err.trim())
        });
    }
    Ok(if direction == "download" {
        format!("已拉取到本地：{local}")
    } else {
        format!("已上传到远程：{remote}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_nvidia_smi_csv_rows() {
        let raw = "NVIDIA RTX 4090, 52 %, 12450 MiB, 24564 MiB\nNVIDIA RTX 4090, 0 %, 12 MiB, 24564 MiB\n";
        let gpus = parse_nvidia_smi_csv(raw);
        assert_eq!(gpus.len(), 2);
        assert_eq!(gpus[0].name, "NVIDIA RTX 4090");
        assert_eq!(gpus[0].utilization_pct, 52.0);
        assert_eq!(gpus[0].mem_used_mb, 12450.0);
        assert_eq!(gpus[0].mem_total_mb, 24564.0);
        assert!(parse_nvidia_smi_csv("NO_GPU\n").is_empty());
    }

    #[test]
    fn validates_ssh_host_fields() {
        assert!(validate_host_fields("555", "region-1.autodl.pro", 31245, "root").is_ok());
        assert!(validate_host_fields("bad", "host with space", 22, "root").is_err());
        assert!(validate_host_fields("bad", "example.com", 70000, "root").is_err());
        assert!(validate_host_fields("bad", "example.com", 22, "-evil").is_err());
    }

    fn host(key_path: &str) -> SshHost {
        SshHost {
            id: "h".into(),
            alias: "gpu".into(),
            host: "example.com".into(),
            port: 2222,
            username: "root".into(),
            auth_type: "key_path".into(),
            key_path: key_path.into(),
            remote_work_dir: "~".into(),
            notes: String::new(),
            last_status: String::new(),
            last_gpu_info: String::new(),
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    #[test]
    fn a_key_path_under_the_home_folder_is_found() {
        let home = std::env::temp_dir().join(format!("po_ssh_id_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(home.join(".ssh")).unwrap();
        fs::write(home.join(".ssh/id_ed25519"), "key").unwrap();
        // What the form fills in for a new host.
        let key = identity_file("~/.ssh/id_ed25519", Some(&home)).unwrap().unwrap();
        assert_eq!(Path::new(&key), home.join(".ssh/id_ed25519"));
        assert_eq!(identity_file(&key, Some(&home)).unwrap(), Some(key));
        assert_eq!(identity_file("  ", Some(&home)).unwrap(), None);
        assert!(identity_file("~/.ssh/missing", Some(&home)).is_err());

        let (args, target) = connection_args(&host(""), "-P", 15).unwrap();
        assert_eq!(target, "root@example.com");
        assert_eq!(args[..2], ["-P", "2222"]);
        assert!(!args.contains(&"-i".to_string()));
        fs::remove_dir_all(&home).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn the_remote_folder_keeps_its_tilde_and_nothing_else_is_expanded() {
        let base = std::env::temp_dir().join(format!("po_ssh_home_{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(base.join("my $PWD project")).unwrap();
        let cd = |dir: &str| {
            let out = std::process::Command::new("/bin/sh")
                .args(["-c", &format!("cd {} && pwd -P", quote_remote_dir(dir))])
                .env("HOME", &base)
                .output()
                .unwrap();
            String::from_utf8(out.stdout).unwrap().trim_end().to_string()
        };
        let want = base.canonicalize().unwrap();
        assert_eq!(cd("~/my $PWD project"), want.join("my $PWD project").to_string_lossy());
        assert_eq!(cd("~/"), want.to_string_lossy());
        assert_eq!(cd(&base.join("my $PWD project").to_string_lossy()), want.join("my $PWD project").to_string_lossy());
        assert_eq!(quote_remote_dir("~$(id)/x"), "'~$(id)/x'");
        assert_eq!(quote_remote_dir("a'b"), "'a'\"'\"'b'");
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn pasted_keys_are_private_and_go_away_with_the_host() {
        let dir = std::env::temp_dir().join(format!("po_ssh_key_{}", uuid::Uuid::new_v4()));
        let path = save_ssh_private_key(&dir, "h-1", "  KEY ONE\n").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "KEY ONE\n");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = |p: &Path| fs::metadata(p).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode(&path), 0o600);
            fs::set_permissions(&path, fs::Permissions::from_mode(0o644)).unwrap();
            save_ssh_private_key(&dir, "h-1", "KEY TWO").unwrap();
            assert_eq!(mode(&path), 0o600);
        }
        let other = save_ssh_private_key(&dir, "h-2", "KEY").unwrap();
        delete_ssh_private_key(&dir, "h-1").unwrap();
        delete_ssh_private_key(&dir, "h-1").unwrap(); // no key kept: fine
        assert!(!path.exists() && other.exists());
        assert!(delete_ssh_private_key(&dir, "../..").is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[tokio::test]
    async fn only_the_end_of_a_long_output_is_kept() {
        let long: Vec<u8> = (0..5000).flat_map(|n| format!("line {n}\n").into_bytes()).collect();
        let text = read_tail(Some(&long[..]), 1000).await;
        assert!(text.ends_with("line 4998\nline 4999\n"));
        assert!(text.starts_with("…") && text.contains(&(long.len() - 1000).to_string()), "{text}");
        assert!(text.len() < 1100);
        assert_eq!(read_tail(Some(&b"short"[..]), 1000).await, "short");
        assert_eq!(read_tail(None::<&[u8]>, 1000).await, "");
    }
}
