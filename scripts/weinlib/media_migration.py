"""Einmalige Migration: zugeordnete Medien neben die JSON legen (Phase migrate-media).

Regel (wie bei Bildern): Jede in ``image``/``audio``/``video`` referenzierte Datei
liegt im Ordner ihrer JSON und trägt deren Basisnamen mit eigener Endung
(``2025-01-09-riesling.json`` -> ``2025-01-09-riesling.m4a``). Der Editor hält das
beim Zuordnen ein; ältere Einträge, deren Medien woanders liegen oder anders
heißen, räumt diese Phase einmalig auf.

Ohne ``--apply`` wird nur angezeigt, was passieren würde (Probelauf).
"""
from __future__ import annotations

import json
import os
import sys
import unicodedata
from pathlib import Path

from weinlib.config import Config
from weinlib.pipeline import ARCHIVE_DIR_NAME, collect_json_files

MEDIA_FIELDS = ("image", "audio", "video")

#: Endungen, die als gleichwertige Quelle gelten (gleicher Basisname, andere Endung).
MEDIA_EXTENSIONS = {
    "image": (".jpg", ".jpeg", ".png", ".webp"),
    "audio": (".mp3", ".m4a", ".aac", ".ogg", ".oga", ".wav", ".flac"),
    "video": (".mp4", ".mov", ".webm", ".m4v", ".ogv"),
}
_ICLOUD_SUFFIX = ".icloud"


def _key(name: str) -> str:
    """Vergleichsschlüssel: Unicode-NFC + ohne Groß-/Kleinschreibung.

    macOS/iCloud speichert Umlaute oft zerlegt (NFD), JSON/Editor zusammengesetzt
    (NFC). Ohne Normalisierung fände ein exakter Vergleich "Bürklin" nicht.
    """
    return unicodedata.normalize("NFC", name).casefold()


def _icloud_real_name(name: str) -> str | None:
    """``.Datei.m4a.icloud`` (nicht heruntergeladen) -> ``Datei.m4a``."""
    if name.startswith(".") and name.endswith(_ICLOUD_SUFFIX):
        return name[1:-len(_ICLOUD_SUFFIX)]
    return None


def _index_files(root: Path) -> dict[str, list[Path]]:
    index: dict[str, list[Path]] = {}
    for p in sorted(root.rglob("*")):
        if not p.is_file() or ARCHIVE_DIR_NAME in p.relative_to(root).parts:
            continue
        name = _icloud_real_name(p.name) or p.name
        index.setdefault(_key(name), []).append(p)
    return index


def find_media_source(json_file: Path, field: str, ref: str,
                      index: dict[str, list[Path]]) -> Path | None:
    """Quelldatei einer Referenz finden (neben der JSON, sonst im ganzen Import-Ordner).

    Vergleich Unicode-normalisiert und ohne Groß-/Kleinschreibung; sonst gleicher
    Basisname mit anderer Endung derselben Medienart (nur bei genau einem
    Treffer). Bevorzugt Treffer im Ordnerzweig der JSON und echte Dateien vor
    iCloud-Platzhaltern.
    """
    direct = json_file.parent / ref
    if direct.is_file():
        return direct
    name = Path(ref).name
    candidates = index.get(_key(name), [])
    if not candidates:
        stem = Path(name).stem
        alt: list[Path] = []
        for ext in MEDIA_EXTENSIONS.get(field, ()):
            alt += index.get(_key(stem + ext), [])
        candidates = alt if len(alt) == 1 else []
    if not candidates:
        return None
    real = [c for c in candidates if not _icloud_real_name(c.name)] or candidates
    for c in real:
        if json_file.parent in c.parents:
            return c
    return real[0]


def phase_migrate_media(config: Config, apply: bool = False) -> None:
    root = Path(config.import_dir)
    index = _index_files(root)
    json_files = collect_json_files(config.import_dir)

    # Dateien, die bereits korrekt neben "ihrer" JSON liegen, gehören dieser JSON
    # und werden nie für einen anderen Eintrag weggeholt.
    owned: dict[Path, Path] = {}
    for jf in json_files:
        data = json.loads(jf.read_text(encoding="utf-8"))
        for field in MEDIA_FIELDS:
            ref = data.get(field)
            if ref and (jf.parent / ref).is_file():
                owned[(jf.parent / ref).resolve()] = jf

    moves = 0
    problems: list[str] = []
    prefix = "" if apply else "[Probelauf] "
    for jf in json_files:
        data = json.loads(jf.read_text(encoding="utf-8"))
        changed = False
        for field in MEDIA_FIELDS:
            ref = data.get(field)
            if not ref:
                continue
            src = find_media_source(jf, field, ref, index)
            if src is None:
                problems.append(f"{jf.name}: {field} '{ref}' nicht im Import-Ordner gefunden")
                continue
            real = _icloud_real_name(src.name)
            if real:
                problems.append(
                    f"{jf.name}: {field} '{ref}' liegt nur in iCloud ({src.parent / real}); "
                    "im Finder Rechtsklick > Jetzt laden, dann erneut ausführen"
                )
                continue
            owner = owned.get(src.resolve())
            if owner is not None and owner != jf:
                problems.append(
                    f"{jf.name}: {field} '{ref}' gehört bereits zu {owner.name}, übersprungen"
                )
                continue
            target = jf.parent / f"{jf.stem}{src.suffix.lower()}"
            if src == target:
                continue
            # samefile: auf macOS (Groß/Klein egal) ist "A.M4A" -> "a.m4a" dieselbe Datei.
            if target.exists() and not os.path.samefile(target, src):
                problems.append(
                    f"{jf.name}: {field} – Ziel {target.name} existiert schon, übersprungen"
                )
                continue
            rel = src.relative_to(root)
            sys.stderr.write(f"{prefix}{field}: {rel} -> {target.relative_to(root)}\n")
            moves += 1
            if apply:
                src.rename(target)
                owned.pop(src.resolve(), None)
                owned[target.resolve()] = jf
                data[field] = target.name
                changed = True
        if changed:
            jf.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    verb = "verschoben/umbenannt" if apply else "würden verschoben/umbenannt"
    sys.stderr.write(f"migrate-media: {moves} Datei(en) {verb}, {len(problems)} Problem(e).\n")
    for p in problems:
        sys.stderr.write(f"  WARNUNG: {p}\n")
    if not apply and moves:
        sys.stderr.write("Zum Ausführen: make migrate-media APPLY=1\n")
