# Side practice decks

Six side practice decks for **Fem minutter**, English to Norwegian Bokmål. The three starter decks have 50 cards each; the numbers deck has 60, the directions deck has 46 and the calendar deck has 70.
Plain CSV files, UTF-8, with a header row. Commas inside a field are quoted. Several values in one field (tags) are separated by `;`.

| File | What it trains |
|---|---|
| `false_friends.csv` | Norwegian words that mislead English, German and Portuguese speakers |
| `pitch_accent.csv` | Tonal accent 1 versus accent 2 (Urban East Norwegian) |
| `v2_word_order.csv` | Verb-second word order, subordinate clauses and questions (A1 to A2) |
| `numbers.csv` | Numbers 0 to 20, tens, compound numbers, hundreds and thousands, ordinals, dates, clock times, prices and phone numbers |
| `directions.csv` | Left and right, straight ahead, up and down, in and out, positions, distances and compass points |
| `calendar.csv` | Days of the week, months, seasons and Norwegian public holidays, with useful phrases and greetings |

## Columns

### false_friends.csv
- `id`: card id (ff01 to ff50)
- `norwegian`: the Norwegian word
- `english_meaning`: what it really means
- `looks_like`: the English (EN), German (DE) or Portuguese (PT) word it resembles, with that word's meaning
- `trap_note`: why it misleads, and the right word for the false meaning
- `example_nb`, `example_en`: an example sentence and its translation
- `tags`: word class, languages involved, topic

### pitch_accent.csv
- `id`: card id (pa01 to pa50)
- `word`: the word to listen to
- `accent`: `1` or `2`
- `meaning_en`: meaning in English
- `pair_id`, `pair_word`, `pair_meaning_en`: filled only for the **three true minimal pairs** (bønder/bønner, tanken/tanken, hender/hender). Blank for all other cards.
- `example_nb`: example sentence
- `note`: the rule behind the accent, plus any caution
- `tags`: `minimal-pair` or `contrast`, accent, word type. Items to check carry `verify`.

True minimal pairs are rare. The other 44 cards are honest contrast cards: one-syllable stem plus ending gives accent 1, compounds and many two-syllable words give accent 2. They are not minimal pairs.

### v2_word_order.csv
- `id`: card id (v201 to v250)
- `english`: the English sentence
- `norwegian_correct`: the correct Norwegian sentence
- `common_wrong`: a typical learner mistake (English or German word order)
- `chunks`: the correct sentence cut into blocks, separated by `|`, in the right order. Use for drag-to-order exercises.
- `rule_note`: the rule in one or two short sentences
- `tags`: `fronted-adverbial`, `fronted-object`, `fronted-clause`, `subordinate`, `negation`, `question`, `modal`, `DE`

### numbers.csv, directions.csv and calendar.csv
- `id`: card id (nu01 to nu60 for numbers, di01 to di46 for directions, ca01 to ca70 for calendar)
- `norwegian`: the Norwegian word or phrase (the answer when the card is shown EN → NO)
- `english`: the English meaning or prompt
- `note`: a short note, for example a spelling, an older form or the difference between movement and location. May be blank.
- `example_nb`, `example_en`: a short example sentence and its translation
- `tags`: topic

In the app these three decks are ordinary flashcards, and the card direction switch (EN → NO, NO → EN or Mixed) works on them.

## How to test the cards

**In Excel or Google Sheets**
1. Open the CSV. In Excel use Data, From Text/CSV, and choose UTF-8 so æ, ø and å display correctly. In Google Sheets use File, Import, Upload.
2. Hide the answer columns and test yourself, for example show only `english_meaning` and guess `norwegian`.

**In Anki (basic notes)**
1. File, Import, choose a CSV file.
2. Set the field separator to Comma and leave "Allow HTML in fields" unticked.
3. Note type: Basic. Map Field 1 to the front and Field 2 to the back (or choose another pair of columns). Anki lets you map the other columns to extra fields, or ignore them.
4. Suggested fronts and backs:
   - false_friends: front `norwegian`, back `english_meaning`
   - pitch_accent: front `word` plus `meaning_en`, back `accent`
   - v2_word_order: front `english`, back `norwegian_correct`
   - numbers, directions and calendar: front `english`, back `norwegian`
5. Click Import.

**Validate the files** (optional): `python3 tools/validate_decks.py` from the repo root. It needs only Python 3.

## Pitch accent: check by ear

Pitch accent differs by dialect. These cards describe Urban East Norwegian (Oslo area). Items with `verify` in the note or tags are less certain and should be checked by ear, for example against NB Uttale or recordings of native speakers. The browser voice (nb-NO) may not reproduce the accent perfectly, so use native audio for the true minimal pairs too.

## Content and licence

All card content is original and was written for this project. It was not copied from any course, textbook or app. The decks are covered by the repository's MIT licence (see `LICENSE`, Copyright (c) 2026 Xana).
