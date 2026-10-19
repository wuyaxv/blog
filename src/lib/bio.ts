export function renderBio(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(
      /\[([^\]]+)\]\((\S+?)\)/g,
      (_full: string, linkText: string, url: string) => {
        if (!isSafeUrl(url)) return _full;
        return `<a href="${url}" target="_blank" rel="noopener">${linkText}</a>`;
      },
    );
}

export function renderBioParagraph(text: string, className: string): string {
  return `<p class="${className}">${renderBio(text)}</p>`;
}

function isSafeUrl(url: string): boolean {
  // Allow https? and relative URLs; block dangerous protocols
  if (/^https?:\/\/\S+$/i.test(url)) return true;
  if (/^\/\S*$/.test(url)) return true;
  return false;
}
