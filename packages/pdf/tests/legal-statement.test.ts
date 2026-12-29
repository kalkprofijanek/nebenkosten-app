import { describe, expect, it } from 'vitest'
import type { CalculationOutput } from '@nebenkosten/core'
import { buildTenantStatement } from '../src/tenant-statement'
import { buildCombinedCostStatement } from '../src/combined-cost-statement'
import {
  co2Table,
  fuelAccountTable,
  heatingCompilationTable,
  propertyUnitLabel,
  scopeLabel,
} from '../src/heating-summary'
import { addDaysIso, formatQuantityUnit, formatUnitPrice } from '../src/format'
import { paymentReference } from '../src/tenant-statement-tables'
import {
  buildFixtureAppData,
  buildFixtureCombinedContext,
  buildFixtureTenantStatementContext,
} from './fixture'

type TenantContext = ReturnType<typeof buildFixtureTenantStatementContext>

function text(document: { content: unknown }): string {
  return JSON.stringify(document.content)
}

function withTenant(
  context: TenantContext,
  patch: Partial<CalculationOutput['tenants'][number]>,
): TenantContext {
  return {
    ...context,
    calculation: {
      ...context.calculation,
      tenants: context.calculation.tenants.map((tenant) =>
        tenant.id === context.occupancyPeriod.id
          ? { ...tenant, ...patch }
          : tenant,
      ),
    },
  }
}

function parseEuro(value: string): number {
  return Math.round(
    Number(value.replace(' €', '').split('.').join('').replace(',', '.')) * 100,
  )
}

describe('Einzelabrechnung – formelle Vollständigkeit', () => {
  it('druckt die Kostentabelle mit Gesamtkosten, Schlüssel, Nennern und eigenen Einheiten', () => {
    const context = buildFixtureTenantStatementContext(buildFixtureAppData())
    const serialized = text(buildTenantStatement(context))

    for (const header of [
      'Gesamtkosten (umlagefähig)',
      'Schlüssel',
      'Gesamt-einheiten',
      'Ihre Einheiten',
      'Ihr Anteil',
      'Summe Ihrer Betriebskosten',
    ])
      expect(serialized).toContain(header)
    expect(serialized).toContain(propertyUnitLabel(context.property))
    expect(serialized).toContain('Abrechnungseinheit Betriebskosten')
    expect(serialized).not.toContain('Wohnanlage gesamt')
    expect(serialized).toContain('Ihre Nutzungstage')
    expect(serialized).toContain(
      `${context.calculation.periodDays} von ${context.calculation.periodDays} Tagen`,
    )
    expect(serialized).toContain('Ihre Wohnfläche')
    // Angesetzt ist das Soll; das PDF darf keine Zahlung bestätigen.
    expect(serialized).toContain('Mit Ihnen vereinbarte Vorauszahlungen')
    expect(serialized).not.toContain('geleistete Vorauszahlungen')
    expect(serialized).toContain('nach Wohnfläche')
  })

  it('weist Wasserkosten nach Wasserverbrauch mit m³ aus (ADR-0013)', () => {
    const appData = buildFixtureAppData('case-03-vacancy')
    const category = appData.billingData.costCategories[0]!
    category.kind = 'water'
    category.allocationKey = 'water_consumption'
    const [tenant, vacancy] = appData.billingData.occupancyPeriods
    tenant!.coldWater = { value: 30, unit: 'm3' }
    tenant!.warmWater = { value: 10, unit: 'm3' }
    vacancy!.coldWater = { value: 10, unit: 'm3' }
    const serialized = text(
      buildTenantStatement(buildFixtureTenantStatementContext(appData)),
    )
    expect(serialized).toContain('nach Wasserverbrauch')
    expect(serialized).toMatch(/50(,00)? m³/u)
    expect(serialized).toMatch(/"40(,00)? m³"/u)
  })

  it('weist bei Teilzeiträumen die Nutzungstage in den eigenen Einheiten aus', () => {
    const appData = buildFixtureAppData('case-02-tenant-change')
    const context = buildFixtureTenantStatementContext(appData)
    const tenant = context.calculation.tenants.find(
      ({ id }) => id === context.occupancyPeriod.id,
    )!
    const serialized = text(buildTenantStatement(context))

    expect(serialized).toContain(
      `${tenant.days} von ${context.calculation.periodDays} Tagen`,
    )
    expect(serialized).toContain(
      `× ${tenant.days}/${context.calculation.periodDays} Tage`,
    )
    expect(serialized).toContain(
      'Ihre Nutzungstage : Tage des Abrechnungszeitraums',
    )
  })

  it('bleibt mit älteren Rechenständen ohne Umlage-Nachweis lesbar', () => {
    const context = buildFixtureTenantStatementContext(buildFixtureAppData())
    const legacy = {
      ...context,
      calculation: {
        ...context.calculation,
        operatingPositions: undefined,
        tenants: context.calculation.tenants.map((tenant) => ({
          ...tenant,
          days: undefined,
          timeFactor: undefined,
          ownBasis: undefined,
        })),
      },
    }
    const serialized = text(buildTenantStatement(legacy))

    expect(serialized).toContain('Kostenart')
    expect(serialized).not.toContain('Gesamt-einheiten')
    expect(serialized).toContain(
      `${context.calculation.periodDays} von ${context.calculation.periodDays} Tagen`,
    )
  })

  it('stellt die Heizkosten des Heizkreises nach § 7 Abs. 2 HeizKV zusammen', () => {
    const context = buildFixtureTenantStatementContext(
      buildFixtureAppData('case-06-heating-oil-fifo'),
    )
    const serialized = text(buildTenantStatement(context))

    for (const expected of [
      'Zusammenstellung für Ihren Heizkreis',
      'Brennstoffkonto',
      'Anfangsbestand',
      '+ Lieferung',
      '− Endbestand',
      '= Verbrauch (FIFO-Bewertung)',
      '− darin enthaltene CO2-Kosten (gesondert verteilt)',
      '+ Betriebsstrom der Heizungsanlage',
      '+ Betriebskosten der Heizungsanlage',
      '= Heizkosten des Heizkreises',
      'Grundkosten 30 %',
      'm² beheizte Fläche',
      'Verbrauchskosten 70 %',
      '€ je Einheit',
      'Ihre Heizkosten-Aufschlüsselung',
      'nach erfasstem Verbrauch (Verbrauchseinheiten laut Ablesung',
    ])
      expect(serialized).toContain(expected)
    expect(serialized).not.toContain('Warmwasser')
    expect(serialized).not.toContain('zentrale Warmwasserbereitung')
    expect(serialized).not.toContain('Heizkostenverteiler-Ablesung')
    expect(serialized).toContain(' l"')
  })

  it('zeigt Warmwasser nur bei zentraler Warmwasserbereitung', () => {
    const context = buildFixtureTenantStatementContext(
      buildFixtureAppData('case-10-central-hot-water'),
    )
    const serialized = text(buildTenantStatement(context))

    expect(serialized).toContain('Kosten der Warmwasserbereitung')
    // A3: konkreter Rechenweg statt Platzhalter „× Ihre Personen × Zeitfaktor“.
    expect(serialized).toContain(
      'Warmwasser nach Personen und Nutzungszeit: 2 Personen × 366/366 Tage = 2,0000 Personenjahre von 5,0000 Personenjahren; 1.200,00 € : 5,0000 = 240,0000 € je Personenjahr × 2,0000',
    )
    expect(serialized).not.toContain('Ihre Personen × Zeitfaktor')
    expect(serialized).not.toContain(
      'Eine zentrale Warmwasserbereitung besteht nicht.',
    )
  })

  it('benennt Wohnungs-Wärmemengenzähler und Wohnfläche passend zur Konfiguration', () => {
    const original = buildFixtureTenantStatementContext(
      buildFixtureAppData('case-06-heating-oil-fifo'),
    )
    const circuit = original.calculation.heating.trace.circuits[0]!
    const context = withTenant(
      {
        ...original,
        calculation: {
          ...original.calculation,
          meteringTrace: {
            year: original.billingPeriod.year,
            billingPeriodId: original.billingPeriod.id,
            totalKwh: '1000',
            circuits: [
              {
                heatingCircuitId: circuit.heatingCircuitId ?? 'circuit',
                buildingId: circuit.buildingId,
                totalKwh: '1000',
                occupancies: [],
              },
            ],
          },
          heating: {
            ...original.calculation.heating,
            trace: {
              ...original.calculation.heating.trace,
              circuits: [
                {
                  ...circuit,
                  split: { ...circuit.split, baseAreaBasis: 'usable_area' },
                },
              ],
            },
          },
        },
      },
      {
        ownBasis: {
          buildingId: circuit.buildingId,
          usableAreaSqm: 80,
          heatedAreaSqm: 75,
          persons: 2,
          consumption: 400,
          consumptionUnit: 'kWh',
        },
      },
    )
    const serialized = text(buildTenantStatement(context))

    expect(serialized).toContain('Wohnungs-Wärmemengenzähler')
    expect(serialized).toContain('nach Wohnfläche (Grundkosten)')
    expect(serialized).toContain('€ je kWh × 400,00 kWh')
    expect(serialized).toContain('80,00 m² Wohnfläche')
    expect(serialized).toContain('Ihre beheizte Fläche')
    expect(serialized).not.toContain('Heizkostenverteiler')
  })

  it('nennt den Schätzgrund und die Kürzung nach § 12 HeizKV', () => {
    const appData = buildFixtureAppData('case-06-heating-oil-fifo')
    // Nur u1 geschätzt und mit kleiner Fläche: unter 25 % (§ 9a Abs. 2).
    appData.masterData.units = appData.masterData.units.map((unit) =>
      unit.id === 'u1'
        ? { ...unit, heatedAreaSqm: { value: 10, unit: 'm2' as const } }
        : unit,
    )
    appData.billingData.occupancyPeriods =
      appData.billingData.occupancyPeriods.map((occupancy) =>
        occupancy.unitId === 'u1'
          ? {
              ...occupancy,
              consumptionUnitsEstimated: true,
              consumptionUnitsEstimateReason: 'Zähler war nicht ablesbar',
              applySection12Reduction: true,
            }
          : occupancy,
      )
    const serialized = text(
      buildTenantStatement(buildFixtureTenantStatementContext(appData)),
    )

    expect(serialized).toContain(
      'Grund der Schätzung: Zähler war nicht ablesbar',
    )
    expect(serialized).toContain('× 85 % (Kürzung § 12 HeizKV)')
    expect(serialized).not.toContain('§ 9a Abs. 2 HeizKV')
  })

  it('verteilt bei über 25 % Schätzung nur nach Fläche, ohne § 12-Kürzung', () => {
    const appData = buildFixtureAppData('case-06-heating-oil-fifo')
    appData.billingData.occupancyPeriods =
      appData.billingData.occupancyPeriods.map((occupancy) => ({
        ...occupancy,
        consumptionUnitsEstimated: true,
        consumptionUnitsEstimateReason: 'Zähler war nicht ablesbar',
        applySection12Reduction: true,
      }))
    const serialized = text(
      buildTenantStatement(buildFixtureTenantStatementContext(appData)),
    )

    expect(serialized).toContain(
      'Verbrauchskosten: entfallen (§ 9a Abs. 2 HeizKV, Verteilung nur nach Fläche)',
    )
    expect(serialized).toContain(
      'Heizkostenverteilung (§ 9a Abs. 2 HeizKV): Für 100 % der beheizten Fläche',
    )
    expect(serialized).not.toContain('Kürzung § 12 HeizKV')
    expect(serialized).toContain(
      'Verteilung nach § 9a Abs. 2 HeizKV: 100 % nach Fläche:',
    )
    expect(serialized).toContain('Verbrauchsabhängiger Anteil: entfällt')
    expect(serialized).not.toContain('Grundkosten 100 %')
    expect(serialized).toContain('Heizkosten nach Fläche (§ 9a Abs. 2 HeizKV):')
    expect(serialized).toContain(
      '(nur zur Information, nicht zur Kostenverteilung verwendet)',
    )
    expect(serialized).toContain(
      'Heizkosten gesamt = Heizkosten nach Fläche = ',
    )
    expect(serialized).not.toContain('Grundkosten + Verbrauchskosten')
  })

  it('fordert eine Nachzahlung mit Frist, IBAN und Verwendungszweck an', () => {
    const original = buildFixtureTenantStatementContext(buildFixtureAppData())
    const context = withTenant(original, { balanceCents: 12_345 })
    const serialized = text(buildTenantStatement(context))

    expect(serialized).toContain('Bitte überweisen Sie den Nachzahlungsbetrag')
    expect(serialized).toContain('bis zum 14.02.2026')
    expect(serialized).toContain(['DE89 3704', ' 0044 0532 0130 00'].join(''))
    expect(serialized).toContain(
      `Verwendungszweck „NK ${original.billingPeriod.year} ${original.unit.label}“`,
    )

    const dispatched = {
      ...context,
      billingPeriod: {
        ...context.billingPeriod,
        dispatchDate: '2026-03-01',
        notes: { additionalPayment: 'Zusatz zur Nachzahlung' },
      },
    }
    const dispatchedText = text(buildTenantStatement(dispatched))
    expect(dispatchedText).toContain('bis zum 31.03.2026')
    expect(dispatchedText).toContain('Zusatz zur Nachzahlung')
  })

  function withAccountHolder(context: TenantContext): TenantContext {
    return {
      ...context,
      property: {
        ...context.property,
        bankAccount: {
          iban: ['DE89', '370400440532013000'].join(''),
          accountHolder: 'Mustermann Immobilien GmbH',
        },
      },
    }
  }

  it('druckt bei Nachzahlung einen GiroCode, bei Guthaben nicht (PR-39)', () => {
    const original = withAccountHolder(
      buildFixtureTenantStatementContext(buildFixtureAppData()),
    )
    const due = text(
      buildTenantStatement(withTenant(original, { balanceCents: 12_345 })),
    )
    expect(due).toContain('"qr":"BCD\\n002\\n1\\nSCT\\n')
    expect(due).toContain(
      `Mustermann Immobilien GmbH\\n${['DE89', '370400440532013000'].join('')}\\nEUR123.45\\n\\n\\n`,
    )
    expect(due).toContain(
      `\\nNK ${original.billingPeriod.year} ${original.unit.label}"`,
    )
    expect(due).toContain('"eccLevel":"M"')
    expect(due).toContain('GiroCode: mit der Banking-App scannen')

    for (const balanceCents of [-500, 0]) {
      const other = text(
        buildTenantStatement(withTenant(original, { balanceCents })),
      )
      expect(other).not.toContain('"qr"')
    }
  })

  it('verzichtet ohne Kontoinhaber oder gültige IBAN auf den GiroCode (PR-39)', () => {
    const due = withTenant(
      buildFixtureTenantStatementContext(buildFixtureAppData()),
      { balanceCents: 12_345 },
    )
    // Fixture: IBAN vorhanden, aber kein Kontoinhaber – kein Ersatzname.
    const withoutHolder = text(buildTenantStatement(due))
    expect(withoutHolder).toContain(
      'Bitte überweisen Sie den Nachzahlungsbetrag',
    )
    expect(withoutHolder).not.toContain('"qr"')

    const holder = withAccountHolder(due)
    const broken = {
      ...holder,
      property: {
        ...holder.property,
        bankAccount: {
          iban: 'DE00 0000 0000 0000 0000 00',
          accountHolder: 'Mustermann Immobilien GmbH',
        },
      },
      ownerCompany: { ...holder.ownerCompany, bankAccount: null },
    }
    expect(text(buildTenantStatement(broken))).not.toContain('"qr"')
  })

  it('ergänzt den Verwendungszweck nur beim nachfolgenden Mieter um den Nutzungsbeginn (PR-39)', () => {
    const original = buildFixtureTenantStatementContext(buildFixtureAppData())
    const { occupancyPeriod, billingPeriod, unit } = original
    const base = `NK ${billingPeriod.year} ${unit.label}`
    const predecessor = {
      ...occupancyPeriod,
      id: 'occupancy-predecessor',
      from: billingPeriod.periodStart,
      to: `${billingPeriod.year}-06-30`,
    }
    const successor = {
      ...occupancyPeriod,
      from: `${billingPeriod.year}-07-01`,
    }
    const changed = (
      own: typeof occupancyPeriod,
      others: (typeof occupancyPeriod)[],
    ): TenantContext => ({
      ...original,
      occupancyPeriod: own,
      appData: {
        ...original.appData,
        billingData: {
          ...original.appData.billingData,
          occupancyPeriods: [own, ...others],
        },
      },
    })

    expect(paymentReference(changed(successor, [predecessor]))).toBe(
      `${base} ab 01.07.`,
    )
    expect(paymentReference(changed(predecessor, [successor]))).toBe(base)
    // Einzug nach Leerstand ist kein Mieterwechsel.
    expect(
      paymentReference(
        changed(successor, [{ ...predecessor, kind: 'vacancy' }]),
      ),
    ).toBe(base)
    expect(paymentReference(changed(successor, []))).toBe(base)

    const serialized = text(
      buildTenantStatement(
        withTenant(changed(successor, [predecessor]), { balanceCents: 100 }),
      ),
    )
    expect(serialized).toContain(`Verwendungszweck „${base} ab 01.07.“`)
  })

  it('erläutert Guthaben und ausgeglichene Abrechnungen', () => {
    const original = buildFixtureTenantStatementContext(buildFixtureAppData())
    const credit = withTenant(original, { balanceCents: -500 })
    const creditText = text(
      buildTenantStatement({
        ...credit,
        billingPeriod: {
          ...credit.billingPeriod,
          notes: { credit: 'Zusatz zum Guthaben' },
        },
      }),
    )
    expect(creditText).toContain(
      'überweisen wir Ihnen innerhalb von vier Wochen.',
    )
    expect(creditText).not.toContain('verrechnen')
    expect(creditText).toContain('Zusatz zum Guthaben')

    const balanced = text(
      buildTenantStatement(withTenant(original, { balanceCents: 0 })),
    )
    expect(balanced).toContain('weder eine Nachzahlung noch ein Guthaben')
  })

  it('belehrt über die Einwendungsfrist ohne Schriftform-Vorgabe', () => {
    const serialized = text(
      buildTenantStatement(
        buildFixtureTenantStatementContext(buildFixtureAppData()),
      ),
    )
    expect(serialized).toContain(
      'bis zum Ablauf des zwölften Monats nach Zugang der Abrechnung',
    )
    expect(serialized).toContain('§ 556 Abs. 3 BGB')
    expect(serialized).toContain('nach vorheriger Terminvereinbarung')
    expect(serialized).not.toMatch(/schriftlich/i)
    // N14: Ganzjahresnutzung ohne Erläuterung zu Teilzeiträumen und § 9b
    expect(serialized).not.toContain('Bei Ein- oder Auszug im Abrechnungsjahr')
    expect(serialized).not.toContain('§ 9b Abs. 3 HeizKV')
  })

  it('enthält die Verbrauchsinformation nach § 6a HeizKV', () => {
    const serialized = text(
      buildTenantStatement(
        buildFixtureTenantStatementContext(
          buildFixtureAppData('case-12-co2-split'),
        ),
      ),
    )
    expect(serialized).toContain(
      'Abrechnungs- und Verbrauchsinformationen (§ 6a HeizKV)',
    )
    expect(serialized).toContain('Eingesetzte Energieträger Ihres Heizkreises')
    expect(serialized).toContain(
      'Heizöl 100 % (Anteil am Energieeinsatz in kWh)',
    )
    // Der Heizkreis-Mittelwert ist kein normierter Durchschnittsnutzer und
    // wird nicht als solcher Vergleich ausgegeben.
    expect(serialized).toContain('Mittlerer Verbrauch im Heizkreis')
    expect(serialized).not.toContain('Durchschnitt Ihres Heizkreises')
    expect(serialized).not.toContain('Durchschnittsnutzer')
    expect(serialized).not.toContain('Durchschnittlicher vergleichbarer Nutzer')
    expect(serialized).toContain('Verbraucherzentralen')
    expect(serialized).toContain(
      'Vergleich mit dem vorhergehenden Abrechnungszeitraum',
    )
    expect(serialized).toContain(
      'Ein grafischer, witterungsbereinigter Vergleich mit dem vorhergehenden Abrechnungszeitraum ist nicht möglich, weil für diesen Zeitraum keine Verbrauchsdaten vorliegen (Eigentümer- bzw. Abrechnungswechsel).',
    )
    expect(serialized).toContain(
      'gesetzlichen Steuern und Abgaben (Umsatzsteuer, Energie- bzw. Stromsteuer) sowie CO2-Kosten nach BEHG von 293,04 € (Gebäude gesamt) enthalten.',
    )
    expect(serialized).toContain('Universalschlichtungsstelle des Bundes')
    expect(serialized).not.toContain('Allgemeine Verbraucherschlichtungsstelle')
    expect(serialized).toContain('nimmt daran nicht teil.')
  })

  it('zeigt § 6a Abs. 3 Nr. 2 und 3 auch bei reiner Flächenverteilung nach § 9a Abs. 2', () => {
    const original = buildFixtureTenantStatementContext(
      buildFixtureAppData('case-12-co2-split'),
    )
    const context = {
      ...original,
      occupancyPeriod: {
        ...original.occupancyPeriod,
        consumptionUnitsEstimated: true,
        consumptionUnitsEstimateReason: 'Keine verwertbare Verbrauchserfassung',
      },
    }
    const calculation = {
      ...context.calculation,
      heating: {
        ...context.calculation.heating,
        trace: {
          ...context.calculation.heating.trace,
          circuits: context.calculation.heating.trace.circuits.map(
            (circuit) => ({
              ...circuit,
              split: {
                ...circuit.split,
                areaOnlySection9a: true,
                baseSharePercent: 100,
                consumptionSharePercent: 0,
                consumptionCents: 0,
                estimatedAreaSharePercent: 30,
              },
            }),
          ),
        },
      },
    }
    const serialized = text(buildTenantStatement({ ...context, calculation }))

    expect(serialized).toContain(
      'Abrechnungs- und Verbrauchsinformationen (§ 6a HeizKV)',
    )
    expect(serialized).toContain(
      'Verbrauchskosten entfallen (§ 9a Abs. 2 HeizKV)',
    )
    expect(serialized).toContain('Informationen zu Energieeffizienzmaßnahmen')
    expect(serialized).toContain('Universalschlichtungsstelle des Bundes')
  })

  it('verwendet für Wärmemengenzähler durchgehend kWh als Verbrauchseinheit', () => {
    const original = buildFixtureTenantStatementContext(
      buildFixtureAppData('case-06-heating-oil-fifo'),
    )
    const circuit = original.calculation.heating.trace.circuits[0]!
    const tenant = original.calculation.tenants.find(
      ({ id }) => id === original.occupancyPeriod.id,
    )!
    const context = {
      ...original,
      calculation: {
        ...original.calculation,
        meteringTrace: {
          year: original.billingPeriod.year,
          billingPeriodId: original.billingPeriod.id,
          totalKwh: '400',
          circuits: [
            {
              heatingCircuitId: circuit.heatingCircuitId ?? 'circuit',
              buildingId: circuit.buildingId,
              totalKwh: '400',
              occupancies: [],
            },
          ],
        },
        tenants: original.calculation.tenants.map((item) =>
          item.id === tenant.id
            ? {
                ...item,
                ownBasis: {
                  ...item.ownBasis!,
                  consumption: 400,
                  consumptionUnit: 'Einheiten' as const,
                },
              }
            : item,
        ),
      },
    }
    const serialized = text(buildTenantStatement(context))

    expect(serialized).toContain('€ je kWh × 400,00 kWh')
    expect(serialized).toContain('"400,00 kWh"')
    expect(serialized).not.toContain('400,00 Einheiten')
  })

  it('verzichtet ohne Heizkreis auf Heiz-, CO2- und Verbrauchsangaben', () => {
    const appData = buildFixtureAppData()
    appData.masterData.units = appData.masterData.units.map((unit) => ({
      ...unit,
      buildingId: null,
    }))
    const original = buildFixtureTenantStatementContext(appData)
    const context = {
      ...original,
      calculation: {
        ...original.calculation,
        heating: {
          ...original.calculation.heating,
          trace: { ...original.calculation.heating.trace, circuits: [] },
        },
      },
    }
    const serialized = text(buildTenantStatement(context))
    expect(serialized).not.toContain('§ 6a HeizKV')
    expect(serialized).not.toContain('CO2-Kostenaufteilung')
    expect(serialized).toContain('ohne Gebäudezuordnung')
  })
})

describe('Gesamtabrechnung – interne Fassung und Fassung für Mieter', () => {
  it('trennt die interne Fassung von der Fassung für Mieter', () => {
    const appData = buildFixtureAppData()
    const internal = text(
      buildCombinedCostStatement(buildFixtureCombinedContext(appData)),
    )
    const tenantContext = buildFixtureCombinedContext(appData, 'tenant')
    const forTenants = buildCombinedCostStatement(tenantContext)
    const tenantText = text(forTenants)

    expect(internal).toContain('Mieter-Salden')
    expect(internal).toContain('Mandatsreferenz')
    expect(tenantText).toContain('Fassung für Mieter')
    expect(tenantText).not.toContain('Mieter-Salden')
    expect(tenantText).not.toContain('Mandatsreferenz')
    for (const tenancy of tenantContext.tenancies) {
      if (tenancy.mandateReference)
        expect(tenantText).not.toContain(tenancy.mandateReference)
    }
    const footer = forTenants.footer as (
      currentPage: number,
      pageCount: number,
    ) => { text: string }
    expect(footer(1, 2).text).toContain('Fassung für Mieter')
    expect(footer(1, 2).text).toContain('Seite 1/2')
  })

  it('nennt Vermieter, Zeitraum und je Kostenart brutto, nicht umlagefähig, umlagefähig', () => {
    const context = buildFixtureCombinedContext(buildFixtureAppData(), 'tenant')
    const serialized = text(buildCombinedCostStatement(context))
    for (const expected of [
      'Vermieter',
      'Abrechnungszeitraum',
      'Brutto',
      'nicht umlagefähig',
      'umlagefähig',
      'Schlüssel',
      'Gesamt-einheiten',
      propertyUnitLabel(context.property),
      'Abrechnungseinheit Betriebskosten',
      'nach Wohnfläche',
      ' m²',
    ])
      expect(serialized).toContain(expected)
  })

  it('druckt eine Überleitung, deren Zeilen die verteilten Mieterkosten ergeben', () => {
    const context = buildFixtureCombinedContext(
      buildFixtureAppData('case-03-vacancy'),
      'tenant',
    )
    const doc = buildCombinedCostStatement(context)
    const reconciliation = (
      doc.content as unknown as Array<Record<string, unknown>>
    )
      .map((item) => item.table as { body: unknown[][] } | undefined)
      .find((table) =>
        JSON.stringify(table ?? {}).includes('= auf die Mieter verteilt'),
      )!
    const amounts = reconciliation.body.map((row) => {
      const cell = row[1] as { text: string }
      return parseEuro(cell.text)
    })
    const printedSum = amounts.at(-1)!
    const lines = amounts.slice(0, -1)
    const tenantTotal = context.calculation.tenants
      .filter(({ isVacancy }) => !isVacancy)
      .reduce((sum, tenant) => sum + tenant.shareCents, 0)

    expect(lines.reduce((sum, cents) => sum + cents, 0)).toBe(printedSum)
    expect(printedSum).toBe(tenantTotal)
    expect(JSON.stringify(reconciliation)).toContain(
      'Leerstandsanteil (trägt der Vermieter, Aufstellung unten)',
    )
    expect(JSON.stringify(reconciliation)).toContain(
      'CO2-Kosten Vermieteranteil',
    )
    expect(text(doc)).toContain('Leerstandsanteil gesamt (Vermieter)')
  })

  it('weist direkt zugeordnete und nicht zuordenbare Heizkosten in der Überleitung aus', () => {
    const direct = text(
      buildCombinedCostStatement(
        buildFixtureCombinedContext(
          buildFixtureAppData('case-13-direct-costs'),
        ),
      ),
    )
    expect(direct).toContain('direkt zugeordnete Kosten')

    const unassignedContext = buildFixtureCombinedContext(
      buildFixtureAppData('case-14-missing-assignment'),
    )
    const unassigned = text(buildCombinedCostStatement(unassignedContext))
    if (unassignedContext.calculation.heating.unallocatedLandlordCents !== 0)
      expect(unassigned).toContain('nicht zuordenbare Heizungs-Betriebskosten')
    expect(unassigned).toContain('über Heizkosten')
  })

  it('zeigt Heizkosten-Zusammenstellung und CO2-Tabelle je Heizkreis', () => {
    const context = buildFixtureCombinedContext(
      buildFixtureAppData('case-05-multiple-circuits'),
    )
    const serialized = text(buildCombinedCostStatement(context))
    const circuits = context.calculation.heating.trace.circuits.length

    expect(
      serialized.split('Heizkosten – Zusammenstellung Heizkreis').length - 1,
    ).toBe(circuits)
    expect(serialized.split('CO2-Kostenaufteilung').length - 1).toBe(circuits)
  })

  it('zeigt die Betriebsstrom-Umbuchung als Netto-null-Zeilen', () => {
    const original = buildFixtureCombinedContext(
      buildFixtureAppData('case-06-heating-oil-fifo'),
    )
    const categoryId = 'strom'
    const context = {
      ...original,
      calculation: {
        ...original.calculation,
        operatingPositions: [
          {
            costCategoryId: categoryId,
            label: 'Allgemeinstrom',
            betrkvCategory: '§2 Nr. 11',
            allocationKey: 'usable_area',
            scope: null,
            grossCents: 50_000,
            nonAllocableCents: 0,
            allocableCents: 50_000,
            operatingElectricityDeductedCents: 4_000,
            distributedCents: 46_000,
            distribution: 'key' as const,
            denominator: 200,
            denominatorUnit: 'm²' as const,
            vacancyCents: 0,
          },
        ],
        heating: {
          ...original.calculation.heating,
          trace: {
            ...original.calculation.heating.trace,
            circuits: original.calculation.heating.trace.circuits.map(
              (circuit) => ({
                ...circuit,
                operatingElectricity: {
                  intendedCents: 4_000,
                  movedCents: 4_000,
                  uncoveredCents: 0,
                },
              }),
            ),
          },
        },
      },
    }
    const serialized = text(buildCombinedCostStatement(context))

    expect(serialized).toContain(
      '− Betriebsstrom-Umbuchung aus „Allgemeinstrom“',
    )
    expect(serialized).toContain('+ Betriebsstrom in den Heizkosten')
    expect(serialized).toContain('-40,00 €')
  })

  it('verwendet für ältere Rechenstände die bisherige Kostenliste', () => {
    const original = buildFixtureCombinedContext(buildFixtureAppData())
    const serialized = text(
      buildCombinedCostStatement({
        ...original,
        calculation: { ...original.calculation, operatingPositions: undefined },
      }),
    )
    expect(serialized).toContain('Bezeichnung')
    expect(serialized).toContain('= auf die Mieter verteilt')
  })
})

describe('Bausteine der Heizkosten-Zusammenstellung', () => {
  const context = buildFixtureTenantStatementContext(
    buildFixtureAppData('case-06-heating-oil-fifo'),
  )
  const circuit = context.calculation.heating.trace.circuits[0]!

  it('weist Energiekosten ohne Mengenangabe und fehlende Energiequellen aus', () => {
    const direct = JSON.stringify(
      fuelAccountTable(context.appData, {
        ...circuit,
        energySources: circuit.energySources.map((source) => ({
          ...source,
          method: 'direct_cost_without_quantity' as const,
        })),
      }),
    )
    expect(direct).toContain('Energiekosten laut Rechnungen')

    const withoutOpening = JSON.stringify(
      fuelAccountTable(context.appData, {
        ...circuit,
        energySources: circuit.energySources.map((source) => ({
          ...source,
          lots: source.lots.filter(({ kind }) => kind !== 'opening_stock'),
        })),
      }),
    )
    expect(withoutOpening).toContain('Anfangsbestand')

    expect(
      JSON.stringify(
        fuelAccountTable(context.appData, { ...circuit, energySources: [] }),
      ),
    ).toContain('keine Energiequellen erfasst')
  })

  it('zeigt eine Rundungsdifferenz nur, wenn sie anfällt', () => {
    const table = JSON.stringify(
      heatingCompilationTable({
        ...circuit,
        reconciliation: {
          ...circuit.reconciliation,
          roundingDifferenceCents: 1,
        },
      }),
    )
    expect(table).toContain('± Rundungsdifferenz')
  })

  it('kennzeichnet manuell festgelegte CO2-Werte', () => {
    const table = JSON.stringify(
      co2Table(
        context.appData,
        {
          ...circuit,
          co2: {
            ...circuit.co2,
            mode: 'manual',
            pricePerTonCents: null,
            tier: 'manual',
            totalCents: 1_000,
          },
        },
        250,
      ),
    )
    expect(table).toContain('manuell festgelegt')
    expect(table).toContain('"manuell"')
    expect(table).toContain('Ihr Anteil an den CO2-Kosten')
  })

  it('benennt Abrechnungseinheiten und Formate', () => {
    expect(scopeLabel(context.appData, null)).toBe('Wohnanlage gesamt')
    expect(
      scopeLabel(context.appData, { kind: 'property' }, context.property),
    ).toBe(propertyUnitLabel(context.property))
    expect(propertyUnitLabel({ ...context.property, address: null })).toBe(
      'Wohnanlage gesamt',
    )
    expect(
      propertyUnitLabel({
        ...context.property,
        address: null,
        internalNumber: ' OBJ-7 ',
      }),
    ).toBe('Objekt OBJ-7')
    expect(
      scopeLabel(context.appData, { kind: 'house', houseKey: 'AW1' }),
    ).toBe('Haus AW1')
    expect(
      scopeLabel(context.appData, { kind: 'building', buildingId: 'fehlt' }),
    ).toBe('Gebäude fehlt')
    expect(addDaysIso('2026-01-15', 30)).toBe('2026-02-14')
    expect(formatQuantityUnit('m3')).toBe('m³')
    expect(formatQuantityUnit(null)).toBe('')
    expect(formatQuantityUnit('sonstiges')).toBe('sonstiges')
    expect(formatUnitPrice(123.456, 'm²')).toBe('1,2346 € je m²')
    expect(formatUnitPrice(1.423711, 'Einheit')).toBe('0,014237 € je Einheit')
  })
})
