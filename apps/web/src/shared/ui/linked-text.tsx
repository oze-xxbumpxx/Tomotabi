import type { ReactNode } from "react";

export type TextPart =
  | { kind: "text"; value: string }
  | { kind: "url"; value: string };

// 日本語の文に続けて書かれたURL（「詳細はhttps://example.comです」）でも、
// 和文の文字で区切れるよう、URLの文字はASCIIに限る。
const URL_PATTERN = /https?:\/\/[!-~]+/g;
// 文の終わりの句読点や閉じ括弧はURLの一部ではないことが多い。
const TRAILING = /[.,;:!?'")\]]+$/;

function trimTrailing(url: string): string {
  const match = TRAILING.exec(url);
  if (match === null) {
    return url;
  }
  let cut = url.length - match[0].length;
  // Wikipediaの「…_(曖昧さ回避)」のように、URLの中の開き括弧と対になる閉じ括弧は残す。
  const count = (value: string, char: string): number =>
    value.split(char).length - 1;
  while (
    url[cut] === ")" &&
    count(url.slice(0, cut), "(") > count(url.slice(0, cut), ")")
  ) {
    cut += 1;
  }
  return url.slice(0, cut);
}

/**
 * 文字列を、http / httpsのURLとそれ以外に分ける。
 * 分けた部分をつなぐと元の文字列に戻る。`<`・`>`・`"`はURLに含めない。
 */
export function splitUrls(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0].split(/[<>"]/)[0] ?? "";
    const url = trimTrailing(raw);
    if (!/^https?:\/\/[^/]/.test(url)) {
      continue;
    }
    const start = match.index;
    if (start > last) {
      parts.push({ kind: "text", value: text.slice(last, start) });
    }
    parts.push({ kind: "url", value: url });
    last = start + url.length;
  }
  if (last < text.length) {
    parts.push({ kind: "text", value: text.slice(last) });
  }
  return parts;
}

/** 文字列の中のURLだけを、重複なく出てきた順に返す。 */
export function urlsIn(text: string): string[] {
  const urls = splitUrls(text)
    .filter((part) => part.kind === "url")
    .map((part) => part.value);
  return [...new Set(urls)];
}

type ExternalLinkProps = {
  href: string;
};

/** アプリの画面を残したまま、別のタブで開く外部へのリンク。 */
export function ExternalLink({ href }: ExternalLinkProps) {
  return (
    <a
      className="linked-text-url"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {href}
    </a>
  );
}

type LinkedTextProps = {
  text: string;
};

/** 文字列を表示し、中のURLを押せるリンクにする。改行などの表示は親の要素に任せる。 */
export function LinkedText({ text }: LinkedTextProps) {
  const nodes: ReactNode[] = splitUrls(text).map((part, index) =>
    part.kind === "url" ? (
      <ExternalLink key={index} href={part.value} />
    ) : (
      part.value
    ),
  );
  return <>{nodes}</>;
}
