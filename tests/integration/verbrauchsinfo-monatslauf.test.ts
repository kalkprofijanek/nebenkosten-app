/**
 * Monatslauf `scripts/verbrauchsinfo.mjs` von der Zählerdatei bis zum
 * Versandprotokoll. Alle Daten sind frei erfunden.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

import {
  decodeSupportedAppDataBytes,
  encodeCurrentAppData,
} from '@nebenkosten/import-export'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  HEAT_A,
  ID,
  WATER_A,
  monthlyFixture,
} from '../../apps/web/src/features/monthly-information/test-fixture'

const execFileAsync = promisify(execFile)
const ROOT = resolve(import.meta.dirname, '../..')
const SCRIPT = join(ROOT, 'scripts/verbrauchsinfo.mjs')
const EMAIL = ['erika', 'example.invalid'].join('@')

async function run(args: readonly string[]) {
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [SCRIPT, ...args],
      { cwd: ROOT },
    )
    return { code: 0, stdout, stderr }
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string }
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr }
  }
}

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'verbrauchsinfo-'))
  const data = monthlyFixture()
  data.masterData.properties[0]!.remoteReading = { since: '2026-01-01' }
  data.masterData.properties[0]!.monthlyInformationRecipients =
    'email_on_request'
  data.masterData.persons[0]!.email = EMAIL
  Object.assign(data.masterData.tenancies[0]!, {
    shippingAddressStreet: `Beispielweg ${1}`,
    shippingAddressPostalCodeAndCity: '00000 Musterstadt',
    monthlyInformationDelivery: {
      channel: 'email',
      emailConsentDate: '2026-01-10',
    },
  })
  data.billingData.meterReadings = data.billingData.meterReadings.filter(
    ({ meterId, date }) =>
      date !== '2026-03-31' || ![HEAT_A, WATER_A].includes(meterId),
  )
  const encoded = await encodeCurrentAppData(data, {
    savedAt: '2026-04-01T08:00:00.000Z',
  })
  await writeFile(join(folder, 'daten.json'), encoded.bytes)
  await writeFile(
    join(folder, 'staende.csv'),
    [
      'Zählernummer;Datum;Zählerstand;Einheit',
      'HZ-1;31.03.2026;10850,4;kWh',
      'WW-1;31.03.2026;103,456;m3',
      'FREMD-9;31.03.2026;5;kWh',
    ].join('\r\n'),
  )
})
afterEach(() => rm(folder, { recursive: true, force: true }))

describe('pnpm verbrauchsinfo', () => {
  it('bereitet den Versand vor und protokolliert ihn danach', async () => {
    const source = await readFile(join(folder, 'daten.json'))
    const out = join(folder, 'lauf')
    const args = [join(folder, 'daten.json'), '--monat', '2026-03']
    const first = await run([
      ...args,
      '--zaehler',
      join(folder, 'staende.csv'),
      '--out',
      out,
    ])
    expect(first).toMatchObject({ code: 0, stderr: '' })
    expect(first.stdout).toContain('1 E-Mails, 0 Briefe')
    expect(first.stdout).not.toContain('Erika')
    expect(await readFile(join(folder, 'daten.json'))).toEqual(source)

    const list = JSON.parse(
      await readFile(join(out, 'versandliste.json'), 'utf8'),
    )
    expect(list.eintraege).toHaveLength(1)
    const [mail] = list.eintraege
    expect(mail).toMatchObject({
      mietverhaeltnis: ID(12),
      empfaenger: [EMAIL],
      pdf: null,
      sha256: null,
    })
    expect(mail.text).toContain('Ihr Verbrauch März 2026: 850 kWh')
    expect(mail.html).toContain('>850 kWh</td>')
    const report = await readFile(join(out, 'pruefbericht.txt'), 'utf8')
    expect(report).toContain('2 Stände übernommen')
    expect(report).toContain('FREMD-9')
    expect(report).toContain('Kein Versand: 1')

    // Ein zweiter Lauf im selben Ordner überschreibt nichts.
    const again = await run([...args, '--out', out])
    expect(again.code).toBe(1)
    expect(again.stderr).toContain('liegt schon ein Lauf')

    const log = {
      version: 1,
      monat: '2026-03',
      objekt: ID(1),
      test: true,
      eintraege: [
        {
          mietverhaeltnis: ID(12),
          status: 'gesendet',
          zeit: '2026-04-02T09:00:00',
        },
      ],
    }
    const logPath = join(folder, 'protokoll.json')
    const record = [
      join(out, 'sicherung_2026-03.json'),
      '--monat',
      '2026-03',
      '--protokoll',
      logPath,
      '--out',
      out,
    ]
    await writeFile(logPath, JSON.stringify(log))
    expect((await run(record)).stderr).toContain('Testlaufs')
    await writeFile(logPath, JSON.stringify({ ...log, test: false }))
    expect(await run(record)).toMatchObject({ code: 0, stderr: '' })
    const { data } = await decodeSupportedAppDataBytes(
      await readFile(join(out, 'sicherung_2026-03_versendet.json')),
    )
    expect(data.billingData.monthlyInformationDispatches).toMatchObject([
      {
        month: '2026-03',
        dispatchedOn: '2026-04-02',
        entries: [
          { tenancyId: ID(12), channel: 'email', status: 'sent' },
          { tenancyId: ID(13), channel: 'none', status: 'not_sent' },
        ],
      },
    ])
    expect((await readdir(out)).sort()).toEqual([
      'pruefbericht.txt',
      'sicherung_2026-03.json',
      'sicherung_2026-03_versendet.json',
      'versandliste.json',
    ])
  }, 60_000)

  it('hängt das PDF nur auf Wunsch an', async () => {
    const out = join(folder, 'mit-pdf')
    const result = await run([
      join(folder, 'daten.json'),
      '--monat',
      '2026-03',
      '--zaehler',
      join(folder, 'staende.csv'),
      '--mit-pdf',
      '--out',
      out,
    ])
    expect(result).toMatchObject({ code: 0, stderr: '' })
    const [mail] = JSON.parse(
      await readFile(join(out, 'versandliste.json'), 'utf8'),
    ).eintraege
    expect(mail.pdf).toBe('Verbrauchsinformation_2026-03_EG-links.pdf')
    const pdf = await readFile(join(out, mail.pdf))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(createHash('sha256').update(pdf).digest('hex')).toBe(mail.sha256)
  }, 60_000)

  it('lehnt falsche Aufrufe ab', async () => {
    const [none, option, month] = await Promise.all([
      run([]),
      run(['daten.json', '--versenden', 'ja']),
      run(['daten.json', '--monat', '2026-13', '--out', folder]),
    ])
    expect(none).toMatchObject({ code: 2 })
    expect(option.stderr).toContain('Unbekannte Option')
    expect(month.stderr).toContain('JJJJ-MM')
  }, 60_000)
})
