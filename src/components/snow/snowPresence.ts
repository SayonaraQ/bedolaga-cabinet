import { create } from 'zustand';

/**
 * Рисует ли снег сугробы прямо сейчас. Зимняя тема по этому решает, показывать ли
 * свой нарисованный сугроб: рядом с настоящим он лишний.
 *
 * wait — ещё не известно: настройка или сам слой не загрузились.
 */
export type SnowPresence = 'wait' | 'drawn' | 'absent';

const useStore = create<{ presence: SnowPresence; playable: boolean }>(() => ({
  presence: 'wait',
  playable: false,
}));

export const useSnowPresence = () => useStore((state) => state.presence);
export const setSnowPresence = (presence: SnowPresence) => useStore.setState({ presence });

/** Можно ли катать снежки: на слабом устройстве снег только лежит. */
export const useSnowPlayable = () => useStore((state) => state.playable);
export const setSnowPlayable = (playable: boolean) => useStore.setState({ playable });
