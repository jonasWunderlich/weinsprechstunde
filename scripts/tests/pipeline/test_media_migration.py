"""Tests für die einmalige Migration migrate-media (Medien neben die JSON legen)."""
import json
import unicodedata

from conftest import make_config, write_json
from conftest import weinimport as wi


def _cfg(import_dir):
    return make_config(import_dir=str(import_dir))


def _read(p):
    return json.loads(p.read_text(encoding="utf-8"))


def test_dry_run_changes_nothing(tmp_path, capsys):
    imp = tmp_path / "import"
    (imp / "Wein").mkdir(parents=True)
    (imp / "Audio").mkdir()
    (imp / "Audio" / "memo.m4a").write_bytes(b"m")
    write_json(imp / "Wein" / "2025-01-09-riesling.json", {"name": "R", "audio": "memo.m4a"})
    wi.phase_migrate_media(_cfg(imp))
    assert (imp / "Audio" / "memo.m4a").exists()
    assert _read(imp / "Wein" / "2025-01-09-riesling.json")["audio"] == "memo.m4a"
    err = capsys.readouterr().err
    assert "[Probelauf]" in err and "APPLY=1" in err


def test_apply_moves_and_renames_to_json_stem(tmp_path):
    imp = tmp_path / "import"
    (imp / "Wein").mkdir(parents=True)
    (imp / "Audio").mkdir()
    nfd = unicodedata.normalize("NFD", "Doktor Bürklin.M4A")
    (imp / "Audio" / nfd).write_bytes(b"m")
    (imp / "Wein" / "IMG_1.jpg").write_bytes(b"i")
    jf = imp / "Wein" / "2025-01-09-burklin.json"
    write_json(jf, {"name": "B", "audio": "Doktor Bürklin.m4a", "image": "IMG_1.jpg"})
    wi.phase_migrate_media(_cfg(imp), apply=True)
    data = _read(jf)
    assert data["audio"] == "2025-01-09-burklin.m4a"
    assert data["image"] == "2025-01-09-burklin.jpg"
    assert (imp / "Wein" / "2025-01-09-burklin.m4a").read_bytes() == b"m"
    assert (imp / "Wein" / "2025-01-09-burklin.jpg").read_bytes() == b"i"
    assert not (imp / "Audio" / nfd).exists()


def test_other_extension_and_icloud_and_missing_reported(tmp_path, capsys):
    imp = tmp_path / "import"
    imp.mkdir()
    (imp / "x.m4a").write_bytes(b"m")
    (imp / ".y.mp3.icloud").write_bytes(b"p")
    write_json(imp / "a.json", {"name": "A", "audio": "x.mp3"})
    write_json(imp / "b.json", {"name": "B", "audio": "y.mp3"})
    write_json(imp / "c.json", {"name": "C", "audio": "fehlt.mp3"})
    wi.phase_migrate_media(_cfg(imp), apply=True)
    assert _read(imp / "a.json")["audio"] == "a.m4a"
    err = capsys.readouterr().err
    assert "nur in iCloud" in err
    assert "fehlt.mp3' nicht im Import-Ordner gefunden" in err


def test_file_owned_by_other_wine_is_not_taken(tmp_path, capsys):
    imp = tmp_path / "import"
    (imp / "a").mkdir(parents=True)
    (imp / "b").mkdir()
    (imp / "a" / "a.m4a").write_bytes(b"m")
    write_json(imp / "a" / "a.json", {"name": "A", "audio": "a.m4a"})
    write_json(imp / "b" / "b.json", {"name": "B", "audio": "a.m4a"})
    wi.phase_migrate_media(_cfg(imp), apply=True)
    assert (imp / "a" / "a.m4a").exists()
    assert _read(imp / "b" / "b.json")["audio"] == "a.m4a"
    assert "gehört bereits zu a.json" in capsys.readouterr().err


def test_archive_is_ignored(tmp_path):
    imp = tmp_path / "import"
    (imp / "_archive").mkdir(parents=True)
    (imp / "_archive" / "old.m4a").write_bytes(b"o")
    write_json(imp / "a.json", {"name": "A", "audio": "old.m4a"})
    wi.phase_migrate_media(_cfg(imp), apply=True)
    assert (imp / "_archive" / "old.m4a").exists()
    assert _read(imp / "a.json")["audio"] == "old.m4a"
