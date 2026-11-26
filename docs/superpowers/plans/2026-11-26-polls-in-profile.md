# Опросы в профиле + точка «есть непройденный опрос» — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** На компьютере войти в опросы через «Профиль» (карточка «Опросы» + красная точка на пункте «Профиль»), на телефоне — точка на ☰ и на пункте «Опросы»; «Пройти» сразу открывает окно опроса.

**Architecture:** Сигнал точки — существующий `hasPolls` из `useFeatureFlags` (`/cabinet/polls/count` > 0). Карточка в профиле читает `pollsApi.getPolls` с ключом `['polls']` (тот же, что у страницы опросов). Глубокая ссылка `/polls?open=<response_id>` открывает существующее окно опроса.

**Tech Stack:** React 19 + TypeScript, react-router, @tanstack/react-query, react-i18next, Tailwind, vitest + @testing-library/react (jsdom), biome.

**Spec:** `docs/superpowers/specs/2026-11-26-polls-in-profile-design.md`

## Global Constraints

- Бэкенд не трогать. Нижнюю панель телефона (`MobileBottomNav`), главную, админку не трогать.
- Новые строки — во ВСЕ четыре локали `src/locales/{ru,en,zh,fa}.json` (сторож `src/locales/locales.test.ts`). Русские тексты — ровно как ниже. В клиентских текстах нет слова «VPN».
- Точка — существующий компонент `NavUnreadDot` (красная, `bg-error-500`), не новый.
- Точка горит, пока `hasPolls === true`; никаких отметок «видел».
- Стиль кода — как в соседних файлах (Tailwind-классы проекта: `Card`, `btn-primary`/`btn-secondary`, `text-dark-*`, `accent-*`). Комментарии — по-русски, как в репо.

## Review Focus

1. Несколько непройденных опросов → карточка показывает самый свежий (первый в ответе API: бэкенд сортирует `sent_at desc`) и метку с их числом.
2. `reward_amount` = `null` или `0` → строки «награда …» нет.
3. `?open=` указывает на пройденный / чужой / несуществующий `response_id` или не число → окно не открывается, страница работает как обычно, параметр всё равно убирается.
4. После прохождения последнего опроса точка гаснет сразу: инвалидировать `['polls-count']`, а не ждать `staleTime` 60 с.
5. Запрос списка опросов в профиле упал или ещё грузится → карточки нет, профиль не ломается.

---

### Task 1: Точка на «Профиле» (компьютер) и текст точки параметром

**Files:**
- Modify: `src/components/layout/AppShell/NavUnreadDot.tsx`
- Create: `src/components/layout/AppShell/navUnread.ts`
- Modify: `src/components/layout/AppShell/AppShell.tsx` (`renderNavLink`, ~стр. 114–160)
- Modify: `src/locales/{ru,en,zh,fa}.json` — ключ `nav.pollsUnread`
- Test: `src/components/layout/AppShell/navUnread.test.ts`

**Interfaces:**
- Produces: `NavUnreadDot({ className?: string; label?: string })` — `label` = готовый текст для скринридера; по умолчанию `t('nav.supportUnread')` (поведение «Поддержки» не меняется).
- Produces: `navUnreadKey(path: string, signals: { supportUnread: number; hasPolls: boolean }): 'nav.supportUnread' | 'nav.pollsUnread' | null` — `/support` при `supportUnread > 0` → `'nav.supportUnread'`; `/profile` при `hasPolls` → `'nav.pollsUnread'`; иначе `null`.

Локаль `nav.pollsUnread`: ru «Есть новый опрос», en «New poll», zh «有新问卷», fa «نظرسنجی جدید».

- [ ] **Step 1: Тест `navUnread.test.ts`**: `navUnreadKey('/support', {supportUnread: 2, hasPolls: false}) === 'nav.supportUnread'`; `navUnreadKey('/profile', {supportUnread: 0, hasPolls: true}) === 'nav.pollsUnread'`; `navUnreadKey('/profile', {supportUnread: 5, hasPolls: false}) === null`; `navUnreadKey('/support', {supportUnread: 0, hasPolls: true}) === null`; `navUnreadKey('/polls', {supportUnread: 3, hasPolls: true}) === null`.
- [ ] **Step 2:** `npx vitest run src/components/layout/AppShell/navUnread.test.ts` → FAIL (нет модуля).
- [ ] **Step 3:** Реализовать `navUnreadKey`; `NavUnreadDot` — проп `label`; в `renderNavLink` заменить `unreadDot` на `const dotKey = admin ? null : navUnreadKey(path, { supportUnread, hasPolls })`, `aria-label` = `${label}, ${t(dotKey)}`, `<NavUnreadDot className="-right-1 -top-1" label={t(dotKey)} />`. `hasPolls` уже берётся из `useFeatureFlags()` в `AppShell`.
- [ ] **Step 4:** тот же vitest + `npx vitest run src/components/layout/AppShell src/locales` → PASS.
- [ ] **Step 5:** commit `feat(nav): unread-poll dot on the desktop «Profile» item`.

### Task 2: Телефон — точка на ☰ и на пункте «Опросы»

**Files:**
- Modify: `src/components/layout/AppShell/AppHeader.tsx` (кнопка меню ~стр. 268–287, список пунктов ~стр. 343–355)
- Test: `src/components/layout/AppShell/AppHeader.test.tsx` (дописать)

**Interfaces:**
- Consumes: `NavUnreadDot({ label })` из Task 1, проп `hasPolls` у `AppHeader` (уже есть).

- [ ] **Step 1: Тесты в `AppHeader.test.tsx`** (по образцу существующих в файле): при `hasPolls` и закрытом меню у кнопки меню доступное имя содержит `nav.pollsUnread`; при `hasPolls=false` — не содержит; при открытом меню ссылка `/polls` имеет доступное имя, содержащее `nav.pollsUnread`; у ссылки `/profile` в меню точки нет.
- [ ] **Step 2:** `npx vitest run src/components/layout/AppShell/AppHeader.test.tsx` → новые FAIL.
- [ ] **Step 3:** Кнопке меню — `relative`, `NavUnreadDot` в правом верхнем углу иконки, только когда `hasPolls && !mobileMenuOpen`; `aria-label` закрытого меню при точке дополнить `, ${t('nav.pollsUnread')}`. В `nav` мобильного меню иконку пункта `/polls` обернуть в `relative`-span с `NavUnreadDot label={t('nav.pollsUnread')}` (точка тут всегда, пункт и так виден только при `hasPolls`).
- [ ] **Step 4:** тот же vitest → PASS.
- [ ] **Step 5:** commit `feat(nav): unread-poll dot on the mobile menu button and «Polls» item`.

### Task 3: Карточка «Опросы» в профиле

**Files:**
- Create: `src/components/profile/PollsCard.tsx`
- Modify: `src/pages/Profile.tsx` — вставить `<motion.div variants={staggerItem}><PollsCard /></motion.div>` в левую колонку сразу после карточки пользователя (перед карточкой «Способы входа», ~стр. 310). Если `PollsCard` вернул `null`, пустой обёртки с отступом быть не должно — рендерить обёртку внутри `PollsCard` или проверить видимость в `Profile`, на выбор.
- Modify: `src/locales/{ru,en,zh,fa}.json` — ключи `profile.polls.*`
- Test: `src/components/profile/PollsCard.test.tsx`

**Interfaces:**
- Produces: `export function PollsCard(): JSX.Element | null`. Внутри: `useQuery({ queryKey: ['polls'], queryFn: pollsApi.getPolls })`, `useCurrency().formatWithCurrency`, `useNavigate`.
- Ссылки: «Пройти» → `/polls?open=<response_id самого свежего непройденного>`; «Мои опросы» → `/polls`.

Локали `profile.polls` (ru / en / zh / fa):
- `title`: «Опросы» / «Polls» / «问卷» / «نظرسنجی‌ها»
- `new_one` / `new_few` / `new_many` / `new_other`: «{{count}} новый» / «{{count}} новых» / «{{count}} новых» / «{{count}} новых»; en `new_one` «{{count}} new», `new_other` «{{count}} new»; zh `new_other` «{{count}} 个新»; fa `new_one`/`new_other` «{{count}} جدید»
- `reward`: «награда {{amount}}» / «reward {{amount}}» / «奖励 {{amount}}» / «پاداش {{amount}}»
- `take`: «Пройти» / «Take» / «参加» / «شرکت»
- `noNew`: «Новых опросов нет · пройдено: {{count}}» / «No new polls · completed: {{count}}» / «没有新问卷 · 已完成：{{count}}» / «نظرسنجی جدیدی نیست · تکمیل‌شده: {{count}}»
- `history`: «Мои опросы» / «My polls» / «我的问卷» / «نظرسنجی‌های من»
- `newAria`: не нужен — используйте `nav.pollsUnread` для текста точки.
Число вопросов — существующие `polls.questions_*` (`t('polls.questions', { count })`).

Вёрстка — по макету (spec): непройденные есть → карточка с рамкой/свечением акцентом (`border-accent-500/50`, `shadow-[0_0_24px_rgba(var(--color-accent-500),0.16)]`), плитка-иконка `ClipboardIcon` 48×48 на `bg-accent-500/15` с `NavUnreadDot`, `h2` = `profile.polls.title` + метка `profile.polls.new` (красная пилюля `bg-error-500/15 text-error-300`), строка ««{title}»», строка «{questions} · {reward}» (награда только при `reward_amount > 0`), кнопка-ссылка `btn-primary` «Пройти» (≥ 44 px). Все пройдены → обычная `Card`, иконка `CheckIcon`/`ClipboardIcon` на `bg-dark-800`, `noNew` с числом пройденных, ссылка `btn-secondary` «Мои опросы». Список пуст / ошибка / загрузка → `null`.

- [ ] **Step 1: Тесты `PollsCard.test.tsx`** (моки `pollsApi`, `react-i18next` с `t` = `(key, opts) => opts ? `${key}:${JSON.stringify(opts)}` : key`, `useCurrency` → `formatWithCurrency: (r) => `${r} RUB``; обёртка `QueryClientProvider` + `MemoryRouter`):
  - `getPolls` → `[]` → контейнер пуст;
  - `getPolls` rejects → контейнер пуст;
  - два непройденных (`response_id` 11 «Новый», 7 «Старый», `reward_amount` 50 и 10) + один пройденный → виден текст «Новый», нет «Старый», метка содержит `"count":2`, награда `50 RUB`, ссылка «profile.polls.take» имеет `href` `/polls?open=11`;
  - один непройденный с `reward_amount: null` → нет `profile.polls.reward`;
  - только пройденные (2 шт.) → `profile.polls.noNew` с `"count":2`, ссылка `href="/polls"`, нет `profile.polls.take`.
- [ ] **Step 2:** `npx vitest run src/components/profile/PollsCard.test.tsx` → FAIL.
- [ ] **Step 3:** Реализовать `PollsCard`, подключить в `Profile.tsx`, добавить локали.
- [ ] **Step 4:** `npx vitest run src/components/profile src/pages/profileCard.test.tsx src/locales` → PASS.
- [ ] **Step 5:** commit `feat(profile): «Polls» card with the unread dot`.

### Task 4: `/polls?open=<response_id>` и мгновенное гашение точки

**Files:**
- Modify: `src/pages/Polls.tsx`
- Test: `src/pages/pollsDeepLink.test.tsx` (моки — как в `src/pages/pollsRewardLocalization.test.tsx`)

**Interfaces:**
- Consumes: ссылку из Task 3.

- [ ] **Step 1: Тесты `pollsDeepLink.test.tsx`**:
  - `/polls?open=11`, список содержит непройденный `response_id: 11` → `pollsApi.startPoll` вызван с `11`, виден диалог (`role="dialog"`) с заголовком опроса;
  - `/polls?open=11`, опрос 11 пройден → `startPoll` не вызван, диалога нет;
  - `/polls?open=abc` и `/polls?open=999` (нет в списке) → `startPoll` не вызван;
  - во всех случаях после загрузки списка параметра `open` в адресе нет (проверять через `useLocation` во вспомогательном компоненте рядом с `<Polls />`);
  - после ответа на последний вопрос (`answerQuestion` → `is_completed: true`) вызван `invalidateQueries` и с `['polls']`, и с `['polls-count']` (шпион на `QueryClient.prototype.invalidateQueries` или свой `queryClient`).
- [ ] **Step 2:** `npx vitest run src/pages/pollsDeepLink.test.tsx` → FAIL.
- [ ] **Step 3:** В `Polls.tsx`: `useSearchParams`; эффект после загрузки `polls` — один раз (ref-флаг) прочитать `open`, найти непройденный опрос с этим `response_id`, вызвать `handleStartPoll(poll)`, затем `setSearchParams(без open, { replace: true })` — параметр убирать и когда опрос не найден. В `onSuccess` ответа при `is_completed` добавить `queryClient.invalidateQueries({ queryKey: ['polls-count'] })`.
- [ ] **Step 4:** `npx vitest run src/pages/pollsDeepLink.test.tsx src/pages/pollsRewardLocalization.test.tsx` → PASS.
- [ ] **Step 5:** commit `feat(polls): open a poll from ?open= and drop the dot right after completion`.

### Финальная проверка

- [ ] `npx tsc --noEmit` → без ошибок.
- [ ] `npx biome check src` → без ошибок.
- [ ] `npx vitest run src/components/layout src/components/profile src/pages/Polls.tsx src/pages/polls* src/pages/profileCard.test.tsx src/locales` → PASS.
