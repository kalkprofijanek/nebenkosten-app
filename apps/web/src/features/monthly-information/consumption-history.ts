/**
 * Verlauf der letzten Monate je Mietverhältnis und Wohnung (ADR-0014,
 * Schritt 6). Nur volle Monate der eigenen Nutzung: angebrochene Monate sind
 * nicht vergleichbar und ließen auf andere Mieter schließen.
 */
import {
  calculateMonthlyConsumptionInformation,
  type MonthlyConsumptionInformation,
  type MonthlyTenantConsumption,
  type MonthlyValue,
} from '@nebenkosten/core'
import type { AppDataFile } from '@nebenkosten/schema'

/** Aktueller Monat und die zwölf davor. */
export const HISTORY_MONTHS = 13
/** Darunter zeigt ein Verlauf nicht mehr als die Vergleichstabelle. */
export const MIN_HISTORY_MONTHS = 3

export interface HistoryPoint {
  readonly month: string
  readonly heatingKwh: number | null
  readonly hotWaterKwh: number | null
}

const collected = (value: MonthlyValue | undefined) =>
  value?.status === 'collected' ? value.value : null

export function coversWholeMonth(
  tenant: MonthlyTenantConsumption,
  information: MonthlyConsumptionInformation,
): boolean {
  return tenant.from === information.from && tenant.to === information.to
}

function monthBefore(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, number - 1 - offset, 1))
    .toISOString()
    .slice(0, 7)
}

export const historyKey = (tenancyId: string, unitId: string) =>
  `${tenancyId}|${unitId}`

/** Älteste Monate zuerst; Monate ohne Wert fehlen. */
export function consumptionHistory(
  data: AppDataFile,
  information: MonthlyConsumptionInformation,
): ReadonlyMap<string, readonly HistoryPoint[]> {
  const history = new Map<string, HistoryPoint[]>()
  for (let offset = HISTORY_MONTHS - 1; offset >= 0; offset -= 1) {
    const month = monthBefore(information.month, offset)
    const info =
      offset === 0
        ? information
        : calculateMonthlyConsumptionInformation(data, {
            propertyId: information.propertyId,
            month,
          })
    for (const tenant of info.tenants) {
      if (tenant.tenancyId === null || !coversWholeMonth(tenant, info)) continue
      const point = {
        month,
        heatingKwh: collected(tenant.heating.current),
        hotWaterKwh: collected(tenant.hotWater?.current.kwh),
      }
      if (point.heatingKwh === null && point.hotWaterKwh === null) continue
      const key = historyKey(tenant.tenancyId, tenant.unitId)
      history.set(key, [...(history.get(key) ?? []), point])
    }
  }
  return history
}
