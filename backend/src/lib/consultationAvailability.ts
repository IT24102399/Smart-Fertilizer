import type { Types } from 'mongoose'

import { AgriculturalOfficerModel } from '../models/AgriculturalOfficer'
import { ConsultationRequestModel } from '../models/ConsultationRequest'

const TERMINAL = ['completed', 'cancelled']

/**
 * Open = counts toward officer capacity (assigned work in progress or pending assignment queue doesn't apply to officer until assigned).
 * For capacity we count non-terminal requests where this officer is assigned.
 */
export async function countOpenAssignmentsForOfficer(
  officerId: Types.ObjectId | string,
  excludeRequestId?: Types.ObjectId | string,
): Promise<number> {
  const filter: Record<string, unknown> = {
    assignedOfficerId: officerId,
    status: { $nin: TERMINAL },
  }
  if (excludeRequestId) {
    filter._id = { $ne: excludeRequestId }
  }
  return ConsultationRequestModel.countDocuments(filter)
}

/**
 * Count assignments for this officer on the same calendar slot (blocks double-booking).
 */
export async function countSlotBookingsForOfficer(
  officerId: Types.ObjectId | string,
  date: string,
  timeSlot: string,
  excludeRequestId?: Types.ObjectId | string,
): Promise<number> {
  const filter: Record<string, unknown> = {
    assignedOfficerId: officerId,
    date,
    timeSlot,
    status: { $nin: TERMINAL },
  }
  if (excludeRequestId) {
    filter._id = { $ne: excludeRequestId }
  }
  return ConsultationRequestModel.countDocuments(filter)
}

export type AvailabilityContext = {
  date: string
  timeSlot: string
  district: string
  serviceType: 'Online service' | 'Onsite visit'
  category: string
  /** When reassigning, ignore this request's slot booking on the officer we're freeing */
  excludeRequestId?: string
}

/**
 * Returns true if at least one active officer can take this slot (for new request submission).
 */
export async function hasAvailableOfficer(ctx: AvailabilityContext): Promise<boolean> {
  const officers = await AgriculturalOfficerModel.find({ active: true }).lean()
  for (const o of officers) {
    if (!o.districts.includes(ctx.district)) continue
    if (!o.serviceTypes.includes(ctx.serviceType)) continue
    const specs = o.specializations ?? []
    if (!specs.includes(ctx.category)) continue
    const open = await countOpenAssignmentsForOfficer(o._id)
    if (open >= o.maxConcurrentRequests) continue
    const slotCount = await countSlotBookingsForOfficer(o._id, ctx.date, ctx.timeSlot)
    if (slotCount > 0) continue
    return true
  }
  return false
}

/**
 * Returns whether the given officer can be assigned to this slot (admin assign/reassign).
 */
export async function canAssignOfficerToSlot(
  officerId: Types.ObjectId | string,
  ctx: AvailabilityContext,
): Promise<boolean> {
  const o = await AgriculturalOfficerModel.findById(officerId).lean()
  if (!o || !o.active) return false
  if (!o.districts.includes(ctx.district)) return false
  if (!o.serviceTypes.includes(ctx.serviceType)) return false
  const specs = o.specializations ?? []
  if (!specs.includes(ctx.category)) return false
  const open = await countOpenAssignmentsForOfficer(officerId, ctx.excludeRequestId)
  if (open >= o.maxConcurrentRequests) return false
  const slotCount = await countSlotBookingsForOfficer(
    officerId,
    ctx.date,
    ctx.timeSlot,
    ctx.excludeRequestId,
  )
  return slotCount === 0
}
