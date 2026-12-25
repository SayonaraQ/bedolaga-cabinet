import { useQuery } from '@tanstack/react-query';

import { brandingApi } from '@/api/branding';

export const SNOW_QUERY_KEY = ['snow-enabled'] as const;

/** Снег в кабинете — настройка оператора. undefined — ответа ещё нет, снега тоже. */
export function useSnowEnabled({
  enabled = true,
}: {
  enabled?: boolean;
} = {}): boolean | undefined {
  const { data, isError } = useQuery({
    queryKey: SNOW_QUERY_KEY,
    queryFn: brandingApi.getSnowEnabled,
    staleTime: 60_000,
    enabled,
  });
  return data?.enabled ?? (isError ? false : undefined);
}
