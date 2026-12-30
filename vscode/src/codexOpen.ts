/** Opens a new chat in the Codex desktop app with text in its box, unsent; else copies it. */

export interface CodexOpenDeps {
  platform: string;
  /** vscode.env.remoteName: set when the extension host is not on the user's machine. */
  remoteName: string | undefined;
  /** Runs a program without a shell. Rejects when it fails. */
  run(command: string, args: string[]): PromiseLike<void>;
  copy(text: string): PromiseLike<void>;
}

/** https://learn.chatgpt.com/docs/reference/commands — the link never sends the prompt. */
export function codexUrl(prompt: string, path: string | undefined): string {
  const workspace = path ? `&path=${encodeURIComponent(path)}` : "";
  return `codex://new?prompt=${encodeURIComponent(prompt)}${workspace}`;
}

export async function openInCodex(
  prompt: string,
  path: string | undefined,
  deps: CodexOpenDeps,
): Promise<"codex" | "clipboard"> {
  // Not vscode.env.openExternal: it can re-encode "&", "#" and "%" in the prompt.
  const opener =
    deps.platform === "darwin"
      ? { command: "open", args: [] as string[] }
      : deps.platform === "win32"
        ? { command: "rundll32", args: ["url.dll,FileProtocolHandler"] }
        : undefined;
  if (opener && !deps.remoteName) {
    try {
      await deps.run(opener.command, [...opener.args, codexUrl(prompt, path)]);
      return "codex";
    } catch {
      // fall through to the clipboard
    }
  }
  await deps.copy(prompt);
  return "clipboard";
}
