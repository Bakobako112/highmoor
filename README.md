# Highmoor

**Play it: [highmoor.vercel.app](https://highmoor.vercel.app)**

[![Tayra on the champion screen](public/share.jpg)](https://highmoor.vercel.app)

A 3D arena game for the browser. Two watchfires stand on a moor at dusk. Lead your lanterns down the road with a friend at your side, beat the other two champions and put their fire out.

## Champions

- **Tayra, The Void Buffalo.** Juggernaut. Eats a little of everybody she fights, carries people into standing stones, and lets the void out.
- **Marten, The Midnight Hunter.** Assassin. A marten with two tails who climbs standing stones and looks for whoever walked off alone.
- **Tiffany, The Empress of Elegance.** Burst mage. Throws crystal heels, opens storms of clothes, and ends every fight with a fashion show.
- **Laura, The Motion Mage.** Tank mage. Steals motion, gives it away again, and throws everyone around her into the air.
- **Mimi, The Dreamy Gunner.** Marksman. Fires giant kitten paws, turns spells around with a rainbow shield, and dreams up six cats and dogs.
- **Lucia, The Little Wanderer.** Support. A child who heals, grows gardens, and brings fallen friends back.
- **Jessie, The Beast Caller.** Mage. Sends spirit beasts at people, and turns into a dragon.
- **Zella, The Eclipse Accomplice.** Mage. Every spell switches between sun and moon, and both together make an Eclipse.
- **Alina, The Star Baroness.** Mage. Rains stars, shields and heals a friend, and turns enemies on each other.
- **Maren, The Lamplighter.** Marksman. Sets things on fire and vaults away.
- **Oru, The Last Bell.** Tank. A stone giant with a cracked bell in its chest.

The world, the champions, the icons and the sounds are original. Marten, Tiffany, Laura, Mimi, Lucia, Jessie, Zella, Alina and Maren are built from free, public domain human data (see Credits), and dressed by our own code.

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

R opens at level 3. Your hearth heals you and fills your mana. Gold is for the shop. A watchfire barely burns down unless one of your lanterns is near it. Tall heather hides you: enemies only see you from inside it, from very close, or when you attack. After 15 minutes both fires burn low, so no match goes on forever.

## Shop

Press P (or tap your gold). 27 items, six slots. Nine of them are simple parts, and the others are built from those, so parts you carry make the big item cheaper. You can buy and sell at your hearth, or while you wait to come back. Whatever you just bought goes back for the full price until you walk away, later for 70%. "Buy for me" follows the list in `src/sim/items.ts`, the computer players do too.

Everything about an item is in that file: price, parts, numbers and text. The icons are photos of small 3D models, made in `tools/dev/items.js`.

## How it's built

- `src/sim`: the rules. No graphics in here, so it can be tested and the computer can play against itself.
- `src/view`: Three.js. The moor, the models, the effects.
- `src/ui`: health bars, ability buttons, icons.
- `src/match.ts`: connects the three.

`npm test` checks every ability and plays full matches, computer against computer. `npm run balance` plays many of them and shows who wins too often, and `npx vite-node tests/watch.ts alina` shows what one champion does all match long.

## Add a champion

1. Copy `src/sim/champions/oru.ts`. Change the name, lore, stats and abilities, then add it to the list in `src/sim/champions/index.ts`.
2. Give it a body:
   - **Monster:** copy `src/view/models/oru.ts`.
   - **Human:** copy `tools/maren.json`. It sets the face, body, skin, hair and colours. The clothes are in `tools/outfits`. Build it with `tools/build.sh`, then copy `buildMaren` in `src/view/models/people.ts`.
   - **Spirit animal:** add one to `tools/beasts.py`. It melts simple shapes into a body, grows fur and gives it bones (`tools/sculpt.py`). Tayra has a file of her own, `tools/buffalo.py`.
   - **Your own 3D file:** a `.glb` made by an artist also works, if you have the right to use it.
3. Add the new body to `RIGS` in `src/view/stage.ts`.
4. Add five icons to `src/ui/icons.ts`. Draw an svg, or use the address of an image.
5. Got splash art? Set `splash` in the champion file. The champion screen then shows it first, with a switch for the 3D model. Pick the champion's colours in `src/ui/theme.ts`, and say where the face is in the picture. `face.webp` (192×216) and `card.webp` (240×350) go next to the icons.

Only use art you made or have permission to use.

## Credits

- Tayra, Marten, Tiffany, Laura, Mimi, Lucia, Jessie, Zella and Alina: characters, abilities, splash art and icons by Sergi Avlokhashvili
- Human body, face shapes, skeleton, skin, eyes and hair: [MakeHuman](https://github.com/makehumancommunity/makehuman) (CC0)
- Human movement: [CMU motion capture](http://mocap.cs.cmu.edu), converted by B. Hahne (free to use)
- Sky and light: Spruit Sunrise from [Poly Haven](https://polyhaven.com) (CC0)
- Font: Archivo (Open Font License)
- 3D engine: [three.js](https://threejs.org) (MIT)
