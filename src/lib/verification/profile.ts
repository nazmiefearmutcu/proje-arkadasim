import type { Prisma } from "@prisma/client";
import { profileSearchText, searchableProfileSelect } from "@/lib/profile-search";
import type { DecisionStatus, EducationProfile } from "./decision";
import type { VerificationName } from "./name-match";
import { wipeDocumentText } from "./wipe";

/** Her iki doğrulama yöntemi de kimlik adını yalnız ilgili karar uygulanırken kaydeder. */
export async function applyVerification(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    name: VerificationName;
    status: DecisionStatus;
    profile: EducationProfile | null;
    now: Date;
  },
): Promise<boolean> {
  const { userId, status, name, profile, now } = params;
  const data: Prisma.UserUpdateManyMutationInput = { verificationStatus: status };

  if (status !== "REJECTED") {
    data.firstName = name.firstName;
    data.lastName = name.lastName;
  }
  if (status === "APPROVED") {
    if (!profile) throw new Error("Onay için eğitim bilgileri gerekli.");
    // Belge okunurken kullanıcı tercih ettiği ismi değiştirmiş olabilir.
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: searchableProfileSelect,
    });
    Object.assign(data, profile, {
      verificationStatus: "VERIFIED",
      verifiedAt: now,
      searchText: profileSearchText({ ...user, ...profile }),
    });
  }

  // Eski bir sekme, doğrulanmış ya da inceleme bekleyen hesabın kimlik adını değiştiremez.
  const { count } = await tx.user.updateMany({
    where: { id: userId, verificationStatus: { in: ["UNVERIFIED", "REJECTED"] } },
    data,
  });
  if (count > 0 && status === "APPROVED") await wipeDocumentText(tx, userId);
  return count > 0;
}
