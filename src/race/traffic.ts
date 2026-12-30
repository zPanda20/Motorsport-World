import { isGtClass, isPrototypeClass } from './classes.ts';
type TrafficSample = { progress: number; active: boolean; blue: number };

// One counter per session. Feed engine frames and events once in time order.
// Five metres clears the longest mixed car, including its rear wing.
const clearance = 5;

export class TrafficCounter {
  private readonly lapLength: number;
  private readonly prototypes = new Set<number>();
  private readonly gts = new Map<number, number[]>();
  private readonly flagged = new Set<number>();
  private passes = 0;
  private contacts = 0;
  private spins = 0;

  constructor(entries: readonly { classId: string }[], lapLength: number) {
    if (!Number.isFinite(lapLength) || lapLength <= 0) throw Error('Invalid lap length');
    this.lapLength = lapLength;
    entries.forEach(({ classId }, i) => {
      if (isPrototypeClass(classId)) this.prototypes.add(i);
      if (isGtClass(classId)) this.gts.set(i, Array(entries.length).fill(0));
    });
  }

  sample(cars: readonly TrafficSample[]) {
    for (const [i, cleared] of this.gts) {
      const gt = cars[i];
      if (!gt.active) continue;
      const chaser = gt.blue - 1;
      if (this.prototypes.has(chaser) && cars[chaser].active) this.flagged.add(i);
      for (const j of this.prototypes) {
        if (!cars[j].active) continue;
        // Unwrapped distance avoids false passes at the timing line. Keep
        // each pair's maximum so a repass or spin cannot count twice.
        const laps = Math.floor((cars[j].progress - gt.progress - clearance) / this.lapLength);
        if (laps > cleared[j]) {
          this.passes += laps - cleared[j];
          cleared[j] = laps;
        }
      }
    }
  }

  event(e: { type: string; cars: readonly number[] }) {
    if (e.type !== 'contact' && e.type !== 'spin') return;
    const [a, b] = e.cars;
    if (!(this.prototypes.has(a) && this.gts.has(b)) && !(this.prototypes.has(b) && this.gts.has(a))) return;
    if (e.type === 'contact') this.contacts++;
    else this.spins++;
  }

  stats() {
    return { passes: this.passes, flagged: this.flagged.size, contacts: this.contacts, spins: this.spins };
  }
}
