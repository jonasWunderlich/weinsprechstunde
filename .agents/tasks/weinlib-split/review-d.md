# Review D: Backup vor JSON-Export

Verdikt: APPROVED (keine Blocker).

## Evidenz (Code gelesen)
- Vollpipeline (`weinimport.py` ohne Argument): `cli.py` `_run_full_pipeline` ruft `phase_backup` vor `phase_export`. Garantie gilt, nur wenn `backup` konfiguriert ist (`backup.py` No-Op) und wines.json existiert (sonst Warnung + Skip).
- `make export` / `make all` / `make deploy`: Makefile ruft `weinimport.py export` bzw. `prepare export image-export`; `cli.main` Zweig `export` ruft nur `phase_export`; `phase_export` enthaelt kein Backup. Garantie gilt NICHT.
- `deploy.yml`: `prepare && export && image-export`, kein backup. Garantie gilt NICHT. Zusaetzlich ist wines.json gitignored, CI hat nichts zu sichern.
- Die Analyse in backup-analysis.md stimmt in allen vier Pfaden mit dem Code ueberein.

## Regelanwendung
Garantie gilt nicht in allen Pfaden. Es gibt mehrere sinnvolle Varianten (A: in `phase_export`, neue Modulabhaengigkeit pipeline->backup; B: in `cli.main`-Zweig `export`, entkoppelt). Zusaetzlich offen: Fehlerverhalten, Verhalten ohne backup-Config. Damit darf nichts implementiert werden; OPEN DECISION ist in der Analyse mit Optionen und Empfehlung (A) dokumentiert.

## Commits
Die Commits 28eaf74 (Option A) und 923a094 (Doku) wurden ohne Entscheidung erstellt, aber per Revert (85dc898, 51fe00c) zurueckgenommen. `git diff 465958d HEAD` ist leer: Netto keine Verhaltensaenderung, keine Testdatei uebrig. Makefile und .github unveraendert gegenueber main (`git diff main..weinlib-split -- Makefile .github` leer). Verifikation aus Commit-Messages: 110 passed (Fix-Commit), 106 passed nach Revert laut Analyse; Suites nicht neu ausgefuehrt.

## Hinweis (kein Blocker)
Der Nutzer wuenscht laut Anforderung 10.1 "immer vor dem JSON-Export" als Pipeline-Teil; die Umsetzung bleibt bis zur Entscheidung A/B offen.
