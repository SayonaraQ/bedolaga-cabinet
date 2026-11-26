export function navUnreadKey(
  path: string,
  { supportUnread, hasPolls }: { supportUnread: number; hasPolls: boolean },
): 'nav.supportUnread' | 'nav.pollsUnread' | null {
  if (path === '/support' && supportUnread > 0) return 'nav.supportUnread';
  if (path === '/profile' && hasPolls) return 'nav.pollsUnread';
  return null;
}
