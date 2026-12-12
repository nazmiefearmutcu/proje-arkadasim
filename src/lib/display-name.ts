/** Tüm ekranlar için aynı ad. Tercih yapmamış hesapların kimlik bilgileri kullanılmaz. */
export function displayName(person: { preferredName: string | null; username: string }): string {
  return person.preferredName?.trim() || person.username;
}
