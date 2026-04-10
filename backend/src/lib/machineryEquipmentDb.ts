import mongoose from 'mongoose'

import { ALLOWED_DISTRICTS } from '../constants/consultation'
import { MACHINERY_CATALOG_GROUPS, getMachineryLabelForId } from '../constants/machineryEquipmentCatalog'
import { getMachineryDailyRate } from '../constants/machineryPricing'
import {
  eachDayInclusive,
  isValidIsoDate,
  rangeCoversDay,
  rangesOverlap,
} from './machineryRentalDates'
import { MachineryEquipmentModel, type MachineryEquipmentDistrict } from '../models/MachineryEquipment'
import { MachineryRentalRequestModel } from '../models/MachineryRentalRequest'

/**
 * Default for new equipment / seed: every district served with units 1 so overlap caps apply until admin adjusts.
 * Admins may clear Units cap (null) for a district to disable numeric enforcement there.
 */
export function defaultDistrictRows(): MachineryEquipmentDistrict[] {
  return ALLOWED_DISTRICTS.map((district) => ({
    district,
    available: true,
    units: 1,
  }))
}

/**
 * Merge partial district payload with defaults so all 25 districts are present.
 */
export function normalizeDistrictInput(
  raw: unknown,
  fallback: MachineryEquipmentDistrict[],
): MachineryEquipmentDistrict[] {
  const byName = new Map<string, MachineryEquipmentDistrict>()
  for (const row of fallback) {
    byName.set(row.district, { ...row })
  }
  if (!Array.isArray(raw)) {
    return ALLOWED_DISTRICTS.map((d) => byName.get(d)!)
  }
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const o = entry as Record<string, unknown>
    const d = typeof o.district === 'string' ? o.district : ''
    if (!ALLOWED_DISTRICTS.includes(d as (typeof ALLOWED_DISTRICTS)[number])) continue
    const available = o.available === true
    let units: number | null = null
    if (o.units !== undefined && o.units !== null) {
      const n = typeof o.units === 'number' ? o.units : parseInt(String(o.units), 10)
      if (Number.isFinite(n) && n >= 0) units = Math.floor(n)
    }
    byName.set(d, { district: d, available, units })
  }
  return ALLOWED_DISTRICTS.map((d) => byName.get(d)!)
}

export async function seedMachineryEquipmentIfEmpty(): Promise<void> {
  const count = await MachineryEquipmentModel.countDocuments()
  if (count > 0) return

  const districts = defaultDistrictRows()
  const docs = MACHINERY_CATALOG_GROUPS.flatMap((g, gi) =>
    g.items.map((item, ii) => ({
      equipmentId: item.id,
      groupId: g.id,
      groupTitle: g.title,
      groupOrder: gi,
      itemSortOrder: ii,
      label: item.label,
      description: item.description,
      imageSrc: item.imageSrc,
      dailyRate: getMachineryDailyRate(item.id),
      active: true,
      districts: districts.map((r) => ({ ...r })),
    })),
  )

  if (docs.length) await MachineryEquipmentModel.insertMany(docs)
}

type PublicGroup = {
  id: string
  title: string
  items: {
    id: string
    groupId: string
    label: string
    description: string
    imageSrc: string
    dailyRate: number
  }[]
}

export async function getMachineryCatalogGroupsFromDb(): Promise<PublicGroup[] | null> {
  const activeCount = await MachineryEquipmentModel.countDocuments({ active: true })
  if (activeCount === 0) return null

  const rows = await MachineryEquipmentModel.find({ active: true })
    .sort({ groupOrder: 1, itemSortOrder: 1 })
    .lean()

  const groupMap = new Map<string, { title: string; order: number; items: PublicGroup['items'] }>()
  for (const r of rows) {
    const gid = r.groupId
    if (!groupMap.has(gid)) {
      groupMap.set(gid, { title: r.groupTitle, order: r.groupOrder, items: [] })
    }
    groupMap.get(gid)!.items.push({
      id: r.equipmentId,
      groupId: r.groupId,
      label: r.label,
      description: r.description,
      imageSrc: r.imageSrc,
      dailyRate: typeof r.dailyRate === 'number' && Number.isFinite(r.dailyRate) ? r.dailyRate : 0,
    })
  }
  return [...groupMap.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([id, g]) => ({ id: id as PublicGroup['id'], title: g.title, items: g.items }))
}

export async function getLabelsByEquipmentIds(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))]
  const map = new Map<string, string>()
  if (!unique.length) return map

  const found = await MachineryEquipmentModel.find({ equipmentId: { $in: unique } })
    .select('equipmentId label')
    .lean()
  for (const r of found) {
    map.set(r.equipmentId, r.label)
  }
  for (const id of unique) {
    if (!map.has(id)) {
      const fallback = getMachineryLabelForId(id)
      if (fallback) map.set(id, fallback)
    }
  }
  return map
}

type LeanEquipment = {
  equipmentId: string
  active: boolean
  districts: MachineryEquipmentDistrict[]
}

export async function findActiveEquipmentForBooking(
  equipmentId: string,
): Promise<LeanEquipment | null> {
  const r = await MachineryEquipmentModel.findOne({ equipmentId, active: true }).lean()
  if (!r) return null
  return {
    equipmentId: r.equipmentId,
    active: r.active,
    districts: r.districts as MachineryEquipmentDistrict[],
  }
}

/** When DB has no equipment docs, treat catalog constants as valid IDs (legacy / pre-seed). */
export async function dbHasAnyMachineryEquipment(): Promise<boolean> {
  return (await MachineryEquipmentModel.countDocuments()) > 0
}

export async function countOverlappingRentalRequests(params: {
  equipmentId: string
  district: string
  startDate: string
  durationDays: number
  excludeRequestId?: string
}): Promise<{ overlappingRequests: number; overlappingQuantity: number }> {
  const { equipmentId, district, startDate, durationDays, excludeRequestId } = params
  const filter: Record<string, unknown> = {
    equipmentId,
    district,
    status: 'confirmed',
  }
  if (excludeRequestId && mongoose.isValidObjectId(excludeRequestId)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeRequestId) }
  }
  const candidates = await MachineryRentalRequestModel.find(filter)
    .select({ startDate: 1, durationDays: 1, quantity: 1 })
    .lean()
  const overlaps = candidates.filter((c) =>
    rangesOverlap(startDate, durationDays, c.startDate, c.durationDays),
  )
  const overlappingQuantity = overlaps.reduce((sum, c) => {
    const qty = typeof c.quantity === 'number' && Number.isFinite(c.quantity) ? Math.max(1, c.quantity) : 1
    return sum + qty
  }, 0)
  return { overlappingRequests: overlaps.length, overlappingQuantity }
}

export async function assertDistrictBookingAllowed(
  equipment: LeanEquipment,
  district: string,
  startDate: string,
  durationDays: number,
  requestedQuantity = 1,
): Promise<{ ok: true; slot: MachineryEquipmentDistrict } | { ok: false; message: string }> {
  const slot = equipment.districts.find((d) => d.district === district)
  if (!slot) {
    return { ok: false, message: 'This equipment is not configured for your district.' }
  }
  if (!slot.available) {
    return { ok: false, message: 'This equipment is not available in your district right now.' }
  }
  if (!isValidIsoDate(startDate)) {
    return { ok: false, message: 'Invalid start date.' }
  }
  if (slot.units != null && slot.units >= 0) {
    const required = Math.max(1, Math.floor(requestedQuantity))
    if (required > slot.units) {
      const remaining = Math.max(0, slot.units)
      return {
        ok: false,
        message:
          remaining > 0
            ? `Only ${remaining} unit(s) are available for this equipment in your district for the selected dates.`
            : 'No capacity left for this equipment in your district for the dates you selected. Try different dates or another option.',
      }
    }
  }
  return { ok: true, slot }
}

export type MachineryDayAvailability = { date: string; used: number; remaining: number | null }

export async function getMachineryAvailabilitySummary(params: {
  equipmentId: string
  district: string
  fromIso: string
  toIso: string
}): Promise<
  | { ok: true; equipmentId: string; district: string; units: number | null; days: MachineryDayAvailability[] }
  | { ok: false; message: string }
> {
  const { equipmentId, district, fromIso, toIso } = params
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso) || fromIso > toIso) {
    return { ok: false, message: 'Invalid from/to date range.' }
  }
  const eq = await MachineryEquipmentModel.findOne({ equipmentId }).select('districts').lean()
  if (!eq) {
    return { ok: false, message: 'Equipment not found.' }
  }
  const slot = (eq.districts as MachineryEquipmentDistrict[]).find((d) => d.district === district)
  if (!slot) {
    return { ok: false, message: 'District not configured for this equipment.' }
  }
  const units = slot.units == null ? null : slot.units

  const requests = await MachineryRentalRequestModel.find({
    equipmentId,
    district,
    status: 'confirmed',
  })
    .select({ startDate: 1, durationDays: 1, quantity: 1 })
    .lean()

  const days: MachineryDayAvailability[] = eachDayInclusive(fromIso, toIso).map((date) => {
    const used = requests
      .filter((r) => rangeCoversDay(r.startDate, r.durationDays, date))
      .reduce((sum, r) => {
        const qty = typeof r.quantity === 'number' && Number.isFinite(r.quantity) ? Math.max(1, r.quantity) : 1
        return sum + qty
      }, 0)
    const remaining = units == null ? null : Math.max(0, units - used)
    return { date, used, remaining }
  })

  return { ok: true, equipmentId, district, units, days }
}

export async function checkProposedMachineryWindow(params: {
  equipmentId: string
  district: string
  startDate: string
  durationDays: number
  requestedQuantity?: number
}): Promise<{
  available: boolean
  overlappingCount: number
  overlappingQuantity: number
  remainingUnits: number | null
  units: number | null
  message?: string
}> {
  const { equipmentId, district, startDate, durationDays, requestedQuantity = 1 } = params
  const eq = await findActiveEquipmentForBooking(equipmentId)
  if (!eq) {
    return {
      available: false,
      overlappingCount: 0,
      overlappingQuantity: 0,
      remainingUnits: null,
      units: null,
      message: 'Equipment not available.',
    }
  }
  const slot = eq.districts.find((d) => d.district === district)
  if (!slot || !slot.available) {
    return {
      available: false,
      overlappingCount: 0,
      overlappingQuantity: 0,
      remainingUnits: slot?.units ?? null,
      units: slot?.units ?? null,
      message: 'This equipment is not available in the selected district.',
    }
  }
  if (!isValidIsoDate(startDate) || durationDays < 1) {
    return {
      available: false,
      overlappingCount: 0,
      overlappingQuantity: 0,
      remainingUnits: slot.units,
      units: slot.units,
      message: 'Invalid dates.',
    }
  }
  const required = Math.max(1, Math.floor(requestedQuantity))
  if (slot.units == null) {
    return {
      available: true,
      overlappingCount: 0,
      overlappingQuantity: 0,
      remainingUnits: null,
      units: null,
    }
  }
  const remaining = Math.max(0, slot.units)
  const available = required <= slot.units
  return {
    available,
    overlappingCount: 0,
    overlappingQuantity: 0,
    remainingUnits: remaining,
    units: slot.units,
    message: available
      ? undefined
      : remaining > 0
        ? `Only ${remaining} unit(s) are available for these dates in your district.`
        : 'No capacity left for these dates in your district. Try other dates.',
  }
}

/** Inline admin context: overlapping confirmed rentals for the same equipment, district, and date window. */
export type AdminMachineryRentalCapacity = {
  units: number | null
  overlappingConsumers: number
  overlappingQuantity: number
  districtConfigured: boolean
  districtAvailable: boolean
  atCap: boolean
  summaryLine: string
}

type AdminCapacityItem = {
  id: string
  equipmentId: string
  district: string
  startDate: string
  durationDays: number
}

function buildAdminCapacitySummary(
  item: AdminCapacityItem,
  slot: MachineryEquipmentDistrict | undefined,
  equipmentInDb: boolean,
  overlappingConsumers: number,
  overlappingQuantity: number,
): AdminMachineryRentalCapacity {
  if (!equipmentInDb) {
    return {
      units: null,
      overlappingConsumers,
      overlappingQuantity,
      districtConfigured: false,
      districtAvailable: false,
      atCap: false,
      summaryLine: 'Equipment not in catalog DB; capacity settings unknown.',
    }
  }
  if (!slot) {
    return {
      units: null,
      overlappingConsumers,
      overlappingQuantity,
      districtConfigured: false,
      districtAvailable: false,
      atCap: false,
      summaryLine: 'District not configured for this equipment.',
    }
  }
  const units = slot.units == null ? null : slot.units
  const districtAvailable = slot.available
  if (!districtAvailable) {
    return {
      units,
      overlappingConsumers,
      overlappingQuantity,
      districtConfigured: true,
      districtAvailable: false,
      atCap: false,
      summaryLine: 'District marked unavailable for this equipment.',
    }
  }
  if (!isValidIsoDate(item.startDate) || item.durationDays < 1) {
    return {
      units,
      overlappingConsumers,
      overlappingQuantity,
      districtConfigured: true,
      districtAvailable: true,
      atCap: false,
      summaryLine: 'Invalid rental dates for capacity check.',
    }
  }
  const atCap = units != null && overlappingQuantity >= units
  if (units == null) {
    return {
      units: null,
      overlappingConsumers,
      overlappingQuantity,
      districtConfigured: true,
      districtAvailable: true,
      atCap: false,
      summaryLine: `No unit cap set. ${overlappingConsumers} overlapping confirmed request(s), ${overlappingQuantity} unit(s) in use.`,
    }
  }
  const remaining = Math.max(0, units - overlappingQuantity)
  return {
    units,
    overlappingConsumers,
    overlappingQuantity,
    districtConfigured: true,
    districtAvailable: true,
    atCap,
    summaryLine: atCap
      ? `${overlappingQuantity}/${units} confirmed units in use for these dates — at capacity.`
      : `${overlappingQuantity}/${units} confirmed units in use; ${remaining} unit(s) left for overlapping bookings.`,
  }
}

/**
 * One DB round-trip for overlapping candidates plus equipment lookup; in-memory count per row.
 */
export async function batchAdminMachineryRentalCapacity(
  items: AdminCapacityItem[],
): Promise<Map<string, AdminMachineryRentalCapacity>> {
  const out = new Map<string, AdminMachineryRentalCapacity>()
  if (!items.length) return out

  const uniquePairs = new Map<string, { equipmentId: string; district: string }>()
  for (const it of items) {
    const key = `${it.equipmentId}\t${it.district}`
    if (!uniquePairs.has(key)) uniquePairs.set(key, { equipmentId: it.equipmentId, district: it.district })
  }
  const orPairs = [...uniquePairs.values()]

  const [candidates, equipments] = await Promise.all([
    orPairs.length
      ? MachineryRentalRequestModel.find({
          status: 'confirmed',
          $or: orPairs,
        })
          .select({ equipmentId: 1, district: 1, startDate: 1, durationDays: 1, quantity: 1 })
          .lean()
      : Promise.resolve(
          [] as { equipmentId: string; district: string; startDate: string; durationDays: number; quantity?: number }[],
        ),
    MachineryEquipmentModel.find({
      equipmentId: { $in: [...new Set(items.map((i) => i.equipmentId))] },
    })
      .select({ equipmentId: 1, districts: 1 })
      .lean(),
  ])

  const eqMap = new Map(equipments.map((e) => [e.equipmentId, e.districts as MachineryEquipmentDistrict[]]))

  for (const it of items) {
    const districts = eqMap.get(it.equipmentId)
    const slot = districts?.find((d) => d.district === it.district)
    const overlappingRows = candidates.filter(
      (c) =>
        c.equipmentId === it.equipmentId &&
        c.district === it.district &&
        isValidIsoDate(it.startDate) &&
        it.durationDays >= 1 &&
        rangesOverlap(it.startDate, it.durationDays, c.startDate, c.durationDays),
    )
    const overlappingConsumers = overlappingRows.length
    const overlappingQuantity = overlappingRows.reduce((sum, c) => {
      const qty = typeof c.quantity === 'number' && Number.isFinite(c.quantity) ? Math.max(1, c.quantity) : 1
      return sum + qty
    }, 0)

    const summary = buildAdminCapacitySummary(
      it,
      slot,
      eqMap.has(it.equipmentId),
      overlappingConsumers,
      overlappingQuantity,
    )
    out.set(it.id, summary)
  }

  return out
}

export function mapEquipmentToAdminApi(r: {
  _id: unknown
  equipmentId: string
  groupId: string
  groupTitle: string
  groupOrder: number
  itemSortOrder: number
  label: string
  description: string
  imageSrc: string
  dailyRate?: number
  active: boolean
  districts: { district: string; available: boolean; units?: number | null }[]
  createdAt?: Date
  updatedAt?: Date
}) {
  const districts: MachineryEquipmentDistrict[] = r.districts.map((d) => ({
    district: d.district,
    available: d.available,
    units: d.units === undefined ? null : d.units,
  }))
  return {
    id: String(r._id),
    equipmentId: r.equipmentId,
    groupId: r.groupId,
    groupTitle: r.groupTitle,
    groupOrder: r.groupOrder,
    itemSortOrder: r.itemSortOrder,
    label: r.label,
    description: r.description,
    imageSrc: r.imageSrc,
    dailyRate: typeof r.dailyRate === 'number' && Number.isFinite(r.dailyRate) ? r.dailyRate : 0,
    active: r.active,
    districts,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }
}
