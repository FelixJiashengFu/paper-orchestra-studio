//! Starts the programs the app runs so that stopping one also stops everything
//! it started.
//!
//! The pipeline starts agent CLIs (which start their own helpers) and TeX.
//! Killing only the Python process leaves those running: they go on using the
//! subscription or CPU, keep writing into the run folder, and hold the output
//! pipes open, so the run never reaches a final state. Each program therefore
//! leads its own process group (Windows: `taskkill /T` walks the tree), and
//! every live group is known here so quitting the app can end them all.

use std::collections::BTreeSet;
use std::io;
use std::process::ExitStatus;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Lines waiting to be handled. When it is full the program blocks on its
/// pipe instead of the app buffering without limit.
const LINE_QUEUE: usize = 1000;
/// How long to wait for more output once the program itself has exited. Only a
/// process it left behind can still hold the pipes then.
const DRAIN_IDLE: Duration = Duration::from_secs(2);
const TICK: Duration = Duration::from_millis(250);

static LIVE: Mutex<BTreeSet<u32>> = Mutex::new(BTreeSet::new());
static QUITTING: AtomicBool = AtomicBool::new(false);

/// A started program and everything it starts; forgotten on drop.
pub struct Tree {
    pid: u32,
}

/// Spawns `cmd` as the head of its own process group, without a console window.
pub fn spawn(cmd: &mut Command) -> io::Result<(Child, Tree)> {
    #[cfg(unix)]
    cmd.process_group(0);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let child = cmd.spawn()?;
    // Only a child that was already waited for has no id.
    let pid = child.id().unwrap_or_default();
    LIVE.lock().unwrap_or_else(|e| e.into_inner()).insert(pid);
    Ok((child, Tree { pid }))
}

impl Tree {
    pub fn pid(&self) -> u32 {
        self.pid
    }

    /// Kills the whole tree at once.
    pub async fn kill(&self) {
        signal(self.pid, "KILL").await;
    }
}

impl Drop for Tree {
    fn drop(&mut self) {
        LIVE.lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&self.pid);
    }
}

/// Asks the tree of `pid` to end and kills what is left after `grace`.
pub async fn stop(pid: u32, grace: Duration) {
    signal(pid, "TERM").await;
    // Windows has no polite variant: taskkill /F already ended the tree.
    if cfg!(unix) {
        tokio::time::sleep(grace).await;
        signal(pid, "KILL").await;
    }
}

async fn signal(pid: u32, name: &str) {
    if pid != 0 {
        let _ = Command::from(signal_command(pid, name)).output().await;
    }
}

fn signal_command(pid: u32, name: &str) -> std::process::Command {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let _ = name;
        let mut cmd = std::process::Command::new("taskkill");
        cmd.args(["/PID", &pid.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW);
        cmd
    }
    #[cfg(not(target_os = "windows"))]
    {
        // A negative id addresses the process group.
        let mut cmd = std::process::Command::new("/bin/kill");
        cmd.args([format!("-{name}"), "--".to_string(), format!("-{pid}")]);
        cmd
    }
}

/// Ends every program still running, for when the app quits: nothing would
/// read their output any more, and the next start marks their runs cancelled.
pub fn kill_all() {
    QUITTING.store(true, Ordering::SeqCst);
    kill_trees(std::mem::take(
        &mut *LIVE.lock().unwrap_or_else(|e| e.into_inner()),
    ));
}

/// True once the app is closing: a program that ends now did not fail.
pub fn quitting() -> bool {
    QUITTING.load(Ordering::SeqCst)
}

fn kill_trees(pids: BTreeSet<u32>) {
    for pid in pids.into_iter().filter(|pid| *pid != 0) {
        let _ = signal_command(pid, "KILL").output();
    }
}

pub enum Output {
    /// One line of stdout or stderr, without its line ending.
    Line(String),
    /// Sent four times a second.
    Tick,
}

/// Hands every output line of `child` to `handle` until the program has exited
/// and its output ended. Bytes that are not UTF-8 are replaced, never treated
/// as the end: closing the pipe would make the program's next write fail.
pub async fn follow(
    child: &mut Child,
    tree: &Tree,
    mut handle: impl FnMut(Output),
) -> io::Result<ExitStatus> {
    let (tx, mut rx) = mpsc::channel::<String>(LINE_QUEUE);
    if let Some(out) = child.stdout.take() {
        tokio::spawn(send_lines(out, tx.clone()));
    }
    if let Some(err) = child.stderr.take() {
        tokio::spawn(send_lines(err, tx.clone()));
    }
    drop(tx);

    let mut ticker = tokio::time::interval(TICK);
    let mut last_output = Instant::now();
    let mut exited = false;
    loop {
        tokio::select! {
            line = rx.recv() => match line {
                Some(line) => {
                    last_output = Instant::now();
                    handle(Output::Line(line));
                }
                None => break,
            },
            _ = child.wait(), if !exited => {
                exited = true;
                last_output = Instant::now();
            }
            _ = ticker.tick() => {
                handle(Output::Tick);
                if exited && rx.is_empty() && last_output.elapsed() > DRAIN_IDLE {
                    tree.kill().await;
                    break;
                }
            }
        }
    }
    child.wait().await
}

async fn send_lines(pipe: impl AsyncRead + Unpin, tx: mpsc::Sender<String>) {
    let mut reader = BufReader::new(pipe);
    while let Some(line) = next_line(&mut reader).await {
        if tx.send(line).await.is_err() {
            break;
        }
    }
}

/// The next line with invalid UTF-8 replaced; `None` at the end of the stream.
pub async fn next_line(reader: &mut (impl AsyncBufReadExt + Unpin)) -> Option<String> {
    let mut raw = Vec::new();
    match reader.read_until(b'\n', &mut raw).await {
        Ok(0) | Err(_) => None,
        Ok(_) => {
            let text = String::from_utf8_lossy(&raw);
            let text = text.strip_suffix('\n').unwrap_or(&text);
            Some(text.strip_suffix('\r').unwrap_or(text).to_string())
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::process::Stdio;

    fn shell(script: &str) -> Command {
        let mut cmd = Command::new("/bin/sh");
        cmd.args(["-c", script])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        cmd
    }

    fn alive(pid: &str) -> bool {
        std::process::Command::new("/bin/kill")
            .args(["-0", pid])
            .stderr(Stdio::null())
            .status()
            .unwrap()
            .success()
    }

    async fn gone(pid: &str) -> bool {
        for _ in 0..100 {
            if !alive(pid) {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        false
    }

    /// sh -> sh -> sleep, the shape of Python -> agent CLI -> its helper. The
    /// sleep inherits the output pipes.
    const NESTED: &str = "/bin/sh -c 'sleep 60 & echo $!; wait'; echo unreachable";

    #[tokio::test]
    async fn stopping_ends_grandchildren_and_the_output() {
        let (mut child, tree) = spawn(&mut shell(NESTED)).unwrap();
        let (pid, mut lines) = (tree.pid(), Vec::new());
        let status = tokio::time::timeout(
            Duration::from_secs(20),
            follow(&mut child, &tree, |output| {
                if let Output::Line(line) = output {
                    lines.push(line);
                    tokio::spawn(stop(pid, Duration::from_millis(200)));
                }
            }),
        )
        .await
        .expect("the run must finish once it is stopped")
        .unwrap();
        assert!(!status.success());
        assert_eq!(lines.len(), 1, "{lines:?}");
        assert!(gone(&lines[0]).await, "the grandchild is still running");
    }

    #[tokio::test]
    async fn a_program_that_ignores_term_is_killed() {
        let script = "trap '' TERM; echo ready; while :; do sleep 0.1; done";
        let (mut child, tree) = spawn(&mut shell(script)).unwrap();
        let pid = tree.pid();
        tokio::time::timeout(
            Duration::from_secs(20),
            follow(&mut child, &tree, |output| {
                if matches!(output, Output::Line(_)) {
                    tokio::spawn(stop(pid, Duration::from_millis(200)));
                }
            }),
        )
        .await
        .expect("SIGKILL must follow")
        .unwrap();
    }

    /// The program is done but something it left behind keeps the pipe open.
    #[tokio::test]
    async fn a_leftover_process_does_not_keep_the_run_going() {
        let (mut child, tree) = spawn(&mut shell("sleep 60 & echo $!")).unwrap();
        let mut lines = Vec::new();
        let status = tokio::time::timeout(
            Duration::from_secs(20),
            follow(&mut child, &tree, |output| {
                if let Output::Line(line) = output {
                    lines.push(line);
                }
            }),
        )
        .await
        .expect("the exit of the program itself ends the run")
        .unwrap();
        assert!(status.success());
        assert!(gone(&lines[0]).await, "the leftover is still running");
    }

    #[tokio::test]
    async fn output_that_is_not_utf8_does_not_end_the_program() {
        // 0xC8 0xD5 is GBK, what Windows tools print on a Chinese system.
        let script =
            "printf 'one\\r\\n\\310\\325\\n'; sleep 0.3; echo three; echo four >&2; printf last";
        let (mut child, tree) = spawn(&mut shell(script)).unwrap();
        let mut lines = Vec::new();
        let status = follow(&mut child, &tree, |output| {
            if let Output::Line(line) = output {
                lines.push(line);
            }
        })
        .await
        .unwrap();
        assert!(status.success(), "{status}");
        lines.sort();
        assert_eq!(lines, ["four", "last", "one", "three", "\u{fffd}\u{fffd}"]);
    }

    /// `kill_all` itself would end the programs of the tests running beside
    /// this one, so its two halves are checked: what it takes and what it does.
    #[tokio::test]
    async fn quitting_ends_running_programs_and_their_children() {
        let (mut child, tree) = spawn(&mut shell(NESTED)).unwrap();
        let pid = tree.pid();
        assert!(LIVE.lock().unwrap().contains(&pid));
        let mut first = BufReader::new(child.stdout.take().unwrap());
        let grandchild = next_line(&mut first).await.unwrap();
        assert!(alive(&grandchild));

        kill_trees(BTreeSet::from([pid]));
        assert!(gone(&grandchild).await, "the grandchild outlives the app");
        assert!(!child.wait().await.unwrap().success());
        drop(tree);
        assert!(!LIVE.lock().unwrap().contains(&pid));
    }
}
