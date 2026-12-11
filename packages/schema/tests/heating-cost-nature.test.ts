import { describe, expect, it } from 'vitest'

import {
  CURRENT_SCHEMA_VERSION,
  costCategorySchema,
  heatingCostNatureSchema,
} from '../src'

/** Fiktive Kostenart; keine Werte einer echten Abrechnung. */
const category = {
  id: 'category_1',
  billingPeriodId: 'bp_1',
  kind: 'heating',
  label: 'Miete Heizanlage',
  scope: { kind: 'building', buildingId: 'b_1' },
}

describe('Art der Heizungskosten (ADR-0016)', () => {
  it('ist optional und abwärtskompatibel (Schema v5)', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(5)
    expect(costCategorySchema.safeParse(category).success).toBe(true)
    expect(
      costCategorySchema.safeParse({ ...category, heatingCostNature: null })
        .success,
    ).toBe(true)
  })

  it.each(heatingCostNatureSchema.options)('übernimmt %s', (nature) => {
    expect(
      costCategorySchema.parse({ ...category, heatingCostNature: nature })
        .heatingCostNature,
    ).toBe(nature)
  })

  it('kennt genau die drei Arten und lehnt andere Werte ab', () => {
    expect(heatingCostNatureSchema.options).toEqual([
      'regular',
      'plant_rental',
      'heat_supply_contract',
    ])
    expect(
      costCategorySchema.safeParse({
        ...category,
        heatingCostNature: 'metering_equipment_rental',
      }).success,
    ).toBe(false)
  })
})
