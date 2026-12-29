/**
 * Verbrauchsinformation direkt in der E-Mail (ADR-0014, Schritt 6), als HTML
 * und als reiner Text: Ergebnis zuerst, dann Tabellen, Verlauf und das
 * Nötigste zur Erklärung. Die ausführliche Fassung steht im PDF.
 */
import type {
  MonthlyInformationContent,
  MonthlyInformationTable,
} from '@nebenkosten/pdf'
import { MIN_HISTORY_MONTHS, type HistoryPoint } from './consumption-history'
import { monthLabel } from './dispatch-mail'
import { formatKwh } from './format'
import { SAVING_TIPS_URL, savingTip } from './saving-tips'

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
    ...rows.map(([label, ...values]) => {
      const filled = values.flatMap((value, index) =>
        value ? [{ name: head[index + 1]!, value }] : [],
      )
      return `- ${label}: ${filled
        .map(({ name, value }) => {
          if (name === 'Verbrauch') return value
          // Letzte Spalte: Abweichung des eigenen Verbrauchs.
          if (name === 'Sie haben verbraucht')
            return value === 'gleich'
              ? 'gleich viel verbraucht'
              : `Sie haben ${value} verbraucht`
          return `${name} ${value}`
        })
        .join(', ')}`
    }),
    '',
  ]
}

interface Bars {
  readonly title: string
  readonly color: string
  readonly bars: readonly { readonly month: string; readonly value: number }[]
}

function historyBars(history: readonly HistoryPoint[]): Bars[] {
  const bars = (
    title: string,
    color: string,
    valueOf: (point: HistoryPoint) => number | null,
  ): Bars => ({
    title,
    color,
    bars: history.flatMap((point) => {
      const value = valueOf(point)
      return value === null ? [] : [{ month: point.month, value }]
    }),
  })
  return [
    bars('Verlauf Heizung', '#d9772b', ({ heatingKwh }) => heatingKwh),
    bars('Verlauf Warmwasser', '#2b6cb0', ({ hotWaterKwh }) => hotWaterKwh),
  ].filter((chart) => chart.bars.length >= MIN_HISTORY_MONTHS)
}

const BAR_WIDTH = 260

/** Balken als Tabellenzellen: Bilder und SVG zeigt Outlook nicht zuverlässig. */
function htmlBars({ title, color, bars }: Bars): string {
  const max = Math.max(1, ...bars.map(({ value }) => value))
  const rows = bars.map(({ month, value }) => {
    const width = Math.round((value / max) * BAR_WIDTH)
    const bar =
      width === 0
        ? ''
        : `<table cellpadding="0" cellspacing="0" border="0"><tr><td width="${width}" height="12" bgcolor="${color}" style="width:${width}px;height:12px;font-size:1px;line-height:1px">&nbsp;</td></tr></table>`
    return `<tr><td style="padding:2px 12px 2px 0">${monthLabel(month)}</td><td width="${BAR_WIDTH}" style="padding:2px 0">${bar}</td><td style="padding:2px 0 2px 12px;text-align:right">${formatKwh(value)} kWh</td></tr>`
  })
  return `<p><b>${title}</b></p><table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px">${rows.join('')}</table>`
}

const textBars = ({ title, bars }: Bars) => [
  title,
  ...bars.map(
    ({ month, value }) => `- ${monthLabel(month)}: ${formatKwh(value)} kWh`,
  ),
  '',
]

export function monthlyInformationMailContent(
  info: MonthlyInformationContent,
  options: {
    readonly month: string
    readonly salutationName: string | null
    readonly senderName?: string | null
    readonly history?: readonly HistoryPoint[]
  },
): MonthlyInformationMailContent {
  const greeting = options.salutationName
    ? `Guten Tag ${options.salutationName},`
    : 'Guten Tag,'
  const closing = [
    'Mit freundlichen Grüßen',
    ...(options.senderName?.trim() ? [options.senderName.trim()] : []),
  ]
  const result = info.summary ?? info.intro
  const charts = historyBars(options.history ?? [])
  const periods = [info.period, ...(info.usagePeriod ? [info.usagePeriod] : [])]
  const contact = info.contactSentence ? [info.contactSentence] : []
  const tip = savingTip(options.month)
  const meters = info.meters ? [info.meters] : []
  const paragraph = (lines: readonly string[]) =>
    `<p>${lines.map(escapeHtml).join('<br>')}</p>`
  return {
    text: [
      greeting,
      '',
      result,
      '',
      ...periods,
      '',
      ...info.consumption.flatMap(textTable),
      ...charts.flatMap(textBars),
      ...meters.flatMap(textTable),
      `Spartipp: ${tip}`,
      `Mehr dazu: ${SAVING_TIPS_URL}`,
      '',
      ...info.shortNotes.map((note) => `- ${note}`),
      '',
      ...contact.flatMap((line) => [line, '']),
      ...closing,
    ].join('\r\n'),
    html: [
      '<html><body style="font-family:Calibri,Arial,sans-serif;font-size:11pt">',
      paragraph([greeting]),
      `<p style="font-size:14pt"><b>${escapeHtml(result)}</b></p>`,
      paragraph(periods),
      ...info.consumption.map(htmlTable),
      ...charts.map(htmlBars),
      ...meters.map(htmlTable),
      `<p><b>Spartipp:</b> ${escapeHtml(tip)} <a href="${SAVING_TIPS_URL}">Beratung der Verbraucherzentrale</a></p>`,
      `<ul style="font-size:9pt">${info.shortNotes
        .map((note) => `<li>${escapeHtml(note)}</li>`)
        .join('')}</ul>`,
      ...contact.map((line) => paragraph([line])),
      paragraph(closing),
      '</body></html>',
    ].join('\r\n'),
  }
}
