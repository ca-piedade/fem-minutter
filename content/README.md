# Lesson content

Content for the "Start from zero" path. All text is original writing for this project. Pronunciation hints are approximate. The app reads Norwegian with the browser's nb-NO voice.

Validate with `python3 tools/validate_content.py` (Python 3.9 or newer, no packages).

## Files

| File | What it is |
|---|---|
| `content/units/units.json` | List of units in order |
| `content/units/uNN_slug.csv` | The items of one unit |
| `content/placement.csv` | Placement test |

## units.json

An array of objects with exactly these keys:

```json
{"unit": 1, "slug": "sounds_greetings", "title_en": "Sounds & greetings",
 "title_nb": "Lyder og hilsener", "file": "u01_sounds_greetings.csv",
 "goal_en": "one line", "side_decks": ["pitch_accent.csv"]}
```

`side_decks` lists file names in `decks/` that fit the unit.

## Unit CSV

UTF-8, header row, comma separated, fields with commas or quotes are quoted.

`id,unit,type,prompt_en,answer_nb,options,chunks,audio_nb,note,tags,translation_en`

| Column | Meaning |
|---|---|
| `id` | `u01-001` style, unique, in lesson order |
| `unit` | unit number |
| `type` | `card`, `listen`, `choice` or `order` (below) |
| `prompt_en` | what the learner sees |
| `answer_nb` | the correct answer, in Norwegian (for a few choice items it is a number or a letter list) |
| `options` | for `choice` and `listen`: options separated by `|`. The answer is exactly one of them. The correct option is not always first. |
| `chunks` | for `order`: the pieces of the sentence, separated by `|`, in the correct order. The app shuffles them. |
| `audio_nb` | Norwegian text for text-to-speech. Usually equal to `answer_nb`. Empty when there is nothing to say aloud. Required for `listen`. |
| `note` | short teaching note, shown after the answer |
| `tags` | topics separated by `;` |
| `translation_en` | optional, always the last column. English meaning of the Norwegian answer, shown after the learner answers as "= ...". Filled for `listen`, `choice` and `order` items (units 1 to 16 so far). Leave it empty for `card` items (`prompt_en` is already the English) and for `choice` items whose options are not Norwegian words (numbers, letter lists). For a "choose the best reply" `listen` item write both sides, for example `Hva vil du ha? = What would you like? → Jeg vil gjerne ha en kaffe, takk. = I'd like a coffee, please.` The app shows text that contains `→` as it is, and puts "= " in front of anything else. `tools/validate_content.py` prints a warning, not an error, when a listen, choice or order item in units 1 to 6 with a Norwegian answer has no `translation_en`. |

Types:

- `card`: show `prompt_en`, reveal `answer_nb`, the learner rates themselves. The app has a direction switch (EN → NO, NO → EN or Mixed, saved in the browser): with NO → EN it shows `answer_nb` with a play button and reveals `prompt_en`. The same switch works on the false-friends deck (`english_meaning` and `norwegian`).
- `listen`: play `audio_nb`, the learner picks from `options`. The prompt is either "what do you hear" (the answer is the spoken text) or "choose the best reply" (the answer is a fitting reply).
- `choice`: show `prompt_en`, pick from `options`.
- `order`: put `chunks` in order. Joining the chunks with spaces gives `answer_nb`, apart from punctuation (commas and final punctuation are not in the chunks).

Each unit has 40 to 80 items, from easier to harder. The **last 8 items** carry the tag `check`. They are the quick check: 6 of 8 correct unlocks the next unit.

## placement.csv

`id,unit,skill,question_en,audio_nb,options,answer`

26 items, 2 to 3 per unit for units 1 to 12, easiest first. Later units, such as the scenario units after Unit 12, have no placement items. `options` are separated by `|`, `answer` equals one option exactly, `audio_nb` is empty when there is nothing to play. Unit means the unit the question belongs to: the first unit where a learner gets one wrong is a good place to start.

## Credits

Original content, covered by the repository's MIT licence. Sentence examples drawn from Tatoeba or Norsk ordbank would be credited in `data/README.md`. This content does not copy any course or app.
