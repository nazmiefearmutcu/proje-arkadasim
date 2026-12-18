import { beforeEach, describe, expect, it } from "vitest";
import { createUser, resetDb } from "../../../tests/helpers/db";
import { db } from "@/lib/db";
import { loadConnections, loadProfile } from "./profile";

beforeEach(resetDb);

it("profil sahibine ve başka bir kullanıcıya yalnızca tercih edilen ismi döner", async () => {
  const person = await createUser({
    preferredName: "Kumsal",
    firstName: "Ada",
    lastName: "Yalçın",
  });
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

describe("loadConnections", () => {
  it("başkasının takipçi ve takip listesini döner; görüntüleyenle engelli kişiyi çıkarır", async () => {
    const target = await createUser();
    const viewer = await createUser();
    const fan = await createUser();
    const blockedFan = await createUser();
    const followed = await createUser();
    await db.follow.createMany({
      data: [
        { followerId: fan.id, followingId: target.id },
        { followerId: blockedFan.id, followingId: target.id },
        { followerId: target.id, followingId: followed.id },
        { followerId: viewer.id, followingId: fan.id },
      ],
    });
    await db.block.create({
      data: { blockerId: viewer.id, blockedId: blockedFan.id },
    });

    const followers = await loadConnections(target.username, viewer, "takipciler");
    expect(followers.kind).toBe("ok");
    if (followers.kind !== "ok") return;
    expect(followers.isSelf).toBe(false);
    expect(followers.counts).toEqual({ followers: 2, following: 1 });
    expect(followers.entries.map((entry) => entry.person.id)).toEqual([fan.id]);
    expect(followers.entries[0].viewerFollows).toBe(true);

    const following = await loadConnections(target.username, viewer, "takip");
    expect(following.kind === "ok" && following.entries.map((entry) => entry.person.id)).toEqual([followed.id]);
  });

  it("doğrulanmamış ya da engel ilişkisi olan kişinin listesini göstermez", async () => {
    const viewer = await createUser();
    const unverified = await createUser({
      verificationStatus: "UNVERIFIED",
      verifiedAt: null,
    });
    const blocker = await createUser();
    await db.block.create({
      data: { blockerId: blocker.id, blockedId: viewer.id },
    });

    expect((await loadConnections(unverified.username, viewer, "takipciler")).kind).toBe("missing");
    expect((await loadConnections("olmayan-kullanici", viewer, "takip")).kind).toBe("missing");
    const blocked = await loadConnections(blocker.username, viewer, "takipciler");
    expect(blocked.kind).toBe("blocked");
  });
});
