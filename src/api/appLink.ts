import type { AuthResponse } from '../types';
import apiClient from './client';

/** The Null Core app linked to an account. The bot answers 404 while this is switched off. */
export interface LinkedPhone {
  id: number;
  device: string;
  linked_at: string;
}

export const appLinkApi = {
  giveCode: async (challenge: string): Promise<{ code: string; expires_in: number }> =>
    (await apiClient.post('/cabinet/app/link', { challenge })).data,

  enter: async (code: string): Promise<AuthResponse> =>
    (await apiClient.post('/cabinet/app/enter', { code })).data,

  links: async (): Promise<LinkedPhone[]> => (await apiClient.get('/cabinet/app/links')).data,

  unlink: async (id: number): Promise<void> => {
    await apiClient.delete(`/cabinet/app/links/${id}`);
  },
};
