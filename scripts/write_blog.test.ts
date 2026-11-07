import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Behavioural tests for scripts/write_blog.sh. Each case runs the real script
// against a throwaway BLOG_DIR so nothing touches the real content tree.

let blogDir: string;

beforeEach(() => {
  blogDir = mkdtempSync(join(tmpdir(), "write-blog-test-"));
});

afterEach(() => {
  rmSync(blogDir, { recursive: true, force: true });
});

function run(args: string, input = ""): { code: number; output: string } {
  try {
    const output = execSync(`bash scripts/write_blog.sh ${args}`, {
      cwd: process.cwd(),
      env: { ...process.env, BLOG_DIR: blogDir, SHARE_DIR: join(blogDir, "share") },
      input,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { code: 0, output };
  } catch (err: any) {
    return {
      code: err.status ?? 1,
      output: `${err.stdout ?? ""}${err.stderr ?? ""}`,
    };
  }
}

function post(name: string): string {
  return readFileSync(join(blogDir, name), "utf-8");
}

describe("write_blog.sh", () => {
  it("default: dated filename, date in frontmatter, asset dir + bib", () => {
    const r = run("--title Hello my-post");
    expect(r.code).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    const file = `${today}-my-post.md`;
    expect(existsSync(join(blogDir, file))).toBe(true);
    expect(post(file)).toContain(`date: ${today}`);
    expect(existsSync(join(blogDir, `${today}-my-post`, "references.bib"))).toBe(true);
  });

  it("--no-date: no filename prefix and no date field, dir still created", () => {
    const r = run("--title Notes --no-date my-notes");
    expect(r.code).toBe(0);
    const file = "my-notes.md";
    expect(existsSync(join(blogDir, file))).toBe(true);
    expect(post(file)).not.toContain("date:");
    expect(existsSync(join(blogDir, "my-notes", "references.bib"))).toBe(true);
  });

  it("--no-dir: only the .md file is written", () => {
    const r = run("--title Hello --no-dir my-post");
    expect(r.code).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    expect(existsSync(join(blogDir, `${today}-my-post.md`))).toBe(true);
    expect(existsSync(join(blogDir, `${today}-my-post`))).toBe(false);
    expect(r.output).toContain("--no-dir");
  });

  it("--no-date --no-dir: bare slug file, no date, no directory", () => {
    const r = run("--title Notes --no-date --no-dir my-notes");
    expect(r.code).toBe(0);
    expect(existsSync(join(blogDir, "my-notes.md"))).toBe(true);
    expect(post("my-notes.md")).not.toContain("date:");
    expect(existsSync(join(blogDir, "my-notes"))).toBe(false);
  });

  it("--no-date with English posts produces <slug>-en.md", () => {
    const r = run("--title Notes --no-date --lang en my-notes");
    expect(r.code).toBe(0);
    expect(existsSync(join(blogDir, "my-notes-en.md"))).toBe(true);
    expect(post("my-notes-en.md")).toContain("lang: en");
  });

  it("rejects --no-date combined with an explicit --date", () => {
    const r = run("--title X --date 2026-01-01 --no-date my-post");
    expect(r.code).toBe(1);
    expect(r.output).toContain("--no-date cannot be combined with --date");
  });

  it("--share creates the post and assets in share/ without share frontmatter", () => {
    const r = run("--title X --share --status publish my-post");
    expect(r.code).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    const file = `share/${today}-my-post.md`;
    expect(post(file)).toContain("status: publish");
    expect(post(file)).not.toContain("status: share");
    expect(existsSync(join(blogDir, "share", `${today}-my-post`, "references.bib"))).toBe(true);
  });

  it("rejects the removed share status with guidance to use --share", () => {
    const r = run("--title X --status share my-post");
    expect(r.code).toBe(1);
    expect(r.output).toContain("Use --share");
  });

  it("rejects an invalid status", () => {
    const r = run("--title X --status bogus my-post");
    expect(r.code).toBe(1);
    expect(r.output).toContain("invalid");
  });

  it("mirror of an undated post keeps it undated (and draft, flipped lang)", () => {
    expect(run("--title 笔记 --no-date my-notes").code).toBe(0);
    const r = run("--list", "1\ny\n");
    expect(r.code).toBe(0);
    expect(existsSync(join(blogDir, "my-notes-en.md"))).toBe(true);
    const mirror = post("my-notes-en.md");
    expect(mirror).toContain("lang: en");
    expect(mirror).toContain("status: draft");
    expect(mirror).not.toContain("date:");
  });

  it("--share --standalone writes standalone frontmatter in the share directory", () => {
    const r = run("--title X --share --standalone my-note");
    expect(r.code).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    const fm = post(`share/${today}-my-note.md`);
    expect(fm).toContain("status: draft");
    expect(fm).toContain("standalone: true");
  });

  it("omits the standalone field by default", () => {
    const r = run("--title X my-post");
    expect(r.code).toBe(0);
    const today = new Date().toISOString().slice(0, 10);
    expect(post(`${today}-my-post.md`)).not.toContain("standalone");
  });

  it("notes that standalone only applies with --share", () => {
    const r = run("--title X --standalone my-post");
    expect(r.code).toBe(0);
    expect(r.output).toContain("only takes effect with --share");
  });

  it("creates a share-post mirror in the same share directory", () => {
    expect(run("--title 笔记 --share --no-date my-notes").code).toBe(0);
    const r = run("--list", "1\ny\n");
    expect(r.code).toBe(0);
    expect(r.output).toContain("Mirror: share/my-notes-en.md");
    expect(existsSync(join(blogDir, "share", "my-notes-en.md"))).toBe(true);
    expect(post("share/my-notes-en.md")).toContain("status: draft");
    expect(existsSync(join(blogDir, "share", "my-notes-en", "references.bib"))).toBe(true);
  });

  it("recognizes an existing mirror across the public/share directory boundary", () => {
    expect(run("--title 笔记 --no-date my-notes").code).toBe(0);
    expect(run("--title Notes --lang en --share --no-date my-notes").code).toBe(0);
    const r = run("--list", "1\ny\n");
    expect(r.code).toBe(0);
    expect(r.output).toContain("Mirror already exists:");
    expect(r.output).toContain("share/my-notes-en.md");
  });
});
