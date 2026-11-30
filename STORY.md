# Labubu Brawler: story outline

## Premise

Last year a strange panic spread online: some people decided the fuzzy, grinning monsters were demons in disguise, even "Pazuzu in plush form." It was nonsense, but somebody was profiting from the fear.

That somebody is **The Counterfeiter**. He floods the city with crooked-toothed knockoffs (the **Fakes**) and pumps out scary headlines to go with them. The more people fear the real monsters, the more "blessed" fakes he sells.

The game's point is simple: **the hero is not Satan.** They are a joyful, mighty little warrior, a force to be reckoned with. The satire targets the rumor, the panic and the guy profiting from it, not anyone's faith.

## Cast

| Character | Role | Play style |
| --- | --- | --- |
| **Mochi** (pink) | All-rounder | 3-hit combo, **Joy Wave**: a crescent of happy light that sweeps the lane |
| **Pip** (mint) | Speedy | Fast 4-hit combo, low health, **Zoomies**: a blur-dash through everything |
| **Cocoa** (cocoa) | Heavy hitter | Slow 2-hit haymakers, lots of health, shrugs off light hits, **Ground Pound** shockwave |
| **Bramble** (blue) | Long reach | Longest reach, highest jump, **Twister**: a multi-hit spin that pulls enemies in |
| **Fakes** | Grunts of the rumor | Grunt (punch / low sweep), Thrower (straight or lobbed boxes), Hopper (pounce), Guard (cardboard shield, must be broken), Heavy (slam shockwave) |
| **The Counterfeiter** | Villain, stage 3 boss | Top hat, monocle, charges and slams, throws box volleys, gets faster at half health |
| **The Rumor Engine** | Final boss | A giant horned "demon" machine he built to make the rumor look real |

Shared moves: double-tap to sprint, sprint + attack for a guard-breaking rush, jump kick, and **Joy Sparks** (homing shots that cost a little Joy). Joy fills as you land hits and slowly on its own; specials cost 40 Joy, or a bit of health if the meter is low.

## Stage 1: Night Market

- **Title card:** the panic, the rumor, the fakes flooding the market. One little monster has had enough.
- **Opening:** the crowd runs from the hero. *"Do I really look like a demon?"*
- **Mid-stage:** a Fake hawks "blessed knockoffs." *"Blessed? Your teeth are on sideways."*
- **Late:** *"The boss says you're Pazuzu's cousin!"* / *"I don't even have wings. Just very good ears."*
- **New enemies:** Grunt, Thrower, Hopper, then a Heavy.
- **Exit:** follow the crooked teeth.

## Stage 2: Toy Factory

- **Title card:** the fakes are made here. So are the rumors (one conveyor makes knockoffs, the other prints scary headlines).
- **Opening:** posters everywhere: FUZZY MEANS FIENDISH.
- **Guards debut:** *"Don't look directly at the demon grin!"* / *"It's a smile. You should try one sometime."*
- **Reveal:** *"Every scary headline sells ten more fakes!"* The panic is a sales pitch.
- **Exit:** the orders all come from a tower on the roof.

## Stage 3: Rooftop Showdown

- **Title card:** the Counterfeiter plans his biggest broadcast yet.
- **Opening:** his broadcast: *"The fuzzy one is a demon! Stay inside and buy my fakes!"* / *"Not Satan. Not scared. Coming up."*
- **Boss:** The Counterfeiter. *"You can't fight a good rumor, little demon!"* / *"I'm not a demon. I'm a warrior. And I'm having fun."* At half health: *"Stop smiling! It's ruining the brand!"*
- **Exit twist:** *"Every rumor needs proof... so I built one. Meet your demon!"*

## Stage 4: The Rumor Engine (final boss)

- **Title card:** a colossal horned machine built to look exactly like the demon from the rumors. It fills the right side of the screen: a skull-like TV head with screen eyes and a hinged jaw, megaphone horns, smoking stacks, and an armored hull with a broadcast core behind shutters.
- **The hatch:** a door marked FAKES in its hull opens every few seconds and a fresh Fake marches out onto the floor.
- **Phase 1:** break both **claws** (punch them while they're slammed into the floor) and both **megaphone horns** (the upper one is only reachable with Joy Sparks). Dodge the mouth laser that sweeps a lane, and the lobbed "rumor orbs."
- **Phase 2:** the head slumps, the shutters blow open, and you hit the **core** with everything.
- **Victory:** a short fanfare plays as the machine shakes itself apart.

## Resolution (two title cards)

1. The Rumor Engine shudders and falls silent; the broadcast goes quiet for the first time in a year. The Counterfeiter crawls out of the wreckage, hat crumpled, monocle cracked: *"It was never about demons. Fear just sells."* (Art: the hero standing over the dazed Counterfeiter, his top hat in the dust.)
2. The next night the market lanterns come back on and kids line up to meet the real monsters, toothy grins and all. *Not a demon. Not Pazuzu. Not Satan. Just a mighty little warrior who won with joy.* (Art: all four heroes celebrating under the lanterns.)

Then the victory screen: **NOT SATAN. JUST MIGHTY.**

## Where it lives in code

- Title-card text, dialogue scripts and wave lists: `packages/game/src/levels.js` (`card`, `script`, `ENDING`, `TAUNTS`, `QUIPS`).
- The page can follow the story through the `story-card` and `dialogue` events.

## Ideas for later

- A short cutscene with the Counterfeiter unmasked after the Rumor Engine falls.
- Hero-specific dialogue lines (Cocoa is gruff, Pip talks fast).
- A secret fifth character unlocked by beating the game without continues.
