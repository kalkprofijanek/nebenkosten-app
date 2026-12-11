# PR-54 – Rechenlogik außerhalb der App erfassen und übernehmen

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025, bereinigt, lokal). Priorität 1.

## Anlass

Teile einer produktiven Abrechnung entstanden außerhalb der App: ein
Overlay-Skript, das in den PDF-Lauf eingreift, und Korrekturskripte, die
den Datenstand vor der Berechnung ändern. Damit gilt die Bindung aus PR-47
und PR-48 (PDF nur aus dem geprüften, per `inputSha256` gebundenen
Rechenlauf) nur noch formal: Das ausgelieferte Dokument ist nicht mehr
zwingend der geprüfte Stand. Das berührt die Nachvollziehbarkeit nach § 556
Abs. 3 BGB.

## Umfang

1. **Bestandsaufnahme (lokal, kein Code):** Der Maintainer lässt die Skripte
   lokal lesen und liefert eine bereinigte Liste. Je Skript: Zweck,
   Eingriffspunkt (Daten vor Berechnung, Berechnungsergebnis, PDF-Text,
   PDF-Layout), enthaltene Rechen- oder Textlogik, ob die Logik einmalig
   (Datenkorrektur) oder wiederkehrend ist. Keine Originalwerte.
2. **Einordnung je Fundstelle** (E-54-1):
   - einmalige Datenkorrektur → bleibt außerhalb, wird aber als
     Audit-Ereignis im Datenstand dokumentiert;
   - wiederkehrende Rechenlogik → eigener Task mit Rechenvertrag;
   - PDF-Text → konfigurierbarer Text in der App (Vorlage/Platzhalter);
   - nur Layout → prüfen, ob die App-Vorlage genügt.
3. **Absicherung:** `pnpm abrechnung` meldet, wenn ein PDF nach dem Export
   verändert wurde (Hash des erzeugten PDFs im Export-Protokoll), damit
   eine nachträgliche Bearbeitung zumindest erkennbar ist (E-54-2).

## Freigegebene Pfade

Teil 1: keine (nur bereinigte Ergebnisliste in diesem Task nachtragen).
Teil 3: `scripts/`, `packages/pdf/`, `tests/`, `docs/`, `CHANGELOG.md`.
Teil 2 erzeugt eigene Tasks mit eigenen Pfaden.

## Tests (zuerst schreiben)

- Teil 3: Export-Protokoll enthält Hash je PDF; veränderte Datei wird beim
  Prüflauf gemeldet.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

Offen bleibt E-54-1 (nach der Bestandsaufnahme).

- **E-54-1:** Einordnung je Skript nach Bestandsaufnahme (Maintainer).
- **E-54-2 = A:** PDF-Hash im Export-Protokoll: A) umsetzen (Empfehlung),
  B) nicht nötig, weil Overlay-Logik vollständig in die App wandert.

## Abhängigkeit

Teil 1 blockiert Teil 2. Teil 3 ist unabhängig.

## Status

offen – wartet auf Bestandsaufnahme (Teil 1).
