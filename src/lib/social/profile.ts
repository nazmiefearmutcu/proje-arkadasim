import type { CurrentUser } from "@/lib/auth/user-select";
import { db } from "@/lib/db";
import {
  personSummarySelect,
  projectCardInclude,
  toPersonSummary,
  toProjectCardData,
  type PersonSummary,
  type ProjectCardData,
} from "@/lib/dto";
import { parseList } from "@/lib/json-fields";
import { getViewerOpenProjectsForInvite, type OpenProjectForInvite } from "@/lib/projects/queries";
import {
  getFollowCounts,
  getFollowState,
  listFollowers,
  listFollowing,
  type FollowCounts,
  type FollowListEntry,
  type FollowState,
} from "./follow-queries";

// Profil sayfası verisi. Sayfa yalnız bu sonucu çizer.

const PROJECT_LIMIT = 50;

export interface ProfilePerson {
  id: string;
  username: string;
  preferredName: string | null;
  avatarPath: string | null;
  bio: string | null;
  city: string | null;
  university: string | null;
  faculty: string | null;
  department: string | null;
  disciplineGroup: string | null;
  academicStatus: string | null;
  degreeLevel: string | null;
  classYear: number | null;
  graduationYear: number | null;
  lookingForProject: boolean;
  verificationStatus: string;
  skills: string[];
  interests: string[];
}

export type ProfileLookup =
  | { kind: "missing" }
  | {
      kind: "blocked";
      targetId: string;
      username: string;
      /** Görüntüleyen hedefi engellemişse true; bu durumda "Engeli kaldır" gösterilir. */
      blockedByViewer: boolean;
    }
  | {
      kind: "ok";
      person: ProfilePerson;
      isSelf: boolean;
      follow: FollowState;
      counts: FollowCounts;
      ownedProjects: ProjectCardData[];
      memberProjects: ProjectCardData[];
      /** Yalnız başkasının profilinde dolu: görüntüleyenin açık projeleri. */
      openProjectsForInvite: OpenProjectForInvite[];
    };

/** Açık projeler önce, sonra kapalılar; her grupta en yeni önce. */
function openFirst(items: ProjectCardData[]): ProjectCardData[] {
  return [...items].sort((a, b) => {
    const rank = (status: string) => (status === "OPEN" ? 0 : 1);
    return rank(a.status) - rank(b.status);
  });
}

type ProfileRow = NonNullable<Awaited<ReturnType<typeof findProfileRow>>>;

function findProfileRow(username: string) {
  return db.user.findUnique({
    where: { username },
    select: {
      ...personSummarySelect,
      bio: true,
      city: true,
      faculty: true,
      degreeLevel: true,
      classYear: true,
      graduationYear: true,
      lookingForProject: true,
      skillsJson: true,
      interestsJson: true,
    },
  });
}

type TargetLookup =
  { kind: "missing" } | Extract<ProfileLookup, { kind: "blocked" }> | { kind: "ok"; row: ProfileRow; isSelf: boolean };

/**
 * Profil sayfası ve bağlantı listeleri için ortak kural: hedef yoksa ya da doğrulanmamışsa (görüntüleyen
 * kendisi değilse) "missing"; iki yönlü engel varsa yalnız engel bilgisi.
 */
async function resolveProfileTarget(username: string, viewer: CurrentUser): Promise<TargetLookup> {
  const row = await findProfileRow(username);
  if (!row) return { kind: "missing" };

  const isSelf = row.id === viewer.id;
  if (!isSelf && row.verificationStatus !== "VERIFIED") return { kind: "missing" };

  if (!isSelf) {
    const blocks = await db.block.findMany({
      where: {
        OR: [
          { blockerId: viewer.id, blockedId: row.id },
          { blockerId: row.id, blockedId: viewer.id },
        ],
      },
      select: { blockerId: true },
    });
    if (blocks.length > 0) {
      return {
        kind: "blocked",
        targetId: row.id,
        username: row.username,
        blockedByViewer: blocks.some((block) => block.blockerId === viewer.id),
      };
    }
  }
  return { kind: "ok", row, isSelf };
}

/**
 * Kullanıcı adına göre profil. Hedef yoksa ya da doğrulanmamışsa (görüntüleyen kendisi değilse)
 * "missing" döner. İki yönlü engel varsa yalnız engel bilgisi döner.
 */
export async function loadProfile(username: string, viewer: CurrentUser): Promise<ProfileLookup> {
  const target = await resolveProfileTarget(username, viewer);
  if (target.kind !== "ok") return target;
  const { row, isSelf } = target;

  const [follow, counts, owned, member, openProjectsForInvite] = await Promise.all([
    getFollowState(viewer.id, row.id),
    getFollowCounts(row.id),
    db.project.findMany({
      // Kişi kendi profilinde onay bekleyen ilanlarını da görür; başkaları görmez.
      where: isSelf ? { ownerId: row.id } : { ownerId: row.id, moderationStatus: "APPROVED" },
      include: projectCardInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PROJECT_LIMIT,
    }),
    db.project.findMany({
      where: {
        ownerId: { not: row.id },
        moderationStatus: "APPROVED",
        members: { some: { userId: row.id, isOwner: false } },
      },
      include: projectCardInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PROJECT_LIMIT,
    }),
    isSelf ? Promise.resolve([] as OpenProjectForInvite[]) : getViewerOpenProjectsForInvite(viewer.id),
  ]);

  return {
    kind: "ok",
    person: {
      id: row.id,
      username: row.username,
      preferredName: row.preferredName,
      avatarPath: row.avatarPath,
      bio: row.bio,
      city: row.city,
      university: row.university,
      faculty: row.faculty,
      department: row.department,
      disciplineGroup: row.disciplineGroup,
      academicStatus: row.academicStatus,
      degreeLevel: row.degreeLevel,
      classYear: row.classYear,
      graduationYear: row.graduationYear,
      lookingForProject: row.lookingForProject,
      verificationStatus: row.verificationStatus,
      skills: parseList(row.skillsJson),
      interests: parseList(row.interestsJson),
    },
    isSelf,
    follow,
    counts,
    ownedProjects: openFirst(owned.map(toProjectCardData)),
    memberProjects: member.map(toProjectCardData),
    openProjectsForInvite,
  };
}

export type ConnectionsTab = "takipciler" | "takip";

export type ConnectionsLookup =
  | { kind: "missing" }
  | Extract<ProfileLookup, { kind: "blocked" }>
  | {
      kind: "ok";
      person: PersonSummary;
      isSelf: boolean;
      counts: FollowCounts;
      entries: FollowListEntry[];
    };

/**
 * Bir kişinin takipçileri ya da takip ettikleri. Profil sayfasıyla aynı görünürlük ve engel kuralları
 * geçerlidir; listede görüntüleyenle engel ilişkisi olanlar çıkarılır.
 */
export async function loadConnections(
  username: string,
  viewer: CurrentUser,
  tab: ConnectionsTab,
): Promise<ConnectionsLookup> {
  const target = await resolveProfileTarget(username, viewer);
  if (target.kind !== "ok") return target;
  const { row, isSelf } = target;

  const [counts, entries] = await Promise.all([
    getFollowCounts(row.id),
    tab === "takipciler" ? listFollowers(row.id, viewer.id) : listFollowing(row.id, viewer.id),
  ]);
  return { kind: "ok", person: toPersonSummary(row), isSelf, counts, entries };
}
