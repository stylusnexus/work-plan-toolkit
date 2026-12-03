import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pickText } from "./quickPickText.ts";
import { criticalPickItems } from "./webview/criticalPath.ts";
import { buildIssuePickItems } from "./issuePick.ts";

describe("pickText", () => {
  it("escapes theme icons, with or without a modifier", () => {
    assert.equal(pickText("a $(check) b"), "a \\$(check) b");
    assert.equal(pickText("$(sync~spin)x"), "\\$(sync~spin)x");
    assert.equal(pickText("$(a)$(b)"), "\\$(a)\\$(b)");
  });
  it("leaves ordinary text alone", () => {
    assert.equal(pickText("cost $(5 items) and $ (x)"), "cost $(5 items) and $ (x)");
    assert.equal(pickText(undefined), "");
  });
  it("escapes an icon that already has a backslash before it", () => {
    assert.equal(pickText("\\$(x)"), "\\\\$(x)");
  });
});

describe("pick items escape external text", () => {
  it("critical path picker", () => {
    const model: any = { issues: [{ number: 1, title: "$(error) boom", state: "open", trackName: "$(lock) t", id: "i1" }] };
    const [item] = criticalPickItems(model, { showClosed: true });
    assert.equal(item.label, "#1 \\$(error) boom");
    assert.equal(item.description, "\\$(lock) t");
  });
  it("issue picker", () => {
    const issues: any = [{ number: 2, title: "$(error) x", state: "open", milestone: "$(zap)" }];
    const [item] = buildIssuePickItems(issues);
    assert.equal(item.label, "#2  \\$(error) x");
    assert.equal(item.description, "open · \\$(zap)");
  });
});
