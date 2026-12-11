# PR-55 – Prüfregel: nicht umlagefähige Anlagenkosten in den Heizkosten

Stand: 11. Dezember 2026. Auftrag: Nutzerauftrag 11.12.2026 (Abgleich der
Abrechnung 2025). Priorität 2 (Rückforderungsrisiko, unabhängig von § 12
HeizKV).

## Fachlicher Hintergrund

- § 7 Abs. 2 HeizKV lässt bei den Betriebskosten der Heizung nur die Kosten
  der **Anmietung oder sonstigen Gebrauchsüberlassung einer Ausstattung zur
  Verbrauchserfassung** zu. Miete, Leasing oder Finanzierung der
  Heizungsanlage selbst sind nicht umlagefähig.
- Wärmelieferung (Contracting, § 7 Abs. 4, § 8 Abs. 4 HeizKV) ist nur
  umlagefähig, wenn der Mietvertrag sie vorsieht oder die Umstellung nach
  § 556c BGB (Kostenneutralität, Ankündigung) erfolgt ist. Das kann die App
  nicht prüfen, nur abfragen.
- Typischer Fall: Nach einem Objektkauf (PR-30) enthalten übernommene
  Rechnungen des Voreigentümers eine „Contracting-Miete“ für die Anlage.

## Umfang

1. **Kennzeichen an der Kostenart** (additiv, Schema bleibt auf der aktuellen
   Version, keine Migration): `CostCategory.heatingCostNature` optional mit
   `fuel`, `operating`, `metering_equipment_rental`, `plant_rental`,
   `heat_supply_contract`. Leer = nicht unterschieden (Altbestand).
2. **Prüfung** (`packages/validators`):
   - `heating.plant_rental_not_allocable` (Fehler): Kostenart
     `plant_rental` mit Verteilung auf Mieter.
   - `heating.heat_supply_contract_basis` (Warnung, bestätigungspflichtig):
     `heat_supply_contract` – Hinweis auf Mietvertrag bzw. § 556c BGB.
   - `heating.rental_keyword_unclassified` (Warnung): Heizungs-Kostenart
     ohne Kennzeichen, deren Bezeichnung oder Belegtext auf Miete, Leasing,
     Contracting oder Wärmelieferung hindeutet (Schlagwortliste wie
     ADR-0006; nur Ersatz, bis das Kennzeichen gesetzt ist).
3. **Oberfläche:** Auswahl des Kennzeichens im Kostenart-Formular mit
   kurzer Erläuterung.
4. **PDF:** keine Änderung; nicht umlagefähige Positionen erscheinen wie
   heute nur in der internen Gesamtabrechnung beim Vermieteranteil.

Schnittstellenänderung: additiv. Vor Umsetzung ADR anlegen (Grund, Vertrag,
Tests, Migrationsauswirkung „keine“).

## Freigegebene Pfade

`packages/schema`, `packages/validators`, `apps/web/src/features/costs`,
`tests/`, `docs/`, `CHANGELOG.md`.

## Tests (zuerst schreiben)

- Kostenart `plant_rental` auf Mieter verteilt ergibt Fehler; als nicht
  umlagefähig markiert ergibt keinen Befund.
- `heat_supply_contract` ergibt bestätigungspflichtige Warnung.
- Schlagwort „Contracting“ ohne Kennzeichen ergibt Warnung; mit Kennzeichen
  `metering_equipment_rental` keine.
- Schema-Roundtrip mit und ohne Kennzeichen.

## Entscheidungen (Nutzer, 11.12.2026: „nach Empfehlung“)

- **E-55-1 = A:** `plant_rental` auf Mieter: A) Fehler, blockiert Freigabe
  (Empfehlung), B) Warnung.
- **E-55-2 = Vorschlag:** Schlagwortliste (Vorschlag: Miete, Leasing, Contracting,
  Wärmelieferung, Anlagenmiete, Finanzierung), Groß-/Kleinschreibung egal.

## Umsetzung

Vertrag: [ADR-0016](../DECISIONS/ADR-0016-NICHT-UMLAGEFAEHIGE-ANLAGENKOSTEN.md).
Abweichung vom Entwurf in Umfang 1: `heatingCostNature` kennt nur `regular`,
`plant_rental` und `heat_supply_contract`. Die Miete von Erfassungsgeräten
bleibt bei `meteringFeeKind = device_rental` (ADR-0015), damit es keine zwei
Felder für dieselbe Aussage gibt; `fuel` entfällt, weil Brennstoff über
Lieferungen läuft.

- `packages/schema/src/entities/costs.ts`: `heatingCostNatureSchema`,
  `CostCategory.heatingCostNature` (additiv, Schema v5).
- `packages/validators/src/heating-cost-nature.ts`: drei Prüfhinweise,
  Schlagwortliste `PLANT_RENTAL_PATTERN`.
- `apps/web`: Auswahl „Art der Heizungskosten“, Übernahme aus dem Vorjahr,
  Verweis aus der Prüfliste.

## Status

umgesetzt (Branch `claude/pr-55-anlagenkosten`).
