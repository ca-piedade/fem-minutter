# Progress

Last updated: 22 December 2026 (Lisbon time). Content for units 1 to 12 is complete.

App: Xana approved starting the app on 22 Dec (Christmas sprint).

## Path: "Start from zero"

Units 1 to 6 are the A1 core. Units 7 to 11 take it to A2. Unit 12 practises everything in everyday situations.

- [x] 1. Sounds & greetings (50 items)
- [x] 2. Numbers & basic words (50 items)
- [x] 3. Gender: en, ei, et (49 items)
- [x] 4. Present tense (49 items)
- [x] 5. Word order, V2 (44 items)
- [x] 6. Questions (49 items)
- [x] 7. Nouns in full (50 items)
- [x] 8. Past & future (50 items)
- [x] 9. Modal verbs (49 items)
- [x] 10. Adjective agreement (50 items)
- [x] 11. Linked sentences (49 items)
- [x] 12. Everyday scenarios: café, shop, transport, small talk at work, phone, doctor (50 items)
- [x] Placement test (26 items, 2 to 3 per unit, units 1 to 12)

## Side decks

- [x] False friends (50 cards)
- [x] Pitch accent (50 cards)
- [x] V2 word order (50 cards)

## Data

- [x] Tatoeba sentence pairs and noun genders (`tools/build_data.py`)

## App

- [ ] App (React + Vite PWA): in progress by another worker, see `app/`
- [ ] Hosting on GitHub Pages (needs Xana's approval before the repo goes public)

## Running card totals

| Part | Items |
|---|---|
| Units 1 to 6 | 291 |
| Units 7 to 12 | 298 |
| Placement | 26 |
| Side decks | 150 |
| **Total** | **765** |

Some Norwegian items carry "verify" in their note, because their wording or tone should be checked by a native speaker before release. See `content/` (search for "verify").

Checks: `python3 tools/validate_content.py` and `python3 tools/validate_decks.py` both pass.
