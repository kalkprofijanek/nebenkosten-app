import { describe, expect, it } from 'vitest'

import {
  buildingSchema,
  monthlyInformationDispatchSchema,
  propertySchema,
} from '../src'

const building = {
  id: 'building-1',
  propertyId: 'property-1',
  name: 'Haus A',
  mandateRefPrefixes: [],
}

describe('Fernablesbarkeit je Gebäude und Empfängerwahl (ADR-0014)', () => {
  it('ist am Gebäude optional und verlangt ein ISO-Datum', () => {
    expect(buildingSchema.safeParse(building).success).toBe(true)
    expect(
      buildingSchema.safeParse({
        ...building,
        remoteReadingSince: '2027-02-01',
      }).success,
    ).toBe(true)
    expect(
      buildingSchema.safeParse({
        ...building,
        remoteReadingSince: '01.02.2027',
      }).success,
    ).toBe(false)
  })

  it('kennt nur die beiden Empfängerregeln', () => {
    const property = { id: 'property-1', ownerCompanyId: 'owner-1' }
    const parse = (monthlyInformationRecipients: string) =>
      propertySchema.safeParse({ ...property, monthlyInformationRecipients })
        .success
    expect(parse('all')).toBe(true)
    expect(parse('email_on_request')).toBe(true)
    expect(parse('niemand')).toBe(false)
  })

  it('erlaubt im Protokoll Mieter ohne Versandweg', () => {
    expect(
      monthlyInformationDispatchSchema.safeParse({
        id: 'dispatch-1',
        propertyId: 'property-1',
        month: '2027-02',
        dispatchedOn: '2027-03-02',
        entries: [
          {
            tenancyId: 'tenancy-1',
            channel: 'none',
            status: 'not_sent',
            note: 'Keine Zustimmung zum E-Mail-Versand',
          },
        ],
      }).success,
    ).toBe(true)
  })
})
