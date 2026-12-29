// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { appEntry, captureAppEntryFromUrl, clearAppEntry, openInAppLink } from './appEntry';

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
