import type { ValidationArea, ValidationIssue } from '@nebenkosten/schema'

interface ValidationIssueLink {
  readonly href: `#/${string}` | '#/'
  readonly label: string
}

const areaLinks: Readonly<Record<ValidationArea, ValidationIssueLink>> = {
  master_data: { href: '#/objekte', label: 'Stammdaten bearbeiten' },
  billing_period: {
    href: '#/abrechnungsjahre',
    label: 'Abrechnungsjahr bearbeiten',
  },
  occupancy: { href: '#/nutzer', label: 'Nutzer bearbeiten' },
  costs: { href: '#/kosten', label: 'Kosten bearbeiten' },
  bookings: { href: '#/kosten', label: 'Kosten bearbeiten' },
  heating: { href: '#/heizkreise', label: 'Heizung bearbeiten' },
  hot_water: { href: '#/heizkreise', label: 'Heizung bearbeiten' },
  co2: { href: '#/heizkreise', label: 'Heizung bearbeiten' },
  meters: { href: '#/heizkreise?tab=meters', label: 'Zähler bearbeiten' },
  prepayments: { href: '#/nutzer', label: 'Nutzer bearbeiten' },
  totals: { href: '#/berechnung', label: 'Berechnung prüfen' },
  documents: { href: '#/pdf-export', label: 'Dokumente bearbeiten' },
  migration: { href: '#/sicherung', label: 'Datenbestand prüfen' },
  schema: { href: '#/sicherung', label: 'Datenbestand prüfen' },
  other: { href: '#/', label: 'Übersicht öffnen' },
}

export function validationIssueLink(
  issue: Pick<ValidationIssue, 'area' | 'code' | 'entity'>,
): ValidationIssueLink {
  if (
    issue.entity?.type === 'FuelDelivery' ||
    issue.code === 'heating.delivery_missing'
  ) {
    return { href: '#/heizkreise?tab=fuel', label: 'Lieferung bearbeiten' }
  }
  if (
    issue.code === 'documents.booking_link_missing' ||
    issue.code === 'costs.entry_ambiguous' ||
    issue.code === 'costs.invoice_amount_mismatch'
  ) {
    if (issue.entity?.type === 'CostEntry') {
      return {
        href: `#/kosten?tab=entries&edit=${encodeURIComponent(issue.entity.id)}`,
        label: 'Kostenposition bearbeiten',
      }
    }
  }

  if (issue.code.startsWith('metered.')) {
    const id = encodeURIComponent(issue.entity?.id ?? '')
    if (issue.entity?.type === 'Meter')
      return {
        href: `#/heizkreise?tab=meters&meter=${id}`,
        label: 'Ablesungen des Zählers bearbeiten',
      }
    if (issue.entity?.type === 'OccupancyPeriod')
      return { href: `#/nutzer?edit=${id}`, label: 'Nutzerzeitraum bearbeiten' }
    if (issue.area === 'occupancy')
      return { href: '#/nutzer', label: 'Nutzerzeiträume bearbeiten' }
    return { href: '#/heizkreise?tab=meters', label: 'Zählerzuordnung prüfen' }
  }

  if (
    issue.code === 'heating.consumption_units_missing' &&
    issue.entity?.type === 'OccupancyPeriod'
  )
    return {
      href: `#/verbrauch?occupancy=${encodeURIComponent(issue.entity.id)}`,
      label: 'Verbrauch erfassen oder schätzen',
    }

  if (
    issue.code.startsWith('heating.meter_reading_series_') &&
    issue.entity?.type === 'Meter'
  )
    return {
      href: `#/heizkreise?tab=meters&meter=${encodeURIComponent(issue.entity.id)}`,
      label: 'Ablesungen des Zählers prüfen',
    }

  if (
    (issue.code === 'heating.meter_reading_mismatch' ||
      issue.code === 'heating.meter_reading_incomplete' ||
      issue.code.startsWith('heating.meter_reading_series_')) &&
    issue.entity?.type === 'OccupancyPeriod'
  )
    return {
      href: `#/verbrauch?occupancy=${encodeURIComponent(issue.entity.id)}`,
      label: 'Zählerstände prüfen',
    }

  if (
    issue.code === 'heating.metering_fee_not_identified' ||
    issue.code === 'heating.billing_service_duplicate' ||
    issue.code === 'heating.plant_rental_not_allocable' ||
    issue.code === 'heating.heat_supply_contract_basis' ||
    issue.code === 'heating.rental_keyword_unclassified'
  )
    return {
      href: '#/kosten?tab=categories&kind=heating',
      label: 'Heizungs-Kostenarten kennzeichnen',
    }

  if (issue.code === 'occupancy.shipping_address_previous')
    return {
      href: `#/nutzer?edit=${encodeURIComponent(issue.entity?.id ?? '')}`,
      label: 'Neue Anschrift eintragen',
    }

  if (issue.code === 'occupancy.shipping_address_missing') {
    return {
      href: `#/nutzer?edit=${encodeURIComponent(issue.entity?.id ?? '')}`,
      label: 'Versandanschrift ergänzen',
    }
  }

  if (issue.area === 'master_data') {
    const entityType = issue.entity?.type.toLowerCase()
    if (entityType === 'company' || entityType === 'firm') {
      return { href: '#/firmen', label: 'Firma bearbeiten' }
    }
  }

  return areaLinks[issue.area]
}
