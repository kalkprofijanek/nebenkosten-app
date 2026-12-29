/**
 * Versandliste eines Monats (ADR-0014): eine Zeile je Mietverhältnis in
 * fernablesbaren Gebäuden. Gemeinsame Grundlage für die Oberfläche und den
 * Monatslauf ohne Browser (`pnpm verbrauchsinfo`).
 */
import {
  remoteReadableUnitIds,
  type MonthlyConsumptionInformation,
  type MonthlyTenantConsumption,
} from '@nebenkosten/core'
import {
  MissingShippingAddressError,
  buildMonthlyInformationStatement,
  monthlyInformationFileName,
} from '@nebenkosten/pdf'
import type {
  AppDataFile,
  MonthlyInformationDispatchChannel,
} from '@nebenkosten/schema'
import { tenantDisplayName } from '../prepayments/overview'
import {
  effectiveMonthlyInformationChannel,
  tenancyEmailAddresses,
} from './delivery'

export interface DispatchRow {
  readonly tenancyId: string
  readonly tenant: MonthlyTenantConsumption
  readonly name: string
  readonly unitLabel: string
  readonly channel: MonthlyInformationDispatchChannel
  readonly addresses: readonly string[]
  readonly fileName: string
  readonly error: string | null
}

export function dispatchErrorText(caught: unknown, fallback: string): string {
  if (caught instanceof MissingShippingAddressError)
    return 'Versandadresse fehlt – bitte beim Mietverhältnis bzw. an der Wohnung eintragen.'
  return caught instanceof Error ? caught.message : fallback
}

/**
 * Bezeichnung je Einheit; gleiche Bezeichnungen in mehreren Gebäuden
 * erhalten den Gebäudenamen, damit Dateinamen und Betreff eindeutig sind.
 */
function unitLabels(data: AppDataFile, propertyId: string) {
  const units = data.masterData.units.filter(
    (unit) => unit.propertyId === propertyId,
  )
  const labelOf = (label: string | null | undefined) =>
    label?.trim() || 'Wohnung'
  const count = new Map<string, number>()
  for (const { label } of units)
    count.set(labelOf(label), (count.get(labelOf(label)) ?? 0) + 1)
  const buildings = new Map(
    data.masterData.buildings.map(({ id, name }) => [id, name]),
  )
  return new Map(
    units.map(({ id, label, buildingId }) => {
      const own = labelOf(label)
      const building = buildings.get(buildingId ?? '')
      return [
        id,
        count.get(own)! > 1 && building ? `${building} ${own}` : own,
      ] as const
    }),
  )
}

export function buildDispatchRows(
  data: AppDataFile,
  info: MonthlyConsumptionInformation,
  generatedAt: Date,
): DispatchRow[] {
  const labels = unitLabels(data, info.propertyId)
  const seen = new Set<string>()
  const readable = remoteReadableUnitIds(data, info.propertyId, info.to)
  const tenants = info.tenants.filter(({ tenancyId, unitId }) => {
    if (tenancyId == null || seen.has(tenancyId)) return false
    if (!readable.has(unitId)) return false
    seen.add(tenancyId)
    return true
  })
  const perUnit = new Map<string, number>()
  for (const { unitId } of tenants)
    perUnit.set(unitId, (perUnit.get(unitId) ?? 0) + 1)
  return tenants.map((tenant) => {
    const tenancyId = tenant.tenancyId!
    const name = tenantDisplayName(data, tenancyId)
    const unitLabel = labels.get(tenant.unitId) ?? 'Wohnung'
    // Mieterwechsel im Monat: Name ergänzen, damit Dateinamen eindeutig sind.
    const fileName = monthlyInformationFileName(
      info.month,
      (perUnit.get(tenant.unitId) ?? 0) > 1
        ? `${unitLabel} ${name}`
        : unitLabel,
    )
    let error: string | null = null
    try {
      buildMonthlyInformationStatement({
        appData: data,
        information: info,
        tenant,
        generatedAt,
      })
    } catch (caught) {
      error = dispatchErrorText(caught, 'Das PDF kann nicht erzeugt werden.')
    }
    return {
      tenancyId,
      tenant,
      name,
      unitLabel,
      channel: effectiveMonthlyInformationChannel(data, tenancyId),
      addresses: tenancyEmailAddresses(data, tenancyId),
      fileName,
      error,
    }
  })
}
