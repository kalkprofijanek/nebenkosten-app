#!/usr/bin/env node
/**
 * Monatslauf der Verbrauchsinformation (§ 6a HeizKV, ADR-0014 Schritt 6)
 * ohne Browser, mit derselben Fachlogik wie die App. Verschickt nichts und
 * verändert die Eingabedateien nie – siehe docs/VERBRAUCHSINFO-MONATSLAUF.md.
 *
 * 1. Lauf vorbereiten:
 *   pnpm verbrauchsinfo <sicherung.json> --monat 2027-02 --zaehler <stände.csv> --out <ordner>
 *     [--spalten "nummer=Gerät;datum=Datum;stand=Wert;einheit=Einheit"]
 *     [--dezimal punkt] [--objekt <id oder interne Nummer>] [--mit-pdf]
 *   Die Werte stehen direkt in der E-Mail; PDFs entstehen nur für Briefe oder
 *   mit --mit-pdf. Ergebnis im Ordner: versandliste.json, pruefbericht.txt
 *   und (bei neuen Ständen) sicherung_<monat>.json für den nächsten Monat.
 *
 * 2. Nach dem Versand protokollieren:
 *   pnpm verbrauchsinfo <sicherung.json> --monat 2027-02 --protokoll <versandprotokoll.json> --out <ordner>
 */
import { createHash, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const USAGE =
  'Aufruf: pnpm verbrauchsinfo <sicherung.json> --monat JJJJ-MM --out <ordner> [--zaehler <datei.csv>] [--spalten "nummer=…;datum=…;stand=…;einheit=…"] [--dezimal komma|punkt] [--objekt <id>] [--mit-pdf] [--protokoll <versandprotokoll.json>]'
const OPTIONS = [
  '--monat',
  '--out',
  '--zaehler',
  '--spalten',
  '--dezimal',
  '--objekt',
  '--protokoll',
]
const COLUMN_NAMES = {
  nummer: 'meterNumber',
  datum: 'date',
  stand: 'value',
  einheit: 'unit',
}

function fail(message) {
  console.error(message)
  process.exit(2)
}

const options = {}
let withPdf = false
const inputs = []
const args = process.argv.slice(2).filter((arg) => arg !== '--')
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index]
  if (!arg.startsWith('--')) {
    inputs.push(arg)
    continue
  }
  if (arg === '--mit-pdf') {
    withPdf = true
    continue
  }
  const value = args[index + 1]
  if (!OPTIONS.includes(arg)) fail(`Unbekannte Option ${arg}.\n${USAGE}`)
  if (value === undefined || value.startsWith('--'))
    fail(`Option ${arg} braucht einen Wert.`)
  options[arg.slice(2)] = value
  index += 1
}
const [input] = inputs
const month = options.monat
if (inputs.length !== 1 || !month || !options.out) fail(USAGE)
if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(month))
  fail('--monat im Format JJJJ-MM erwartet.')
if (options.dezimal && !['komma', 'punkt'].includes(options.dezimal))
  fail('--dezimal erwartet komma oder punkt.')
if (options.zaehler && options.protokoll)
  fail('--zaehler und --protokoll sind zwei getrennte Schritte.')

const columns = {}
for (const part of (options.spalten ?? '').split(';').filter(Boolean)) {
  const [key, ...rest] = part.split('=')
  const target = COLUMN_NAMES[key.trim().toLowerCase()]
  if (!target || rest.length === 0)
    fail('--spalten erwartet nummer=…;datum=…;stand=…;einheit=…')
  columns[target] = rest.join('=').trim()
}

/** CSV als UTF-8, ersatzweise Windows-1252 (Excel-Export). */
function decodeCsv(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Neue Datei; Vorhandenes wird nie überschrieben. */
const writeNew = (path, content) => writeFile(path, content, { flag: 'wx' })

const outDir = resolve(options.out)
const listPath = join(outDir, 'versandliste.json')

const server = await createServer({
  root: process.cwd(),
  configFile: false,
  logLevel: 'silent',
  // Nur ssrLoadModule; ohne HMR-WebSocket öffnet der Lauf keinen Port.
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
})
try {
  const load = (path) => server.ssrLoadModule(path)
  const io = await load('/packages/import-export/src/index.ts')
  const pdf = await load('/packages/pdf/src/index.ts')
  const batch = await load(
    '/apps/web/src/features/monthly-information/batch.ts',
  )

  let data
  try {
    data = (await io.decodeSupportedAppDataBytes(await readFile(input))).data
  } catch (error) {
    throw new Error(
      `Datendatei nicht lesbar (${error?.code ?? error}). Erwartet wird eine Sicherung aus der App.`,
      { cause: error },
    )
  }
  const properties = data.masterData.properties
  const property = options.objekt
    ? properties.find(
        ({ id, internalNumber }) =>
          id === options.objekt || internalNumber === options.objekt,
      )
    : properties.length === 1
      ? properties[0]
      : undefined
  if (!property)
    throw new Error(
      `Objekt nicht eindeutig. Bitte --objekt angeben: ${properties
        .map(({ id, internalNumber }) => internalNumber ?? id)
        .join(', ')}`,
    )
  const propertyId = property.id
  const saveData = async (next, fileName) => {
    const encoded = await io.encodeCurrentAppData(next, {
      savedAt: new Date().toISOString(),
    })
    await writeNew(join(outDir, fileName), encoded.bytes)
    return fileName
  }
  await mkdir(outDir, { recursive: true })

  if (options.protokoll) {
    const log = JSON.parse(
      (await readFile(options.protokoll, 'utf8')).replace(/^\uFEFF/u, ''),
    )
    if (log.test) throw new Error('Das ist das Protokoll eines Testlaufs.')
    if (log.monat !== month || log.objekt !== propertyId)
      throw new Error('Protokoll gehört zu einem anderen Monat oder Objekt.')
    const sent = log.eintraege.filter(({ status }) => status === 'gesendet')
    if (sent.length === 0)
      throw new Error('Im Protokoll ist nichts als gesendet vermerkt.')
    const next = batch.recordBatchDispatch(data, {
      propertyId,
      month,
      dispatchedOn: sent
        .map(({ zeit }) => zeit.slice(0, 10))
        .sort()
        .at(-1),
      sentTenancyIds: sent.map(({ mietverhaeltnis }) => mietverhaeltnis),
      createId: randomUUID,
    })
    const saved = await saveData(next, `sicherung_${month}_versendet.json`)
    console.log(`Versand protokolliert: ${sent.length} E-Mails. Neu: ${saved}`)
  } else {
    if (
      await access(listPath).then(
        () => true,
        () => false,
      )
    )
      throw new Error(
        `In ${outDir} liegt schon ein Lauf. Bitte einen neuen Ordner angeben.`,
      )
    const report = [`Verbrauchsinformation ${month}`, '']
    if (options.zaehler) {
      const result = batch.applyReadingsFile(data, {
        propertyId,
        text: decodeCsv(await readFile(options.zaehler)),
        columns,
        ...(options.dezimal
          ? { decimalSeparator: options.dezimal === 'punkt' ? 'dot' : 'comma' }
          : {}),
        createId: randomUUID,
      })
      data = result.data
      report.push(
        `Zählerdatei: ${result.imported} Stände übernommen, ${result.duplicates} bereits vorhanden, ${result.problems.length} nicht übernommen`,
        ...result.problems.map((problem) => `  - ${problem}`),
        '',
      )
      if (result.imported > 0)
        report.push(
          `Datenstand für den nächsten Monat: ${await saveData(data, `sicherung_${month}.json`)}`,
          '',
        )
    }

    const generatedAt = new Date()
    const run = batch.buildMonthlyBatch(data, {
      propertyId,
      month,
      generatedAt,
      withPdf,
    })
    const require = createRequire(join(process.cwd(), 'apps/web/package.json'))
    const pdfMake = require('pdfmake/build/pdfmake.js')
    pdfMake.addVirtualFileSystem(require('pdfmake/build/vfs_fonts.js'))
    const mails = []
    for (const { row, status, subject, mail } of run.entries) {
      if (status !== 'email' && status !== 'letter') continue
      let sha256 = null
      if (status === 'letter' || withPdf) {
        const bytes = await pdfMake
          .createPdf(
            pdf.buildMonthlyInformationStatement({
              appData: data,
              information: run.information,
              tenant: row.tenant,
              generatedAt,
            }),
          )
          .getBuffer()
        await writeNew(join(outDir, row.fileName), bytes)
        sha256 = createHash('sha256').update(bytes).digest('hex')
      }
      if (status === 'email')
        mails.push({
          schluessel: `${propertyId}|${month}|${row.tenancyId}`,
          mietverhaeltnis: row.tenancyId,
          empfaenger: row.addresses,
          betreff: subject,
          text: mail.text,
          html: mail.html,
          pdf: sha256 ? row.fileName : null,
          sha256,
        })
    }
    const section = (title, status) => {
      const list = run.entries.filter((entry) => entry.status === status)
      report.push(`${title}: ${list.length}`)
      for (const { row, reasons, hints } of list)
        report.push(
          `  - ${row.unitLabel}, ${row.name}${
            reasons.length > 0 ? `: ${reasons.join('; ')}` : ''
          }${hints.length > 0 ? ` [Hinweis: ${hints.join('; ')}]` : ''}`,
        )
      report.push('')
    }
    section('Bereit für E-Mail', 'email')
    section('Bereit für Brief', 'letter')
    section('Zurückgestellt', 'on_hold')
    section('Kein Versand', 'no_channel')
    if (run.unlinkedUnits.length > 0)
      report.push(
        `Ohne verknüpftes Mietverhältnis (kein Versand möglich): ${run.unlinkedUnits.join(', ')}`,
        '',
      )
    if (run.issues.length > 0)
      report.push(
        'Hinweise der Berechnung:',
        ...run.issues.map((issue) => `  - ${issue}`),
        '',
      )
    await writeNew(join(outDir, 'pruefbericht.txt'), report.join('\r\n'))
    await writeNew(
      listPath,
      JSON.stringify(
        { version: 1, monat: month, objekt: propertyId, eintraege: mails },
        null,
        2,
      ),
    )
    const count = (status) =>
      run.entries.filter((entry) => entry.status === status).length
    // Konsole ohne Namen: Die Ausgabe landet leicht in Protokollen.
    console.log(
      `${month}: ${count('email')} E-Mails, ${count('letter')} Briefe, ${count('on_hold')} zurückgestellt, ${count('no_channel')} ohne Versandweg. Prüfbericht: ${join(outDir, 'pruefbericht.txt')}`,
    )
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  await server.close()
}
