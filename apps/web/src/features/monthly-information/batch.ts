/**
 * Monatslauf der Verbrauchsinformation ohne Browser (ADR-0014, Schritt 6):
 * Zählerdatei übernehmen, je Mieter entscheiden (versandbereit,
 * zurückgestellt, kein Versandweg) und den Versand später protokollieren.
 * Reine Funktionen; Dateien und E-Mail-Versand liegen in `scripts/`.
 */
import {
  calculateMonthlyConsumptionInformation,
  remoteReadableUnitIds,
  type MonthlyConsumptionInformation,
  type MonthlyValue,
} from '@nebenkosten/core'
import {
  CsvImportError,
  METER_SERVICE_COLUMN_LABELS,
  parseMeterServiceRows,
  planMonthlyMeterReadings,
  readMeterServiceHeader,
  suggestMeterServiceColumns,
  type DecimalSeparator,
  type MeterServiceColumnKey,
  type MeterServiceColumns,
} from '@nebenkosten/import-export'
import { buildMonthlyInformationContent } from '@nebenkosten/pdf'
import type { AppDataFile } from '@nebenkosten/schema'
import {
  MonthlyInformationCommandError,
  importMonthlyMeterReadings,
} from './commands'
import {
  consumptionHistory,
  coversWholeMonth,
  historyKey,
} from './consumption-history'
import {
  monthlyDispatchRecipients,
  recordMonthlyDispatch,
} from './dispatch-commands'
import { monthlyInformationMailSubject } from './dispatch-mail'
import { buildDispatchRows, type DispatchRow } from './dispatch-rows'
import {
  monthlyInformationMailContent,
  type MonthlyInformationMailContent,
} from './mail-content'
import { VALUE_REASON_LABELS } from './format'

export interface ReadingsFileResult {
  readonly data: AppDataFile
  readonly imported: number
  readonly duplicates: number
  /** Nicht übernommene Zeilen mit Grund (ohne Zählerstände). */
  readonly problems: readonly string[]
}

/**
 * Übernimmt eine Zählerdatei. Fehlerhafte Zeilen bleiben draußen und werden
 * gemeldet; die betroffenen Mieter werden im Lauf mangels Zählerstand
 * zurückgestellt.
 */
export function applyReadingsFile(
  data: AppDataFile,
  input: {
    readonly propertyId: string
    readonly text: string
    readonly columns?: Partial<Record<MeterServiceColumnKey, string>>
    readonly decimalSeparator?: DecimalSeparator
    readonly createId: () => string
  },
): ReadingsFileResult {
  const suggested = {
    ...suggestMeterServiceColumns(readMeterServiceHeader(input.text)),
    ...input.columns,
  }
  const missing = (
    Object.keys(METER_SERVICE_COLUMN_LABELS) as MeterServiceColumnKey[]
  ).filter((key) => !suggested[key])
  if (missing.length > 0)
    throw new CsvImportError(
      `Spalten nicht eindeutig erkannt: ${missing
        .map((key) => METER_SERVICE_COLUMN_LABELS[key])
        .join(', ')}. Bitte mit --spalten zuordnen.`,
    )
  const parsed = parseMeterServiceRows(input.text, {
    ...(suggested as MeterServiceColumns),
    ...(input.decimalSeparator
      ? { decimalSeparator: input.decimalSeparator }
      : {}),
  })
  const plan = planMonthlyMeterReadings(data, {
    propertyId: input.propertyId,
    rows: parsed.rows,
    createId: input.createId,
  })
  const rejected = new Set(plan.problems.map(({ row }) => row))
  const problems = [
    ...parsed.issues.map(({ line, message }) => `Zeile ${line}: ${message}`),
    ...plan.problems.map(
      ({ row, detail }) => `Zeile ${parsed.rows[row - 1]!.line}: ${detail}`,
    ),
  ]
  const base = { problems, duplicates: plan.skippedDuplicates.length }
  if (plan.readings.length === 0) return { ...base, data, imported: 0 }
  const result = importMonthlyMeterReadings(data, {
    propertyId: input.propertyId,
    rows: parsed.rows.filter((_, index) => !rejected.has(index + 1)),
    createId: input.createId,
  })
  return {
    ...base,
    data: result.data,
    imported: result.plan.readings.length,
  }
}

export type MonthlyBatchStatus = 'email' | 'letter' | 'on_hold' | 'no_channel'

export interface MonthlyBatchEntry {
  readonly row: DispatchRow
  readonly status: MonthlyBatchStatus
  /** Gründe für „zurückgestellt“ bzw. „kein Versandweg“. */
  readonly reasons: readonly string[]
  /** Auffälligkeiten, die den Versand nicht verhindern. */
  readonly hints: readonly string[]
  readonly subject: string
  readonly mail: MonthlyInformationMailContent
}

export interface MonthlyBatch {
  readonly information: MonthlyConsumptionInformation
  readonly entries: readonly MonthlyBatchEntry[]
  /** Nutzungen ohne verknüpftes Mietverhältnis: kein Versand möglich. */
  readonly unlinkedUnits: readonly string[]
  readonly issues: readonly string[]
}

/** Ab diesem Vielfachen des Vormonats wird der Verbrauch als auffällig gemeldet. */
export const CONSUMPTION_JUMP_FACTOR = 3

export const PARTIAL_MONTH_REASON =
  'Ein- oder Auszug im Monat: keine Information für diesen Monat (Datenschutz)'

function valueProblem(label: string, value: MonthlyValue): string[] {
  return value.status === 'collected'
    ? []
    : [`${label}: ${VALUE_REASON_LABELS[value.reason]}`]
}

function consumptionHints({ tenant }: DispatchRow): string[] {
  const { current, previousMonth } = tenant.heating
  const hints: string[] = []
  if (current.status === 'collected') {
    if (current.value === 0) hints.push('Heizverbrauch 0 kWh, Zähler prüfen')
    if (
      previousMonth.status === 'collected' &&
      previousMonth.value > 0 &&
      current.value > previousMonth.value * CONSUMPTION_JUMP_FACTOR
    )
      hints.push(
        `Heizverbrauch mehr als das ${CONSUMPTION_JUMP_FACTOR}-Fache des Vormonats`,
      )
  }
  if (tenant.averageUser.status === 'unavailable')
    hints.push(
      'Vergleich mit dem Durchschnittsnutzer fehlt (§ 6a Abs. 2 Nr. 3 HeizKV)',
    )
  return hints
}

export function buildMonthlyBatch(
  data: AppDataFile,
  input: {
    readonly propertyId: string
    readonly month: string
    readonly generatedAt: Date
    /** E-Mails erhalten zusätzlich das PDF; dafür ist die Anschrift nötig. */
    readonly withPdf?: boolean
  },
): MonthlyBatch {
  const information = calculateMonthlyConsumptionInformation(data, input)
  const property = data.masterData.properties.find(
    ({ id }) => id === input.propertyId,
  )
  const senderName = data.masterData.ownerCompanies.find(
    ({ id }) => id === property?.ownerCompanyId,
  )?.name
  const history = consumptionHistory(data, information)
  const entries = buildDispatchRows(data, information, input.generatedAt).map(
    (row): MonthlyBatchEntry => {
      const { tenant, channel } = row
      const problems = [
        // Die Werte stehen in der E-Mail; nur das PDF braucht eine Anschrift.
        ...(row.error && (channel !== 'email' || input.withPdf)
          ? [row.error]
          : []),
        ...valueProblem('Heizung', tenant.heating.current),
        ...(tenant.hotWater
          ? valueProblem('Warmwasser', tenant.hotWater.current.m3)
          : []),
      ]
      // Die Monatswerte der Wohnung enthielten auch den Verbrauch anderer.
      const partialMonth = !coversWholeMonth(tenant, information)
      const status: MonthlyBatchStatus =
        channel === 'none' || partialMonth
          ? 'no_channel'
          : problems.length > 0
            ? 'on_hold'
            : channel
      return {
        row,
        status,
        reasons:
          status === 'no_channel'
            ? [
                ...(channel === 'none'
                  ? ['Keine Zustimmung zum E-Mail-Versand']
                  : []),
                ...(partialMonth ? [PARTIAL_MONTH_REASON] : []),
                ...problems,
              ]
            : problems,
        hints: consumptionHints(row),
        subject: monthlyInformationMailSubject(input.month, row.unitLabel),
        mail: monthlyInformationMailContent(
          buildMonthlyInformationContent({
            appData: data,
            information,
            tenant,
          }),
          {
            month: input.month,
            history: history.get(historyKey(row.tenancyId, tenant.unitId)),
            salutationName: row.name === 'Name nicht erfasst' ? null : row.name,
            senderName,
          },
        ),
      }
    },
  )
  const readable = remoteReadableUnitIds(data, input.propertyId, information.to)
  const labels = new Map(
    data.masterData.units.map(({ id, label }) => [id, label ?? id]),
  )
  const meterNumbers = new Map(
    data.masterData.meters.map(({ id, meterNumber }) => [id, meterNumber]),
  )
  return {
    information,
    entries,
    unlinkedUnits: information.tenants
      .filter(
        ({ tenancyId, unitId }) => tenancyId === null && readable.has(unitId),
      )
      .map(({ unitId }) => labels.get(unitId) ?? unitId),
    issues: information.issues.map(({ detail, unitId, meterId }) =>
      [
        unitId ? `${labels.get(unitId) ?? unitId}: ` : '',
        meterId ? `Zähler ${meterNumbers.get(meterId) ?? meterId}: ` : '',
        detail,
      ].join(''),
    ),
  }
}

/**
 * Schreibt das Versandprotokoll nach dem Lauf: versendet ist nur, was der
 * Versand bestätigt hat; alle übrigen Mieter stehen als nicht versendet.
 */
export function recordBatchDispatch(
  data: AppDataFile,
  input: {
    readonly propertyId: string
    readonly month: string
    readonly dispatchedOn: string
    readonly sentTenancyIds: readonly string[]
    readonly createId: () => string
  },
): AppDataFile {
  const recipients = monthlyDispatchRecipients(
    data,
    input.propertyId,
    input.month,
  )
  const sent = new Set(input.sentTenancyIds)
  for (const tenancyId of sent)
    if (
      !recipients.some(
        (recipient) =>
          recipient.tenancyId === tenancyId && recipient.channel === 'email',
      )
    )
      throw new MonthlyInformationCommandError(
        'Der Versandlauf enthält ein Mietverhältnis, das in diesem Monat kein E-Mail-Empfänger ist.',
      )
  return recordMonthlyDispatch(data, {
    propertyId: input.propertyId,
    month: input.month,
    dispatchedOn: input.dispatchedOn,
    createId: input.createId,
    exceptions: recipients
      .filter(
        ({ tenancyId, channel }) => channel !== 'none' && !sent.has(tenancyId),
      )
      .map(({ tenancyId }) => ({
        tenancyId,
        note: 'Im Versandlauf nicht versendet',
      })),
  })
}
