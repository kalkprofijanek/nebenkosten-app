import { useState, type FormEvent } from 'react'
import { parseOptionalNumber } from '../../../app/form-parsers'
import {
  addEnergySource,
  addHeatingCircuit,
  addHeatingSystem,
  deleteEnergySource,
  deleteHeatingCircuit,
  deleteHeatingSystem,
  updateEnergySource,
  updateHeatingCircuit,
  updateHeatingSystem,
} from '../../heating/heating-commands'
import {
  readConsumptionBenchmarkForm,
  type ConsumptionBenchmarkErrors,
} from '../../heating/consumption-benchmark-form'
import { readAverageUserBenchmarkForm } from '../../heating/average-user-benchmark-form'
import { AverageUserBenchmarkFields } from './AverageUserBenchmarkFields'
import { ConsumptionBenchmarkFields } from './ConsumptionBenchmarkFields'
import {
  SEASONAL_PERFORMANCE_FACTOR_FIELD_NAMES,
  isElectricityOrHeatPump,
  readHotWaterForm,
  type HotWaterErrors,
} from '../../heating/hot-water-form'
import { HotWaterFields } from '../../heating/HotWaterFields'
import { SeasonalPerformanceFactorFields } from '../../heating/SeasonalPerformanceFactorFields'
import { WorkflowField } from '../form-support'
import { formOptionalText, formText } from '../form-values'
import type { WorkflowSubRouteProps } from '../route-types'
import type { WorkflowApply } from '../HeatingRoute'

function optionalNumber(form: FormData, name: string) {
  return parseOptionalNumber(formText(form, name)) ?? null
}

/** Jahresarbeitszahl mit Schätzkennzeichen und Grundlage (ADR-0010). */
function seasonalPerformanceFactorInput(form: FormData) {
  const names = SEASONAL_PERFORMANCE_FACTOR_FIELD_NAMES
  return {
    seasonalPerformanceFactor: optionalNumber(form, names.value),
    seasonalPerformanceFactorEstimated: form.has(names.estimated) ? true : null,
    seasonalPerformanceFactorReason:
      formOptionalText(form, names.reason) ?? null,
  }
}

export function HeatingSetupPanel({
  data,
  selection,
  apply,
}: WorkflowSubRouteProps & { readonly apply: WorkflowApply }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [createFormKey, setCreateFormKey] = useState(0)
  const [createBenchmarkErrors, setCreateBenchmarkErrors] =
    useState<ConsumptionBenchmarkErrors>({})
  const [editBenchmarkErrors, setEditBenchmarkErrors] =
    useState<ConsumptionBenchmarkErrors>({})
  const [createHotWaterErrors, setCreateHotWaterErrors] =
    useState<HotWaterErrors>({})
  const [editHotWaterErrors, setEditHotWaterErrors] = useState<HotWaterErrors>(
    {},
  )
  const period = data.billingData.billingPeriods.find(
    ({ id }) => id === selection.billingPeriodId,
  )!
  const buildings = data.masterData.buildings.filter(
    ({ propertyId }) => propertyId === period.propertyId,
  )
  const systems = data.masterData.heatingSystems.filter(
    ({ propertyId }) => propertyId === period.propertyId,
  )
  const circuits = data.billingData.heatingCircuits.filter(
    ({ billingPeriodId }) => billingPeriodId === period.id,
  )
  const previousPeriod = data.billingData.billingPeriods.find(
    ({ propertyId, year }) =>
      propertyId === period.propertyId && year === period.year - 1,
  )

  /** Vergleichswerte des Vorjahres-Heizkreises desselben Gebäudes. */
  function previousBenchmark(buildingId: string) {
    if (!previousPeriod) return null
    return (
      data.billingData.heatingCircuits.find(
        (candidate) =>
          candidate.billingPeriodId === previousPeriod.id &&
          candidate.buildingId === buildingId,
      )?.consumptionBenchmark ?? null
    )
  }

  const [averageErrors, setAverageErrors] = useState<{
    readonly create?: string
    readonly edit?: string
  }>({})

  function toggleEditing(circuitId: string) {
    setAverageErrors({})
    setEditBenchmarkErrors({})
    setEditHotWaterErrors({})
    setEditingId(editingId === circuitId ? null : circuitId)
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const benchmark = readConsumptionBenchmarkForm(form)
    setCreateBenchmarkErrors(benchmark.ok ? {} : benchmark.errors)
    const hotWater = readHotWaterForm(form, form.has('hasCentralHotWater'))
    setCreateHotWaterErrors(hotWater.ok ? {} : hotWater.errors)
    const average = readAverageUserBenchmarkForm(form)
    setAverageErrors(average.ok ? {} : { create: average.error })
    if (!benchmark.ok || !hotWater.ok || !average.ok) return
    if (
      apply((current) => {
        const dependencies = { createId: () => crypto.randomUUID() }
        let next = addHeatingSystem(
          current,
          {
            propertyId: period.propertyId,
            name: formText(form, 'systemName'),
          },
          dependencies,
        )
        const heatingSystemId = next.masterData.heatingSystems.at(-1)!.id
        const hasCentralHotWater = form.has('hasCentralHotWater')
        next = addHeatingCircuit(
          next,
          {
            billingPeriodId: period.id,
            heatingSystemId,
            buildingId: formText(form, 'buildingId'),
            hasCentralHotWater,
            hotWaterSharePercent: hasCentralHotWater
              ? optionalNumber(form, 'hotWaterSharePercent')
              : null,
            consumptionBenchmark: benchmark.value ?? undefined,
            averageUserBenchmark: average.value ?? undefined,
            hotWaterEnergy: hotWater.hotWaterEnergy,
            hotWaterAllocation: hotWater.hotWaterAllocation,
            generatedHeatKwh: hotWater.generatedHeatKwh,
          },
          dependencies,
        )
        const heatingCircuitId = next.billingData.heatingCircuits.at(-1)!.id
        return addEnergySource(
          next,
          {
            heatingCircuitId,
            key: formText(form, 'sourceKey'),
            name: formText(form, 'sourceName'),
            sourceType: formText(form, 'sourceType'),
            calorificValueKwhPerUnit: optionalNumber(
              form,
              'calorificValueKwhPerUnit',
            ),
            co2FactorKgPerKwh: optionalNumber(form, 'co2FactorKgPerKwh'),
            ...seasonalPerformanceFactorInput(form),
          },
          dependencies,
        )
      })
    ) {
      event.currentTarget.reset()
      setCreateFormKey((key) => key + 1)
    }
  }

  function save(
    event: FormEvent<HTMLFormElement>,
    circuitId: string,
    sourceId: string,
  ) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const circuit = circuits.find(({ id }) => id === circuitId)!
    const system = systems.find(({ id }) => id === circuit.heatingSystemId)!
    const hasCentralHotWater = form.has('hasCentralHotWater')
    const benchmark = readConsumptionBenchmarkForm(form)
    setEditBenchmarkErrors(benchmark.ok ? {} : benchmark.errors)
    const hotWater = readHotWaterForm(form, hasCentralHotWater)
    setEditHotWaterErrors(hotWater.ok ? {} : hotWater.errors)
    const average = readAverageUserBenchmarkForm(form)
    setAverageErrors(average.ok ? {} : { edit: average.error })
    if (!benchmark.ok || !hotWater.ok || !average.ok) return
    if (
      apply((current) => {
        let next = updateHeatingSystem(current, system.id, {
          propertyId: period.propertyId,
          name: formText(form, 'systemName'),
        })
        next = updateHeatingCircuit(next, circuit.id, {
          billingPeriodId: period.id,
          heatingSystemId: system.id,
          buildingId: formText(form, 'buildingId'),
          hasCentralHotWater,
          hotWaterSharePercent: hasCentralHotWater
            ? optionalNumber(form, 'hotWaterSharePercent')
            : undefined,
          overrides: {
            consumptionSharePercent: optionalNumber(
              form,
              'consumptionSharePercent',
            ),
            baseSharePercent: optionalNumber(form, 'baseSharePercent'),
            operatingElectricitySharePercent: optionalNumber(
              form,
              'operatingElectricitySharePercent',
            ),
          },
          consumptionBenchmark: benchmark.value,
          averageUserBenchmark: average.value,
          hotWaterEnergy: hotWater.hotWaterEnergy,
          hotWaterAllocation: hotWater.hotWaterAllocation,
          generatedHeatKwh: hotWater.generatedHeatKwh,
        })
        return updateEnergySource(next, sourceId, {
          heatingCircuitId: circuit.id,
          key: formText(form, 'sourceKey'),
          name: formOptionalText(form, 'sourceName'),
          sourceType: formOptionalText(form, 'sourceType'),
          calorificValueKwhPerUnit: optionalNumber(
            form,
            'calorificValueKwhPerUnit',
          ),
          co2FactorKgPerKwh: optionalNumber(form, 'co2FactorKgPerKwh'),
          ...seasonalPerformanceFactorInput(form),
        })
      })
    )
      setEditingId(null)
  }

  if (buildings.length === 0)
    return (
      <p role="alert">Für dieses Objekt ist noch kein Gebäude vorhanden.</p>
    )

  return (
    <>
      <form noValidate onSubmit={create}>
        <label>
          <span>Gebäude</span>
          <select name="buildingId" aria-label="Gebäude" required>
            {buildings.map((building) => (
              <option key={building.id} value={building.id}>
                {building.name}
              </option>
            ))}
          </select>
        </label>
        <WorkflowField label="Heizsystem" name="systemName" required />
        <WorkflowField label="Quellenschlüssel" name="sourceKey" required />
        <WorkflowField label="Energiequelle" name="sourceName" required />
        <WorkflowField label="Energieträger" name="sourceType" required />
        <WorkflowField
          label="Heizwert kWh je Einheit"
          name="calorificValueKwhPerUnit"
        />
        <WorkflowField label="CO₂-Faktor kg je kWh" name="co2FactorKgPerKwh" />
        <SeasonalPerformanceFactorFields key={`spf-${createFormKey}`} />
        <label className="checkbox-field">
          <input type="checkbox" name="hasCentralHotWater" />
          <span>Zentrale Warmwasserbereitung</span>
        </label>
        <WorkflowField
          label="Warmwasseranteil in Prozent"
          name="hotWaterSharePercent"
        />
        <HotWaterFields
          key={`hot-water-${createFormKey}`}
          errors={createHotWaterErrors}
        />
        <ConsumptionBenchmarkFields
          key={createFormKey}
          errors={createBenchmarkErrors}
        />
        <AverageUserBenchmarkFields
          key={`average-${createFormKey}`}
          error={averageErrors.create}
        />
        <button type="submit">Heizkreis anlegen</button>
      </form>

      <section className="editable-records" aria-labelledby="circuits-title">
        <div className="data-panel__heading">
          <h2 id="circuits-title">Heizkreise ({circuits.length})</h2>
          <span>Anlagen, Verteilung und Energiequellen</span>
        </div>
        <div className="records-grid">
          {circuits.map((circuit) => {
            const system = systems.find(
              ({ id }) => id === circuit.heatingSystemId,
            )
            const source = data.billingData.energySources.find(
              ({ heatingCircuitId }) => heatingCircuitId === circuit.id,
            )
            const title = source?.name ?? source?.sourceType ?? 'Heizkreis'
            return (
              <article className="record-editor" key={circuit.id}>
                <div className="record-editor__heading">
                  <div>
                    <p className="section-kicker">
                      {
                        buildings.find(({ id }) => id === circuit.buildingId)
                          ?.name
                      }
                    </p>
                    <h3>{title}</h3>
                    <small>
                      {system?.name ?? 'Heizsystem ohne Namen'} · Schlüssel{' '}
                      {source?.key ?? '–'}
                    </small>
                  </div>
                  {source ? (
                    <button
                      type="button"
                      aria-label={`${title} bearbeiten`}
                      onClick={() => toggleEditing(circuit.id)}
                    >
                      Bearbeiten
                    </button>
                  ) : null}
                </div>
                {editingId === circuit.id && source && system ? (
                  <form
                    className="embedded-form"
                    noValidate
                    onSubmit={(event) => save(event, circuit.id, source.id)}
                  >
                    <label>
                      <span>Gebäude bearbeiten</span>
                      <select
                        name="buildingId"
                        defaultValue={circuit.buildingId}
                      >
                        {buildings.map((building) => (
                          <option key={building.id} value={building.id}>
                            {building.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <WorkflowField
                      label="Heizsystem bearbeiten"
                      name="systemName"
                      required
                      defaultValue={system.name ?? ''}
                    />
                    <WorkflowField
                      label="Quellenschlüssel bearbeiten"
                      name="sourceKey"
                      required
                      defaultValue={source.key}
                    />
                    <WorkflowField
                      label="Energiequelle bearbeiten"
                      name="sourceName"
                      defaultValue={source.name ?? ''}
                    />
                    <WorkflowField
                      label="Energieträger bearbeiten"
                      name="sourceType"
                      defaultValue={source.sourceType ?? ''}
                    />
                    <WorkflowField
                      label="Heizwert bearbeiten"
                      name="calorificValueKwhPerUnit"
                      defaultValue={source.calorificValueKwhPerUnit ?? ''}
                    />
                    <WorkflowField
                      label="CO₂-Faktor bearbeiten"
                      name="co2FactorKgPerKwh"
                      defaultValue={source.co2FactorKgPerKwh ?? ''}
                    />
                    {isElectricityOrHeatPump(
                      source.sourceType,
                      source.name,
                      source.key,
                    ) ? (
                      <SeasonalPerformanceFactorFields
                        source={source}
                        labelSuffix=" bearbeiten"
                      />
                    ) : null}
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        name="hasCentralHotWater"
                        defaultChecked={circuit.hasCentralHotWater}
                      />
                      <span>Zentrale Warmwasserbereitung bearbeiten</span>
                    </label>
                    <WorkflowField
                      label="Warmwasseranteil bearbeiten"
                      name="hotWaterSharePercent"
                      defaultValue={circuit.hotWaterSharePercent ?? ''}
                    />
                    <HotWaterFields
                      energy={circuit.hotWaterEnergy}
                      allocation={circuit.hotWaterAllocation}
                      energySourceType={source.sourceType}
                      generatedHeatKwh={circuit.generatedHeatKwh}
                      errors={editHotWaterErrors}
                    />
                    <WorkflowField
                      label="Verbrauchskostenanteil"
                      name="consumptionSharePercent"
                      defaultValue={
                        circuit.overrides?.consumptionSharePercent ?? ''
                      }
                    />
                    <WorkflowField
                      label="Grundkostenanteil"
                      name="baseSharePercent"
                      defaultValue={circuit.overrides?.baseSharePercent ?? ''}
                    />
                    <WorkflowField
                      label="Betriebsstromanteil"
                      name="operatingElectricitySharePercent"
                      defaultValue={
                        circuit.overrides?.operatingElectricitySharePercent ??
                        ''
                      }
                    />
                    <ConsumptionBenchmarkFields
                      initial={circuit.consumptionBenchmark}
                      previous={previousBenchmark(circuit.buildingId)}
                      errors={editBenchmarkErrors}
                    />
                    <AverageUserBenchmarkFields
                      initial={circuit.averageUserBenchmark}
                      error={averageErrors.edit}
                    />
                    <button type="submit">Heizkreis speichern</button>
                  </form>
                ) : null}
                {source && system ? (
                  <div className="danger-zone">
                    <button
                      type="button"
                      onClick={() =>
                        apply((current) =>
                          deleteEnergySource(current, source.id),
                        )
                      }
                    >
                      Energiequelle löschen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        apply((current) =>
                          deleteHeatingCircuit(current, circuit.id),
                        )
                      }
                    >
                      Heizkreis löschen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        apply((current) =>
                          deleteHeatingSystem(current, system.id),
                        )
                      }
                    >
                      Heizsystem löschen
                    </button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      </section>
    </>
  )
}
