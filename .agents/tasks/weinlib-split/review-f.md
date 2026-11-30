# Review F (final, Branch weinlib-split)
Geprüft gegen Repo, nicht nur gegen den Bericht.
- Tests: `.venv/bin/python -m pytest scripts/tests -q` -> 106 passed.
- Fassade `scripts/weinimport.py` 1776 B (< ca. 3 KB).
- Imports: pipeline.py importiert nur `weinlib.config` (kein deploy/ftp_transport); backup/deploy -> ftp_transport, config; cli -> übrige. DAG, keine Zyklen.
- Monkeypatch-Stellen: `git diff main -U0 -- scripts/tests` zeigt alle Patches auf definierenden Modulen (backup_mod, ft, deploy), kein Proxy. `monkeypatch.setattr` schlägt bei fehlendem Attribut fehl; Aufrufer lösen zur Laufzeit über Modul-Global auf (backup.py `datetime`/`shutil`, `ft._ftps_connect`, deploy `_deploy_ftp`, `ft._download_ftp`). Wirksamkeit durch Aufrufstellen plus Fake/boom-Tests belegt; Mutationstest nicht durchgeführt (im Bericht offen benannt), kein Blocker.
- Makefile/.github/Probes: kein Diff gegen main. ideas.md, .kiro/hooks untracked und unverändert.
- Commits: ein Commit pro Migrationsschritt; fileMatch-Steerings (3 Dateien) als letzter Commit 7c55831.
- Backup-vor-Export: Der Code-Fix (28eaf74) wurde als separater Commit gemacht und per Revert zurückgenommen; Steering (domain-pipeline.md, product.md) beschreibt den Ist-Zustand (nur Vollpipeline) und markiert die Garantie als offene Entscheidung. Bericht Abschnitt 6 dokumentiert Optionen. Erfüllt die Vorgabe "dokumentiert, Garantie als separater Commit oder offene Entscheidung".
- Kein Push/Merge.
Keine Blocker.
