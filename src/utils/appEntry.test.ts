// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  appAccountLink,
  appEntry,
  appLinkRequest,
  appWantsOnlyLink,
  captureAppEntryFromUrl,
  clearAppEntry,
  fromCabinet,
  openInAppLink,
} from './appEntry';

function onDevice(userAgent: string, touches: number) {
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: touches });
}

beforeEach(() => {
  onDevice('Mozilla/5.0 (Linux; Android 16; K) Chrome/143', 5);
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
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

it('tells a person who needs a subscription from one who only links the app', () => {
  arrive(`/?from=app&link=${REQUEST}`);
  expect(appWantsOnlyLink()).toBe(false);
  arrive(`/?from=app-link&link=${REQUEST}`);
  expect(appWantsOnlyLink()).toBe(true);
  expect(appLinkRequest()).toBe(REQUEST);
  expect(appEntry()).toBe('member');
  clearAppEntry();
  expect(appWantsOnlyLink()).toBe(false);
});

it('a later visit from the app without a request takes the old one back', () => {
  arrive(`/?from=app&link=${REQUEST}`);
  arrive('/?from=app');
  expect(appLinkRequest()).toBeNull();
});

it.each([
  ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)', 5],
  ['a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0],
  ['a computer with Linux', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/143', 0],
])('%s gets no link: any app there may take a code meant for ours', (_, userAgent, touches) => {
  onDevice(userAgent, touches);
  arrive(`/?from=app&link=${REQUEST}`);
  expect(appEntry()).toBe('member');
  expect(appLinkRequest()).toBeNull();
});

it('knows an Android tablet that asks for the pages of a computer', () => {
  onDevice('Mozilla/5.0 (X11; Linux x86_64) Chrome/143', 5);
  arrive(`/?from=app&link=${REQUEST}`);
  expect(appLinkRequest()).toBe(REQUEST);
});

it('the code goes to our app only, whoever else has taken the same address', () => {
  expect(appAccountLink('c0de')).toBe(
    'intent://account?code=c0de#Intent;scheme=nullcore;package=com.nullcore.app;end',
  );
});

it('one link takes the subscription and the code', () => {
  expect(openInAppLink('https://speed.example.com/AbC?x=1&y=2;z#Intent;end', 'c0de')).toBe(
    'intent://add?url=https%3A%2F%2Fspeed.example.com%2FAbC%3Fx%3D1%26y%3D2%3Bz%23Intent%3Bend' +
      '&code=c0de#Intent;scheme=nullcore;package=com.nullcore.app;end',
  );
});

it('tells our app, and no other, that the subscription comes from the cabinet of its owner', () => {
  const link = 'nullcore://add?url=https%3A%2F%2Fspeed.example.com%2FAbC';
  expect(fromCabinet(link)).toBe(`${link}&from=cabinet`);
  expect(fromCabinet('incy://import/https://speed.example.com/AbC')).toBe(
    'incy://import/https://speed.example.com/AbC',
  );
});
