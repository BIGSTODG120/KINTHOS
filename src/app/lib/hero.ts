// The landing hero entrance. This is the one switch: change HERO_ENTRANCE and
// the Landing page follows. Nothing else reads these numbers.
//
// 'short'  the panel opens in half a screen of scroll. The copy and the way in
//          arrive early, so one nudge shows them.
// 'long'   the original: 1.2 screens of scroll. The copy waits until the panel
//          is almost fully open.
//
// arrive / leave are points in the hero's own scroll, from 0 to 1. The copy
// arrives above `arrive` and goes again below `leave`, so it does not flicker
// on a small scroll back.

export type HeroEntranceId = 'short' | 'long'

export const HERO_ENTRANCE: HeroEntranceId = 'short'

export const HERO_ENTRANCES: Record<HeroEntranceId, { length: number; arrive: number; leave: number }> = {
  short: { length: 0.5, arrive: 0.4, leave: 0.3 },
  long: { length: 1.2, arrive: 0.88, leave: 0.8 },
}

export const HERO = HERO_ENTRANCES[HERO_ENTRANCE]
