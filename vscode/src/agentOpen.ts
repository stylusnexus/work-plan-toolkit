/** Starts an agent with text in its box, unsent. */

export type Agent = "claudeDesktop" | "codex";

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
  // https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link
  claudeDesktop: {
    label: "Claude Code App",
    platforms: ["darwin", "win32", "linux"],
    max: 14000,
    url: (text, path) => `claude://code/new?q=${encodeURIComponent(text)}${query("folder", path)}`,
  },
  // https://learn.chatgpt.com/docs/reference/commands
  codex: {
    label: "Codex App",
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

/**
 * The Claude CLI runs in a VS Code terminal, not through its claude-cli:// link:
 * that link types a command into Terminal.app, which cuts it at 1,024 bytes.
 * `--prefill` is not a documented option, so an update could remove it.
 */
export function claudeCliArgs(prompt: string): string[] {
  return ["--prefill", prompt.slice(0, 14000).replace(/[\uD800-\uDBFF]$/, "")];
}

/**
 * A CLI's program file, or undefined. Pass the Windows names that are safe to
 * start: a .cmd shim re-reads its arguments as commands.
 */
export function findProgram(
  names: { posix: string; win: string[] },
  platform: string,
  pathVar: string,
  home: string,
  exists: (file: string) => boolean,
): string | undefined {
  const win = platform === "win32";
  const slash = win ? "\\" : "/";
  const dirs = [...pathVar.split(win ? ";" : ":"), `${home}${slash}.local${slash}bin`].filter((dir) => dir !== "");
  for (const dir of dirs) {
    const found = (win ? names.win : [names.posix]).map((name) => `${dir}${slash}${name}`).find(exists);
    if (found) return found;
  }
  return undefined;
}

// claude gets the text as an argument, so no .cmd shim. codex gets no argument.
export const CLAUDE_PROGRAM = { posix: "claude", win: ["claude.exe"] };
export const CODEX_PROGRAM = { posix: "codex", win: ["codex.exe", "codex.cmd"] };
