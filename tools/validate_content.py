#!/usr/bin/env python3
"""Validate the lesson content in content/. Standard library only.

Usage: python3 tools/validate_content.py [repo_root]

Checks units.json, every unit CSV and placement.csv against the schema
described in content/README.md. Exit code 1 if anything is wrong.
Missing translation_en on a listen, choice or order item in units 1 to 6
(where the answer is Norwegian) only prints a warning.
"""
import csv
import json
import re
import sys
from pathlib import Path

UNIT_HEADER = ["id", "unit", "type", "prompt_en", "answer_nb", "options",
               "chunks", "audio_nb", "note", "tags", "translation_en"]
PLACEMENT_HEADER = ["id", "unit", "skill", "question_en", "audio_nb", "options", "answer"]
UNIT_KEYS = ["unit", "slug", "title_en", "title_nb", "file", "goal_en", "side_decks"]
TYPES = {"card", "listen", "choice", "order"}
MIN_ITEMS, MAX_ITEMS, CHECK_ITEMS = 40, 80, 8
MIN_UNITS = 1  # any number of units is allowed; they must be numbered 1, 2, 3 ... without gaps
MIN_PLACEMENT, MAX_PLACEMENT = 24, 36  # 2 to 3 per unit
TRANSLATION_UNITS = 6  # units 1 to 6 should have translation_en on listen, choice and order items


def norm(s):
    """Words only: drop , . ? ! and extra spaces."""
    return re.sub(r"\s+", " ", re.sub(r"[,.?!]", "", s)).strip()


def answer_is_norwegian(answer):
    """False for digits-only answers and lists of single letters (e.g. "8" or "æ, ø, å")."""
    tokens = re.findall(r"\w+", answer)
    if not tokens or all(t.isdigit() for t in tokens):
        return False
    return not all(len(t) == 1 for t in tokens)


def read_csv(path, header, errors):
    with path.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != header:
            errors.append(f"{path.name}: header is {reader.fieldnames}, expected {header}")
            return []
        return list(reader)


def main():
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    errors = []
    warnings = []
    units_dir = root / "content" / "units"
    try:
        units = json.loads((units_dir / "units.json").read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        sys.exit(f"units.json cannot be read: {e}")
    all_ids = set()
    unit_numbers = []
    total = 0
    for u in units:
        if list(u.keys()) != UNIT_KEYS:
            errors.append(f"units.json: unit {u.get('unit')} keys are {list(u.keys())}")
        n = u.get("unit")
        unit_numbers.append(n)
        for d in u.get("side_decks", []):
            if not (root / "decks" / d).exists():
                errors.append(f"units.json: unit {n} side deck {d} not found in decks/")
        path = units_dir / u["file"]
        if not path.exists():
            errors.append(f"units.json: unit {n} file {u['file']} missing")
            continue
        rows = read_csv(path, UNIT_HEADER, errors)
        total += len(rows)
        if not (MIN_ITEMS <= len(rows) <= MAX_ITEMS):
            errors.append(f"{path.name}: {len(rows)} items, expected {MIN_ITEMS}-{MAX_ITEMS}")
        checks = [r for r in rows if "check" in r["tags"].split(";")]
        if len(checks) != CHECK_ITEMS or [r["id"] for r in checks] != [r["id"] for r in rows[-CHECK_ITEMS:]]:
            errors.append(f"{path.name}: the last {CHECK_ITEMS} items, and only those, must carry the tag 'check' (found {len(checks)})")
        for i, r in enumerate(rows, 1):
            rid = r["id"]
            if rid in all_ids:
                errors.append(f"{path.name}: duplicate id {rid}")
            all_ids.add(rid)
            if rid != f"u{int(n):02d}-{i:03d}":
                errors.append(f"{path.name}: id {rid} should be u{int(n):02d}-{i:03d}")
            if r["unit"] != str(n):
                errors.append(f"{path.name}: {rid} unit column is {r['unit']}")
            t = r["type"]
            if t not in TYPES:
                errors.append(f"{path.name}: {rid} unknown type {t}")
                continue
            for col in ("prompt_en", "answer_nb"):
                if not r[col].strip():
                    errors.append(f"{path.name}: {rid} empty {col}")
            opts = r["options"].split("|") if r["options"] else []
            if t in ("choice", "listen"):
                if len(opts) < 2 or len(set(opts)) != len(opts):
                    errors.append(f"{path.name}: {rid} needs 2 or more distinct options")
                if r["answer_nb"] not in opts:
                    errors.append(f"{path.name}: {rid} answer is not one of the options")
            if t == "listen" and not r["audio_nb"].strip():
                errors.append(f"{path.name}: {rid} listen item without audio_nb")
            if t == "order":
                chunks = r["chunks"].split("|") if r["chunks"] else []
                if len(chunks) < 2:
                    errors.append(f"{path.name}: {rid} order item needs 2 or more chunks")
                elif norm(" ".join(chunks)) != norm(r["answer_nb"]):
                    errors.append(f"{path.name}: {rid} chunks do not rebuild the answer")
            if (int(n) <= TRANSLATION_UNITS and t in ("listen", "choice", "order")
                    and answer_is_norwegian(r["answer_nb"]) and not r["translation_en"].strip()):
                warnings.append(f"{path.name}: {rid} ({t}) has no translation_en")
            if t in ("card", "order") and opts:
                errors.append(f"{path.name}: {rid} {t} item should not have options")
        types = {}
        for r in rows:
            types[r["type"]] = types.get(r["type"], 0) + 1
        print(f"{path.name}: {len(rows)} items {types}")
    if unit_numbers != sorted(unit_numbers) or len(set(unit_numbers)) != len(unit_numbers):
        errors.append("units.json: unit numbers must be unique and ascending")
    if unit_numbers != list(range(1, len(unit_numbers) + 1)):
        errors.append("units.json: units must be numbered 1, 2, 3 ... without gaps")
    if len(unit_numbers) < MIN_UNITS:
        errors.append(f"units.json: {len(unit_numbers)} units, expected at least {MIN_UNITS}")

    pp = root / "content" / "placement.csv"
    if not pp.exists():
        errors.append("placement.csv missing")
    else:
        rows = read_csv(pp, PLACEMENT_HEADER, errors)
        if not (MIN_PLACEMENT <= len(rows) <= MAX_PLACEMENT):
            errors.append(f"placement.csv: {len(rows)} items, expected {MIN_PLACEMENT}-{MAX_PLACEMENT}")
        ids = [r["id"] for r in rows]
        if len(set(ids)) != len(ids):
            errors.append("placement.csv: duplicate ids")
        per_unit = {}
        last_unit = 0
        for r in rows:
            opts = r["options"].split("|")
            if r["answer"] not in opts:
                errors.append(f"placement.csv: {r['id']} answer is not one of the options")
            if len(opts) < 2 or len(set(opts)) != len(opts):
                errors.append(f"placement.csv: {r['id']} needs 2 or more distinct options")
            if not r["question_en"].strip():
                errors.append(f"placement.csv: {r['id']} empty question_en")
            u = int(r["unit"])
            if u < last_unit:
                errors.append(f"placement.csv: {r['id']} unit {u} breaks the ascending order")
            last_unit = u
            per_unit[u] = per_unit.get(u, 0) + 1
        # Placement covers the units from Unit 1 up to the highest unit it asks about
        # (2-3 items each). Later units, such as the scenario units after Unit 12,
        # need no placement items.
        for u in per_unit:
            if u not in unit_numbers:
                errors.append(f"placement.csv: unit {u} is not in units.json")
        last_placed = max(per_unit) if per_unit else 0
        for n in unit_numbers:
            c = per_unit.get(n, 0)
            if n <= last_placed and not (2 <= c <= 3):
                errors.append(f"placement.csv: unit {n} has {c} items, expected 2-3")
        print(f"placement.csv: {len(rows)} items {per_unit}")
    print(f"Total unit items: {total}")
    if warnings:
        print(f"\nWARNINGS ({len(warnings)}):")
        for w in warnings:
            print(" -", w)
    if errors:
        print("\nPROBLEMS:")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print("OK: content is valid")


if __name__ == "__main__":
    main()
