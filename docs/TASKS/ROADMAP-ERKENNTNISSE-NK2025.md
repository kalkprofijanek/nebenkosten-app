# Roadmap: Erkenntnisse aus der Abrechnung 2025 und offene Arbeiten

Stand: 11. Dezember 2026, `main` bei `728d374` (PR #132); zuvor 25. Oktober
2026 (`b580222`, PR #111) und 16. Oktober 2026 (`bda4a82`, PR #85). Diese Datei ist die
Arbeitsliste. Wer einen Punkt beginnt, trägt Branch/PR ein; nach dem Merge
wird der Status auf „erledigt“ gesetzt. Reihenfolge = empfohlene
Bearbeitungsfolge. Je Punkt gilt die verlinkte Task-Datei (AGENTS.md Regel 1–2).

Ziel: Die App soll auch für andere private Vermieter (z. B. aus der
Immocation-Community) ohne Programmierkenntnisse eine prüffeste Abrechnung
ermöglichen – insbesondere nach einem **Objektkauf im laufenden Jahr**.

## Phase 0 – Offene Pull Requests (Stand 11. Dezember 2026)

Erledigt seit 25. Oktober 2026: #101 (PR-37 Teil 3) gemergt; #106 durch
neuere Dependabot-PRs ersetzt.

| #    | Inhalt                                                | Bewertung                           | Status    |
| ---- | ----------------------------------------------------- | ----------------------------------- | --------- |
| #137 | Dependabot: 17 Werkzeug-Updates                       | wie #69 auf Typecheck-Brüche prüfen | CI prüfen |
| #119 | Dependabot: `actions/deploy-pages` 5.0.0 → 5.0.1      | Patch                               | CI prüfen |
| #120 | Dependabot: `actions/download-artifact` 5.0.0 → 8.0.2 | Major-Sprung, Pages-Deploy prüfen   | CI prüfen |
| #121 | Dependabot: `actions/upload-artifact` 7.0.1 → 7.0.2   | Patch                               | CI prüfen |

## Phase 1 – Folge-PRs „Teil B“

Erledigt: PR-24 bis PR-29 Teil B mit #82 (Vergleichswerte, Klimafaktoren mit
DWD-Import, § 9b-Aufteilung nach Gradtagen, Zählertausch, Zwischenablesung,
Messentgelte); PR-HEIZKV-IMPORT und PR-HEIZKV-UI mit #74.

Aus TODO-HEIZKV-6A: Nr. 6 Monatliche Verbrauchsinformation erledigt
(PR-46, #107, #108). Offen: Nr. 7 Kleinigkeiten (Test § 6a-Block bei reiner
Flächenverteilung); Nr. 4 Fernwärme zurückgestellt.

## Phase 2 – Neue Punkte aus der Abrechnung 2025 (Nutzerauftrag 16.10.2026)

| Task                                           | Inhalt                                                                         | Abhängigkeit           | Status          |
| ---------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------- | --------------- |
| [PR-30](PR-30-EIGENTUEMERWECHSEL.md)           | Eigentümerwechsel im Jahr: Erwerberabrechnung, Bestände FIFO, Abschlag-Warnung | –                      | erledigt        |
| [PR-31](PR-31-ZAEHLERSTAND-PLAUSIBILITAET.md)  | Zählerstand-Plausibilität (Stellenverlust, Vertauschung, Stillstand, Rücklauf) | PR-27 (Gradtage)       | erledigt        |
| [PR-32](PR-32-ENERGIEBILANZ.md)                | Energiebilanz je Heizkreis (Nutzungsgrad, Jahresarbeitszahl)                   | –                      | erledigt        |
| [PR-33](PR-33-MEHRJAHRESVERGLEICH.md)          | Mehrjahresvergleich je Wohnung und Kostenart mit Ausreißern                    | –                      | erledigt        |
| [PR-34](PR-34-SCHAETZGRENZE-9A.md)             | § 9a Abs. 2: 25-%-Grenze vor jeder Schätzung anzeigen                          | –                      | erledigt        |
| [PR-35](PR-35-A3-FELDER-OBERFLAECHE.md)        | Prüfliste „neue Angaben nach Import“ (§ 9b-Auswahl seit #82 vorhanden)         | –                      | erledigt        |
| [PR-36](PR-36-REFERENZDATEN.md)                | DWD-Klimafaktoren und Heizspiegel als mitgelieferte Tabellen                   | –                      | erledigt        |
| [PR-37](PR-37-IMPORT-BEISPIELOBJEKT.md)        | Excel/CSV-Import (Mieter, Ablesebögen, Messdienst) und anonymes Beispielobjekt | PR-HEIZKV-IMPORT       | erledigt (#101) |
| [PR-38](PR-38-KURZANLEITUNG-KLEINVERMIETER.md) | Kurzanleitung „Erste Abrechnung in 60 Minuten“                                 | PR-37 (Beispielobjekt) | erledigt        |
| [PR-44](PR-44-MEDIEN-MUSTERABRECHNUNG.md)      | Screenshots, Bedienhinweise und Musterabrechnungen (ADR-0012)                  | PR-37, PR-38           | erledigt        |

## Phase 3 – Schlanke Erweiterungen (Nutzerauftrag 17.10.2026)

Leitlinie: Die App erstellt die Nebenkostenabrechnung zuverlässig; sie wird
keine vollständige Hausverwaltungssoftware. Stärke bleibt die Kombination
aus geprüfter Abrechnungsengine und lokalem KI-Agenten.

| Funktion                                          | Entscheidung                        |
| ------------------------------------------------- | ----------------------------------- |
| EPC-GiroCode für Nachzahlungen                    | umsetzen (PR-39)                    |
| Rechnungseingangsordner je Objekt verknüpfen      | umsetzen (PR-40)                    |
| KI-gestützte Belegauswertung aus diesem Ordner    | vorhandenen Workflow nutzen (PR-41) |
| Belegprüfung (Kosten ohne Rechnung und umgekehrt) | umsetzen (PR-41)                    |
| Fristenübersicht mit Kalenderexport               | nicht umsetzen (Nutzer, 21.10.2026) |
| Datenschutz bei der Verarbeitung mit KI           | erledigt (PR-43)                    |
| Korrigierte Abrechnungen / Versionsvergleich      | nicht umsetzen                      |
| Steuerliche Anlage-V-Auswertung                   | nicht umsetzen                      |
| Eigenständige Belegverwaltung mit Uploadarchiv    | nicht notwendig                     |
| Neue Datenbank oder Windows-Anwendung             | nicht notwendig                     |

| Task                                                 | Inhalt                                                                       | Abhängigkeit | Status                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- | ------------ | -------------------------------------------- |
| [PR-39](PR-39-GIROCODE.md)                           | GiroCode (EPC-QR) bei Nachzahlung; E-39-1/-2 entschieden (A/A)               | –            | erledigt (#100)                              |
| [PR-40](PR-40-RECHNUNGSORDNER-JE-OBJEKT.md)          | Rechnungsordner je Objekt verknüpfen, nur zur Prüfung (Agentenweg)           | PR-43        | erledigt (#105)                              |
| [PR-41](PR-41-KI-BELEGWORKFLOW-UND-BELEGPRUEFUNG.md) | KI-Workflow aus dem Objektordner und Belegprüfung                            | PR-40, PR-43 | Belegprüfung erledigt (#105)                 |
| [PR-42](PR-42-FRISTENUEBERSICHT.md)                  | Fristen nach § 556 Abs. 3 BGB mit `.ics`-Export                              | –            | verworfen                                    |
| [PR-43](PR-43-DATENSCHUTZ-KI-VERARBEITUNG.md)        | Datenschutz bei KI (`docs/DATENSCHUTZ-KI.md`); Nutzer entscheidet je Schritt | –            | erledigt                                     |
| [PR-45](PR-45-WASSER-NACH-ZAEHLER.md)                | Umlageschlüssel „Wasserverbrauch“ (§ 556a Abs. 1 Satz 2 BGB, ADR-0013)       | –            | erledigt (#103); E-45 entschieden 25.10.2026 |
| [PR-46](PR-46-MONATSINFORMATION.md)                  | Monatliche Verbrauchsinformation § 6a HeizKV (ADR-0014), Schritt 3 von 3     | –            | erledigt (#107, #108)                        |

Reihenfolge: PR-39 → PR-43 (Regeln festlegen) → PR-40 → PR-41. PR-42
verworfen (Nutzer, 21.10.2026).

## Phase 4 – Sicherheitshärtung (Audit 28.10.2026)

Grundlage: Sicherheitsaudit mit dem Cloudflare `security-audit-skill`
(Profil quick, beschränkt auf `packages/`, `scripts/`, `.github/`;
Quellstand `cce033c`). Im geprüften Umfang gibt es keinen bestätigten Befund,
aber zwei offene Spuren (PR-47, PR-49) und mehrere Härtungshinweise. Der
Auditbericht liegt nicht im Repository (`SECURITY.md`).

| Task                                            | Inhalt                                                                     | Abhängigkeit | Status          |
| ----------------------------------------------- | -------------------------------------------------------------------------- | ------------ | --------------- |
| [PR-47](PR-47-PDF-INHALTE-HAERTEN.md)           | PDF-Inhalte nur aus geprüften Werten (Snapshot-Prüfung, Textzwang)         | –            | erledigt (#124) |
| [PR-49](PR-49-EIGENE-HERKUNFT-UND-PAGES.md)     | Eigene Browser-Herkunft statt geteiltem github.io; Pages-Deploy absichern  | Inhaber (A)  | offen           |
| [PR-48](PR-48-RECHENLAUF-AN-EINGABEN-BINDEN.md) | Rechenlauf per `inputSha256` an Eingaben binden; Import gesperrter Stände  | PR-47        | erledigt (#126) |
| [PR-51](PR-51-IMPORT-ROBUSTHEIT.md)             | CSV-Dezimaltrennzeichen, Personenzahl, Legacy-IDs, Nachschlagetabellen     | –            | erledigt (#130) |
| [PR-52](PR-52-EXPORTDATEIEN-UND-SNAPSHOTS.md)   | Eindeutige PDF-Dateinamen, Aufbewahrung zukünftiger Snapshots              | –            | erledigt (#128) |
| [PR-50](PR-50-CI-RELEASE-HAERTUNG.md)           | Install-Skripte, pnpm-Hash, Archivprüfer, `.gitignore`, Vite ohne HMR      | –            | erledigt (#129) |
| [PR-53](PR-53-SECURITY-AUDIT-FOLGELAUF.md)      | Folgelauf (standard) über `apps/web`, `packages/core` und Zurückgestelltes | PR-47–PR-49  | offen           |

Reihenfolge = Tabellenfolge. Entschieden (Nutzer): E-47-1 = A, E-48-1 =
Empfehlung, E-48-2 = A, E-48-3 = A (Annahme, mit #126 bestätigt), E-52-1 = nur
anzeigen, E-51-1 = A, E-51-2 = 20; E-51-3 und E-51-4 als Annahme ohne Schema-
oder ID-Änderung (im PR benannt). Offen: E-49-1. PR-49 Teil A (Pages-Seiten im
Konto prüfen, Environment auf `main` beschränken) braucht keinen Code.

## Phase 5 – Erkenntnisse aus dem Abgleich der Abrechnung 2025 (Nutzerauftrag 11.12.2026)

Grundlage: lokaler, bereinigter Abgleich einer produktiven Abrechnung 2025
gegen `main` (keine Originalwerte im Repository). Bereits im Code vorhanden
und nur in den Daten nicht genutzt: Fernablesung/Monatsinformation
(ADR-0014, Prüfung ab Zeitraum 2027), Durchschnittsnutzer (ADR-0004),
Steuern und Abgaben je Lieferung (ADR-0011), CO₂-Preis je Los und § 9
Warmwasser (ADR-0010), Wasser nach Zähler (ADR-0013). Kein Code nötig für:
Zählertausch auf Funk bis 31.12.2026 (§ 5 Abs. 3 HeizKV), Wahl der
Abrechnungseinheit Wasser. Eine Mischverteilung (teils Zähler, teils
Fläche) wird bewusst nicht gebaut.

| Task                                                   | Inhalt                                                                  | Abhängigkeit     | Status |
| ------------------------------------------------------ | ----------------------------------------------------------------------- | ---------------- | ------ |
| [PR-54](PR-54-RECHENLOGIK-AUSSERHALB-DER-APP.md)       | Overlay- und Korrekturskripte erfassen, Logik in die App übernehmen     | lokale Sichtung  | offen  |
| [PR-55](PR-55-NICHT-UMLAGEFAEHIGE-ANLAGENKOSTEN.md)    | Prüfregel Anlagenmiete/Contracting in Heizkosten (§ 7 Abs. 2, 4 HeizKV) | –                | in PR  |
| [PR-56](PR-56-PFLICHTANGABEN-6A-VOR-FREIGABE.md)       | § 6a-Angaben mit Kürzungsrisiko vor PDF-Freigabe verbindlich            | –                | offen  |
| [PR-57](PR-57-UMBUCHUNG-BRENNSTOFFKONTEN.md)           | Umbuchung von Brennstoff zwischen Heizkreisen (FIFO)                    | –                | offen  |
| [PR-58](PR-58-NUTZERWECHSEL-MEHRENTGELT.md)            | Mehrentgelt durch Nutzerwechsel als Vermieteranteil (ADR-0015)          | –                | offen  |
| [PR-59](PR-59-PRUEFREGELN-VORPERIODE-9B-ZEITRAEUME.md) | Prüfregeln Vorperiode, § 9b-Vorrang, überschneidende Leistungszeiträume | PR-41 abgleichen | offen  |
| [PR-60](PR-60-VORLAEUFIGE-RECHNUNGEN.md)               | Vorläufige/geschätzte Rechnungen kennzeichnen, Hinweis im Folgejahr     | –                | offen  |
| [PR-61](PR-61-RECHENWEG-GERUNDETER-VERBRAUCH.md)       | Rechenweg im PDF mit gerundetem Verbrauch                               | –                | offen  |

Reihenfolge = Tabellenfolge. PR-55, PR-57, PR-58 ändern Schema bzw.
Rechenvertrag und laufen nacheinander (je mit ADR); PR-59 bis PR-61 können
parallel laufen. Entschieden (Nutzer, 11.12.2026): alle Entscheidungen nach Empfehlung (E-54-2 bis E-60-1). Offen: E-54-1 (nach Bestandsaufnahme).

## Offen – Nutzerwechsel, Leerstand und Heizkostenaufteilung

Grundlage sind das [fiktive Beispielobjekt](../beispiel/README.md), der
Rechenvergleich mit Mietfuchs und die Prüfung von
[§ 9b HeizkostenV](https://www.gesetze-im-internet.de/heizkostenv/__9b.html).

- [ ] **Freigabe bei Belegungslücken sperren.** Für jede abzurechnende
  Wohnung die Nutzungszeiträume innerhalb der Abrechnungsperiode prüfen.
  Eine Lücke als blockierenden Fehler mit Wohnung und Beginn und Ende des
  fehlenden Zeitraums ausgeben. Ein ausdrücklich erfasster Leerstand zählt
  als abgedeckt und sein Kostenanteil geht an den Vermieter.
  **Tests:** Lücken am Periodenanfang und -ende sowie zwischen zwei Nutzungen
  sperren die Freigabe. Regression am Beispielobjekt: Fehlt der Leerstand in
  Süd 6 ab 1. Oktober, muss die Freigabe trotz 0,00 € Kontrolldifferenz
  scheitern. Mit erfasstem Leerstand ist sie möglich.
- [ ] **Zeitanteiligen Warmwasser-Ersatzfall ergänzen.** Ist die
  Zwischenablesung für Warmwasser unmöglich oder technisch unzureichend,
  den betroffenen Warmwasserkostenanteil der Wohnung einschließlich des
  sonst verbrauchsabhängigen Teils nach Kalendertagen auf die betroffenen
  Nutzungen verteilen (§ 9b Abs. 3). Den Grund im Rechenweg ausweisen.
  **Tests:** Jahresverbrauch mit fehlendem Zwischenstand, verwertbarer
  Zwischenstand mit Vorrang für Messwerte, Wechsel in Leerstand und
  centgenaue Erhaltung des Wohnungsbetrags. Kaltes Wasser bleibt beim
  gewählten Betriebskostenschlüssel.
- [ ] **Gradtagszahlen für Heizungsgrundkosten optional machen.** Je Heizkreis
  und Abrechnungszeitraum bei Nutzerwechsel zwischen Kalendertagen und
  Gradtagszahlen wählen (§ 9b Abs. 2). Kalendertage bleiben Standard und
  gelten auch für Bestandsdaten ohne Auswahl. Den Maßstab und die Tage oder
  Promille im PDF ausweisen. Bei verwertbarer Zwischenablesung bleiben die
  Heizungsverbrauchskosten messwertbasiert und die Warmwassergrundkosten
  zeitanteilig. Den vorhandenen Ersatzfall für Heizung nach § 9b Abs. 3
  gesondert berücksichtigen.
  **Tests:** Standard und Bestandsdaten ergeben die bisherigen Beträge. Die
  Option verschiebt bei einem Wechsel die Heizungsgrundkosten zwischen den
  Nutzungen, einschließlich ausdrücklich erfassten Leerstands, bei gleichem
  Grundkostenbetrag der Wohnung. Heizungsverbrauch und Warmwasser bleiben
  bei verwertbaren Messwerten gleich. PDF und Berechnung zeigen denselben
  Maßstab.

## Offen – Brennstoffmenge und Kosten in der Einzelabrechnung

Grundlage ist das Urteil des BGH vom 04.11.2026, VIII ZR 80/26 (Rn. 20, 24,
27): Wird Brennstoff nach Verbrauch abgerechnet, muss die Abrechnung
mindestens die im Zeitraum verbrauchte Menge und die dafür angesetzten Kosten
nennen. Nur ein Geldbetrag macht diese Position formell unwirksam; nach
Ablauf der Abrechnungsfrist ist die Nachforderung dafür ausgeschlossen. Der
Fall betraf Heizöl in einem Einfamilienhaus, für Mehrfamilienhäuser nennt das
Gericht denselben Mindestinhalt.

Stand der App: Das Brennstoffkonto in der Einzelabrechnung weist
Anfangsbestand, Lieferungen, Endbestand und Verbrauch mit Menge und Betrag
aus. Fehlt die Menge ganz, ist `heating.energy_quantity_missing` aber nur eine
Warnung. Sie lässt sich bestätigen, und das PDF zeigt dann „Energiekosten laut
Rechnungen (ohne Mengenangabe)“.

- [ ] **Freigabe ohne Brennstoffmenge sperren.** Für lagerfähige Brennstoffe
  (Heizöl, Pellets, Flüssiggas) mit angesetzten Kosten, aber ohne
  verbrauchte Menge oder Einheit einen blockierenden Fehler statt der Warnung
  ausgeben. Für leitungsgebundene Energie (Strom, Erdgas, Fernwärme) bleibt
  es bei der Warnung; das Urteil betrifft sie nicht unmittelbar. Reine
  Nebenkosten einer Lieferung (z. B. Fracht) bleiben ohne Menge zulässig,
  wenn die Energiequelle insgesamt eine verbrauchte Menge hat.
  **Tests:** Heizöl mit Kosten ohne Menge sperrt die Freigabe auch bei
  bestätigten Warnungen. Mit Menge ist sie möglich. Fracht ohne Menge neben
  einer Lieferung mit Menge sperrt nicht. Strom ohne Menge warnt weiterhin.
- [ ] **Teilweise fehlende Liefermengen melden.** Eine Lieferung mit Betrag,
  deren Menge nicht erfasst ist, auch dann melden, wenn sie beschriftet ist
  oder andere Lieferungen eine Menge haben. Sonst ist der ausgewiesene
  Verbrauch zu niedrig. Eine bewusst mengenlose Position (`quantity: null`)
  davon unterscheiden.
  **Tests:** Zwei Lieferungen, eine ohne erfasste Menge, ergeben einen
  Hinweis; eine bewusst mengenlose Position ergibt keinen.
- [ ] **Mindestinhalt im PDF absichern.** Regressionstest der
  Einzelabrechnung für Heizöl, Pellets und Flüssiggas: verbrauchte Menge mit
  Einheit und zugehörige Kosten stehen im Dokument des Mieters, nicht nur in
  der internen Gesamtabrechnung.

## Arbeitsweise

- Ein Task = ein Branch = ein PR; Tests zuerst; Format, Lint, Typecheck,
  Tests, Coverage, Build vor dem PR (AGENTS.md Regel 7–8).
- Unabhängige Tasks (z. B. PR-32, PR-33, PR-34, PR-38) können parallel von
  Subagenten in eigenen Worktrees bearbeitet werden; Schema-Änderungen
  (PR-30, PR-31) nacheinander, jeweils mit Migration und Tests (Regel 4).
- Keine echten Daten in Tests oder Beispielen; Beispielobjekt nur fiktiv.
