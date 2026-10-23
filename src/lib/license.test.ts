import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import { resolveLicense, buildStatement, rehypeLicense } from "./license";

function render(markdown: string, frontmatter: Record<string, unknown>): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeLicense);
  const file = { data: { astro: { frontmatter } } };
  const tree = processor.runSync(processor.parse(markdown), file as any);
  return toHtml(tree as any);
}

describe("resolveLicense: Creative Commons suite", () => {
  it("resolves every CC 4.0 element combination", () => {
    const cases: Array<[string, string, string]> = [
      ["CC BY 4.0", "by", "Attribution"],
      ["CC BY-SA 4.0", "by-sa", "Attribution-ShareAlike"],
      ["CC BY-NC 4.0", "by-nc", "Attribution-NonCommercial"],
      ["CC BY-ND 4.0", "by-nd", "Attribution-NoDerivatives"],
      ["CC BY-NC-SA 4.0", "by-nc-sa", "Attribution-NonCommercial-ShareAlike"],
      ["CC BY-NC-ND 4.0", "by-nc-nd", "Attribution-NonCommercial-NoDerivatives"],
    ];
    for (const [input, slug, enElements] of cases) {
      const info = resolveLicense(input);
      expect(info, input).not.toBeNull();
      expect(info!.url).toBe(`https://creativecommons.org/licenses/${slug}/4.0/`);
      expect(info!.nameEn).toBe(`Creative Commons ${enElements} 4.0 International License`);
      expect(info!.nameZh).toContain("知识共享");
      expect(info!.nameZh).toContain("4.0 国际许可协议");
      expect(info!.urlZh).toContain("deed.zh-hans");
    }
  });

  it("accepts sloppy spacing/case and defaults to 4.0", () => {
    const info = resolveLicense("cc by nc sa");
    expect(info?.url).toBe("https://creativecommons.org/licenses/by-nc-sa/4.0/");
  });

  it("supports older versions with the right suffix", () => {
    const info = resolveLicense("CC BY-SA 3.0");
    expect(info?.nameEn).toBe("Creative Commons Attribution-ShareAlike 3.0 Unported License");
    expect(info?.nameZh).toBe("知识共享署名-相同方式共享 3.0 未本地化许可协议");
    expect(info?.url).toBe("https://creativecommons.org/licenses/by-sa/3.0/");
  });

  it("resolves CC0 as a public-domain dedication", () => {
    const info = resolveLicense("CC0 1.0");
    expect(info?.url).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
    expect(info?.nameZh).toContain("公共领域");
  });

  it("rejects invalid CC combinations", () => {
    expect(resolveLicense("CC NC 4.0")).toBeNull(); // NC requires BY
    expect(resolveLicense("CC BY-SA-NC 4.0")).toBeNull(); // wrong element order
    expect(resolveLicense("CC BY-XX 4.0")).toBeNull();
  });
});

describe("resolveLicense: mainstream licenses", () => {
  it("resolves SPDX ids and common aliases", () => {
    expect(resolveLicense("MIT")?.url).toBe("https://opensource.org/licenses/MIT");
    expect(resolveLicense("mit license")?.nameEn).toBe("MIT License");
    expect(resolveLicense("Apache-2.0")?.url).toBe("https://www.apache.org/licenses/LICENSE-2.0");
    expect(resolveLicense("GPL-3.0")?.nameEn).toBe("GNU General Public License v3.0");
    expect(resolveLicense("gplv2")?.nameEn).toBe("GNU General Public License v2.0");
    expect(resolveLicense("LGPL-3.0")?.nameZh).toContain("宽通用公共许可证");
    expect(resolveLicense("AGPL-3.0")?.nameEn).toContain("Affero");
    expect(resolveLicense("BSD-3-Clause")?.url).toContain("BSD-3-Clause");
    expect(resolveLicense("bsd")?.nameZh).toBe("BSD 三条款许可证");
    expect(resolveLicense("MPL-2.0")?.url).toContain("mozilla.org");
    expect(resolveLicense("EPL-2.0")?.url).toContain("eclipse.org");
    expect(resolveLicense("ISC")?.nameEn).toBe("ISC License");
    expect(resolveLicense("Unlicense")?.url).toBe("https://unlicense.org/");
  });

  it("returns null for unknown licenses", () => {
    expect(resolveLicense("SomeCustomLicense 9.9")).toBeNull();
    expect(resolveLicense("")).toBeNull();
  });
});

describe("buildStatement", () => {
  it("builds a Chinese statement for zh posts", () => {
    const s = buildStatement("CC BY-NC-SA 4.0", "zh");
    expect(s.before + s.name + s.after).toBe(
      "本文采用知识共享署名-非商业性使用-相同方式共享 4.0 国际许可协议进行许可。",
    );
    expect(s.url).toContain("deed.zh-hans");
  });

  it("builds an English statement for en posts", () => {
    const s = buildStatement("CC BY-NC-SA 4.0", "en");
    expect(s.before + s.name + s.after).toBe(
      "This work is licensed under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License.",
    );
    expect(s.url).toBe("https://creativecommons.org/licenses/by-nc-sa/4.0/");
  });

  it("pads Latin edges with spaces in Chinese sentences", () => {
    const s = buildStatement("MIT", "zh");
    expect(s.before + s.name + s.after).toBe("本文采用 MIT 许可证进行许可。");
  });

  it("falls back to unlinked plain text for unknown licenses", () => {
    const s = buildStatement("My Own License", "zh");
    expect(s.url).toBeNull();
    expect(s.before + s.name + s.after).toContain("My Own License");
  });
});

describe("rehypeLicense", () => {
  it("renders both language variants of the declaration", () => {
    const html = render("正文内容。", { license: "CC BY-NC-SA 4.0" });
    expect(html).toContain('class="post-license"');
    expect(html).toContain('class="license-zh"');
    expect(html).toContain('class="license-en"');
    expect(html).toContain("本文采用");
    expect(html).toContain("知识共享署名-非商业性使用-相同方式共享 4.0 国际许可协议");
    expect(html).toContain('href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans"');
    expect(html).toContain("This work is licensed under the");
    expect(html).toContain("Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License");
  });

  it("renders the official CC badges, linked to the license", () => {
    const html = render("内容。", { license: "CC BY-NC-SA 4.0" });
    for (const icon of ["cc", "by", "nc", "sa"]) {
      expect(html).toContain(`src="/assets/cc/${icon}.svg"`);
    }
    expect(html).toContain('class="license-icons"');
    // exactly 4 icons
    expect(html.match(/\/assets\/cc\//g)).toHaveLength(4);
  });

  it("renders CC0 badges (cc + zero)", () => {
    const html = render("内容。", { license: "CC0 1.0" });
    expect(html).toContain('src="/assets/cc/cc.svg"');
    expect(html).toContain('src="/assets/cc/zero.svg"');
    expect(html.match(/\/assets\/cc\//g)).toHaveLength(2);
  });

  it("renders no badges for non-CC licenses", () => {
    const html = render("Body text.", { license: "Apache-2.0" });
    expect(html).not.toContain("license-icons");
    expect(html).toContain('href="https://www.apache.org/licenses/LICENSE-2.0"');
    expect(html).toContain("Apache License 2.0");
    expect(html).toContain("Apache 许可证 2.0");
  });

  it("inserts the line before the references section", () => {
    const tree: any = {
      type: "root",
      children: [
        { type: "element", tagName: "p", properties: {}, children: [{ type: "text", value: "body" }] },
        { type: "element", tagName: "div", properties: { id: "refs" }, children: [] },
      ],
    };
    rehypeLicense()(tree, { data: { astro: { frontmatter: { license: "MIT", lang: "zh" } } } });
    expect(tree.children).toHaveLength(3);
    expect(tree.children[1].properties.className).toContain("post-license");
    expect(tree.children[2].properties.id).toBe("refs");
  });

  it("appends at the end when there is no references section", () => {
    const tree: any = {
      type: "root",
      children: [
        { type: "element", tagName: "p", properties: {}, children: [{ type: "text", value: "body" }] },
      ],
    };
    rehypeLicense()(tree, { data: { astro: { frontmatter: { license: "MIT" } } } });
    expect(tree.children).toHaveLength(2);
    expect(tree.children[1].properties.className).toContain("post-license");
  });

  it("renders unknown licenses as plain text without a link or badges", () => {
    const html = render("内容。", { license: "Custom License 1.0" });
    expect(html).toContain('class="post-license"');
    expect(html).toContain("Custom License 1.0");
    expect(html).not.toContain("license-icons");
    expect(html).not.toContain("<a");
  });

  it("does nothing without a license in frontmatter", () => {
    const html = render("内容。", {});
    expect(html).not.toContain("post-license");
  });
});
