import {
  CURRENT_SCHEMA_VERSION,
  appDataFileSchema,
  type ValidationIssue,
} from '@nebenkosten/schema'
import { calculateBilling, createCalculationInput } from '@nebenkosten/core'
import { issue, keyed } from './issues'
import { consumptionBenchmarkIssues } from './billing-information'
import {
  heatingComplianceIssues,
  heatingComplianceOutputIssues,
} from './heating-compliance'
import { collectStaticIssues } from './static-validation'
import {
  collectPlausibilityIssues,
  section9aAreaOnlyIssues,
} from './plausibility'
import { withEntityContext } from './entity-context'
import type { ValidationOptions, ValidationReport } from './types'
import { co2OpeningPriceIssues } from './co2-price'
import { meterReadingSeriesIssues } from './meter-reading-series'
import { ownershipChangeIssues } from './ownership-change'
import { energyBalanceIssues } from './energy-balance'
import {
  billingServiceDuplicateIssues,
  invoiceAmountIssues,
} from './billing-service-fee'
import { heatingCostNatureIssues } from './heating-cost-nature'

function report(
  id: string,
  rawIssues: ValidationIssue[],
  options: ValidationOptions,
): ValidationReport {
  const issues = rawIssues.map(keyed).sort((a, b) => a.key.localeCompare(b.key))
  const confirmed = new Set(options.confirmedWarningKeys ?? [])
  const unconfirmedWarningKeys = issues
    .filter(
      ({ severity, key }) => severity === 'warning' && !confirmed.has(key),
    )
    .map(({ key }) => key)
  const errorCount = issues.filter(
    ({ severity }) => severity === 'error',
  ).length
  const warningCount = issues.filter(
    ({ severity }) => severity === 'warning',
  ).length
  const infoCount = issues.length - errorCount - warningCount
  return {
    billingPeriodId: id,
    issues,
    errorCount,
    warningCount,
    infoCount,
    unconfirmedWarningKeys,
    canBecomeReady: errorCount === 0 && unconfirmedWarningKeys.length === 0,
  }
}

export function validateBillingPeriod(
  data: unknown,
  billingPeriodId: string,
  options: ValidationOptions = {},
): ValidationReport {
  const schemaVersion =
    data && typeof data === 'object'
      ? Reflect.get(data, 'schemaVersion')
      : undefined
  if (schemaVersion !== CURRENT_SCHEMA_VERSION)
    return report(
      billingPeriodId,
      [
        issue(
          'error',
          'schema.unsupported_version',
          'schema',
          'Nicht unterstützte Schema-Version',
        ),
      ],
      options,
    )
  const parsed = appDataFileSchema.safeParse(data)
  if (!parsed.success)
    return report(
      billingPeriodId,
      [
        issue(
          'error',
          'schema.unsupported_version',
          'schema',
          'Dateiformat ist ungültig',
          { detail: 'Die Datei entspricht nicht dem unterstützten Schema.' },
        ),
      ],
      options,
    )
  const period = parsed.data.billingData.billingPeriods.find(
    ({ id }) => id === billingPeriodId,
  )
  if (!period)
    return report(
      billingPeriodId,
      [
        issue(
          'error',
          'billing_period.not_found',
          'billing_period',
          'Abrechnungsperiode wurde nicht gefunden',
        ),
      ],
      options,
    )
  const issues = [
    ...collectStaticIssues(parsed.data, period),
    ...collectPlausibilityIssues(parsed.data, period),
  ]
  co2OpeningPriceIssues(parsed.data, period, (value) => issues.push(value))
  heatingComplianceIssues(parsed.data, period, (value) => issues.push(value))
  meterReadingSeriesIssues(parsed.data, period, (value) => issues.push(value))
  ownershipChangeIssues(parsed.data, period, (value) => issues.push(value))
  billingServiceDuplicateIssues(parsed.data, period, (value) =>
    issues.push(value),
  )
  invoiceAmountIssues(parsed.data, period, (value) => issues.push(value))
  heatingCostNatureIssues(parsed.data, period, (value) => issues.push(value))
  try {
    const input = createCalculationInput(parsed.data, billingPeriodId)
    const output = calculateBilling(input)
    if (Math.abs(output.totals.controlDifferenceCents) > 1)
      issues.push(
        issue(
          'error',
          'totals.control_difference',
          'totals',
          'Kontrolldifferenz ist größer als 1 Cent',
          { entity: { type: 'BillingPeriod', id: billingPeriodId } },
        ),
      )
    if (Math.abs(output.heating.unallocatedLandlordCents) > 1)
      issues.push(
        issue(
          'error',
          'heating.unallocated_share',
          'heating',
          'Heizkostenanteil ist nicht zugeordnet',
          { entity: { type: 'BillingPeriod', id: billingPeriodId } },
        ),
      )
    if (Math.abs(output.heating.operatingElectricity.uncoveredCents) > 1)
      issues.push(
        issue(
          'warning',
          'heating.operating_electricity_uncovered',
          'heating',
          'Betriebsstrom ist nicht vollständig gedeckt',
          {
            detail: `${(output.heating.operatingElectricity.uncoveredCents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} des vorgesehenen Betriebsstrom-Anteils sind durch keine Stromkostenart gedeckt.`,
            entity: { type: 'BillingPeriod', id: billingPeriodId },
          },
        ),
      )
    consumptionBenchmarkIssues(parsed.data, period, output, (value) =>
      issues.push(value),
    )
    section9aAreaOnlyIssues(output, (value) => issues.push(value))
    energyBalanceIssues(input, output, (value) => issues.push(value))
    heatingComplianceOutputIssues(output, (value) => issues.push(value))
    for (const circuit of output.heating.trace.circuits)
      if (Math.abs(circuit.reconciliation.roundingDifferenceCents) > 1)
        issues.push(
          issue(
            'error',
            'co2.reconciliation_failed',
            'co2',
            'Heiz-/CO₂-Abstimmung ist nicht ausgeglichen',
            {
              entity: {
                type: 'HeatingCircuit',
                id: circuit.heatingCircuitId ?? circuit.buildingId,
              },
            },
          ),
        )
    if (Math.abs(output.totals.unallocatedCents) > 1)
      issues.push(
        issue(
          'error',
          'totals.unallocated_costs',
          'totals',
          'Kosten sind nicht vollständig zugeordnet',
          { entity: { type: 'BillingPeriod', id: billingPeriodId } },
        ),
      )
  } catch {
    issues.push(
      issue(
        'error',
        'totals.calculation_missing',
        'totals',
        'Aktuelle Berechnung konnte nicht erstellt werden',
        { entity: { type: 'BillingPeriod', id: billingPeriodId } },
      ),
    )
  }
  return report(
    billingPeriodId,
    withEntityContext(parsed.data, issues),
    options,
  )
}

/**
 * Wendet bestätigte Warnungen auf einen Prüfbericht an, ohne die (teure)
 * Prüfung erneut auszuführen. Bestätigungen ändern nur
 * `unconfirmedWarningKeys` und `canBecomeReady`.
 */
export function withConfirmedWarnings(
  base: ValidationReport,
  confirmedWarningKeys: readonly string[] = [],
): ValidationReport {
  const confirmed = new Set(confirmedWarningKeys)
  const unconfirmedWarningKeys = base.issues
    .filter(
      ({ severity, key }) => severity === 'warning' && !confirmed.has(key),
    )
    .map(({ key }) => key)
  return {
    ...base,
    unconfirmedWarningKeys,
    canBecomeReady:
      base.errorCount === 0 && unconfirmedWarningKeys.length === 0,
  }
}

const reportCache = new WeakMap<object, Map<string, ValidationReport>>()

/**
 * Wie `validateBillingPeriod`, aber je Datenobjekt (Identität) und
 * Abrechnungsjahr nur einmal berechnet. Voraussetzung: Der Datenbestand
 * wird nicht in place verändert – die App erzeugt bei jeder Änderung ein
 * neues Objekt (`WorkspaceController.update`). Die Prüfung hängt nicht von
 * Uhrzeit oder Umgebung ab, daher ist das Ergebnis je Objekt stabil.
 */
export function validateBillingPeriodCached(
  data: unknown,
  billingPeriodId: string,
  options: ValidationOptions = {},
): ValidationReport {
  if (data === null || typeof data !== 'object')
    return validateBillingPeriod(data, billingPeriodId, options)
  let byPeriod = reportCache.get(data)
  if (!byPeriod) {
    byPeriod = new Map()
    reportCache.set(data, byPeriod)
  }
  let base = byPeriod.get(billingPeriodId)
  if (!base) {
    base = validateBillingPeriod(data, billingPeriodId)
    byPeriod.set(billingPeriodId, base)
  }
  return withConfirmedWarnings(base, options.confirmedWarningKeys)
}
