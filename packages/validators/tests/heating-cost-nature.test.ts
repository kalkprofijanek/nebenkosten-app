import { describe, expect, it } from 'vitest'
import type { AppDataFile, CostCategory, CostEntry } from '@nebenkosten/schema'
import { validateBillingPeriod } from '../src/index'
import { validData } from './fixture'

const CODES = [
  'heating.plant_rental_not_allocable',
  'heating.heat_supply_contract_basis',
  'heating.rental_keyword_unclassified',
] as const

const found = (data: AppDataFile) =>
  validateBillingPeriod(data, 'period-1').issues.filter((issue) =>
    (CODES as readonly string[]).includes(issue.code),
  )

function category(patch: Partial<CostCategory> = {}): CostCategory {
  return {
    id: 'cat-heat',
    billingPeriodId: 'period-1',
    kind: 'heating',
    label: 'Wartung Heizung',
    scope: { kind: 'building', buildingId: 'building-1' },
    ...patch,
  }
}

/** Fiktiver Heizkreis mit einer Heizungs-Kostenart (ADR-0016). */
function withCategory(
  patch: Partial<CostCategory>,
  entries: Partial<CostEntry>[] = [{}],
): AppDataFile {
  const data = validData()
  data.billingData.heatingCircuits.push({
    id: 'circuit-1',
    billingPeriodId: 'period-1',
    heatingSystemId: 'system-1',
    buildingId: 'building-1',
    hasCentralHotWater: false,
  })
  data.billingData.costCategories.push(category(patch))
  data.billingData.costEntries.push(
    ...entries.map((entry, index) => ({
      id: `entry-${index}`,
      costCategoryId: 'cat-heat',
      amountCents: 12_000,
      ...entry,
    })),
  )
  return data
}

describe('Nicht umlagefähige Anlagenkosten (ADR-0016)', () => {
  it('meldet Anlagenmiete mit Umlage auf Mieter als Fehler', () => {
    const issues = found(
      withCategory({ label: 'Heizanlage', heatingCostNature: 'plant_rental' }),
    )
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({
      severity: 'error',
      code: 'heating.plant_rental_not_allocable',
      entity: { type: 'CostCategory', id: 'cat-heat' },
    })
    expect(issues[0]?.detail).toContain('§ 7 Abs. 2 HeizKV')
    expect(issues[0]?.detail).toContain('„Heizanlage“')
  })

  it.each([
    ['Umlagegrad der Kostenart 0 %', { allocablePercent: 0 }, [{}]],
    ['NICHT_UML', { betrkvCategory: 'NICHT_UML' }, [{}]],
    ['Umlagegrad aller Belege 0 %', {}, [{ allocablePercent: 0 }]],
    ['kein Betrag', {}, [{ amountCents: 0 }]],
  ] as const)('meldet Anlagenmiete nicht bei %s', (_label, patch, entries) => {
    expect(
      found(
        withCategory(
          { heatingCostNature: 'plant_rental', ...patch },
          entries.map((entry) => ({ ...entry })),
        ),
      ),
    ).toEqual([])
  })

  it('meldet Anlagenmiete, wenn nur ein Beleg teilweise umgelegt wird', () => {
    const issues = found(
      withCategory({ heatingCostNature: 'plant_rental', allocablePercent: 0 }, [
        { allocablePercent: 0 },
        { allocablePercent: 50 },
      ]),
    )
    expect(issues.map(({ code }) => code)).toEqual([
      'heating.plant_rental_not_allocable',
    ])
  })

  it('prüft Kostenarten ohne Belege über den Betrag der Kostenart', () => {
    expect(
      found(
        withCategory(
          { heatingCostNature: 'plant_rental', totalAmountCents: 5_000 },
          [],
        ),
      ).map(({ code }) => code),
    ).toEqual(['heating.plant_rental_not_allocable'])
  })

  it('verlangt bei Wärmelieferung eine bestätigte Grundlage', () => {
    const issues = found(
      withCategory({
        label: 'Wärmelieferung',
        heatingCostNature: 'heat_supply_contract',
      }),
    )
    expect(issues).toHaveLength(1)
    expect(issues[0]?.severity).toBe('warning')
    expect(issues[0]?.code).toBe('heating.heat_supply_contract_basis')
    expect(issues[0]?.detail).toContain('§ 556c BGB')
  })

  it.each([
    'Contracting-Miete Heizanlage',
    'Leasing Brenner',
    'Wärmelieferung Contractor',
    'Waermelieferung',
    'Finanzierung Kessel',
    'Anlagenmiete',
  ])('warnt bei Schlagwort ohne Kennzeichen: %s', (label) => {
    const issues = found(withCategory({ label }))
    expect(issues.map(({ code }) => code)).toEqual([
      'heating.rental_keyword_unclassified',
    ])
    expect(issues[0]?.severity).toBe('warning')
  })

  it('findet Schlagworte auch im Abrechnungstext und in Belegbeschreibungen', () => {
    expect(
      found(withCategory({ statementText: 'Leasingrate' })).map(
        ({ code }) => code,
      ),
    ).toEqual(['heating.rental_keyword_unclassified'])
    expect(
      found(withCategory({}, [{ description: 'Rate Contracting Januar' }])).map(
        ({ code }) => code,
      ),
    ).toEqual(['heating.rental_keyword_unclassified'])
  })

  it.each([
    [
      'Gerätemiete Wärmezähler (Schlagwort Messdienst)',
      {
        label: 'Gerätemiete Wärmezähler',
      },
    ],
    [
      'als Entgelt gekennzeichnet',
      { label: 'Miete Funkmodule', meteringFee: true },
    ],
    [
      'mit Art des Entgelts',
      {
        label: 'Miete Funkmodule',
        meteringFeeKind: 'device_rental',
      },
    ],
    [
      'als gewöhnlich gekennzeichnet',
      {
        label: 'Wartungsvertrag inkl. Miete Messgerät',
        heatingCostNature: 'regular',
      },
    ],
    ['Wort „Mieter“', { label: 'Information Mieter Heizung' }],
    ['nicht umgelegt', { label: 'Contracting', allocablePercent: 0 }],
  ] as const)('warnt nicht: %s', (_label, patch) => {
    expect(found(withCategory({ ...patch }))).toEqual([])
  })

  it('prüft nur Kostenarten der Art „Heizung“', () => {
    expect(
      found(
        withCategory({
          kind: 'operating',
          label: 'Miete Rauchwarnmelder',
          heatingCostNature: 'plant_rental',
          allocationKey: 'usable_area',
          scope: null,
        }),
      ),
    ).toEqual([])
  })

  it('prüft nur Kostenarten des geprüften Abrechnungszeitraums', () => {
    const data = withCategory({ heatingCostNature: 'plant_rental' })
    const own = data.billingData.costCategories.find(
      ({ id }) => id === 'cat-heat',
    )!
    own.billingPeriodId = 'period-other'
    expect(found(data)).toEqual([])
  })
})
