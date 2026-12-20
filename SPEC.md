# Kids’ game studio app: one-page design
Dec 19, 2026 · Shelby Moledina

## Pitch
A kid takes one small game from idea to launch the way a real studio does: write requirements, pick an engine, plan the work, stay inside a budget, playtest, fix and ship. The game they planned becomes a real playable game at the end, so every planning choice shows up in what they play. Title: **Tiny Studio**.

The core skill is breaking a project into pieces, sizing them, putting them in order and cutting to fit. The game is the reward and the proof.

## Who it’s for
Kids aged 7 to 9 who like making things and can handle real ideas. The app uses real terms (requirements, scope, milestone, dependency, playtest, cut list), each with one plain line of meaning the first time it appears. Nothing is babyish: engines are spec sheets, the plan is a task board, and decisions have consequences.

One milestone per sitting, about 10 to 15 minutes each, so a whole project runs over a week or two. A parent or teacher can help, but the app never needs one.

## Stage flow
Eleven milestones on one project timeline, in studio order: plan, build a greybox with placeholder shapes, play it yourself, and only then put in real art. Each milestone fills in on the timeline when done.

| # | Milestone | What the kid does | What they learn |
|---|-----------|-------------------|-----------------|
| 1 | Big idea | Pick a game type (runner or collector), write a one-line pitch, say who it’s for | A pitch is one sentence, and a game type sets limits |
| 2 | Requirements | Sort features (jumping, 2 players, 10 levels, music, saving) into must-have and nice-to-have | Requirements are not wishes; must and nice are different |
| 3 | Pick an engine | Compare three spec sheets against their must-haves, pick one and give a reason | Tools fit needs, and every tool has limits |
| 4 | Characters | Define the hero, one obstacle or enemy, and one collectible by what they do: speed, size, rules | A character is a set of gameplay rules first, looks later |
| 5 | Moves and levels | List every move, then lay out 3 levels on a grid with a goal and a difficulty | A complete list is a spec, and difficulty should ramp |
| 6 | UI wireframe | Place score, lives, pause and move buttons as grey boxes; the app flags overlaps and buttons too small to tap | Players need information at a glance on a small screen |
| 7 | Plan and build the greybox | Everything from 4 to 6 becomes cards on the task board; size, order and cut to fit the budget, then watch the build run day by day | Breaking work down, estimating, dependencies, scope |
| 8 | Self-playtest | Play their own greybox, all grey shapes, and log what feels wrong; art stays locked until they log at least one fix | Test the fun before the looks, while changes are cheap |
| 9 | Art and sound pass | Swap placeholders for real art: palette, character parts, background, 3 sound cues; art cards come out of the same budget | Real art goes on things that won’t change; art on untested work is waste |
| 10 | Outside playtest | Three simulated testers play the finished build and give notes drawn from the actual design | Other people find what you can’t see |
| 11 | Fix and launch | Spend what’s left on fixes, then write the store card: name, pitch, screenshot | Shipping means choosing what to fix now and what waits |

The greybox and the final build are the same game in two looks. A before and after view at milestone 9 shows the difference side by side, so the kid sees why the studio waited.

## The three engines
No engine is best; the right one is the one that covers the must-haves for the least cost. A poor fit doesn’t block the kid, it adds “build it yourself” cards to the board later. The engine names are set; the numbers are proposed.

| Engine | Built in | Missing (adds a card) | Setup | Build speed |
|--------|----------|-----------------------|-------|-------------|
| **Sparkplug** | Side view, gravity, jumping, scrolling | 2 players (+3 days), saving (+2 days), more than 5 levels | 1 day | Fast: cards cost as sized |
| **Blockyard** | Top-down grid, collecting, level editor, 2 players on one device | Gravity and jumping (+4 days), music (+1 day) | 1 day | Fast: cards cost as sized |
| **Atlas** | Everything: any view, 2 players, music, saving, 20 levels | Nothing | 3 days | Slow: every card costs 1 extra day |

Sparkplug fits a runner, Blockyard fits a collector, and Atlas fits anything but eats the budget. The trap is choosing Atlas “to be safe” for a small game, which the board makes visible at milestone 7.

## Task board, budget and cut list
The whole project has a budget of 20 days, shown as a row of day blocks. Every card spends from it, greybox and art alike, so overspending on the greybox squeezes the art pass.

- **Cards come from the plan.** Each character, move, level, UI element and art or sound item from milestones 4 to 9 becomes a card, plus engine cards (setup and any “build it yourself” work).
- **Sizing.** The kid sizes every card themselves, small, medium or large (1, 2 or 3 days), because estimating is a core skill the app teaches. Each card has a true size the build reveals, so a big miss runs late on the timeline.
- **Dependencies.** Some cards wait on others: levels wait on moves, art for the enemy waits on the enemy, all art waits on the self-playtest. A waiting card shows what it’s waiting for, and the board refuses an order that breaks a dependency, with a plain reason.
- **Cut list.** When cards don’t fit the budget, the kid moves some to “Not this version” and picks a reason: not a must-have, costs too much, or save for an update. A must-have can’t be cut without going back to milestone 2 and changing the requirements, which teaches what a scope change is.
- **Consequences carry forward.** A poor engine fit adds cards. Skipping fixes from the self-playtest gives worse tester notes at milestone 10. A cut move or level is really missing from the game.

## The game they play
The app assembles a real playable game from the cards in Done, built on two templates (web prototype: HTML5 Canvas/SVG equivalent of SpriteKit):
- **Runner:** the screen scrolls, the hero jumps or ducks past obstacles and grabs collectibles to reach the end of each level.
- **Collector:** top-down on a grid, the hero moves around grabbing items before a timer runs out while an enemy patrols.

What was cut is really gone: no duck card means no duck button, and a cut level means two levels instead of three. Until milestone 9 everything draws as grey shapes. After it, characters are built from a parts kit (body, eyes, colors, accessories) and the backgrounds and sounds come from a small set, with no free drawing.

## Prototype adaptation (Web app playable on iPhone)
- Original v1 target is iOS SwiftUI + SpriteKit, **but for this experiment Shelby asked for a web app prototype she can play on her iPhone** (responsive mobile-first, touch controls, at least 60pt tap targets, browser Web Speech API read-aloud for every line of text, Web Audio API for the 3 sound cues, fully offline-capable / `localStorage` for one saved project at a time, zero accounts/ads/analytics).

## Out of scope for version 1
Other game types (match puzzle is the first candidate for an update), free drawing or importing pictures, real code, online play, sharing or exporting games, cloud sync, more than one saved project, other languages, Mac or Android native apps, and a teacher or parent dashboard.

## Decided (Shelby, Dec 19, 2026)
- Kids size every task card themselves.
- 20-day budget and 10 to 15 minutes per milestone, to tune after the first real playthrough.
- App Store Kids age band 9 to 11.
- Names stay: **Tiny Studio**, **Sparkplug**, **Blockyard**, **Atlas**.
- Free.
- Art unlocks only after at least one logged fix from the self-playtest.
- Match puzzle waits for an update.
