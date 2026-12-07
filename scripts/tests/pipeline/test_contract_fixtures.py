"""Golden-Fixture-Test (Verträge import-format/editor-output -> export-format).

Die Fixture-Importdateien unter .kiro/specs/contracts/fixtures/import/ müssen durch
prepare + export exakt die Fixture fixtures/export/wines.json ergeben.
"""
import json
import shutil

from conftest import FIXTURES, REPO_ROOT, make_config
from conftest import weinimport as wi

SCHEMA = REPO_ROOT / "wine-schema.json"


def test_import_fixture_ergibt_export_fixture(tmp_path):
    import_dir = tmp_path / "import"
    shutil.copytree(FIXTURES / "import", import_dir)
    export_path = tmp_path / "out" / "wines.json"
    config = make_config(
        import_dir=str(import_dir), export_path=str(export_path), scaffold_mode=True
    )

    wi.phase_prepare(config, wi.load_wine_schema(str(SCHEMA)))
    wi.phase_export(config)

    actual = json.loads(export_path.read_text(encoding="utf-8"))
    expected = json.loads((FIXTURES / "export" / "wines.json").read_text(encoding="utf-8"))
    assert actual == expected


def test_interne_felder_nur_im_import_fixture():
    """Req 12.4: wineapi_id/field_sources im Import-Fixture, nie im Export-Fixture."""
    source = json.loads(
        (FIXTURES / "import" / "2021" / "2021-01-18-keller-riesling-trocken.json").read_text(encoding="utf-8")
    )
    assert "wineapi_id" in source and "field_sources" in source
    exported = json.loads((FIXTURES / "export" / "wines.json").read_text(encoding="utf-8"))
    for wine in exported:
        assert "wineapi_id" not in wine and "field_sources" not in wine
