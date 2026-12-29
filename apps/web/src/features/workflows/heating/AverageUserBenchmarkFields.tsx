import { useId } from 'react'
import type { AverageUserBenchmark } from '@nebenkosten/schema'
import { AVERAGE_USER_FIELD_NAMES } from '../../heating/average-user-benchmark-form'
import { WorkflowField } from '../form-support'

/**
 * Abschnitt „Durchschnitt aus eigenen Messwerten“ eines Heizkreises für die
 * Monatsinformation (§ 6a Abs. 2 Nr. 3 HeizKV, ADR-0014 E-46-6).
 */
export function AverageUserBenchmarkFields({
  initial,
  error,
}: {
  readonly initial?: AverageUserBenchmark | null
  readonly error?: string | null
}) {
  const id = useId()
  const names = AVERAGE_USER_FIELD_NAMES
  return (
    <fieldset
      className="split-fields benchmark-fields"
      aria-describedby={`${id}-hint`}
    >
      <legend>Durchschnitt aus eigenen Messwerten (Monatsinformation)</legend>
      <p id={`${id}-hint`} className="form-section__hint">
        Gemessene Heizwärme der Wohnungszähler früherer Jahre je m², ohne
        Warmwasser. Der Wert ersetzt in der Monatsinformation den Heizspiegel
        und eignet sich auch für Wärmepumpen und dezentrales Warmwasser.
        Möglichst viele Wohnungen einbeziehen: Laut Verordnungsbegründung
        (BR-Drs. 643/21) genügt ein Vergleich nur mit Nutzern desselben Gebäudes
        nicht.
      </p>
      <WorkflowField
        label="Herkunft der Messwerte"
        name={names.source}
        defaultValue={initial?.source ?? ''}
      />
      <WorkflowField
        label="Umfang (z. B. 55 Wohnungen)"
        name={names.category}
        defaultValue={initial?.category ?? ''}
      />
      <WorkflowField
        label="Bezugsjahre von"
        name={names.referenceYearFrom}
        defaultValue={initial?.referenceYearFrom ?? ''}
      />
      <WorkflowField
        label="Bezugsjahre bis"
        name={names.referenceYearTo}
        defaultValue={initial?.referenceYearTo ?? ''}
      />
      <WorkflowField
        label="Durchschnitt (kWh/m²·a)"
        name={names.kwhPerSqmYear}
        defaultValue={
          initial ? String(initial.kwhPerSqmYear).replace('.', ',') : ''
        }
      />
      {error ? (
        <small className="field-error" role="alert">
          {error}
        </small>
      ) : null}
    </fieldset>
  )
}
