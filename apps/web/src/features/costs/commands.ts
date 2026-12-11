import {
  appDataFileSchema,
  costCategorySchema,
  costEntrySchema,
  uuidSchema,
  type AppDataFile,
  type BillingPeriod,
  type AmountBasis,
  type BookingLink,
  type CostCategory,
  type CostEntry,
  type CostEntryInvoice,
  type CostOrigin,
  type ExternalPayment,
  type MeteringFeeKind,
  costEntryInvoiceSchema,
  meteringFeeKindSchema,
  heatingCostNatureSchema,
  type HeatingCostNature,
} from '@nebenkosten/schema'

export type IdFactory = () => string

export interface AddCostCategoryInput {
  readonly billingPeriodId: string
  readonly kind: 'operating' | 'water' | 'heating'
  readonly label: string
  readonly statementText?: string
  readonly allocationKey?:
    | 'usable_area'
    | 'heated_area'
    | 'consumption_units'
    | 'residential_units'
    | 'water_consumption'
    | 'direct'
  readonly scope?:
    | { readonly kind: 'property' }
    | { readonly kind: 'building'; readonly buildingId: string }
    | { readonly kind: 'house'; readonly houseKey: string }
  readonly totalAmountCents?: number
  readonly date?: string
  readonly allocablePercent?: number
  readonly laborSharePercent?: number
  /**
   * Entgelt für Verbrauchserfassung und Abrechnung (§ 6a HeizKV, ADR-0006):
   * `true`/`false` setzt das Kennzeichen, `null` entfernt es (automatische
   * Erkennung über Schlagworte).
   */
  readonly meteringFee?: boolean | null
  /** Art des Entgelts (ADR-0015); `null` entfernt die Angabe. */
  readonly meteringFeeKind?: MeteringFeeKind | null
  /** Art der Heizungskosten (ADR-0016); `null` entfernt die Angabe. */
  readonly heatingCostNature?: HeatingCostNature | null
  /**
   * Verbrauch laut Hauptwasserzähler in m³ (ADR-0013, E-45-3); `null`
   * entfernt die Angabe.
   */
  readonly mainWaterMeterM3?: number | null
}

export interface AddCostEntryInput {
  readonly costCategoryId: string
  readonly date?: string
  readonly description?: string
  readonly amountCents: number
  readonly receiptReference?: string
  readonly allocablePercent?: number
  readonly bookingLink?: BookingLink
  readonly externalPayment?: ExternalPayment
  /** PR-30: Herkunft; `null` entfernt ein gesetztes Kennzeichen. */
  readonly origin?: CostOrigin | null
  /** PR-30: Betragsgrundlage; `null` entfernt ein gesetztes Kennzeichen. */
  readonly amountBasis?: AmountBasis | null
  /** Rechnungsangaben (ADR-0015); `null` entfernt sie. */
  readonly invoice?: CostEntryInvoice | null
}

const CATEGORY_KEYS = [
  'billingPeriodId',
  'kind',
  'label',
  'statementText',
  'allocationKey',
  'scope',
  'totalAmountCents',
  'date',
  'allocablePercent',
  'laborSharePercent',
  'meteringFee',
  'meteringFeeKind',
  'heatingCostNature',
  'mainWaterMeterM3',
] as const
const ENTRY_KEYS = [
  'costCategoryId',
  'date',
  'description',
  'amountCents',
  'receiptReference',
  'allocablePercent',
  'bookingLink',
  'externalPayment',
  'origin',
  'amountBasis',
  'invoice',
] as const
const MAX_LABEL_LENGTH = 200
const MAX_TEXT_LENGTH = 2_000

export class CostCommandError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CostCommandError'
  }
}

function recordWithExactKeys(
  value: unknown,
  allowedKeys: readonly string[],
  label: string,
): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  )
    throw new CostCommandError(`Ungültige Eingabe für ${label}.`)
  const record = value as Record<string, unknown>
  if (Object.keys(record).some((key) => !allowedKeys.includes(key)))
    throw new CostCommandError(`Ungültige Eingabe für ${label}.`)
  return record
}

function requiredString(
  record: Record<string, unknown>,
  key: string,
  maxLength = 128,
): string {
  const value = record[key]
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength
  )
    throw new CostCommandError(`Ungültige Eingabe für ${key}.`)
  return value
}

function optionalString(
  record: Record<string, unknown>,
  key: string,
  maxLength: number,
): string | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > maxLength)
    throw new CostCommandError(`Ungültige Eingabe für ${key}.`)
  return value
}

/** Auswahlwert; leer bzw. `null` = Kennzeichen entfernen. */
function optionalChoice<T extends string>(
  record: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | null | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  if (
    typeof value !== 'string' ||
    !(allowed as readonly string[]).includes(value)
  )
    throw new CostCommandError(`Ungültige Eingabe für ${key}.`)
  return value as T
}

/** `null`-Kennzeichen nicht speichern, sondern entfernen. */
function withoutClearedFlags<T extends Record<string, unknown>>(entry: T): T {
  const result = { ...entry }
  for (const key of ['origin', 'amountBasis', 'invoice'])
    if (result[key] === null) delete result[key]
  return result
}

/** Rechnungsangaben (ADR-0015): `null` entfernt, sonst Schemaprüfung. */
function optionalInvoice(
  record: Record<string, unknown>,
): CostEntryInvoice | null | undefined {
  const value = record.invoice
  if (value === undefined || value === null) return value
  const parsed = costEntryInvoiceSchema.safeParse(value)
  if (!parsed.success)
    throw new CostCommandError('Ungültige Eingabe für Rechnungsangaben.')
  return parsed.data
}

function optionalFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new CostCommandError(`Ungültige Eingabe für ${key}.`)
  return value
}

function optionalInteger(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = optionalFiniteNumber(record, key)
  if (value !== undefined && !Number.isSafeInteger(value))
    throw new CostCommandError(`Ungültige Eingabe für ${key}.`)
  return value
}

function defined<T>(
  key: string,
  value: T | undefined,
): Partial<Record<string, T>> {
  return value === undefined ? {} : { [key]: value }
}

function parseCategoryInput(value: unknown): AddCostCategoryInput {
  const input = recordWithExactKeys(value, CATEGORY_KEYS, 'Kostenart')
  const kind = input.kind
  if (!['operating', 'water', 'heating'].includes(String(kind)))
    throw new CostCommandError('Ungültige Eingabe für Kostenart-Typ.')
  const allocationKey = input.allocationKey
  if (
    allocationKey !== undefined &&
    ![
      'usable_area',
      'heated_area',
      'consumption_units',
      'residential_units',
      'water_consumption',
      'direct',
    ].includes(String(allocationKey))
  )
    throw new CostCommandError('Ungültige Eingabe für Umlageschlüssel.')
  const scope =
    input.scope === undefined
      ? undefined
      : recordWithExactKeys(
          input.scope,
          ['kind', 'buildingId', 'houseKey'],
          'Kostenbereich',
        )
  const totalAmountCents = optionalInteger(input, 'totalAmountCents')
  const allocablePercent = optionalFiniteNumber(input, 'allocablePercent')
  const laborSharePercent = optionalFiniteNumber(input, 'laborSharePercent')
  const meteringFee = input.meteringFee
  if (
    meteringFee !== undefined &&
    meteringFee !== null &&
    typeof meteringFee !== 'boolean'
  )
    throw new CostCommandError('Ungültige Eingabe für meteringFee.')
  const mainWaterMeterM3 =
    input.mainWaterMeterM3 === null
      ? null
      : optionalFiniteNumber(input, 'mainWaterMeterM3')
  if (mainWaterMeterM3 != null && mainWaterMeterM3 <= 0)
    throw new CostCommandError('Ungültige Eingabe für mainWaterMeterM3.')
  return {
    billingPeriodId: requiredString(input, 'billingPeriodId'),
    kind: kind as AddCostCategoryInput['kind'],
    label: requiredString(input, 'label', MAX_LABEL_LENGTH),
    ...defined(
      'statementText',
      optionalString(input, 'statementText', MAX_TEXT_LENGTH),
    ),
    ...defined(
      'allocationKey',
      allocationKey as AddCostCategoryInput['allocationKey'],
    ),
    ...defined('scope', scope as unknown as AddCostCategoryInput['scope']),
    ...defined('totalAmountCents', totalAmountCents),
    ...defined('date', optionalString(input, 'date', 10)),
    ...defined('allocablePercent', allocablePercent),
    ...defined('laborSharePercent', laborSharePercent),
    ...defined('meteringFee', meteringFee),
    ...defined(
      'meteringFeeKind',
      optionalChoice(input, 'meteringFeeKind', meteringFeeKindSchema.options),
    ),
    ...defined(
      'heatingCostNature',
      optionalChoice(
        input,
        'heatingCostNature',
        heatingCostNatureSchema.options,
      ),
    ),
    ...defined('mainWaterMeterM3', mainWaterMeterM3),
  }
}

/** Entfernt ein auf `null` gesetztes Entgelt-Kennzeichen (automatisch). */
function withoutClearedMeteringFee<
  T extends {
    meteringFee?: boolean | null
    meteringFeeKind?: MeteringFeeKind | null
    heatingCostNature?: HeatingCostNature | null
    mainWaterMeterM3?: number | null
  },
>(value: T): T {
  const copy = { ...value }
  if (copy.meteringFee === null) delete copy.meteringFee
  if (copy.meteringFeeKind === null) delete copy.meteringFeeKind
  if (copy.heatingCostNature === null) delete copy.heatingCostNature
  if (copy.mainWaterMeterM3 === null) delete copy.mainWaterMeterM3
  return copy
}

function parseEntryInput(value: unknown): AddCostEntryInput {
  const input = recordWithExactKeys(value, ENTRY_KEYS, 'Kostenbuchung')
  const amountCents = optionalInteger(input, 'amountCents')
  if (amountCents === undefined)
    throw new CostCommandError('Ungültige Eingabe für amountCents.')
  const bookingLinkRecord =
    input.bookingLink === undefined
      ? undefined
      : recordWithExactKeys(
          input.bookingLink,
          ['bankBookingId', 'splitId'],
          'Buchungsverknüpfung',
        )
  const externalPaymentRecord =
    input.externalPayment === undefined
      ? undefined
      : recordWithExactKeys(
          input.externalPayment,
          ['confirmed', 'reason'],
          'externe Zahlung',
        )
  if (bookingLinkRecord && externalPaymentRecord)
    throw new CostCommandError(
      'Bitte entweder eine Bankbuchung oder eine externe Zahlung angeben.',
    )
  const bookingLink: BookingLink | undefined = bookingLinkRecord
    ? {
        bankBookingId: requiredString(bookingLinkRecord, 'bankBookingId', 128),
        ...defined(
          'splitId',
          optionalString(bookingLinkRecord, 'splitId', 128),
        ),
      }
    : undefined
  const externalPayment: ExternalPayment | undefined = externalPaymentRecord
    ? {
        confirmed: externalPaymentRecord.confirmed === true,
        ...defined(
          'reason',
          optionalString(externalPaymentRecord, 'reason', MAX_TEXT_LENGTH),
        ),
      }
    : undefined
  if (
    externalPayment &&
    (!externalPayment.confirmed || !externalPayment.reason?.trim())
  )
    throw new CostCommandError(
      'Eine externe Zahlung benötigt eine nachvollziehbare Begründung.',
    )
  return {
    costCategoryId: requiredString(input, 'costCategoryId'),
    amountCents,
    ...defined('date', optionalString(input, 'date', 10)),
    ...defined(
      'description',
      optionalString(input, 'description', MAX_TEXT_LENGTH),
    ),
    ...defined(
      'receiptReference',
      optionalString(input, 'receiptReference', MAX_LABEL_LENGTH),
    ),
    ...defined(
      'allocablePercent',
      optionalFiniteNumber(input, 'allocablePercent'),
    ),
    ...defined('bookingLink', bookingLink),
    ...defined('externalPayment', externalPayment),
    ...defined(
      'origin',
      optionalChoice(input, 'origin', ['previous_owner', 'own'] as const),
    ),
    ...defined(
      'amountBasis',
      optionalChoice(input, 'amountBasis', [
        'invoice',
        'advance_payments',
        'estimate',
      ] as const),
    ),
    ...defined('invoice', optionalInvoice(input)),
  }
}

function assertPaymentReference(
  file: AppDataFile,
  billingPeriod: AppDataFile['billingData']['billingPeriods'][number],
  input: AddCostEntryInput,
): void {
  if (!input.bookingLink) return
  const booking = file.billingData.bankBookings.find(
    ({ id }) => id === input.bookingLink?.bankBookingId,
  )
  if (
    !booking ||
    booking.propertyId !== billingPeriod.propertyId ||
    (booking.billingYear != null && booking.billingYear !== billingPeriod.year)
  )
    throw new CostCommandError(
      'Die ausgewählte Bankbuchung gehört nicht zu diesem Abrechnungsjahr.',
    )
  if (
    input.bookingLink.splitId != null &&
    !booking.splits?.some(({ id }) => id === input.bookingLink?.splitId)
  )
    throw new CostCommandError('Der ausgewählte Buchungssplit fehlt.')
}

function entityIds(file: AppDataFile): Set<string> {
  const ids = new Set<string>()
  for (const container of [file.masterData, file.billingData]) {
    for (const collection of Object.values(container)) {
      for (const entity of collection)
        if ('id' in entity && typeof entity.id === 'string') ids.add(entity.id)
    }
  }
  return ids
}

function uniqueId(file: AppDataFile, createId: IdFactory): string {
  const id = createId()
  if (!uuidSchema.safeParse(id).success || entityIds(file).has(id))
    throw new CostCommandError('Erzeugte ID ist ungültig oder belegt.')
  return id
}

function parseEntity<T>(
  schema: { safeParse(value: unknown): { success: boolean; data?: T } },
  value: unknown,
  label: string,
): T {
  const result = schema.safeParse(value)
  if (!result.success)
    throw new CostCommandError(`Ungültige Eingabe für ${label}.`)
  return result.data as T
}

function validatedFile(file: AppDataFile): AppDataFile {
  const result = appDataFileSchema.safeParse(file)
  if (!result.success)
    throw new CostCommandError('Der neue Datenstand verletzt das Dateischema.')
  return result.data
}

export function addCostCategory(
  file: AppDataFile,
  rawInput: unknown,
  createId: IdFactory = () => crypto.randomUUID(),
): AppDataFile {
  const input = parseCategoryInput(rawInput)
  const billingPeriod = file.billingData.billingPeriods.find(
    ({ id }) => id === input.billingPeriodId,
  )
  if (!billingPeriod)
    throw new CostCommandError('Abrechnungsjahr wurde nicht gefunden.')
  if (input.scope?.kind === 'building') {
    const buildingId = input.scope.buildingId
    const building = file.masterData.buildings.find(
      ({ id }) => id === buildingId,
    )
    if (!building || building.propertyId !== billingPeriod.propertyId)
      throw new CostCommandError('Gebäude gehört nicht zum Abrechnungsobjekt.')
  }
  const category = parseEntity<CostCategory>(
    costCategorySchema,
    withoutClearedMeteringFee({
      id: uniqueId(file, createId),
      ...input,
    }),
    'Kostenart',
  )
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costCategories: [...file.billingData.costCategories, category],
    },
  })
}

export function addCostEntry(
  file: AppDataFile,
  rawInput: unknown,
  createId: IdFactory = () => crypto.randomUUID(),
): AppDataFile {
  const input = parseEntryInput(rawInput)
  const category = file.billingData.costCategories.find(
    ({ id }) => id === input.costCategoryId,
  )
  if (!category) throw new CostCommandError('Kostenart wurde nicht gefunden.')
  const billingPeriod = file.billingData.billingPeriods.find(
    ({ id }) => id === category.billingPeriodId,
  )
  if (!billingPeriod)
    throw new CostCommandError('Abrechnungsjahr wurde nicht gefunden.')
  assertPaymentReference(file, billingPeriod, input)
  if (
    input.date !== undefined &&
    (input.date < billingPeriod.periodStart ||
      input.date > billingPeriod.periodEnd)
  )
    throw new CostCommandError(
      'Belegdatum liegt außerhalb des Abrechnungszeitraums.',
    )
  const entry = parseEntity<CostEntry>(
    costEntrySchema,
    withoutClearedFlags({
      id: uniqueId(file, createId),
      ...input,
    }),
    'Kostenbuchung',
  )
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costEntries: [...file.billingData.costEntries, entry],
    },
  })
}

export function updateCostCategory(
  file: AppDataFile,
  costCategoryId: string,
  rawInput: unknown,
): AppDataFile {
  const current = file.billingData.costCategories.find(
    ({ id }) => id === costCategoryId,
  )
  if (!current) throw new CostCommandError('Kostenart wurde nicht gefunden.')
  const updateKeys = CATEGORY_KEYS.filter((key) => key !== 'billingPeriodId')
  const record = recordWithExactKeys(rawInput, updateKeys, 'Kostenart')
  const input = parseCategoryInput({
    billingPeriodId: current.billingPeriodId,
    ...record,
  })
  const billingPeriod = file.billingData.billingPeriods.find(
    ({ id }) => id === current.billingPeriodId,
  )
  if (!billingPeriod)
    throw new CostCommandError('Abrechnungsjahr wurde nicht gefunden.')
  if (input.scope?.kind === 'building') {
    const buildingId = input.scope.buildingId
    const building = file.masterData.buildings.find(
      ({ id }) => id === buildingId,
    )
    if (!building || building.propertyId !== billingPeriod.propertyId)
      throw new CostCommandError('Gebäude gehört nicht zum Abrechnungsobjekt.')
  }
  const replacement = parseEntity<CostCategory>(
    costCategorySchema,
    withoutClearedMeteringFee({ ...current, ...input }),
    'Kostenart',
  )
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costCategories: file.billingData.costCategories.map((category) =>
        category.id === costCategoryId ? replacement : category,
      ),
    },
  })
}

export function updateCostEntry(
  file: AppDataFile,
  costEntryId: string,
  rawInput: unknown,
): AppDataFile {
  const current = file.billingData.costEntries.find(
    ({ id }) => id === costEntryId,
  )
  if (!current)
    throw new CostCommandError('Kostenposition wurde nicht gefunden.')
  const input = parseEntryInput(rawInput)
  const category = file.billingData.costCategories.find(
    ({ id }) => id === input.costCategoryId,
  )
  if (!category) throw new CostCommandError('Kostenart wurde nicht gefunden.')
  const period = file.billingData.billingPeriods.find(
    ({ id }) => id === category.billingPeriodId,
  )
  if (!period)
    throw new CostCommandError('Abrechnungsjahr wurde nicht gefunden.')
  assertPaymentReference(file, period, input)
  if (
    input.date !== undefined &&
    (input.date < period.periodStart || input.date > period.periodEnd)
  ) {
    throw new CostCommandError(
      'Belegdatum liegt außerhalb des Abrechnungszeitraums.',
    )
  }
  const replacement = parseEntity<CostEntry>(
    costEntrySchema,
    withoutClearedFlags({ ...current, ...input }),
    'Kostenposition',
  )
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costEntries: file.billingData.costEntries.map((entry) =>
        entry.id === costEntryId ? replacement : entry,
      ),
    },
  })
}

export function deleteCostEntry(
  file: AppDataFile,
  costEntryId: string,
): AppDataFile {
  if (!file.billingData.costEntries.some(({ id }) => id === costEntryId)) {
    throw new CostCommandError('Kostenposition wurde nicht gefunden.')
  }
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costEntries: file.billingData.costEntries.filter(
        ({ id }) => id !== costEntryId,
      ),
    },
  })
}

export function deleteCostCategory(
  file: AppDataFile,
  costCategoryId: string,
): AppDataFile {
  if (
    !file.billingData.costCategories.some(({ id }) => id === costCategoryId)
  ) {
    throw new CostCommandError('Kostenart wurde nicht gefunden.')
  }
  if (
    file.billingData.costEntries.some(
      ({ costCategoryId: reference }) => reference === costCategoryId,
    )
  ) {
    throw new CostCommandError(
      'Die Kostenart kann nicht gelöscht werden, solange Positionen zugeordnet sind.',
    )
  }
  if (
    file.billingData.bankBookings.some(
      (booking) =>
        booking.costCategoryId === costCategoryId ||
        booking.splits?.some(
          ({ costCategoryId: reference }) => reference === costCategoryId,
        ),
    )
  ) {
    throw new CostCommandError(
      'Die Kostenart kann nicht gelöscht werden, solange Bankbuchungen zugeordnet sind.',
    )
  }
  return validatedFile({
    ...file,
    billingData: {
      ...file.billingData,
      costCategories: file.billingData.costCategories.filter(
        ({ id }) => id !== costCategoryId,
      ),
    },
  })
}

/** Felder einer Kostenart, die als Regel ins Folgejahr übernommen werden. */
const CARRY_OVER_KEYS = [
  'standardKey',
  'kind',
  'label',
  'statementText',
  'betrkvCategory',
  'allocationKey',
  'scope',
  'isOperatingElectricitySource',
  'hideWhenZero',
  'allocablePercent',
  'laborSharePercent',
  'meteringFee',
  'meteringFeeKind',
  'heatingCostNature',
] as const satisfies readonly (keyof CostCategory)[]

export interface PreviousYearCostCategories {
  readonly sourcePeriod: BillingPeriod | undefined
  /** Kostenarten des Vorjahres, die im Zieljahr noch fehlen. */
  readonly candidates: readonly CostCategory[]
  /** Kostenarten des Vorjahres, die im Zieljahr schon vorhanden sind. */
  readonly existingCount: number
}

export interface CopyCostCategoriesResult {
  readonly data: AppDataFile
  readonly sourceYear: number
  readonly copiedCount: number
  readonly skippedCount: number
}

function normalizedLabel(value: string): string {
  return value.trim().toLocaleLowerCase('de-DE')
}

function sameCategory(left: CostCategory, right: CostCategory): boolean {
  if (left.standardKey && right.standardKey)
    return left.standardKey === right.standardKey
  return (
    left.kind === right.kind &&
    normalizedLabel(left.label) === normalizedLabel(right.label)
  )
}

/**
 * Kostenarten des jüngsten früheren Abrechnungsjahres derselben
 * Liegenschaft, die im Zieljahr noch fehlen (gleicher Standardschlüssel,
 * sonst gleiche Art und Bezeichnung).
 */
export function previousYearCostCategories(
  file: AppDataFile,
  billingPeriodId: string,
): PreviousYearCostCategories {
  const target = file.billingData.billingPeriods.find(
    ({ id }) => id === billingPeriodId,
  )
  const sourcePeriod = target
    ? file.billingData.billingPeriods
        .filter(
          ({ propertyId, year }) =>
            propertyId === target.propertyId && year < target.year,
        )
        .sort((left, right) => right.year - left.year)[0]
    : undefined
  if (!target || !sourcePeriod)
    return { sourcePeriod, candidates: [], existingCount: 0 }
  const existing = file.billingData.costCategories.filter(
    (category) => category.billingPeriodId === target.id,
  )
  const previous = file.billingData.costCategories.filter(
    (category) => category.billingPeriodId === sourcePeriod.id,
  )
  const candidates = previous.filter(
    (category) => !existing.some((current) => sameCategory(current, category)),
  )
  return {
    sourcePeriod,
    candidates,
    existingCount: previous.length - candidates.length,
  }
}

/**
 * Übernimmt die Regeln fehlender Kostenarten aus dem Vorjahr – ohne
 * Beträge, Belege und Rechnungsdatum. Die Beträge des neuen Jahres werden
 * danach als Kostenpositionen erfasst.
 */
export function copyCostCategoriesFromPreviousYear(
  file: AppDataFile,
  billingPeriodId: string,
  createId: IdFactory = () => crypto.randomUUID(),
): CopyCostCategoriesResult {
  if (!file.billingData.billingPeriods.some(({ id }) => id === billingPeriodId))
    throw new CostCommandError('Abrechnungsjahr wurde nicht gefunden.')
  const { sourcePeriod, candidates, existingCount } =
    previousYearCostCategories(file, billingPeriodId)
  if (!sourcePeriod)
    throw new CostCommandError('Für diese Liegenschaft gibt es kein Vorjahr.')
  if (candidates.length === 0)
    throw new CostCommandError(
      'Im Vorjahr gibt es keine Kostenarten, die noch fehlen.',
    )
  let working = file
  const copied: CostCategory[] = []
  for (const source of candidates) {
    const id = uniqueId(working, createId)
    const rule = Object.fromEntries(
      CARRY_OVER_KEYS.filter((key) => source[key] != null).map((key) => [
        key,
        source[key],
      ]),
    )
    const category = parseEntity<CostCategory>(
      costCategorySchema,
      { id, billingPeriodId, ...rule },
      'Kostenart',
    )
    copied.push(category)
    working = {
      ...working,
      billingData: {
        ...working.billingData,
        costCategories: [...working.billingData.costCategories, category],
      },
    }
  }
  return {
    data: validatedFile(working),
    sourceYear: sourcePeriod.year,
    copiedCount: copied.length,
    skippedCount: existingCount,
  }
}
