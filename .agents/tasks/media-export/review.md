# Review media-export

Verdict: APPROVED. Geprüft: Diff main...media-export und Commit-Message-Testergebnisse (109 -> 116 -> 121 passed). Suites nicht erneut ausgeführt.

1. Verträge: export-format und deploy-input je 1.0.0 -> 1.1.0 mit Changelog. Schlüssel, Defaults, Reihenfolge (Bilder -> Audio -> Video -> Editor) und Prune-Invarianten stimmen mit config.py, pipeline.py und deploy.py überein. Der Index ist aktualisiert.
2. Geänderte Dateien nur in scripts/, Config-JSON, .kiro/specs. Makefile, .github, frontend/ und wine-schema.json sind nicht angefasst. Die Fassade weinimport.py ist nur um den Re-Export ergänzt.
3. Prune-Schutz: `_protected_prefixes` nimmt remote_audio_path und remote_video_path in dieselbe Schleife wie die Bilder auf. Leere Pfade werden übersprungen, die Basis "/" funktioniert. Tests in test_deploy.py.
4. Tests: test_media_export.py (neu), test_prepare.py (Video-Rename), test_deploy.py (Upload, leerer Pfad, MDTM, Prune); conftest ist angepasst.
5. Specs pipeline und deploy-ftp (requirements, design, tasks) sowie der contracts-index sind aktualisiert.
6. Untracked und nicht im Branch: ideas.md, .kiro/hooks/, media-export-report.md, weinlib-split/, test-ids-before.txt.

Keine Blocker. Keine neue CLI-Phase: Der Export läuft in image-export, das Deploy im selben Schritt wie die Bilder.
