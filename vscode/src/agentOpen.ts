/** Opens an agent app with text in its box, unsent; else copies the text. */

export type Agent = "claudeCli" | "claudeDesktop" | "codex";

export interface AgentOpenDeps {
  platform: string;
  /** vscode.env.remoteName: set when the extension host is not on the user's machine. */
  remoteName: string | undefined;
  /** Runs a program without a shell. Rejects when it fails. */
  run(command: string, args: string[]): PromiseLike<void>;
  copy(text: string): PromiseLike<void>;
}

interface LinkKind {
  label: string;
  platforms: string[];
  /** Longest text the app accepts. */
  max: number;
  url(text: string, path: string | undefined): string;
}

const query = (name: string, value: string | undefined): string =>
  value ? `&${name}=${encodeURIComponent(value)}` : "";

// None of these links sends the text. The user presses Enter.
export const AGENTS: Record<Agent, LinkKind> = {
  // https://code.claude.com/docs/en/deep-links
  claudeCli: {
    label: "Claude CLI",
    platforms: ["darwin", "win32", "linux"],
    max: 5000,
    url: (text, path) => `claude-cli://open?q=${encodeURIComponent(text)}${query("cwd", path)}`,
  },
  // https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link
  claudeDesktop: {
    label: "Claude Code",
    platforms: ["darwin", "win32", "linux"],
    max: 14000,
    url: (text, path) => `claude://code/new?q=${encodeURIComponent(text)}${query("folder", path)}`,
  },
  // https://learn.chatgpt.com/docs/reference/commands
  codex: {
    label: "Codex",
    platforms: ["darwin", "win32"],
    max: 14000,
    url: (text, path) => `codex://new?prompt=${encodeURIComponent(text)}${query("path", path)}`,
  },
};

const OPENERS: Record<string, string[]> = {
  darwin: ["open"],
  win32: ["rundll32", "url.dll,FileProtocolHandler"],
  linux: ["xdg-open"],
};

export async function openInAgent(
  agent: Agent,
  prompt: string,
  path: string | undefined,
  deps: AgentOpenDeps,
): Promise<"opened" | "clipboard"> {
  const kind = AGENTS[agent];
  const opener = OPENERS[deps.platform];
  if (opener && kind.platforms.includes(deps.platform) && !deps.remoteName) {
    // Not vscode.env.openExternal: it can re-encode "&", "#" and "%" in the text.
    const [command, ...args] = opener;
    try {
      // Drop half a pair: a cut through an emoji would make encodeURIComponent throw.
      const text = prompt.slice(0, kind.max).replace(/[\uD800-\uDBFF]$/, "");
      await deps.run(command, [...args, kind.url(text, path)]);
      return "opened";
    } catch {
      // fall through to the clipboard
    }
  }
  await deps.copy(prompt);
  return "clipboard";
}
