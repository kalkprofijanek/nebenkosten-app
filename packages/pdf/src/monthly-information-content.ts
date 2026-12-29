/**
 * Inhalt der monatlichen Verbrauchsinformation (§ 6a Abs. 2 HeizKV,
 * ADR-0014) unabhängig von der Ausgabeform: PDF und E-Mail zeigen dieselben
 * Tabellen und Texte. Rein darstellend, rechnet nichts neu.
 */
import type { AppDataFile } from '@nebenkosten/schema'
import type {
  MonthlyConsumptionInformation,
  MonthlyInformationAssumption,
  MonthlyMeterTrace,
  MonthlyReadingRef,
  MonthlyTenantConsumption,
  MonthlyValue,
} from '@nebenkosten/core'
import { formatIsoDate, formatNumber, formatPercent } from './format'
import {
  AVERAGE_USER_APPROXIMATION,
  MONTHLY_INFORMATION_LEGAL_BASIS,
  MONTHLY_INFORMATION_NOT_A_BILL,
  MONTHLY_INFORMATION_PARTIAL_PERIOD,
  MONTHLY_INFORMATION_SHORT_LEGAL_NOTE,
  MONTHLY_INFORMATION_WEATHER_NOTE,
  averageUserShortNote,
  hotWaterShortNote,
  averageUnavailableText,
  averageUserExplanation,
  hotWaterConversionText,
  measuredAverageExplanation,
  monthlyInformationContactSentence,
  notCollectedText,
} from './monthly-information-texts'

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/u

/** Kontext für die Verbrauchsinformation eines Mieters in einem Monat. */
export interface MonthlyInformationStatementContext {
  readonly appData: AppDataFile
  readonly information: MonthlyConsumptionInformation
  /** Eine Zeile aus `information.tenants`. */
  readonly tenant: MonthlyTenantConsumption
  readonly generatedAt: Date
}

/** Tabelle mit Beschriftung links und Werten rechts. */
export interface MonthlyInformationTable {
  readonly head: readonly string[]
  readonly rows: readonly (readonly string[])[]
}

export interface MonthlyInformationContent {
  readonly title: string
  readonly period: string
  /** Nur bei Ein- oder Auszug im Monat. */
  readonly usagePeriod: string | null
  readonly intro: string
  /** Ergebnis in ein bis zwei Sätzen; ohne Monatswert `null`. */
  readonly summary: string | null
  readonly consumption: readonly MonthlyInformationTable[]
  readonly meters: MonthlyInformationTable | null
  readonly explanations: readonly string[]
  /** Kurzfassung der Erläuterungen für die E-Mail. */
  readonly shortNotes: readonly string[]
  readonly contactSentence: string | null
  readonly assumptions: readonly string[]
}

export interface CalendarMonth {
  readonly key: string
  readonly from: string
  readonly to: string
  readonly label: string
}

const monthFormatter = new Intl.DateTimeFormat('de-DE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export function parseMonth(key: string): { year: number; month: number } {
  const match = MONTH_PATTERN.exec(key)
  if (!match) throw new Error(`Ungültiger Monat "${key}" (erwartet JJJJ-MM).`)
  return { year: Number(match[1]), month: Number(match[2]) }
}

function calendarMonth(key: string, offset = 0): CalendarMonth {
  const parsed = parseMonth(key)
  const start = new Date(Date.UTC(parsed.year, parsed.month - 1 + offset, 1))
  const end = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  )
  return {
    key: start.toISOString().slice(0, 7),
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
    label: monthFormatter.format(start),
  }
}

export function range(from: string, to: string): string {
  return `${formatIsoDate(from)} bis ${formatIsoDate(to)}`
}

function kwh(value: number): string {
  return `${formatNumber(value, 0)} kWh`
}

function m3(value: number): string {
  return `${formatNumber(value, 2)} m³`
}

function plainNumber(value: number): string {
  return formatNumber(value, Number.isInteger(value) ? 0 : 2)
}

/** Wert mit Einheit; Teilzeiträume des Vergleichsmonats mit Zeitraum. */
function valueText(
  value: MonthlyValue,
  month: CalendarMonth,
  format: (value: number) => string,
): string {
  if (value.status === 'not_collected') return notCollectedText(value.reason)
  const partial = value.from !== month.from || value.to !== month.to
  return partial
    ? `${format(value.value)} (${range(value.from, value.to)})`
    : format(value.value)
}

interface Months {
  readonly current: CalendarMonth
  readonly previousMonth: CalendarMonth
  readonly previousYearMonth: CalendarMonth
}

const rowLabels = (months: Months) =>
  [
    ['current', `Ihr Verbrauch ${months.current.label}`],
    ['previousMonth', `Vormonat (${months.previousMonth.label})`],
    [
      'previousYearMonth',
      `Gleicher Monat im Vorjahr (${months.previousYearMonth.label})`,
    ],
  ] as const

/**
 * Unter dieser Menge sagt ein Prozentwert nichts aus (Sommermonate: aus
 * 2 kWh werden 6 kWh = „200 % mehr“).
 */
const MIN_COMPARISON_KWH = 10

/** „23 % weniger“; `null`, wenn kein sinnvoller Vergleich möglich ist. */
export function changeText(own: number, reference: number): string | null {
  if (reference < MIN_COMPARISON_KWH) return null
  const percent = Math.round(((own - reference) / reference) * 100)
  if (percent === 0) return 'gleich'
  return `${formatNumber(Math.abs(percent), 0)} % ${percent > 0 ? 'mehr' : 'weniger'}`
}

/** Abweichung zu einem Vergleichsmonat; nur zwischen vollen Monaten. */
function monthChange(
  current: MonthlyValue,
  reference: MonthlyValue,
  currentMonth: CalendarMonth,
  referenceMonth: CalendarMonth,
): string {
  const full = (value: MonthlyValue, month: CalendarMonth) =>
    value.status === 'collected' &&
    value.from === month.from &&
    value.to === month.to
      ? value.value
      : null
  const own = full(current, currentMonth)
  const other = full(reference, referenceMonth)
  return own === null || other === null ? '' : (changeText(own, other) ?? '')
}

const CHANGE_HEAD = 'Sie haben verbraucht'

function heatingTable(
  tenant: MonthlyTenantConsumption,
  months: Months,
): MonthlyInformationTable {
  const rows = rowLabels(months).map(([key, label]) => [
    label,
    valueText(tenant.heating[key], months[key], kwh),
    key === 'current'
      ? ''
      : monthChange(
          tenant.heating.current,
          tenant.heating[key],
          months.current,
          months[key],
        ),
  ])
  const average = tenant.averageUser
  if (average.status === 'compared' && average.includesHotWater)
    rows.push([
      'Ihr Verbrauch Heizung und Warmwasser (zum Vergleich)',
      average.ownKwh === null ? 'nicht erhoben' : kwh(average.ownKwh),
      '',
    ])
  rows.push([
    average.status === 'compared' && average.includesHotWater
      ? 'Durchschnittsnutzer (Heizung und Warmwasser)'
      : 'Durchschnittsnutzer',
    average.status === 'compared'
      ? kwh(average.value)
      : averageUnavailableText(average.reason),
    average.status === 'compared' && average.ownKwh !== null
      ? (changeText(average.ownKwh, average.value) ?? '')
      : '',
  ])
  return { head: ['Heizung', 'Verbrauch', CHANGE_HEAD], rows }
}

function hotWaterTable(
  tenant: MonthlyTenantConsumption,
  months: Months,
): MonthlyInformationTable[] {
  const hotWater = tenant.hotWater
  if (!hotWater) return []
  return [
    {
      head: ['Warmwasser', 'Menge', 'Energie', CHANGE_HEAD],
      rows: rowLabels(months).map(([key, label]) => [
        label,
        valueText(hotWater[key].m3, months[key], m3),
        valueText(hotWater[key].kwh, months[key], kwh),
        key === 'current'
          ? ''
          : monthChange(
              hotWater.current.kwh,
              hotWater[key].kwh,
              months.current,
              months[key],
            ),
      ]),
    },
  ]
}

function readingText(reading: MonthlyReadingRef | null, unit: string): string {
  return reading
    ? `${formatNumber(reading.value, unit === 'kWh' ? 0 : 2)} ${unit} (${formatIsoDate(reading.date)})`
    : 'fehlt'
}

/** Zählernummern und Stände zum Nachprüfen; bei Tausch beide Zähler. */
function meterTable(
  tenant: MonthlyTenantConsumption,
): MonthlyInformationTable | null {
  const rowsOf = (
    label: string,
    unit: string,
    meters: readonly MonthlyMeterTrace[],
  ) =>
    meters.map((meter) => [
      `${label} ${meter.meterNumber ?? 'ohne Nummer'}`,
      readingText(meter.startReading, unit),
      readingText(meter.endReading, unit),
    ])
  const rows = [
    ...rowsOf('Wärmezähler', 'kWh', tenant.heating.meters),
    ...rowsOf('Warmwasserzähler', 'm³', tenant.hotWater?.meters ?? []),
  ]
  return rows.length === 0
    ? null
    : { head: ['Zählerstände der Wohnung', 'Anfang', 'Ende'], rows }
}

function explanations(tenant: MonthlyTenantConsumption, month: CalendarMonth) {
  const lines: string[] = [MONTHLY_INFORMATION_LEGAL_BASIS]
  const average = tenant.averageUser
  if (average.status === 'compared') {
    const basis = {
      source: average.source,
      category: average.category,
      benchmark: plainNumber(average.benchmarkKwhPerSqmYear),
      area: plainNumber(average.areaSqm),
      areaLabel:
        average.areaBasis === 'heated_area' ? 'beheizte Fläche' : 'Wohnfläche',
      share: formatPercent(average.degreeDayPermille / 10),
    }
    lines.push(
      average.method === 'measured_average'
        ? measuredAverageExplanation({
            ...basis,
            years:
              average.referenceYearFrom === average.referenceYear
                ? `Jahr ${average.referenceYear}`
                : `Jahre ${average.referenceYearFrom} bis ${average.referenceYear}`,
          })
        : averageUserExplanation({
            ...basis,
            referenceYear: average.referenceYear,
          }),
    )
    if (average.approximation) lines.push(AVERAGE_USER_APPROXIMATION)
  }
  if (tenant.hotWater)
    lines.push(
      hotWaterConversionText(
        plainNumber(tenant.hotWater.temperatureC),
        tenant.hotWater.temperatureEstimated,
      ),
    )
  if (tenant.from !== month.from || tenant.to !== month.to)
    lines.push(MONTHLY_INFORMATION_PARTIAL_PERIOD)
  lines.push(MONTHLY_INFORMATION_NOT_A_BILL)
  return lines
}

/** Nur Annahmen, die die Werte dieses Mieters betreffen. */
function relevantAssumptions(
  assumptions: readonly MonthlyInformationAssumption[],
  tenant: MonthlyTenantConsumption,
): MonthlyInformationAssumption[] {
  const average = tenant.averageUser
  const method = average.status === 'compared' ? average.method : null
  return assumptions.filter(({ code }) => {
    if (code === 'E-46-3') return method === 'heizspiegel_medium_midpoint'
    if (code === 'E-46-6') return method === 'measured_average'
    return tenant.hotWater !== null
  })
}

export function findOrThrow<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message)
  return value
}

function summaryText(
  tenant: MonthlyTenantConsumption,
  month: CalendarMonth,
): string | null {
  const { current } = tenant.heating
  if (current.status !== 'collected') return null
  const hotWater = tenant.hotWater?.current.kwh
  const amounts = [
    `${kwh(current.value)} für Heizung`,
    ...(hotWater?.status === 'collected'
      ? [`${kwh(hotWater.value)} für Warmwasser`]
      : []),
  ]
  const used = `Sie haben im ${month.label} ${amounts.join(' und ')} verbraucht.`
  const average = tenant.averageUser
  const change =
    average.status === 'compared' && average.ownKwh !== null
      ? changeText(average.ownKwh, average.value)
      : null
  if (change === null || average.status !== 'compared') return used
  const subject =
    average.includesHotWater || amounts.length === 1
      ? 'Das ist'
      : 'Bei der Heizung ist das'
  return `${used} ${subject} ${change === 'gleich' ? 'so viel wie' : `${change} als`} der Durchschnitt.`
}

/** Das Nötigste zum Verständnis; die Langfassung steht im PDF. */
function shortNotes(tenant: MonthlyTenantConsumption): string[] {
  const average = tenant.averageUser
  return [
    MONTHLY_INFORMATION_WEATHER_NOTE,
    ...(average.status === 'compared'
      ? [
          averageUserShortNote({
            source: average.source,
            benchmark: plainNumber(average.benchmarkKwhPerSqmYear),
            area: plainNumber(average.areaSqm),
            years:
              average.referenceYearFrom === average.referenceYear
                ? String(average.referenceYear)
                : `${average.referenceYearFrom} bis ${average.referenceYear}`,
            includesHotWater: average.includesHotWater,
          }),
        ]
      : []),
    ...(tenant.hotWater
      ? [
          hotWaterShortNote(
            plainNumber(tenant.hotWater.temperatureC),
            tenant.hotWater.temperatureEstimated,
          ),
        ]
      : []),
    MONTHLY_INFORMATION_SHORT_LEGAL_NOTE,
  ]
}

/** Inhalt für einen Mieter; braucht keine Versandanschrift. */
export function buildMonthlyInformationContent(
  context: Omit<MonthlyInformationStatementContext, 'generatedAt'>,
): MonthlyInformationContent {
  const { appData, information, tenant } = context
  const { masterData } = appData
  const unit = findOrThrow(
    masterData.units.find(({ id }) => id === tenant.unitId),
    `Einheit "${tenant.unitId}" nicht gefunden.`,
  )
  const property = findOrThrow(
    masterData.properties.find(({ id }) => id === information.propertyId),
    `Objekt "${information.propertyId}" nicht gefunden.`,
  )
  const contact = masterData.ownerCompanies.find(
    ({ id }) => id === property.ownerCompanyId,
  )?.contact
  const months: Months = {
    current: calendarMonth(information.month),
    previousMonth: calendarMonth(information.month, -1),
    previousYearMonth: calendarMonth(information.month, -12),
  }
  const { current } = months
  const partial = tenant.from !== current.from || tenant.to !== current.to
  return {
    title: `Verbrauchsinformation ${current.label}`,
    period: `Nutzungseinheit ${unit.label ?? ''} — Zeitraum ${range(current.from, current.to)}`,
    usagePeriod: partial
      ? `Ihr Nutzungszeitraum: ${range(tenant.from, tenant.to)}`
      : null,
    intro: `mit dieser Information teilen wir Ihnen Ihren Verbrauch für ${tenant.hotWater ? 'Heizung und Warmwasser' : 'Heizung'} im ${current.label} mit.`,
    summary: summaryText(tenant, current),
    consumption: [
      heatingTable(tenant, months),
      ...hotWaterTable(tenant, months),
    ],
    meters: meterTable(tenant),
    explanations: explanations(tenant, current),
    shortNotes: shortNotes(tenant),
    contactSentence: monthlyInformationContactSentence(
      contact?.phone || contact?.mobile,
      contact?.email,
    ),
    assumptions: relevantAssumptions(information.assumptions, tenant).map(
      ({ detail }) => detail,
    ),
  }
}
