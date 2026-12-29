# ADR-0014: Fernablesbarkeit und monatliche Verbrauchsinformation

- Status: angenommen (Schritte 1 bis 6 umgesetzt)
- Datum: 2026-10-21
- Anlass: `docs/KONZEPT-MONATLICHE-VERBRAUCHSINFORMATION.md`,
  Entscheidungen des Nutzers vom 21.10.2026 (Task PR-46)

## Kontext

- § 6a Abs. 1 Satz 1 Nr. 2 HeizKV: Sind fernablesbare Erfassungsgeräte
  eingebaut, sind den Nutzern **seit dem 01.01.2022** monatlich
  Verbrauchsinformationen für Heizung und Warmwasser mitzuteilen
  (Mindestinhalt Abs. 2).
- § 5 Abs. 2 und 3 HeizKV: Nicht fernablesbare Geräte sind bis
  **31.12.2026** nachzurüsten oder zu ersetzen; Ausnahme bei technischer
  Unmöglichkeit oder unbilliger Härte.
- § 12 Abs. 1 Satz 2 und 3 HeizKV: Kürzungsrecht des Mieters um jeweils 3 %.
- Das Regelverzeichnis verknüpfte die Monatsinformation bisher fälschlich mit
  dem Stichtag 2027 (Konzept, Befund 2.1).

Ausgangslage des Nutzers: kein Messdienst; Wärmemengenzähler je Wohnung,
Tausch auf Funk geplant; Warmwasser je Objekt zentral (eigener m³-Zähler je
Wohnung) oder dezentral; Monatswerte künftig als CSV aus der eigenen
Auslesesoftware; Versand gemischt (E-Mail mit Zustimmung, sonst Brief).

## Entscheidung

1. **Option B (App erstellt die Monatsinformation)** in drei Schritten:
   1. Grundlagen: Regelverzeichnis korrigieren, Fernablesbarkeit am Objekt
      erfassen, Prüfhinweise (dieser Schritt).
   2. Monatswerte (CSV) importieren, Monatsverbrauch in kWh, Vergleiche
      Vormonat, Vorjahresmonat und Durchschnittsnutzer.
   3. PDF je Mieter, Versandweg je Mieter (E-Mail/Brief), Versandprotokoll
      als Nachweis.
2. **Schnittstelle (additiv, Schema v5, keine Migration):**
   `Property.remoteReading = { since?: IsoDate, exemptionReason?: string }`.
   `since` = Datum, ab dem alle Wärme-/Warmwasserzähler und
   Heizkostenverteiler des Objekts fernablesbar sind. `exemptionReason` =
   begründete Ausnahme nach § 5 Abs. 3 Satz 2 (nicht leer). Zentrales
   Warmwasser ergibt sich weiterhin aus `HeatingCircuit.hasCentralHotWater`.
3. **Regelverzeichnis:** neue Regel `monthly-consumption-information` (ab
   01.01.2022); `remote-reading` (ab 01.01.2027) nur noch zur Nachrüstpflicht.
4. **Prüfung** (nur Zeiträume mit Heizkreisen):
   - `rules.remote_reading_missing` (**Warnung**): Zeitraum ab 2027 und
     Geräte nicht spätestens zum Beginn des Zeitraums (frühestens 01.01.2027)
     fernablesbar, ohne begründete Ausnahme.
   - `rules.remote_reading_exemption` (Hinweis): Ausnahme erfasst; Beleg
     erforderlich.
   - `rules.monthly_information` (Hinweis): fernablesbar im Zeitraum; Hinweis
     auf die Monatsinformation für Heizung bzw. Heizung und Warmwasser.
   - Der bisherige allgemeine Hinweis `rules.remote_reading` entfällt.
5. **Oberfläche:** zwei optionale Felder im Objekt-Formular.
6. **Schritt 2 – Schnittstelle (additiv, Schema v5, keine Migration):**
   - neue Zählerart `unit_hot_water` (Wohnungs-Warmwasserzähler, m³),
   - `HeatingCircuit.hotWaterMeterAssignments` (`{ meterId, unitId }[]`)
     analog zu `meterAssignments` der Wohnungs-Wärmemengenzähler,
   - Monatsendstände als `MeterReading` (`source: 'imported'`) ohne
     `billingPeriodId`; Monatsendstand = Ablesung am nächsten zum
     Monatsletzten innerhalb von ±3 Tagen.
   - Dateien mit der neuen Zählerart lassen sich mit älteren App-Versionen
     nicht öffnen (wie bei früheren additiven v5-Feldern).

7. **Schritt 2 – Rechenvertrag** (`packages/core/src/monthly-information`,
   `calculateMonthlyConsumptionInformation(data, { propertyId, month })`):
   - Monatsverbrauch = Monatsendstand(M) − Monatsendstand(M−1); mehrere
     Zähler einer Einheit werden summiert; fehlender Stand, negativer
     Verbrauch oder abweichende Stände am selben Tag → „nicht erhoben“ mit
     Grund (kein Glattrechnen). Bei gleichem Abstand zum Monatsende gilt die
     frühere Ablesung; `start_of_day` zählt als Stand des Vortags.
   - Vormonat und Vorjahresmonat werden dem **eigenen Mietverhältnis**
     zugeordnet (nicht der Einheit), damit keine Verbräuche von Vormietern
     erscheinen; Teilmonate werden mit Zeitraum ausgewiesen.
   - Mehrere Nutzungen im Monat: Anteil = Teilzeitraum ÷ ganzer Monat
     (Heizung nach Gradtagen, Warmwasser nach Tagen); Überschneidungen
     werden gemeldet.
   - Warmwasser nur bei zentraler Warmwasserbereitung; kWh = 2,5 × m³ ×
     (tw − 10).
   - Mehrere Abrechnungszeiträume im Monat: der zuerst beginnende, mit
     Hinweis. Annahmen werden im Ergebnis ausgewiesen (`assumptions`).

8. **Schritt 3 – Schnittstelle (additiv, Schema v5, keine Migration):**
   - `Tenancy.monthlyInformationDelivery { channel: 'email' | 'letter',
emailConsentDate }`; E-Mail nur mit Datum der Zustimmung, ohne Angabe
     gilt Brief.
   - `billingData.monthlyInformationDispatches` (optional): je Objekt und
     Monat `{ id, propertyId, month: 'JJJJ-MM', dispatchedOn, entries[] }`,
     Eintrag je Mietverhältnis mit `channel`, `status: 'sent' | 'not_sent'`
     und Begründung.
   - Prüfung `rules.monthly_information_missing` (**Warnung**, E-46-2): je
     Monat ab Fernablesbarkeit im Abrechnungszeitraum ohne Versandprotokoll
     des Objekts.

9. **Schritt 3 – Oberfläche und Regeln:**
   - Versand, PDF und E-Mail-Entwürfe nur, wenn `remoteReading.since`
     spätestens am Monatsletzten liegt.
   - E-Mail-Weg nur mit Zustimmungsdatum **und** mindestens einer
     E-Mail-Adresse einer Person des Mietverhältnisses, sonst Brief.
   - Ein Protokoll je Objekt und Monat; ein zweites wird abgelehnt
     (vorhandenes zuerst entfernen). Gesperrte Abrechnungsjahre, die den
     Monat berühren, sperren Protokoll und Entfernen.
   - Versanddatum frühestens am Monatsletzten.
   - Mehrere Mieter einer Wohnung im Monat: Name im PDF-Dateinamen.
   - E-Mail-Entwurf je Mieter mit Grußzeile der Eigentümergesellschaft.

10. **Schritt 4 – Einbau in Etappen und Versand nur auf Wunsch (29.12.2026,
    additiv, Schema v5, keine Migration):**
    - `Building.remoteReadingSince` geht `Property.remoteReading.since` vor.
      Versandliste und Protokoll eines Monats enthalten nur Mieter bereits
      umgerüsteter Gebäude. `rules.remote_reading_missing` wartet auf das
      letzte Gebäude, `rules.monthly_information_missing` beginnt mit dem
      ersten.
    - `Property.monthlyInformationRecipients`: `all` (Standard, bisheriges
      Verhalten) oder `email_on_request` (nur Mieter mit dokumentierter
      E-Mail-Zustimmung, kein Brief). Die übrigen stehen im Protokoll mit
      Weg `none`, Status `not_sent` und Begründung.
    - Neue Warnung `rules.monthly_information_not_requested`: Die Pflicht
      nach § 6a Abs. 1 HeizKV hängt nicht von einer Zustimmung ab; nicht
      informierte Mieter dürfen nach § 12 Abs. 1 HeizKV um 3 % kürzen. Der
      Vermieter wählt dieses Verfahren bewusst.
    - Der E-Mail-Text nennt Warmwasser nur, wenn der Mieter Warmwasserwerte
      erhält.
    - Dateien mit den neuen Feldern lassen sich mit älteren App-Versionen
      nicht öffnen.

11. **Schritt 5 – Zählertausch, eigener Durchschnitt, Zählerstände
    (29.12.2026, additiv, Schema v5, keine Migration):**
    - Zählertausch im Monat: Sind alter und neuer Zähler derselben Einheit
      zugeordnet, zählt der alte bis `validTo`, der neue ab `validFrom`
      (selber oder folgender Tag; Ein- und Ausbauablesung ±1 Tag). Außerhalb
      ihrer Einbauzeit bleiben Zähler unberücksichtigt. Fehlt der
      lückenlose Anschluss, gibt es für den Monat keinen Wert
      (`meter_exchange_incomplete`), auch keinen Teilwert.
    - `HeatingCircuit.averageUserBenchmark`: gemessener Durchschnitt eigener
      Wohnungen (kWh je m² und Jahr, ohne Warmwasser) mit Herkunft, Umfang
      und Bezugsjahren; geht in der Monatsinformation dem Heizspiegel vor
      (Annahme `E-46-6`). Die Jahresabrechnung bleibt unverändert.
    - Das PDF nennt Zählernummer, Anfangs- und Endstand mit Datum.

12. **Schritt 6 – Monatslauf ohne Browser (29.12.2026):**
    `pnpm verbrauchsinfo` übernimmt die Zählerdatei, erzeugt E-Mail-Texte,
    Prüfbericht und Versandliste und protokolliert den Versand; Fachlogik in
    `apps/web/src/features/monthly-information/batch.ts`. Es verschickt nichts.
    Die Werte stehen direkt in der E-Mail; ein PDF gibt es nur für Briefe
    oder mit `--mit-pdf`. Beide Formen nutzen denselben Inhalt
    (`buildMonthlyInformationContent`); die E-Mail zeigt ihn gekürzt, mit
    Ergebnis zuerst, Verlauf und Spartipp (angelehnt an UBA, Climate Change
    69/2021). Kosten und CO₂ bleiben weg: monatlich nicht vorgeschrieben.
    **Offene Entscheidung:** Bei Ein- oder Auszug im Monat verschickt der Lauf
    aus Datenschutzgründen nichts; ob § 6a HeizKV das zulässt, ist ungeklärt.
    `scripts/verbrauchsinfo-outlook.ps1` legt daraus im lokalen Outlook
    Entwürfe an und sendet nur mit `-Senden`. Die App bleibt ohne
    Netzwerkzugriff (`connect-src 'none'`). Anleitung:
    `docs/VERBRAUCHSINFO-MONATSLAUF.md`.

## Begründung der Einstufung

- Warnung statt Fehler bei fehlender Fernablesbarkeit: Die Abrechnung bleibt
  rechnerisch richtig; das Kürzungsrecht ist ein wirtschaftliches Risiko,
  das der Vermieter bewusst bestätigen soll. Zeiträume vor 2027 bleiben
  unberührt.
- Monatsinformation vorerst nur Hinweis: Ein Nachweis (Versandprotokoll)
  folgt mit Schritt 3; erst dann kann die Prüfung Lücken je Monat melden.

## Offene Entscheidungen

- **E-46-1 (entschieden 29.12.2026):** Einbau in Etappen über
  `Building.remoteReadingSince`. Innerhalb eines Gebäudes gilt weiter das
  Datum, ab dem **alle** Geräte umgerüstet sind.
- **E-46-3 (entschieden 21.10.2026):** Durchschnittsnutzer = Mitte der
  Heizspiegel-Klasse „mittel“
  ((Grenze niedrig + Grenze mittel) ÷ 2, kWh/m²·a), monatlich nach
  Gradtagszahlen; bei Vergleichswerten mit Warmwasser nur Näherung.
- **E-46-4 (entschieden 21.10.2026):** Warmwassertemperatur ohne Angabe
  am Heizkreis: 60 °C,
  gekennzeichnet als Schätzwert.
- **E-46-5:** Toleranz ±3 Tage für den Monatsendstand. Die Gültigkeit der
  Zähler (`validFrom`/`validTo`) wird seit Schritt 5 ausgewertet.
- **E-46-6 (Verfahren entschieden 29.12.2026, rechtliche Eignung offen):**
  Durchschnittsnutzer aus eigenen Messwerten der Vorjahre. Die
  Verordnungsbegründung (BR-Drs. 643/21, zu § 6a) lässt den Vergleich nur mit
  Nutzern desselben Gebäudes nicht genügen; ob ein Durchschnitt über mehrere
  Gebäude einer Wohnanlage ausreicht, ist nicht geklärt. Der Heizspiegel ist
  bei Wärmepumpen (Strom statt Wärme) und dezentralem Warmwasser nicht direkt
  mit Wohnungszählern vergleichbar.
- **E-46-2 (entschieden 22.10.2026):** Ab Schritt 3 wird ein Monat ohne
  protokollierten Versand der Monatsinformation als **Warnung** gemeldet
  (vor der Freigabe zu bestätigen), nicht als Fehler.

## Tests

- `packages/schema/tests/remote-reading.test.ts`: optional, ISO-Datum,
  nicht leere Begründung, strikt.
- `packages/validators/tests/legal-rules.test.ts`: Geltungszeiträume beider
  Regeln, Warnung ab 2027, Einbau vor/nach Periodenbeginn, Ausnahme,
  Monatsinformation mit/ohne zentrales Warmwasser, kein Hinweis ohne
  Fernablesung oder bei Einbau nach Periodenende.
