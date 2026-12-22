# Progress

Last updated: 22 December 2026 (Lisbon time).

App: Xana approved starting the app on 22 Dec (Christmas sprint).

## Path: "Start from zero"

Units 7 to 11 are proposed titles and can change.

- [x] 1. Sounds & greetings (50 items)
- [x] 2. Numbers & basic words (50 items)
- [x] 3. Gender: en, ei, et (49 items)
- [x] 4. Present tense (49 items)
- [x] 5. Word order, V2 (44 items)
- [x] 6. Questions (49 items)
- [ ] 7. Negation and adjectives (proposed)
- [ ] 8. Past tense (proposed)
- [ ] 9. Modal verbs: kan, vil, skal, må (proposed)
- [ ] 10. Time, days and daily routine (proposed)
- [ ] 11. Prepositions and A2 review (proposed)
- [x] Placement test (14 items, units 1 to 6; extend when units 7 to 11 exist)

## Scenarios (proposed)

- [ ] Introducing yourself
- [ ] Café and shop
- [ ] Transport and directions
- [ ] Doctor and pharmacy
- [ ] Phone and email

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
| Placement | 14 |
| Side decks | 150 |
| **Total** | **455** |

Checks: `python3 tools/validate_content.py` and `python3 tools/validate_decks.py` both pass.
