"""Konfiguration, Datenmodelle und Secrets-Auflösung des Weinimport-Skripts."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional


CONFIG_PATH = "weinsprechstunde.config.json"
SECRETS_FILENAME = "weinsprechstunde.secrets.json"
DEFAULT_IMPORT_DIRNAME = "import"
VALID_IMPORT_SOURCES = ("local", "remote")
SCHEMA_PATH = "wine-schema.json"


# ---------------------------------------------------------------------------
# Data Models
# ---------------------------------------------------------------------------


@dataclass
class Wine:
    name: str
    year: Optional[int] = None
    country: Optional[str] = None
    origin: Optional[str] = None
    grape: Optional[str | list[str]] = None
    type: Optional[str] = None
    producer: Optional[str] = None
    quality: Optional[str] = None
    price: Optional[str] = None
    rating: Optional[float] = None
    tasting_date: Optional[str] = None  # ISO-8601: "YYYY-MM-DD"
    image: Optional[str] = None
    audio: Optional[str] = None
    video: Optional[str] = None
    description: Optional[str] = None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass
class SchemaField:
    field: str
    type: str  # "text" | "number" | "date" | "rating" | "multi-value"
    filter_type: str | None  # "text-search" | "range" | "date-range" | "dropdown" |
    #                          "rating-range" | "multi-select" | null
    default_filter: bool
    decimals: int | None = None  # nur für number-Felder: 0 = int, 1/2 = float-Präzision


@dataclass
class BackupConfig:
    backup_dir: str
    max_last_backups: int
    max_archival_backups: int
    archival_interval_days: int
    remote_backup_dir: Optional[str] = None


@dataclass
class DeployConfig:
    protocol: str  # "ftpes"
    remote_path: str
    remote_images_path: str
    remote_import_path: str
    # Eigener Remote-Unterordner für die statische Editor-App
    # (frontend/dist/editor/browser/), z. B. "/edit" – eine
    # eigene URL (Req 17.1). Leer = Editor-Deploy
    # übersprungen (aus der Config entfernbar, ohne DeployConfig(**raw) zu
    # brechen).
    remote_editor_path: str = ""
    # Remote-Ziele für exportierte Audio-/Video-Dateien (wie remote_images_path).
    # Leer = Upload dieser Medienart übersprungen.
    remote_audio_path: str = "/audio"
    remote_video_path: str = "/video"
    # host/user/password werden aus der Config, der Secrets-Datei oder aus
    # Umgebungsvariablen aufgelöst (Reihenfolge Config > Secrets > Env). Leerer
    # Default, damit aus der Config entfernte Felder DeployConfig(**raw["deploy"])
    # nicht brechen.
    host: str = ""
    user: str = ""
    password: str = ""


@dataclass
class OptimizeConfig:
    """Einstellungen der Bildoptimierung im Import-Ordner (Phase optimize-images).

    Verkleinert Originalbilder im ``import_dir`` **in-place** auf eine maximale Höhe.
    Nur Bilder, deren Höhe ``max_height`` überschreitet, werden angefasst – dadurch ist
    die Phase idempotent und berührt effektiv nur neu hinzugekommene (zu große) Bilder.
    """

    enabled: bool = True
    max_height: int = 1400
    quality: int = 85


@dataclass
class EditorConfig:
    path: str  # URL-Pfad des Editors
    password_hash: str  # bcrypt-Hash


@dataclass
class Config:
    import_dir: str
    import_source: str  # "local" | "remote"
    export_path: str
    scaffold_mode: bool
    image_export_dir: str
    image_resize_mode: str  # "width" | "height"
    image_resize_px: int
    deploy: DeployConfig
    editor: EditorConfig
    backup: Optional[BackupConfig] = None
    optimize: Optional[OptimizeConfig] = None
    # Exportziele für Audio/Video (Phase image-export); fehlende Schlüssel in der
    # Config fallen auf diese Defaults zurück (rückwärtskompatibel).
    audio_export_dir: str = "./export/audio"
    video_export_dir: str = "./export/video"
    # Zusätzliche Felder, die die Phase export aus wines.json entfernt (zusätzlich zur
    # Standardliste interner Felder, Vertrag export-format 1.2.0).
    export_exclude_fields: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Konfiguration + Schema laden
# ---------------------------------------------------------------------------


def load_config(path: str = CONFIG_PATH) -> Config:
    """Konfigurationsdatei einlesen und zu verschachtelten Dataclasses parsen."""
    try:
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
    except FileNotFoundError:
        sys.stderr.write(f"FEHLER: Konfigurationsdatei '{path}' nicht gefunden.\n")
        sys.exit(1)
    except json.JSONDecodeError as e:
        sys.stderr.write(f"FEHLER: Konfigurationsdatei ist kein valides JSON: {e}\n")
        sys.exit(1)

    # Verschachtelte dicts explizit zu Dataclasses parsen -- ein naives
    # Config(**raw) würde dicts statt Dataclasses zuweisen, der Phasencode
    # greift aber per Attribut zu (config.deploy.host, config.backup.max_last_backups).
    deploy = DeployConfig(**raw["deploy"])
    editor = EditorConfig(**raw["editor"])
    backup = BackupConfig(**raw["backup"]) if raw.get("backup") else None
    optimize = OptimizeConfig(**raw["optimize"]) if raw.get("optimize") else OptimizeConfig()

    # Secrets-Auflösung: strikt Config > Secrets-Datei > Env.
    # 1) Optionale Secrets-Datei neben der Config lesen; fehlende Datei ist
    #    KEIN Fehler. Werte nur einspielen, wenn das Config-Feld leer ist.
    project_dir = Path(path).resolve().parent
    secrets: dict = {}
    secrets_path = project_dir / SECRETS_FILENAME
    if secrets_path.exists():
        try:
            secrets = json.loads(secrets_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            sys.stderr.write(
                f"FEHLER: Secrets-Datei '{secrets_path}' ist kein valides JSON: {e}\n"
            )
            sys.exit(1)
        for field_name in ("host", "user", "password"):
            if not getattr(deploy, field_name) and secrets.get(field_name):
                setattr(deploy, field_name, secrets[field_name])

    # 2) Env-Fallback für host/user (nur wenn weiterhin leer). Das Passwort
    #    bleibt der resolve_password-Logik (Config > Env) vorbehalten.
    if not deploy.host:
        deploy.host = os.environ.get("WEINSPRECHSTUNDE_DEPLOY_HOST", "")
    if not deploy.user:
        deploy.user = os.environ.get("WEINSPRECHSTUNDE_DEPLOY_USER", "")

    # import_dir: Config > Secrets-Datei > Standard "<Projektordner>/import".
    # Leere Werte (""/fehlend) zählen als nicht gesetzt.
    import_dir = _normalize_import_dir(
        raw.get("import_dir") or secrets.get("import_dir"), project_dir
    ) or str(project_dir / DEFAULT_IMPORT_DIRNAME)

    import_source = raw["import_source"]
    if import_source not in VALID_IMPORT_SOURCES:
        sys.stderr.write(
            f"FEHLER: Ungültiger Wert für import_source: '{import_source}'. "
            f"Erlaubt sind nur {' oder '.join(repr(v) for v in VALID_IMPORT_SOURCES)}. "
            "Der Pfad des Import-Ordners gehört als 'import_dir' in die "
            f"Config oder in {SECRETS_FILENAME}, nicht in import_source.\n"
        )
        sys.exit(1)

    export_exclude_fields = parse_export_exclude_fields(raw.get("export_exclude_fields"))

    return Config(
        import_dir=import_dir,
        import_source=import_source,
        export_path=raw["export_path"],
        scaffold_mode=raw["scaffold_mode"],
        image_export_dir=raw["image_export_dir"],
        image_resize_mode=raw["image_resize_mode"],
        image_resize_px=raw["image_resize_px"],
        deploy=deploy,
        editor=editor,
        backup=backup,
        optimize=optimize,
        audio_export_dir=raw.get("audio_export_dir") or "./export/audio",
        video_export_dir=raw.get("video_export_dir") or "./export/video",
        export_exclude_fields=export_exclude_fields,
    )


def parse_export_exclude_fields(value) -> list[str]:
    """Validiert den optionalen Config-Schlüssel ``export_exclude_fields``.

    Fehlend, ``null`` oder leer ergibt ``[]``. Kein Array oder ein Element, das kein
    String ist, bricht mit Exit-Code 1 und Meldung auf stderr ab (Vertrag export-format).
    """
    if value is None:
        return []
    if not isinstance(value, list):
        sys.stderr.write(
            "FEHLER: export_exclude_fields muss eine Liste von Strings sein "
            f"(gefunden: {type(value).__name__}).\n"
        )
        sys.exit(1)
    for i, item in enumerate(value):
        if not isinstance(item, str):
            sys.stderr.write(
                f"FEHLER: export_exclude_fields[{i}] ist kein String "
                f"(gefunden: {type(item).__name__}).\n"
            )
            sys.exit(1)
    return list(value)


def load_wine_schema(path: str = SCHEMA_PATH) -> list[SchemaField]:
    try:
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
    except FileNotFoundError:
        sys.stderr.write("FEHLER: wine-schema.json nicht gefunden.\n")
        sys.exit(1)
    return [SchemaField(**entry) for entry in raw]


def get_scaffold_fields(schema: list[SchemaField]) -> list[str]:
    return [f.field for f in schema]



def resolve_password(config: Config) -> str:
    """Passwort aus Config oder Umgebungsvariable lesen."""
    password = config.deploy.password
    if not password:
        password = os.environ.get("WEINSPRECHSTUNDE_DEPLOY_PASSWORD", "")
        if not password:
            sys.stderr.write(
                "FEHLER: Kein Deploy-Passwort gefunden. Setze die Umgebungsvariable "
                "WEINSPRECHSTUNDE_DEPLOY_PASSWORD mit dem Server-Passwort, z. B.: "
                "export WEINSPRECHSTUNDE_DEPLOY_PASSWORD=deinPasswort\n"
            )
            sys.exit(1)
    return password


def _normalize_import_dir(value: Optional[str], project_dir: Path) -> str:
    """``~`` und ``$VARS`` auflösen; relative Pfade gelten relativ zum
    Projektordner (nicht zum aktuellen Arbeitsverzeichnis). Leere Werte -> ""."""
    if not value or not value.strip():
        return ""
    # Nur Zeilenumbrüche/Tabs entfernen; Leerzeichen können zum Ordnernamen
    # gehören (z. B. iCloud-Ordner "Wein ").
    value = value.strip("\r\n\t")
    path = Path(os.path.expandvars(os.path.expanduser(value)))
    if not path.is_absolute():
        path = project_dir / path
    return str(path)


ICLOUD_PLACEHOLDER_SUFFIX = ".icloud"


def _closest_existing_parent(path: Path) -> Optional[Path]:
    for parent in path.parents:
        if parent.is_dir():
            return parent
    return None


def require_import_dir(config: Config) -> None:
    """Prüft den Import-Ordner und bricht mit klarer Meldung ab, wenn er fehlt
    oder nicht lesbar ist.

    Ohne diese Prüfung liefert ``Path.rglob`` für einen fehlenden Ordner einfach
    keine Treffer, und die Pipeline läuft scheinbar erfolgreich, ohne etwas zu
    importieren. Für iCloud-Drive-Ordner gibt es zusätzliche Hinweise
    (fehlende macOS-Berechtigung, nicht heruntergeladene Dateien).
    """
    path = Path(config.import_dir)
    hint_order = (
        "Reihenfolge der Auflösung: 'import_dir' in der Config > 'import_dir' in "
        f"{SECRETS_FILENAME} > <Projektordner>/{DEFAULT_IMPORT_DIRNAME}."
    )
    if not path.is_dir():
        lines = [f"FEHLER: Import-Ordner '{path}' nicht gefunden. {hint_order}"]
        parent = _closest_existing_parent(path)
        if parent is not None:
            lines.append(f"  Letzter vorhandener Ordner auf dem Pfad: '{parent}'")
            try:
                missing = path.relative_to(parent).parts[0]
                similar = [
                    c.name for c in parent.iterdir()
                    if c.is_dir() and c.name.strip().lower() == missing.strip().lower()
                ]
                if similar:
                    lines.append(
                        "  Ähnlich benannter Ordner vorhanden (Leerzeichen/Groß-Klein "
                        f"prüfen): {', '.join(repr(n) for n in similar)} statt {missing!r}"
                    )
            except PermissionError:
                lines.append(_permission_hint(parent))
        sys.stderr.write("\n".join(lines) + "\n")
        sys.exit(1)

    try:
        placeholders = [
            p for p in path.rglob("*" + ICLOUD_PLACEHOLDER_SUFFIX) if p.name.startswith(".")
        ]
    except PermissionError:
        sys.stderr.write(f"FEHLER: Kein Lesezugriff auf '{path}'.\n{_permission_hint(path)}\n")
        sys.exit(1)

    print(f"Import-Ordner: {path}")
    if placeholders:
        sys.stderr.write(
            f"WARNUNG: {len(placeholders)} Datei(en) im Import-Ordner liegen nur in "
            "iCloud und sind nicht lokal geladen; sie werden übersprungen. Im Finder "
            "den Ordner rechtsklicken > 'Laden' bzw. 'Immer auf diesem Gerät behalten', "
            f"oder im Terminal: brctl download \"{path}\"\n"
        )


def _permission_hint(path: Path) -> str:
    return (
        f"  Kein Zugriff auf '{path}'. macOS blockiert vermutlich den Zugriff des "
        "Terminals auf iCloud Drive: Systemeinstellungen > Datenschutz & Sicherheit > "
        "Dateien und Ordner (bzw. Festplattenvollzugriff) für Terminal/iTerm/VS Code "
        "erlauben und das Terminal neu starten."
    )
