# Fem minutter

A five-minute, audio-first trainer for English speakers learning Norwegian (Bokmål), built for busy adults.

Most apps teach vocabulary. Fem minutter goes after the things English speakers actually struggle with:

- **Pitch accent** – minimal pairs that differ only in melody (*tanken* "the tank" vs *tanken* "the thought").
- **æ, ø, å** – short sound drills, slow then natural speed.
- **Noun gender** – *en*, *ei*, *et*, learned by sound and colour.
- **V2 word order** – the verb comes second (*I dag spiser jeg fisk*).
- **False friends** – *gift*, *fart*, *rar*, *brav*, *eventuelt*, *aktuell*...
- **Listening** – a speed ladder (slow, normal, fast) and a hands-free mode.

Sessions last five minutes and use spaced repetition (FSRS).

## How to try it (offline, no install)

The app is bundled as a single offline HTML file: [`app/fem-minutter.html`](app/fem-minutter.html).

1. Open [`app/fem-minutter.html`](app/fem-minutter.html) on GitHub and click **Download raw file** (top right of the file view).
2. Double-click the downloaded `fem-minutter.html` file to open it in Chrome or Edge. No server, npm, or install needed.
3. For Norwegian audio on Windows: *Settings › Time & language › Speech › Manage voices › Add voices › Norwegian (Bokmål)*, then reopen the file.

To rebuild the HTML file after editing decks or units (Python 3.9+, standard library only):

```
python3 tools/build_app.py
```
(Windows: `py tools\build_app.py`)

## Status

Early work in progress.

Done:

1. Three starter decks in `decks/`: false friends, pitch-accent pairs, V2 word order (50 cards each).
2. Data pipeline in `tools/build_data.py` (Python): English–Norwegian sentence pairs and noun genders from open sources. See [data/README.md](data/README.md).

Planned next:

3. Offline web app (React + Vite, installable PWA), hosted on GitHub Pages.

## Stack

Python for data, React + Vite for the app, the browser's built-in Norwegian voice for audio. No server, no accounts, no paid APIs.

## Data sources

Open datasets only, with licences checked and credited before use.

- **Tatoeba** (tatoeba.org): English–Norwegian Bokmål sentence pairs. CC BY 2.0 FR (some CC0). Authors are credited in the data files.
- **Norsk ordbank, bokmål** (Språkbanken, Nasjonalbiblioteket): noun genders and forms. CC BY 4.0.

Exact URLs, licences, attribution and how to rebuild the data: [data/README.md](data/README.md). Quick start: `python3 tools/build_data.py` (Windows: `py tools\build_data.py`).

## Licence

Code under the MIT licence. Data keeps the licence of its source.
