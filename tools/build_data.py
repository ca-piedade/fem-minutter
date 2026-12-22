#!/usr/bin/env python3
"""Build the data files for Fem minutter from two free, open sources.

  1. Tatoeba (CC BY 2.0 FR, some sentences CC0): English <-> Norwegian Bokmal
     sentence pairs  ->  data/sentences_eng_nob.csv
  2. Norsk ordbank, Bokmal (Sprakbanken / Nasjonalbiblioteket, CC BY 4.0):
     noun lemmas with gender and forms  ->  data/noun_genders.csv
  3. Optional: nouns found in each sentence  ->  data/sentence_nouns.csv

Standard library only. Python 3.9 or newer. No paid services, no API keys.
Downloads are cached in .cache/ (git-ignored) and only fetched once.

Examples:
  python3 tools/build_data.py
  python3 tools/build_data.py --max-words 8 --force-download
  python3 tools/build_data.py --skip-tags
"""
import argparse
import bz2
import csv
import io
import re
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

# ---------------------------------------------------------------- sources
TATOEBA_BASE = "https://downloads.tatoeba.org/exports/per_language"
TATOEBA_FILES = {
    "nob_detailed": TATOEBA_BASE + "/nob/nob_sentences_detailed.tsv.bz2",
    "eng_detailed": TATOEBA_BASE + "/eng/eng_sentences_detailed.tsv.bz2",
    "links": TATOEBA_BASE + "/nob/nob-eng_links.tsv.bz2",
    "nob_cc0": TATOEBA_BASE + "/nob/nob_sentences_CC0.tsv.bz2",
    "eng_cc0": TATOEBA_BASE + "/eng/eng_sentences_CC0.tsv.bz2",
}
# Norsk ordbank (Bokmal). The file name carries the release date. If this
# URL stops working, look up the current one on the catalogue page below.
ORDBANK_URL = "https://www.nb.no/sbfil/norsk_ordbank/20260915_norsk_ordbank_nob.zip"
ORDBANK_PAGE = "https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-110/"

LICENCE_TATOEBA = "CC BY 2.0 FR"
LICENCE_CC0 = "CC0 1.0"
UA = "fem-minutter-data-script/1.0 (personal learning project; stdlib urllib)"

# Very common function words that are also rare noun forms in the word bank.
STOPWORDS = set(
    "en ei et i å på er av de det den da om ved vi at men og som til jeg du "
    "han hun var for ut opp nå så her der ha vil kan skal må sa ble bli "
    "ikke med alt alle ham henne oss dere dem meg deg seg min mi mitt mine "
    "din di ditt dine sin si sitt sine vår vårt våre deres hans hennes "
    "to tre fire fem seks sju syv åtte ni ti hjem alene ingen noen mye lite "
    "under siden mens nesten hit ja nei over etter før hos mot fra inn ned bak "
    "uten gjennom mellom rundt selv bare også kanskje aldri alltid ofte igjen "
    "hvor hva hvem når hvorfor hvordan dette disse denne hver samme annen andre "
    "vel verken e faen tom mary john".split()
)
TOKEN_RE = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)?", re.UNICODE)


# ---------------------------------------------------------------- helpers
def download(url, dest, force=False):
    """Download url to dest unless it is already cached."""
    dest = Path(dest)
    if dest.exists() and dest.stat().st_size > 0 and not force:
        print(f"  cached   {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    last_err = None
    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as resp, open(tmp, "wb") as out:
                total = int(resp.headers.get("Content-Length") or 0)
                done = 0
                while True:
                    block = resp.read(1 << 20)
                    if not block:
                        break
                    out.write(block)
                    done += len(block)
                if total and done != total:
                    raise IOError(f"incomplete download ({done} of {total} bytes)")
            tmp.replace(dest)
            print(f"  fetched  {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
            return dest
        except (urllib.error.URLError, IOError, TimeoutError) as e:
            last_err = e
            print(f"  attempt {attempt} failed for {url}: {e}")
            time.sleep(2 * attempt)
    sys.exit(f"ERROR: could not download {url}: {last_err}")


def read_tsv_bz2(path):
    with bz2.open(path, "rt", encoding="utf-8", newline="") as f:
        for line in f:
            line = line.rstrip("\n").rstrip("\r")
            if line:
                yield line.split("\t")


def word_count(text):
    return len(text.split())


def clean(text):
    return " ".join(text.replace("\t", " ").split())


def write_csv(path, header, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        for r in rows:
            w.writerow(r)
            n += 1
    print(f"  wrote    {path} ({n} rows, {path.stat().st_size / 1e6:.2f} MB)")
    return n


# ---------------------------------------------------------------- 1. sentences
def build_sentences(cache, out, args):
    print("[1/3] Tatoeba sentences")
    files = {k: download(u, cache / "tatoeba" / Path(u).name, args.force_download)
             for k, u in TATOEBA_FILES.items()}

    nob = {}
    for row in read_tsv_bz2(files["nob_detailed"]):
        if len(row) >= 4:
            nob[row[0]] = (clean(row[2]), row[3].strip())
    links = {}
    for row in read_tsv_bz2(files["links"]):
        if len(row) >= 2 and row[0] in nob:
            links.setdefault(row[0], []).append(row[1])
    wanted_eng = {e for v in links.values() for e in v}
    eng = {}
    for row in read_tsv_bz2(files["eng_detailed"]):
        if len(row) >= 4 and row[0] in wanted_eng:
            eng[row[0]] = (clean(row[2]), row[3].strip())
    nob_cc0 = {r[0] for r in read_tsv_bz2(files["nob_cc0"])}
    eng_cc0 = {r[0] for r in read_tsv_bz2(files["eng_cc0"])}

    rows = []
    for nid in sorted(links, key=int):
        ntext, nauthor = nob[nid]
        if not (args.min_words <= word_count(ntext) <= args.max_words):
            continue
        for eid in sorted(links[nid], key=int):
            if eid not in eng:
                continue
            etext, eauthor = eng[eid]
            if word_count(etext) > args.max_words:
                continue
            rows.append([
                nid, ntext, eid, etext, nauthor, eauthor,
                LICENCE_CC0 if nid in nob_cc0 else LICENCE_TATOEBA,
                LICENCE_CC0 if eid in eng_cc0 else LICENCE_TATOEBA,
            ])
    print(f"  {len(nob)} Norwegian sentences, {sum(map(len, links.values()))} links, "
          f"{len(rows)} pairs kept (words {args.min_words}-{args.max_words})")
    write_csv(out / "sentences_eng_nob.csv",
              ["nob_id", "nob_text", "eng_id", "eng_text", "nob_author", "eng_author",
               "nob_licence", "eng_licence"], rows)
    return rows


# ---------------------------------------------------------------- 2. nouns
GENDER_WORD = {"Masc": "m", "Fem": "f", "Neuter": "n"}


def iter_ordbank(zip_path):
    with zipfile.ZipFile(zip_path) as zf:
        name = next(n for n in zf.namelist() if n.endswith(".tsv"))
        with zf.open(name) as raw:
            for line in io.TextIOWrapper(raw, encoding="utf-8", newline=""):
                if line.startswith("#"):
                    continue
                p = line.rstrip("\n").rstrip("\r").split("\t")
                if len(p) >= 7:
                    yield p


def build_nouns(cache, out, args):
    print("[2/3] Norsk ordbank nouns")
    zip_path = download(ORDBANK_URL, cache / "ordbank" / Path(ORDBANK_URL).name, args.force_download)
    wanted_source = None if args.sources.lower() == "any" else args.sources
    lemmas = {}
    for lid, lemma, _seg, form, pos, feats, src in iter_ordbank(zip_path):
        if pos != "NOUN":
            continue
        if wanted_source and wanted_source not in src.split(","):
            continue
        if lemma.startswith("-") or lemma.endswith("-") or " " in lemma:
            continue
        e = lemmas.setdefault(lid, {"lemma": lemma, "src": src, "g": set(),
                                    "si": [], "sd": [], "pi": [], "pd": []})
        fs = feats.split()
        for k, v in GENDER_WORD.items():
            if k in fs:
                e["g"].add(v)
        number = "Sing" if "Sing" in fs else "Plur" if "Plur" in fs else None
        definite = "Def" in fs
        key = ("s" if number == "Sing" else "p" if number == "Plur" else None)
        if key:
            slot = key + ("d" if definite else "i")
            if form not in e[slot]:
                e[slot].append(form)

    rows, entries = [], {}
    multi = 0
    for lid, e in sorted(lemmas.items(), key=lambda kv: (kv[1]["lemma"].lower(), int(kv[0]))):
        g = e["g"]
        if not g or not e["si"]:
            continue  # plural-only or without a base form
        note = ""
        if g == {"m", "f"}:
            gender, note = "f", "also m"
        elif len(g) == 1:
            gender = next(iter(g))
        else:
            gender = "/".join(x for x in "mfn" if x in g)
            note = "mixed"
            multi += 1
        entries[lid] = (e, gender, note)
        rows.append([lid, e["lemma"], gender, note, "/".join(e["sd"]), "/".join(e["pi"]),
                     "/".join(e["pd"]), "ordbank:" + e["src"]])
    print(f"  {len(rows)} noun lemmas ({multi} with mixed gender), source filter: {args.sources}")
    write_csv(out / "noun_genders.csv",
              ["lemma_id", "lemma", "gender", "gender_note", "definite_sg", "indefinite_pl",
               "definite_pl", "source"], rows)
    return entries, zip_path


# ---------------------------------------------------------------- 3. tagging
def build_tags(out, sentence_rows, entries, zip_path, keep_ambiguous):
    print("[3/3] Nouns per sentence")
    sentences = {}
    for r in sentence_rows:
        sentences.setdefault(r[0], r[1])
    tokens_by_sentence = {}
    all_tokens = set()
    for nid, text in sentences.items():
        toks = []
        for i, m in enumerate(TOKEN_RE.finditer(text)):
            t = m.group(0)
            if i > 0 and t[0].isupper():
                continue  # proper names and German-style capitals are not Bokmal nouns
            t = t.lower()
            if t in STOPWORDS:
                continue
            toks.append((i, t))
            all_tokens.add(t)
        tokens_by_sentence[nid] = toks

    form_index = {}   # token -> list of (lemma_id, form_type)
    other_pos = set() # tokens that are also a non-noun form
    types = {"si": "indefinite singular", "sd": "definite singular",
             "pi": "indefinite plural", "pd": "definite plural"}
    for lid, lemma, _seg, form, pos, feats, src in iter_ordbank(zip_path):
        f = form.lower()
        if f not in all_tokens:
            continue
        if pos != "NOUN":
            other_pos.add(f)
            continue
        if lid not in entries:
            continue
        fs = feats.split()
        number = "s" if "Sing" in fs else "p" if "Plur" in fs else None
        if number:
            slot = number + ("d" if "Def" in fs else "i")
            item = (lid, types[slot])
            lst = form_index.setdefault(f, [])
            if item not in lst:
                lst.append(item)

    rows = []
    for nid, toks in tokens_by_sentence.items():
        for pos_i, t in toks:
            if t in other_pos and not keep_ambiguous:
                continue
            for lid, ftype in form_index.get(t, ()):
                e, gender, note = entries[lid]
                rows.append([nid, pos_i + 1, t, e["lemma"], lid, gender, note, ftype,
                             "yes" if t in other_pos else ""])
    rows.sort(key=lambda r: (int(r[0]), r[1], r[3]))
    print(f"  {len(sentences)} sentences, {len(rows)} noun matches "
          f"({'ambiguous words kept and flagged' if keep_ambiguous else 'words that are also verbs, adjectives etc. skipped'}; "
          f"homographs appear once per lemma)")
    write_csv(out / "sentence_nouns.csv",
              ["nob_id", "word_position", "token", "lemma", "lemma_id", "gender",
               "gender_note", "form", "also_other_word_class"], rows)


# ---------------------------------------------------------------- main
def main():
    root = Path(__file__).resolve().parent.parent
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache", type=Path, default=root / ".cache", help="download cache (default .cache/)")
    ap.add_argument("--out", type=Path, default=root / "data", help="output folder (default data/)")
    ap.add_argument("--max-words", type=int, default=10, help="longest sentence, in words (default 10)")
    ap.add_argument("--min-words", type=int, default=2, help="shortest sentence, in words (default 2)")
    ap.add_argument("--sources", default="BOB",
                    help="keep only ordbank lemmas from this source, e.g. BOB (Bokmålsordboka), or 'any' (default BOB)")
    ap.add_argument("--skip-sentences", action="store_true", help="do not build sentences_eng_nob.csv")
    ap.add_argument("--skip-nouns", action="store_true", help="do not build noun_genders.csv")
    ap.add_argument("--skip-tags", action="store_true", help="do not build sentence_nouns.csv")
    ap.add_argument("--keep-ambiguous", action="store_true",
                    help="in sentence_nouns.csv keep words that are also verbs/adjectives/etc. "
                         "(flagged in the last column); by default they are skipped")
    ap.add_argument("--force-download", action="store_true", help="download again even if cached")
    args = ap.parse_args()

    sentence_rows, entries, zip_path = None, None, None
    if not args.skip_sentences or not args.skip_tags:
        sentence_rows = build_sentences(args.cache, args.out, args)
    if not args.skip_nouns or not args.skip_tags:
        entries, zip_path = build_nouns(args.cache, args.out, args)
    if not args.skip_tags:
        build_tags(args.out, sentence_rows, entries, zip_path, args.keep_ambiguous)
    print("Done.")


if __name__ == "__main__":
    main()
