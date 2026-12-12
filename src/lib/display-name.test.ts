import { describe, expect, it } from "vitest";
import { displayName } from "./display-name";
import { currentUserSelect } from "./auth/user-select";

describe("Profilde gösterilen isim", () => {
  const account = { username: "mavi", firstName: "Ayşe Nur", lastName: "Kılıç" };

  it("tek isim de olsa kişinin tercihini gösterir", () => {
    expect(displayName({ ...account, preferredName: " Deniz " })).toBe("Deniz");
  });

  it.each([null, "", "   "])("tercih yoksa yalnız kullanıcı adını gösterir (%s)", (preferredName) => {
    expect(displayName({ ...account, preferredName })).toBe("mavi");
  });

  it("oturum kullanıcısına kimlik adını taşımaz", () => {
    expect(currentUserSelect.preferredName).toBe(true);
    expect(currentUserSelect).not.toHaveProperty("firstName");
    expect(currentUserSelect).not.toHaveProperty("lastName");
  });
});
