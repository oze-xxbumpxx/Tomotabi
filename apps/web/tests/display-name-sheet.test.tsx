import { QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DisplayNameSheet } from "@/features/auth";
import { ME_QUERY_KEY } from "@/features/auth/model/use-me";
import { createQueryClient } from "@/shared/api/query-client";

const USER_ID = "550e8400-e29b-41d4-a716-446655440000";

function meBody(displayName: string) {
  return {
    user: { id: USER_ID, displayName },
    sessionExpiresAt: "2026-12-20T00:00:00.000Z",
  };
}

function stubFetch(
  response: { status: number; body: unknown } | "reject",
): ReturnType<typeof vi.fn> {
  const fetchMock =
    response === "reject"
      ? vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
      : vi.fn().mockResolvedValue(
          new Response(JSON.stringify(response.body), {
            status: response.status,
            headers: { "content-type": "application/json" },
          }),
        );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderSheet(currentName = "ひなた") {
  const client = createQueryClient();
  client.setQueryData(ME_QUERY_KEY, meBody(currentName));
  const handlers = {
    onClose: vi.fn(),
    onSaved: vi.fn(),
    onSessionExpired: vi.fn(),
  };
  render(
    <QueryClientProvider client={client}>
      <DisplayNameSheet currentName={currentName} {...handlers} />
    </QueryClientProvider>,
  );
  const input = screen.getByLabelText("名前") as HTMLInputElement;
  const save = screen.getByRole("button", { name: "保存する" });
  return { client, handlers, input, save };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DisplayNameSheet", () => {
  it("opens with the current name", () => {
    const { input } = renderSheet();
    expect(input.value).toBe("ひなた");
  });

  it.each([
    ["空", "  ", "名前を入力してください"],
    ["21文字", "あ".repeat(21), "名前は20文字までにしてください"],
  ])("does not send a %s name", (_label, value, message) => {
    const fetchMock = stubFetch({ status: 200, body: meBody("x") });
    const { input, save } = renderSheet();

    fireEvent.change(input, { target: { value } });

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(save).toBeDisabled();
    fireEvent.submit(input.closest("form")!);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts emoji as one character each", () => {
    stubFetch({ status: 200, body: meBody("x") });
    const { input, save } = renderSheet();
    fireEvent.change(input, { target: { value: "🍣".repeat(20) } });
    expect(save).toBeEnabled();
  });

  it("saves the trimmed name and replaces the cached me", async () => {
    const fetchMock = stubFetch({ status: 200, body: meBody("ひなっち") });
    const { client, handlers, input, save } = renderSheet();

    fireEvent.change(input, { target: { value: " ひなっち " } });
    fireEvent.click(save);

    await waitFor(() => expect(handlers.onSaved).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/me");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      displayName: "ひなっち",
    });
    expect(client.getQueryData(ME_QUERY_KEY)).toEqual(meBody("ひなっち"));
  });

  it("closes without sending when the name did not change", () => {
    const fetchMock = stubFetch({ status: 200, body: meBody("ひなた") });
    const { handlers, save } = renderSheet();
    fireEvent.click(save);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(handlers.onClose).toHaveBeenCalled();
  });

  it("shows the partner rule and keeps the input on 422", async () => {
    stubFetch({
      status: 422,
      body: {
        code: "DISPLAY_NAME_SAME_AS_PARTNER",
        message: "x",
        requestId: "8a6e0804-2bd0-4672-b79d-d97027f9071a",
        retryable: false,
      },
    });
    const { handlers, input, save } = renderSheet();

    fireEvent.change(input, { target: { value: "あおい" } });
    fireEvent.click(save);

    expect(
      await screen.findByText("相手と同じ名前にはできません"),
    ).toBeInTheDocument();
    expect(input.value).toBe("あおい");
    expect(handlers.onSaved).not.toHaveBeenCalled();
  });

  it("keeps the input and lets the user retry after a network failure", async () => {
    stubFetch("reject");
    const { input, save } = renderSheet();

    fireEvent.change(input, { target: { value: "ひなっち" } });
    fireEvent.click(save);

    expect(
      await screen.findByText("保存できませんでした。もう一度お試しください。"),
    ).toBeInTheDocument();
    expect(input.value).toBe("ひなっち");
    expect(save).toBeEnabled();
  });

  it("hands a 401 to the caller", async () => {
    stubFetch({
      status: 401,
      body: {
        code: "UNAUTHENTICATED",
        message: "x",
        requestId: "8a6e0804-2bd0-4672-b79d-d97027f9071a",
        retryable: false,
      },
    });
    const { handlers, input, save } = renderSheet();
    fireEvent.change(input, { target: { value: "ひなっち" } });
    fireEvent.click(save);
    await waitFor(() => expect(handlers.onSessionExpired).toHaveBeenCalled());
  });
});
