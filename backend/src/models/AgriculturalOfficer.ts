import mongoose from 'mongoose'

import { ALLOWED_CATEGORIES, ALLOWED_DISTRICTS, SERVICE_TYPES } from '../constants/consultation'

const AgriculturalOfficerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Service categories this officer handles (same strings as consultation requests). */
    specializations: {
      type: [String],
      required: true,
      validate: {
        validator(arr: string[]) {
          return (
            Array.isArray(arr) &&
            arr.length > 0 &&
            arr.every((c) => (ALLOWED_CATEGORIES as readonly string[]).includes(c))
          )
        },
        message: 'Invalid specialization category in list.',
      },
    },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    districts: {
      type: [String],
      required: true,
      validate: {
        validator(arr: string[]) {
          return (
            Array.isArray(arr) &&
            arr.length > 0 &&
            arr.every((d) => (ALLOWED_DISTRICTS as readonly string[]).includes(d))
          )
        },
        message: 'Invalid district in list.',
      },
    },
    serviceTypes: {
      type: [String],
      required: true,
      validate: {
        validator(arr: string[]) {
          return (
            Array.isArray(arr) &&
            arr.length > 0 &&
            arr.every((s) => (SERVICE_TYPES as readonly string[]).includes(s))
          )
        },
        message: 'Invalid service type in list.',
      },
    },
    maxConcurrentRequests: { type: Number, required: true, default: 5, min: 1, max: 50 },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

export const AgriculturalOfficerModel = mongoose.model('AgriculturalOfficer', AgriculturalOfficerSchema)
