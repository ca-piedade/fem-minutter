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

## Status

Early work in progress. Planned next:

1. Data pipeline (Python): English–Norwegian sentence pairs and noun genders from open sources.
2. Three starter decks: false friends, pitch-accent pairs, V2 word order.
3. Offline web app (React + Vite, installable PWA), hosted on GitHub Pages.

## Stack

Python for data, React + Vite for the app, the browser's built-in Norwegian voice for audio. No server, no accounts, no paid APIs.

## Data sources

Open datasets only, with licences checked and credited before use.

## Licence

Code under the MIT licence. Data keeps the licence of its source.
