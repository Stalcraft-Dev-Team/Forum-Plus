import type { ReactionCatalogItem } from './catalog';

export const SNOWMAN_REACTION_ID = '89';
export const SNOWMAN_MISS_BONUS_PERCENT = 0.99;

export interface ChangelogRelease {
  version: string;
  hasChanges: boolean;
  title: string;
  highlights: string[];
  mysteries: string[];
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '1.1.0',
    hasChanges: true,
    title: 'Обновление 1.1.0',
    highlights: [
      'Добавлена подсветка активного сообщения под курсором (можно отключить в настройках).',
      'Сохранение статистики реакций между обновлениями расширения.',
      'Добавлен экран обновлений при первой установке и при выходе новых версий.',
    ],
    mysteries: [
      'Попробуй ставить реакцию снеговика на чужие сообщения. Каждая попытка без события повышает шанс на +0,99%.',
      'Открой «Показать шансы», чтобы посмотреть текущий процент.',
    ],
  },
  {
    version: '1.0.0',
    hasChanges: true,
    title: 'Быстрый ответ, избранное и статистика',
    highlights: [
      'Добавлены избранные реакции прямо в действиях поста и топ использованных реакций в окне настроек.',
      'Появились настраиваемый хоткей, кнопка быстрого ответа и умное скрытие кнопок на своих и закрытых сообщениях.',
    ],
    mysteries: [],
  },
];

export const SNOWMAN_BASE_PI_DECIMALS =
  '1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679' +
  '8214808651328230664709384460955058223172535940812848111745028410270193852110555964462294895493038196' +
  '4428810975665933446128475648233786783165271201909145648566923460348610454326648213393607260249141273' +
  '7245870066063155881748815209209628292540917153643678925903600113305305488204665213841469519415116094' +
  '3305727036575959195309218611738193261179310511854807446237996274956735188575272489122793818301194912' +
  '9833673362440656643086021394946395224737190702179860943702770539217176293176752384674818467669405132' +
  '0005681271452635608277857713427577896091736371787214684409012249534301465495853710507922796892589235' +
  '4201995611212902196086403441815981362977477130996051870721134999999837297804995105973173281609631859' +
  '5024459455346908302642522308253344685035261931188171010003137838752886587533208381420617177669147303' +
  '5982534904287554687311595628638823537875937519577818577805321712268066130019278766111959092164201989';

export function getTopReactions(
  statsMap: Record<string, number>,
  list: ReactionCatalogItem[],
  limit = 5
): Array<{ reaction: ReactionCatalogItem; count: number }> {
  const byId = new Map(list.map((r) => [String(r.id), r]));
  return Object.entries(statsMap || {})
    .filter(([, cnt]) => Number.isFinite(cnt) && cnt > 0)
    .map(([id, count]) => ({
      reaction: byId.get(String(id)) || {
        id: String(id),
        identifier: 'ID ' + id,
        display: null,
        uc: '✨',
        url: null,
        type: 'emoji',
        enabled: true,
      },
      count: Number(count),
    }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : Number(a.reaction.id) - Number(b.reaction.id)))
    .slice(0, limit);
}

export function getSnowmanChanceNumber(missCount: number): number {
  const misses = Number.isFinite(missCount) && missCount > 0 ? Math.floor(missCount) : 0;
  return Math.min(100, 3.141592653589793 + misses * SNOWMAN_MISS_BONUS_PERCENT);
}

export function formatSnowmanChancePercent(missCount: number): string {
  const misses = Number.isFinite(missCount) && missCount > 0 ? Math.floor(missCount) : 0;
  if (misses === 0) return '3,' + SNOWMAN_BASE_PI_DECIMALS + '%';
  if (typeof BigInt === 'function') {
    const scale = SNOWMAN_BASE_PI_DECIMALS.length;
    const baseScaled = BigInt('3' + SNOWMAN_BASE_PI_DECIMALS);
    const stepScaled = BigInt(99) * (BigInt(10) ** BigInt(scale - 2));
    const totalScaled = baseScaled + BigInt(misses) * stepScaled;
    const maxScaled = BigInt(100) * (BigInt(10) ** BigInt(scale));
    if (totalScaled >= maxScaled) return '100%';
    let str = totalScaled.toString();
    while (str.length <= scale) str = '0' + str;
    const splitIdx = str.length - scale;
    return str.slice(0, splitIdx) + ',' + str.slice(splitIdx) + '%';
  }
  const approx = getSnowmanChanceNumber(misses);
  return approx >= 100 ? '100%' : approx.toFixed(6).replace('.', ',') + '%';
}

export function rollSnowmanEvent(missCount: number, randomFn?: () => number): boolean {
  const rnd = typeof randomFn === 'function' ? randomFn() : Math.random();
  return rnd * 100 < getSnowmanChanceNumber(missCount);
}

export function sanitizeReactionStats(rawStats: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!rawStats || typeof rawStats !== 'object' || Array.isArray(rawStats)) return out;
  for (const [k, v] of Object.entries(rawStats as Record<string, unknown>)) {
    const val = Number(v);
    if (Number.isFinite(val) && val > 0) out[String(k)] = Math.floor(val);
  }
  return out;
}

export function buildAcceleratedRevealSchedule(
  text: string,
  initialIntervalMs = 50,
  speedIncreaseRate = 0.0052
): number[] {
  const str = String(text == null ? '' : text);
  if (!str.length) return [];
  const factor = 1 + (speedIncreaseRate >= 0 ? speedIncreaseRate : 0.0052);
  let interval = initialIntervalMs > 0 ? initialIntervalMs : 50;
  let elapsed = interval;
  const times: number[] = [];
  for (let i = 0; i < str.length; i++) {
    times.push(elapsed);
    interval /= factor;
    elapsed += interval;
  }
  return times;
}
