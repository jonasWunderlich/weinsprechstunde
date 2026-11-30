# Review B: weinlib-split, Plan §4 Schritte 5-7

Verdict: APPROVED. Keine Blocker.

Geprüft (Diff main...weinlib-split, Commit-Messages; Suiten nicht neu gelaufen):
- Je ein Commit pro Schritt: e826127 backup, 0cfb0f0 deploy, c59f349 cli. Jeder dokumentiert `pytest scripts/tests -q` -> 106 passed.
- 1:1-Move: Zeilen-Multiset-Vergleich main:weinimport.py gegen alle weinlib-Module. Unterschiede sind nur Docstrings/Header, Imports und das Präfix `ft.` bei Transport-Aufrufen. Keine Logikänderung.
- `ft.<name>`-Konvention: backup.py und deploy.py importieren `from weinlib import ftp_transport as ft`. Es gibt keinen ungeprefixten Transport-Aufruf.
- Importgraph azyklisch: pipeline -> config; backup, deploy -> config, ft; cli -> backup, config, deploy, pipeline; config und ftp_transport nur stdlib. pipeline importiert weder deploy noch ftp_transport.
- Fassade weinimport.py: 1776 Bytes (< 3 KB), explizite Re-Exports, sys.path-Insert, `main()` unter `__main__`.
- Patch-Stellen: datetime/shutil -> `weinlib.backup`; `_ftps_connect`/`_download_ftp` -> `ft`; `_deploy_ftp` -> `weinlib.deploy`. Das sind 12 Zeilen in 3 Dateien, also mehr als die 9 im Plan, weil dort Zeilen zu Gruppen zusammengefasst sind. Die Commit-Messages belegen, dass die Patches wirken: Zurücksetzen auf `wi.*` lässt 6 Backup-Tests, die Properties 20/21 und die Deploy-Tests fehlschlagen.
- Makefile, .github, Probes, conftest.py: nicht im Diff. ideas.md und .kiro/hooks sind nur untracked und nicht im Branch.
- Probe-Import `weinimport._ReuseTLS_FTP` ist im cli-Commit als ok vermerkt.

Nicht verifiziert: tatsächlicher Testlauf (laut Auftrag nicht neu gestartet).
