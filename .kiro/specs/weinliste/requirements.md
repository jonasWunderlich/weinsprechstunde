# Requirements: weinliste (öffentliche Weinlisten-App)

Domäne: `frontend/projects/weinliste` (Angular SPA, Light Mode, reines SCSS). Zielgruppe: Weinkenner (Toni, Simone, Olfi, Stephan) und Weinlaien (Johannes). Orientierung an `album-collection-frontend` (album-wall → wine-wall, album-tile → wine-tile, album-tile-overlay → wine-tile-overlay, album-tile-cover → wine-tile-cover, album-list-item → wine-list-item; controls-row, nav, sort-button, scroll-top-button unverändert benannt), ohne blindes Kopieren.

Verträge:
- #[[file:.kiro/specs/contracts/export-format.md]] (Daten: `wines.json`, `wine-schema.json`, Medien)
- #[[file:.kiro/specs/contracts/shared-api.md]] (FilterService, Models, UserPreferences, `applyFiltersAndSort`)

## Glossar (nur weinliste)

- **App**: SPA „Weinsprechstunde". Lädt `data/wines.json` und `data/wine-schema.json` zur Laufzeit per HTTP (kein gebündeltes Asset, keine Abhängigkeit zum ImportScript).
- **FilterService**: einzige Quelle der Wahrheit für Filter-, Such- und Sortierzustand (Def. in shared-api). Keine Filterlogik außerhalb. Die „Weinfolge" ist die über den FilterService gefilterte und sortierte Reihenfolge.
- **UserPreferences**: Cookie `ws_prefs` ohne festes Ablaufdatum: sichtbare Zusatzfilter (nur Feldnamen), Sortierung, Ansicht.
- **ActiveFilters**: in der ControlsRow sichtbare Filter: feste Freitextsuche plus eingeblendete optionale Filter.
- **WineWall**: Hauptansicht (NavBar, ControlsRow, WineGrid bzw. WineList).
- **WineTile / WineTileOverlay / WineTileCover**: Kachel mit Bild, Info-Overlay (Jahr, Name, Weingut, Rebsorte(n), Rating-Kreis, Region) und Bildbereich mit PlaceholderIcon-Fallback. Die WineTile ist Auslöser (`role="button"`, `tabindex="0"`) zum Öffnen und Schließen des WineDetailPanel.
- **WineListItem**: Zeile (nativer `button`) mit Thumbnail (WineTileCover), Name, Weingut, Jahr, Herkunftsland, Rating; Auslöser zum Öffnen und Schließen des WineDetailPanel.
- **WineDetailPanel**: Inline aufklappender Detailbereich eines Weins mit allen Details, AudioPlayer (bei `audio`) und VideoPlayer (bei `video`); kein Overlay, keine Backdrop-Fläche.
- **OpenWine**: Das Wein-Objekt, dessen WineDetailPanel offen ist; höchstens eines. Der Vergleich erfolgt über die Objektidentität, nicht über den Namen.
- **ControlsRow**: Freitextsuche, ActiveFilters, „Mehr Filter", Sortierung, InfoToggle, ListToggle.
- **NavBar**: App-Name „Weinsprechstunde" + Logo-Platzhalter; Klick setzt Filter zurück und navigiert zu `/`; keine Menüpunkte.
- **WineGrid**: Kachelansicht (`repeat(auto-fill, minmax(...))`); rendert alle gefilterten Weine direkt (keine Paginierung, kein Nachladen); bei aktivem ControlsRow-Filter ist die erste Rasterzelle der Zurück-Button.
- **WineList**: Listenansicht mit WineListItems; rendert alle gefilterten Weine direkt (keine Paginierung, kein Nachladen).
- **ColumnCount**: Anzahl der Rasterspalten des WineGrid, zur Laufzeit am tatsächlichen Layout gemessen.
- **GridCellOffset**: Anzahl der Rasterzellen vor der ersten WineTile (1 mit Zurück-Button, sonst 0).
- **PanelAnchorIndex**: Index (nullbasiert, in der Folge der Weine) der WineTile, nach der das WineDetailPanel im WineGrid steht, also der letzten Kachel der Rasterreihe des OpenWine.
- **PanelPositionFunction**: Reine Funktion, die aus Kachelindex, ColumnCount, GridCellOffset und Anzahl der Weine den PanelAnchorIndex berechnet.
- **ActiveMark**: Markierung der WineTile bzw. des WineListItem des OpenWine mit der CSS-Variable `--color-active` als Innenrahmen (inner stroke) ohne Layoutverschiebung.
- **RatingCircle**: Kreis mit Rating (1.0–10.0), oben rechts im Overlay und im WineDetailPanel.
- **InfoToggle / ListToggle**: Schalter für Dauer-Overlay bzw. Grid/Liste.
- **KeyboardShortcuts**: `i` (Info-Overlay), `l` (Grid/Liste), `→`/`←` (nächster/vorheriger Wein mit Umbruch am Rand; ohne offenes WineDetailPanel erster/letzter Wein), `Escape` (WineDetailPanel schließen).
- **StickyHeader**: Fest oder haftend positionierte Kopfbereiche (NavBar, ControlsRow).
- **ReducedMotion**: Nutzereinstellung `prefers-reduced-motion: reduce`.

## Annahmen (nicht ausdrücklich entschieden)

- **A1**: `i` und `l` bleiben bei offenem WineDetailPanel aktiv (10.14, 10.15), weil kein modaler Dialog existiert.
- **A2**: Beim Wechsel Grid ↔ Liste bleibt derselbe Wein geöffnet (10.15).
- **A3**: Ändert sich die gefilterte Menge so, dass der OpenWine fehlt, schließt das WineDetailPanel; sonst bleibt es offen und wandert mit seinem Wein (14.65 bis 14.68).
- **A4**: Auch das WineListItem des OpenWine erhält die ActiveMark (14.43).

## Requirements

### Requirement 7: Datenladen in der App

7.1 Beim Start lädt die App die `wines.json` per HTTP-GET.
7.2 Keine direkte Abhängigkeit zum ImportScript; einzige Datenquelle ist die exportierte `wines.json`.
7.3 Während des Ladens wird ein Ladezustand angezeigt.
7.4 Schlägt der GET fehl → lesbare Fehlermeldung im Hauptbereich.
7.5 Alle Weindaten werden einmalig beim Start vollständig geladen; keine Paginierung, kein Nachladen bei Routenwechseln.
7.6 Gesamte Filterlogik im zentralen FilterService, gemeinsam von allen Komponenten und Routen genutzt.

### Requirement 8: Navigation

8.1 Oben dauerhaft eine NavBar.
8.2 Zeigt den Namen „Weinsprechstunde".
8.3 Logo-Platzhalter links neben dem Namen.
8.4 Keine Navigationsmenüpunkte (insbesondere nicht „Regionen"/„Rebsorten"); Filtern nur über die ControlsRow.
8.5 Klick auf Logo/Namen → alle Filter zurücksetzen, URL `/`.

### Requirement 9: Controls Row

9.1 Unter der NavBar dauerhaft eine ControlsRow.
9.2 Freitextsuche vergleicht case-insensitiv mit allen Feldern, deren `filter_type` im WineSchema `text-search` ist (aktuell nur `name`).
9.3 Einziger fest sichtbarer Filter ist die Freitextsuche; alle anderen optional über „Mehr Filter" zuschaltbar.
9.4 Freitextsuche: Label „Filter", Platzhalter benennt durchsuchbare Eigenschaften (z. B. „Name, Weingut, Rebsorte, Region …"); technisch nur `text-search`-Felder.
9.5 „Mehr Filter"-Button listet einzeln an-/abwählbar: Multiselect Rebsorte (`grape`), Region (`origin`); Einzelauswahl `country`, `type`, `producer`, `quality`; Bound-Filter „Bewertung ab/bis", „Verkostung ab/bis", „Jahrgang ab/bis".
9.6 Einblenden → Filter erscheint in der ControlsRow, Auswahl im Cookie gespeichert.
9.7 Ausblenden (Abwählen in der Liste oder Entfernen-Icon) → Filter entfernt, Filterwert zurückgesetzt, Cookie aktualisiert.
9.8 Jeder eingeblendete optionale Filter hat ein Entfernen-Icon (✕) neben dem Label.
9.9 Entfernen setzt auch den Filterwert zurück; kein unsichtbar wirkender Filter.
9.10 `multi-select` (Rebsorte, Region): kompaktes aufklappbares Dropdown; Trigger mit Zusammenfassung („Alle" / Einzelwert / „n gewählt"); scrollbares Checkbox-Panel mit „Zurücksetzen" und „Fertig"; Werte aus den Weindaten; keine dauerhaft sichtbare Liste.
9.11 `dropdown` (`country`, `type`, `producer`, `quality`): Einzelauswahl mit Vorschlägen aus den Weindaten.
9.12 Jede Range-Grenze ist ein eigener, unabhängig zuschaltbarer Bound-Filter: Bewertung (Zahl, Schritt 0.1, 1.0–10.0), Jahrgang (Zahl), Verkostung (Datum).
9.13 Mehrere Filter: AND zwischen Feldern; bei Multiselect OR innerhalb eines Feldes.
9.14 Sortierung: „Neueste Verkostung zuerst" (Standard), „Älteste Verkostung zuerst", „Beste Bewertung zuerst", „Teuerste zuerst", „Günstigste zuerst"; Auswahl im Cookie.
9.15 Sortieroption wirkt sofort auf die aktive Ansicht.
9.16 InfoToggle schaltet das Overlay auf allen WineTiles dauerhaft ein/aus.
9.17 InfoToggle aktiv → Overlay dauerhaft sichtbar, unabhängig von Hover/Klick.
9.18 InfoToggle inaktiv → Overlay nur per Hover (Desktop) bzw. Klick (mobil).
9.19 ListToggle wechselt zwischen WineGrid und WineList; Ansicht im Cookie.
9.20 Umschalten erhält aktive Filter und Sortierung.
9.21 InfoToggle/ListToggle tragen `title` „Tastenkürzel: i" bzw. „Tastenkürzel: l".

### Requirement 10: Tastaturkürzel

10.1 Globale Kürzel: `i` Overlay (wie InfoToggle), `l` Grid/Liste (wie ListToggle), `→` nächster, `←` vorheriger Wein im WineDetailPanel, `Escape` schließt das WineDetailPanel.
10.2 `i` schaltet den InfoToggle-Zustand um, auch bei offenem WineDetailPanel (10.14).
10.3 `l` schaltet zwischen WineGrid und WineList, auch bei offenem WineDetailPanel (10.15).
10.4 Liegt der Fokus in `input`, `textarea`, `select` oder einem Element mit `contenteditable`, lösen `i`, `l`, `←`, `→` und `Escape` nicht aus und unterdrücken keinen Standardbrowser-Default dieser Tasten.
10.5 Mit Modifier (Ctrl, Cmd/Meta, Alt) lösen `i`, `l`, `←`, `→`, `Escape` nicht aus.
10.6 WHILE ein WineDetailPanel offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des nächsten Weins der Weinfolge öffnen und das bisher offene WineDetailPanel schließen, sodass genau ein WineDetailPanel offen ist.
10.7 WHILE ein WineDetailPanel offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des vorherigen Weins der Weinfolge öffnen und das bisher offene WineDetailPanel schließen, sodass genau ein WineDetailPanel offen ist.
10.8 WHILE das WineDetailPanel des letzten Weins der Weinfolge offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des ersten Weins öffnen.
10.9 WHILE das WineDetailPanel des ersten Weins der Weinfolge offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des letzten Weins öffnen.
10.10 WHILE kein WineDetailPanel offen ist, WHEN der Besucher `→` drückt, THE App SHALL das WineDetailPanel des ersten Weins der Weinfolge öffnen.
10.11 WHILE kein WineDetailPanel offen ist, WHEN der Besucher `←` drückt, THE App SHALL das WineDetailPanel des letzten Weins der Weinfolge öffnen.
10.12 WHEN ein Wein per Tastatur gewechselt wird, THE App SHALL die WineTile bzw. das WineListItem und das WineDetailPanel vollständig in den sichtbaren Bereich scrollen, sodass der StickyHeader keines von beiden um mehr als 0 px verdeckt.
10.13 WHEN der Besucher `Escape` drückt und ein WineDetailPanel offen ist, THE App SHALL das WineDetailPanel schließen und den Fokus auf den Button der WineTile bzw. des WineListItem setzen, der das WineDetailPanel zuletzt geöffnet hat; wurde das WineDetailPanel per Tastatur geöffnet, auf den Button des aktuell geöffneten Weins.
10.14 WHILE ein WineDetailPanel offen ist, WHEN der Besucher `i` drückt, THE App SHALL den InfoToggle-Zustand umschalten. (Annahme A1)
10.15 WHILE ein WineDetailPanel offen ist, WHEN der Besucher `l` drückt, THE App SHALL zwischen WineGrid und WineList wechseln, denselben Wein geöffnet lassen und das WineDetailPanel an der passenden Stelle der neuen Ansicht darstellen. (Annahmen A1, A2)
10.16 THE App SHALL im FilterService weiterhin die einzige Quelle für die Weinfolge verwenden.
10.17 IF die Weinfolge leer ist, THEN THE App SHALL bei `←` und `→` kein WineDetailPanel öffnen und keinen Fehler anzeigen.

### Requirement 11: Kachelansicht (WineGrid)

11.1 Gefilterte, sortierte Weine in responsiver Kachelung.
11.2 Alle direkt gerendert, ohne Paginierung/Nachladen.
11.3 Keine Treffer → Hinweismeldung „keine Ergebnisse".
11.4 Bei aktivem ControlsRow-Filter (`hasActiveFilter`) als erstes Element ein Zurück-Button in Kachelgröße, der als Rasterzelle zählt (GridCellOffset 1, siehe 14.29 bis 14.40); Klick → alle Filter zurücksetzen, URL `/`.

### Requirement 12: WineTile

12.1 Weinbild (WineTileCover) oder PlaceholderIcon.
12.2 Ohne Bild → PlaceholderIcon.
12.3 RatingCircle oben rechts im Overlay, wenn `rating` vorhanden.
12.4 Overlay zeigt in festem Template: Jahr, Name, Weingut, Rebsorte(n), Rating-Kreis, Region. Felder ohne Wert entfallen; keine dynamische Generierung aus dem WineSchema.
12.5 Desktop, Maus über Kachel, InfoToggle inaktiv → Overlay ein.
12.6 Desktop, Maus weg, InfoToggle inaktiv → Overlay aus.
12.7 Mobil, Tippen, InfoToggle inaktiv → Overlay ein.
12.8 Mobil, erneutes Tippen bei sichtbarem Overlay, InfoToggle inaktiv → Overlay aus.
12.9 Wein mit `audio` oder `video` → kleiner Play-Button auf der Kachel, der das WineDetailPanel öffnet (Verhalten siehe 14.9 bis 14.11).

### Requirement 13: Listenansicht (WineList)

13.1 Gefilterte, sortierte Weine als vertikale Liste von WineListItems, wenn die Listenansicht aktiv ist.
13.2 Zeile: Thumbnail (WineTileCover mit PlaceholderIcon-Fallback), Name, Weingut, Jahr, Herkunftsland, Rating; Felder ohne Wert entfallen.
13.3 Alle direkt gerendert, ohne Paginierung/Nachladen.
13.4 Keine Treffer → Hinweismeldung.
13.5 Bei `hasActiveFilter` am Listenanfang ein Zurück-Button, der erstes Element oberhalb des ersten WineListItems bleibt, auch bei offenem WineDetailPanel (14.45); Klick → Filter zurücksetzen, URL `/`.

### Requirement 14: WineDetailPanel

Das WineDetailPanel ersetzt jeden modalen Dialog: In der Kachelansicht (WineGrid) klappt es direkt nach der letzten Kachel der Rasterreihe des gewählten Weins auf, in der Listenansicht (WineList) direkt unter dem gewählten Eintrag. Es ist immer höchstens ein Panel offen. Nicht Teil: URL-/Deep-Link-Zustand, Browser-Zurück-Verhalten, mehrere gleichzeitig offene Panels, Wischgesten. Tastaturbedienung: Requirement 10.

#### 14.A Öffnen und Schließen

14.1 THE App SHALL höchstens ein WineDetailPanel gleichzeitig anzeigen.
14.2 WHEN der Besucher eine WineTile oder ein WineListItem anklickt und das WineDetailPanel dieses Weins geschlossen ist, THE App SHALL das WineDetailPanel dieses Weins öffnen und dieses Wein-Objekt als OpenWine setzen.
14.3 WHEN der Besucher die WineTile oder das WineListItem des OpenWine erneut anklickt, THE App SHALL das WineDetailPanel schließen und keinen OpenWine mehr setzen.
14.4 WHEN der Besucher den Schließen-Button (✕) im WineDetailPanel betätigt, THE App SHALL das WineDetailPanel schließen und keinen OpenWine mehr setzen.
14.5 WHEN der Besucher eine andere WineTile oder ein anderes WineListItem anklickt, während ein WineDetailPanel offen ist, THE App SHALL das offene WineDetailPanel durch das WineDetailPanel des neu gewählten Weins ersetzen, sodass nach dem Klick genau ein WineDetailPanel sichtbar ist.
14.6 WHEN der Besucher außerhalb des WineDetailPanel und außerhalb von WineTile bzw. WineListItem klickt, THE App SHALL den Zustand des WineDetailPanel unverändert lassen.
14.7 THE App SHALL das WineDetailPanel ohne Backdrop-Fläche darstellen und das Scrollen der Seite bei geöffnetem WineDetailPanel weiterhin zulassen.
14.8 THE App SHALL den OpenWine über die Objektidentität des Wein-Objekts bestimmen, sodass zwei Weine mit gleichem Namen unabhängig voneinander geöffnet werden und das Öffnen des einen das WineDetailPanel des anderen nicht als geöffnet markiert.
14.9 WHEN der Besucher auf den Play-Button einer WineTile mit `audio` oder `video` klickt und das WineDetailPanel dieses Weins geschlossen ist, THE App SHALL das WineDetailPanel dieses Weins öffnen.
14.10 WHEN der Besucher auf den Play-Button der WineTile des OpenWine klickt, THE App SHALL das WineDetailPanel offen lassen und es nicht schließen.
14.11 WHEN der Besucher auf den Play-Button einer WineTile eines anderen Weins als des OpenWine klickt, während ein WineDetailPanel offen ist, THE App SHALL das offene WineDetailPanel durch das WineDetailPanel dieses Weins ersetzen.
14.12 WHEN der Besucher eine WineTile oder ein WineListItem mit Tab fokussiert und Enter drückt, THE App SHALL das WineDetailPanel dieses Weins genau wie bei einem Klick umschalten: öffnen, wenn es geschlossen ist; schließen, wenn der Wein der OpenWine ist; ersetzen, wenn das WineDetailPanel eines anderen Weins offen ist.
14.13 WHEN der Besucher bei fokussierter WineTile die Leertaste drückt, THE App SHALL das WineDetailPanel dieses Weins wie in 14.12 umschalten und das Scrollen der Seite durch die Leertaste unterdrücken.
14.14 WHEN der Besucher bei fokussiertem WineListItem Enter oder die Leertaste drückt, THE App SHALL das WineDetailPanel über das native Klickverhalten des Buttons umschalten, ohne zusätzlichen eigenen Tastatur-Handler.
14.15 THE App SHALL pro Tastendruck (Enter bzw. Leertaste) und pro Klick genau ein Umschalten des WineDetailPanel auslösen, sodass ein einzelnes Enter das WineDetailPanel nie öffnet und sofort wieder schließt.
14.16 WHILE der Fokus auf der WineTile bzw. dem WineListItem des OpenWine bleibt, WHEN der Besucher erneut Enter drückt, THE App SHALL das WineDetailPanel schließen.
14.17 WHEN der Besucher eine WineTile per Tastatur (Enter oder Leertaste) betätigt, THE App SHALL das WineDetailPanel ohne vorherigen Erst-Tipp-Overlay-Schritt umschalten; der Erst-Tipp-Schritt bleibt auf Touch-Bedienung beschränkt (14.53).

#### 14.B Inhalt

14.18 WHEN das WineDetailPanel einen Wein darstellt, THE WineDetailPanel SHALL in einem festen, gestalteten Template (keine Tabelle, keine Schema-Generierung) folgende Gruppen in dieser Reihenfolge darstellen: Kopf (Name, Weingut, Jahr, RatingCircle), Herkunft (Land, Region), Weinprofil (Rebsorte(n), Typ, Qualität), Verkostung (Datum, Beschreibung), Kaufinfo (Preis), Medien (Bild, AudioPlayer, VideoPlayer).
14.19 IF ein Feld keinen Wert hat (nicht vorhanden, `null`, leerer String oder nur Leerzeichen, leere Liste), THEN THE WineDetailPanel SHALL weder das Feld noch dessen Beschriftung darstellen.
14.20 IF alle Felder einer Gruppe keinen Wert haben, THEN THE WineDetailPanel SHALL die gesamte Gruppe (inklusive Gruppenüberschrift) nicht darstellen.
14.21 WHEN der Wein Zusatzfelder mit Wert enthält, die in keiner Gruppe aus 14.18 vorkommen, THE WineDetailPanel SHALL diese nach der letzten Gruppe als Schlüssel-Wert-Paare in der Reihenfolge ihres Auftretens im Wein darstellen.
14.22 WHERE der Wein `rating` hat, THE WineDetailPanel SHALL den RatingCircle im Kopf darstellen.
14.23 WHERE der Wein `audio` hat, THE WineDetailPanel SHALL einen AudioPlayer in der Gruppe Medien darstellen.
14.24 WHERE der Wein `video` hat, THE WineDetailPanel SHALL einen VideoPlayer in der Gruppe Medien darstellen.
14.25 IF das Bild des Weins nicht geladen werden kann, THEN THE WineDetailPanel SHALL den Bildbereich nicht darstellen und die übrigen Inhalte unverändert anzeigen.
14.26 THE WineDetailPanel SHALL das Bild mit einer Höhe von höchstens 100 % der Höhe des sichtbaren Bereichs (Viewport) darstellen, bei erhaltenem Seitenverhältnis und ohne Beschneidung.
14.27 THE WineDetailPanel SHALL den Schließen-Button (✕) im Kopf darstellen, sodass er ohne Scrollen sichtbar ist, und ihn per Tastatur fokussierbar machen mit einer zugänglichen Beschriftung.
14.28 THE WineDetailPanel SHALL die komplette Breite (100 %) des jeweiligen Layouts (WineGrid bzw. WineList) nutzen, bei Viewport-Breiten von 320 px bis 2560 px mit demselben Verhalten auf Desktop und Mobil.

#### 14.C Position im WineGrid

14.29 WHEN ein Wein geöffnet wird, THE WineGrid SHALL das WineDetailPanel als eigenes Element mit 100 % der Breite des Kachelrasters darstellen.
14.30 WHEN ein Wein geöffnet wird, THE WineGrid SHALL das WineDetailPanel unmittelbar nach der WineTile mit dem PanelAnchorIndex einfügen, sodass zwischen dieser WineTile und dem WineDetailPanel keine weitere WineTile liegt.
14.31 THE PanelPositionFunction SHALL den PanelAnchorIndex als Index der letzten Kachel der Rasterreihe berechnen, in der die gewählte Kachel liegt, wobei der GridCellOffset bei der Reihenzuordnung als Zelle zählt (Reihe = floor((Kachelindex + GridCellOffset) / ColumnCount)).
14.32 THE PanelPositionFunction SHALL einen PanelAnchorIndex liefern, der größer oder gleich dem Kachelindex und kleiner oder gleich dem Index der letzten Kachel der Weinfolge ist.
14.33 IF die Rasterreihe des OpenWine die letzte Reihe ist und weniger Zellen als ColumnCount enthält, THEN THE PanelPositionFunction SHALL den Index der letzten Kachel der Weinfolge liefern.
14.34 THE WineGrid SHALL die ColumnCount zur Laufzeit am gerenderten Layout messen (Anzahl der Kacheln mit identischem vertikalem Versatz in der ersten Reihe) und nicht aus festen Breakpoint-Werten ableiten.
14.35 WHEN sich die Breite des WineGrid ändert oder das Gerät gedreht wird, THE WineGrid SHALL die ColumnCount neu bestimmen und das WineDetailPanel innerhalb von 300 ms nach der Änderung in die passende Reihe verschieben, wobei der OpenWine erhalten bleibt.
14.36 WHILE ein aktiver ControlsRow-Filter den Zurück-Button als erste Rasterzelle anzeigt, THE WineGrid SHALL den GridCellOffset 1 verwenden; andernfalls SHALL THE WineGrid den GridCellOffset 0 verwenden.
14.37 WHEN das WineDetailPanel geöffnet, geschlossen oder verschoben wird, THE WineGrid SHALL die Reihenfolge der WineTiles unverändert lassen.
14.38 THE WineGrid SHALL das WineDetailPanel nie zwischen zwei WineTiles derselben Rasterreihe einfügen und keine WineTile auf volle Breite ziehen.
14.39 WHEN das WineDetailPanel geöffnet wird, THE WineGrid SHALL alle WineTiles der Weinfolge genau einmal rendern, ohne leere Rasterzellen vor dem WineDetailPanel in der Reihe des OpenWine.
14.40 IF die gemessene ColumnCount kleiner als 1 oder nicht bestimmbar ist, THEN THE WineGrid SHALL ColumnCount 1 verwenden.

#### 14.D Position und Markierung in der WineList

14.41 WHEN ein WineDetailPanel geöffnet wird, THE WineList SHALL das WineDetailPanel als direkt auf das WineListItem des OpenWine folgendes Element darstellen, ohne ein weiteres WineListItem dazwischen, und mit derselben Breite wie die Liste (Abweichung höchstens 1 Pixel).
14.42 WHEN ein WineDetailPanel geöffnet oder geschlossen wird, THE WineList SHALL die Reihenfolge und die Anzahl aller WineListItems gegenüber dem Zustand unmittelbar vorher unverändert lassen.
14.43 WHILE ein WineDetailPanel offen ist, THE WineList SHALL ausschließlich das WineListItem des OpenWine mit der ActiveMark darstellen und bei allen anderen WineListItems keine ActiveMark darstellen. (Annahme A4)
14.44 WHEN das WineDetailPanel geschlossen wird, THE WineList SHALL die ActiveMark von allen WineListItems entfernen.
14.45 WHILE ein ControlsRow-Filter aktiv ist, THE WineList SHALL den Zurück-Button als erstes Element am Listenanfang oberhalb des ersten WineListItems darstellen, auch wenn ein WineDetailPanel offen ist (13.5).
14.46 IF der OpenWine durch einen ControlsRow-Filter nicht mehr in der gefilterten Liste enthalten ist, THEN THE WineList SHALL das WineDetailPanel schließen und die ActiveMark entfernen.

#### 14.E Aktive Markierung und Info-Overlay

14.47 WHILE ein WineDetailPanel offen ist, THE WineTile des OpenWine SHALL die ActiveMark als Innenrahmen mit einer Breite von 3 px in der Farbe der CSS-Variable `--color-active` darstellen, ohne Layoutverschiebung (Position und Größe der WineTile und aller benachbarten WineTiles ändern sich um 0 px).
14.48 WHILE kein WineDetailPanel für eine WineTile offen ist, THE WineTile SHALL keine ActiveMark darstellen.
14.49 THE App SHALL keinen Pfeil oder sonstiges Verbindungselement zwischen Kachel und WineDetailPanel darstellen.
14.50 WHILE das WineDetailPanel einer WineTile offen ist, THE WineTileOverlay dieser WineTile SHALL ausgeblendet sein, auch bei aktivem InfoToggle, bei Hover und bei Tipp-Zustand.
14.51 WHEN das WineDetailPanel einer WineTile schließt, THE WineTileOverlay dieser WineTile SHALL innerhalb von 300 ms entsprechend dem aktuellen Zustand von InfoToggle, Hover bzw. Tipp-Zustand wieder angezeigt oder ausgeblendet werden.
14.52 WHEN ein WineDetailPanel für einen anderen Wein geöffnet wird, THE App SHALL die ActiveMark von der bisherigen WineTile entfernen und an der WineTile des neu geöffneten Weins darstellen, sodass zu jedem Zeitpunkt höchstens eine ActiveMark sichtbar ist.
14.53 THE App SHALL das Erst-Tipp-Verhalten des Info-Overlays auf Mobilgeräten (12.7, 12.8) unverändert beibehalten.

#### 14.F Barrierefreiheit

14.54 WHILE ein WineDetailPanel offen ist, THE WineTile- und WineListItem-Button SHALL `aria-expanded="true"` tragen.
14.55 WHILE ein WineDetailPanel geschlossen ist, THE WineTile- und WineListItem-Button SHALL `aria-expanded="false"` tragen.
14.56 WHILE das WineDetailPanel eines Weins offen ist, THE WineTile- und WineListItem-Button dieses Weins SHALL `aria-controls` mit einer ID tragen, die dem `id`-Attribut genau dieses WineDetailPanel im DOM entspricht und innerhalb der Seite eindeutig ist; WHILE das WineDetailPanel eines Weins geschlossen ist, THE WineTile- und WineListItem-Button dieses Weins SHALL kein `aria-controls` tragen, sodass `aria-controls` nie auf eine nicht vorhandene ID zeigt. `aria-expanded` bleibt unabhängig davon immer gesetzt (14.54, 14.55).
14.57 THE WineDetailPanel SHALL `role="region"` tragen und über `aria-labelledby` an das Element mit dem Weinnamen im Kopf des Panels gebunden sein, wobei die referenzierte ID im DOM existiert.
14.58 WHEN das WineDetailPanel öffnet, THE App SHALL den Tastaturfokus auf dem auslösenden Button belassen (`document.activeElement` bleibt der auslösende Button), ohne Fokus-Trap und ohne Fokusverschiebung in das Panel.
14.59 WHILE ein WineDetailPanel offen ist, THE WineDetailPanel SHALL alle enthaltenen Medien-Steuerelemente (Audio, Video) per Tab-Taste in DOM-Reihenfolge erreichbar machen, ohne `tabindex` mit negativem Wert.
14.60 WHEN der Besucher den Schließen-Button (✕) per Maus, Touch, Enter oder Leertaste betätigt, THE App SHALL das WineDetailPanel schließen und den Fokus auf den auslösenden Button der WineTile bzw. des WineListItem setzen.
14.61 IF der auslösende Button beim Schließen nicht mehr im DOM existiert (z. B. durch Filteränderung), THEN THE App SHALL den Fokus auf ein sichtbares, fokussierbares Element der Weinliste setzen, sodass der Fokus nicht auf `body` zurückfällt.
14.62 WHILE ReducedMotion aktiv ist, THE App SHALL das WineDetailPanel beim Öffnen und Schließen ohne Animation darstellen (Übergangsdauer 0 ms).
14.63 THE App SHALL jede WineTile (`role="button"`, `tabindex="0"`) und jedes WineListItem (nativer `button`) als fokussierbares, bedienbares Element in DOM-Reihenfolge per Tab erreichbar machen und mit einem sichtbaren Fokusindikator darstellen, wobei der Fokusring nicht entfernt und nicht vom Innenrahmen der ActiveMark verdeckt oder ersetzt wird.
14.64 WHEN das WineDetailPanel geöffnet ist, THE App SHALL das WineDetailPanel per Tab erreichbar machen, indem es im WineGrid nach der letzten WineTile der Rasterreihe und in der WineList direkt nach dem auslösenden WineListItem im DOM steht, und den Schließen-Button (✕) von dort per Tab erreichbar machen.

#### 14.G Verhalten bei Filter- und Sortieränderung

14.65 IF der OpenWine nach einer Änderung von Filter oder Sortierung nicht mehr in der Weinfolge enthalten ist, THEN THE App SHALL das WineDetailPanel schließen und danach keinen Wein als OpenWine führen.
14.66 IF der OpenWine nach einer Änderung von Filter oder Sortierung in der Weinfolge enthalten ist, THEN THE App SHALL das WineDetailPanel offen lassen und es direkt unter der Zeile der neuen Position des OpenWine anzeigen.
14.67 WHEN eine Änderung von Filter oder Sortierung abgeschlossen ist, THE App SHALL die Prüfung der Zugehörigkeit des OpenWine zur Weinfolge genau einmal je Änderung ausführen, sodass nach der Änderung höchstens ein WineDetailPanel offen ist.
14.68 IF kein Wein als OpenWine geführt wird (WineDetailPanel ist geschlossen), THEN THE App SHALL bei einer Änderung von Filter oder Sortierung kein WineDetailPanel öffnen.

#### 14.H Animation

14.69 WHEN ein WineDetailPanel öffnet, THE App SHALL das Aufklappen mit einer Dauer von 150 ms bis 250 ms animieren.
14.70 WHEN ein WineDetailPanel schließt, THE App SHALL das Zuklappen innerhalb von 100 ms abschließen, wobei die Animation im selben Frame wie die Nutzeraktion beginnt (0 ms Startverzögerung).
14.71 WHILE ReducedMotion aktiv ist, THE App SHALL das Öffnen und Schließen ohne Animation durchführen, sodass der Endzustand (geöffnet bzw. geschlossen) innerhalb von 0 ms Animationsdauer erreicht wird.
14.72 WHEN ein WineDetailPanel während einer laufenden Öffnungs- oder Schließanimation erneut umgeschaltet wird, THE App SHALL die laufende Animation abbrechen und die entgegengesetzte Animation vom aktuellen Zustand aus starten, ohne dass das Panel in einem Zwischenzustand verbleibt.
14.73 WHEN ReducedMotion während der Laufzeit aktiviert wird, THE App SHALL alle folgenden Öffnungs- und Schließvorgänge ohne Animation durchführen.

#### 14.I Stabilität und Medien

14.74 WHEN ein WineDetailPanel öffnet, schließt oder verschoben wird, THE App SHALL die bereits gerenderten WineTiles und WineListItems als dieselben DOM-Elemente beibehalten (keine Zerstörung und Neuanlage), sodass für deren Bilder 0 zusätzliche Bildanfragen ausgelöst werden.
14.75 WHEN ein WineDetailPanel öffnet, schließt oder verschoben wird, THE App SHALL den lokalen Overlay-Zustand (offen oder geschlossen) jedes anderen WineTile unverändert lassen.
14.76 WHEN das WineDetailPanel schließt, THE App SHALL laufende Audio- und Video-Wiedergabe in diesem Panel innerhalb von 500 ms pausieren oder beenden.
14.77 WHEN das WineDetailPanel zu einem anderen Wein wechselt, THE App SHALL laufende Audio- und Video-Wiedergabe des vorherigen Weins innerhalb von 500 ms pausieren oder beenden, sodass nach dem Wechsel kein Medium des vorherigen Weins hörbar oder sichtbar abspielt.
14.78 WHEN sich die ColumnCount ändert, THE App SHALL die bereits gerenderten WineTiles als dieselben DOM-Elemente beibehalten und für deren Bilder 0 zusätzliche Bildanfragen auslösen.
14.79 THE App SHALL den OpenWine als Signal-Zustand halten und keinen lokalen Filterzustand einführen (15.10).

### Requirement 15: Technik und Architektur (ohne 15.6)

15.1 Angular SPA mit TypeScript.
15.2 Angular Signals für reaktiven State.
15.3 Ausschließlich reines SCSS, keine UI-/CSS-Frameworks.
15.4 Responsives Layout (Desktop und mobil).
15.5 Light Mode.
15.7 Weindatenstruktur erlaubt unbekannte Zusatzfelder typsicher (`Record<string, unknown>` / Index-Signatur).
15.8 Komponenten: wine-wall, wine-tile, wine-tile-overlay, wine-tile-cover, wine-list-item, controls-row, nav, sort-button, scroll-top-button.
15.9 Angular Router für URL-Routing; Routenwechsel lösen keine Weindaten-Requests aus.
15.10 FilterService ist einzige Quelle der Wahrheit für Filterkriterien; keine Komponente hält lokalen Filter-State, der die Weinliste beeinflusst.
15.11 Struktur des Musikalben-Frontends nur als Orientierung, gezielt zugeschnitten, saubere Implementierung.
15.12 THE PanelPositionFunction SHALL als reine Funktion implementiert sein, die bei gleichen Eingaben immer dasselbe Ergebnis liefert, ohne DOM-Zugriff und ohne Veränderung ihrer Eingabeargumente.
15.13 FOR ALL gültigen Kombinationen aus Kachelindex (0 bis Anzahl−1), ColumnCount (ganzzahlig, 1 bis 12), GridCellOffset ∈ {0, 1} und Anzahl der Weine (1 bis 500), THE PanelPositionFunction SHALL einen PanelAnchorIndex liefern, der ganzzahlig ist, nicht kleiner als der Kachelindex ist, nicht hinter dem letzten Index der Rasterreihe der gewählten Kachel liegt und im Wertebereich 0 bis Anzahl−1 liegt (Property-Test mit fast-check, mindestens 100 Durchläufe).
15.14 FOR ALL gültigen Eingaben gemäß 15.13, THE Property-Test SHALL zusätzlich prüfen, dass die Reihenfolge der Kacheln nach dem Einfügen des Panels identisch zur Reihenfolge vor dem Einfügen ist (gleiche Weine, gleiche Reihenfolge, genau ein Panel zusätzlich).
15.15 THE Komponententests SHALL jeden der folgenden Punkte mit mindestens einem eigenen Testfall abdecken:
   - ARIA-Zustände (`aria-expanded` true/false, `aria-controls` verweist auf die ID des Panels, `role="region"`, `aria-labelledby` verweist auf ein vorhandenes Element)
   - Toggle-Verhalten (Öffnen, erneuter Klick auf dieselbe Kachel schließt, Klick auf andere Kachel ersetzt das Panel, sodass genau ein Panel existiert)
   - Escape und ✕ schließen das Panel und geben den Fokus an die Kachel zurück
   - ActiveMark inkl. ausgeblendetem Overlay
   - Tastaturnavigation inkl. Umbruch
   - Tastatur-Toggle per Enter (öffnet, erneutes Enter bei bleibendem Fokus schließt, genau ein Umschalten pro Tastendruck, auch beim nativen Listen-Button) und Leertaste bei der WineTile (inkl. unterdrücktem Seiten-Scroll)
   - `aria-controls` nur bei offenem WineDetailPanel, Tab-Erreichbarkeit von WineTile, WineListItem, Panel und ✕-Button
   - Neuberechnung bei Größenänderung mit gemocktem ResizeObserver
   - Nicht-Neuerzeugen unbeteiligter Kacheln (Instanzidentität der DOM-Elemente bleibt beim Öffnen und Schließen erhalten)
   - Schließen bei Filteränderung (14.65 bis 14.68)
   - Stoppen von Audio und Video beim Schließen und beim Ersetzen (Wiedergabe pausiert)
15.16 THE Testsuite SHALL die Komponenten WineGrid, WineList, WineTile, WineListItem und WineDetailPanel sowie die App-Ebene (Tastaturkürzel) abdecken, sodass alle Tests der Weinliste fehlerfrei durchlaufen.
15.17 THE Weinliste SHALL isoliert gebaut und getestet werden können, ohne Änderungen an `frontend/projects/shared/**` und ohne Build von shared-Änderungen.
15.18 IF ein Test der Weinliste-Suite fehlschlägt, THEN THE Testsuite SHALL mit einem Exit-Code ungleich 0 enden und den fehlgeschlagenen Testfall namentlich ausgeben.

### Requirement 19: Benutzereinstellungen (UserPreferences)

19.1 Einstellungen im Cookie `ws_prefs` ohne festes Ablaufdatum.
19.2 Inhalt: eingeblendete Zusatzfilter (nur Feldnamen), Sortieroption, Ansicht (Grid/Liste).
19.3 Keine aktiven Filterwerte im Cookie.
19.4 Beim Start Cookie lesen; ControlsRow und Ansicht entsprechend initialisieren.
19.5 Jede Änderung (Filter ein-/ausblenden, Sortierung, Ansicht) aktualisiert den Cookie sofort.
19.6 Ohne Cookie: keine optionalen Filter, nur Freitextsuche; Standard Sortierung „Neueste Verkostung zuerst", Ansicht Grid.
