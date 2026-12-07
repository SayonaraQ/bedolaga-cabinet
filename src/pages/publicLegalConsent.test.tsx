// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Согласие на обработку ПДн открывается без входа по /consent и берётся из
 * инфо-страницы `consent-to-data`: своего типа документа в боте нет.
 */

const { getPageBySlug } = vi.hoisted(() => ({ getPageBySlug: vi.fn() }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key),
    i18n: { language: 'ru' },
  }),
}));
vi.mock('../api/infoPages', () => ({ infoPagesApi: { getPageBySlug } }));
vi.mock('../components/LanguageSwitcher', () => ({ default: () => null }));

import PublicLegal, { CONSENT_PAGE_SLUG, fetchConsentDocument } from './PublicLegal';

afterEach(() => {
  cleanup();
  getPageBySlug.mockReset();
});

describe('Согласие на обработку ПДн', () => {
  it('берёт текст на языке интерфейса, иначе русский', async () => {
    getPageBySlug.mockResolvedValue({
      content: { ru: '<p>Русский</p>', en: '<p>English</p>' },
      updated_at: '2026-12-07T12:00:00Z',
    });
    await expect(fetchConsentDocument('en')).resolves.toEqual({
      content: '<p>English</p>',
      updated_at: '2026-12-07T12:00:00Z',
    });
    await expect(fetchConsentDocument('zh')).resolves.toMatchObject({ content: '<p>Русский</p>' });
    expect(getPageBySlug).toHaveBeenCalledWith(CONSENT_PAGE_SLUG);
  });

  it('показывается на публичной странице без входа', async () => {
    getPageBySlug.mockResolvedValue({
      content: { ru: '<h2>1. Какие данные</h2><p>Текст согласия</p>' },
      updated_at: null,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PublicLegal doc="consent" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Текст согласия')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Согласие на обработку персональных данных',
    );
  });
});
