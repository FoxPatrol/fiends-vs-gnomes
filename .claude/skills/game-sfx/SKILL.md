---
name: game-sfx
description: Make, change or replace sound effects for Fiends vs Gnomes and wire them into the client - spells, hits, towers, buildings, creatures, UI cues, loops. Holds the game's sound taste, which sound source to use (field recordings, Surge XT, ElevenLabs, synthesis), the license rules of this public repository, and every file a new cue touches. Use whenever the user asks for a sound, a sound pack, or says a sound is bad.
---

# Sound effects for Fiends vs Gnomes

The `sfx-skill:sound-effects` skill makes the sounds. Load it first and follow its workflow. This file adds only what is special to this game. How sound plays in the client is in `docs/sound.md`.

## The taste

- **World:** a dark storybook. Gnomes are wood, stone, iron, rope and small clockwork. The Fiend is big, low, breath and claws. Never sci-fi zaps, 8-bit chips or clean digital beeps.
- **Key:** tonal parts use D major, the key of the music (`glade.mp3`). Defeat turns to D minor. Knocks and hits are tuned by material, not by key.
- **Room:** reuse `SPACE`, `TIGHT` and the `level` and `style` values from `audio-source/sfx/build.py`, so a new set matches the old one in room and loudness.
- **Length:** a sound heard many times a minute (claws, tower shots) is under 0.4 s, soft on top, with 4 variants. A spell is 0.5 to 1.5 s. Only match events (hunt start, win, lose) are longer.
- **Spells:** each spell needs its own shape, recognizable with closed eyes. Match the in-world effect: read the spell in `game-design.md` and its drawing in `src/client/` first. The wind-up lasts the cast time from `src/shared/balance.ts`, and the release is a separate, sharper sound.
- **No attack warning.** `game-design.md` forbids a warning sound when a player is attacked.

## Choose the source

| The sound is | Start from |
|---|---|
| Real: wood, stone, metal, rope, steps, animals, fire, wind | FSD50K field recordings (CC0) |
| Magic, shimmer, drones, anything that moves and rings | Surge XT |
| Something no recording has: a creature, an odd texture | ElevenLabs, as one layer |
| Short clicks, knocks, low weight under a hit | synthesis (`sfxkit`) |

Best results stack two or three sources: a recorded transient, a body, and a tail.

## License rules

The repository is public, so a file in it is a file we give away.

- **FSD50K and Surge XT output:** free to use, no credit needed. The plugin's `fsd50k-dev` and `fsd50k-eval` packs hold only the CC0 clips. The full FSD50K dataset from elsewhere has other licenses, so don't add clips from it.
- **ElevenLabs:** its [terms](https://elevenlabs.io/creative-terms) (Exhibit 4, section 2, read 2026-12-28) allow Output only combined with other material, and forbid offering it as isolated audio files or in a sound collection. So:
  - Never ship an ElevenLabs sound alone. It is always one layer among others that are clearly heard.
  - Never commit the raw files. `eleven.py` saves them outside the repository.
  - Work by the free-tier terms: the game must stay non-commercial and credit ElevenLabs. The credit is `TEXT.help.credits`. Remind the user if they plan to earn money with the game.
- **Packs from the user:** ask for the license, and refuse any that forbids sharing the files.

## ElevenLabs

```bash
python3 .claude/skills/game-sfx/scripts/eleven.py fiend-roar "Huge beast roars once in a stone cave, close, wet breath" --seconds 2
```

- The key is in `~/.config/elevenlabs.key`. Never print it, pass it as an argument or ask the user to paste it in chat.
- It costs 40 credits for each second. Before the first paid call of a set, tell the user the count of sounds and total credits, and wait for a yes.
- Describe the action, the place and the mood, not a category. Name one event, since exact repeat counts are not always followed. Make 2 or 3 takes by running it again: files are numbered.
- It prints the plugin command that imports the files as the pack `elevenlabs`. After that they are `sample` layers like any other.

## Surge XT

It needs `fluidsynth` (`sudo apt install fluidsynth`, which the user runs) and this setup, once:

```bash
M=$(ls -d ~/.claude/plugins/cache/music-skill/music-skill/*/skills/music-production | sort -V | tail -1)
python3 -m venv ~/.music-skill/venv
~/.music-skill/venv/bin/python -m pip install -r "$M/requirements.txt"
~/.music-skill/venv/bin/python "$M/scripts/bootstrap.py" --system --runtime ~/.music-skill/runtime --config ~/.music-skill/local-config.json
```

Then run the plugin's `sfx.py` with `~/.music-skill/venv/bin/python`, `--music-skill "$M"` and, for `doctor` and `render`, `--config ~/.music-skill/local-config.json`. Commit the `surge_takes` folder with the set: without it nobody can render the same sound again.

## Workflow

1. **List the cues.** One line for each: event, length, how often it is heard, source, layers. Show the list to the user before you make more than three sounds.
2. **Build.** Write `audio-source/sfx/<set>.py`, which saves `<set>.sfx.json` beside it. Copy the shape of `build.py`. Change the script, never the WAV files.
3. **Render** into `audio-source/sfx/render_N` (ignored by git). Read the flags and traits, and fix what is off.
4. **The user listens.** You can't hear. Give them a link to `audition.html` that opens in the browser with one click (see "Working with the user") and wait for their keep, change or drop. Never say a sound is good. Repeat until they keep it.
5. **Export** with `--target web --formats wav`, and copy only the kept files into `src/client/sounds/` as `cue_NN.wav`. Every player downloads all of them at the start, so keep a cue under about 150 KB, and use MP3 for anything longer than 3 seconds.
6. **Wire it** (see "Every place a new cue touches"), then run `npm run verify`.

## What we learned

From the Recall dig and climb (`audio-source/sfx/fiend_recall.py`), the first spell sounds the user approved. Copy that script for the next spell.

**Time the sound to the animation first.** Find the drawing's constants in `src/client/consts.ts` (for Recall, `DIG`) and put every hit on them, as named times at the top of the script. The user asked for four swipes, but the game draws three digs, and three is what shipped. Tell the user about such a mismatch before you build. A spell with a start and an end on screen gets two cues, one for each.

**Let the material lead, not the creature.** The user chose the version without a growl, then asked for more dirt and sand. Ask what the thing touches (dirt, wood, rope, stone) and make that the loudest group. The creature shows in weight, rhythm and pitch.

**Build one hit from these parts, all peaking on the same moment:**

| Part | Recall's version |
|---|---|
| Bite, 10 to 40 ms | ElevenLabs claws, low-passed at 3 kHz, about as loud as the dirt step |
| Body | a dirt footstep, a gravel step and a boot in soil, each pitched down 300 to 900 cents |
| Drag, about 0.2 s | a wheel throwing gravel, band-passed |
| Loose grains | `sand()` in the script: 30 to 110 noise ticks of 4 to 12 ms that thin out |
| Weight | `thump`, kept well under the rest |

Repeated hits must grow: each one lower, longer and 1 to 3 dB louder. End with the material settling.

**Traps in making it:**

- **The first draft is too boomy.** Drafts came out with a centroid near 250 to 360 Hz. The approved sounds sit near 700 Hz, with about 30 to 40% of their energy in the low band (`check render_N --traits`). Cut the thumps and boots before you add treble.
- **You can't hear, so read the shape.** Print the level every 20 ms and each layer's `peak_db` from `resolved.json`. Hits should stand about 10 dB above the gaps between them. A layer more than 15 dB under the loudest does nothing: raise it or delete it.
- **Library recordings hide things.** The gravel wheel has an engine under it, so band-pass it. A boot step longer than 0.1 s can bring in the next step. Look with `samples --events` and `--map` before you use one.
- **The library has no digging, shovel, sand or rubble.** Search for steps, gravel, soil and tearing instead.
- **ElevenLabs gave one clean hit for a prompt that asked for many.** That is the better result: place it with `lands()`, alternate two takes, and lower each one a bit more. A 1.5 s request held about 0.2 s of claws.
- **The `click` flag** on a late sand grain is expected. Anywhere else, fix it.
- **Add new sounds after the old ones** in a script that uses a seeded `rng`, or the old ones change. Compare the exported WAV with the shipped one using `cmp`.

**Working with the user:**

- Put two to four versions on one page, each different in one way (with or without a growl, recordings or ElevenLabs). They pick fast and say what is missing.
- Give the audition page as a clickable `http://` link, never as a path to copy: a file link opens the HTML as text in the editor. Serve the renders in the background with `python3 -m http.server 5391 --bind 127.0.0.1 --directory audio-source/sfx` (another port if it is taken), check that the page answers, and write `[Open the audition page](http://localhost:5391/render_N/audition.html)`. Keep the server up until they choose, then stop it.
- Add a `flows` entry for sounds that play in a row.
- Keep the last render they heard until they choose.

**Wiring a cast** (see the Recall loop in `listen()`):

- Play the first cue on a new `cast`, and the second on a fresh result (`arrival` for Recall). Skip a cast that began before the unit came into view.
- Keep the function that `play()` returns, and call it when the cast ends without its result, so an interrupted spell goes quiet. A stun or boarding a cart interrupts a cast. A move order does not.
- Take the spell out of the generic `magic` cue in `listen()` once it has its own sound.
- Two casts at once need a stop function each, kept by unit id.

## Every place a new cue touches

- `src/client/sounds/`: the files. `cue_01.wav` and `cue_02.wav` are variants of `cue`.
- `src/client/sound.ts`: the name and gain in `gains` (`PACK_GAIN` for a leveled set), and the `play()` call in `listen()`.
- `src/client/consts.ts`: the minimum gap between plays, as a named constant.
- `tools/roles.ts`: the exact count of sound files. Update the same count in `docs/testing.md`.
- `docs/sound.md`: the cue list and what triggers it.

Traps:

- **A sound can leak.** Trigger it only from what the snapshot holds, and only within `HEARING_RANGE` of the camera or for the player's own units. Never add a snapshot field just for a sound without a fog filter in `Game.view`.
- `play()` already shifts the pitch a little each time, so variants must differ in more than pitch.
- To replace a cue, delete its old files too, or both keep playing at random.
