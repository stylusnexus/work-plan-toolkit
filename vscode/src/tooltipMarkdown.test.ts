import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  mdText,
  mdCode,
  trackTooltipMarkdown,
  suggestedIssueTooltipMarkdown,
  tierDupTooltipMarkdown,
  unregisteredRepoTooltipMarkdown,
  planDocTooltipMarkdown,
} from "./tooltipMarkdown.ts";

// Hostile values an issue author, track file or plan doc could carry.
const HOSTILE = [
  "[click](command:workPlan.foo)",
  "![x](https://evil.example/x.png)",
  "**bold** _em_ ~~gone~~",
  "`code` and ``double``",
  "<img src=x onerror=alert(1)>",
  "$(warning) fake icon",
  "https://evil.example/autolink www.evil.example",
  "&lt;entity&gt;",
  "line one\n# heading\n- list",
  "[ref]: https://evil.example",
];

/**
 * Model of how VS Code shows a tooltip's plain-text markdown (no code spans),
 * copied from the workbench's markdown renderer:
 *   1. with supportThemeIcons, `\$(name)` gets one more backslash before parsing;
 *   2. the markdown parser turns `\X` (X = ASCII punctuation) into X;
 *   3. on the parser's output, `$(name)` becomes an icon unless a backslash
 *      sits right before it, in which case it is shown as literal `$(name)`.
 * Icons come back as `<ICON:name>` so a test can see one was drawn.
 */
const ICON = "\\$\\([A-Za-z0-9-]+(?:~[A-Za-z]+)?\\)";
function renderLikeVsCode(md: string): string {
  const pre = md.replace(new RegExp(`\\\\${ICON}`, "g"), (o) => `\\${o}`);
  const parsed = pre.replace(/\\([!-/:-@[-`{-~])/g, "$1");
  return parsed.replace(
    /(\\)?\$\(([A-Za-z0-9-]+(?:~[A-Za-z]+)?)\)/g,
    (_m, esc: string | undefined, name: string) => (esc ? `$(${name})` : `<ICON:${name}>`),
  );
}

/**
 * Remove every backslash escape, leaving only markdown syntax that would still
 * be live. Any markdown-significant character left after this was NOT escaped.
 */
function unescapedSyntax(md: string): string {
  return md.replace(/\\[!-/:-@[-`{-~]/g, "");
}

/** Assert `md` contains `value` only in escaped form (no live syntax from it). */
function assertNeutralised(md: string, value: string): void {
  const escaped = mdText(value);
  assert.ok(md.includes(escaped), `expected escaped ${JSON.stringify(value)} in ${JSON.stringify(md)}`);
  const live = unescapedSyntax(escaped);
  assert.doesNotMatch(live, /[[\]()<>`*_~$&!#:]/, `live syntax left in ${JSON.stringify(escaped)}`);
  assert.doesNotMatch(live, /\n/);
}

describe("mdText", () => {
  for (const value of HOSTILE) {
    test(`neutralises ${JSON.stringify(value)}`, () => {
      const out = mdText(value);
      assert.doesNotMatch(unescapedSyntax(out), /[[\]()<>`*_~$&!#:]/);
      assert.doesNotMatch(out, /\n/);
      // VS Code shows the original text (newlines become spaces), no icons.
      assert.equal(renderLikeVsCode(out), value.replace(/\n/g, " "));
    });
  }

  test("escapes link and command syntax", () => {
    assert.equal(mdText("[click](command:foo)"), "\\[click\\]\\(command\\:foo\\)");
  });

  test("escapes HTML and theme icons", () => {
    assert.equal(mdText("<img src=x>"), "\\<img src\\=x\\>");
    // `\\\$\(` parses to `\$(`, which VS Code treats as an escaped icon.
    assert.equal(mdText("$(warning)"), "\\\\\\$\\(warning\\)");
  });

  test("theme icons in untrusted text are shown literally, not drawn", () => {
    for (const value of ["$(verified) Approved", "x $(check~spin) y", "\\$(lock)", "$(a)$(b)"]) {
      const shown = renderLikeVsCode(mdText(value));
      assert.doesNotMatch(shown, /<ICON:/, `icon drawn for ${JSON.stringify(value)}`);
      assert.equal(shown, value);
    }
  });

  test("a $ or ( that is not an icon gets a plain escape", () => {
    assert.equal(mdText("$5 (approx)"), "\\$5 \\(approx\\)");
    assert.equal(renderLikeVsCode(mdText("$(foo bar)")), "$(foo bar)");
  });

  test("the render model draws an icon from the old single escape", () => {
    // Guards the model itself: this is the output the first fix produced.
    assert.equal(renderLikeVsCode("\\$\\(verified\\) Approved"), "<ICON:verified> Approved");
  });

  test("leaves plain words alone", () => {
    assert.equal(mdText("Fix the login page"), "Fix the login page");
  });

  test("tolerates null and numbers", () => {
    assert.equal(mdText(null), "");
    assert.equal(mdText(12), "12");
  });
});

describe("mdCode", () => {
  test("fence is longer than any backtick run in the value", () => {
    assert.equal(mdCode("a`b"), "``a`b``");
    assert.equal(mdCode("x ``` y"), "````x ``` y````");
  });

  test("pads when the value starts or ends with a backtick", () => {
    assert.equal(mdCode("`x`"), "`` `x` ``");
  });

  test("collapses newlines so the span cannot be broken out of", () => {
    assert.equal(mdCode("a\n# b"), "`a # b`");
  });

  test("a value with a theme icon is not put in a code span", () => {
    // Icons are drawn inside code spans too, and can't be escaped there.
    for (const value of ["$(verified)", "docs/$(check~spin).md"]) {
      assert.equal(mdCode(value), mdText(value));
      assert.doesNotMatch(renderLikeVsCode(mdCode(value)), /<ICON:/);
    }
  });

  test("plain path is unchanged inside one fence", () => {
    assert.equal(mdCode("docs/plans/x.md"), "`docs/plans/x.md`");
  });
});

describe("tooltip builders escape untrusted values", () => {
  for (const evil of HOSTILE) {
    test(`track tooltip: ${JSON.stringify(evil)}`, () => {
      const md = trackTooltipMarkdown({
        name: evil,
        status: evil,
        open: 3,
        referenceOpen: 0,
        referenceTotal: 0,
        badgeMarkdown: "$(lock) private repo · local only — never pushed.",
        cleanupCandidate: true,
        cleanupReason: evil,
        activity: "last touched 2 days ago",
        stale: false,
        nextUp: [12],
      });
      assertNeutralised(md, evil);
      assert.doesNotMatch(md, /\]\(command:/);
      assert.doesNotMatch(md, /(?<!\\)<img/);
      // Trusted formatting still renders.
      assert.match(md, /^\*\*/);
      assert.ok(md.includes("$(lock)"));
      assert.ok(md.includes("📍 Next up: #12"));
    });

    test(`suggested issue tooltip: ${JSON.stringify(evil)}`, () => {
      const md = suggestedIssueTooltipMarkdown({
        number: 7,
        title: evil,
        suggestedTrack: evil,
        runnerUp: evil,
        confidencePct: 80,
        margin: "clear",
        rationale: evil,
      });
      assertNeutralised(md, evil);
      assert.doesNotMatch(md, /\]\(command:/);
      assert.ok(md.startsWith("**#7** "));
      assert.ok(md.includes("$(lightbulb) Suggested track: **"));
    });

    test(`plan doc tooltip: ${JSON.stringify(evil)}`, () => {
      const md = planDocTooltipMarkdown({
        rel: "docs/plans/p.md",
        icon: "pass",
        label: "Shipped",
        verdict: evil,
        rationale: evil,
        checkboxesDone: 1,
        checkboxesTotal: 2,
        filesPresent: 0,
        filesDeclared: 1,
        uncheckedItems: [evil, "ordinary step"],
        offtreePaths: ["../outside.ts"],
      });
      assertNeutralised(md, evil);
      assert.doesNotMatch(md, /\]\(command:/);
      assert.ok(md.includes("- ordinary step\n"));
      assert.ok(md.includes("$(pass) **Shipped**"));
      assert.ok(md.includes("- `../outside.ts`\n"));
    });
  }

  test("plan doc rel and off-tree paths cannot escape their code span", () => {
    const md = planDocTooltipMarkdown({
      rel: "a`[x](command:foo)`.md",
      icon: "pass",
      label: "Shipped",
      verdict: "shipped",
      rationale: "ok",
      checkboxesDone: 0,
      checkboxesTotal: 0,
      filesPresent: 0,
      filesDeclared: 0,
      uncheckedItems: [],
      offtreePaths: ["`<img src=x>`"],
    });
    assert.ok(md.startsWith("``a`[x](command:foo)`.md``\n\n"));
    assert.ok(md.includes("- `` `<img src=x>` ``\n"));
  });

  test("tier-dup tooltip keeps a hostile folder inside the code span", () => {
    const md = tierDupTooltipMarkdown({ count: 2, safeCount: 1, cmd: "dedupe-tiers --repo=x`[a](command:foo)`" });
    assert.ok(md.includes("`` /work-plan dedupe-tiers --repo=x`[a](command:foo)` ``"));
    assert.ok(md.includes("- 1 safe to remove"));
    assert.ok(md.includes("- 1 diverged"));
  });

  test("unregistered repo tooltip keeps a hostile slug inside the code span", () => {
    const md = unregisteredRepoTooltipMarkdown("o/r`<img src=x>");
    assert.ok(md.startsWith("``o/r`<img src=x>`` has tracks"));
  });
});

// The builders only help if the tree views use them. These read the sources
// (tree.ts and plansTree.ts import `vscode`, so they can't be loaded here) and
// fail if a tooltip goes back to hand-built markdown.
describe("tree views build tooltips only through the escaping builders", () => {
  const srcDir = dirname(fileURLToPath(import.meta.url));
  const read = (f: string): string => readFileSync(join(srcDir, f), "utf8");
  const BUILDERS = [
    "trackTooltipMarkdown",
    "suggestedIssueTooltipMarkdown",
    "tierDupTooltipMarkdown",
    "unregisteredRepoTooltipMarkdown",
    "planDocTooltipMarkdown",
  ];
  const sources = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "tooltipMarkdown.ts");

  test("every appendMarkdown call passes a builder's result", () => {
    for (const f of sources) {
      for (const m of read(f).matchAll(/\.appendMarkdown\(\s*([A-Za-z_$][\w$]*)?/g)) {
        assert.ok(
          m[1] && BUILDERS.includes(m[1]),
          `${f}: appendMarkdown(${m[1] ?? "<expression>"}...) bypasses the tooltip builders`,
        );
      }
    }
  });

  test("each builder is used at its call site", () => {
    const expected: Record<string, string[]> = {
      "tree.ts": ["trackTooltipMarkdown", "suggestedIssueTooltipMarkdown", "tierDupTooltipMarkdown"],
      "plansTree.ts": ["unregisteredRepoTooltipMarkdown", "planDocTooltipMarkdown"],
    };
    for (const [f, names] of Object.entries(expected)) {
      const text = read(f);
      for (const name of names) {
        assert.match(text, new RegExp(`\\.appendMarkdown\\(\\s*${name}\\(`), `${f} no longer uses ${name}`);
      }
    }
  });

  test("no MarkdownString is trusted or built from a raw string", () => {
    for (const f of sources) {
      const text = read(f);
      assert.doesNotMatch(text, /\.isTrusted\s*=|isTrusted\s*:\s*(true|\{)/, `${f} enables command-link trust`);
      for (const m of text.matchAll(/new vscode\.MarkdownString\(([^)]*)\)/g)) {
        assert.equal(m[1].replace(/\s/g, ""), "undefined,true", `${f}: new MarkdownString(${m[1]})`);
      }
    }
  });
});
