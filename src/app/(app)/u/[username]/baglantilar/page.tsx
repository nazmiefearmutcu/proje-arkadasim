import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { UserRow } from "@/components/common/user-row";
import { FollowButton } from "@/components/social/follow-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { focusRing } from "@/components/ui/styles";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { requireVerified } from "@/lib/auth/guards";
import { cn } from "@/lib/cn";
import { displayName } from "@/lib/display-name";
import { profileHref } from "@/lib/profile-href";
import { loadConnections, type ConnectionsTab } from "@/lib/social/profile";

export const metadata = { title: "Bağlantılar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function parseTab(raw: string | string[] | undefined): ConnectionsTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "takip" ? "takip" : "takipciler";
}

/** Bir kişinin takipçileri ve takip ettikleri. Kişi kendi listesine bakıyorsa Network sekmelerine gider. */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: SearchParams;
}) {
  const [{ username }, query] = await Promise.all([params, searchParams]);
  const tab = parseTab(query.sekme);
  const basePath = `/u/${encodeURIComponent(username)}/baglantilar`;
  const viewer = await requireVerified(`${basePath}?sekme=${tab}`);
  const lookup = await loadConnections(username, viewer, tab);

  if (lookup.kind === "missing") notFound();
  if (lookup.kind === "blocked") redirect(`/u/${encodeURIComponent(username)}`);
  if (lookup.isSelf) redirect(`/network?sekme=${tab}`);

  const { person, counts, entries } = lookup;
  const name = displayName(person);
  const items: TabItem[] = [
    { value: "takipciler", label: "Takipçiler", count: counts.followers },
    { value: "takip", label: "Takip", count: counts.following },
  ];

  return (
    <>
      <Link
        href={`/u/${encodeURIComponent(person.username)}`}
        className={cn(
          "t-label inline-flex min-h-11 items-center gap-2 self-start rounded-control text-ink-2",
          focusRing,
        )}
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.75} className="size-4" />
        Profile dön
      </Link>
      <PageHeader title={name} />
      <Tabs items={items} active={tab} basePath={basePath} label="Bağlantı sekmeleri" />

      <div className="pt-4">
        {entries.length === 0 ? (
          <EmptyState title={tab === "takipciler" ? "Henüz takipçisi yok." : "Henüz kimseyi takip etmiyor."} />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.person.id}>
                <UserRow
                  person={entry.person}
                  href={profileHref(entry.person)}
                  action={
                    entry.person.id === viewer.id ? null : (
                      <FollowButton userId={entry.person.id} initialFollowing={entry.viewerFollows} />
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
