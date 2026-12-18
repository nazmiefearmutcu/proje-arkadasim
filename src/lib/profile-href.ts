/**
 * Kişi satırlarının profil bağlantısı. Profil sayfası yalnız doğrulanmış kişileri gösterir; doğrulaması düşmüş
 * birine bağlantı verilmez (tıklayınca 404 açılmasın).
 */
export function profileHref(person: { username: string; verified: boolean }): string | undefined {
  return person.verified ? `/u/${encodeURIComponent(person.username)}` : undefined;
}
