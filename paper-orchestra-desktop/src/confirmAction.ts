let asking = false;

/**
 * Asks before something that cannot be taken back. In the app
 * tauri-plugin-dialog replaces window.confirm with an async function: its bare
 * result is a Promise, which is always truthy, and the types still say boolean.
 * So every question goes through here and is awaited (a browser's own confirm
 * is synchronous, which awaiting does not change). A dialog that fails counts
 * as "no", and so does a second question while one is still open.
 */
export async function confirmAction(message: string): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    return (await window.confirm(message)) === true;
  } catch {
    return false;
  } finally {
    asking = false;
  }
}
