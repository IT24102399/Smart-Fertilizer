import mongoose from 'mongoose'

import { resolveEquipmentIdFromDoc, resolveEquipmentLabelForDoc } from '../constants/machineryEquipmentCatalog'

export function mapMachineryRentalRow(
  r: {
    _id: mongoose.Types.ObjectId
    equipmentId?: string
    equipmentType?: string
    startDate: string
    durationDays: number
    quantity?: number
    dailyRate?: number
    preferredTime: string
    district: string
    contactName: string
    phone: string
    email: string
    farmAddress: string
    notes: string
    status: string
    createdAt?: Date
    updatedAt?: Date
  },
  equipmentLabelOverride?: string,
) {
  const equipmentId = resolveEquipmentIdFromDoc(r)
  const equipmentLabel = equipmentLabelOverride ?? resolveEquipmentLabelForDoc(r)
  return {
    id: String(r._id),
    equipmentId,
    equipmentLabel,
    equipmentType: equipmentLabel,
    startDate: r.startDate,
    durationDays: r.durationDays,
    quantity: typeof r.quantity === 'number' && Number.isFinite(r.quantity) ? r.quantity : 1,
    dailyRate: typeof r.dailyRate === 'number' && Number.isFinite(r.dailyRate) ? r.dailyRate : 0,
    estimatedTotal:
      (typeof r.dailyRate === 'number' && Number.isFinite(r.dailyRate) ? r.dailyRate : 0) *
      (typeof r.quantity === 'number' && Number.isFinite(r.quantity) ? r.quantity : 1) *
      r.durationDays,
    preferredTime: r.preferredTime,
    district: r.district,
    contactName: r.contactName,
    phone: r.phone,
    email: r.email,
    farmAddress: r.farmAddress,
    notes: r.notes,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }
}
