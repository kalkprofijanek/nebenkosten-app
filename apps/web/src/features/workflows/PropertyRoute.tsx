import { Fragment, useState, type FormEvent } from 'react'
import { parseOptionalNumber } from '../../app/form-parsers'
import { TableToolbar } from '../../components/TableToolbar'
import {
  addBuilding,
  addUnit,
  createPropertyStructure,
  deleteProperty,
  updateBuilding,
  updateProperty,
  updateUnit,
} from '../master-data/commands'
import { WorkflowField } from './form-support'
import { formOptionalText, formText } from './form-values'
import type { WorkflowSubRouteProps } from './route-types'

function idFactory(values: readonly string[]) {
  let index = 0
  return () => values[index++] ?? crypto.randomUUID()
}

function number(form: FormData, name: string) {
  return parseOptionalNumber(formText(form, name)) ?? undefined
}

export function PropertyRoute({
  data,
  selection,
  onSelectionChange,
  onApply,
}: WorkflowSubRouteProps) {
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [propertySearch, setPropertySearch] = useState('')
  const [buildingSearch, setBuildingSearch] = useState('')
  const [unitSearch, setUnitSearch] = useState('')
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(
    null,
  )
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null)
  const properties = data.masterData.properties.filter(
    ({ ownerCompanyId }) => ownerCompanyId === selection.ownerCompanyId,
  )
  const property = properties.find(({ id }) => id === selection.propertyId)
  const buildings = data.masterData.buildings.filter(
    ({ propertyId }) => propertyId === property?.id,
  )
  const units = data.masterData.units.filter(
    ({ propertyId }) => propertyId === property?.id,
  )
  const normalizedPropertySearch = propertySearch
    .trim()
    .toLocaleLowerCase('de-DE')
  const filteredProperties = properties.filter((item) =>
    [
      item.internalNumber,
      item.externalNumber,
      item.address?.street,
      item.address?.postalCodeAndCity,
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('de-DE')
      .includes(normalizedPropertySearch),
  )
  const normalizedBuildingSearch = buildingSearch
    .trim()
    .toLocaleLowerCase('de-DE')
  const filteredBuildings = buildings.filter((item) =>
    [item.name, item.shortName, item.defaultEnergySourceType]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('de-DE')
      .includes(normalizedBuildingSearch),
  )
  const normalizedUnitSearch = unitSearch.trim().toLocaleLowerCase('de-DE')
  const filteredUnits = units.filter((item) => {
    const building = buildings.find(({ id }) => id === item.buildingId)
    return [item.label, item.location, building?.name]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('de-DE')
      .includes(normalizedUnitSearch)
  })

  function apply(transform: Parameters<typeof onApply>[0]) {
    setError(null)
    try {
      const accepted = onApply(transform)
      if (!accepted) setError('Die Änderung konnte nicht gespeichert werden.')
      return accepted
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Die Eingabe konnte nicht verarbeitet werden.',
      )
      return false
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const propertyId = crypto.randomUUID()
    const buildingId = crypto.randomUUID()
    const unitId = crypto.randomUUID()
    const usableAreaSqm = number(form, 'usableAreaSqm')
    if (usableAreaSqm === undefined) {
      setError('Bitte die Nutzfläche der ersten Einheit angeben.')
      return
    }
    if (
      apply((current) =>
        createPropertyStructure(
          current,
          {
            ownerCompanyId: selection.ownerCompanyId!,
            internalNumber: formOptionalText(form, 'internalNumber'),
            street: formOptionalText(form, 'street'),
            postalCodeAndCity: formOptionalText(form, 'postalCodeAndCity'),
            buildingName: formText(form, 'buildingName'),
            buildingShortName: formOptionalText(form, 'buildingShortName'),
            unitLabel: formText(form, 'unitLabel'),
            usableAreaSqm,
            heatedAreaSqm: number(form, 'heatedAreaSqm'),
          },
          { createId: idFactory([propertyId, buildingId, unitId]) },
        ),
      )
    ) {
      event.currentTarget.reset()
      onSelectionChange({ propertyId, billingPeriodId: null })
    }
  }

  function saveProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!property) return
    const form = new FormData(event.currentTarget)
    if (
      apply((current) =>
        updateProperty(current, property.id, {
          internalNumber: formOptionalText(form, 'internalNumber'),
          externalNumber: formOptionalText(form, 'externalNumber'),
          street: formOptionalText(form, 'street'),
          postalCodeAndCity: formOptionalText(form, 'postalCodeAndCity'),
          iban: formOptionalText(form, 'iban'),
          bic: formOptionalText(form, 'bic'),
          accountHolder: formOptionalText(form, 'accountHolder'),
          bankName: formOptionalText(form, 'bankName'),
          remoteReadingSince: formOptionalText(form, 'remoteReadingSince'),
          remoteReadingExemptionReason: formOptionalText(
            form,
            'remoteReadingExemptionReason',
          ),
          monthlyInformationRecipients: formOptionalText(
            form,
            'monthlyInformationRecipients',
          ),
        }),
      )
    )
      setEditing(false)
  }

  function createBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!property) return
    const form = new FormData(event.currentTarget)
    if (
      apply((current) =>
        addBuilding(current, {
          propertyId: property.id,
          name: formText(form, 'name'),
          shortName: formOptionalText(form, 'shortName'),
        }),
      )
    )
      event.currentTarget.reset()
  }

  function saveBuilding(event: FormEvent<HTMLFormElement>, buildingId: string) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (
      apply((current) =>
        updateBuilding(current, buildingId, {
          name: formText(form, 'name'),
          shortName: formOptionalText(form, 'shortName'),
          defaultEnergySourceType: formOptionalText(
            form,
            'defaultEnergySourceType',
          ),
          mandateRefPrefixes: formText(form, 'mandateRefPrefixes')
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          remoteReadingSince: formOptionalText(form, 'remoteReadingSince'),
        }),
      )
    )
      setEditingBuildingId(null)
  }

  function createUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!property) return
    const form = new FormData(event.currentTarget)
    if (
      apply((current) =>
        addUnit(current, {
          propertyId: property.id,
          buildingId: formOptionalText(form, 'buildingId'),
          label: formText(form, 'label'),
          location: formOptionalText(form, 'location'),
          usableAreaSqm: number(form, 'usableAreaSqm'),
          heatedAreaSqm: number(form, 'heatedAreaSqm'),
          roomCount: number(form, 'roomCount'),
        }),
      )
    )
      event.currentTarget.reset()
  }

  function saveUnit(event: FormEvent<HTMLFormElement>, unitId: string) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (
      apply((current) =>
        updateUnit(current, unitId, {
          buildingId: formOptionalText(form, 'buildingId') ?? null,
          label: formText(form, 'label'),
          location: formOptionalText(form, 'location'),
          usableAreaSqm: number(form, 'usableAreaSqm'),
          heatedAreaSqm: number(form, 'heatedAreaSqm'),
          roomCount: number(form, 'roomCount'),
        }),
      )
    )
      setEditingUnitId(null)
  }

  function confirmDelete() {
    if (!property) return
    if (apply((current) => deleteProperty(current, property.id))) {
      setEditing(false)
      setDeleteArmed(false)
      onSelectionChange({ propertyId: null, billingPeriodId: null })
    }
  }

  return (
    <>
      {error ? <p role="alert">{error}</p> : null}
      <form noValidate onSubmit={create}>
        <WorkflowField label="Interne Objektnummer" name="internalNumber" />
        <WorkflowField label="Straße" name="street" />
        <WorkflowField label="Postleitzahl und Ort" name="postalCodeAndCity" />
        <WorkflowField label="Gebäudename" name="buildingName" required />
        <WorkflowField label="Gebäudekürzel" name="buildingShortName" />
        <WorkflowField label="Erste Einheit" name="unitLabel" required />
        <WorkflowField label="Nutzfläche in m²" name="usableAreaSqm" required />
        <WorkflowField label="Beheizte Fläche in m²" name="heatedAreaSqm" />
        <button type="submit">Objekt anlegen</button>
      </form>
      <label>
        <span>Aktives Objekt</span>
        <select
          value={selection.propertyId ?? ''}
          onChange={(event) => {
            setEditing(false)
            setDeleteArmed(false)
            onSelectionChange({
              propertyId: event.target.value || null,
              billingPeriodId: null,
            })
          }}
        >
          <option value="">Bitte auswählen</option>
          {properties.map((item) => (
            <option key={item.id} value={item.id}>
              {item.internalNumber ??
                item.address?.street ??
                'Objekt ohne Bezeichnung'}
            </option>
          ))}
        </select>
      </label>
      <section className="data-panel" aria-labelledby="properties-title">
        <div className="data-panel__heading">
          <div>
            <p className="section-kicker">Bestandsübersicht</p>
            <h2 id="properties-title">Objekte</h2>
          </div>
          <span>Gebäude, Einheiten und Flächen auf einen Blick</span>
        </div>
        <TableToolbar
          searchLabel="Objekte durchsuchen"
          searchValue={propertySearch}
          searchPlaceholder="Nummer, Straße oder Ort"
          onSearchChange={setPropertySearch}
          resultCount={filteredProperties.length}
          resultLabel="Objekte"
          resultSingularLabel="Objekt"
        />
        {filteredProperties.length === 0 ? (
          <p className="table-empty-state">
            Kein Objekt für diese Suche gefunden.
          </p>
        ) : (
          <div className="data-table-wrap data-table-wrap--workspace">
            <table
              className="data-table data-table--workspace"
              aria-label="Objektübersicht"
            >
              <thead>
                <tr>
                  <th>Objekt</th>
                  <th>Anschrift</th>
                  <th>Gebäude</th>
                  <th>Einheiten</th>
                  <th>Nutzfläche</th>
                  <th>Aktion</th>
                </tr>
              </thead>
              <tbody>
                {filteredProperties.map((item) => {
                  const itemBuildings = data.masterData.buildings.filter(
                    ({ propertyId }) => propertyId === item.id,
                  )
                  const itemUnits = data.masterData.units.filter(
                    ({ propertyId }) => propertyId === item.id,
                  )
                  const totalArea = itemUnits.reduce(
                    (sum, unit) => sum + (unit.usableAreaSqm?.value ?? 0),
                    0,
                  )
                  const label =
                    item.internalNumber ??
                    item.address?.street ??
                    'Objekt ohne Bezeichnung'
                  const isActive = item.id === selection.propertyId
                  return (
                    <tr key={item.id} className="data-table__interactive-row">
                      <td>
                        <strong>{label}</strong>
                        <small>
                          {item.externalNumber ?? 'Keine externe Nr.'}
                        </small>
                      </td>
                      <td>
                        {item.address?.street ?? 'Nicht erfasst'}
                        <small>
                          {item.address?.postalCodeAndCity ?? 'Ort fehlt'}
                        </small>
                      </td>
                      <td>{itemBuildings.length}</td>
                      <td>{itemUnits.length}</td>
                      <td className="data-table__amount">
                        {totalArea.toLocaleString('de-DE')} m²
                      </td>
                      <td className="data-table__actions">
                        <button
                          type="button"
                          aria-label={`${label} auswählen`}
                          disabled={isActive}
                          onClick={() => {
                            setEditing(false)
                            setDeleteArmed(false)
                            setEditingBuildingId(null)
                            setEditingUnitId(null)
                            onSelectionChange({
                              propertyId: item.id,
                              billingPeriodId: null,
                            })
                          }}
                        >
                          {isActive ? 'Ausgewählt' : 'Auswählen'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!property ? null : (
        <>
          <section
            className="record-editor"
            aria-labelledby="property-editor-title"
          >
            <div className="record-editor__heading">
              <div>
                <p className="section-kicker">Aktives Objekt</p>
                <h2 id="property-editor-title">
                  {property.internalNumber ??
                    property.address?.street ??
                    'Objekt ohne Bezeichnung'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
              >
                {editing ? 'Bearbeitung schließen' : 'Objekt bearbeiten'}
              </button>
            </div>
            {editing ? (
              <form
                className="embedded-form"
                noValidate
                onSubmit={saveProperty}
              >
                <WorkflowField
                  label="Interne Objektnummer bearbeiten"
                  name="internalNumber"
                  defaultValue={property.internalNumber ?? ''}
                />
                <WorkflowField
                  label="Externe Objektnummer bearbeiten"
                  name="externalNumber"
                  defaultValue={property.externalNumber ?? ''}
                />
                <WorkflowField
                  label="Straße bearbeiten"
                  name="street"
                  defaultValue={property.address?.street ?? ''}
                />
                <WorkflowField
                  label="Postleitzahl und Ort bearbeiten"
                  name="postalCodeAndCity"
                  defaultValue={property.address?.postalCodeAndCity ?? ''}
                />
                <WorkflowField
                  label="Objekt-IBAN bearbeiten"
                  name="iban"
                  defaultValue={property.bankAccount?.iban ?? ''}
                />
                <WorkflowField
                  label="Objekt-BIC bearbeiten"
                  name="bic"
                  defaultValue={property.bankAccount?.bic ?? ''}
                />
                <WorkflowField
                  label="Objekt-Kontoinhaber bearbeiten"
                  name="accountHolder"
                  defaultValue={property.bankAccount?.accountHolder ?? ''}
                />
                <WorkflowField
                  label="Objekt-Bankname bearbeiten"
                  name="bankName"
                  defaultValue={property.bankAccount?.bankName ?? ''}
                />
                <label>
                  <span>Erfassungsgeräte fernablesbar seit</span>
                  <input
                    name="remoteReadingSince"
                    type="date"
                    defaultValue={property.remoteReading?.since ?? ''}
                    aria-describedby="property-remote-reading-since-hint"
                  />
                </label>
                <p
                  id="property-remote-reading-since-hint"
                  className="form-section__hint"
                >
                  Datum, ab dem alle Wärme- und Warmwasserzähler bzw.
                  Heizkostenverteiler per Funk ablesbar sind (§ 5 HeizKV). Ab
                  diesem Datum sind monatliche Verbrauchsinformationen nötig.
                  Bei Einbau in Etappen das Datum je Gebäude eintragen.
                </p>
                <label>
                  <span>Monatsinformation erhalten</span>
                  <select
                    name="monthlyInformationRecipients"
                    defaultValue={
                      property.monthlyInformationRecipients ?? 'all'
                    }
                    aria-describedby="property-monthly-recipients-hint"
                  >
                    <option value="all">
                      alle Mieter (ohne E-Mail-Zustimmung per Brief)
                    </option>
                    <option value="email_on_request">
                      nur Mieter mit E-Mail-Zustimmung
                    </option>
                  </select>
                </label>
                <p
                  id="property-monthly-recipients-hint"
                  className="form-section__hint"
                >
                  Die Informationspflicht (§ 6a HeizKV) hängt nicht von einer
                  Zustimmung ab. Wer keine Information erhält, darf seine
                  Heizkosten um 3 % kürzen (§ 12 Abs. 1 HeizKV).
                </p>
                <label>
                  <span>Ausnahme von der Fernablesbarkeit (Begründung)</span>
                  <input
                    name="remoteReadingExemptionReason"
                    type="text"
                    defaultValue={property.remoteReading?.exemptionReason ?? ''}
                    aria-describedby="property-remote-reading-exemption-hint"
                  />
                </label>
                <p
                  id="property-remote-reading-exemption-hint"
                  className="form-section__hint"
                >
                  Nur bei technischer Unmöglichkeit oder unbilliger Härte (§ 5
                  Abs. 3 Satz 2 HeizKV); muss belegbar sein.
                </p>
                <button type="submit">Objektdaten speichern</button>
              </form>
            ) : null}
            <div className="danger-zone">
              {deleteArmed ? (
                <>
                  <p>
                    Objekte mit Abrechnungsjahren oder abhängigen Stammdaten
                    können nicht gelöscht werden.
                  </p>
                  <button type="button" onClick={confirmDelete}>
                    Löschen bestätigen
                  </button>
                  <button type="button" onClick={() => setDeleteArmed(false)}>
                    Abbrechen
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setDeleteArmed(true)}>
                  Objekt löschen
                </button>
              )}
            </div>
          </section>

          <section className="record-editor" aria-labelledby="buildings-title">
            <h2 id="buildings-title">Gebäude</h2>
            <form
              className="embedded-form"
              noValidate
              onSubmit={createBuilding}
            >
              <WorkflowField label="Neuer Gebäudename" name="name" required />
              <WorkflowField label="Neues Gebäudekürzel" name="shortName" />
              <button type="submit">Gebäude hinzufügen</button>
            </form>
            <TableToolbar
              searchLabel="Gebäude durchsuchen"
              searchValue={buildingSearch}
              searchPlaceholder="Name, Kürzel oder Energieträger"
              onSearchChange={setBuildingSearch}
              resultCount={filteredBuildings.length}
              resultLabel="Gebäude"
            />
            {filteredBuildings.length === 0 ? (
              <p className="table-empty-state">
                Kein Gebäude für diese Suche gefunden.
              </p>
            ) : (
              <div className="data-table-wrap data-table-wrap--workspace">
                <table
                  className="data-table data-table--workspace"
                  aria-label="Gebäudeübersicht"
                >
                  <thead>
                    <tr>
                      <th>Gebäude</th>
                      <th>Kürzel</th>
                      <th>Einheiten</th>
                      <th>Energieträger</th>
                      <th>Mandatspräfixe</th>
                      <th>Aktion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBuildings.map((building) => {
                      const unitCount = units.filter(
                        ({ buildingId }) => buildingId === building.id,
                      ).length
                      const isEditing = editingBuildingId === building.id
                      return (
                        <Fragment key={building.id}>
                          <tr className="data-table__interactive-row">
                            <td>
                              <strong>{building.name}</strong>
                            </td>
                            <td>{building.shortName ?? '—'}</td>
                            <td>{unitCount}</td>
                            <td>
                              {building.defaultEnergySourceType ?? 'Offen'}
                            </td>
                            <td>
                              {building.mandateRefPrefixes.join(', ') || '—'}
                            </td>
                            <td className="data-table__actions">
                              <button
                                type="button"
                                aria-label={`Gebäude ${building.name} bearbeiten`}
                                onClick={() => {
                                  setEditingUnitId(null)
                                  setEditingBuildingId(
                                    isEditing ? null : building.id,
                                  )
                                }}
                              >
                                {isEditing ? 'Schließen' : 'Bearbeiten'}
                              </button>
                            </td>
                          </tr>
                          {isEditing ? (
                            <tr className="data-table__detail-row">
                              <td colSpan={6}>
                                <form
                                  className="embedded-form record-editor--embedded"
                                  noValidate
                                  onKeyDown={(event) => {
                                    if (event.key === 'Escape') {
                                      event.preventDefault()
                                      setEditingBuildingId(null)
                                    }
                                  }}
                                  onSubmit={(event) =>
                                    saveBuilding(event, building.id)
                                  }
                                >
                                  <WorkflowField
                                    label="Gebäudename bearbeiten"
                                    name="name"
                                    required
                                    defaultValue={building.name}
                                  />
                                  <WorkflowField
                                    label="Gebäudekürzel bearbeiten"
                                    name="shortName"
                                    defaultValue={building.shortName ?? ''}
                                  />
                                  <WorkflowField
                                    label="Standardenergieträger bearbeiten"
                                    name="defaultEnergySourceType"
                                    defaultValue={
                                      building.defaultEnergySourceType ?? ''
                                    }
                                  />
                                  <WorkflowField
                                    label="Mandatsreferenz-Präfixe bearbeiten"
                                    name="mandateRefPrefixes"
                                    defaultValue={building.mandateRefPrefixes.join(
                                      ', ',
                                    )}
                                  />
                                  <WorkflowField
                                    label="Gebäude fernablesbar seit"
                                    name="remoteReadingSince"
                                    type="date"
                                    defaultValue={
                                      building.remoteReadingSince ?? ''
                                    }
                                  />
                                  <button type="submit">
                                    Gebäude speichern
                                  </button>
                                </form>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="record-editor" aria-labelledby="units-title">
            <h2 id="units-title">Einheiten</h2>
            <form className="embedded-form" noValidate onSubmit={createUnit}>
              <label>
                <span>Gebäude der neuen Einheit</span>
                <select name="buildingId">
                  <option value="">Ohne Gebäude</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.name}
                    </option>
                  ))}
                </select>
              </label>
              <WorkflowField
                label="Neue Einheitenbezeichnung"
                name="label"
                required
              />
              <WorkflowField label="Neue Lage" name="location" />
              <WorkflowField
                label="Neue Nutzfläche in m²"
                name="usableAreaSqm"
              />
              <WorkflowField
                label="Neue beheizte Fläche in m²"
                name="heatedAreaSqm"
              />
              <WorkflowField
                label="Neue Raumanzahl"
                name="roomCount"
                type="number"
              />
              <button type="submit">Einheit hinzufügen</button>
            </form>
            <TableToolbar
              searchLabel="Einheiten durchsuchen"
              searchValue={unitSearch}
              searchPlaceholder="Bezeichnung, Lage oder Gebäude"
              onSearchChange={setUnitSearch}
              resultCount={filteredUnits.length}
              resultLabel="Einheiten"
              resultSingularLabel="Einheit"
            />
            {filteredUnits.length === 0 ? (
              <p className="table-empty-state">
                Keine Einheit für diese Suche gefunden.
              </p>
            ) : (
              <div className="data-table-wrap data-table-wrap--workspace">
                <table
                  className="data-table data-table--workspace"
                  aria-label="Einheitenübersicht"
                >
                  <thead>
                    <tr>
                      <th>Einheit</th>
                      <th>Gebäude</th>
                      <th>Lage</th>
                      <th>Nutzfläche</th>
                      <th>Beheizte Fläche</th>
                      <th>Räume</th>
                      <th>Aktion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUnits.map((unit) => {
                      const building = buildings.find(
                        ({ id }) => id === unit.buildingId,
                      )
                      const isEditing = editingUnitId === unit.id
                      const unitLabel = unit.label ?? 'Einheit ohne Bezeichnung'
                      return (
                        <Fragment key={unit.id}>
                          <tr className="data-table__interactive-row">
                            <td>
                              <strong>{unitLabel}</strong>
                            </td>
                            <td>{building?.name ?? 'Ohne Gebäude'}</td>
                            <td>{unit.location ?? '—'}</td>
                            <td className="data-table__amount">
                              {unit.usableAreaSqm?.value === undefined
                                ? '—'
                                : `${unit.usableAreaSqm.value.toLocaleString('de-DE')} m²`}
                            </td>
                            <td className="data-table__amount">
                              {unit.heatedAreaSqm?.value === undefined
                                ? '—'
                                : `${unit.heatedAreaSqm.value.toLocaleString('de-DE')} m²`}
                            </td>
                            <td>{unit.roomCount ?? '—'}</td>
                            <td className="data-table__actions">
                              <button
                                type="button"
                                aria-label={`Einheit ${unitLabel} bearbeiten`}
                                onClick={() => {
                                  setEditingBuildingId(null)
                                  setEditingUnitId(isEditing ? null : unit.id)
                                }}
                              >
                                {isEditing ? 'Schließen' : 'Bearbeiten'}
                              </button>
                            </td>
                          </tr>
                          {isEditing ? (
                            <tr className="data-table__detail-row">
                              <td colSpan={7}>
                                <form
                                  className="embedded-form record-editor--embedded"
                                  noValidate
                                  onKeyDown={(event) => {
                                    if (event.key === 'Escape') {
                                      event.preventDefault()
                                      setEditingUnitId(null)
                                    }
                                  }}
                                  onSubmit={(event) => saveUnit(event, unit.id)}
                                >
                                  <label>
                                    <span>Gebäudezuordnung bearbeiten</span>
                                    <select
                                      name="buildingId"
                                      defaultValue={unit.buildingId ?? ''}
                                    >
                                      <option value="">Ohne Gebäude</option>
                                      {buildings.map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.name}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <WorkflowField
                                    label="Einheitenbezeichnung bearbeiten"
                                    name="label"
                                    required
                                    defaultValue={unit.label ?? ''}
                                  />
                                  <WorkflowField
                                    label="Lage bearbeiten"
                                    name="location"
                                    defaultValue={unit.location ?? ''}
                                  />
                                  <WorkflowField
                                    label="Nutzfläche bearbeiten"
                                    name="usableAreaSqm"
                                    defaultValue={
                                      unit.usableAreaSqm?.value ?? ''
                                    }
                                  />
                                  <WorkflowField
                                    label="Beheizte Fläche bearbeiten"
                                    name="heatedAreaSqm"
                                    defaultValue={
                                      unit.heatedAreaSqm?.value ?? ''
                                    }
                                  />
                                  <WorkflowField
                                    label="Raumanzahl bearbeiten"
                                    name="roomCount"
                                    type="number"
                                    defaultValue={unit.roomCount ?? ''}
                                  />
                                  <button type="submit">
                                    Einheit speichern
                                  </button>
                                </form>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  )
}
