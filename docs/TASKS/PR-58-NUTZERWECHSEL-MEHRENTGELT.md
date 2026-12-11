# PR-58 – Mehrentgelt durch Nutzerwechsel als Vermieteranteil

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 5. Bezug: ADR-0015.

## Anlass

Nach ADR-0015 fällt das Entgelt des Abrechnungsdienstleisters je erstellter
Heizkostenabrechnung an; ein Nutzerwechsel ergibt zwei Abrechnungen. Das
Entgelt wird über den Heiztopf auf alle Nutzer verteilt. Damit tragen alle
Mieter die Mehrkosten eines Nutzerwechsels. Nach der Rechtsprechung
(BGH, Urteil vom 14.11.2007, VIII ZR 19/07 – Aktenzeichen vor Verwendung
prüfen) sind Kosten der Zwischenablesung bzw. Nutzerwechselgebühr keine
umlagefähigen Betriebskosten und vom Vermieter zu tragen, soweit nichts
Abweichendes wirksam vereinbart ist.

## Umfang

1. **Option am Abrechnungszeitraum oder an der Kostenart** (E-58-1):
   `userChangeSurchargeBorneByLandlord: boolean`, Vorgabe `true` für neue
   Zeiträume (E-58-2).
2. **Rechenkern:** Aus der Kalkulationshilfe nach ADR-0015 (Anzahl
   erstellter Abrechnungen) wird der Anteil ermittelt, der auf zusätzliche
   Abrechnungen durch Nutzerwechsel entfällt
   (`(Abrechnungen − Nutzungseinheiten mit Belegung) × Entgelt je
Abrechnung`). Dieser Anteil geht in den Vermieteranteil, der Rest wird
   wie bisher verteilt. Kosten einer Zwischenablesung (`meteringFeeKind =
reading` mit Bezug auf einen Nutzerwechsel) ebenso.
3. **Trace und interne Gesamtabrechnung:** Mehrentgelt getrennt
   ausgewiesen.
4. **Prüfung:** Warnung, wenn Nutzerwechsel vorliegen, die Option aus ist
   und kein Vermerk zur vertraglichen Grundlage existiert.

Rechenvertragsänderung: ADR-0015 ergänzen oder neues ADR.

## Freigegebene Pfade

`packages/schema`, `packages/core`, `packages/validators`, `packages/pdf`,
`apps/web/src/features/costs`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Fiktives Objekt: 4 Wohnungen, 1 Nutzerwechsel, Entgelt je Abrechnung
  50,00 € → 5 Abrechnungen; 50,00 € Vermieteranteil, 200,00 € verteilt.
- Option aus: Verteilung wie bisher, Warnung erscheint.
- Kontrolldifferenz 0, Restcent-Regeln unverändert (ROUNDING.md).

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-58-1 = am Abrechnungszeitraum:** Option am Abrechnungszeitraum (Empfehlung) oder je Kostenart.
- **E-58-2 = A:** Vorgabe für neue Zeiträume: A) Vermieter trägt (Empfehlung),
  B) wie bisher verteilen.
- **E-58-3 = nein:** Rückwirkung auf bereits abgeschlossene Zeiträume: nein
  (Empfehlung); abgeschlossene Zeiträume bleiben unverändert.

## Status

offen.
