# Requirements Document

## Introduction

Die Weinliste zeigt Weindetails bisher in einem modalen Popup (WineDetailDialog). Dieses Feature ersetzt den Dialog vollständig durch ein WineDetailPanel, das inline aufklappt: in der Kachelansicht (WineGrid) direkt nach der letzten Kachel der Rasterreihe des gewählten Weins, in der Listenansicht (WineList) direkt unter dem gewählten Eintrag. Es ist immer höchstens ein Panel offen.

### Abgrenzung

- Betroffen ist ausschließlich die Domäne weinliste (`frontend/projects/weinliste/**`).
- Unverändert bleiben: shared (Vertrag shared-api), Vertrag export-format, editor, pipeline, deploy-ftp. Es gibt keine Vertragsänderung und keine Versionsanhebung. Die Weinliste wird isoliert gebaut und getestet.
- Nicht Teil dieses Features: URL-/Deep-Link-Zustand, Browser-Zurück-Verhalten, mehrere gleichzeitig offene Panels, Wischgesten.
- Diese Spec liegt bewusst in einem eigenen Ordner. Nach der Umsetzung wird sie in `.kiro/specs/weinliste/requirements.md` eingefaltet; die Tabelle unten benennt, was dabei ersetzt oder geändert wird.

### Ersetzte und geänderte Anforderungen der Domänen-Spec weinliste

| Bestehend | Wirkung | Neu |
|---|---|---|
| Glossar `WineDetailDialog` | ersetzt | `WineDetailPanel` (Glossar unten) |
| Glossar `KeyboardShortcuts` | geändert | Glossar unten, Requirement 6 |
| 9.21 (Titel der Toggles) | unverändert | – |
| 10.1 | geändert (Wortlaut „im WineDetailDialog" → „im WineDetailPanel") | Requirement 6 |
| 10.4 | geändert (gilt für `i`, `l`, `←`, `→`, `Escape`, unverändert im Inhalt, Bezug auf Panel) | 6.6 |
| 10.5 | entfällt (`i` und `l` bleiben bei offenem Panel aktiv) | 6.9 |
| 10.6 | unverändert übernommen | 6.7 |
| 10.7 bis 10.12 | ersetzt (Dialog → Panel, Scrollen) | 6.1 bis 6.5 |
| 10.13 | ersetzt (Fokus-Rückgabe) | 6.8, 7.7 |
| 11.1 bis 11.3 | unverändert; 11.4 wird durch Requirement 3 erweitert (Zurück-Button zählt als Rasterzelle) | Requirement 3 |
| 12.5 und 12.6 | unverändert; 12.7 und 12.8 bleiben unverändert | – |
| 12.9 | ersetzt (Play-Button öffnet das Panel) | 1.9 bis 1.11 |
| 13.5 | erweitert (Zurück-Button bleibt, Panel bei Listenansicht) | Requirement 4 |
| 14.1 bis 14.8 | komplett ersetzt | Requirements 1, 2, 4, 5, 9 |
| 14.2 und 14.3 (Inhalt) | inhaltlich übernommen | Requirement 2 |
| 14.4 (AudioPlayer) | übernommen, zusätzlich VideoPlayer | 2.6, 2.7 |
| 14.5 bis 14.7 | ersetzt (✕ und Toggle statt Klick außerhalb) | 1.3, 1.4, 1.6, 7.7 |
| 14.8 (Scroll-Lock) | entfällt | 1.7 |

## Glossary

- **App**: Die öffentliche Weinlisten-SPA „Weinsprechstunde" (Domäne weinliste).
- **WineDetailPanel**: Inline aufklappender Detailbereich eines Weins. Ersetzt den WineDetailDialog; kein Overlay, keine Backdrop-Fläche.
- **OpenWine**: Das Wein-Objekt, dessen WineDetailPanel offen ist; höchstens eines. Der Vergleich erfolgt über die Objektidentität, nicht über den Namen.
- **WineGrid**: Kachelansicht (`repeat(auto-fill, minmax(...))`) mit WineTiles; bei aktivem ControlsRow-Filter ist die erste Rasterzelle der Zurück-Button.
- **WineList**: Listenansicht mit WineListItems.
- **WineTile / WineListItem**: Auslöser (Button) zum Öffnen und Schließen des WineDetailPanel.
- **ColumnCount**: Anzahl der Rasterspalten des WineGrid, zur Laufzeit am tatsächlichen Layout gemessen.
- **GridCellOffset**: Anzahl der Rasterzellen vor der ersten WineTile (1 mit Zurück-Button, sonst 0).
- **PanelAnchorIndex**: Index (nullbasiert, in der Folge der Weine) der WineTile, nach der das WineDetailPanel im WineGrid steht, also der letzten Kachel der Rasterreihe des OpenWine.
- **PanelPositionFunction**: Reine Funktion, die aus Kachelindex, ColumnCount, GridCellOffset und Anzahl der Weine den PanelAnchorIndex berechnet.
- **ActiveMark**: Markierung der WineTile bzw. des WineListItem des OpenWine mit der CSS-Variable `--color-active` als Innenrahmen (inner stroke) ohne Layoutverschiebung.
- **FilterService**: Einzige Quelle der Wahrheit für Filter-, Such- und Sortierzustand (Vertrag shared-api, unverändert). Die „Weinfolge" ist die über den FilterService gefilterte und sortierte Reihenfolge.
- **KeyboardShortcuts**: `i` (Info-Overlay), `l` (Grid/Liste), `→`/`←` (nächster/vorheriger Wein mit Umbruch), `Escape` (Panel schließen).
- **StickyHeader**: Fest oder haftend positionierte Kopfbereiche (NavBar, ControlsRow).
- **ReducedMotion**: Nutzereinstellung `prefers-reduced-motion: reduce`.

## Annahmen (nicht ausdrücklich entschieden)

- **A1**: `i` und `l` bleiben bei offenem WineDetailPanel aktiv (Requirement 6.9, 6.10), weil kein modaler Dialog mehr existiert.
- **A2**: Beim Wechsel Grid ↔ Liste bleibt derselbe Wein geöffnet (Requirement 6.10).
- **A3**: Ändert sich die gefilterte Menge so, dass der OpenWine fehlt, schließt das WineDetailPanel; sonst bleibt es offen und wandert mit seinem Wein (Requirement 8).
- **A4**: Auch das WineListItem des OpenWine erhält die ActiveMark (Requirement 4.3).

## Requirements

### Requirement 1: Öffnen und Schließen des WineDetailPanel

**User Story:** Als Besucher möchte ich Weindetails direkt in der Liste aufklappen, damit ich den Kontext der Weinliste nicht verliere.

Ersetzt: 14.1, 14.5, 14.6, 14.7, 14.8, 12.9.

#### Acceptance Criteria

1. THE App SHALL höchstens ein WineDetailPanel gleichzeitig anzeigen.
2. WHEN der Besucher eine WineTile oder ein WineListItem anklickt und das WineDetailPanel dieses Weins geschlossen ist, THE App SHALL das WineDetailPanel dieses Weins öffnen und dieses Wein-Objekt als OpenWine setzen.
3. WHEN der Besucher die WineTile oder das WineListItem des OpenWine erneut anklickt, THE App SHALL das WineDetailPanel schließen und keinen OpenWine mehr setzen.
4. WHEN der Besucher den Schließen-Button (✕) im WineDetailPanel betätigt, THE App SHALL das WineDetailPanel schließen und keinen OpenWine mehr setzen.
5. WHEN der Besucher eine andere WineTile oder ein anderes WineListItem anklickt, während ein WineDetailPanel offen ist, THE App SHALL das offene WineDetailPanel durch das WineDetailPanel des neu gewählten Weins ersetzen, sodass nach dem Klick genau ein WineDetailPanel sichtbar ist.
6. WHEN der Besucher außerhalb des WineDetailPanel und außerhalb von WineTile bzw. WineListItem klickt, THE App SHALL den Zustand des WineDetailPanel unverändert lassen.
7. THE App SHALL das WineDetailPanel ohne Backdrop-Fläche darstellen und das Scrollen der Seite bei geöffnetem WineDetailPanel weiterhin zulassen.
8. THE App SHALL den OpenWine über die Objektidentität des Wein-Objekts bestimmen, sodass zwei Weine mit gleichem Namen unabhängig voneinander geöffnet werden und das Öffnen des einen das WineDetailPanel des anderen nicht als geöffnet markiert.
9. WHEN der Besucher auf den Play-Button einer WineTile mit `audio` oder `video` klickt und das WineDetailPanel dieses Weins geschlossen ist, THE App SHALL das WineDetailPanel dieses Weins öffnen.
10. WHEN der Besucher auf den Play-Button der WineTile des OpenWine klickt, THE App SHALL das WineDetailPanel offen lassen und es nicht schließen.
11. WHEN der Besucher auf den Play-Button einer WineTile eines anderen Weins als des OpenWine klickt, während ein WineDetailPanel offen ist, THE App SHALL das offene WineDetailPanel durch das WineDetailPanel dieses Weins ersetzen.
12. WHEN der Besucher eine WineTile oder ein WineListItem mit Tab fokussiert und Enter drückt, THE App SHALL das WineDetailPanel dieses Weins genau wie bei einem Klick umschalten: öffnen, wenn es geschlossen ist; schließen, wenn der Wein der OpenWine ist; ersetzen, wenn das WineDetailPanel eines anderen Weins offen ist.
13. WHEN der Besucher bei fokussierter WineTile die Leertaste drückt, THE App SHALL das WineDetailPanel dieses Weins wie in Kriterium 12 umschalten und das Scrollen der Seite durch die Leertaste unterdrücken.
14. WHEN der Besucher bei fokussiertem WineListItem Enter oder die Leertaste drückt, THE App SHALL das WineDetailPanel über das native Klickverhalten des Buttons umschalten, ohne zusätzlichen eigenen Tastatur-Handler.
15. THE App SHALL pro Tastendruck (Enter bzw. Leertaste) und pro Klick genau ein Umschalten des WineDetailPanel auslösen, sodass ein einzelnes Enter das WineDetailPanel nie öffnet und sofort wieder schließt.
16. WHILE der Fokus auf der WineTile bzw. dem WineListItem des OpenWine bleibt, WHEN der Besucher erneut Enter drückt, THE App SHALL das WineDetailPanel schließen.
17. WHEN der Besucher eine WineTile per Tastatur (Enter oder Leertaste) betätigt, THE App SHALL das WineDetailPanel ohne vorherigen Erst-Tipp-Overlay-Schritt umschalten; der Erst-Tipp-Schritt bleibt auf Touch-Bedienung beschränkt (5.7).

### Requirement 2: Inhalt des WineDetailPanel

**User Story:** Als Besucher möchte ich im Panel dieselben Informationen sehen wie bisher im Dialog, damit kein Inhalt verloren geht.

Ersetzt: 14.2, 14.3, 14.4 (Inhalt übernommen).

#### Acceptance Criteria

1. WHEN das WineDetailPanel einen Wein darstellt, THE WineDetailPanel SHALL in einem festen, gestalteten Template folgende Gruppen in dieser Reihenfolge darstellen: Kopf (Name, Weingut, Jahr, RatingCircle), Herkunft (Land, Region), Weinprofil (Rebsorte(n), Typ, Qualität), Verkostung (Datum, Beschreibung), Kaufinfo (Preis), Medien (Bild, AudioPlayer, VideoPlayer).
2. IF ein Feld keinen Wert hat (nicht vorhanden, `null`, leerer String oder nur Leerzeichen, leere Liste), THEN THE WineDetailPanel SHALL weder das Feld noch dessen Beschriftung darstellen.
3. IF alle Felder einer Gruppe keinen Wert haben, THEN THE WineDetailPanel SHALL die gesamte Gruppe (inklusive Gruppenüberschrift) nicht darstellen.
4. WHEN der Wein Zusatzfelder mit Wert enthält, die in keiner Gruppe aus Kriterium 1 vorkommen, THE WineDetailPanel SHALL diese nach der letzten Gruppe als Schlüssel-Wert-Paare in der Reihenfolge ihres Auftretens im Wein darstellen.
5. WHERE der Wein `rating` hat, THE WineDetailPanel SHALL den RatingCircle im Kopf darstellen.
6. WHERE der Wein `audio` hat, THE WineDetailPanel SHALL einen AudioPlayer in der Gruppe Medien darstellen.
7. WHERE der Wein `video` hat, THE WineDetailPanel SHALL einen VideoPlayer in der Gruppe Medien darstellen.
8. IF das Bild des Weins nicht geladen werden kann, THEN THE WineDetailPanel SHALL den Bildbereich nicht darstellen und die übrigen Inhalte unverändert anzeigen.
9. THE WineDetailPanel SHALL das Bild mit einer Höhe von höchstens 100 % der Höhe des sichtbaren Bereichs (Viewport) darstellen, bei erhaltenem Seitenverhältnis und ohne Beschneidung.
10. THE WineDetailPanel SHALL den Schließen-Button (✕) im Kopf darstellen, sodass er ohne Scrollen sichtbar ist, und ihn per Tastatur fokussierbar machen mit einer zugänglichen Beschriftung.
11. THE WineDetailPanel SHALL die komplette Breite (100 %) des jeweiligen Layouts (WineGrid bzw. WineList) nutzen, bei Viewport-Breiten von 320 px bis 2560 px mit demselben Verhalten auf Desktop und Mobil.

### Requirement 3: Position im WineGrid

**User Story:** Als Besucher möchte ich das Panel direkt unter der Kachelreihe des gewählten Weins sehen, damit Panel und Kachel zusammengehören.

Ersetzt: 14.1 (Platzierung). Erweitert: 11.4 (Zurück-Button als Rasterzelle).

#### Acceptance Criteria

1. WHEN ein Wein geöffnet wird, THE WineGrid SHALL das WineDetailPanel als eigenes Element mit 100 % der Breite des Kachelrasters darstellen.
2. WHEN ein Wein geöffnet wird, THE WineGrid SHALL das WineDetailPanel unmittelbar nach der WineTile mit dem PanelAnchorIndex einfügen, sodass zwischen dieser WineTile und dem WineDetailPanel keine weitere WineTile liegt.
3. THE PanelPositionFunction SHALL den PanelAnchorIndex als Index der letzten Kachel der Rasterreihe berechnen, in der die gewählte Kachel liegt, wobei der GridCellOffset bei der Reihenzuordnung als Zelle zählt (Reihe = floor((Kachelindex + GridCellOffset) / ColumnCount)).
4. THE PanelPositionFunction SHALL einen PanelAnchorIndex liefern, der größer oder gleich dem Kachelindex und kleiner oder gleich dem Index der letzten Kachel der Weinfolge ist.
5. IF die Rasterreihe des OpenWine die letzte Reihe ist und weniger Zellen als ColumnCount enthält, THEN THE PanelPositionFunction SHALL den Index der letzten Kachel der Weinfolge liefern.
6. THE WineGrid SHALL die ColumnCount zur Laufzeit am gerenderten Layout messen (Anzahl der Kacheln mit identischem vertikalem Versatz in der ersten Reihe) und nicht aus festen Breakpoint-Werten ableiten.
7. WHEN sich die Breite des WineGrid ändert oder das Gerät gedreht wird, THE WineGrid SHALL die ColumnCount neu bestimmen und das WineDetailPanel innerhalb von 300 ms nach der Änderung in die passende Reihe verschieben, wobei der OpenWine erhalten bleibt.
8. WHILE ein aktiver ControlsRow-Filter den Zurück-Button als erste Rasterzelle anzeigt, THE WineGrid SHALL den GridCellOffset 1 verwenden; andernfalls SHALL THE WineGrid den GridCellOffset 0 verwenden.
9. WHEN das WineDetailPanel geöffnet, geschlossen oder verschoben wird, THE WineGrid SHALL die Reihenfolge der WineTiles unverändert lassen.
10. THE WineGrid SHALL das WineDetailPanel nie zwischen zwei WineTiles derselben Rasterreihe einfügen und keine WineTile auf volle Breite ziehen.
11. WHEN das WineDetailPanel geöffnet wird, THE WineGrid SHALL alle WineTiles der Weinfolge genau einmal rendern, ohne leere Rasterzellen vor dem WineDetailPanel in der Reihe des OpenWine.
12. IF die gemessene ColumnCount kleiner als 1 oder nicht bestimmbar ist, THEN THE WineGrid SHALL ColumnCount 1 verwenden.

### Requirement 4: Position und Markierung in der WineList

**User Story:** Als Besucher möchte ich in der Listenansicht die Details direkt unter dem Eintrag sehen, damit ich sofort den Bezug erkenne.

Ersetzt: 14.1 (Platzierung). Erweitert: 13.5.

#### Acceptance Criteria

1. WHEN ein WineDetailPanel geöffnet wird, THE WineList SHALL das WineDetailPanel als direkt auf das WineListItem des OpenWine folgendes Element darstellen, ohne ein weiteres WineListItem dazwischen, und mit derselben Breite wie die Liste (Abweichung höchstens 1 Pixel).
2. WHEN ein WineDetailPanel geöffnet oder geschlossen wird, THE WineList SHALL die Reihenfolge und die Anzahl aller WineListItems gegenüber dem Zustand unmittelbar vorher unverändert lassen.
3. WHILE ein WineDetailPanel offen ist, THE WineList SHALL ausschließlich das WineListItem des OpenWine mit der ActiveMark darstellen und bei allen anderen WineListItems keine ActiveMark darstellen. (Annahme A4)
4. WHEN das WineDetailPanel geschlossen wird, THE WineList SHALL die ActiveMark von allen WineListItems entfernen.
5. WHILE ein ControlsRow-Filter aktiv ist, THE WineList SHALL den Zurück-Button als erstes Element am Listenanfang oberhalb des ersten WineListItems darstellen, auch wenn ein WineDetailPanel offen ist (13.5).
6. IF der OpenWine durch einen ControlsRow-Filter nicht mehr in der gefilterten Liste enthalten ist, THEN THE WineList SHALL das WineDetailPanel schließen und die ActiveMark entfernen.

### Requirement 5: Aktive Markierung und Info-Overlay

**User Story:** Als Besucher möchte ich erkennen, welcher Wein geöffnet ist, ohne dass dieselben Infos doppelt erscheinen.

Ersetzt: 14.1 (visueller Bezug). Ergänzt: 12.4 bis 12.8.

#### Acceptance Criteria

1. WHILE ein WineDetailPanel offen ist, THE WineTile des OpenWine SHALL die ActiveMark als Innenrahmen mit einer Breite von 3 px in der Farbe der CSS-Variable `--color-active` darstellen, ohne Layoutverschiebung (Position und Größe der WineTile und aller benachbarten WineTiles ändern sich um 0 px).
2. WHILE kein WineDetailPanel für eine WineTile offen ist, THE WineTile SHALL keine ActiveMark darstellen.
3. THE App SHALL keinen Pfeil oder sonstiges Verbindungselement zwischen Kachel und WineDetailPanel darstellen.
4. WHILE das WineDetailPanel einer WineTile offen ist, THE WineTileOverlay dieser WineTile SHALL ausgeblendet sein, auch bei aktivem InfoToggle, bei Hover und bei Tipp-Zustand.
5. WHEN das WineDetailPanel einer WineTile schließt, THE WineTileOverlay dieser WineTile SHALL innerhalb von 300 ms entsprechend dem aktuellen Zustand von InfoToggle, Hover bzw. Tipp-Zustand wieder angezeigt oder ausgeblendet werden.
6. WHEN ein WineDetailPanel für einen anderen Wein geöffnet wird, THE App SHALL die ActiveMark von der bisherigen WineTile entfernen und an der WineTile des neu geöffneten Weins darstellen, sodass zu jedem Zeitpunkt höchstens eine ActiveMark sichtbar ist.
7. THE App SHALL das Erst-Tipp-Verhalten des Info-Overlays auf Mobilgeräten (12.7, 12.8) unverändert beibehalten.

### Requirement 6: Tastaturbedienung

**User Story:** Als Tastaturnutzer möchte ich mit den Pfeiltasten durch die Weine blättern, damit ich ohne Maus alle Details lesen kann.

Ersetzt: 10.1, 10.5 (entfällt), 10.7 bis 10.13. Übernommen: 10.4, 10.6.

#### Acceptance Criteria

1. WHILE ein WineDetailPanel offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des nächsten Weins der Weinfolge öffnen und das bisher offene WineDetailPanel schließen, sodass genau ein WineDetailPanel offen ist.
2. WHILE ein WineDetailPanel offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des vorherigen Weins der Weinfolge öffnen und das bisher offene WineDetailPanel schließen, sodass genau ein WineDetailPanel offen ist.
3. WHILE das WineDetailPanel des letzten Weins der Weinfolge offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des ersten Weins öffnen.
3a. WHILE das WineDetailPanel des ersten Weins der Weinfolge offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des letzten Weins öffnen.
4. WHILE kein WineDetailPanel offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des ersten Weins der Weinfolge öffnen.
4a. WHILE kein WineDetailPanel offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des letzten Weins der Weinfolge öffnen.
5. WHEN ein WineDetailPanel geöffnet wird (per Klick, Tastatur oder Wechsel per `←`/`→`), THE App SHALL die Seite (bei `prefers-reduced-motion` ohne Animation) so scrollen, dass die Oberkante des WineDetailPanel mit 12 px Abstand direkt unter dem StickyHeader liegt, soweit die Seitenlänge das zulässt.
6. WHILE der Fokus in `input`, `textarea`, `select` oder einem Element mit `contenteditable` liegt, THE App SHALL die KeyboardShortcuts (`←`, `→`, `Escape`, `i`, `l`) nicht auslösen und keinen Standardbrowser-Default dieser Tasten unterdrücken.
7. WHILE Ctrl, Cmd/Meta oder Alt gedrückt ist, THE App SHALL die KeyboardShortcuts nicht auslösen.
8. WHEN der Besucher `Escape` drückt und ein WineDetailPanel offen ist, THE App SHALL das WineDetailPanel schließen und den Fokus auf den Button der WineTile bzw. des WineListItem setzen, der das WineDetailPanel zuletzt geöffnet hat; wurde das WineDetailPanel per Tastatur geöffnet, auf den Button des aktuell geöffneten Weins.
9. WHILE ein WineDetailPanel offen ist, WHEN der Besucher `i` drückt, THE App SHALL den InfoToggle-Zustand umschalten. (Annahme A1)
10. WHILE ein WineDetailPanel offen ist, WHEN der Besucher `l` drückt, THE App SHALL zwischen WineGrid und WineList wechseln, denselben Wein geöffnet lassen und das WineDetailPanel an der passenden Stelle der neuen Ansicht darstellen. (Annahmen A1, A2)
11. THE App SHALL im FilterService weiterhin die einzige Quelle für die Weinfolge verwenden.
12. IF die Weinfolge leer ist, THEN THE App SHALL bei `←` und `→` kein WineDetailPanel öffnen und keinen Fehler anzeigen.

### Requirement 7: Barrierefreiheit

**User Story:** Als Nutzer assistiver Technologien möchte ich den Öffnen-Zustand und das Panel korrekt erfahren, damit ich die Weinliste bedienen kann.

Ersetzt: 14.5 bis 14.7 (Bedienung).

#### Acceptance Criteria

1. WHILE ein WineDetailPanel offen ist, THE WineTile- und WineListItem-Button SHALL `aria-expanded="true"` tragen.
2. WHILE ein WineDetailPanel geschlossen ist, THE WineTile- und WineListItem-Button SHALL `aria-expanded="false"` tragen.
3. WHILE das WineDetailPanel eines Weins offen ist, THE WineTile- und WineListItem-Button dieses Weins SHALL `aria-controls` mit einer ID tragen, die dem `id`-Attribut genau dieses WineDetailPanel im DOM entspricht und innerhalb der Seite eindeutig ist; WHILE das WineDetailPanel eines Weins geschlossen ist, THE WineTile- und WineListItem-Button dieses Weins SHALL kein `aria-controls` tragen, sodass `aria-controls` nie auf eine nicht vorhandene ID zeigt. `aria-expanded` bleibt unabhängig davon immer gesetzt (7.1, 7.2).
4. THE WineDetailPanel SHALL `role="region"` tragen und über `aria-labelledby` an das Element mit dem Weinnamen im Kopf des Panels gebunden sein, wobei die referenzierte ID im DOM existiert.
5. WHEN das WineDetailPanel öffnet, THE App SHALL den Tastaturfokus auf dem auslösenden Button belassen (`document.activeElement` bleibt der auslösende Button), ohne Fokus-Trap und ohne Fokusverschiebung in das Panel.
6. WHILE ein WineDetailPanel offen ist, THE WineDetailPanel SHALL alle enthaltenen Medien-Steuerelemente (Audio, Video) per Tab-Taste in DOM-Reihenfolge erreichbar machen, ohne `tabindex` mit negativem Wert.
7. WHEN der Besucher den Schließen-Button (✕) per Maus, Touch, Enter oder Leertaste betätigt, THE App SHALL das WineDetailPanel schließen und den Fokus auf den auslösenden Button der WineTile bzw. des WineListItem setzen.
8. IF der auslösende Button beim Schließen nicht mehr im DOM existiert (z. B. durch Filteränderung), THEN THE App SHALL den Fokus auf ein sichtbares, fokussierbares Element der Weinliste setzen, sodass der Fokus nicht auf `body` zurückfällt.
9. WHILE ReducedMotion aktiv ist (`prefers-reduced-motion: reduce`), THE App SHALL das WineDetailPanel beim Öffnen und Schließen ohne Animation darstellen (Übergangsdauer 0 ms).
10. THE App SHALL jede WineTile (`role="button"`, `tabindex="0"`) und jedes WineListItem (nativer `button`) als fokussierbares, bedienbares Element in DOM-Reihenfolge per Tab erreichbar machen und mit einem sichtbaren Fokusindikator darstellen, wobei der Fokusring nicht entfernt und nicht vom Innenrahmen der ActiveMark verdeckt oder ersetzt wird.
11. WHEN das WineDetailPanel geöffnet ist, THE App SHALL das WineDetailPanel per Tab erreichbar machen, indem es im WineGrid nach der letzten WineTile der Rasterreihe und in der WineList direkt nach dem auslösenden WineListItem im DOM steht, und den Schließen-Button (✕) von dort per Tab erreichbar machen.

### Requirement 8: Verhalten bei Filter- und Sortieränderung

**User Story:** Als Besucher möchte ich, dass das Panel zum Wein gehört und nicht ins Leere zeigt, wenn ich filtere.

Neu (keine bestehende Entsprechung). Annahme A3.

#### Acceptance Criteria

1. IF der OpenWine nach einer Änderung von Filter oder Sortierung nicht mehr in der Weinfolge enthalten ist, THEN THE App SHALL das WineDetailPanel schließen und danach keinen Wein als OpenWine führen.
2. IF der OpenWine nach einer Änderung von Filter oder Sortierung in der Weinfolge enthalten ist, THEN THE App SHALL das WineDetailPanel offen lassen und es direkt unter der Zeile der neuen Position des OpenWine anzeigen.
3. WHEN eine Änderung von Filter oder Sortierung abgeschlossen ist, THE App SHALL die Prüfung der Zugehörigkeit des OpenWine zur Weinfolge genau einmal je Änderung ausführen, sodass nach der Änderung höchstens ein WineDetailPanel offen ist.
4. IF kein Wein als OpenWine geführt wird (WineDetailPanel ist geschlossen), THEN THE App SHALL bei einer Änderung von Filter oder Sortierung kein WineDetailPanel öffnen.

### Requirement 9: Animation

**User Story:** Als Besucher möchte ich ein ruhiges Aufklappen, damit die Änderung nachvollziehbar ist.

Ersetzt: 14.1 (Darstellung).

#### Acceptance Criteria

1. WHEN ein WineDetailPanel öffnet, THE App SHALL das Aufklappen mit einer Dauer von 150 ms bis 250 ms animieren.
2. WHEN ein WineDetailPanel schließt, THE App SHALL das Zuklappen innerhalb von 100 ms abschließen, wobei die Animation im selben Frame wie die Nutzeraktion beginnt (0 ms Startverzögerung).
3. WHILE ReducedMotion aktiv ist, THE App SHALL das Öffnen und Schließen ohne Animation durchführen, sodass der Endzustand (geöffnet bzw. geschlossen) innerhalb von 0 ms Animationsdauer erreicht wird.
4. WHEN ein WineDetailPanel während einer laufenden Öffnungs- oder Schließanimation erneut umgeschaltet wird, THE App SHALL die laufende Animation abbrechen und die entgegengesetzte Animation vom aktuellen Zustand aus starten, ohne dass das Panel in einem Zwischenzustand verbleibt.
5. WHEN ReducedMotion während der Laufzeit aktiviert wird, THE App SHALL alle folgenden Öffnungs- und Schließvorgänge ohne Animation durchführen.

### Requirement 10: Stabilität und Medien

**User Story:** Als Besucher möchte ich, dass beim Öffnen nichts neu lädt oder zurückspringt und Medien nicht weiterlaufen.

Neu. Bezug: 15.2, 15.10.

#### Acceptance Criteria

1. WHEN ein WineDetailPanel öffnet, schließt oder verschoben wird, THE App SHALL die bereits gerenderten WineTiles und WineListItems als dieselben DOM-Elemente beibehalten (keine Zerstörung und Neuanlage), sodass für deren Bilder 0 zusätzliche Bildanfragen ausgelöst werden.
2. WHEN ein WineDetailPanel öffnet, schließt oder verschoben wird, THE App SHALL den lokalen Overlay-Zustand (offen oder geschlossen) jedes anderen WineTile unverändert lassen.
3. WHEN das WineDetailPanel schließt, THE App SHALL laufende Audio- und Video-Wiedergabe in diesem Panel innerhalb von 500 ms pausieren oder beenden.
4. WHEN das WineDetailPanel zu einem anderen Wein wechselt, THE App SHALL laufende Audio- und Video-Wiedergabe des vorherigen Weins innerhalb von 500 ms pausieren oder beenden, sodass nach dem Wechsel kein Medium des vorherigen Weins hörbar oder sichtbar abspielt.
5. WHEN sich die ColumnCount ändert, THE App SHALL die bereits gerenderten WineTiles als dieselben DOM-Elemente beibehalten und für deren Bilder 0 zusätzliche Bildanfragen auslösen.
6. THE App SHALL den OpenWine als Signal-Zustand halten und keinen lokalen Filterzustand einführen (15.10).

### Requirement 11: Tests und Isolation

**User Story:** Als Entwickler möchte ich das Feature durch automatisierte Tests absichern, damit Regressionen auffallen.

Ersetzt/passt an: bestehende Tests des WineDetailDialog, WineGrid, WineTile.

#### Acceptance Criteria

1. THE PanelPositionFunction SHALL als reine Funktion implementiert sein, die bei gleichen Eingaben immer dasselbe Ergebnis liefert, ohne DOM-Zugriff und ohne Veränderung ihrer Eingabeargumente.
2. FOR ALL gültigen Kombinationen aus Kachelindex (0 bis Anzahl−1), ColumnCount (ganzzahlig, 1 bis 12), GridCellOffset ∈ {0, 1} und Anzahl der Weine (1 bis 500), THE PanelPositionFunction SHALL einen PanelAnchorIndex liefern, der ganzzahlig ist, nicht kleiner als der Kachelindex ist, nicht hinter dem letzten Index der Rasterreihe der gewählten Kachel liegt und im Wertebereich 0 bis Anzahl−1 liegt (Property-Test mit fast-check, mindestens 100 Durchläufe).
3. FOR ALL gültigen Eingaben gemäß Kriterium 2, THE Property-Test SHALL zusätzlich prüfen, dass die Reihenfolge der Kacheln nach dem Einfügen des Panels identisch zur Reihenfolge vor dem Einfügen ist (gleiche Weine, gleiche Reihenfolge, genau ein Panel zusätzlich).
4. THE Komponententests SHALL jeden der folgenden Punkte mit mindestens einem eigenen Testfall abdecken:
   - ARIA-Zustände (`aria-expanded` true/false, `aria-controls` verweist auf die ID des Panels, `role="region"`, `aria-labelledby` verweist auf ein vorhandenes Element)
   - Toggle-Verhalten (Öffnen, erneuter Klick auf dieselbe Kachel schließt, Klick auf andere Kachel ersetzt das Panel, sodass genau ein Panel existiert)
   - Escape und ✕ schließen das Panel und geben den Fokus an die Kachel zurück
   - ActiveMark inkl. ausgeblendetem Overlay
   - Tastaturnavigation inkl. Umbruch
   - Tastatur-Toggle per Enter (öffnet, erneutes Enter bei bleibendem Fokus schließt, genau ein Umschalten pro Tastendruck, auch beim nativen Listen-Button) und Leertaste bei der WineTile (inkl. unterdrücktem Seiten-Scroll)
   - `aria-controls` nur bei offenem WineDetailPanel, Tab-Erreichbarkeit von WineTile, WineListItem, Panel und ✕-Button
   - Neuberechnung bei Größenänderung mit gemocktem ResizeObserver
   - Nicht-Neuerzeugen unbeteiligter Kacheln (Instanzidentität der DOM-Elemente bleibt beim Öffnen und Schließen erhalten)
   - Schließen bei Filteränderung (Requirement 8)
   - Stoppen von Audio und Video beim Schließen und beim Ersetzen (Wiedergabe pausiert)
5. THE Testsuite SHALL die bestehenden Tests des WineDetailDialog, WineGrid und WineTile an das WineDetailPanel anpassen, sodass nach der Anpassung keine Tests auf den WineDetailDialog verweisen und alle Tests der Weinliste fehlerfrei durchlaufen.
6. THE Weinliste SHALL isoliert gebaut und getestet werden können, wobei `git diff` gegenüber dem Ausgangsstand keine Änderungen an `frontend/projects/shared/**` zeigt und Build sowie Tests des Projekts weinliste ohne Build von shared-Änderungen erfolgreich sind.
7. IF ein Test der Weinliste-Suite fehlschlägt, THEN THE Testsuite SHALL mit einem Exit-Code ungleich 0 enden und den fehlgeschlagenen Testfall namentlich ausgeben.
