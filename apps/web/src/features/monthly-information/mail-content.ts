/**
 * Verbrauchsinformation direkt in der E-Mail (ADR-0014, Schritt 6): dieselben
 * Tabellen und Texte wie im PDF, als HTML und als reiner Text.
 */
import type {
  MonthlyInformationContent,
  MonthlyInformationTable,
} from '@nebenkosten/pdf'

export interface MonthlyInformationMailContent {
  readonly text: string
  readonly html: string
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')

// Formatierung je Zelle: E-Mail-Programme werten Stylesheets nicht sicher aus.
function htmlTable({ head, rows }: MonthlyInformationTable): string {
  const row = (tag: 'th' | 'td', cells: readonly string[]) =>
    `<tr>${cells
      .map(
        (cell, index) =>
          `<${tag} style="padding:4px 12px 4px 0;border-bottom:1px solid #bbb;text-align:${index === 0 ? 'left' : 'right'}">${escapeHtml(cell)}</${tag}>`,
      )
      .join('')}</tr>`
  return `<table style="border-collapse:collapse;margin:0 0 16px">${row('th', head)}${rows.map((cells) => row('td', cells)).join('')}</table>`
}

function textTable({ head, rows }: MonthlyInformationTable): string[] {
  return [
    head[0]!,
    ...rows.map(([label, ...values]) =>
      values.length === 1
        ? `- ${label}: ${values[0]}`
        : `- ${label}: ${values
            .map((value, index) => `${head[index + 1]} ${value}`)
            .join(', ')}`,
    ),
    '',
  ]
}

export function monthlyInformationMailContent(
  info: MonthlyInformationContent,
  options: {
    readonly salutationName: string | null
    readonly senderName?: string | null
  },
): MonthlyInformationMailContent {
  const greeting = options.salutationName
    ? `Guten Tag ${options.salutationName},`
    : 'Guten Tag,'
  const closing = [
    'Mit freundlichen Grüßen',
    ...(options.senderName?.trim() ? [options.senderName.trim()] : []),
  ]
  const tables = [...info.consumption, ...(info.meters ? [info.meters] : [])]
  const notes = [...info.explanations, ...info.assumptions]
  const periods = [info.period, ...(info.usagePeriod ? [info.usagePeriod] : [])]
  const contact = info.contactSentence ? [info.contactSentence] : []
  const paragraph = (lines: readonly string[]) =>
    `<p>${lines.map(escapeHtml).join('<br>')}</p>`
  return {
    text: [
      greeting,
      '',
      info.intro,
      '',
      ...periods,
      '',
      ...tables.flatMap(textTable),
      'Erläuterungen',
      ...notes.map((note) => `- ${note}`),
      '',
      ...contact.flatMap((line) => [line, '']),
      ...closing,
    ].join('\r\n'),
    html: [
      '<html><body style="font-family:Calibri,Arial,sans-serif;font-size:11pt">',
      paragraph([greeting]),
      paragraph([info.intro]),
      paragraph(periods),
      ...tables.map(htmlTable),
      `<p><b>Erläuterungen</b></p><ul style="font-size:9pt">${notes
        .map((note) => `<li>${escapeHtml(note)}</li>`)
        .join('')}</ul>`,
      ...contact.map((line) => paragraph([line])),
      paragraph(closing),
      '</body></html>',
    ].join('\r\n'),
  }
}
