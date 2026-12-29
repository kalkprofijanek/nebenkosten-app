/**
 * Fernablesbarkeit je Gebäude (ADR-0014, E-46-1): Das Datum am Gebäude geht
 * dem Datum am Objekt vor, damit ein Einbau in Etappen abbildbar ist.
 */
import type { AppDataFile } from '@nebenkosten/schema'

/** Fernablesbar seit (ISO-Datum) oder `null`, wenn nicht erfasst. */
export function remoteReadingSince(
  data: AppDataFile,
  propertyId: string,
  buildingId: string | null | undefined,
): string | null {
  const { buildings, properties } = data.masterData
  return (
    buildings.find(
      (building) =>
        building.id === buildingId && building.propertyId === propertyId,
    )?.remoteReadingSince ??
    properties.find(({ id }) => id === propertyId)?.remoteReading?.since ??
    null
  )
}

/** Einheiten des Objekts, die spätestens am Stichtag fernablesbar sind. */
export function remoteReadableUnitIds(
  data: AppDataFile,
  propertyId: string,
  date: string,
): Set<string> {
  return new Set(
    data.masterData.units
      .filter((unit) => {
        if (unit.propertyId !== propertyId) return false
        const since = remoteReadingSince(data, propertyId, unit.buildingId)
        return since !== null && since <= date
      })
      .map(({ id }) => id),
  )
}

/** Für das Objekt oder eines seiner Gebäude ist ein Datum erfasst. */
export function hasRemoteReadingDate(
  data: AppDataFile,
  propertyId: string,
): boolean {
  return (
    remoteReadingSince(data, propertyId, null) !== null ||
    data.masterData.buildings.some(
      (building) =>
        building.propertyId === propertyId &&
        building.remoteReadingSince != null,
    )
  )
}
