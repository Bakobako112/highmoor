# Highmoor

A 3D arena game for the browser. Two watchfires stand on a moor at dusk. Lead your lanterns down the road, beat the other champion and put their fire out.

The world, the champions, the icons and the sounds are original. Maren is built from free, public domain human data (see Credits), and dressed by our own code.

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
2. Give it a body:
   - **Monster:** copy `src/view/models/oru.ts`.
   - **Human:** copy `tools/maren.json`. It sets the face, body, skin, hair and clothes. Build it with `tools/build.sh`, then copy `buildMaren` in `src/view/models/people.ts`.
   - **Your own 3D file:** a `.glb` made by an artist also works, if you have the right to use it.
3. Add the new body to `RIGS` in `src/view/stage.ts`.
4. Add five icons to `src/ui/icons.ts`. Draw an svg, or use the address of an image.
5. Got splash art? Set `splash` in the champion file. Without it, the champion screen shows the 3D model.

Only use art you made or have permission to use.

## Credits

- Human body, face shapes, skeleton, skin, eyes and hair: [MakeHuman](https://github.com/makehumancommunity/makehuman) (CC0)
- Human movement: [CMU motion capture](http://mocap.cs.cmu.edu), converted by B. Hahne (free to use)
- Sky and light: Spruit Sunrise from [Poly Haven](https://polyhaven.com) (CC0)
- Fonts: Grenze and Alegreya Sans (Open Font License)
- 3D engine: [three.js](https://threejs.org) (MIT)
