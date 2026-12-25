# Highmoor

A 3D arena game for the browser. Two watchfires stand on a moor at dusk. Lead your lanterns down the road, beat the other champion and put their fire out.

Everything in it is original: the world, the champions, the icons, the models and the sounds are all made in code.

```bash
npm install
npm run dev
```

## Controls

| | |
| --- | --- |
| Right-click or tap | Move, or attack what you clicked |
| Q W E R | Hold to aim, let go to cast |
| A | Attack the nearest enemy |
| S | Stop |
| Mouse wheel | Zoom |
| Esc | Pause |

R opens at level 3. Your hearth heals you. A watchfire barely burns down unless one of your lanterns is near it.

## How it's built

- `src/sim`: the rules. No graphics in here, so it can be tested and the computer can play against itself.
- `src/view`: Three.js. The moor, the models, the effects.
- `src/ui`: health bars, ability buttons, icons.
- `src/match.ts`: connects the three.

`npm test` checks every ability and plays full matches, computer against computer.

## Add a champion

1. Copy `src/sim/champions/oru.ts`. Change the name, lore, stats and abilities, then add it to the list in `src/sim/champions/index.ts`.
2. Copy a model from `src/view/models` and add it to `RIGS` in `src/view/stage.ts`.
3. Add five icons to `src/ui/icons.ts`. Draw an svg, or use the address of an image.
4. Got splash art? Set `splash` in the champion file. Without it, the champion screen shows the 3D model.

Only use art you made or have permission to use.
