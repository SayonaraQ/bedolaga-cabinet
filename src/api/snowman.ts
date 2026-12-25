import apiClient from './client';

export interface SnowmanPrize {
  code: string;
  discount_percent: number;
  /** Последний день скидки, 2027-01-10. */
  last_day: string;
}

export interface SnowmanStatus {
  /** За снеговика сейчас можно получить промокод. */
  active: boolean;
  /** Разбит раньше и ещё не собрался. */
  next_at: string | null;
  /** Выигранный и ещё не активированный промокод. */
  prize: SnowmanPrize | null;
  won: boolean;
}

export const snowmanApi = {
  getStatus: async (): Promise<SnowmanStatus> => {
    const response = await apiClient.get<SnowmanStatus>('/cabinet/snowman');
    return response.data;
  },
  smash: async (): Promise<SnowmanStatus> => {
    const response = await apiClient.post<SnowmanStatus>('/cabinet/snowman/smash');
    return response.data;
  },
};
