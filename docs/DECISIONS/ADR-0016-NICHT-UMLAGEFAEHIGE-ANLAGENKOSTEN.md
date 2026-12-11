# ADR-0016: Nicht umlagefähige Anlagenkosten in den Heizkosten

- Status: angenommen (Schema, Prüfung, Oberfläche)
- Datum: 2026-12-11
- Entscheidung des Nutzers (11. Dezember 2026, „nach Empfehlung“):
  E-55-1 = A (Anlagenmiete auf Mieter ist ein Fehler), E-55-2 =
  Schlagwortliste wie vorgeschlagen. Task:
  [PR-55](../TASKS/PR-55-NICHT-UMLAGEFAEHIGE-ANLAGENKOSTEN.md).

## Kontext

§ 7 Abs. 2 HeizKV zählt zu den Kosten des Betriebs der zentralen
Heizungsanlage die Kosten der Anmietung oder anderer Arten der
Gebrauchsüberlassung einer **Ausstattung zur Verbrauchserfassung**. Miete,
Leasing oder Finanzierung der Heizungsanlage selbst gehören nicht dazu und
sind nicht auf Mieter umlegbar.

Kosten einer **Wärmelieferung** (§ 7 Abs. 4, § 8 Abs. 4 HeizKV) sind
umlagefähig, wenn der Mietvertrag dies vorsieht oder die Umstellung auf
gewerbliche Wärmelieferung nach § 556c BGB erfolgt ist. Ob das der Fall ist,
kann die App nicht prüfen.

Bisher konnte eine Heizungs-Kostenart „Contracting-Miete Heizanlage“
(typisch nach einem Objektkauf, PR-30) ohne jeden Hinweis in den Heiztopf
laufen.

## Entscheidung

1. **Schnittstelle (additiv, Schema v5 bleibt, keine Migration):**
   `CostCategory.heatingCostNature` (optional) mit
   - `regular`: geprüft, gewöhnliche Heizungs-Betriebskosten (schaltet die
     Schlagwortwarnung ab),
   - `plant_rental`: Miete, Leasing oder Finanzierung der Heizungsanlage,
   - `heat_supply_contract`: Entgelt einer Wärmelieferung (Contracting).

   Leer = nicht unterschieden (Altbestand). Die Miete von
   **Erfassungsgeräten** wird nicht hier, sondern wie bisher über
   `meteringFee`/`meteringFeeKind = device_rental` (ADR-0006, ADR-0015)
   gekennzeichnet. Abweichung vom Task-Entwurf (dort
   `metering_equipment_rental` und `fuel`): Ein zweites Feld für dieselbe
   Aussage würde widersprüchliche Angaben ermöglichen; `fuel` ist entbehrlich,
   weil Brennstoffkosten über Lieferungen und nicht über Kostenarten laufen.

2. **Umlage auf Mieter** gilt als gegeben, wenn die Kostenart nicht
   `betrkvCategory = NICHT_UML` ist und ein umlagefähiger Anteil größer 0
   bleibt (Umlagegrad je Beleg, sonst je Kostenart, sonst 100 %). Kostenarten
   ohne Betrag werden nicht geprüft.
3. **Prüfungen** (`packages/validators/src/heating-cost-nature.ts`), nur für
   Kostenarten `kind = heating`:
   - `heating.plant_rental_not_allocable` (**Fehler**): `plant_rental` mit
     Umlage auf Mieter.
   - `heating.heat_supply_contract_basis` (Warnung, bestätigungspflichtig):
     `heat_supply_contract` mit Umlage auf Mieter; Hinweis auf Mietvertrag
     bzw. § 556c BGB.
   - `heating.rental_keyword_unclassified` (Warnung): ohne Kennzeichen, mit
     Umlage auf Mieter, Bezeichnung, Abrechnungstext oder Belegbeschreibung
     enthält „Miete“ (nicht „Mieter“), „Leasing“, „Contracting“,
     „Wärmelieferung“ oder „Finanzierung“. Ausgenommen sind Kostenarten, die
     als Entgelt der Verbrauchserfassung gekennzeichnet oder erkannt sind
     (z. B. „Gerätemiete Wärmezähler“).
4. **Rechenkern und PDF unverändert.** Nicht umlagefähige Kosten werden wie
   bisher über „Umlagefähig in Prozent = 0“ bzw. `NICHT_UML` ausgeschlossen;
   das Kennzeichen selbst verteilt nichts um. Damit bleibt der Rechenvertrag
   stabil, und die Entscheidung über die Umlage bleibt beim Vermieter.
5. **Oberfläche:** Auswahl „Art der Heizungskosten“ im Kostenart-Formular
   (nur Art „Heizung“); wird bei der Übernahme aus dem Vorjahr mitkopiert.
   Die Prüfhinweise verweisen auf die Heizungs-Kostenarten.

## Folgen

- Bestehende Datenstände bleiben gültig; neue Warnungen erscheinen nur bei
  Schlagworttreffern ohne Kennzeichen.
- Ein Fehler blockiert den Statuswechsel, bis die Kostenart nicht mehr auf
  Mieter umgelegt wird (Umlagefähig 0 %) oder anders gekennzeichnet ist.

## Tests

`packages/schema/tests/heating-cost-nature.test.ts`,
`packages/validators/tests/heating-cost-nature.test.ts`,
`apps/web/src/features/costs/commands.test.ts` (Ergänzung).
