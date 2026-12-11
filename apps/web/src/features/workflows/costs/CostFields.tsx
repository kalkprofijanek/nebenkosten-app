import { useEffect, useRef, useState } from 'react'
import type { BankBooking, CostCategory, CostEntry } from '@nebenkosten/schema'
import { WorkflowField } from '../form-support'
import { editCostAmount, formatCostCents } from './cost-format'

export function CostCategoryFields({
  category,
  buildings,
}: {
  readonly category?: CostCategory
  readonly buildings: ReadonlyArray<{
    readonly id: string
    readonly name: string
  }>
}) {
  const currentBuildingId =
    category?.scope?.kind === 'building' ? category.scope.buildingId : ''
  const initialKind = category?.kind ?? 'operating'
  const [kind, setKind] = useState<CostCategory['kind']>(initialKind)
  const kindRef = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    // Nach „Kostenart anlegen“ setzt das Formular seine Felder zurück.
    const form = kindRef.current?.form
    if (!form) return
    const resetKind = () => setKind(initialKind)
    form.addEventListener('reset', resetKind)
    return () => form.removeEventListener('reset', resetKind)
  }, [initialKind])
  return (
    <>
      <WorkflowField
        label={category ? 'Kostenart bearbeiten' : 'Neue Kostenart'}
        name="label"
        required
        defaultValue={category?.label ?? ''}
      />
      <label>
        <span>Typ</span>
        <select
          ref={kindRef}
          name="kind"
          defaultValue={initialKind}
          onChange={(event) =>
            setKind(event.currentTarget.value as CostCategory['kind'])
          }
        >
          <option value="operating">Betriebskosten</option>
          <option value="water">Wasser</option>
          <option value="heating">Heizung</option>
        </select>
      </label>
      <label>
        <span>Umlageschlüssel</span>
        <select
          name="allocationKey"
          defaultValue={category?.allocationKey ?? 'usable_area'}
        >
          <option value="usable_area">Nutzfläche</option>
          <option value="heated_area">Beheizte Fläche</option>
          <option value="consumption_units">Verbrauchseinheiten</option>
          <option value="residential_units">Wohneinheiten</option>
          <option value="water_consumption">Wasserverbrauch (m³)</option>
          <option value="direct">Direkte Zuordnung</option>
        </select>
      </label>
      <label>
        <span>Geltungsbereich</span>
        <select
          name="scopeKind"
          defaultValue={
            category?.scope?.kind === 'building' ? 'building' : 'property'
          }
        >
          <option value="property">Gesamtes Objekt</option>
          <option value="building">Ein Gebäude</option>
        </select>
      </label>
      <label>
        <span>Gebäude im Geltungsbereich</span>
        <select name="buildingId" defaultValue={currentBuildingId}>
          <option value="">Kein einzelnes Gebäude</option>
          {buildings.map((building) => (
            <option key={building.id} value={building.id}>
              {building.name}
            </option>
          ))}
        </select>
      </label>
      <WorkflowField
        label="Text auf der Abrechnung"
        name="statementText"
        defaultValue={category?.statementText ?? ''}
      />
      <WorkflowField
        label="Umlagefähig in Prozent"
        name="allocablePercent"
        defaultValue={category?.allocablePercent ?? ''}
      />
      <WorkflowField
        label="Lohnanteil in Prozent"
        name="laborSharePercent"
        defaultValue={category?.laborSharePercent ?? ''}
      />
      {kind === 'water' ? (
        <WorkflowField
          label="Verbrauch laut Hauptwasserzähler in m³ (optional)"
          name="mainWaterMeterM3"
          defaultValue={formatDecimal(category?.mainWaterMeterM3)}
        />
      ) : null}
      {kind === 'heating' ? (
        <label>
          <span>
            Entgelt für Verbrauchserfassung und Abrechnung (§ 6a HeizKV)
          </span>
          <select
            name="meteringFee"
            defaultValue={meteringFeeChoice(category?.meteringFee)}
          >
            <option value="auto">automatisch erkennen</option>
            <option value="yes">ja</option>
            <option value="no">nein</option>
          </select>
        </label>
      ) : null}
      {kind === 'heating' ? (
        <label>
          <span>Art des Entgelts</span>
          <select
            name="meteringFeeKind"
            defaultValue={category?.meteringFeeKind ?? ''}
          >
            <option value="">nicht unterschieden</option>
            <option value="billing_service">
              Erstellung der Heiz-/Warmwasserkostenabrechnung
            </option>
            <option value="reading">Ablesung</option>
            <option value="device_rental">Gerätemiete</option>
            <option value="calibration">Eichung</option>
            <option value="other">Sonstiges Entgelt</option>
          </select>
        </label>
      ) : null}
      {kind === 'heating' ? (
        <label>
          <span>Art der Heizungskosten (§ 7 HeizKV)</span>
          <select
            name="heatingCostNature"
            defaultValue={category?.heatingCostNature ?? ''}
          >
            <option value="">nicht unterschieden</option>
            <option value="regular">
              gewöhnliche Betriebskosten (geprüft)
            </option>
            <option value="plant_rental">
              Miete, Leasing oder Finanzierung der Heizungsanlage (nicht
              umlagefähig)
            </option>
            <option value="heat_supply_contract">
              Wärmelieferung (Contracting)
            </option>
          </select>
        </label>
      ) : null}
    </>
  )
}

/** Auswahlwert für das Entgelt-Kennzeichen (ADR-0006). */
function meteringFeeChoice(
  value: boolean | null | undefined,
): 'auto' | 'yes' | 'no' {
  if (value === true) return 'yes'
  if (value === false) return 'no'
  return 'auto'
}

export function CostEntryFields({
  entry,
  categories,
  bookings,
}: {
  readonly entry?: CostEntry
  readonly categories: readonly CostCategory[]
  readonly bookings: readonly BankBooking[]
}) {
  const initialPaymentKind = entry?.bookingLink
    ? 'booking'
    : entry?.externalPayment?.confirmed
      ? 'external'
      : 'none'
  const [paymentKind, setPaymentKind] = useState(initialPaymentKind)
  return (
    <>
      <label>
        <span>Kostenart</span>
        <select
          name="costCategoryId"
          required
          defaultValue={entry?.costCategoryId ?? categories[0]?.id}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <WorkflowField
        label="Belegdatum"
        name="date"
        type="date"
        defaultValue={entry?.date ?? ''}
      />
      <WorkflowField
        label="Beschreibung"
        name="description"
        defaultValue={entry?.description ?? ''}
      />
      <WorkflowField
        label="Belegnummer oder Referenz"
        name="receiptReference"
        defaultValue={entry?.receiptReference ?? ''}
      />
      <WorkflowField
        label="Betrag in Euro"
        name="amount"
        required
        defaultValue={entry ? editCostAmount(entry.amountCents) : ''}
      />
      <WorkflowField
        label="Umlagefähig in Prozent"
        name="allocablePercent"
        defaultValue={entry?.allocablePercent ?? ''}
      />
      <label>
        <span>Betragsgrundlage</span>
        <select name="amountBasis" defaultValue={entry?.amountBasis ?? ''}>
          <option value="">Nicht angegeben</option>
          <option value="invoice">Rechnung</option>
          <option value="advance_payments">Gezahlte Abschläge</option>
          <option value="estimate">Schätzung</option>
        </select>
      </label>
      <label>
        <span>Herkunft</span>
        <select name="origin" defaultValue={entry?.origin ?? ''}>
          <option value="">Eigene</option>
          <option value="previous_owner">Vom Voreigentümer übernommen</option>
        </select>
      </label>
      <fieldset>
        <legend>Rechnungsangaben (optional)</legend>
        <WorkflowField
          label="Rechnungsnummer"
          name="invoiceNumber"
          defaultValue={entry?.invoice?.invoiceNumber ?? ''}
        />
        <WorkflowField
          label="Rechnungsdatum"
          name="invoiceDate"
          type="date"
          defaultValue={entry?.invoice?.invoiceDate ?? ''}
        />
        <WorkflowField
          label="Leistungszeitraum von"
          name="servicePeriodStart"
          type="date"
          defaultValue={entry?.invoice?.servicePeriodStart ?? ''}
        />
        <WorkflowField
          label="Leistungszeitraum bis"
          name="servicePeriodEnd"
          type="date"
          defaultValue={entry?.invoice?.servicePeriodEnd ?? ''}
        />
        <WorkflowField
          label="Netto in Euro"
          name="invoiceNet"
          defaultValue={
            entry?.invoice?.netCents == null
              ? ''
              : editCostAmount(entry.invoice.netCents)
          }
        />
        <WorkflowField
          label="Umsatzsteuer in Euro"
          name="invoiceVat"
          defaultValue={
            entry?.invoice?.vatCents == null
              ? ''
              : editCostAmount(entry.invoice.vatCents)
          }
        />
        <WorkflowField
          label="Umsatzsteuersatz in Prozent"
          name="invoiceVatRate"
          defaultValue={entry?.invoice?.vatRatePercent ?? ''}
        />
      </fieldset>
      <label>
        <span>Zahlungsnachweis</span>
        <select
          name="paymentKind"
          value={paymentKind}
          onChange={(event) => setPaymentKind(event.currentTarget.value)}
        >
          <option value="none">Noch nicht zugeordnet</option>
          <option value="booking">Mit Bankbuchung verknüpfen</option>
          <option value="external">Extern bezahlt</option>
        </select>
      </label>
      {paymentKind === 'booking' ? (
        <label>
          <span>Zugehörige Bankbuchung</span>
          <select
            name="bankBookingId"
            required
            defaultValue={entry?.bookingLink?.bankBookingId ?? ''}
          >
            <option value="">Bitte auswählen</option>
            {bookings.map((booking) => (
              <option key={booking.id} value={booking.id}>
                {booking.date ?? 'Ohne Datum'} ·{' '}
                {booking.counterparty ?? booking.purpose ?? 'Ohne Bezeichnung'}{' '}
                · {formatCostCents(booking.amountCents)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {paymentKind === 'external' ? (
        <WorkflowField
          label="Begründung der externen Zahlung"
          name="externalPaymentReason"
          required
          defaultValue={entry?.externalPayment?.reason ?? ''}
        />
      ) : null}
    </>
  )
}

/** Dezimalzahl mit Komma für das Eingabefeld; leer, wenn nicht erfasst. */
function formatDecimal(value: number | null | undefined): string {
  return value == null ? '' : String(value).replace('.', ',')
}
