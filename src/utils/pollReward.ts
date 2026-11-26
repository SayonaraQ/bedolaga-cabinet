// Награда за опрос приходит в рублях; целую сумму показываем без копеек
// («50 ₽», а не «50,00 ₽»).
export const pollRewardDecimals = (rubles: number): number => (Number.isInteger(rubles) ? 0 : 2);
