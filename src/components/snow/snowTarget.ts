/** Снеговик зимней темы как цель: снег сообщает о попадании, украшение само падает и встаёт. */
export const SNOW_HIT = 'snowhit';

export interface SnowHitDetail {
  /** Куда летел ком: вправо или влево. */
  way: 1 | -1;
}

/** Столько снеговик лежит кучкой. */
export const DOWN_SECONDS = 4.5;
/** И за столько собирается обратно (seasonalDecor.css). */
export const RISE_SECONDS = 1.8;
