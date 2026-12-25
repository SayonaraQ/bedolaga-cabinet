import { create } from 'zustand';

/**
 * Рисует ли снег сугробы прямо сейчас. Зимняя тема по этому решает, показывать ли
 * свой нарисованный сугроб: рядом с настоящим он лишний.
 *
 * wait — ещё не известно: настройка или сам слой не загрузились.
 */
export type SnowPresence = 'wait' | 'drawn' | 'absent';

const useStore = create<{ presence: SnowPresence }>(() => ({ presence: 'wait' }));

export const useSnowPresence = () => useStore((state) => state.presence);
export const setSnowPresence = (presence: SnowPresence) => useStore.setState({ presence });
