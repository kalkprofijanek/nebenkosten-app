import { createEmptyAppDataFile, type AppDataFile } from '@nebenkosten/schema'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBillingPeriod } from '../../billing-periods/commands'
import {
  createCompany,
  createPropertyStructure,
} from '../../master-data/commands'
import { validationIssueLink } from '../../release/validation-links'
import { CostsRoute } from '../CostsRoute'

const IDS = {
  organization: '26000000-0000-4000-8000-000000000001',
  company: '26000000-0000-4000-8000-000000000002',
  property: '26000000-0000-4000-8000-000000000003',
  building: '26000000-0000-4000-8000-000000000004',
  unit: '26000000-0000-4000-8000-000000000005',
  period: '26000000-0000-4000-8000-000000000006',
} as const

const LABEL = 'Art der Heizungskosten (§ 7 HeizKV)'

function ids(...values: string[]) {
  return () => values.shift()!
}

function seededData(): AppDataFile {
  let data = createCompany(
    createEmptyAppDataFile(),
    { organizationName: 'Testverwaltung', ownerCompanyName: 'Test GmbH' },
    { createId: ids(IDS.organization, IDS.company) },
  )
  data = createPropertyStructure(
    data,
    {
      ownerCompanyId: IDS.company,
      internalNumber: 'OBJ-T',
      buildingName: 'Haus Test',
      unitLabel: 'Wohnung 1',
    },
    { createId: ids(IDS.property, IDS.building, IDS.unit) },
  )
  return createBillingPeriod(
    data,
    { propertyId: IDS.property, year: 2025 },
    { createId: () => IDS.period },
  )
}

function renderCosts(initialData: AppDataFile) {
  let data = initialData
  const onApply = vi.fn((transform: (file: AppDataFile) => AppDataFile) => {
    data = transform(data)
    return true
  })
  render(
    <CostsRoute
      data={data}
      selection={{
        ownerCompanyId: IDS.company,
        propertyId: IDS.property,
        billingPeriodId: IDS.period,
      }}
      onSelectionChange={vi.fn()}
      onApply={onApply}
    />,
  )
  return { getData: () => data }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Art der Heizungskosten in der Oberfläche (ADR-0016)', () => {
  it('bietet die Auswahl nur bei Heizung an und speichert sie', () => {
    const result = renderCosts(seededData())
    expect(screen.queryByLabelText(LABEL)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Neue Kostenart'), {
      target: { value: 'Fiktive Anlagenmiete' },
    })
    fireEvent.change(screen.getByLabelText('Typ'), {
      target: { value: 'heating' },
    })
    expect(screen.getByLabelText(LABEL)).toHaveValue('')
    fireEvent.change(screen.getByLabelText(LABEL), {
      target: { value: 'plant_rental' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Kostenart anlegen' }))
    expect(
      result.getData().billingData.costCategories[0]?.heatingCostNature,
    ).toBe('plant_rental')
  })

  it.each([
    'heating.plant_rental_not_allocable',
    'heating.heat_supply_contract_basis',
    'heating.rental_keyword_unclassified',
  ])('verlinkt %s auf die Heizungs-Kostenarten', (code) => {
    expect(
      validationIssueLink({
        area: 'heating',
        code,
        entity: { type: 'CostCategory', id: 'c1' },
      })?.href,
    ).toBe('#/kosten?tab=categories&kind=heating')
  })
})
