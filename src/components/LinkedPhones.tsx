import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { appLinkApi } from '@/api/appLink';
import { useAuthStore } from '@/store/auth';

/** Phones that open this account without signing in. Nobody sees it before linking the first one. */
export function LinkedPhones() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = ['app-links', useAuthStore((state) => state.user?.id)];
  const { data } = useQuery({ queryKey, queryFn: appLinkApi.links, retry: false });
  const unlink = useMutation({
    mutationFn: (id: number) => appLinkApi.unlink(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
  if (!data?.length) return null;

  return (
    <section className="card">
      <h2 className="font-semibold text-dark-50">{t('appLink.phones')}</h2>
      <p className="mt-1 text-sm text-dark-400">{t('appLink.phonesHint')}</p>
      <ul className="mt-3 space-y-3">
        {data.map((phone) => (
          <li key={phone.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block break-words text-sm font-medium text-dark-100">
                {phone.device || t('appLink.phone')}
              </span>
              <span className="block text-xs text-dark-400">
                {new Date(phone.linked_at).toLocaleDateString(i18n.language)}
              </span>
            </span>
            <button
              type="button"
              disabled={unlink.isPending}
              onClick={() => unlink.mutate(phone.id)}
              className="btn-secondary shrink-0 px-4 py-2 text-sm"
            >
              {t('appLink.unlink')}
            </button>
          </li>
        ))}
      </ul>
      {unlink.isError && (
        <p role="alert" className="mt-3 text-sm text-error-400">
          {t('appLink.unlinkFailed')}
        </p>
      )}
    </section>
  );
}
