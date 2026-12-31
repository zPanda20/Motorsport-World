# The race screen

What lies over the picture while a race of the career is on, and in the `?open=race` trials. Built on 2026-12-31.
RallyX and VoltX have race screens of their own, and the older trials and the first championship keep the plain panel.

**Luke's words:** "I want to use our style with a bit of zPanda flair amd modern video game sensibility but the layout of
Motorsport Manger". So the places come from his pictures of that game, and the look is the career pages' race poster.

## What is where

| Place | What |
|---|---|
| Top left | The way back, the track and the series |
| Left | Timing: place, team colours, number, name, class, places won or lost since the grid, tyre, gap. The player's cars are white and stay on the edge of the list when it scrolls. |
| Top right | Weather, help, and the track from above with every car. The player's cars show their place. |
| Over the cars | Tags: the car on air and the player's cars with their name, the neighbours short. They stack in a pack. |
| Top middle | Flags, and one line for what just happened (lead, fastest lap, retirement, what happens to the player's cars) |
| Bottom corners | A panel for each of the player's cars (three in endurance): place, face, ahead and behind, tyre, fuel, last lap, stops, and the calls with their keys. Watching without a team: one panel for the car on air. |
| Bottom middle | Cameras and jumps, lap, start and pause, speed. With three cars it moves to the right, clear of the car the camera follows. |
| At the flag | A poster of the winner with the podium, the player's cars and the way back |

Upright windows (tablet, phone) have the picture on top and the rest below it, and the page scrolls.
The keys are the same as before.

## The look

Pink is what the player can do or has picked, white is the player's own. The garage's touches stay slight: pixel digits only for
car numbers in the timing, one glowing pink line under the panels, a split second of magenta and cyan when a place changes,
and the striped sunset on the winner's poster. With reduced motion nothing moves. Never the panda.

## Where the code is

- `src/view/hud.ts` the markup and everything that is drawn, `src/view/hud.css` the look. It only reads the timeline.
- `src/view/race.ts` still owns the clock, the camera and every button with an id.
- `src/view/calls.ts` the call buttons and their keys.
- `state` on a `WorldView` (`src/view/worldRace.ts`, `src/view/enduranceView.ts`) says what a car's panel shows. A new class needs that function.
- The career hands its world over for the drivers' faces (`world` in `src/universe/screen.ts`). Without it the panel has no face.

## Checking it

    npm run dev -- --port 5199
    npm run capture:hud -- gp1 1366x768 calls
    npm run capture:hud -- endurance-world 820x1180 calls touch wet
    npm run capture:hud -- r500 1366x768 finish --laps=2

It writes `captures/hud-*.png` and fails on a console error, a failed request, a panel over another, or a page wider than the window.

## Claude's choices, not Luke's

What the news line tells, which cars get a tag, the class colours, the winner's poster, places counted from the grid,
and that a panel shows the place in the car's own class while the timing shows the overall one.
