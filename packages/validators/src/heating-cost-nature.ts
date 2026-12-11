/**
 * Nicht umlagefähige Anlagenkosten in den Heizkosten (ADR-0016):
 * Miete, Leasing oder Finanzierung der Heizungsanlage (§ 7 Abs. 2 HeizKV),
 * Wärmelieferung ohne geprüfte Grundlage (§ 7 Abs. 4 HeizKV, § 556c BGB)
 * und Schlagworttreffer ohne Kennzeichen.
 */
import { isMeteringFeeCategory } from '@nebenkosten/core'
import type {
  AppDataFile,
  BillingPeriod,
  CostCategory,
  CostEntry,
  ValidationIssue,
} from '@nebenkosten/schema'
import { issue } from './issues'

type Add = (value: ValidationIssue) => void

/**
 * Schlagworte für Anlagenmiete und Wärmelieferung (E-55-2). „Miete“ zählt
 * nicht als Teil von „Mieter“; Entgelte der Verbrauchserfassung (z. B.
 * „Gerätemiete“) sind vorher ausgenommen.
 */
export const PLANT_RENTAL_PATTERN =
  /miete(?!r)|leasing|contracting|w(?:ä|ae)rmeliefer|finanzierung/iu

/**
 * Wird ein Anteil der Kostenart auf Mieter umgelegt? Nicht bei
 * `NICHT_UML`, ohne Betrag oder bei Umlagegrad 0 % (je Beleg, sonst je
 * Kostenart).
 */
function allocatedToTenants(
  category: CostCategory,
  entries: readonly CostEntry[],
): boolean {
  if (category.betrkvCategory === 'NICHT_UML') return false
  const categoryPercent = category.allocablePercent ?? 100
  const withAmount = entries.filter(({ amountCents }) => amountCents !== 0)
  if (withAmount.length > 0)
    return withAmount.some(
      (entry) => (entry.allocablePercent ?? categoryPercent) > 0,
    )
  if (entries.length > 0) return false
  return (category.totalAmountCents ?? 0) !== 0 && categoryPercent > 0
}

function hasRentalKeyword(
  category: CostCategory,
  entries: readonly CostEntry[],
): boolean {
  return [
    category.label,
    category.statementText ?? '',
    ...entries.map(({ description }) => description ?? ''),
  ].some((text) => PLANT_RENTAL_PATTERN.test(text))
}

const isMeteringFee = (category: CostCategory) =>
  category.meteringFeeKind != null || isMeteringFeeCategory(category)

export function heatingCostNatureIssues(
  data: AppDataFile,
  period: BillingPeriod,
  add: Add,
): void {
  for (const category of data.billingData.costCategories) {
    if (category.billingPeriodId !== period.id || category.kind !== 'heating')
      continue
    const entries = data.billingData.costEntries.filter(
      ({ costCategoryId }) => costCategoryId === category.id,
    )
    if (!allocatedToTenants(category, entries)) continue
    const entity = { type: 'CostCategory', id: category.id } as const
    const name = `„${category.label}“`
    if (category.heatingCostNature === 'plant_rental') {
      add(
        issue(
          'error',
          'heating.plant_rental_not_allocable',
          'heating',
          'Miete der Heizungsanlage wird auf Mieter umgelegt',
          {
            entity,
            detail: `Die Kostenart ${name} ist als Miete, Leasing oder Finanzierung der Heizungsanlage gekennzeichnet und wird auf Mieter umgelegt. Nach § 7 Abs. 2 HeizKV ist nur die Miete einer Ausstattung zur Verbrauchserfassung umlagefähig, nicht die Heizungsanlage selbst. „Umlagefähig in Prozent“ auf 0 setzen oder die Kennzeichnung prüfen.`,
          },
        ),
      )
    } else if (category.heatingCostNature === 'heat_supply_contract') {
      add(
        issue(
          'warning',
          'heating.heat_supply_contract_basis',
          'heating',
          'Wärmelieferung: vertragliche Grundlage prüfen',
          {
            entity,
            detail: `Die Kostenart ${name} ist als Wärmelieferung (Contracting) gekennzeichnet. Umlagefähig ist sie nur, wenn der Mietvertrag die Wärmelieferung vorsieht oder die Umstellung nach § 556c BGB erfolgt ist (§ 7 Abs. 4 HeizKV). Bitte für jedes Mietverhältnis prüfen und anschließend bestätigen.`,
          },
        ),
      )
    } else if (
      category.heatingCostNature == null &&
      !isMeteringFee(category) &&
      hasRentalKeyword(category, entries)
    ) {
      add(
        issue(
          'warning',
          'heating.rental_keyword_unclassified',
          'heating',
          'Heizungskosten mit Miete, Leasing oder Contracting',
          {
            entity,
            detail: `Bezeichnung, Abrechnungstext oder Beleg der Kostenart ${name} deuten auf Miete, Leasing, Finanzierung oder Wärmelieferung hin. Die Miete der Heizungsanlage ist nicht umlagefähig (§ 7 Abs. 2 HeizKV). Bitte unter „Art der Heizungskosten“ einordnen; Miete von Erfassungsgeräten als Entgelt der Verbrauchserfassung kennzeichnen.`,
          },
        ),
      )
    }
  }
}
