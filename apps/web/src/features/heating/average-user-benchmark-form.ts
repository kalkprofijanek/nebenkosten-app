import {
  averageUserBenchmarkSchema,
  type AverageUserBenchmark,
} from '@nebenkosten/schema'
import { parseOptionalNumber } from '../../app/form-parsers'

/** Formularfelder „Durchschnitt aus eigenen Messwerten“ (ADR-0014). */
export const AVERAGE_USER_FIELD_NAMES = {
  source: 'averageUserSource',
  category: 'averageUserCategory',
  referenceYearFrom: 'averageUserYearFrom',
  referenceYearTo: 'averageUserYearTo',
  kwhPerSqmYear: 'averageUserKwhPerSqm',
} as const

export const AVERAGE_USER_INVALID =
  'Durchschnitt aus eigenen Messwerten: Bitte Herkunft, Umfang, beide Bezugsjahre (1990–2100, aufsteigend) und einen positiven Wert in kWh/m²·a angeben oder alle Felder leer lassen.'

export type AverageUserBenchmarkFormResult =
  | { readonly ok: true; readonly value: AverageUserBenchmark | null }
  | { readonly ok: false; readonly error: string }

/** Alle Felder leer = kein eigener Durchschnitt (`null`). */
export function readAverageUserBenchmarkForm(
  form: FormData,
): AverageUserBenchmarkFormResult {
  const text = (name: string) => String(form.get(name) ?? '').trim()
  const names = AVERAGE_USER_FIELD_NAMES
  if (Object.values(names).every((name) => text(name) === ''))
    return { ok: true, value: null }
  try {
    const result = averageUserBenchmarkSchema.safeParse({
      source: text(names.source),
      category: text(names.category),
      referenceYearFrom: parseOptionalNumber(text(names.referenceYearFrom)),
      referenceYearTo: parseOptionalNumber(text(names.referenceYearTo)),
      kwhPerSqmYear: parseOptionalNumber(text(names.kwhPerSqmYear)),
    })
    if (result.success) return { ok: true, value: result.data }
  } catch {
    // Keine Zahl: gleiche Meldung wie bei unvollständigen Angaben.
  }
  return { ok: false, error: AVERAGE_USER_INVALID }
}
