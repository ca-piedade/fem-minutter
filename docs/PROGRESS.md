# Progress

Last updated: 22 December 2026 (Lisbon time). Content for units 1 to 12 is complete. The app has a card direction switch and English translations in feedback.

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

- [x] App: single offline HTML file, `app/fem-minutter.html` (built with `tools/build_app.py`)
- [x] Hosting on GitHub Pages (root `index.html` redirects to the app)

## Direction switch and translations (22 Dec 2026)

- [x] Card direction switch on the session screen: EN → NO, NO → EN or Mixed. Saved in the browser (`settings.direction`). Works on unit cards and on the false-friends deck. Spaced repetition stays per item, not per direction.
- [x] New last column `translation_en` in every unit CSV. Filled for listen, choice and order items with a Norwegian answer: 93 items in units 1 to 6 and 88 in units 7 to 12 (181 in all). Shown after answering as "= ...". Reply-type listen items show both lines (question and reply).
- [x] `tools/validate_content.py` accepts the column and warns (does not fail) when a listen, choice or order item in units 1 to 6 has no translation.

- [x] Placement test: every question now has an "I don't know" button (added by the app, not in `placement.csv`). It counts as unanswered for that unit, shows "No problem, we'll cover this" instead of a wrong-answer message, and moves on. Answering "I don't know" to everything suggests Unit 1.

## Save and load copy (22 Dec 2026)

- [x] The Stats card is now "Save your progress", with a plain-language help line and the buttons "Save copy" and "Load copy". The file is still `fem-minutter-progress-YYYY-MM-DD.json`. Reset is unchanged.
- [x] "Load copy" asks "This replaces your current progress. Continue?" first. Cancelling changes nothing and the same file can be chosen again.
- [x] The date of the last saved copy is stored as `lastExport` (YYYY-MM-DD). A small muted line at the bottom of the home screen shows "Last saved copy: today / N days ago" or "No saved copy yet", with a link to the save section. It only shows once the learner has some progress.

## New-user clarity (22 Dec 2026)

- [x] Entry screen (no progress yet): small muted line "Already started on another computer or browser? Load your saved copy." The link opens the Load copy file picker, with the same checks and confirmation. After loading, the user lands on the normal home screen.
- [x] One-time notice at the end of the first completed session, with "Save copy now" and "Got it". Stored as `seenSaveNotice` in the saved state and in copies. A copy that already has it set will not show the notice again. Older data without the flag counts as seen if the user already has progress.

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
