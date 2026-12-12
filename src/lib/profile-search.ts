import type { Prisma } from "@prisma/client";
import { parseList } from "./json-fields";
import { toSearchText } from "./tr";

/** Doğrulama sırasında da yalnız herkese açık profil alanları aramaya girer. */
export const searchableProfileSelect = {
  preferredName: true,
  username: true,
  university: true,
  faculty: true,
  department: true,
  skillsJson: true,
  interestsJson: true,
  city: true,
} satisfies Prisma.UserSelect;

type Profile = Prisma.UserGetPayload<{ select: typeof searchableProfileSelect }>;

export function profileSearchText(profile: Pick<Profile, "preferredName" | "username"> & Partial<Profile>): string {
  return toSearchText(
    profile.preferredName,
    profile.username,
    profile.university,
    profile.faculty,
    profile.department,
    parseList(profile.skillsJson),
    parseList(profile.interestsJson),
    profile.city,
  );
}
