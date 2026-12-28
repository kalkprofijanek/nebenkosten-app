# PR-57 – Umbuchung von Brennstoff zwischen Heizkreisen

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 4.

## Anlass

Brennstoff (z. B. Restöl) wird physisch von einem Heizkreis in einen
anderen umgepumpt. Heute lässt sich das nur als Lieferung im aufnehmenden
Heizkreis erfassen. Im abgebenden Heizkreis fehlt der Abgang: Sein
FIFO-Verbrauch und damit seine Brennstoffkosten (§ 7 Abs. 2 HeizKV) sind
zu hoch, oder der Endbestand stimmt nicht mit der Messung überein.

## Umfang

1. **Schema** (additiv): `FuelTransfer` mit `id`, `billingPeriodId`,
   `date`, `fromHeatingCircuitId`, `toHeatingCircuitId`, `quantity`,
   `unit`, `note`. Bewertung nicht frei eingebbar, sondern aus dem
   abgebenden Konto (E-57-1).
2. **Rechenkern** (`packages/core/src/heating/fuel.ts`):
   - abgebender Kreis: Abgang zum Umbuchungsdatum nach FIFO (älteste Lose
     zuerst), mindert den Bestand, nicht den Verbrauch;
   - aufnehmender Kreis: Zugang als eigenes Los mit Wert, CO₂-Preis und
     Steuern/Abgaben anteilig aus den abgegebenen Losen (ADR-0010,
     ADR-0011);
   - Trace mit Umbuchung in beiden Kreisen.
3. **Prüfung:** gleiche Brennstoffart in beiden Kreisen; Menge nicht größer
   als Bestand zum Datum; beide Kreise im selben Abrechnungszeitraum.
4. **PDF:** Brennstoffkonto zeigt die Umbuchung als eigene Zeile
   („Abgabe an/Übernahme aus anderem Heizkreis“) ohne interne Kennungen.
5. **Oberfläche:** Erfassung im Brennstoffkonto.

Schema- und Rechenvertragsänderung: vor Umsetzung ADR anlegen.

## Freigegebene Pfade

`packages/schema`, `packages/core`, `packages/validators`, `packages/pdf`,
`apps/web/src/features/heating`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Umbuchung 1.000 l (fiktiv) mindert den Bestand des abgebenden Kreises,
  dessen Verbrauch bleibt unverändert; Summe beider Kreise unverändert.
- Wert und CO₂-Preis des Zugangs entsprechen den FIFO-Losen des Abgangs.
- Menge über Bestand ergibt Fehler.
- Schema-Roundtrip; Kontrolldifferenz 0.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-57-1 = A:** Bewertung des Abgangs: A) FIFO aus dem abgebenden Konto
  (Empfehlung, konsistent zu ADR-0010), B) Durchschnittspreis, C) frei
  eingegeben.
- **E-57-2 = wie vorgeschlagen:** Umbuchung zwischen Objekten (verschiedene Eigentümer) ist
  ausgeschlossen; dafür bleibt die Lieferung mit Rechnung.

## Status

offen.
