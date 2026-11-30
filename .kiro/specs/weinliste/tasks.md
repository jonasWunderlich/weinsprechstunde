# Tasks: weinliste

Stand: Implementierung abgeschlossen (Historie im Archiv). Offene, optionale Test-Aufgaben:

- [ ] 1. Unit-Tests Pfeiltasten-Navigation: nächster/vorheriger Wein mit Modulo-Wrap über `filteredWines`, erster/letzter Wein bei geschlossenem Dialog, Guards (Eingabefeld, Modifier), `i`/`l` bei offenem Dialog blockiert. _Req 10.4, 10.6–10.12_
- [ ] 2. Unit-Tests Escape-Handling: schließt den Dialog, kein Effekt bei geschlossenem Dialog, Guards (Eingabefeld, Modifier). _Req 10.4, 10.6, 10.13_
- [ ] 3. Unit-Tests: App bleibt über die geteilte Library lauffähig; `applyFiltersAndSort` aus `@weinsprechstunde/shared` liefert dieselben Ergebnisse, Properties 10, 11, 14 laufen gegen die Library. _Req 15.10, Property 10/11/14_
- [ ] 4. Vertragsprüfung: `contract-fixture.spec.ts` (neu, noch nicht committet) einmal ausführen und grün bestätigen.

## Inline-Weindetails (WineDetailPanel, ersetzt WineDetailDialog)

Umgesetzt (Anforderungen: Requirement 14 mit 14.1 bis 14.79, Requirement 10 Tastaturkürzel, 11.4, 12.9, 13.5, 15.12 bis 15.18):

- [x] 5. Reine Funktionen `util/panel-position.ts` (`panelAnchorIndex`, `buildGridCells`, `countColumns`) und `util/wine-nav.ts` (`nextWine`, `scrollDelta`), Property-Tests für Anker und Zellreihenfolge. _Req 14.29 bis 14.40, 15.12 bis 15.14, 10.6 bis 10.11_
- [x] 6. `OpenWineService` (OpenWine als Signal, `toggle`/`open`/`close`, `idOf`, `focusTrigger`, Schließen bei Filteränderung) inkl. Property-Tests (höchstens ein Panel, Filter-Schließregel). _Req 14.1 bis 14.3, 14.65 bis 14.68, 14.79_
- [x] 7. `WineDetailPanel` klappt in WineGrid (nach der Rasterreihe, Zurück-Button als Rasterzelle) und WineList (direkt unter dem Eintrag) auf; WineTile/WineListItem mit ActiveMark und Toggle. _Req 14.1 bis 14.3, 11.4, 12.9, 13.5, 14.78_
- [x] 8. Tastaturbedienung: Tab, Enter und Leertaste auf Kachel und Listeneintrag (genau ein Umschalten), `←`/`→`/`Escape` mit Fokusrückgabe, `i`/`l` bei offenem Panel aktiv. _Req 10.1 bis 10.17_
- [x] 9. Barrierefreiheit: `aria-expanded`, `aria-controls`, `role="region"`, `aria-labelledby`, sichtbarer Fokusring. _Req 15.15_
- [x] 10. `WineDetailDialog` und `DialogService` samt Specs entfernt; Komponententests für Grid, Liste, Tile, ListItem, Panel und App angepasst. _Req 15.16 bis 15.18_

Vertrag: keine Vertragsänderung nötig (shared und export-format unberührt, keine Versionsanhebung). _Req 15.17_

Offen (optionale, nicht ausgeführte Tests):

- [ ] 11. Property-Tests `nextWine` (Pfeilnavigation mit Umbruch), `scrollDelta` (nichts unter dem Header) und `countColumns` samt Randfällen (Properties 24 bis 26). _Req 10.6 bis 10.12, 14.34, 14.40_
- [ ] 12. Property 27 (Overlay der aktiven Kachel unterdrückt) und Property 28 (Panel-Inhalt zeigt genau die gesetzten Felder). _Req 14.18 bis 14.21, 14.50, 14.51, 14.75_
- [ ] 13. Unit-Tests für `idOf`/`panelId`/`titleId`/`focusTrigger`, Bildfehler, Medien-Pause beim Zerstören und Animationsklasse `opening`. _Req 14.77, 15.15_
- [ ] 14. Grid-Zusatztests: ResizeObserver-Stub, Instanzidentität der Kacheln und Bilder, Doppelnamen, Fokus-Fallback. _Req 14.78, 15.15_
- [ ] 15. Zusatztests Liste (Panelbreite, Doppelnamen, Fokus nach ✕) und Scrollen (`window.scrollBy` mit `scrollDelta`, Reduced Motion). _Req 10, 15.15_

Offen (manuelle Browserprüfung, mit jsdom nicht belegbar):

- [ ] 16. Sichtbarkeit des Fokusrings auf den Covern, ActiveMark verdeckt ihn nicht.
- [ ] 17. Öffnungsanimation (150 bis 250 ms) und Wegfall bei Reduced Motion, auch bei Umschalten zur Laufzeit.
- [ ] 18. Scrollverhalten mit sticky NavBar bei Pfeiltasten-Navigation, auch bei Kachel plus Panel höher als der Viewport.
- [ ] 19. Echtes Enter/Leertaste auf Listen-Button und Kachel (genau ein Umschalten, Seiten-Scroll unterdrückt).
- [ ] 20. Tab-Reihenfolge mit echter Tastatur sowie Resize/Rotation in der Kachelansicht.
