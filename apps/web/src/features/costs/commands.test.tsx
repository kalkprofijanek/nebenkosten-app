import {
  appDataFileSchema,
  createEmptyAppDataFile,
  type AppDataFile,
} from '@nebenkosten/schema'
import { describe, expect, it } from 'vitest'
import {
  addCostCategory,
  addCostEntry,
  deleteCostCategory,
  deleteCostEntry,
  updateCostCategory,
  updateCostEntry,
} from './commands'

const IDS = {
  organization: '50000000-0000-4000-8000-000000000001',
  ownerCompany: '50000000-0000-4000-8000-000000000002',
  property: '50000000-0000-4000-8000-000000000003',
  building: '50000000-0000-4000-8000-000000000004',
  billingPeriod: '50000000-0000-4000-8000-000000000005',
  category: '60000000-0000-4000-8000-000000000001',
  entry: '60000000-0000-4000-8000-000000000002',
  booking: '60000000-0000-4000-8000-000000000003',
} as const

function validFile(): AppDataFile {
  const empty = createEmptyAppDataFile()
  return appDataFileSchema.parse({
    ...empty,
    masterData: {
      ...empty.masterData,
      organizations: [{ id: IDS.organization, name: 'Beispielverwaltung' }],
      ownerCompanies: [
        {
          id: IDS.ownerCompany,
          organizationId: IDS.organization,
          name: 'Beispielbestand',
          additionalNameLines: [],
        },
      ],
      properties: [{ id: IDS.property, ownerCompanyId: IDS.ownerCompany }],
      buildings: [
        {
          id: IDS.building,
          propertyId: IDS.property,
          name: 'Haus A',
          mandateRefPrefixes: [],
        },
      ],
    },
    billingData: {
      ...empty.billingData,
      billingPeriods: [
        {
          id: IDS.billingPeriod,
          propertyId: IDS.property,
          year: 2026,
          periodStart: '2026-01-01',
          periodEnd: '2026-12-31',
          status: 'DRAFT',
        },
      ],
    },
  })
}

describe('Kosten-Commands', () => {
  it('legt eine Kostenart immutable mit injizierter ID an', () => {
    const original = validFile()
    const result = addCostCategory(
      original,
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Gebäudeversicherung',
        statementText: 'Gebäudeversicherung',
        allocationKey: 'usable_area',
        scope: { kind: 'building', buildingId: IDS.building },
      },
      () => IDS.category,
    )

    expect(original.billingData.costCategories).toEqual([])
    expect(result.billingData.costCategories).toEqual([
      expect.objectContaining({
        id: IDS.category,
        billingPeriodId: IDS.billingPeriod,
        label: 'Gebäudeversicherung',
      }),
    ])
    expect(appDataFileSchema.safeParse(result).success).toBe(true)
  })

  it('legt eine Kostenbuchung mit ganzzahligem Centbetrag an', () => {
    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'water',
        label: 'Wasserversorgung',
        allocationKey: 'usable_area',
      },
      () => IDS.category,
    )
    const result = addCostEntry(
      withCategory,
      {
        costCategoryId: IDS.category,
        date: '2026-03-15',
        description: 'Jahresrechnung',
        amountCents: 123_456,
        receiptReference: 'BELEG-2026-001',
        allocablePercent: 100,
      },
      () => IDS.entry,
    )

    expect(withCategory.billingData.costEntries).toEqual([])
    expect(result.billingData.costEntries).toEqual([
      {
        id: IDS.entry,
        costCategoryId: IDS.category,
        date: '2026-03-15',
        description: 'Jahresrechnung',
        amountCents: 123_456,
        receiptReference: 'BELEG-2026-001',
        allocablePercent: 100,
      },
    ])
  })

  it('speichert einen prüfbaren Zahlungsnachweis an der Kostenposition', () => {
    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Wasserversorgung',
      },
      () => IDS.category,
    )
    const source: AppDataFile = {
      ...withCategory,
      billingData: {
        ...withCategory.billingData,
        bankBookings: [
          {
            id: IDS.booking,
            propertyId: IDS.property,
            billingYear: 2026,
            amountCents: -12_345,
          },
        ],
      },
    }

    const linked = addCostEntry(
      source,
      {
        costCategoryId: IDS.category,
        amountCents: 12_345,
        bookingLink: { bankBookingId: IDS.booking },
      },
      () => IDS.entry,
    )
    expect(linked.billingData.costEntries[0]?.bookingLink).toEqual({
      bankBookingId: IDS.booking,
    })

    expect(() =>
      updateCostEntry(linked, IDS.entry, {
        costCategoryId: IDS.category,
        amountCents: 12_345,
        bookingLink: { bankBookingId: IDS.booking },
        externalPayment: { confirmed: true, reason: 'Bar bezahlt' },
      }),
    ).toThrow(/entweder/i)
  })

  it.each([
    {
      name: 'leere Kostenart',
      input: {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: '   ',
      },
    },
    {
      name: 'unbekanntes Eingabefeld',
      input: {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Versicherung',
        trusted: true,
      },
    },
    {
      name: 'ungültiger Umlagegrad',
      input: {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Versicherung',
        allocablePercent: 101,
      },
    },
  ])('weist $name strikt zurück', ({ input }) => {
    expect(() =>
      addCostCategory(validFile(), input, () => IDS.category),
    ).toThrow(/Eingabe/i)
  })

  it('weist fehlende Perioden und objektfremde Gebäudebereiche zurück', () => {
    expect(() =>
      addCostCategory(
        validFile(),
        {
          billingPeriodId: '99999999-9999-4999-8999-999999999999',
          kind: 'operating',
          label: 'Versicherung',
        },
        () => IDS.category,
      ),
    ).toThrow(/Abrechnungsjahr/i)
    expect(() =>
      addCostCategory(
        validFile(),
        {
          billingPeriodId: IDS.billingPeriod,
          kind: 'operating',
          label: 'Versicherung',
          scope: {
            kind: 'building',
            buildingId: '99999999-9999-4999-8999-999999999999',
          },
        },
        () => IDS.category,
      ),
    ).toThrow(/Gebäude/i)
  })

  it('weist Kostenbuchungen ohne Kostenart, mit Centbruchteilen oder fremden Feldern zurück', () => {
    expect(() =>
      addCostEntry(
        validFile(),
        { costCategoryId: IDS.category, amountCents: 100 },
        () => IDS.entry,
      ),
    ).toThrow(/Kostenart/i)

    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Versicherung',
      },
      () => IDS.category,
    )
    expect(() =>
      addCostEntry(
        withCategory,
        { costCategoryId: IDS.category, amountCents: 10.5 },
        () => IDS.entry,
      ),
    ).toThrow(/Eingabe/i)
    expect(() =>
      addCostEntry(
        withCategory,
        {
          costCategoryId: IDS.category,
          amountCents: 100,
          unsafeHtml: '<b>Test</b>',
        },
        () => IDS.entry,
      ),
    ).toThrow(/Eingabe/i)
  })

  it('bearbeitet Kostenart und Position als getrennte Entitäten', () => {
    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Alte Kostenart',
        allocationKey: 'usable_area',
      },
      () => IDS.category,
    )
    const source = addCostEntry(
      withCategory,
      {
        costCategoryId: IDS.category,
        description: 'Alte Position',
        amountCents: 10_000,
      },
      () => IDS.entry,
    )

    const updatedCategory = updateCostCategory(source, IDS.category, {
      kind: 'operating',
      label: 'Neue Kostenart',
      statementText: 'Text auf der Abrechnung',
      allocationKey: 'residential_units',
      scope: { kind: 'property' },
      allocablePercent: 90,
    })
    const result = updateCostEntry(updatedCategory, IDS.entry, {
      costCategoryId: IDS.category,
      date: '2026-05-01',
      description: 'Neue Position',
      amountCents: 12_345,
      receiptReference: 'TEST-BELEG',
      allocablePercent: 90,
    })

    expect(result.billingData.costCategories[0]).toMatchObject({
      label: 'Neue Kostenart',
      allocationKey: 'residential_units',
    })
    expect(result.billingData.costEntries[0]).toMatchObject({
      description: 'Neue Position',
      amountCents: 12_345,
    })
  })

  it('legt Wasserkosten mit dem Schlüssel Wasserverbrauch an (ADR-0013)', () => {
    const result = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'water',
        label: 'Wasser und Abwasser',
        allocationKey: 'water_consumption',
      },
      () => IDS.category,
    )
    expect(result.billingData.costCategories[0]).toMatchObject({
      kind: 'water',
      allocationKey: 'water_consumption',
    })
  })

  it('löscht Positionen, aber schützt Kostenarten mit Positionen', () => {
    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Kostenart',
      },
      () => IDS.category,
    )
    const withEntry = addCostEntry(
      withCategory,
      { costCategoryId: IDS.category, amountCents: 100 },
      () => IDS.entry,
    )

    expect(() => deleteCostCategory(withEntry, IDS.category)).toThrowError(
      'Positionen',
    )
    const withoutEntry = deleteCostEntry(withEntry, IDS.entry)
    expect(
      deleteCostCategory(withoutEntry, IDS.category).billingData.costCategories,
    ).toEqual([])
  })

  it('weist doppelte IDs und Belegdaten außerhalb des Abrechnungsjahres zurück', () => {
    const withCategory = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        kind: 'operating',
        label: 'Versicherung',
      },
      () => IDS.category,
    )
    expect(() =>
      addCostEntry(
        withCategory,
        {
          costCategoryId: IDS.category,
          amountCents: 100,
          date: '2027-01-01',
        },
        () => IDS.entry,
      ),
    ).toThrow(/Abrechnungszeitraum/i)
    expect(() =>
      addCostEntry(
        withCategory,
        { costCategoryId: IDS.category, amountCents: 100 },
        () => IDS.category,
      ),
    ).toThrow(/ID/i)
  })

  it.each([
    [true, true],
    [false, false],
    [null, undefined],
    [undefined, undefined],
  ] as const)(
    'speichert das Entgelt-Kennzeichen %s beim Anlegen (ADR-0006)',
    (meteringFee, expected) => {
      const result = addCostCategory(
        validFile(),
        {
          billingPeriodId: IDS.billingPeriod,
          kind: 'heating',
          label: 'Fiktiver Dienstleister',
          scope: { kind: 'building', buildingId: IDS.building },
          ...(meteringFee === undefined ? {} : { meteringFee }),
        },
        () => IDS.category,
      )
      const category = result.billingData.costCategories[0]!
      expect(category.meteringFee).toBe(expected)
      if (expected === undefined) expect('meteringFee' in category).toBe(false)
    },
  )

  it('setzt und entfernt das Entgelt-Kennzeichen beim Bearbeiten', () => {
    const base = {
      kind: 'heating',
      label: 'Fiktiver Dienstleister',
      scope: { kind: 'building', buildingId: IDS.building },
    } as const
    const source = addCostCategory(
      validFile(),
      { billingPeriodId: IDS.billingPeriod, ...base },
      () => IDS.category,
    )
    const flagged = updateCostCategory(source, IDS.category, {
      ...base,
      meteringFee: true,
    })
    expect(flagged.billingData.costCategories[0]?.meteringFee).toBe(true)
    const excluded = updateCostCategory(flagged, IDS.category, {
      ...base,
      meteringFee: false,
    })
    expect(excluded.billingData.costCategories[0]?.meteringFee).toBe(false)
    const kept = updateCostCategory(excluded, IDS.category, base)
    expect(kept.billingData.costCategories[0]?.meteringFee).toBe(false)
    const cleared = updateCostCategory(excluded, IDS.category, {
      ...base,
      meteringFee: null,
    })
    expect('meteringFee' in cleared.billingData.costCategories[0]!).toBe(false)
    expect(() =>
      updateCostCategory(source, IDS.category, {
        ...base,
        meteringFee: 'ja',
      }),
    ).toThrow('Ungültige Eingabe für meteringFee.')
  })

  it('setzt und entfernt die Art der Heizungskosten (ADR-0016)', () => {
    const base = {
      kind: 'heating',
      label: 'Fiktive Anlagenmiete',
      scope: { kind: 'building', buildingId: IDS.building },
    } as const
    const source = addCostCategory(
      validFile(),
      {
        billingPeriodId: IDS.billingPeriod,
        ...base,
        heatingCostNature: 'plant_rental',
      },
      () => IDS.category,
    )
    expect(source.billingData.costCategories[0]?.heatingCostNature).toBe(
      'plant_rental',
    )
    const changed = updateCostCategory(source, IDS.category, {
      ...base,
      heatingCostNature: 'heat_supply_contract',
    })
    expect(changed.billingData.costCategories[0]?.heatingCostNature).toBe(
      'heat_supply_contract',
    )
    const kept = updateCostCategory(changed, IDS.category, base)
    expect(kept.billingData.costCategories[0]?.heatingCostNature).toBe(
      'heat_supply_contract',
    )
    const cleared = updateCostCategory(changed, IDS.category, {
      ...base,
      heatingCostNature: null,
    })
    expect('heatingCostNature' in cleared.billingData.costCategories[0]!).toBe(
      false,
    )
    expect(() =>
      updateCostCategory(source, IDS.category, {
        ...base,
        heatingCostNature: 'fuel',
      }),
    ).toThrow()
  })
})
