import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AverageUserBenchmarkFields } from '../workflows/heating/AverageUserBenchmarkFields'
import {
  AVERAGE_USER_FIELD_NAMES,
  AVERAGE_USER_INVALID,
  readAverageUserBenchmarkForm,
} from './average-user-benchmark-form'

afterEach(cleanup)

const benchmark = {
  source: 'Fiktive Abrechnungen',
  category: '20 Wohnungen',
  referenceYearFrom: 2024,
  referenceYearTo: 2025,
  kwhPerSqmYear: 83.5,
}

function form(values: Partial<Record<keyof typeof benchmark, string>>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(values))
    data.set(AVERAGE_USER_FIELD_NAMES[key as keyof typeof benchmark], value)
  return data
}
const complete = {
  source: ' Fiktive Abrechnungen ',
  category: '20 Wohnungen',
  referenceYearFrom: '2024',
  referenceYearTo: '2025',
  kwhPerSqmYear: '83,5',
}

describe('Durchschnitt aus eigenen Messwerten', () => {
  it('liest vollständige Angaben und behandelt leere Felder als entfernt', () => {
    expect(readAverageUserBenchmarkForm(form(complete))).toEqual({
      ok: true,
      value: benchmark,
    })
    expect(readAverageUserBenchmarkForm(form({}))).toEqual({
      ok: true,
      value: null,
    })
  })

  it('lehnt unvollständige oder unplausible Angaben ab', () => {
    const invalid = { ok: false, error: AVERAGE_USER_INVALID }
    for (const patch of [
      { source: '' },
      { kwhPerSqmYear: 'viel' },
      { kwhPerSqmYear: '0' },
      { referenceYearFrom: '2026' },
    ])
      expect(
        readAverageUserBenchmarkForm(form({ ...complete, ...patch })),
      ).toEqual(invalid)
  })

  it('zeigt gespeicherte Werte und Fehler im Formular', () => {
    render(
      <AverageUserBenchmarkFields initial={benchmark} error="Fehlertext" />,
    )
    expect(screen.getByLabelText('Durchschnitt (kWh/m²·a)')).toHaveValue('83,5')
    expect(screen.getByLabelText('Bezugsjahre von')).toHaveValue('2024')
    expect(screen.getByRole('alert')).toHaveTextContent('Fehlertext')
  })
})
