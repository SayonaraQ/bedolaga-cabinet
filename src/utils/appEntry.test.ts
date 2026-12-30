// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  appAccountLink,
  appEntry,
  appLinkRequest,
  captureAppEntryFromUrl,
  clearAppEntry,
  openInAppLink,
} from './appEntry';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  vi.useRealTimers();
});

function arrive(url: string) {
  window.history.replaceState(null, '', url);
  captureAppEntryFromUrl();
}

it('an ordinary visit leaves no mark', () => {
  arrive('/login');
  expect(appEntry()).toBeNull();
  expect(localStorage.length).toBe(0);
});

it('remembers who came from the app and takes only its own part off the address', () => {
  arrive('/?from=app&campaign=x#top');
  expect(appEntry()).toBe('member');
  expect(window.location.pathname + window.location.search + window.location.hash).toBe(
    '/?campaign=x#top',
  );
});

it('knows a person who has no account yet', () => {
  arrive('/?from=app-new');
  expect(appEntry()).toBe('newcomer');
});

it('leaves the same parameter of other pages alone', () => {
  arrive('/polls?from=profile');
  expect(appEntry()).toBeNull();
  expect(window.location.search).toBe('?from=profile');
});

it('forgets after a day: the letter with the confirmation lives as long', () => {
  vi.useFakeTimers();
  arrive('/?from=app');
  vi.advanceTimersByTime(23 * 60 * 60 * 1000);
  expect(appEntry()).toBe('member');
  vi.advanceTimersByTime(2 * 60 * 60 * 1000);
  expect(appEntry()).toBeNull();
});

it('forgets once the app has been opened', () => {
  arrive('/?from=app');
  clearAppEntry();
  expect(appEntry()).toBeNull();
});

it('does not trust a broken mark', () => {
  localStorage.setItem('app_entry', '{"kind":"admin","until":9999999999999}');
  expect(appEntry()).toBeNull();
  localStorage.setItem('app_entry', 'nonsense');
  expect(appEntry()).toBeNull();
});

it('hands the app the address of the subscription as one whole parameter', () => {
  expect(openInAppLink('https://speed.example.com/AbC?x=1&y=2')).toBe(
    'nullcore://add?url=https%3A%2F%2Fspeed.example.com%2FAbC%3Fx%3D1%26y%3D2',
  );
});

const REQUEST = `${'aB3_-'.repeat(8)}xyz`;

it('keeps what the app asks to be linked with, and shows it in the address no longer', () => {
  arrive(`/?from=app&link=${REQUEST}&campaign=x`);
  expect(appLinkRequest()).toBe(REQUEST);
  expect(window.location.search).toBe('?campaign=x');
  clearAppEntry();
  expect(appLinkRequest()).toBeNull();
});

it.each(['', 'short', `${REQUEST}x`, `${REQUEST.slice(1)}"`])('ignores the request %j', (link) => {
  arrive(`/?from=app&link=${encodeURIComponent(link)}`);
  expect(appEntry()).toBe('member');
  expect(appLinkRequest()).toBeNull();
});

it('a later visit from the app without a request takes the old one back', () => {
  arrive(`/?from=app&link=${REQUEST}`);
  arrive('/?from=app');
  expect(appLinkRequest()).toBeNull();
});

it('on Android the code goes to our app only, whoever else has taken the same address', () => {
  expect(appAccountLink('c0de', 'Mozilla/5.0 (Linux; Android 16; K) Chrome/143')).toBe(
    'intent://account?code=c0de#Intent;scheme=nullcore;package=com.nullcore.app;end',
  );
  expect(appAccountLink('c0de', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)')).toBe(
    'nullcore://account?code=c0de',
  );
});
