import { useQuery } from '@tanstack/react-query';
import { snowmanApi } from '@/api/snowman';

export const SNOWMAN_STATUS_KEY = ['snowman'] as const;

/** Розыгрыш за снеговика: идёт ли, когда можно снова, лежит ли выигрыш. Решает бот. */
export function useSnowmanStatus({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: SNOWMAN_STATUS_KEY,
    queryFn: snowmanApi.getStatus,
    staleTime: 60_000,
    retry: false,
    enabled,
  }).data;
}
