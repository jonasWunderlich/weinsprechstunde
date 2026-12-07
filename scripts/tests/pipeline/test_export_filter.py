"""Export-Feldfilter (Vertrag export-format 1.2.0, Spec wineapi-search Req 10)."""
import json

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from conftest import make_config, write_json
from conftest import weinimport as wi

FIELD_NAMES = st.sampled_from(
    ["name", "year", "note", "wineapi_id", "field_sources", "secret", "x", "alcohol"]
)
VALUES = st.one_of(st.none(), st.integers(), st.text(max_size=5), st.lists(st.text(max_size=3), max_size=2))
WINES = st.lists(st.dictionaries(FIELD_NAMES, VALUES, max_size=6), max_size=5)
EXTRA = st.lists(FIELD_NAMES, max_size=4)


@settings(max_examples=100)
@given(wines=WINES, extra=EXTRA)
def test_property_kein_ausgeschlossenes_feld_und_rest_unveraendert(wines, extra):
    out = wi.apply_export_filter(wines, extra)
    excluded = set(wi.DEFAULT_EXPORT_EXCLUDE_FIELDS) | set(extra)
    assert len(out) == len(wines)
    for before, after in zip(wines, out):
        assert not excluded & set(after)
        assert list(after) == [k for k in before if k not in excluded]
        assert all(after[k] == before[k] for k in after)


@settings(max_examples=100)
@given(wines=WINES, extra=EXTRA)
def test_property_idempotent(wines, extra):
    once = wi.apply_export_filter(wines, extra)
    assert wi.apply_export_filter(once, extra) == once


@pytest.mark.parametrize("scaffold", [True, False])
def test_export_entfernt_interne_felder_und_konfigurierte(tmp_path, scaffold):
    import_dir = tmp_path / "import"
    source = import_dir / "a.json"
    data = {"name": "A", "tasting_date": "2024-01-01", "wineapi_id": "id", "field_sources": {}, "geheim": 1}
    write_json(source, data)
    before = source.read_text(encoding="utf-8")
    export_path = tmp_path / "wines.json"
    config = make_config(import_dir=str(import_dir), export_path=str(export_path),
                         scaffold_mode=scaffold, export_exclude_fields=["geheim"])
    wi.phase_export(config)
    wines = json.loads(export_path.read_text(encoding="utf-8"))
    assert wines == [{"name": "A", "tasting_date": "2024-01-01"}]
    assert source.read_text(encoding="utf-8") == before


@pytest.mark.parametrize("value", ["wineapi_id", {"a": 1}, [1], ["ok", None]])
def test_ungueltige_config_bricht_ohne_schreiben_ab(tmp_path, value, capsys):
    import_dir = tmp_path / "import"
    write_json(import_dir / "a.json", {"name": "A"})
    export_path = tmp_path / "wines.json"
    config = make_config(import_dir=str(import_dir), export_path=str(export_path),
                         export_exclude_fields=value)
    with pytest.raises(SystemExit) as exc:
        wi.phase_export(config)
    assert exc.value.code != 0
    assert "export_exclude_fields" in capsys.readouterr().err
    assert not export_path.exists()


@pytest.mark.parametrize("value", [None, []])
def test_fehlende_config_nutzt_nur_standardliste(value):
    assert wi.parse_export_exclude_fields(value) == []
