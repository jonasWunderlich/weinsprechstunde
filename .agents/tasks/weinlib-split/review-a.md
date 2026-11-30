# Review A: weinlib-split (Plan Abschnitt 4, Schritte 2-4)

Verdikt: APPROVED, keine Blocker.

Geprüft: 3 Commits (c152bff config, fa14a76 ftp_transport, 187c80c pipeline), je einer pro Schritt.

Belege:
- 1:1-Move: AST-Vergleich der Top-Level-Definitionen von main:scripts/weinimport.py gegen weinlib/{config,ftp_transport,pipeline}.py. 39 Definitionen textidentisch, keine Abweichung, keine fehlende. `Wine` unverändert in config.py.
- Fassade: weinimport.py importiert explizit (keine Wildcards), absolute Imports (`from weinlib...`), `sys.path.insert` vor dem ersten weinlib-Import. Der Rest (backup/deploy/cli) bleibt unverändert im Monolithen.
- Abhängigkeiten: pipeline.py importiert nur `weinlib.config` (+ stdlib, lazy PIL/slugify), weder deploy noch ftp_transport. ftp_transport und config nur stdlib. Kein Proxy.
- Monkeypatch: Monolith ruft alle Transportfunktionen nur noch als `ft.<name>`. Die 5 geänderten Patch-Stellen (test_backup 213/233, test_deploy 160/314/567) zielen auf `ft` (definierendes Modul). Wirksamkeit: Coder-Nachweis in fa14a76, mit alten `wi`-Patches schlagen 17 Deploy/Backup-Tests fehl. Verbleibende `setattr(wi, ...)` (datetime, shutil, _deploy_ftp) betreffen noch im Monolithen definierte Namen und bleiben korrekt.
- Nicht berührt: Makefile, .github, *_probe.py, .kiro, ideas.md (kein Diff main...branch); .kiro/hooks und ideas.md bleiben untracked.
- Verifikation: Commit-Messages dokumentieren pytest scripts/tests 106 passed in jedem Schritt, plus `--help` für die ersten beiden Schritte. Nicht erneut ausgeführt, kein konkreter Zweifel.

Nicht geprüft: Probe-Import und `make -n` (gehören laut Plan zu Schritt 8).
