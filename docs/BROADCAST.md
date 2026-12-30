# Race view: jitter, TV priorities and the yellow

After the owner's five lap LMP900 and GT1 race at Le Mans (28 December 2026). Three things were wrong.

## Jitter

**Cause.** The race and the camera read the same clock (`PlaybackClock` in `src/view/race.ts`); measured in Chrome, race time and wall time stayed in step. The fault is in how the engine's cameras follow: each picture they close a share of the gap to their car (`CameraRig.move`, `1 - exp(-dt * rate)`). How far they trail then depends on how long that one picture took, by about speed × the extra time ÷ 2. At 306 km/h a picture that misses one beat of a 60 Hz screen moves the camera 0.7 m against its car, which is 8 m away, and it drifts back over the next pictures. The rear and roof cameras show it most. It comes "at times" because it needs speed and a late picture. Two things make pictures late here: every cut blocks the page for 8 to 54 ms while the engine picks a camera, and paint is sent to the graphics card the first time a car is seen.

**Fix.** `src/view/steady.ts`: the camera moves in steps of 1/120 s of race time, whatever the screen does, and the picture shows it between the last two steps. Cuts, pauses and jumps are not glided over. Nothing in the engine changed; the same fix belongs in `CameraRig` one day, and then this file can go. `?camera=plain` shows the engine's own glide for comparison.

**Measure.** `npm run jitter -- le-mans --size=40 [--uneven] [--plain] [--old] [--until=420]` plays the race through the same camera code without a browser and counts jolts: the car on air changing its speed across the picture by more than 1.2% of the half width between two pictures, away from cuts. First seven minutes, Le Mans, 40 cars, seed 27:

| Pictures | Camera | Jolts | Moments (0.5 s apart) | Worst |
|---|---|---|---|---|
| even | plain | 40 | 24 | 6% |
| 7% late by one beat, 1% by two | plain | 840 | 91 | 14% |
| the same | steady | 48 | 26 | 6% |

What is left is in the camera work itself (a trackside camera choosing another car to frame, the helicopter changing its group), about four a minute and small. `npm run capture:jitter` films both cameras on a screen that drops the same pictures.

Not done: the 8 to 54 ms at each cut (`pickCamera` tries every trackside spot on a 13.6 km lap; engine work), and sending all paint to the graphics card before the start.

## TV priorities

The engine's live director scores a fight by how close it is and by its overall place, × (1 + 0.6 / place). A scrap for 14th at 0.1 s beat the leaders at 0.4 s, and the GT1 lead, 21st overall, counted for nothing.

`src/view/tv.ts`: the cars in a fight for the overall lead or a class lead (the leader and up to two cars lined up within 1 s of each other behind it) are the director's favoured cars, × 1.5. A pass for a class lead counts as a lead change, and a pass inside a class by its place in the class. Nothing else changed: closeness, variety and the cameras are the engine's. Over the whole Le Mans race a lead fight exists 98% of the time; it is on air 74% of that, up from 37% (`leadFightOnAir` in the jitter report). At × 1.7 it was 82% and at × 2.4 88%, which left too little of the rest of the field.

## The yellow

In the mixed races the local yellow showed one tick after the first spin, and two spins close together brought the safety car while the cars were still going round (`src/rules/control.ts`). Now the flags, the full-course yellow and the safety car come 1.5 s after the last car has stopped spinning, and 16 s after the first call at the latest. At Le Mans the yellow comes 5 to 11 s after the first spin.

Drivers who can see the crash still lift and stop attacking at once, as before. Holding that back too was tried: at Laguna Seca contacts between classes went from 11 to 31 over three races, past the limit `npm run tight` sets. So a race without a full-course yellow or safety car runs exactly as before, and only the timing of those two calls can change a result. The rules' version has `-settled` added.

`npm run yellow -- le-mans --seeds=27,51,83` lists every yellow with the time of the first spin and fails if one comes while a car still spins.
