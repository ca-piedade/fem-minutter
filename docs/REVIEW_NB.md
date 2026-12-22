# Norwegian Bokmål Content Review Log

Date: 2026-12-22
Scope: All 589 unit items (`content/units/u01..u12_*.csv`), 26 placement items (`content/placement.csv`), and 150 deck cards (`decks/false_friends.csv`, `decks/pitch_accent.csv`, `decks/v2_word_order.csv`).

## Free Authoritative Sources Consulted
- **Bokmålsordboka** (University of Bergen / Språkrådet, `ordbokene.no` / `ord.uib.no/api`) — spelling, gender, inflections, definitions.
- **Det Norske Akademis ordbok (NAOB)** (`naob.no`, including `naob.no/uttale-veiledning`) — pronunciation and pitch-accent (tonem 1 `´` vs tonem 2 `` ` ``) for standard Eastern Norwegian.
- **Store norske leksikon (SNL)** (`snl.no/tonelag`, H. G. Simonsen & R. Theil, University of Oslo) — tonem rules and canonical minimal pairs.
- **Tatoeba** (local `data/sentences_eng_nob.csv`) — everyday usage checks.

## Verdict on the 8 Flagged (`verify`) Items
All 8 `verify` flags were resolved and removed:

1. **`pa02` — `bønner` (beans, accent 2):** **Confirmed correct (accent 2).** Verified in SNL (`bønder – bønner` canonical minimal pair) and NAOB (`bønne` `[bø`n:ə]`, tonem 2). Note refined to clarify that plural of `bønn` (prayers) has accent 1, like `bønder`.
2. **`pa38` — `fotballkamp` (accent 2):** **Confirmed correct (accent 2).** NAOB gives `fotball` `[fo`tbal]` (tonem 2); the compound keeps accent 2.
3. **`pa42` — `bestemor` (accent 2):** **Confirmed correct (accent 2).** Disyllabic first element `beste-` (tonem 2) gives accent 2 in standard Eastern Norwegian.
4. **`pa49` — `arbeidsdag` (accent 2):** **Confirmed correct (accent 2).** NAOB gives `arbeid` `[a`rbæid]` (tonem 2); `arbeidsdag` keeps accent 2.
5. **`u08-037` — `Jeg kommer til å komme for sent.`:** **Confirmed correct.** Idiomatic Bokmål combining `komme til å` (future prediction) + `komme for sent` (be late).
6. **`u09-037` — `Du burde ha ringt.`:** **Confirmed correct.** Standard Bokmål past-advice construction (`burde` + bare infinitive `ha` + past participle `ringt`).
7. **`u12-010` — `Jeg ser meg bare rundt, takk.`:** **Confirmed correct.** Natural V2 + unstressed reflexive pronoun shift (`meg` before sentence adverb `bare`). Added `Jeg bare titter, takk.` as an alternative in the note.
8. **`u12-041` — `Hvor lenge har du vært syk?`:** **Confirmed correct.** Standard, idiomatic Bokmål (`dårlig` also noted as common in speech).

## Other Fixes Applied

### `decks/pitch_accent.csv` (25 rows updated, 0 remaining `verify` flags)
- **Regular `-er` plurals (`pa20` `biler`, `pa21` `hunder`, `pa22` `venner`):** Changed from accent `1` → **`2`**. Definite singulars of monosyllables (`bilen`, `hunden`, `vennen`) take accent 1, while regular indefinite `-er` plurals take accent 2. (`pa19` `bøker` stays accent 1 as an umlaut plural; `pa23` `barna` stays accent 1 as a definite neuter plural.)
- **Compounds with accent-1 first elements (`pa30` `kjøkkenbord`, `pa34` `sykkelvei`, `pa37` `vinterjakke`):** Changed from accent `2` → **`1`**. NAOB confirms `kjøkken` `[çø´k:(ə)n]`, `sykkel` `[sy´k:(ə)l]`, and `vinter` `[vi´ntər]` all have tonem 1, which carries into the compound.
- **Days of the week & `bursdag` (`pa44` `søndag`, `pa50` `bursdag`):** Changed from accent `2` → **`1`**. NAOB confirms `søndag` `[sø´ndag]` and `bursdag` `[bu´rsdag]` have tonem 1 in standard Eastern Norwegian.
- **Replaced 2 doubtful items:**
  - `pa47` `togstasjon` (variable stress/tone) → **`julegave`** (accent 2, unambiguous compound).
  - `pa48` `morgenmat` (Danish/rare in Bokmål; normal word is `frokost`) → **`morgenkaffe`** (accent 2, NAOB `morgen` `[må:`ərn]`).
- Tightened remaining compound notes from "normally" to "Most compound words take accent 2."

### `decks/false_friends.csv` (3 rows updated)
- **`ff04` `brav` → `stole` (`stole på` = to trust):** Bokmålsordboka defines `brav` as *uredd, modig* (brave) / *skikkelig, hederlig*, contradicting the card's "Not brave / well-behaved (children, pets)" claim. Replaced with `stole` (EN *stole*, past of steal).
- **`ff35` `artig`:** Updated meaning from Danish/archaic "polite (of children)" to modern Bokmål **"fun, amusing, nice"** (per Bokmålsordboka: *interessant, hyggelig, morsom*) with example `Det var en artig historie.`
- **`ff49` `bruke`:** Replaced unidiomatic `Jeg bruker bussen til jobben.` (normally `tar bussen`) with `Jeg bruker mye tid på norsk.`

### Unit CSVs (11 rows updated across 6 units)
- **`u01-031`, `u01-035`:** Corrected phonetic rule notes to `i, y, ei and øy` (instead of `i, y and j` / `i, y and ø`).
- **`u05-034`:** Replaced distractor `I dag kan ikke jeg komme.` (grammatical with contrastive stress on `jeg`) with clearly ungrammatical `I dag kan jeg komme ikke.`
- **`u05-035`:** Fixed capitalization in distractor `Vi I går var hjemme.` → `Vi i går var hjemme.`
- **`u08-031`:** Changed `Jeg har glemt.` → `Jeg har glemt det.` (`å glemme` is normally transitive).
- **`u10-031`:** Refined note so it specifies nationality adjectives ending in `-sk` (`norsk`, `engelsk`), since short `-sk` adjectives (`frisk → friskt`, `fersk → ferskt`) do take `-t`.
- **`u10-034`:** Changed note from `'ei liten seng'` (mixed gender) to `'en liten seng' is also correct.`
- **`u08-037`, `u09-037`, `u12-010`, `u12-041`:** Removed resolved `verify:` prefixes.

### Checked & Clean (0 errors found)
- `content/placement.csv` (26/26 items clean, single unambiguous correct option each).
- `decks/v2_word_order.csv` (50/50 items clean).
- `u02`, `u03`, `u04`, `u06`, `u07`, `u11` (all items verified clean).

## Remaining Notes / Nuances
- **Pitch accent & browser TTS:** All accents in `pitch_accent.csv` follow **standard Eastern Norwegian** (Oslo / NAOB norm). Pitch accent varies across Norwegian dialects (and is absent in some northern/western dialects), and browser Web Speech TTS engines do not always render tonem 1 vs 2 distinctly on isolated words.
- **Bokmål feminine variants (`-a` vs `-en`):** Choice items in `u03`, `u07`, and `placement.csv` never put two valid Bokmål variants in the same option set, so learners are never penalized for valid `-a`/`-en` alternatives.
