# Motorsport World • game design

**Confirmed scope** — Single player, spectator mode, Class 1 from Livery Garage first, circuits from Parc Fermé. Offer three career starts from the same world. The player can lead a three-car factory team, run an independent team choosing its manufacturer, or direct a manufacturer programme across multiple teams.

**Design test** — At the end of a race, can the player point to a decision, see what it cost, and want to make a different call next weekend? In spectator mode, can they follow the same story without ever issuing an order?

**Platform and visual direction.** Build in a fresh repository. Launch in the browser first and preserve a path to desktop. Retain the low-poly identity of the source projects. The owner will shape the interface. Prototype controls are temporary and replaceable.

**Reading guide.** Decisions explicitly marked confirmed are requirements. Examples, trials and suggested defaults are proposals. The roadmap controls delivery order.

## Play the same championship from four seats

Imagine BMW's factory leader is fighting for the drivers' title. An independent BMW driver has a better chance of winning today. There is enough development support for one team before Hockenheim. This is a useful scenario for testing whether the three careers actually feel different.

| Perspective | The decision | What the player sees afterwards |
|---|---|---|
| Factory principal | Split tyre strategies across three cars or back the title contender. Ask the manufacturer for support. | A team debrief showing each car's time gained or lost, points and the effect of shared pit service. |
| Independent principal | Balance customer support and supplier cost against driver spending. Choose whether to renew or change make in the off-season. | A budget, results against other customers and a renewal offer with a clear trade-off. |
| Manufacturer director | Divide limited engineering support between the works team and customers. Place contracted drivers and delegate race execution. | A programme report showing which teams received help, combined results and customer retention. |
| Spectator | Follow the title fight, a particular driver or the director's choice. | The same outcomes, strategy explanations, standings and news, with all competitive decisions made by AI. |

**Proposed authority boundary.** A manufacturer controls its resources and contracts. Independent teams retain their own strategy. The director can set works-team priorities, with AI principals handling individual cars. Model this as permissions over teams and seats. Validate permissions where decisions are applied, including in the worker. Hiding a button alone is insufficient.

**C1 field.** Three cars per works team and two per independent. Grid size belongs to each championship. Use four works and six independents as a 24-car integration fixture. C1 has 54 weekend entries, two qualifying races of 24 and a 20-car feature. See C1 championship rules for capacity tests and sporting rules.

Use one shared pit box per team in the first strategy test. If teammates arrive together, queue and show the delay. Check the inherited pit logic for assumptions about pairs of cars. Start with equal base machinery and measure differences from drivers and strategy before introducing manufacturer traits. For a first scoring trial, count the best two finishers per team and the best two per make, including customers. Test incentives and ties before locking the sporting regulations.

## Career and world decisions

**The player controls the workload.** Manage a weekend in detail, hand a programme to its principal, or watch the whole world advance. Return to the same career with the same commitments, relationships and consequences. A standalone spectator save needs no employer.

| Confirmed direction | Design consequence |
|---|---|
| Play as an employee or an owner | Separate the player's identity, employment, ownership and sporting authority. An employee can move between organisations. An owner can hire principals and retain oversight. |
| Run several championships and classes | An organisation operates programmes. Each programme can enter cars in a competition and class for a season. A manufacturer can supply several organisations. C1 is the first playable class. |
| One global calendar | Schedule sessions on one timeline. Detect overlapping assignments for people, cars and shared resources. Delegate unattended races and resolve each result once. |
| Living world | Teams can form, expand, withdraw or go bankrupt. Manufacturers can enter or leave programmes organically and remain in the world after withdrawal. Manufacturer bankruptcy is excluded. |
| Easy, medium and hard finances | Proposed levers are starting reserves, sponsor guarantees and cost pressure. Show the differences at setup. Keep racing physics independent of financial difficulty. |
| Motorsport Manager depth for engineering | Prototype a choice between performance and reliability with design time, manufacturing capacity and a race deadline. Avoid requiring individual factory staff assignments. |
| Custom championships later | Store calendar, eligibility, scoring and sporting rules as versioned competition data. Validate them before exposing an editor. |

**Proposed delegation controls.** Set a standing policy for each programme and override it for an individual weekend. Offer full control, approval for major decisions only, or full delegation. Let the player choose which events interrupt time advancement. Routine updates go into a digest. On returning, show results, commitments, important staff decisions and upcoming deadlines. Never rewind a completed decision when control changes.

## People, relationships and team politics

**Confirmed depth.** Individually simulate drivers, principals, technical directors, chief designers, race engineers, sporting directors and commercial directors. Manage mechanics, factory engineering, marketing and administration as departments. Model personalities, friendships, rivalries, politics, favouritism and grudges. Include hiring, poaching, mentorship, promotions, retirement, succession and movement across programmes. Former staff can eventually found teams.

### First playable example

Two teammates are due to stop on the same lap. The lead engineer has worked with one driver for years. The other was promised priority after losing time in a previous double stack. The player can honour the promise, prioritise the title contender or leave the call to the principal.

1. The principal checks the pit window, traffic, championship priorities and the existing promise. A close call can expose a personal preference. The player can inspect the reasoning.
2. The race engine measures the actual delay. The debrief distinguishes the decision, the outcome and each person's interpretation. A sound call can have a bad outcome.
3. A broken promise affects the driver's trust in the person responsible. Repeated unequal treatment can influence a renewal or transfer request. A single unlucky stop should not create a feud.
4. Later, the driver may ask to work with a trusted engineer again. Granting the request might weaken another programme. The player can delegate the move or negotiate it personally.

### Proposed implementation safeguards

- Give each person a permanent ID, role history, skills, ambitions, contract and current assignments. Store relationships only for people with a relevant connection. Trust can be one-sided.
- Record meaningful events with participants, date, decision maker, reason and consequence. Include quiet positive experiences such as mentoring a rookie or sharing credit for a successful upgrade. Rivalries can coexist with respect.
- Let relationships influence choices such as accepting an offer, sharing credit or requesting a transfer. Keep race pace tied to explicit sporting mechanisms. Never silently slow a car because a driver dislikes a colleague.
- Give delegated principals different priorities within the same budget and authority limits. Send an explanation when they make a consequential choice. Group low-impact stories so the player can advance several months without constant interruptions.
- Keep staff history in the game. Reuse the shared engine's driver market for driver contracts and validate game-side permissions. Avoid processing a transfer twice.

### Prototype and GT racing

The owner selected LMP900 as the second class. The intended series will race LMP900 and GT1 together. Keep class, manufacturer and team distinct on each entry. A mixed race needs one shared track, clock, traffic and overall finish order, with results and points by class. The owner specified dry, flat-out laps on the Daytona road course of about 1:40–1:45 for LMP900 and 1:50–1:58 for GT1. Measure solo flying laps. A start, traffic, a draft or a mistake can change individual race laps. The Daytona trial uses a common chequered flag, then finishes each car at its next crossing. Field size, blue flag distance and race format are provisional. Points remain open.

### Codex delivery order and checks

| When | Smallest useful addition | Pass condition |
|---|---|---|
| M0–M2 | Carry stable person, organisation, programme, competition, class, season and seat IDs through fixtures. Record pit decisions and their authors. | Replacing a driver preserves the seat's paint. Delegating mid-race produces exactly one accepted order per decision. |
| M3–M4 | Add owner and employee permissions, named principals and engineers, delegation, a promise and a relationship history. | In a controlled close call, compare two principals' decisions. Explain any difference. Save and reload before the call and reproduce it. A spectator receives no approval prompts. |
| M5 | Add staff progression, contract offers, three finance presets and a prototype engineering project. | A promoted engineer keeps their history. An employee changing jobs loses former team permissions. The same race setup gives the same result across finance presets. |
| After M6 | Test a second competition using a C1 fixture before adding new art. Then introduce another class, team entry and failure, manufacturer withdrawal and a championship editor in separate increments. | Two races overlap. The player watches one while the other runs under delegation. No person is assigned twice. Both tables and the shared budget reconcile after reload. A withdrawn manufacturer remains eligible to return. |

## C1 championship rules

### Confirmed direction

- Each series sets its own grid size. C1 has 54 entries. Works teams enter three cars, independent teams two.
- Target about 20 distinct makes entered each weekend, counting each make once even when it supplies several teams. Some works teams have no customers. Keep the field varied with organic rotation over time. The creator expects around 40 models by testing. Discover available models from the catalogue and verify liveries separately.
- Practice leads to timed qualifying. The fastest 48 advance. Two qualifying races of 24 each send up to ten finishers automatically, with vacancies transferred to the other heat. The feature alone should take about 12 real minutes to watch.

| Stage | Start | Normally advance | Normally eliminated |
|---|---:|---:|---:|
| Timed qualifying | 54 | 48 | 6 |
| Qualifying race A | 24 | 10 | 14 |
| Qualifying race B | 24 | 10 | 14 |
| Feature | Up to 20 | Final classification | — |

### Confirmed feature eligibility

Finishing a heat is mandatory. Use official finishers after penalties. Exclude retirements even if classified, non-starters and disqualifications. Take up to ten finishers per heat. Transfer vacancies to the next finishers in the opposite heat in order from P11. Leave remaining slots empty. A car can advance from outside the points.

| Finishers A / B | Feature entries A / B | Empty places |
|---|---|---:|
| 24 / 24 | 10 / 10 | 0 |
| 8 / 16 | 8 / 12 | 0 |
| 13 / 9 | 11 / 9 | 0 |
| 8 / 11 | 8 / 11 | 1 |
| 7 / 9 | 7 / 9 | 4 |
| 0 / 20 | 0 / 20 | 0 |

Show P48/P49 in timed qualifying and both P10/P11 and P15/P16 in each heat. Show reserves as provisional until both results are official. Explain why each reserve advanced. Keep a weekend results page for all 54 entries. If the player's entire team is eliminated, offer Watch feature or Simulate to debrief. The world and championship still advance.
- Championship rules select Balance of Performance (BoP) or unrestricted development. Award Drivers’, Teams’, Manufacturers’ and Independents’ championships.

### Proposed first season for testing

**Proposed 20-make roster.** Ten works teams enter 30 cars. Twelve independents enter 24. Give ten independents distinct makes without a works entry and two independents different makes with works entries. This produces eight works-only makes, two with both works and customer cars, and ten customer-only makes. There are 22 teams, 54 entries and 20 manufacturers. Allow these proportions to change with contracts and organic manufacturer rotation. No make is guaranteed a feature start.

**Proposed seeding.** Run qualifying in three groups of 18 under equivalent track conditions, then rank all 54 by best valid lap. Apply penalties before each cut. Seed odd ranks into A and even ranks into B. Alternate automatic qualifiers in finishing order starting with A, skipping missing finishers. Append transfers in finishing order behind all automatic qualifiers. Leave vacancies at the back. Offer automatic simulation of either heat.

**Timing trial.** Test a 36-minute feature at 3× for about 12 real minutes. Nine simulated minutes at 3× per heat adds six real minutes if watching both. Measure final-lap overrun and tune duration. Allow normal speed, fast viewing and pause without changing the result for identical commands.

**Confirmed rewards.** Each qualifying race awards points through P15 at lower values than the feature. Drivers keep their heat points even if eliminated. Weekend prize money reaches P54, including all six entries eliminated in timed qualifying.

**Proposed points scale.** Trial points for finishers only. A double victory earns 55 points.

| Position | Heat | Feature |
|---:|---:|---:|
| 1 | 15 | 40 |
| 2 | 14 | 32 |
| 3 | 13 | 26 |
| 4 | 12 | 22 |
| 5 | 11 | 18 |
| 6 | 10 | 15 |
| 7 | 9 | 12 |
| 8 | 8 | 10 |
| 9 | 7 | 9 |
| 10 | 6 | 8 |
| 11 | 5 | 7 |
| 12 | 4 | 6 |
| 13 | 3 | 5 |
| 14 | 2 | 4 |
| 15 | 1 | 2 |

**Proposed prize allocation.** Pay each entry a guaranteed base plus a placement bonus. Rank feature starters first, then eliminated heat entrants, then the six eliminated in timed qualifying. Rank eliminated heat entrants by official heat position with timed qualifying rank breaking ties. Keep the base payment at P54. Simulate a season of repeated missed features on all three finance settings before setting amounts.

**Team scoring trial.** Count the two highest-scoring cars per team and per manufacturer, including customer cars. Independents compete for a separate team trophy using their team points. Check how often deeper manufacturers benefit from more entries. Confirm whether a separate independent driver award is wanted. Test ties, retirements, team changes and duplicate results.

**Technical rules.** Trial a season-level setting. BoP uses published adjustments to bring model performance closer together while retaining circuit strengths. Unrestricted development leaves earned differences intact. Keep engineering progress stored separately from adjustments. Test both with the same roster, upgrades and seeds. Log which adjustment changed a result and verify financial difficulty does not select the technical rules.

### Capacity proof before the full championship

**M0 fixture.** Use the current 24-slot grids. Test a 54-entry roster without spawning all cars together. Keep permanent entry IDs separate from per-session grid positions. Verify P48 advances and P49 misses, then test all 625 pairs of heat finisher counts from 0 through 24. Unique finalists must equal min(20, finishers A + finishers B). Check transfer order.

**M3 weekend integration.** Check P15/P16 scoring and 54 payments without duplicates. Prevent an empty race launch at zero finalists. Test ties, penalties, disqualifications, missing lap times and a heat with fewer than ten finishers. Save and reload at every cut. Confirm replay, delegation and skipping produce identical fields for identical inputs.

**M2.** The 12 pit boxes remain a separate constraint. As many as 20 different teams can reach the feature. Test a shared stall allocation with queuing and safe release against an expanded pit lane where geometry permits. Check for unfair delays to unrelated teams. Trial no scheduled stops in heats. Do not assume the existing pit configuration works because the cars fit the grid.

## Open design decisions

1. What points scale and prize fund should apply, and should classified retirements score points?
2. If neither heat produces a finisher, should the feature be cancelled or rescheduled?
3. Should the Independents’ trophy reward teams, drivers or both?
4. Which live orders should be available when the player takes over from delegated staff?
