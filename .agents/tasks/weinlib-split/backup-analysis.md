# Analyse: "Backup vor JSON-Export" (Req 20)

Stand: Branch weinlib-split, nur lesende Analyse. Keine Code-Änderung, kein Commit.

## Ergebnis pro Aufrufpfad

| Pfad | Garantiert? | Evidenz |
|---|---|---|
| `scripts/weinimport.py` ohne Argument (`_run_full_pipeline`) | JA (bei konfiguriertem `backup`) | `weinlib/cli.py:28` `phase_backup(config)` läuft vor `cli.py:34` `phase_export(config)`; Schreiben der wines.json erst in `weinlib/pipeline.py:321`. Einschränkung: `weinlib/backup.py:19-20` ist No-Op ohne `backup`-Config; `backup.py:31-36` überspringt mit Warnung, wenn wines.json noch nicht existiert. |
| `make export` (Phase `export`) | NEIN | `Makefile:31` ruft `weinimport.py export` -> `cli.py:100-101` ruft nur `phase_export`; `phase_export` (`pipeline.py:303-321`) enthält keinen Backup-Aufruf. |
| `make all` / `make deploy` | NEIN | `Makefile:38`, `Makefile:45`: Ziele `prepare export image-export` ohne `backup`; Backup-Phase wird nirgends aufgerufen. |
| GitHub Actions `deploy.yml` | NEIN | `deploy.yml:35`: `prepare && export && image-export`, kein `backup`. Zusätzlich: CI-Checkout hat keine wines.json (in `.gitignore:25`), daher wäre ein Backup dort ohnehin ein Skip; lokales `backup/` ist ebenfalls ignoriert (`.gitignore:21`), also ohne Persistenz im Runner. |

Fazit: Die Garantie gilt nur im Vollpipeline-Pfad. Sie gilt NICHT für Einzelphase `export`, `make export/all/deploy` und CI.

## OPEN DECISION (keine Umsetzung, mehrere sinnvolle Varianten)

Makefile und deploy.yml dürfen nicht geändert werden, daher kommen nur Code-Varianten in Frage.

Option A: Backup-Aufruf direkt in `phase_export` vor dem Schreiben (`pipeline.py` ~Z.319).
- Pro: Garantie in allen Pfaden, auch Make und CI; entspricht "Teil der Pipeline / immer vor Export".
- Contra: `pipeline` importiert `backup` (neue Abhängigkeit zwischen Modulen); im Vollpipeline-Lauf entsteht doppeltes Backup, wenn `_run_full_pipeline` es weiter aufruft (dann dort entfernen).

Option B: Im Aufrufer (`cli.main`, Zweig `export`): `phase_backup` vor `phase_export`.
- Pro: Module bleiben entkoppelt, kleine Änderung.
- Contra: Garantie gilt nur über die CLI, nicht für direkte `phase_export`-Aufrufe; Vollpipeline-Doppelaufruf muss vermieden werden.

Weitere Entscheidungen, die in beiden Varianten offen sind:
1. Verhalten bei Backup-Fehler: heute best effort (nur Warnung, `backup.py:44`, `:65`, `:77`). Option: Export abbrechen, wenn das lokale Last-Backup fehlschlägt, oder weiter wie bisher.
2. CI ohne vorhandene wines.json: Skip mit Warnung (heute schon) ist akzeptabel; alternativ Remote-Wert vorab laden (Netzwerk, größerer Eingriff).
3. Ohne `backup`-Config: stiller No-Op (heute) oder Warnung.

Empfehlung: Option A (Backup in `phase_export`, vor `write_text`, Aufruf aus `_run_full_pipeline` entfernen, damit nur ein Backup pro Lauf entsteht), Backup-Fehler weiterhin nur Warnung (Export darf nicht an Remote-Backup scheitern), CI-Skip bei fehlender wines.json beibehalten. Entscheidung beim Nutzer.

## Status
Keine Umsetzung: Option A war zuvor in 28eaf74 umgesetzt, ohne Nutzerentscheidung; die Commits 28eaf74 und 923a094 wurden per `git revert` zurückgenommen (85dc898, 51fe00c). Code entspricht wieder dem Stand vor dem Fix (`pytest scripts/tests -q` -> 106 passed). Die Entscheidung oben ist OFFEN und braucht eine Nutzerantwort (Option A/B, Fehlerverhalten, Verhalten ohne backup-Config). Bei Wahl von Option A zusätzlich einen Test über `cli.main(["export"])` ergänzen.
