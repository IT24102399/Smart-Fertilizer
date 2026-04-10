import mongoose from 'mongoose'

import { ALLOWED_DISTRICTS } from '../constants/consultation'

const DistrictAvailabilitySchema = new mongoose.Schema(
  {
    district: {
      type: String,
      required: true,
      enum: [...ALLOWED_DISTRICTS],
    },
    available: { type: Boolean, required: true, default: true },
    /** Max concurrent pending+confirmed rentals in this district; null = not enforced */
    units: { type: Number, default: null, min: 0 },
  },
  { _id: false },
)

const MachineryEquipmentSchema = new mongoose.Schema(
  {
    equipmentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    groupId: { type: String, required: true, trim: true },
    groupTitle: { type: String, required: true, trim: true },
    groupOrder: { type: Number, required: true, min: 0 },
    itemSortOrder: { type: Number, required: true, min: 0 },
    label: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    imageSrc: { type: String, required: true, trim: true },
    dailyRate: { type: Number, required: true, min: 0, default: 0 },
    active: { type: Boolean, required: true, default: true },
    districts: {
      type: [DistrictAvailabilitySchema],
      required: true,
      validate: {
        validator(v: { district: string }[]) {
          if (!Array.isArray(v) || v.length !== ALLOWED_DISTRICTS.length) return false
          const names = new Set(v.map((x) => x.district))
          return ALLOWED_DISTRICTS.every((d) => names.has(d))
        },
        message: 'districts must include exactly one entry per allowed district',
      },
    },
  },
  { timestamps: true },
)

MachineryEquipmentSchema.index({ active: 1, groupOrder: 1, itemSortOrder: 1 })

export const MachineryEquipmentModel = mongoose.model('MachineryEquipment', MachineryEquipmentSchema)

export type MachineryEquipmentDistrict = {
  district: string
  available: boolean
  units: number | null
}
