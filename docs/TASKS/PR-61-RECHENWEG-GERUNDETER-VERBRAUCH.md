# PR-61 – Rechenweg im PDF mit dem gerundeten Verbrauchswert

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 8 (niedrig).

## Anlass

Der Verbrauch wird für die Verteilung auf ganze Einheiten gerundet, der
Rechenweg im PDF zeigt aber den Wert mit Nachkommastelle. Ein Mieter, der
nachrechnet, kommt auf eine minimal andere Zahl (Abweichung unter 0,01 %).
Zusätzlich gibt es Cent-Differenzen zwischen Heizkreisbilanz und interner
Leerstandsübersicht. Formell geht es um Nachvollziehbarkeit nach § 556
Abs. 3 BGB.

## Umfang

1. Rechenweg in der Einzelabrechnung zeigt den Wert, mit dem gerechnet
   wurde (aus dem Trace), nicht den Rohwert.
2. Interne Leerstandsübersicht nutzt dieselben gerundeten Zwischenwerte wie
   die Heizkreisbilanz; verbleibende Restcents werden nach ROUNDING.md
   ausgewiesen.
3. Keine Änderung der Rundungsregeln selbst (ROUNDING.md bleibt).

## Freigegebene Pfade

`packages/pdf`, `tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Fiktiver Verbrauch 123,6 Einheiten: Rechenweg zeigt 124 und rechnet
  nachvollziehbar.
- Summe Leerstandsübersicht = Vermieteranteil der Heizkreisbilanz auf den
  Cent.

## Status

offen.
