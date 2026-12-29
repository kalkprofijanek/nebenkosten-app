/**
 * Monatliche Verbrauchsinformation je Mieter (§ 6a Abs. 2 HeizKV, ADR-0014
 * Schritt 3). Reine Funktion: Sie stellt das Ergebnis von
 * `calculateMonthlyConsumptionInformation` dar und rechnet nichts neu.
 * Absender, Empfänger und Fensterkuvert-Positionen entsprechen der
 * Einzelabrechnung, damit der Briefversand möglich ist.
 */
import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces'
import { resolveShippingAddress } from '@nebenkosten/core'
import { buildRecipientBlock, buildSenderBlock } from './address'
import { formatIsoDate } from './format'
import {
  buildMonthlyInformationContent,
  findOrThrow,
  parseMonth,
  type MonthlyInformationStatementContext,
  type MonthlyInformationTable,
} from './monthly-information-content'
import { ADDRESS_WINDOW } from './tenant-statement'
import { MUTED } from './tenant-statement-tables'
import { PDF_TEXT } from './colors'

const BLUE = PDF_TEXT
/** Beschriftung links, Werte rechtsbündig. */
function pdfTable(table: MonthlyInformationTable, fontSize = 9): Content {
  const cells = (texts: readonly string[], style?: string): TableCell[] =>
    texts.map((text, index) => {
      if (index === 0) return style ? { text, style } : text
      return { text, ...(style ? { style } : {}), alignment: 'right' }
    })
  return {
    table: {
      headerRows: 1,
      widths: table.head.map((_, index) => (index === 0 ? '*' : 'auto')),
      body: [cells(table.head, 'th'), ...table.rows.map((row) => cells(row))],
    },
    fontSize,
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 10],
  }
}

function resolveParties(context: MonthlyInformationStatementContext) {
  const { appData, information, tenant } = context
  const { masterData, billingData } = appData
  const property = findOrThrow(
    masterData.properties.find(({ id }) => id === information.propertyId),
    `Objekt "${information.propertyId}" nicht gefunden.`,
  )
  const ownerCompany = findOrThrow(
    masterData.ownerCompanies.find(({ id }) => id === property.ownerCompanyId),
    `Eigentümergesellschaft "${property.ownerCompanyId}" nicht gefunden.`,
  )
  const tenancy = findOrThrow(
    masterData.tenancies.find(({ id }) => id === tenant.tenancyId),
    `Mietverhältnis der Nutzung "${tenant.occupancyPeriodId}" nicht gefunden.`,
  )
  const occupancy = billingData.occupancyPeriods.find(
    ({ id }) => id === tenant.occupancyPeriodId,
  ) ?? { kind: 'tenant' as const }
  const persons = masterData.persons.filter(({ id }) =>
    tenancy.personIds.includes(id),
  )
  const recipient = buildRecipientBlock(
    tenancy,
    persons,
    resolveShippingAddress({
      tenancy,
      occupancy,
      property,
      // Maßgeblich ist der Monat; `movedOut` wird hier nicht ausgewertet.
      billingPeriod: { periodEnd: information.to },
    }),
  )
  return { sender: buildSenderBlock(ownerCompany, property), recipient }
}

/**
 * Baut die Verbrauchsinformation eines Mieters für einen Monat (einseitig,
 * Mindestinhalt § 6a Abs. 2 HeizKV). Wirft wie die Einzelabrechnung
 * `MissingShippingAddressError`, wenn keine Versandanschrift ermittelbar
 * ist, und einen `Error`, wenn Stammdaten zur Nutzung fehlen.
 */
export function buildMonthlyInformationStatement(
  context: MonthlyInformationStatementContext,
): TDocumentDefinitions {
  const { sender, recipient } = resolveParties(context)
  const info = buildMonthlyInformationContent(context)
  const senderAddressLines = [sender.street, sender.postalCodeAndCity].filter(
    (line): line is string => Boolean(line),
  )
  const senderLine = [...sender.nameLines, ...senderAddressLines].join(' · ')

  return {
    pageSize: 'A4',
    pageMargins: [71, 46, 48, 58],
    info: { title: info.title },
    footer: () => ({
      text: senderLine,
      fontSize: 7,
      color: MUTED,
      margin: [71, 0, 48, 0],
    }),
    content: [
      {
        text: senderLine,
        absolutePosition: ADDRESS_WINDOW.returnLine,
        fontSize: 7,
        decoration: 'underline',
      },
      {
        stack: [
          ...recipient.nameLines,
          recipient.street,
          recipient.postalCodeAndCity,
        ],
        absolutePosition: ADDRESS_WINDOW.recipient,
        fontSize: 10,
      },
      {
        stack: [
          { text: sender.nameLines.join('\n'), bold: true },
          ...senderAddressLines,
          ...sender.contactLines,
        ],
        absolutePosition: { x: 340, y: 46 },
        fontSize: 9,
        alignment: 'right',
      },
      {
        text: formatIsoDate(context.generatedAt.toISOString().slice(0, 10)),
        absolutePosition: { x: 340, y: 150 },
        fontSize: 9,
        alignment: 'right',
      },
      {
        text: info.title,
        style: 'title',
        margin: [0, ADDRESS_WINDOW.titleTop - 46, 0, 4],
      },
      {
        text: info.period,
        margin: [0, 0, 0, info.usagePeriod ? 2 : 12],
      },
      info.usagePeriod
        ? { text: info.usagePeriod, bold: true, margin: [0, 0, 0, 12] }
        : { text: '' },
      { text: `${recipient.salutationLine},`, margin: [0, 0, 0, 6] },
      { text: info.intro, margin: [0, 0, 0, 10] },
      ...info.consumption.map((table) => pdfTable(table)),
      ...(info.meters ? [pdfTable(info.meters, 8)] : []),
      { text: 'Erläuterungen', style: 'th', margin: [0, 4, 0, 4] },
      {
        ul: [...info.explanations],
        fontSize: 8,
        margin: [0, 0, 0, 8],
      },
      ...(info.contactSentence
        ? [{ text: info.contactSentence, margin: [0, 0, 0, 8] } as Content]
        : []),
      ...(info.assumptions.length > 0
        ? [
            { text: 'Annahmen', style: 'th', margin: [0, 4, 0, 4] } as Content,
            {
              ul: [...info.assumptions],
              fontSize: 8,
              color: MUTED,
            } as Content,
          ]
        : []),
    ],
    styles: {
      title: { fontSize: 14, bold: true, color: BLUE },
      th: { fontSize: 9, bold: true, color: BLUE },
    },
    defaultStyle: { fontSize: 9, color: PDF_TEXT, font: 'Roboto' },
  }
}

const transliterations: Readonly<Record<string, string>> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  Ä: 'Ae',
  Ö: 'Oe',
  Ü: 'Ue',
  ß: 'ss',
}

function safeAsciiPart(value: string): string {
  return value
    .replace(/[äöüÄÖÜß]/gu, (char) => transliterations[char]!)
    .normalize('NFD')
    .replace(/[̀-ͯ]/gu, '')
    .replace(/[^A-Za-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
}

/**
 * Dateiname der Verbrauchsinformation, z. B.
 * `Verbrauchsinformation_2026-10_Wohnung-3.pdf`. Nur ASCII-Buchstaben,
 * Ziffern, `-` und `_` (sicher für ZIP-Archive und E-Mail-Anhänge).
 */
export function monthlyInformationFileName(
  month: string,
  unitLabel: string,
): string {
  parseMonth(month)
  return `Verbrauchsinformation_${month}_${safeAsciiPart(unitLabel) || 'Einheit'}.pdf`
}
