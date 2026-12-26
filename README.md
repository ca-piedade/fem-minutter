# Fem minutter

A five-minute, audio-first Norwegian (Bokmål) trainer for English speakers.

## ▶ [Open the app](https://ca-piedade.github.io/fem-minutter/)

[![Open the app](https://img.shields.io/badge/%E2%96%B6%20Open%20the%20app-ca--piedade.github.io%2Ffem--minutter-2ea44f?style=for-the-badge)](https://ca-piedade.github.io/fem-minutter/)

**Works on phone and computer — free, no install, no account.**

**Status:** 21 units A1–A2, placement test, friend groups.

Prefer offline? Download [`app/fem-minutter.html`](app/fem-minutter.html) (click **Download raw file**) and open it in your browser.

## What's inside

- **21 units, A1–A2:**
  1. Sounds & greetings
  2. Numbers & basic words
  3. Gender: en, ei, et
  4. Present tense
  5. Word order (V2)
  6. Questions
  7. Nouns in full
  8. Past & future
  9. Modal verbs
  10. Adjective agreement
  11. Linked sentences
  12. Everyday scenarios
  13. Meeting people
  14. Restaurant, food & drinks
  15. Supermarket & market
  16. Me & my life
  17. Pets
  18. City & directions
  19. Home & accommodation
  20. Services: bank & post office
  21. Emergencies & pharmacy
- Each unit ends with a short quick check; pass it to unlock the next unit.
- **Vocabulary:** each unlocked unit on the Path has a **Vocabulary** button next to Practice. It opens a list of the unit's new Norwegian words and phrases with English, notes, and a ▶ button to hear each one.
- **Placement test** with an "I don't know" button, or start from scratch as a complete beginner.
- **Side practice decks:** false friends (*gift*, *fart*, *rar*, *eventuelt*, *aktuell*…), pitch accent, V2 word order, numbers, basic directions, and days, months, seasons & Norwegian holidays (6 decks).
- **5-minute sessions** with spaced repetition (a simple SM-2-style scheduler: items you miss come back sooner).
- Exercise types: flashcards (Again / Good / Easy), listening, multiple choice, and word ordering.
- **Audio** through your browser's Norwegian voice, at 3 speeds.
- Card direction: EN → NO, NO → EN, or mixed. Feedback shows the English translation.
- **Play with friends (optional):** join a private group with an invite code and see a weekly leaderboard. Only your display name and weekly points are shared.
- **Save copy / Load copy** to back up your progress or move it to another device.

## Play with friends

Optional, and no account needed.

1. Open **Play with friends** (on the Home or Stats screen).
2. **Create a group:** enter a group name and your display name, then tap **Create group**. You get a 6-character invite code.
3. Share the code with your friends.
4. Friends choose **Join a group**, enter the code and their display name, then tap **Join group**.

You earn 10 points for each correct answer and 20 for passing a unit check. The leaderboard resets every week, Monday to Sunday. Only your display name and weekly points are shared with the group.

## Tips

- Your progress is saved **in this browser only**. Use **Save copy** to keep a backup, then **Load copy** on another phone, computer or browser.
- No sound? Add a Norwegian voice to your device, then reopen the app:
  - **Windows:** Settings › Time & language › Speech › Manage voices › Add voices › Norwegian (Bokmål)
  - **Android:** Settings › Text-to-speech › Google engine › Install voice data › Norsk Bokmål (names vary by phone)
  - **iPhone:** Settings › Accessibility › Spoken Content › Voices › Norwegian

## For developers

The app is a single offline HTML file built from the decks and units. To rebuild it (Python 3.9+, standard library only):

```
python3 tools/build_app.py
```
(Windows: `py tools\build_app.py`)

- Data pipeline: `python3 tools/build_data.py` (Windows: `py tools\build_data.py`) builds English–Norwegian sentence pairs and noun genders from open sources. See [data/README.md](data/README.md).
- Decks and their format: [decks/README.md](decks/README.md).
- Progress, groups/scores design and language review notes: [docs/](docs/).

## Data sources & licence

Open datasets only, with licences checked and credited.

- **Tatoeba** (tatoeba.org): English–Norwegian Bokmål sentence pairs. CC BY 2.0 FR (some CC0). Authors are credited in the data files.
- **Norsk ordbank, bokmål** (Språkbanken, Nasjonalbiblioteket): noun genders and forms. CC BY 4.0.

Details and attribution: [data/README.md](data/README.md).

Code under the MIT licence. Data keeps the licence of its source.
