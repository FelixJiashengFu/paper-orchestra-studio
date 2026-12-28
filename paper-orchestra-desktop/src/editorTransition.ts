/**
 * Switching source files must not replace a document edited while the next
 * file was being read. Keep the current editor and its autosave in that case.
 */
export async function readForSwitch<T>(
  flush: () => Promise<boolean>, read: () => Promise<T>, generation: () => number,
): Promise<{ status: "blocked" | "edited" } | { status: "ready"; file: T }> {
  if (!(await flush())) return { status: "blocked" };
  const before = generation();
  const file = await read();
  return generation() === before ? { status: "ready", file } : { status: "edited" };
}
