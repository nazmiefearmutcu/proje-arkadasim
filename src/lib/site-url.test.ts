import { afterEach, describe, expect, it, vi } from "vitest";
import { publicSiteUrl } from "./site-url";

describe("publicSiteUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("APP_URL'i sondaki eğik çizgiler olmadan döner", () => {
    vi.stubEnv("APP_URL", " https://probuddy.example/// ");
    expect(publicSiteUrl()).toBe("https://probuddy.example");
  });

  it("tanımsız, boş ya da geçersiz adreste null döner", () => {
    vi.stubEnv("APP_URL", "");
    expect(publicSiteUrl()).toBeNull();
    vi.stubEnv("APP_URL", "adres değil");
    expect(publicSiteUrl()).toBeNull();
    vi.stubEnv("APP_URL", "ftp://probuddy.example");
    expect(publicSiteUrl()).toBeNull();
  });
});
