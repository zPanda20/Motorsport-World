/** How loud a race is at each playback speed. Sped up, gear changes and passing cars follow each other so fast that it tires the ear. */
export const speedLevel = (speed: number) => speed <= 3 ? 1 : speed <= 6 ? 0.6 : speed <= 12 ? 0.35 : 0.2;
