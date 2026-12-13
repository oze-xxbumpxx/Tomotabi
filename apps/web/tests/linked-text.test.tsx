import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LinkedText, splitUrls, urlsIn } from "@/shared/ui/linked-text";

afterEach(() => {
  cleanup();
});

describe("splitUrls", () => {
  it("URLとそれ以外に分け、つなぐと元の文字列に戻る", () => {
    const text = "地図 https://maps.example.com/?q=kyoto&z=15 を見て";
    const parts = splitUrls(text);
    expect(parts).toEqual([
      { kind: "text", value: "地図 " },
      { kind: "url", value: "https://maps.example.com/?q=kyoto&z=15" },
      { kind: "text", value: " を見て" },
    ]);
    expect(parts.map((part) => part.value).join("")).toBe(text);
  });

  it("和文に続けて書いたURLは、和文の文字の手前で切る", () => {
    expect(splitUrls("予約はhttps://example.com/a。当日払い")).toEqual([
      { kind: "text", value: "予約は" },
      { kind: "url", value: "https://example.com/a" },
      { kind: "text", value: "。当日払い" },
    ]);
  });

  it("文の終わりの句読点と閉じ括弧はURLに含めない", () => {
    expect(urlsIn("(https://example.com/a), http://example.com/b.")).toEqual([
      "https://example.com/a",
      "http://example.com/b",
    ]);
  });

  it("URLの中に開き括弧があれば、閉じ括弧を残す", () => {
    expect(urlsIn("https://en.wikipedia.org/wiki/Kyoto_(disambiguation)")).toEqual([
      "https://en.wikipedia.org/wiki/Kyoto_(disambiguation)",
    ]);
    expect(urlsIn("(see https://x.example/(a)/b)")).toEqual([
      "https://x.example/(a)/b",
    ]);
  });

  it("http / https以外と、ホストの無い文字列はリンクにしない", () => {
    expect(urlsIn("javascript:alert(1) ftp://example.com https:// だけ")).toEqual([]);
  });

  it("同じURLは1つにまとめる", () => {
    expect(urlsIn("https://a.example https://a.example")).toEqual(["https://a.example"]);
  });
});

describe("LinkedText", () => {
  it("URLを別のタブで開くリンクにし、残りは文字のまま出す", () => {
    const { container } = render(
      <p>
        <LinkedText text="集合は https://example.com/meet です" />
      </p>,
    );
    const link = screen.getByRole("link", { name: "https://example.com/meet" });
    expect(link).toHaveAttribute("href", "https://example.com/meet");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(container.textContent).toBe("集合は https://example.com/meet です");
  });
});
