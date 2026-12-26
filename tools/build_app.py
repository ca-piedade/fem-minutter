#!/usr/bin/env python3
"""
Build the self-contained offline Fem minutter HTML app.

Reads:
  - app/template.html, app/style.css, app/app.js
  - decks/false_friends.csv, decks/pitch_accent.csv, decks/v2_word_order.csv,
    decks/numbers.csv, decks/directions.csv, decks/calendar.csv (if present)
  - content/units/units.json and referenced unit CSVs (if present)
  - content/placement.csv (if present)

Writes:
  - app/fem-minutter.html (single standalone HTML file, works offline by double-clicking)
  - app/version.json (build version id, also embedded in the HTML; publish it with the HTML)

Requires Python 3.9+ (standard library only).
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent.parent


def read_csv_rows(path: Path) -> list[dict[str, str]]:
    if not path.is_file():
        return []
    rows: list[dict[str, str]] = []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            cleaned = {
                (k.strip() if k else ""): (v.strip() if isinstance(v, str) else "")
                for k, v in row.items()
                if k is not None
            }
            if any(cleaned.values()):
                rows.append(cleaned)
    return rows


def split_pipe(value: str) -> list[str]:
    if not value:
        return []
    return [part.strip() for part in value.split("|") if part.strip()]


def split_tags(value: str) -> list[str]:
    if not value:
        return []
    raw = value.replace(",", ";").split(";")
    return [t.strip() for t in raw if t.strip()]


def load_decks(decks_dir: Path) -> dict[str, dict[str, Any]]:
    decks: dict[str, dict[str, Any]] = {}

    ff_path = decks_dir / "false_friends.csv"
    if ff_path.is_file():
        rows = read_csv_rows(ff_path)
        items = []
        for r in rows:
            items.append(
                {
                    "id": r.get("id", ""),
                    "type": "card",
                    "deck": "false_friends",
                    "norwegian": r.get("norwegian", ""),
                    "english_meaning": r.get("english_meaning", ""),
                    "looks_like": r.get("looks_like", ""),
                    "trap_note": r.get("trap_note", ""),
                    "example_nb": r.get("example_nb", ""),
                    "example_en": r.get("example_en", ""),
                    "audio_nb": r.get("norwegian", ""),
                    "tags": split_tags(r.get("tags", "")),
                }
            )
        decks["false_friends"] = {
            "id": "false_friends",
            "file": "false_friends.csv",
            "title_en": "False Friends",
            "title_nb": "Falske venner",
            "description_en": "Norwegian words that look like English, German or Portuguese words — but mean something else.",
            "items": items,
        }

    pa_path = decks_dir / "pitch_accent.csv"
    if pa_path.is_file():
        rows = read_csv_rows(pa_path)
        items = []
        for r in rows:
            accent = r.get("accent", "").strip()
            items.append(
                {
                    "id": r.get("id", ""),
                    "type": "pitch",
                    "deck": "pitch_accent",
                    "word": r.get("word", ""),
                    "accent": accent,
                    "meaning_en": r.get("meaning_en", ""),
                    "pair_id": r.get("pair_id", ""),
                    "pair_word": r.get("pair_word", ""),
                    "pair_meaning_en": r.get("pair_meaning_en", ""),
                    "example_nb": r.get("example_nb", ""),
                    "note": r.get("note", ""),
                    "audio_nb": r.get("word", ""),
                    "tags": split_tags(r.get("tags", "")),
                }
            )
        decks["pitch_accent"] = {
            "id": "pitch_accent",
            "file": "pitch_accent.csv",
            "title_en": "Pitch Accent",
            "title_nb": "Tonelag",
            "description_en": "Train your ear on Tone 1 vs Tone 2 minimal pairs and everyday melody contrasts.",
            "items": items,
        }

    v2_path = decks_dir / "v2_word_order.csv"
    if v2_path.is_file():
        rows = read_csv_rows(v2_path)
        items = []
        for r in rows:
            items.append(
                {
                    "id": r.get("id", ""),
                    "type": "order",
                    "deck": "v2_word_order",
                    "prompt_en": r.get("english", ""),
                    "answer_nb": r.get("norwegian_correct", ""),
                    "common_wrong": r.get("common_wrong", ""),
                    "chunks": split_pipe(r.get("chunks", "")),
                    "audio_nb": r.get("norwegian_correct", ""),
                    "note": r.get("rule_note", ""),
                    "tags": split_tags(r.get("tags", "")),
                }
            )
        decks["v2_word_order"] = {
            "id": "v2_word_order",
            "file": "v2_word_order.csv",
            "title_en": "V2 Word Order",
            "title_nb": "V2-ordstilling",
            "description_en": "Build Norwegian sentences with the verb in second position by tapping chunks in order.",
            "items": items,
        }

    # Simple vocabulary flashcards: Norwegian, English, optional note and example.
    vocab_decks = [
        (
            "numbers",
            "numbers.csv",
            "Numbers",
            "Tall",
            "Numbers from 0 to a million, ordinals, dates, clock times, prices and phone numbers.",
        ),
        (
            "directions",
            "directions.csv",
            "Basic Directions",
            "Retninger",
            "Left and right, up and down, in and out, positions, places and compass points.",
        ),
        (
            "calendar",
            "calendar.csv",
            "Days, Months, Seasons & Holidays",
            "Dager, måneder, årstider og helligdager",
            "Days of the week, months, seasons and Norwegian public holidays, with useful phrases.",
        ),
    ]
    for deck_id, file_name, title_en, title_nb, description_en in vocab_decks:
        path = decks_dir / file_name
        if not path.is_file():
            continue
        items = []
        for r in read_csv_rows(path):
            items.append(
                {
                    "id": r.get("id", ""),
                    "type": "card",
                    "deck": deck_id,
                    "prompt_en": r.get("english", ""),
                    "answer_nb": r.get("norwegian", ""),
                    "note": r.get("note", ""),
                    "example_nb": r.get("example_nb", ""),
                    "example_en": r.get("example_en", ""),
                    "audio_nb": r.get("norwegian", ""),
                    "tags": split_tags(r.get("tags", "")),
                }
            )
        decks[deck_id] = {
            "id": deck_id,
            "file": file_name,
            "title_en": title_en,
            "title_nb": title_nb,
            "description_en": description_en,
            "items": items,
        }

    return decks


def load_units(content_dir: Path) -> list[dict[str, Any]]:
    units_json = content_dir / "units" / "units.json"
    if not units_json.is_file():
        return []

    raw_units = json.loads(units_json.read_text(encoding="utf-8"))
    if isinstance(raw_units, dict) and "units" in raw_units:
        raw_units = raw_units["units"]
    if not isinstance(raw_units, list):
        return []

    units: list[dict[str, Any]] = []
    for entry in raw_units:
        unit_num = int(entry.get("unit", len(units) + 1))
        file_ref = entry.get("file", "")
        csv_path = content_dir / "units" / Path(file_ref).name if file_ref else None
        if file_ref and not (csv_path and csv_path.is_file()):
            alt = content_dir / file_ref
            if alt.is_file():
                csv_path = alt
            else:
                alt2 = ROOT / file_ref
                if alt2.is_file():
                    csv_path = alt2

        rows = read_csv_rows(csv_path) if csv_path else []
        items = []
        for idx, r in enumerate(rows):
            tags = split_tags(r.get("tags", ""))
            is_check = any(t.lower() == "check" for t in tags)
            item_type = (r.get("type") or "card").strip().lower()
            if item_type not in {"card", "listen", "choice", "order"}:
                item_type = "card"
            items.append(
                {
                    "id": r.get("id") or f"u{unit_num:02d}_{idx+1:03d}",
                    "unit": unit_num,
                    "type": item_type,
                    "prompt_en": r.get("prompt_en", ""),
                    "answer_nb": r.get("answer_nb", ""),
                    "options": split_pipe(r.get("options", "")),
                    "chunks": split_pipe(r.get("chunks", "")),
                    "audio_nb": r.get("audio_nb", "") or r.get("answer_nb", ""),
                    "note": r.get("note", ""),
                    "translation_en": r.get("translation_en", ""),
                    "tags": tags,
                    "is_check": is_check,
                }
            )

        units.append(
            {
                "unit": unit_num,
                "slug": entry.get("slug", f"unit-{unit_num}"),
                "title_en": entry.get("title_en", f"Unit {unit_num}"),
                "title_nb": entry.get("title_nb", ""),
                "file": file_ref,
                "goal_en": entry.get("goal_en", ""),
                "side_decks": entry.get("side_decks", []) or [],
                "items": items,
            }
        )

    units.sort(key=lambda u: u["unit"])
    return units


def load_placement(content_dir: Path) -> list[dict[str, Any]]:
    placement_csv = content_dir / "placement.csv"
    rows = read_csv_rows(placement_csv)
    questions = []
    for idx, r in enumerate(rows):
        unit_str = r.get("unit", "1")
        try:
            unit_num = int(unit_str)
        except ValueError:
            unit_num = 1
        questions.append(
            {
                "id": r.get("id") or f"pl{idx+1:02d}",
                "unit": unit_num,
                "skill": r.get("skill", ""),
                "question_en": r.get("question_en", ""),
                "audio_nb": r.get("audio_nb", ""),
                "options": split_pipe(r.get("options", "")),
                "answer": r.get("answer", ""),
            }
        )
    return questions


def safe_inline_json(data: Any) -> str:
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    # Prevent closing script tags or HTML comments inside <script>
    return raw.replace("</", r"<\/").replace("<!--", r"<\!--")


def build(
    root: Path = ROOT,
    content_dir: Path | None = None,
    decks_dir: Path | None = None,
    app_dir: Path | None = None,
    output_path: Path | None = None,
) -> Path:
    app_dir = app_dir or (root / "app")
    content_dir = content_dir or (root / "content")
    decks_dir = decks_dir or (root / "decks")
    output_path = output_path or (app_dir / "fem-minutter.html")

    template_path = app_dir / "template.html"
    style_path = app_dir / "style.css"
    js_path = app_dir / "app.js"

    template = template_path.read_text(encoding="utf-8")
    style = style_path.read_text(encoding="utf-8")
    script = js_path.read_text(encoding="utf-8")

    decks = load_decks(decks_dir)
    units = load_units(content_dir)
    placement = load_placement(content_dir)

    deck_item_count = sum(len(d["items"]) for d in decks.values())
    unit_item_count = sum(len(u["items"]) for u in units)

    payload = {
        "meta": {
            "appName": "Fem minutter",
            "version": "1.0.0",
            "builtAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            "hasUnits": len(units) > 0,
            "hasPlacement": len(placement) > 0,
            "unitCount": len(units),
            "unitItemCount": unit_item_count,
            "deckCount": len(decks),
            "deckItemCount": deck_item_count,
            "placementCount": len(placement),
        },
        "units": units,
        "placement": placement,
        "decks": decks,
    }

    # Build version id: a hash of the template, styles, script and content.
    # The build timestamp is left out, so rebuilding unchanged sources keeps the same id.
    version_payload = dict(payload)
    version_payload["meta"] = {k: v for k, v in payload["meta"].items() if k != "builtAt"}
    hasher = hashlib.sha256()
    for part in (template, style, script, safe_inline_json(version_payload)):
        hasher.update(part.encode("utf-8"))
        hasher.update(b"\0")
    build_version = hasher.hexdigest()[:12]
    payload["meta"]["buildVersion"] = build_version
    data_script = f"window.FEM_MINUTTER_DATA = {safe_inline_json(payload)};"

    html = template
    html = html.replace("/*__INLINE_STYLE__*/", style)
    html = html.replace("/*__INLINE_DATA__*/", data_script)
    html = html.replace("/*__INLINE_SCRIPT__*/", script)
    html = html.replace("__BUILD_VERSION__", build_version)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(html, encoding="utf-8")

    # version.json sits next to the built HTML; the app polls it to detect new builds.
    # It must be published together with the HTML file.
    version_path = output_path.parent / "version.json"
    version_path.write_text(json.dumps({"version": build_version}) + "\n", encoding="utf-8")

    size_kb = output_path.stat().st_size / 1024
    print(f"Built {output_path} ({size_kb:.1f} KB)")
    print(f"  Build version: {build_version} (written to {version_path})")
    print(
        f"  Units: {len(units)} ({unit_item_count} items) | "
        f"Placement: {len(placement)} Qs | "
        f"Decks: {len(decks)} ({deck_item_count} cards)"
    )
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build standalone offline Fem minutter HTML app.")
    parser.add_argument("--content-dir", type=Path, default=None, help="Path to content/ directory")
    parser.add_argument("--decks-dir", type=Path, default=None, help="Path to decks/ directory")
    parser.add_argument("--app-dir", type=Path, default=None, help="Path to app/ source directory")
    parser.add_argument("--output", type=Path, default=None, help="Output HTML file path")
    args = parser.parse_args()

    build(
        root=ROOT,
        content_dir=args.content_dir,
        decks_dir=args.decks_dir,
        app_dir=args.app_dir,
        output_path=args.output,
    )


if __name__ == "__main__":
    main()
