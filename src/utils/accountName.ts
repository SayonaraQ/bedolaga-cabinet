import type { User } from '../types';

/** How a person recognises their own account. */
export function accountName(user: Pick<User, 'username' | 'email' | 'first_name' | 'id'>): string {
  return user.username ? `@${user.username}` : user.email || user.first_name || `#${user.id}`;
}
