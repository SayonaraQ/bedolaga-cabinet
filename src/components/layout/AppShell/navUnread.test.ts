import { describe, expect, it } from 'vitest';
import { navUnreadKey } from './navUnread';

describe('navUnreadKey', () => {
  it('marks support when there are unread replies', () => {
    expect(navUnreadKey('/support', { supportUnread: 2, hasPolls: false })).toBe(
      'nav.supportUnread',
    );
  });

  it('marks the profile when there are unread polls', () => {
    expect(navUnreadKey('/profile', { supportUnread: 0, hasPolls: true })).toBe('nav.pollsUnread');
  });

  it('keeps the support and poll signals on their own links', () => {
    expect(navUnreadKey('/profile', { supportUnread: 5, hasPolls: false })).toBeNull();
    expect(navUnreadKey('/support', { supportUnread: 0, hasPolls: true })).toBeNull();
    expect(navUnreadKey('/polls', { supportUnread: 3, hasPolls: true })).toBeNull();
  });
});
