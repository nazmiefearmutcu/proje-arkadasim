import { beforeEach, expect, it } from "vitest";
import { createUser, resetDb } from "../../../tests/helpers/db";
import { loadProfile } from "./profile";

beforeEach(resetDb);

it("profil sahibine ve başka bir kullanıcıya yalnızca tercih edilen ismi döner", async () => {
  const person = await createUser({ preferredName: "Kumsal", firstName: "Ada", lastName: "Yalçın" });
  const other = await createUser();

  for (const viewer of [person, other]) {
    const result = await loadProfile(person.username, viewer);
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") continue;
    expect(result.person.preferredName).toBe("Kumsal");
    expect(result.person).not.toHaveProperty("firstName");
    expect(result.person).not.toHaveProperty("lastName");
  }
});
