import { describe, expect, it } from 'vitest'
import type { AppDataFile } from '@nebenkosten/schema'
import {
  LEGAL_RULES,
  LEGAL_RULES_AS_OF,
  legalRulesForPeriod,
  validateBillingPeriod,
} from '../src/index'
import { validData } from './fixture'

function periodData(year: number): AppDataFile {
  const data = validData()
  const period = data.billingData.billingPeriods[0]!
  period.year = year
  period.periodStart = `${year}-01-01`
  period.periodEnd = `${year}-12-31`
  return data
}

function issuesWithPrefix(data: AppDataFile) {
  return validateBillingPeriod(data, 'period-1').issues.filter(({ code }) =>
    code.startsWith('rules.'),
  )
}

describe('Regelverzeichnis', () => {
  it('führt jede Regel mit Norm, Zusammenfassung und Rechtsstand', () => {
    expect(LEGAL_RULES_AS_OF).toMatch(/^\d{4}-\d{2}-\d{2}$/u)
    const codes = LEGAL_RULES.map(({ code }) => code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const rule of LEGAL_RULES) {
      expect(rule.norm.length).toBeGreaterThan(0)
      expect(rule.summary.length).toBeGreaterThan(0)
    }
  })

  it('wählt Regeln nach ihrem Geltungszeitraum aus', () => {
    const codes = (from: string, to: string) =>
      legalRulesForPeriod(from, to).map(({ code }) => code)
    expect(codes('2024-01-01', '2024-12-31')).toContain('cable-tv-signal')
    expect(codes('2024-01-01', '2024-06-30')).not.toContain('cable-tv-signal')
    expect(codes('2026-01-01', '2026-12-31')).not.toContain('remote-reading')
    expect(codes('2027-01-01', '2027-12-31')).toContain('remote-reading')
    // § 6a Abs. 1 Nr. 2 HeizKV gilt seit 2022, nicht erst ab der Nachrüstfrist.
    expect(codes('2021-01-01', '2021-12-31')).not.toContain(
      'monthly-consumption-information',
    )
    expect(codes('2022-01-01', '2022-12-31')).toContain(
      'monthly-consumption-information',
    )
  })

  it('sperrt Kabel-TV-Kosten in Zeiträumen nach dem 30.06.2024', () => {
    const data = periodData(2025)
    data.billingData.costCategories[0]!.betrkvCategory = '§2 Nr. 15'
    const [issue] = issuesWithPrefix(data)
    expect(issue).toMatchObject({
      severity: 'error',
      code: 'rules.cable_tv_signal',
      area: 'costs',
      entity: { type: 'CostCategory', id: 'category-1' },
    })
    expect(issue!.detail).toContain('§ 2 Nr. 15 BetrKV')
    expect(issue!.detail).toContain('vollständig nach dem 30.06.2024')
    expect(validateBillingPeriod(data, 'period-1').canBecomeReady).toBe(false)
  })

  it('akzeptiert nach dem Stichtag nur einen Umlagegrad von 0 %', () => {
    const data = periodData(2025)
    data.billingData.costCategories[0]!.betrkvCategory = '§ 2 Nr. 15 b'
    data.billingData.costEntries[0]!.allocablePercent = 0
    expect(issuesWithPrefix(data)).toEqual([])
  })

  it('verlangt bei Zeiträumen über den Stichtag eine zeitanteilige Abgrenzung', () => {
    const data = periodData(2024)
    data.billingData.costCategories[0]!.betrkvCategory = '§2 Nr. 15'
    const [issue] = issuesWithPrefix(data)
    expect(issue).toMatchObject({
      severity: 'error',
      code: 'rules.cable_tv_signal',
    })
    // 01.01.–30.06.2024 = 182 von 366 Tagen.
    expect(issue!.detail).toContain('182 von 366 Tagen')
    expect(issue!.detail).toContain('zeitanteilige Abgrenzung')

    data.billingData.costEntries[0]!.allocablePercent = 49.73
    expect(issuesWithPrefix(data)).toEqual([])
    data.billingData.costEntries[0]!.allocablePercent = 60
    expect(issuesWithPrefix(data)).toHaveLength(1)
  })

  it('nutzt ohne Belege den Umlagegrad der Kostenart', () => {
    const data = periodData(2024)
    data.billingData.costCategories[0]!.betrkvCategory = '§2 Nr. 15'
    data.billingData.costEntries = []
    data.billingData.costCategories[0]!.allocablePercent = 40
    expect(issuesWithPrefix(data)).toEqual([])
  })

  it('lässt Kabel-TV vor dem Stichtag und nicht umlagefähig verbuchte Kosten in Ruhe', () => {
    const before = periodData(2023)
    before.billingData.costCategories[0]!.betrkvCategory = '§2 Nr. 15'
    expect(issuesWithPrefix(before)).toEqual([])

    const internal = periodData(2025)
    internal.billingData.costCategories[0]!.betrkvCategory = 'NICHT_UML'
    expect(issuesWithPrefix(internal)).toEqual([])
  })

  function withCircuit(year: number, hasCentralHotWater = false) {
    const data = periodData(year)
    data.billingData.heatingCircuits.push({
      id: 'circuit-1',
      billingPeriodId: 'period-1',
      heatingSystemId: 'system-1',
      buildingId: 'building-1',
      hasCentralHotWater,
    })
    return data
  }
  const codesOf = (data: AppDataFile) =>
    issuesWithPrefix(data).map(({ code }) => code)

  it('warnt ab 2027 bei nicht fernablesbaren Geräten (ADR-0014)', () => {
    const issue = issuesWithPrefix(withCircuit(2027)).find(
      ({ code }) => code === 'rules.remote_reading_missing',
    )
    expect(issue).toMatchObject({ severity: 'warning', area: 'heating' })
    expect(issue!.detail).toContain('3 %')
    expect(issue!.detail).toContain('§ 12 Abs. 1')

    // Vor 2027 keine Warnung, ohne Heizkreis ebenfalls nicht.
    expect(codesOf(withCircuit(2026))).not.toContain(
      'rules.remote_reading_missing',
    )
    expect(codesOf(periodData(2027))).not.toContain(
      'rules.remote_reading_missing',
    )
  })

  it('akzeptiert Fernablesbarkeit ab Periodenbeginn, warnt bei späterem Einbau', () => {
    const inTime = withCircuit(2027)
    inTime.masterData.properties[0]!.remoteReading = { since: '2026-11-15' }
    expect(codesOf(inTime)).not.toContain('rules.remote_reading_missing')

    const late = withCircuit(2027)
    late.masterData.properties[0]!.remoteReading = { since: '2027-03-01' }
    const issue = issuesWithPrefix(late).find(
      ({ code }) => code === 'rules.remote_reading_missing',
    )
    expect(issue!.detail).toContain('01.03.2027')
  })

  it('zeigt eine begründete Ausnahme statt der Warnung', () => {
    const data = withCircuit(2027)
    data.masterData.properties[0]!.remoteReading = {
      exemptionReason: 'Nachrüstung technisch unmöglich (Gutachten liegt vor)',
    }
    const issues = issuesWithPrefix(data)
    expect(issues.map(({ code }) => code)).not.toContain(
      'rules.remote_reading_missing',
    )
    const exemption = issues.find(
      ({ code }) => code === 'rules.remote_reading_exemption',
    )
    expect(exemption).toMatchObject({ severity: 'info' })
    expect(exemption!.detail).toContain('Gutachten liegt vor')
  })

  it('erinnert bei fernablesbaren Geräten an die Monatsinformation, auch vor 2027', () => {
    const data = withCircuit(2025, true)
    data.masterData.properties[0]!.remoteReading = { since: '2025-06-01' }
    const issue = issuesWithPrefix(data).find(
      ({ code }) => code === 'rules.monthly_information',
    )
    expect(issue).toMatchObject({ severity: 'info', area: 'heating' })
    expect(issue!.detail).toContain('01.06.2025')
    expect(issue!.detail).toContain('für Heizung und Warmwasser erforderlich')

    const heatingOnly = withCircuit(2025)
    heatingOnly.masterData.properties[0]!.remoteReading = {
      since: '2024-01-01',
    }
    const heatingIssue = issuesWithPrefix(heatingOnly).find(
      ({ code }) => code === 'rules.monthly_information',
    )
    expect(heatingIssue!.detail).toContain('01.01.2025')
    expect(heatingIssue!.detail).toContain('für Heizung erforderlich')

    // Einbau nach Periodenende oder ohne Fernablesung: kein Hinweis.
    const later = withCircuit(2025)
    later.masterData.properties[0]!.remoteReading = { since: '2026-02-01' }
    expect(codesOf(later)).not.toContain('rules.monthly_information')
    expect(codesOf(withCircuit(2025))).not.toContain(
      'rules.monthly_information',
    )
  })
})

describe('Versandprotokoll der Monatsinformation (E-46-2)', () => {
  function remoteData() {
    const data = periodData(2025)
    data.billingData.heatingCircuits.push({
      id: 'circuit-1',
      billingPeriodId: 'period-1',
      heatingSystemId: 'system-1',
      buildingId: 'building-1',
      hasCentralHotWater: false,
    })
    data.masterData.properties[0]!.remoteReading = { since: '2025-10-15' }
    return data
  }
  function dispatched(month: string) {
    return {
      id: `dispatch-${month}`,
      propertyId: 'property-1',
      month,
      dispatchedOn: '2026-01-05',
      entries: [],
    }
  }
  const missing = (data: AppDataFile) =>
    issuesWithPrefix(data).find(
      ({ code }) => code === 'rules.monthly_information_missing',
    )

  it('warnt für jeden Monat ab Fernablesbarkeit ohne Versandprotokoll', () => {
    const issue = missing(remoteData())
    expect(issue).toMatchObject({ severity: 'warning', area: 'heating' })
    // Oktober (ab 15.10.) bis Dezember 2025.
    expect(issue!.detail).toContain('10/2025, 11/2025, 12/2025')
    expect(issue!.detail).toContain('§ 12 Abs. 1')

    const partly = remoteData()
    partly.billingData.monthlyInformationDispatches = [
      dispatched('2025-10'),
      dispatched('2025-12'),
    ]
    expect(missing(partly)!.detail).toContain('11/2025')
    expect(missing(partly)!.detail).not.toContain('10/2025')
  })

  it('schweigt, wenn alle Monate protokolliert oder keine Geräte fernablesbar sind', () => {
    const complete = remoteData()
    complete.billingData.monthlyInformationDispatches = [
      dispatched('2025-10'),
      dispatched('2025-11'),
      dispatched('2025-12'),
    ]
    expect(missing(complete)).toBeUndefined()

    const other = remoteData()
    other.billingData.monthlyInformationDispatches = [
      { ...dispatched('2025-10'), propertyId: 'property-other' },
      dispatched('2025-11'),
      dispatched('2025-12'),
    ]
    expect(missing(other)!.detail).toContain('10/2025')

    const notRemote = remoteData()
    delete notRemote.masterData.properties[0]!.remoteReading
    expect(missing(notRemote)).toBeUndefined()
  })
})

describe('Fernablesbarkeit je Gebäude (E-46-1)', () => {
  function twoBuildings(first?: string, second?: string) {
    const data = periodData(2027)
    data.masterData.buildings = [first, second].map((since, index) => ({
      id: `building-${index + 1}`,
      propertyId: 'property-1',
      name: `Haus ${index + 1}`,
      mandateRefPrefixes: [],
      ...(since ? { remoteReadingSince: since } : {}),
    }))
    for (const index of [1, 2])
      data.billingData.heatingCircuits.push({
        id: `circuit-${index}`,
        billingPeriodId: 'period-1',
        heatingSystemId: 'system-1',
        buildingId: `building-${index}`,
        hasCentralHotWater: false,
      })
    return data
  }
  const find = (data: AppDataFile, code: string) =>
    issuesWithPrefix(data).find((entry) => entry.code === code)

  it('wartet mit der Nachrüstung auf das letzte Gebäude', () => {
    const done = twoBuildings('2026-11-01', '2026-12-01')
    expect(find(done, 'rules.remote_reading_missing')).toBeUndefined()
    const late = twoBuildings('2026-11-01', '2027-04-01')
    expect(find(late, 'rules.remote_reading_missing')!.detail).toContain(
      '01.04.2027',
    )
    const open = twoBuildings('2026-11-01')
    expect(find(open, 'rules.remote_reading_missing')!.detail).toContain(
      'Nicht für alle Gebäude',
    )
  })

  it('verlangt die Monatsinformation ab dem ersten Gebäude', () => {
    const detail = find(
      twoBuildings('2027-02-01', '2027-04-01'),
      'rules.monthly_information_missing',
    )!.detail
    expect(detail).toContain('02/2027')
    expect(detail).not.toContain('01/2027')
  })

  it('warnt, wenn Mieter mangels Zustimmung nichts erhalten', () => {
    const data = twoBuildings('2027-02-01', '2027-02-01')
    const code = 'rules.monthly_information_not_requested'
    const entry = (tenancyId: string, channel: 'email' | 'none') => ({
      tenancyId,
      channel,
      status: channel === 'none' ? ('not_sent' as const) : ('sent' as const),
    })
    const dispatch = {
      id: 'dispatch-1',
      propertyId: 'property-1',
      month: '2027-02',
      dispatchedOn: '2027-03-02',
      entries: [entry('t1', 'email')],
    }
    data.billingData.monthlyInformationDispatches = [dispatch]
    expect(find(data, code)).toBeUndefined()
    dispatch.entries.push(entry('t2', 'none'))
    expect(find(data, code)).toMatchObject({ severity: 'warning' })
    expect(find(data, code)!.detail).toContain('Ein Mietverhältnis hat')
    dispatch.entries.push(entry('t3', 'none'))
    expect(find(data, code)!.detail).toContain('2 Mietverhältnisse haben')
  })
})

describe('Prüfhinweis-Codes', () => {
  it('entsprechen dem Schema-Muster', async () => {
    const { validationIssueSchema } = await import('@nebenkosten/schema')
    const data = periodData(2027)
    data.billingData.costCategories[0]!.betrkvCategory = '§2 Nr. 15'
    data.billingData.heatingCircuits.push({
      id: 'circuit-1',
      billingPeriodId: 'period-1',
      heatingSystemId: 'system-1',
      buildingId: 'building-1',
      hasCentralHotWater: false,
    })
    const issues = issuesWithPrefix(data)
    expect(issues).toHaveLength(2)
    for (const issue of issues) {
      const persisted = Object.fromEntries(
        Object.entries(issue).filter(([field]) => field !== 'key'),
      )
      expect(validationIssueSchema.safeParse(persisted).success).toBe(true)
    }
  })
})
