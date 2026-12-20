import seasons from "./seasons.json";

export type Season = keyof typeof seasons;
export type SeasonChoice = "auto" | Season;
export type SeasonalAppearance = { choice: SeasonChoice; current: Season };

export function isSeason(value: unknown): value is Season {
  return typeof value === "string" && Object.hasOwn(seasons, value);
}

export function isSeasonChoice(value: unknown): value is SeasonChoice {
  return value === "auto" || isSeason(value);
}

const calendar = Object.keys(seasons)
  .filter(isSeason)
  .flatMap((id) => seasons[id].starts.map((start) => ({ start, id })))
  .sort((left, right) => right.start - left.start);

export function seasonOn(date: Date): Season {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return calendar.find(({ start }) => start <= day)?.id ?? "winter";
}

export function untilMidnight(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - date.getTime();
}
