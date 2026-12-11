<div align="center">

<img src="frontend/projects/weinliste/public/logo.svg" alt="Weinsprechstunde Logo" width="96" />

# Weinsprechstunde

**Unsere Weinverkostungen als Wand aus Flaschen: fotografieren, im Editor pflegen, per Pipeline veröffentlichen.**

[![Deploy](https://github.com/jonasWunderlich/weinsprechstunde/actions/workflows/deploy.yml/badge.svg)](https://github.com/jonasWunderlich/weinsprechstunde/actions/workflows/deploy.yml)
![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![Vitest](https://img.shields.io/badge/Tests-Vitest%20%C2%B7%20pytest-6E9F18?logo=vitest&logoColor=white)
![Claude Vision](https://img.shields.io/badge/KI-Claude%20Vision-D97757?logo=anthropic&logoColor=white)
![Deploy FTPES](https://img.shields.io/badge/Deploy-FTPES-555555)

[**weinsprechstunde.de**](https://weinsprechstunde.de/) · [Architektur](#-architektur-auf-einen-blick) · [Features](#-features) · [Codebase](#-codebase) · [Loslegen](#-loslegen)

</div>

<p align="center">
  <img src="docs/images/weinliste-kacheln.jpg" alt="Die öffentliche Weinliste als Kachelwand mit Infos, Bewertungskreisen und Medien-Buttons" width="900" />
  <br/><sub>Die öffentliche Weinliste (hier mit Demo-Daten und eingeblendeten Infos).</sub>
</p>

---

## 🍷 Worum geht's?

Die Weinsprechstunde ist ein kleines Monorepo aus **drei Teilen, die über Dateien zusammenspielen**:

| | Teil | Was es tut | Wo |
|---|---|---|---|
| 🖼️ | **Weinliste** | Öffentliche Angular-App: Kachelwand oder Liste aller verkosteten Weine, mit Filtern, Sortierung, Detailansicht, Audio und Video. | [`frontend/projects/weinliste`](frontend/projects/weinliste) |
| ✍️ | **Editor** | Angular-App ohne Backend, arbeitet direkt im (iCloud-)Import-Ordner über die File System Access API. Mit KI-Etikettenerkennung und Katalogsuche. | [`frontend/projects/editor`](frontend/projects/editor) |
| ⚙️ | **Pipeline** | Python-CLI, die die Rohdaten aufbereitet, `wines.json` erzeugt, Bilder skaliert, sichert und per FTPES deployt. | [`scripts/`](scripts) |

Dazwischen gibt es **kein Backend und keine Datenbank**: Ein Wein ist eine JSON-Datei neben seinem Foto. Was im Ordner liegt, ist die Wahrheit.

---

## 🗺️ Architektur auf einen Blick

```mermaid
flowchart LR
    subgraph Erfassen["📱 Erfassen"]
        Foto["Flaschenfoto<br/>(iPhone)"]
    end

    subgraph Ordner["☁️ Import-Ordner (iCloud Drive)"]
        direction TB
        Bilder["IMG_1234.jpg<br/>…"]
        JSON["2026-11-20-<i>wein</i>.json<br/>+ Bild / Audio / Video"]
        Archiv["_archive/"]
    end

    subgraph Editor["✍️ Editor (Chrome, /edit)"]
        direction TB
        Form["Formular +<br/>Auto-Save"]
        Wizard["Etiketten-Wizard"]
    end

    subgraph APIs["🌐 Externe Dienste"]
        direction TB
        Claude["Claude Vision<br/>Haiku → Sonnet"]
        WineAPI["wineapi.io"]
        Vinofyi["vinofyi.com"]
    end

    subgraph Pipeline["⚙️ Pipeline (make deploy / GitHub Actions)"]
        direction TB
        P1["backup → optimize-images →<br/>prepare → export → image-export"]
        Build["Angular-Build<br/>Weinliste + Editor"]
    end

    subgraph Server["🌍 weinsprechstunde.de"]
        direction TB
        Liste["Weinliste /"]
        EditApp["Editor /edit"]
        Daten["data/wines.json<br/>images/ audio/ video/"]
    end

    Foto -- iCloud-Sync --> Bilder
    Bilder <-- "File System Access API" --> Editor
    JSON <-- "liest & schreibt" --> Editor
    Wizard -. "Etikett lesen" .-> Claude
    Form -. "Katalogsuche" .-> WineAPI
    Form -. "Katalogsuche" .-> Vinofyi
    Wizard -. "Abgleich" .-> WineAPI & Vinofyi
    JSON --> P1
    P1 --> Build
    Build -- FTPES --> Server
    Daten --> Liste
```

### Der Weg eines Weins

```mermaid
sequenceDiagram
    autonumber
    actor J as Verkoster:in
    participant O as Import-Ordner
    participant E as Editor
    participant K as KI + Kataloge
    participant P as Pipeline
    participant W as Weinliste

    J->>O: Flasche fotografieren (iCloud-Sync)
    E->>O: Ordner scannen → Bild ist „unbekannter Wein“
    J->>E: Etiketten-Wizard starten
    E->>K: Etikett lesen (Haiku, bei Bedarf Sonnet)
    K-->>E: Name, Jahrgang, Weingut … + Katalogtreffer
    J->>E: Liste prüfen, bestätigen
    E->>O: JSON mit Bildnamen neben das Foto schreiben
    J->>E: Bewertung, Preis, Notizen ergänzen (Auto-Save)
    P->>O: prepare: Datum aus EXIF, umbenennen, normalisieren
    P->>P: export → wines.json, Bilder skalieren
    P->>W: Build + Deploy per FTPES
    W-->>J: Wein erscheint auf weinsprechstunde.de
```

---

## ✨ Features

### 🖼️ Weinliste: die öffentliche Weinwand

<p align="center">
  <img src="docs/images/weinliste-detail.jpg" alt="Aufgeklappte Detailansicht eines Weins mit Profil, Bewertung, Foto und Audio-Player" width="820" />
  <br/><sub>Die Detailansicht klappt direkt im Raster auf, mit Foto und Audio-Player (Demo-Daten).</sub>
</p>

- **Kachelwand oder Liste**: Raster mit Flaschenfotos, umschaltbar auf eine kompakte Listenansicht. Info-Overlay mit Jahrgang, Name, Weingut, Rebsorte, Region und Bewertungskreis (1.0 bis 10.0).
- **Detailansicht inline**: Ein Klick öffnet das Panel direkt unter der Rasterreihe des Weins, ohne Overlay. Gruppiert nach Herkunft, Weinprofil, Verkostung und Kaufinfo.
- **🎧 Medienunterstützung**: Jeder Wein kann neben dem Foto eine **Audio-** und eine **Video-Datei** tragen (z. B. eine gesprochene Verkostungsnotiz). Kacheln mit Medien bekommen einen ▶-Button, die Detailansicht zeigt native `<audio>`- und `<video>`-Player. Unterstützt werden `.mp3 .m4a .aac .ogg .oga .wav .flac` und `.mp4 .mov .webm .m4v .ogv`.
- **Filtern und Sortieren**: Freitextsuche, zuschaltbare Filter (Rebsorte, Region, Land, Typ, Weingut, Qualität, Bewertung, Verkostungsdatum, Jahrgang) und fünf Sortierungen. Einstellungen bleiben per Cookie erhalten.
- **Tastatur**: `i` Infos, `l` Liste/Raster, `←`/`→` blättern, `Esc` schließen.
- **Schema-getrieben**: Felder und Filtertypen kommen aus [`wine-schema.json`](wine-schema.json). Ein neues Feld im Schema erscheint ohne Code-Änderung im Editor und als möglicher Filter.

### ✍️ Editor: Pflege direkt im Cloud-Ordner

- **Kein Server, kein Login**: Der Editor ist eine statische App unter `/edit`. Der Zugriff entsteht allein durch die Ordner-Freigabe im Browser (Chrome/Edge, File System Access API). Der Ordner-Handle wird in IndexedDB gemerkt.
- **Zwei Spalten**: Links alle Einträge mit denselben Filtern wie die Weinliste plus Eintragstyp-Filter (*Alle*, *Nur angelegte*, *Ohne Bilder*, *Nur unbekannte*). Rechts das Formular.
- **Unbekannte Weine**: Fotos ohne JSON erscheinen als „unbekannter Wein“ mit Datum aus EXIF. Sobald ein Name eingetragen wird, entsteht die JSON neben dem Bild.
- **Auto-Save mit Konfliktschutz**: Speichert 500 ms nach der letzten Eingabe. Hat jemand anderes die Datei inzwischen geändert, wird feldweise per Drei-Wege-Merge zusammengeführt statt überschrieben.
- **Bild- und Medien-Picker**, Autocomplete aus vorhandenen Werten, Rebsorten als Chips.
- **Archivieren statt Löschen**: Einträge samt Bild/Audio/Video wandern nach `_archive/`.

### 🔎 API-Anbindung im Editor

<p align="center">
  <img src="docs/images/editor-api-suche.png" alt="Editor mit Trefferliste der API-Suche unter dem Namensfeld und Vorschau, welche Felder übernommen werden" width="820" />
  <br/><sub>Katalogsuche direkt unter dem Namensfeld, mit Vorschau, was beim Übernehmen passiert (gemockte API-Antworten).</sub>
</p>

Unter dem Namensfeld sitzt ein **„API durchsuchen“**-Button. Er fragt die aktiven Kataloge ab und zeigt die Treffer als Liste mit Quelle, Jahrgang, Weingut, Region und Typ.

| Quelle | Schlüssel | Liefert | Rolle |
|---|---|---|---|
| [wineapi.io](https://wineapi.io) | eigener Schlüssel | Weine mit Jahrgang, Text- und Bildsuche | Hauptquelle |
| [vinofyi.com](https://vinofyi.com) | keiner | Weingut, Typ, Alkohol, Körper, Säure, Herkunft (ohne Jahrgang, ohne Bild) | kostenlose Zweitquelle |

- **Übernehmen mit Vorschau**: Vor dem Übernehmen zeigt der Editor, was sich ändert. Der Name wird ersetzt, alle anderen Felder werden **nur gefüllt, wenn sie leer sind**. Eigene Bewertung und Preis kommen nie aus einer API.
- **Herkunft pro Feld**: Jedes übernommene Feld merkt sich seine Quelle (`field_sources`: Etikett, WineAPI, vinofyi oder manuell). Diese internen Felder bleiben im Import-Ordner und werden beim Export herausgefiltert.
- **Übersetzung ohne Dienst**: Englische API-Werte (Typ, Land, Körper, Säure, Speiseempfehlungen) werden über feste Tabellen eingedeutscht.
- **Sparsam mit dem Gratis-Kontingent**: WineAPI-Anfragen werden pro Monat im Browser gezählt. Suche nur auf Knopfdruck.
- **Schlüssel bleiben im Browser**: API-Schlüssel werden in den API-Einstellungen eingetragen und nur in IndexedDB auf dem Gerät gespeichert, nie in Dateien.

### 🤖 KI-Harness: Etiketten automatisch erkennen

<table>
<tr>
<td width="50%"><img src="docs/images/wizard-auswahl.png" alt="Wizard Schritt 1: Bilder per Klick oder Rechteck auswählen" /></td>
<td width="50%"><img src="docs/images/wizard-ergebnis.png" alt="Wizard Schritt 4: Ergebnisliste mit großem Bild, erkannten Feldern und Katalogtreffer" /></td>
</tr>
<tr>
<td><sub><b>Auswahl:</b> Bilder anklicken oder ein Rechteck aufziehen, Kosten werden vorab geschätzt.</sub></td>
<td><sub><b>Ergebnis:</b> großes Bild neben den erkannten Daten, einzeln prüfbar (Mock-Daten).</sub></td>
</tr>
</table>

Der **Etiketten-Wizard** macht aus einem Stapel Flaschenfotos in vier Schritten fertige Einträge: **Auswahl → Vorbereitung → Erkennung → Ergebnis**. Er lässt sich für viele Bilder oder für einen einzelnen Wein starten.

```mermaid
flowchart TD
    A["📷 Foto"] --> B["Arbeitsbild<br/>EXIF-Ausrichtung, Drehung,<br/>optional Etikett-Ausschnitt, max. 1600 px"]
    B --> C{"Claude Haiku<br/>liest Etikett"}
    C --> D["Katalogabgleich<br/>WineAPI + vinofyi"]
    D --> E{"Einstufung"}
    E -- wahrscheinlich --> OK["✅ fertig"]
    E -- "unsicher / nicht erkannt" --> F{"Claude Sonnet<br/>(Fallback)"}
    F --> D2["Katalogabgleich"] --> E2{"Einstufung"}
    E2 -- wahrscheinlich --> OK
    E2 -- "nicht erkannt" --> G["optional: WineAPI-Bildsuche"]
    E2 -- unsicher --> R["🟡 zur Prüfung"]
    G --> R
```

- **Hybrid: günstig zuerst, stark als Fallback.** Standard ist `claude-haiku-5-5`, nur wenn das Ergebnis nicht überzeugt, folgt `claude-sonnet-5-5`. Beide Modelle sind in den Einstellungen änderbar. Die Kette bricht beim ersten *wahrscheinlich* ab ([`recognition.ts`](frontend/projects/editor/src/app/assist/recognition.ts)).
- **Strukturierte Ausgabe**: Claude liefert per JSON-Schema Name, Jahrgang, Weingut, Land, Region, Rebsorten, Typ, Qualitätsstufe und Alkohol, plus die Liste der Felder, die es *sicher* lesen konnte. Der Prompt verbietet Raten ([`claude-vision.provider.ts`](frontend/projects/editor/src/app/assist/providers/claude-vision.provider.ts)).
- **Eigene Einstufung statt API-Confidence**: Ein Treffer gilt als passend, wenn der Name ähnlich genug ist (Sørensen-Dice über Bigramme, Schwelle 0.8) und der Jahrgang übereinstimmt. Daraus wird *wahrscheinlich*, *unsicher* oder *nicht erkannt* ([`classify.ts`](frontend/projects/editor/src/app/assist/classify.ts)).
- **Mensch entscheidet**: Keine Vorauswahl beim Start, Bilder lassen sich vorab drehen, zuschneiden oder archivieren. Im Ergebnis ist jede Erkennung einzeln abwählbar, und *Übernehmen* geht erst, wenn „Ich habe die Liste geprüft“ angehakt ist.
- **Läuft komplett im Browser**: Das Anthropic-SDK wird erst bei Bedarf nachgeladen, das Originalfoto bleibt unverändert.

### ⚙️ Pipeline und Deploy

```mermaid
flowchart LR
    B["🗄️ backup<br/>wines.json sichern"] --> O["🗜️ optimize-images<br/>Originale auf max. 1400 px Höhe"]
    O --> P["🧹 prepare<br/>Bild finden, EXIF-Datum,<br/>umbenennen, Zahlen normalisieren"]
    P --> X["📦 export<br/>wines.json, sortiert,<br/>interne Felder gefiltert"]
    X --> I["🖼️ image-export<br/>auf 1200 px skalieren,<br/>Audio/Video kopieren"]
    I --> NG["🅰️ ng build<br/>Weinliste + Editor"]
    NG --> D["🚀 deploy<br/>FTPES ins Web-Root,<br/>Editor nach /edit"]
```

- **Ein Befehl**: `make deploy` führt alles aus. Jeder Push auf `main` startet dieselbe Pipeline in [GitHub Actions](.github/workflows/deploy.yml).
- **Einheitliche Dateinamen**: `prepare` benennt JSON, Bild, Audio und Video gemeinsam nach `{tasting_date}-{slug(name)}` um.
- **Medien liegen neben der JSON**: Beim Zuordnen im Editor wird Bild, Audio oder Video in den Ordner der JSON verschoben und nach ihr benannt (`2025-01-09-riesling.json` → `2025-01-09-riesling.m4a`). Die Pipeline sucht Medien nur dort. Ältere Einträge räumt `make migrate-media` einmalig auf (erst Probelauf, dann `make migrate-media APPLY=1`).
- **Zwei-Stufen-Backup**: Bei jedem Lauf ein „last“-Backup, dazu periodische Archiv-Backups mit Rotation.
- **Schonender Upload**: Bilder werden per Zeitstempel verglichen (`FORCE_IMAGES=1` erzwingt alle). Auf dem Server werden nur veraltete `.js`/`.css` gelöscht, alles andere (z. B. `.htaccess`, `backup/`) bleibt unberührt.
- **Robuste Ordnersuche**: `~`-Expansion, klare Fehlermeldung bei fehlendem Ordner und Hinweise auf iCloud-Platzhalter.

---

## 🧱 Codebase

```text
weinsprechstunde/
├── frontend/                      Angular-Workspace (Angular 22, Vitest)
│   └── projects/
│       ├── weinliste/             öffentliche App: Wand, Liste, Detailpanel, Filter
│       ├── editor/                Editor-App
│       │   └── src/app/assist/    API-Suche, Etiketten-Wizard, KI-Erkennung
│       │       └── providers/     claude-vision · wine-api · vinofyi
│       └── shared/                @weinsprechstunde/shared: Modelle, FilterService, Schema
├── scripts/
│   ├── weinimport.py              CLI-Einstieg (Fassade)
│   ├── weinlib/                   pipeline · backup · deploy · ftp_transport · config · cli
│   └── tests/                     pytest + hypothesis, nach Domäne getrennt
├── wine-schema.json               gemeinsames Feld-Schema für alle drei Teile
├── weinsprechstunde.config.json   Pfade, Bildgrößen, Deploy- und Backup-Einstellungen
├── .kiro/specs/                   Anforderungen, Design und Tasks je Domäne + Verträge
├── .github/workflows/deploy.yml   CI/CD: Pipeline, Build, Deploy bei Push auf main
└── Makefile                       Einstieg für alle Phasen und Tests
```

### Domänen und Verträge

Das Repo ist **spec-getrieben** aufgebaut: Jede Domäne hat unter [`.kiro/specs/`](.kiro/specs) eigene Anforderungen, ein Design und Tasks. Die Schnittstellen zwischen den Domänen sind als versionierte **Verträge** mit Golden Fixtures festgehalten, die von beiden Seiten getestet werden.

```mermaid
flowchart LR
    editor(["editor"]) -- "editor-output" --> imp[("import-format<br/>Ordner + JSON")]
    imp -- "import-format" --> pipeline(["pipeline"])
    pipeline -- "export-format" --> exp[("wines.json<br/>+ Medien")]
    exp -- "export-format" --> weinliste(["weinliste"])
    exp -- "deploy-input" --> deploy(["deploy-ftp"])
    build[("Angular-Build")] -- "build-output" --> deploy
    shared(["shared"]) -. "shared-api" .- editor
    shared -. "shared-api" .- weinliste
```

| Domäne | Pfade | Specs |
|---|---|---|
| `weinliste` | `frontend/projects/weinliste/**` | [weinliste](.kiro/specs/weinliste) |
| `editor` | `frontend/projects/editor/**` | [editor](.kiro/specs/editor), [wineapi-search](.kiro/specs/wineapi-search) |
| `shared` | `frontend/projects/shared/**` | [shared-api](.kiro/specs/contracts/shared-api.md) |
| `pipeline` | `scripts/weinlib/{config,pipeline,backup}.py`, `wine-schema.json` | [pipeline](.kiro/specs/pipeline) |
| `deploy-ftp` | `scripts/weinlib/{config,ftp_transport,deploy}.py` | [deploy-ftp](.kiro/specs/deploy-ftp) |

### Datenmodell

Ein Wein ist eine JSON-Datei im Import-Ordner, Medien liegen daneben und werden nur per Dateiname referenziert:

```json
{
  "name": "Keller Riesling Trocken",
  "year": 2019,
  "country": "Deutschland",
  "origin": "Rheinhessen",
  "grape": ["Riesling"],
  "producer": "Keller",
  "price": 24.5,
  "rating": 8.5,
  "tasting_date": "2021-01-18",
  "image": "2021-01-18-keller-riesling-trocken.jpg",
  "audio": null,
  "video": null,
  "alcohol": 12.5
}
```

Weitere Felder laut Schema: `type`, `quality`, `description`, `body`, `acidity`, `market_price`, `pairings`. Felder außerhalb des Schemas bleiben in jedem Schritt erhalten.

---

## 🚀 Loslegen

**Voraussetzungen:** Node 20+, Python 3.12, Chrome oder Edge für den Editor.

```bash
# Abhängigkeiten
pip install -r scripts/requirements.txt
cd frontend && npm ci && cd ..

# Lokal entwickeln
cd frontend
npm start          # Weinliste auf http://localhost:4200
npm run startedit  # Editor
```

Lokale Zugangsdaten und der Pfad zum Import-Ordner kommen in eine nicht eingecheckte `weinsprechstunde.secrets.json`. Eine Vorlage liegt in [`weinsprechstunde.secrets.example.json`](weinsprechstunde.secrets.example.json). Die API-Schlüssel für Claude und WineAPI werden **nicht** dort, sondern im Editor unter *API-Einstellungen* eingetragen.

### Make-Targets

| Befehl | Wirkung |
|---|---|
| `make all` | optimize-images → prepare → export → image-export (ohne Deploy) |
| `make deploy` | Backup, komplette Pipeline, Build beider Apps, Upload (`FORCE_IMAGES=1` lädt alle Bilder neu) |
| `make prepare` / `export` / `image-export` | einzelne Phasen |
| `make test` | alle Python-Tests |
| `make test-pipeline` / `test-deploy` / `test-config` | Python-Tests je Domäne |
| `cd frontend && npm test` | Frontend-Tests (Vitest) |
| `cd frontend && npm run lint` | ESLint |

---

<div align="center">
<sub>Screenshots zeigen Demo- bzw. Mock-Daten. Die echte Weinliste läuft auf <a href="https://weinsprechstunde.de/">weinsprechstunde.de</a>.</sub>
</div>
