/**
 * Heizsystem, Heizkreis, Energiequelle, Brennstoffbestand und Lieferung
 * (Masterplan 5.1). HeatingSystem/HeatingCircuit/EnergySource sind
 * Stammdaten-nah, FuelStock und FuelDelivery abrechnungsjahresbezogen.
 */
import { z } from 'zod'
import {
  entityIdSchema,
  isoDateSchema,
  moneyCentsSchema,
  nonNegativeMoneyCentsSchema,
  percentSchema,
  quantitySchema,
} from '../primitives'
import {
  amountBasisSchema,
  bookingLinkSchema,
  costOriginSchema,
  externalPaymentSchema,
  legacyUnmappedSchema,
} from './shared'

/**
 * HeatingSystem / Heizsystem einer Liegenschaft. Im Legacy-Format nur
 * implizit vorhanden (Objekt = genau eine Anlage mit mehreren
 * Heizkreis-Blöcken); die Migration erzeugt genau ein HeatingSystem
 * je Liegenschaft.
 */
export const heatingSystemSchema = z.strictObject({
  legacyUnmapped: legacyUnmappedSchema.nullish(),
  id: entityIdSchema,
  propertyId: entityIdSchema,
  name: z.string().nullish(),
})
export type HeatingSystem = z.infer<typeof heatingSystemSchema>

/**
 * CO₂-Parameter eines Heizkreises (Legacy `Heizkreis.co2`).
 * `manual` überschreibt die automatische Berechnung vollständig.
 */
export const co2ConfigSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('auto'),
    co2FactorKgPerKwh: z.number().finite().nonnegative().nullish(),
    co2PricePerTonCents: moneyCentsSchema.nullish(),
  }),
  z.strictObject({
    mode: z.literal('manual'),
    co2FactorKgPerKwh: z.number().finite().nonnegative().nullish(),
    co2PricePerTonCents: moneyCentsSchema.nullish(),
    /** Manuell gesetzte CO₂-Abgabe in Cent (Legacy `abgabe`, Euro). */
    levyCents: moneyCentsSchema.nullish(),
    landlordSharePercent: percentSchema.nullish(),
    /** Manuell gesetzter Kennwert kg CO₂/m²·a (Legacy `kennwert_kg_m2a`). */
    intensityKgPerSqmYear: z.number().finite().nonnegative().nullish(),
  }),
])
export type Co2Config = z.infer<typeof co2ConfigSchema>

/** Heizkreis-eigene Vorgaben (Legacy `Heizkreis.vorgaben`). */
export const heatingCircuitOverridesSchema = z.strictObject({
  consumptionSharePercent: percentSchema.nullish(),
  baseSharePercent: percentSchema.nullish(),
  operatingElectricitySharePercent: percentSchema.nullish(),
})
export type HeatingCircuitOverrides = z.infer<
  typeof heatingCircuitOverridesSchema
>

/**
 * Vergleichswerte für den normierten Durchschnittsnutzer (§ 6a Abs. 3 Nr. 4
 * HeizKV), z. B. aus dem Heizspiegel für Deutschland (co2online). Erfasst
 * werden die Klassengrenzen in kWh je m² Wohnfläche und Jahr, wie sie die
 * Quelle für Energieträger und Gebäudekategorie ausweist („niedrig“ bis
 * `lowMax`, „mittel“ bis `mediumMax`, „erhöht“ bis `elevatedMax`, darüber
 * „zu hoch“). Die Werte werden nicht von der App vorgegeben, sondern aus der
 * Quelle übernommen (ADR-0004).
 */
export const consumptionBenchmarkSchema = z
  .strictObject({
    /** Bezeichnung der Quelle, z. B. „Heizspiegel für Deutschland (co2online)“. */
    source: z.string().trim().min(1),
    /** Fundstelle der Werte (Flyer, Webseite). */
    sourceUrl: z.url({ protocol: /^https?$/u }).nullish(),
    /** Abrechnungsjahr, auf das sich die Vergleichswerte beziehen. */
    referenceYear: z.int().min(1990).max(2100),
    /** Nutzerkategorie laut Quelle, z. B. „Erdgas, Baujahr 1978–1983“. */
    category: z.string().trim().min(1),
    /** Die Werte enthalten die Energie für die Warmwasserbereitung. */
    includesHotWater: z.boolean(),
    lowMaxKwhPerSqmYear: z.number().finite().positive(),
    mediumMaxKwhPerSqmYear: z.number().finite().positive(),
    elevatedMaxKwhPerSqmYear: z.number().finite().positive(),
  })
  .refine(
    (value) =>
      value.lowMaxKwhPerSqmYear < value.mediumMaxKwhPerSqmYear &&
      value.mediumMaxKwhPerSqmYear < value.elevatedMaxKwhPerSqmYear,
    {
      message:
        'Die Klassengrenzen müssen aufsteigend sein (niedrig < mittel < erhöht).',
      path: ['mediumMaxKwhPerSqmYear'],
    },
  )
export type ConsumptionBenchmark = z.infer<typeof consumptionBenchmarkSchema>

/**
 * Durchschnittsnutzer der Monatsinformation aus eigenen Messwerten (additiv,
 * Schema v5, ADR-0014 E-46-6): Durchschnitt der an Wohnungszählern gemessenen
 * Heizwärme früherer Abrechnungsjahre je m² Wohnfläche und Jahr, ohne
 * Warmwasser. Geht in der Monatsinformation `consumptionBenchmark` vor.
 */
export const averageUserBenchmarkSchema = z
  .strictObject({
    /** Herkunft, z. B. „Heizkostenabrechnungen der Wohnanlage“. */
    source: z.string().trim().min(1),
    /** Umfang, z. B. „55 Wohnungen“. */
    category: z.string().trim().min(1),
    referenceYearFrom: z.int().min(1990).max(2100),
    referenceYearTo: z.int().min(1990).max(2100),
    kwhPerSqmYear: z.number().finite().positive(),
  })
  .refine((value) => value.referenceYearFrom <= value.referenceYearTo, {
    message: 'Das erste Bezugsjahr darf nicht nach dem letzten liegen.',
    path: ['referenceYearTo'],
  })
export type AverageUserBenchmark = z.infer<typeof averageUserBenchmarkSchema>

/**
 * Wärmemenge der zentralen Warmwasserbereitung nach § 9 Abs. 2 HeizKV
 * (ADR-0010). Leer = bisheriges Verfahren über `hotWaterSharePercent`
 * (Pauschalanteil, nicht verordnungskonform; Prüfung warnt).
 * - `heat_meter`: gemessene Wärmemenge Q in kWh (Wärmezähler, Regelfall),
 * - `volume_formula`: Q = 2,5 × V × (tw − 10) mit gemessenem Volumen V (m³)
 *   und gemessener oder geschätzter mittlerer Temperatur tw (°C),
 * - `area_formula`: Q = 32 × A_Wohn (Ausnahme, wenn weder Wärmemenge noch
 *   Volumen gemessen werden können); A_Wohn leer = versorgte Fläche aller
 *   Nutzungen des Heizkreises.
 * `condensingNaturalGas`: brennwertbezogene Erdgasabrechnung, Q × 1,11.
 */
export const hotWaterEnergySchema = z.discriminatedUnion('method', [
  z.strictObject({
    method: z.literal('heat_meter'),
    heatKwh: z.number().finite().nonnegative(),
    condensingNaturalGas: z.boolean().nullish(),
  }),
  z.strictObject({
    method: z.literal('volume_formula'),
    volumeM3: z.number().finite().nonnegative(),
    temperatureC: z.number().finite().min(10).max(100),
    temperatureEstimated: z.boolean().nullish(),
    condensingNaturalGas: z.boolean().nullish(),
  }),
  z.strictObject({
    method: z.literal('area_formula'),
    areaSqm: z.number().finite().positive().nullish(),
    reason: z.string().trim().min(1),
    condensingNaturalGas: z.boolean().nullish(),
  }),
])
export type HotWaterEnergy = z.infer<typeof hotWaterEnergySchema>

/**
 * Verteilung der Warmwasserkosten nach § 8 Abs. 1 HeizKV (ADR-0010):
 * `consumption` = `consumptionSharePercent` (50–70) nach erfasstem
 * Warmwasserverbrauch (`OccupancyPeriod.warmWater`, m³), Rest nach Fläche;
 * `area` = vollständig nach Fläche (Ersatz ohne Warmwasserzähler, nicht
 * verbrauchsabhängig; Prüfung warnt vor § 12 Abs. 1 HeizKV);
 * `persons` = bisheriges Verfahren nach Personen und Zeit (nicht in der
 * HeizKV vorgesehen). Leer = `persons` (unverändert für bestehende Jahre).
 */
export const hotWaterAllocationSchema = z
  .strictObject({
    key: z.enum(['consumption', 'area', 'persons']),
    consumptionSharePercent: z.number().finite().min(50).max(70).nullish(),
  })
  .refine(
    (value) =>
      value.key !== 'consumption' || value.consumptionSharePercent != null,
    {
      message:
        'Bei Verteilung nach Verbrauch ist der Verbrauchsanteil (50–70 %) anzugeben.',
      path: ['consumptionSharePercent'],
    },
  )
export type HotWaterAllocation = z.infer<typeof hotWaterAllocationSchema>

/**
 * HeatingCircuit / Heizkreis eines Abrechnungsjahres (Legacy:
 * `Abrechnung.heizkreise[]`, 1:1 zum Gebäudeblock).
 */
export const heatingCircuitSchema = z.strictObject({
  legacyUnmapped: legacyUnmappedSchema.nullish(),
  id: entityIdSchema,
  billingPeriodId: entityIdSchema,
  heatingSystemId: entityIdSchema,
  /** Zugehöriger Gebäudeblock (Legacy: `Heizkreis.id === Block.id`). */
  buildingId: entityIdSchema,
  consumptionMode: z.enum(['manual', 'metered_kwh']).nullish(),
  meterAssignments: z
    .array(
      z.strictObject({
        meterId: entityIdSchema,
        unitId: entityIdSchema,
      }),
    )
    .nullish(),
  /**
   * Wohnungs-Warmwasserzähler (`unit_hot_water`, m³) je Nutzungseinheit für
   * die monatliche Verbrauchsinformation (additiv, Schema v5, ADR-0014).
   */
  hotWaterMeterAssignments: z
    .array(
      z.strictObject({
        meterId: entityIdSchema,
        unitId: entityIdSchema,
      }),
    )
    .nullish(),
  co2: co2ConfigSchema.nullish(),
  overrides: heatingCircuitOverridesSchema.nullish(),
  /** Zentrale Warmwasserbereitung nach § 9 HeizKV aktiv. */
  hasCentralHotWater: z.boolean(),
  /** Warmwasser-Anteil an den Brennstoffkosten (18–70 %). */
  hotWaterSharePercent: percentSchema.nullish(),
  /** Vergleichswerte nach § 6a Abs. 3 Nr. 4 HeizKV (additiv, Schema v5). */
  consumptionBenchmark: consumptionBenchmarkSchema.nullish(),
  /** Eigener Durchschnitt für die Monatsinformation (additiv, ADR-0014). */
  averageUserBenchmark: averageUserBenchmarkSchema.nullish(),
  /** Wärmemenge Warmwasser nach § 9 Abs. 2 HeizKV (additiv, ADR-0010). */
  hotWaterEnergy: hotWaterEnergySchema.nullish(),
  /** Verteilung der Warmwasserkosten nach § 8 HeizKV (additiv, ADR-0010). */
  hotWaterAllocation: hotWaterAllocationSchema.nullish(),
  /**
   * Gemessene, vom Wärmeerzeuger abgegebene Wärmemenge des Heizkreises im
   * Abrechnungszeitraum in kWh (Wärmemengenzähler am Erzeuger, additiv,
   * ADR-0010 „Wärmepumpen“). Gesetzt, bezieht der Kern den
   * Warmwasseranteil s = Q ÷ erzeugte Wärme auf diesen Wert statt auf den
   * Energieeinsatz. Leer = Energieeinsatz, bei Wärmepumpen mit
   * `EnergySource.seasonalPerformanceFactor` hochgerechnet.
   */
  generatedHeatKwh: z.number().finite().positive().nullish(),
})
export type HeatingCircuit = z.infer<typeof heatingCircuitSchema>

/**
 * EnergySource / Energiequelle eines Heizkreises (Legacy:
 * `Heizkreis.energiequellen[]` bzw. das ältere Einzel-`brennstoff`).
 * `key` folgt der Legacy-Konvention (`haupt`, `wp_strom`, `gas`, …).
 */
export const energySourceSchema = z.strictObject({
  legacyUnmapped: legacyUnmappedSchema.nullish(),
  id: entityIdSchema,
  heatingCircuitId: entityIdSchema,
  key: z.string().min(1),
  name: z.string().nullish(),
  /** Energieträger, Freitext (Legacy `art`). */
  sourceType: z.string().nullish(),
  /** Heizwert kWh je Mengeneinheit (Legacy `heizwert_kwh`). */
  calorificValueKwhPerUnit: z.number().finite().nonnegative().nullish(),
  co2FactorKgPerKwh: z.number().finite().nonnegative().nullish(),
  /**
   * Jahresarbeitszahl einer Wärmepumpe (erzeugte Wärme ÷ eingesetzter Strom,
   * additiv, ADR-0010 „Wärmepumpen“), nur bei Wärmepumpenstrom. Damit wird
   * der Stromeinsatz für den Warmwasseranteil in erzeugte Wärme umgerechnet,
   * wenn keine gemessene Wärmemenge (`HeatingCircuit.generatedHeatKwh`)
   * vorliegt. Schätzwert; ein Wärmemengenzähler ist vorzuziehen.
   */
  seasonalPerformanceFactor: z.number().finite().min(1).max(8).nullish(),
  /**
   * Die Jahresarbeitszahl ist geschätzt (z. B. Herstellerangabe oder
   * Planungswert), nicht aus Wärme- und Strommessung ermittelt. Die Prüfung
   * warnt; das PDF weist sie als Schätzung aus.
   */
  seasonalPerformanceFactorEstimated: z.boolean().nullish(),
  /**
   * Begründung bzw. Quelle der Jahresarbeitszahl (Pflicht bei geschätzter
   * Jahresarbeitszahl; Prüfung und Eingabe verlangen sie).
   */
  seasonalPerformanceFactorReason: z.string().trim().min(1).nullish(),
})
export type EnergySource = z.infer<typeof energySourceSchema>

/**
 * FuelStock / Brennstoffbestand einer Energiequelle im Abrechnungsjahr
 * (Legacy: `anfangsbestand_*` und `restbestand_menge`).
 * `null` = bewusst „kein Bestand“, fehlend = nicht erfasst — für die
 * FIFO-Bewertung ist dieser Unterschied fachlich relevant.
 */
export const fuelStockSchema = z.strictObject({
  legacyUnmapped: legacyUnmappedSchema.nullish(),
  id: entityIdSchema,
  energySourceId: entityIdSchema,
  billingPeriodId: entityIdSchema,
  openingQuantity: quantitySchema.nullish(),
  openingValueCents: moneyCentsSchema.nullish(),
  /** Preis je Mengeneinheit in Cent (Legacy `anfangsbestand_preis`). */
  openingPricePerUnitCents: moneyCentsSchema.nullish(),
  remainingQuantity: quantitySchema.nullish(),
  /**
   * CO₂-Preis (BEHG) in Cent je Tonne, der im Anfangsbestand enthalten ist
   * (Preis des Lieferjahres, ADR-0010). Leer = Preis des Abrechnungsjahres.
   */
  openingCo2PricePerTonCents: moneyCentsSchema.nullish(),
  /**
   * Bewertung des Anfangsbestands (PR-30): belegter Anschaffungspreis oder
   * Bewertung des Voreigentümers; Letztere nur mit Begründung.
   */
  valuationBasis: z.enum(['acquisition_cost', 'seller_valuation']).nullish(),
  valuationReason: z.string().trim().min(1).nullish(),
})
export type FuelStock = z.infer<typeof fuelStockSchema>

/**
 * Herkunfts-/Vertrauensmarker der Liefermenge (Legacy `mengenstatus`).
 * Freie Legacy-Strings werden bei der Migration unverändert übernommen.
 */
export const fuelDeliveryQuantityStatusSchema = z.string()

/**
 * In einer Brennstoff-/Energierechnung ausgewiesene Steuern und Abgaben
 * (§ 6a Abs. 3 Nr. 1 b HeizKV, ADR-0011). Alle Beträge in Cent und als
 * Bestandteile des Rechnungsbetrags `FuelDelivery.amountCents` (brutto,
 * einschließlich Umsatzsteuer); sie werden nicht zusätzlich verteilt.
 * - `vatCents`/`vatRatePercent`: Umsatzsteuer und ihr Satz (z. B. 19 oder 7),
 * - `energyTaxCents`: Energiesteuer (Heizöl, Gas) bzw. Stromsteuer,
 * - `co2LevyCents`: CO₂-Kosten nach BEHG, sofern auf der Rechnung ausgewiesen
 *   (leer = die berechneten CO₂-Kosten werden ausgewiesen),
 * - `otherLeviesCents`/`otherLeviesLabel`: sonstige Abgaben und Umlagen
 *   (z. B. Konzessionsabgabe, Gasspeicherumlage) mit Bezeichnung.
 * Leer = nicht erfasst (additiv, Schema v5).
 */
export const fuelDeliveryTaxesAndLeviesSchema = z.strictObject({
  vatCents: nonNegativeMoneyCentsSchema.nullish(),
  vatRatePercent: percentSchema.nullish(),
  energyTaxCents: nonNegativeMoneyCentsSchema.nullish(),
  co2LevyCents: nonNegativeMoneyCentsSchema.nullish(),
  otherLeviesCents: nonNegativeMoneyCentsSchema.nullish(),
  otherLeviesLabel: z.string().trim().max(200).nullish(),
})
export type FuelDeliveryTaxesAndLevies = z.infer<
  typeof fuelDeliveryTaxesAndLeviesSchema
>

/**
 * FuelDelivery / Brennstofflieferung (Legacy: `lieferungen[]`).
 */
export const fuelDeliverySchema = z.strictObject({
  legacyUnmapped: legacyUnmappedSchema.nullish(),
  id: entityIdSchema,
  energySourceId: entityIdSchema,
  billingPeriodId: entityIdSchema,
  date: isoDateSchema.nullish(),
  quantity: quantitySchema.nullish(),
  quantityStatus: fuelDeliveryQuantityStatusSchema.nullish(),
  quantityNote: z.string().nullish(),
  quantityManuallySet: z.boolean().nullish(),
  amountCents: moneyCentsSchema.nullish(),
  description: z.string().nullish(),
  receiptReference: z.string().nullish(),
  bookingLink: bookingLinkSchema.nullish(),
  externalPayment: externalPaymentSchema.nullish(),
  meterId: entityIdSchema.nullish(),
  /** Herkunftsmarker: aus Kostenart-Beleg konvertiert (Legacy). */
  convertedFromCostCategoryId: entityIdSchema.nullish(),
  /** Steuern und Abgaben laut Rechnung (§ 6a Abs. 3 Nr. 1 b HeizKV, ADR-0011). */
  taxesAndLevies: fuelDeliveryTaxesAndLeviesSchema.nullish(),
  /** Herkunft bei Eigentümerwechsel (additiv, Schema v5, PR-30). */
  origin: costOriginSchema.nullish(),
  /** Rechnung, Abschläge oder Schätzung (additiv, Schema v5, PR-30). */
  amountBasis: amountBasisSchema.nullish(),
})
export type FuelDelivery = z.infer<typeof fuelDeliverySchema>
