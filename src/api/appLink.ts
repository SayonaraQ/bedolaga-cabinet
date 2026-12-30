import type { AuthResponse } from '../types';
import { tokenStorage } from '../utils/token';
import apiClient from './client';

/** The Null Core app linked to an account. The bot answers 404 while this is switched off. */
export interface LinkedPhone {
  id: number;
  device: string;
  linked_at: string;
}

export const appLinkApi = {
  /** The code ends with this session, and the bot refuses if the tab shows another account. */
  giveCode: async (
    challenge: string,
    account: number,
  ): Promise<{ code: string; expires_in: number }> => {
    const session = tokenStorage.getRefreshToken();
    return (await apiClient.post('/cabinet/app/link', { challenge, session, account })).data;
  },

  enter: async (code: string): Promise<AuthResponse> =>
    (await apiClient.post('/cabinet/app/enter', { code })).data,

  links: async (): Promise<LinkedPhone[]> => (await apiClient.get('/cabinet/app/links')).data,

  unlink: async (id: number): Promise<void> => {
    await apiClient.delete(`/cabinet/app/links/${id}`);
  },
};
