import { useTranslation } from 'react-i18next';

/**
 * Точка уведомления рядом с иконкой. Родитель должен быть `relative`.
 * Текст для скринридера может входить в доступное имя ссылки.
 */
export function NavUnreadDot({ className = '', label }: { className?: string; label?: string }) {
  const { t } = useTranslation();
  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute h-2 w-2 rounded-full bg-error-500 ring-2 ring-dark-900 ${className}`}
      />
      <span className="sr-only">{label ?? t('nav.supportUnread')}</span>
    </>
  );
}
