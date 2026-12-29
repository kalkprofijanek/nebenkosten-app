# Monatslauf der Verbrauchsinformation

Einmal im Monat aus der Zählerdatei die Verbrauchsinformationen nach § 6a
HeizKV erstellen und über das eigene Outlook verschicken – ohne die App zu
öffnen. Gerechnet wird mit derselben Fachlogik wie in der App
([ADR-0014](DECISIONS/ADR-0014-FERNABLESUNG-MONATSINFORMATION.md)).

Die App selbst verschickt weiterhin nichts. Alle Dateien bleiben auf dem
eigenen Rechner; Mieterdaten gehören nicht ins Repository.

## Einmal vorbereiten (in der App)

1. Abrechnungsjahr mit Heizkreisen, Nutzungen und verknüpften
   Mietverhältnissen anlegen.
2. Funkzähler mit Nummer und „Gültig von“ anlegen und den Wohnungen zuordnen.
   Beim Tausch beim alten Zähler „Gültig bis“ eintragen und Ausbau- und
   Einbaustand als Ablesung erfassen.
3. „Fernablesbar seit“ am Objekt oder je Gebäude eintragen.
4. Am Objekt wählen, wer die Information erhält: alle Mieter (ohne
   E-Mail-Zustimmung per Brief) oder nur Mieter mit E-Mail-Zustimmung.
5. Je Mietverhältnis E-Mail und Datum der Zustimmung eintragen, sobald sich
   der Mieter gemeldet hat.
6. Am Heizkreis den Durchschnittsnutzer hinterlegen (Heizspiegel oder eigener
   Durchschnitt).
7. Sicherung exportieren. Sie ist die Datendatei für den Lauf.

> Die Informationspflicht hängt nicht von einer Zustimmung ab. Mieter ohne
> Information dürfen ihre Heizkosten um 3 % kürzen (§ 12 Abs. 1 HeizKV). Keine
> Rechtsberatung.

## Jeden Monat

**1. Lauf vorbereiten** (neuer, leerer Ordner je Lauf):

```bash
pnpm verbrauchsinfo sicherung.json --monat 2027-02 --zaehler staende.csv --out lauf-2027-02
```

Die Werte stehen direkt in der E-Mail: zuerst das Ergebnis in einem Satz,
dann Vergleiche mit Abweichung in Prozent, ab drei vollen Monaten ein Verlauf
über bis zu 13 Monate, die Zählerstände und ein Spartipp. PDFs entstehen nur für
Briefempfänger; mit `--mit-pdf` hängt an jeder E-Mail zusätzlich eines.

Spalten werden an der Überschrift erkannt, sonst mit
`--spalten "nummer=Gerät;datum=Datum;stand=Wert;einheit=Einheit"` zuordnen.
Dezimalpunkt statt Komma: `--dezimal punkt`. Mehrere Objekte: `--objekt`.
Dateiformat: [MESSDIENST-CSV-FORMAT.md](MESSDIENST-CSV-FORMAT.md).

**2. `pruefbericht.txt` lesen.** Fehlt ein Zählerstand oder ist er
widersprüchlich, wird der Mieter zurückgestellt und nicht angeschrieben.
Auffällige Verbräuche stehen als Hinweis dabei.

**3. Entwürfe anlegen und ansehen** (Windows, klassisches Outlook):

```powershell
.\scripts\verbrauchsinfo-outlook.ps1 -Versandliste lauf-2027-02\versandliste.json -Konto <Absenderadresse>
```

**4. Senden** mit demselben Befehl und zusätzlich `-Senden`.

**5. Versand protokollieren:**

```bash
pnpm verbrauchsinfo lauf-2027-02/sicherung_2027-02.json --monat 2027-02 --protokoll lauf-2027-02/versandprotokoll.json --out lauf-2027-02
```

`sicherung_2027-02_versendet.json` ist die Datendatei für den nächsten Monat.

## Ein- oder Auszug im Monat

Für einen angebrochenen Monat geht an keinen der Mieter eine Information, weil
Zählerstände und Verbrauch der Wohnung auch den anderen Mieter betreffen
würden. Ob die Pflicht für diesen Monat entfällt, ist nicht geklärt. In der
App lässt sich das PDF weiterhin je Nutzungszeitraum erzeugen.

## Schutz vor Fehlversand

- Je Mieter eine eigene E-Mail, nie CC oder BCC.
- Ohne `-Senden` entstehen nur Entwürfe.
- Vor der ersten E-Mail wird geprüft, ob jede einen Inhalt hat und Anhänge
  vorhanden und seit dem Lauf unverändert sind.
- Jeder Schritt steht in `versandprotokoll.json`. Gesendetes wird nicht
  wiederholt. Bricht der Versand mitten in einer E-Mail ab oder ist ein Entwurf
  verschwunden, gilt der Eintrag als unklar und muss im Ordner „Gesendet“
  geprüft werden.
- Eingabedateien und frühere Läufe werden nie überschrieben.

**Probe:** `-Testempfaenger <eigene Adresse>` lenkt alle E-Mails dorthin,
kennzeichnet sie mit `[TEST]` und führt ein eigenes Protokoll. `-NurPruefen`
prüft nur die Liste, ohne Outlook zu öffnen.

## Grenzen

- Das Outlook-Skript braucht das klassische Outlook für Windows. Mit einem
  anderen E-Mail-Programm lässt sich `versandliste.json` selbst verarbeiten.
- Bei einem Zählertausch im Jahr ermittelt der Messmodus der Jahresabrechnung
  den Verbrauch nicht automatisch; er ist dort von Hand zu erfassen.
