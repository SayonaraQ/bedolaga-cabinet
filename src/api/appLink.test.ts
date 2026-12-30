// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('./client', () => ({ default: { post } }));

import { appLinkApi } from './appLink';

beforeEach(() => {
  localStorage.setItem('refresh_token', 'session of this browser');
  post.mockReset().mockResolvedValue({ data: { code: 'c0de', expires_in: 300 } });
});

it('asks for a code in the name of the session and of the account on the page', async () => {
  await appLinkApi.giveCode('challenge', 7);
  expect(post).toHaveBeenCalledWith('/cabinet/app/link', {
    challenge: 'challenge',
    session: 'session of this browser',
    account: 7,
  });
});
