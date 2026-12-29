import type { AppDataFile } from '@nebenkosten/schema'
import { describe, expect, it } from 'vitest'
import {
  PARTIAL_MONTH_REASON,
  applyReadingsFile,
  buildMonthlyBatch,
  recordBatchDispatch,
} from './batch'
import { findMonthlyDispatch } from './dispatch-commands'
import {
  HEAT_A,
  ID,
  PERIOD_2026,
  PROPERTY,
  UNIT_B,
  monthlyFixture,
  reading,
} from './test-fixture'
import { savingTip } from './saving-tips'

const TENANCY_A = ID(12)
const TENANCY_B = ID(13)
const HEADER = 'Zählernummer;Datum;Zählerstand;Einheit'

let next = 7000
const createId = () => ID((next += 1))

function fixture(): AppDataFile {
  const data = monthlyFixture()
  data.masterData.properties[0]!.remoteReading = { since: '2026-01-01' }
  data.masterData.persons.forEach((person, index) => {
    person.email = [`mieter${index}`, 'example.invalid'].join('@')
  })
  for (const tenancy of data.masterData.tenancies)
    Object.assign(tenancy, {
      shippingAddressStreet: `Beispielweg ${1}`,
      shippingAddressPostalCodeAndCity: '00000 Musterstadt',
      monthlyInformationDelivery: {
        channel: 'email',
        emailConsentDate: '2026-01-10',
      },
    })
  return data
}
const build = (data: AppDataFile, month = '2026-03') =>
  buildMonthlyBatch(data, {
    propertyId: PROPERTY,
    month,
    generatedAt: new Date('2026-04-02T08:00:00Z'),
  })

describe('buildMonthlyBatch', () => {
  it('trennt versandbereite und zurückgestellte Mieter', () => {
    const { entries } = build(fixture())
    expect(entries.map(({ status }) => status)).toEqual(['email', 'on_hold'])
    const [ready, held] = entries
    expect(ready!.subject).toBe('Verbrauchsinformation März 2026 – EG links')
    expect(ready!.mail.text).toContain('Guten Tag Erika Beispiel,')
    expect(ready!.mail.text).toContain('Warmwasser ist aus der Menge')
    expect(ready!.mail.text).toContain('Beispiel Eigentum')
    expect(ready!.mail.text).toContain('Ihr Verbrauch März 2026: 850 kWh')
    expect(ready!.mail.text).toContain(
      'Sie haben im März 2026 850 kWh für Heizung und 432 kWh für Warmwasser verbraucht. Bei der Heizung ist das 18 % weniger als der Durchschnitt.',
    )
    expect(ready!.mail.text).toMatch(
      /Februar 2026\): 1\.000 kWh, Sie haben 15 % weniger verbraucht/u,
    )
    expect(ready!.mail.text).toContain('Spartipp: Halten Sie Heizkörper frei')
    expect(ready!.mail.text).toContain('Menge 3,46 m³, Energie')
    expect(ready!.mail.html).toMatch(/>850 kWh<\/td>/u)
    expect(ready!.mail.html).toContain('Wärmezähler HZ-1')
    expect(ready!.mail.text).not.toContain('PDF')
    // Haus B: Vormonatsstand fehlt, keine Vergleichswerte.
    expect(held!.reasons.join()).toContain('Zählerstand zum Monatsende fehlt')
    expect(held!.hints.join()).toContain('Durchschnittsnutzer fehlt')
  })

  it('stellt fehlende Zustimmung und Briefempfänger getrennt dar', () => {
    const data = fixture()
    delete data.masterData.tenancies[0]!.monthlyInformationDelivery
    expect(build(data).entries[0]!.status).toBe('letter')
    data.masterData.properties[0]!.monthlyInformationRecipients =
      'email_on_request'
    const entry = build(data).entries[0]!
    expect(entry.status).toBe('no_channel')
    expect(entry.reasons).toEqual(['Keine Zustimmung zum E-Mail-Versand'])
  })

  it('zeigt den Verlauf ab drei vollen Monaten', () => {
    const data = fixture()
    expect(build(data).entries[0]!.mail.text).not.toContain('Verlauf')
    data.billingData.meterReadings = data.billingData.meterReadings.filter(
      ({ meterId }) => meterId !== HEAT_A,
    )
    data.billingData.meterReadings.push(
      reading(HEAT_A, '2025-12-31', 8000),
      reading(HEAT_A, '2026-01-31', 9000),
      reading(HEAT_A, '2026-02-28', 9900),
      reading(HEAT_A, '2026-03-31', 10400),
    )
    const { text, html } = build(data).entries[0]!.mail
    expect(text).toMatch(
      /Verlauf Heizung\r\n- Januar 2026: 1\.000 kWh\r\n- Februar 2026: 900 kWh\r\n- März 2026: 500 kWh/u,
    )
    expect(html).toContain('width="260" height="12"')
    expect(html).toContain('width="130" height="12"')
    expect(html).not.toContain('Verlauf Warmwasser')
  })

  it('verschickt bei Ein- oder Auszug im Monat nichts', () => {
    const data = fixture()
    data.billingData.occupancyPeriods.find(
      ({ tenancyId, billingPeriodId }) =>
        tenancyId === TENANCY_A && billingPeriodId === PERIOD_2026,
    )!.to = '2026-03-15'
    const entry = build(data).entries[0]!
    expect(entry.status).toBe('no_channel')
    expect(entry.reasons).toContain(PARTIAL_MONTH_REASON)
  })

  it('braucht die Anschrift nur für das PDF', () => {
    const data = fixture()
    delete data.masterData.tenancies[0]!.shippingAddressStreet
    delete data.masterData.tenancies[0]!.shippingAddressPostalCodeAndCity
    delete data.masterData.properties[0]!.address
    expect(build(data).entries[0]!.status).toBe('email')
    const withPdf = buildMonthlyBatch(data, {
      propertyId: PROPERTY,
      month: '2026-03',
      generatedAt: new Date('2026-04-02T08:00:00Z'),
      withPdf: true,
    }).entries[0]!
    expect(withPdf.status).toBe('on_hold')
    expect(withPdf.reasons.join()).toContain('Versandadresse fehlt')
  })

  it('maskiert Sonderzeichen in der HTML-Fassung', () => {
    const data = fixture()
    data.masterData.persons[0]!.displayName = 'Beispiel <b>& Co</b>'
    const { html } = build(data).entries[0]!.mail
    expect(html).toContain('&lt;b&gt;&amp; Co')
    expect(html).not.toContain('<b>& Co')
  })

  it('weist auf auffällige Verbräuche hin', () => {
    const set = (value: number) => {
      const data = fixture()
      data.billingData.meterReadings.find(
        ({ meterId, date }) => meterId === HEAT_A && date === '2026-03-31',
      )!.value.value = value
      return build(data).entries[0]!.hints.join()
    }
    expect(set(10850)).toBe('')
    expect(set(10000)).toContain('0 kWh')
    expect(set(13500)).toContain('3-Fache')
  })

  it('meldet Nutzungen ohne Mietverhältnis und gleiche Bezeichnungen', () => {
    const data = fixture()
    data.masterData.units[1]!.label = 'EG links'
    const { entries } = build(data)
    expect(entries.map(({ row }) => row.fileName)).toEqual([
      'Verbrauchsinformation_2026-03_Haus-A-EG-links.pdf',
      'Verbrauchsinformation_2026-03_Haus-B-EG-links.pdf',
    ])
    data.billingData.occupancyPeriods.find(
      ({ unitId }) => unitId === UNIT_B,
    )!.tenancyId = null
    const unlinked = build(data)
    expect(unlinked.unlinkedUnits).toEqual(['EG links'])
    expect(unlinked.entries).toHaveLength(1)
  })
})

describe('applyReadingsFile', () => {
  const apply = (lines: readonly string[], extra = {}) =>
    applyReadingsFile(fixture(), {
      propertyId: PROPERTY,
      text: lines.join('\n'),
      createId,
      ...extra,
    })

  it('übernimmt gute Zeilen und meldet fehlerhafte mit Zeilennummer', () => {
    const result = apply([
      HEADER,
      'HZ-1;30.04.2026;11500;kWh',
      'HZ-1;31.03.2026;10850,4;kWh',
      'UNBEKANNT;30.04.2026;1;kWh',
      'HZ-2;30.04.2026;abc;kWh',
    ])
    expect(result).toMatchObject({ imported: 1, duplicates: 1 })
    expect(result.problems).toHaveLength(2)
    expect(result.problems.join('\n')).toMatch(/Zeile 5: .*keine Zahl/u)
    expect(result.problems.join('\n')).toMatch(/Zeile 4: .*UNBEKANNT/u)
    expect(build(result.data, '2026-04').entries[0]!.status).toBe('on_hold')
  })

  it('lässt den Datenstand ohne neue Stände unverändert', () => {
    const result = apply([HEADER, 'HZ-1;31.03.2026;10850,4;kWh'])
    expect(result).toMatchObject({ imported: 0, duplicates: 1, problems: [] })
  })

  it('nutzt zugeordnete Spalten und verlangt eindeutige', () => {
    const lines = ['A;B;C;D', 'HZ-1;30.04.2026;11500.5;kWh']
    expect(() => apply(lines)).toThrow(/--spalten/u)
    expect(
      apply(lines, {
        columns: { meterNumber: 'A', date: 'B', value: 'C', unit: 'D' },
        decimalSeparator: 'dot',
      }).imported,
    ).toBe(1)
  })
})

describe('recordBatchDispatch', () => {
  const input = {
    propertyId: PROPERTY,
    month: '2026-03',
    dispatchedOn: '2026-04-02',
    createId,
  }
  it('vermerkt nur bestätigte E-Mails als versendet', () => {
    const result = recordBatchDispatch(fixture(), {
      ...input,
      sentTenancyIds: [TENANCY_A],
    })
    expect(
      findMonthlyDispatch(result, PROPERTY, '2026-03')!.entries,
    ).toMatchObject([
      { tenancyId: TENANCY_A, status: 'sent' },
      {
        tenancyId: TENANCY_B,
        status: 'not_sent',
        note: 'Im Versandlauf nicht versendet',
      },
    ])
  })

  it('lehnt fremde Mietverhältnisse ab', () => {
    expect(() =>
      recordBatchDispatch(fixture(), { ...input, sentTenancyIds: [ID(999)] }),
    ).toThrow(/kein E-Mail-Empfänger/u)
  })
})

describe('savingTip', () => {
  it('kennt für jeden Monat einen eigenen Tipp', () => {
    const tips = Array.from({ length: 12 }, (_, index) =>
      savingTip(`2027-${String(index + 1).padStart(2, '0')}`),
    )
    expect(new Set(tips).size).toBe(12)
    expect(tips).not.toContain(undefined)
  })
})
