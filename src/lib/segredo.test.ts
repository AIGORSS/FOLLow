import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { autorizadoPorSegredo } from "./segredo";

const req = (auth?: string) => new Request("https://x/api", auth ? { headers: { authorization: auth } } : undefined);
afterEach(() => vi.unstubAllEnvs());

describe("autorizadoPorSegredo", () => {
  it("aceita só o segredo exato", () => {
    vi.stubEnv("CRON_SECRET", "segredo-bem-comprido-123");
    expect(autorizadoPorSegredo(req("Bearer segredo-bem-comprido-123"))).toBe(true);
    expect(autorizadoPorSegredo(req("Bearer segredo-bem-comprido-12"))).toBe(false);
    expect(autorizadoPorSegredo(req())).toBe(false);
  });
  it("recusa tudo sem segredo configurado ou com segredo curto", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(autorizadoPorSegredo(req("Bearer "))).toBe(false);
    vi.stubEnv("CRON_SECRET", "curto");
    expect(autorizadoPorSegredo(req("Bearer curto"))).toBe(false);
  });
});
