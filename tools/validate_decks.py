#!/usr/bin/env python3
"""Validate the starter decks and the vocabulary decks (numbers, directions, calendar). Standard library only.

Usage: python3 tools/validate_decks.py [decks_dir]
Checks: header columns, 50 rows, unique ids, no empty required fields,
accent values, and that V2 chunks rebuild the correct sentence.
"""
import csv
import re
import sys
from pathlib import Path

DECKS = {
    "false_friends.csv": (
        ["id", "norwegian", "english_meaning", "looks_like", "trap_note",
         "example_nb", "example_en", "tags"],
        ["id", "norwegian", "english_meaning", "looks_like", "trap_note",
         "example_nb", "example_en", "tags"],
    ),
    "pitch_accent.csv": (
        ["id", "word", "accent", "meaning_en", "pair_id", "pair_word",
         "pair_meaning_en", "example_nb", "note", "tags"],
        ["id", "word", "accent", "meaning_en", "example_nb", "note", "tags"],
    ),
    "v2_word_order.csv": (
        ["id", "english", "norwegian_correct", "common_wrong", "chunks",
         "rule_note", "tags"],
        ["id", "english", "norwegian_correct", "common_wrong", "chunks",
         "rule_note", "tags"],
    ),
}
EXPECTED_ROWS = 50

# Simple vocabulary decks (numbers, directions, calendar): same columns, flexible size.
VOCAB_HEADER = ["id", "norwegian", "english", "note", "example_nb", "example_en", "tags"]
VOCAB_REQUIRED = ["id", "norwegian", "english", "example_nb", "example_en", "tags"]
VOCAB_DECKS = {
    "numbers.csv": (50, 60),
    "directions.csv": (40, 50),
    "calendar.csv": (50, 70),
}


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[,.?!]", "", s)).strip().lower()


def main():
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "decks"
    errors = []
    for name, (header, required) in DECKS.items():
        path = base / name
        if not path.exists():
            errors.append(f"{name}: file missing")
            continue
        with path.open(encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames != header:
                errors.append(f"{name}: header is {reader.fieldnames}, expected {header}")
                continue
            rows = list(reader)
        if len(rows) != EXPECTED_ROWS:
            errors.append(f"{name}: {len(rows)} rows, expected {EXPECTED_ROWS}")
        ids = [r["id"] for r in rows]
        if len(set(ids)) != len(ids):
            errors.append(f"{name}: duplicate ids")
        for r in rows:
            for col in required:
                if not (r[col] or "").strip():
                    errors.append(f"{name}: {r['id']} has empty {col}")
            if name == "pitch_accent.csv":
                if r["accent"] not in ("1", "2"):
                    errors.append(f"{name}: {r['id']} accent must be 1 or 2")
                if bool(r["pair_id"]) != bool(r["pair_word"]):
                    errors.append(f"{name}: {r['id']} pair_id and pair_word must both be set or both blank")
            if name == "v2_word_order.csv":
                chunks = r["chunks"].split("|")
                if norm(" ".join(chunks)) != norm(r["norwegian_correct"]):
                    errors.append(f"{name}: {r['id']} chunks do not rebuild the sentence")
                if norm(r["common_wrong"]) == norm(r["norwegian_correct"]):
                    errors.append(f"{name}: {r['id']} wrong sentence equals the correct one")
        verify = sum(1 for r in rows if "verify" in " ".join(r.values()).lower())
        print(f"{name}: {len(rows)} rows, {verify} flagged verify")
    for name, (lo, hi) in VOCAB_DECKS.items():
        path = base / name
        if not path.exists():
            errors.append(f"{name}: file missing")
            continue
        with path.open(encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames != VOCAB_HEADER:
                errors.append(f"{name}: header is {reader.fieldnames}, expected {VOCAB_HEADER}")
                continue
            rows = list(reader)
        if not lo <= len(rows) <= hi:
            errors.append(f"{name}: {len(rows)} rows, expected {lo} to {hi}")
        ids = [r["id"] for r in rows]
        if len(set(ids)) != len(ids):
            errors.append(f"{name}: duplicate ids")
        fronts = [norm(r["norwegian"] or "") for r in rows]
        if len(set(fronts)) != len(fronts):
            errors.append(f"{name}: duplicate norwegian entries")
        for r in rows:
            for col in VOCAB_REQUIRED:
                if not (r.get(col) or "").strip():
                    errors.append(f"{name}: {r.get('id')} has empty {col}")
        print(f"{name}: {len(rows)} rows")
    if errors:
        print("\nPROBLEMS:")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print("OK: all decks valid")


if __name__ == "__main__":
    main()
