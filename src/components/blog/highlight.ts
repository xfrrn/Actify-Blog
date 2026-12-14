import {
  codeToHtml,
  bundledLanguages,
  type BundledLanguage,
} from "shiki/bundle/web";

export async function highlight(code: string, language: string) {
  const markup = await codeToHtml(code, {
    lang: Object.hasOwn(bundledLanguages, language)
      ? (language as BundledLanguage)
      : "text",
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });
  // Shiki escapes the source text. Only insert its generated code children,
  // keeping the existing pre, language, title and copy button in React.
  const start = markup.indexOf("<code>");
  const end = markup.lastIndexOf("</code>");
  return start >= 0 && end > start ? markup.slice(start + 6, end) : "";
}
