import type { Router } from 'express'
import mongoose from 'mongoose'

import { ALLOWED_DISTRICTS } from '../constants/consultation'
import { resolveEquipmentIdFromDoc } from '../constants/machineryEquipmentCatalog'
import {
  batchAdminMachineryRentalCapacity,
  defaultDistrictRows,
  getLabelsByEquipmentIds,
  getMachineryAvailabilitySummary,
  mapEquipmentToAdminApi,
  normalizeDistrictInput,
} from '../lib/machineryEquipmentDb'
import { mapMachineryRentalRow } from '../lib/machineryRentalRow'
import { requireAdmin } from '../middleware/requireAdmin'
import { MachineryEquipmentModel } from '../models/MachineryEquipment'
import { MachineryRentalRequestModel } from '../models/MachineryRentalRequest'
import { notifyUser } from '../services/notificationHelpers'

function pid(p: string | string[] | undefined): string {
  if (Array.isArray(p)) return p[0] ?? ''
  return typeof p === 'string' ? p : ''
}

function slugifyEquipmentId(raw: string): string {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'equipment'
}

const RENTAL_STATUS = ['pending', 'confirmed', 'completed', 'cancelled'] as const
type RentalStatus = (typeof RENTAL_STATUS)[number]

const ADMIN_STATUS_FROM: Record<RentalStatus, RentalStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

function startOfLocalDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function startOfLocalMonth(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), 1)
  x.setHours(0, 0, 0, 0)
  return x
}

export function attachMachineryAdminRoutes(router: Router) {
  router.get('/machinery-rental-stats', requireAdmin, async (_req, res) => {
    try {
      const now = new Date()
      const dayStart = startOfLocalDay(now)
      const monthStart = startOfLocalMonth(now)

      const [pendingRentals, confirmedToday, completedThisMonth, activeEquipment] = await Promise.all([
        MachineryRentalRequestModel.countDocuments({ status: 'pending' }),
        MachineryRentalRequestModel.countDocuments({
          status: 'confirmed',
          updatedAt: { $gte: dayStart },
        }),
        MachineryRentalRequestModel.countDocuments({
          status: 'completed',
          updatedAt: { $gte: monthStart },
        }),
        MachineryEquipmentModel.countDocuments({ active: true }),
      ])

      return res.json({
        pendingRentals,
        confirmedToday,
        completedThisMonth,
        activeEquipment,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load machinery stats.' })
    }
  })

  router.get('/machinery-rental-requests', requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
      const { status, district, search } = req.query as Record<string, string | undefined>
      const filter: Record<string, unknown> = {}
      if (status && status !== 'all') filter.status = status
      if (district && district !== 'all') filter.district = district
      if (search && search.trim()) {
        const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [{ contactName: rx }, { phone: rx }, { email: rx }, { farmAddress: rx }]
      }

      const total = await MachineryRentalRequestModel.countDocuments(filter)
      const rows = await MachineryRentalRequestModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email')
        .lean()

      const ids = rows.map((row) => resolveEquipmentIdFromDoc(row))
      const labelMap = await getLabelsByEquipmentIds(ids)

      const capMap = await batchAdminMachineryRentalCapacity(
        rows.map((row) => ({
          id: String(row._id),
          equipmentId: resolveEquipmentIdFromDoc(row),
          district: String(row.district),
          startDate: String(row.startDate),
          durationDays: Number(row.durationDays) || 0,
        })),
      )

      type PopUser = { _id: mongoose.Types.ObjectId; name?: string; email?: string }
      const requests = rows.map((row) => {
        const u = row.userId as mongoose.Types.ObjectId | PopUser | null | undefined
        let user: { id: string; name: string; email: string } | null = null
        if (
          u &&
          typeof u === 'object' &&
          !(u instanceof mongoose.Types.ObjectId) &&
          (u as PopUser)._id
        ) {
          const doc = u as PopUser
          user = { id: String(doc._id), name: doc.name ?? '', email: doc.email ?? '' }
        }
        const eid = resolveEquipmentIdFromDoc(row)
        return {
          ...mapMachineryRentalRow(row, labelMap.get(eid)),
          user,
          capacity: capMap.get(String(row._id)) ?? null,
        }
      })

      return res.json({ total, page, limit, requests })
    } catch {
      return res.status(500).json({ message: 'Could not load machinery rental requests.' })
    }
  })

  router.get('/machinery-rental-requests/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid request id.' })
      }
      const row = await MachineryRentalRequestModel.findById(id).populate('userId', 'name email').lean()
      if (!row) return res.status(404).json({ message: 'Request not found.' })

      const eid = resolveEquipmentIdFromDoc(row)
      const labelMap = await getLabelsByEquipmentIds([eid])

      const capMap = await batchAdminMachineryRentalCapacity([
        {
          id: String(row._id),
          equipmentId: eid,
          district: String(row.district),
          startDate: String(row.startDate),
          durationDays: Number(row.durationDays) || 0,
        },
      ])

      type PopUser = { _id: mongoose.Types.ObjectId; name?: string; email?: string }
      const u = row.userId as mongoose.Types.ObjectId | PopUser | null | undefined
      let user: { id: string; name: string; email: string } | null = null
      if (
        u &&
        typeof u === 'object' &&
        !(u instanceof mongoose.Types.ObjectId) &&
        (u as PopUser)._id
      ) {
        const doc = u as PopUser
        user = { id: String(doc._id), name: doc.name ?? '', email: doc.email ?? '' }
      }

      return res.json({
        request: {
          ...mapMachineryRentalRow(row, labelMap.get(eid)),
          user,
          capacity: capMap.get(String(row._id)) ?? null,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not load request.' })
    }
  })

  router.patch('/machinery-rental-requests/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid request id.' })
      }
      const statusRaw = (req.body as { status?: unknown }).status
      if (typeof statusRaw !== 'string' || !RENTAL_STATUS.includes(statusRaw as RentalStatus)) {
        return res.status(400).json({ message: 'Invalid status.' })
      }
      const next = statusRaw as RentalStatus

      const doc = await MachineryRentalRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })

      const cur = doc.status as RentalStatus
      if (!ADMIN_STATUS_FROM[cur]?.includes(next)) {
        return res.status(400).json({ message: `Cannot change status from ${cur} to ${next}.` })
      }

      const eqId = resolveEquipmentIdFromDoc(doc.toObject())
      const equipmentDoc = await MachineryEquipmentModel.findOne({ equipmentId: eqId })
      if (!equipmentDoc) {
        return res.status(400).json({ message: 'Equipment is not found in catalog.' })
      }
      const districtRow = equipmentDoc.districts.find((d) => d.district === doc.district)
      if (!districtRow) {
        return res.status(400).json({ message: 'This equipment is not configured for the request district.' })
      }
      const requestedQty =
        typeof doc.quantity === 'number' && Number.isFinite(doc.quantity) ? Math.max(1, doc.quantity) : 1

      if (cur !== 'confirmed' && next === 'confirmed') {
        if (!districtRow.available) {
          return res.status(400).json({ message: 'This equipment is currently unavailable in that district.' })
        }
        if (districtRow.units != null) {
          if (requestedQty > districtRow.units) {
            return res.status(409).json({
              message:
                districtRow.units > 0
                  ? `Cannot confirm: only ${districtRow.units} unit(s) are available in this district.`
                  : 'Cannot confirm: no units are available in this district.',
            })
          }
          districtRow.units = districtRow.units - requestedQty
        }
      } else if (cur === 'confirmed' && (next === 'completed' || next === 'cancelled')) {
        if (districtRow.units != null) {
          districtRow.units = districtRow.units + requestedQty
        }
      }

      doc.status = next
      await Promise.all([doc.save(), equipmentDoc.save()])

      if (cur !== next) {
        void notifyUser(String(doc.userId), {
          kind: 'machinery_status',
          title: 'Machinery rental update',
          body: `Your rental request is now ${next.replace(/_/g, ' ')}.`,
          link: '/services/my-machinery-rentals',
        })
      }

      const obj = doc.toObject()
      const eid = resolveEquipmentIdFromDoc(obj)
      const labelMap = await getLabelsByEquipmentIds([eid])
      const capMap = await batchAdminMachineryRentalCapacity([
        {
          id: String(doc._id),
          equipmentId: eid,
          district: String(obj.district),
          startDate: String(obj.startDate),
          durationDays: Number(obj.durationDays) || 0,
        },
      ])
      return res.json({
        request: {
          ...mapMachineryRentalRow(obj, labelMap.get(eid)),
          capacity: capMap.get(String(doc._id)) ?? null,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update request.' })
    }
  })

  router.get('/machinery-availability/summary', requireAdmin, async (req, res) => {
    try {
      const { equipmentId, district, from, to } = req.query as Record<string, string | undefined>
      if (
        typeof equipmentId !== 'string' ||
        !equipmentId.trim() ||
        typeof district !== 'string' ||
        typeof from !== 'string' ||
        typeof to !== 'string'
      ) {
        return res
          .status(400)
          .json({ message: 'equipmentId, district, from, and to (YYYY-MM-DD) are required.' })
      }
      if (!ALLOWED_DISTRICTS.includes(district as (typeof ALLOWED_DISTRICTS)[number])) {
        return res.status(400).json({ message: 'Invalid district.' })
      }
      const result = await getMachineryAvailabilitySummary({
        equipmentId: equipmentId.trim(),
        district,
        fromIso: from.trim(),
        toIso: to.trim(),
      })
      if (!result.ok) {
        const status =
          result.message === 'Equipment not found.' || result.message.includes('not configured')
            ? 404
            : 400
        return res.status(status).json({ message: result.message })
      }
      return res.json(result)
    } catch {
      return res.status(500).json({ message: 'Could not load availability summary.' })
    }
  })

  router.get('/machinery-equipment', requireAdmin, async (_req, res) => {
    try {
      const rows = await MachineryEquipmentModel.find()
        .sort({ groupOrder: 1, itemSortOrder: 1 })
        .lean()
      return res.json({ equipment: rows.map((r) => mapEquipmentToAdminApi(r)) })
    } catch {
      return res.status(500).json({ message: 'Could not load machinery catalog.' })
    }
  })

  router.post('/machinery-equipment', requireAdmin, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>
      const label = typeof body.label === 'string' ? body.label.trim() : ''
      if (!label) return res.status(400).json({ message: 'Label is required.' })

      let equipmentId =
        typeof body.equipmentId === 'string' && body.equipmentId.trim()
          ? body.equipmentId.trim().toLowerCase()
          : slugifyEquipmentId(label)

      const existing = await MachineryEquipmentModel.findOne({ equipmentId }).select('_id').lean()
      if (existing) {
        return res.status(409).json({ message: 'Equipment id already exists.' })
      }

      const groupId = typeof body.groupId === 'string' && body.groupId.trim() ? body.groupId.trim() : 'other-equipment'
      const groupTitle =
        typeof body.groupTitle === 'string' && body.groupTitle.trim()
          ? body.groupTitle.trim()
          : 'Other Equipment'
      const groupOrder =
        typeof body.groupOrder === 'number' && Number.isFinite(body.groupOrder)
          ? Math.max(0, Math.floor(body.groupOrder))
          : 99
      const itemSortOrder =
        typeof body.itemSortOrder === 'number' && Number.isFinite(body.itemSortOrder)
          ? Math.max(0, Math.floor(body.itemSortOrder))
          : 0
      const description = typeof body.description === 'string' ? body.description.trim() : ''
      const imageSrc =
        typeof body.imageSrc === 'string' && body.imageSrc.trim()
          ? body.imageSrc.trim()
          : '/machinery/two-wheel-tractor.png'
      const active = body.active === false ? false : true
      const dailyRate =
        typeof body.dailyRate === 'number' && Number.isFinite(body.dailyRate)
          ? Math.max(0, Math.floor(body.dailyRate))
          : 0

      const districts = normalizeDistrictInput(body.districts, defaultDistrictRows())

      const doc = await MachineryEquipmentModel.create({
        equipmentId,
        groupId,
        groupTitle,
        groupOrder,
        itemSortOrder,
        label,
        description: description || label,
        imageSrc,
        dailyRate,
        active,
        districts,
      })

      return res.status(201).json({ equipment: mapEquipmentToAdminApi(doc.toObject()) })
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
        return res.status(409).json({ message: 'Equipment id already exists.' })
      }
      return res.status(500).json({ message: 'Could not create equipment.' })
    }
  })

  router.put('/machinery-equipment/:equipmentId', requireAdmin, async (req, res) => {
    try {
      const equipmentId = pid(req.params.equipmentId)
      if (!equipmentId) return res.status(400).json({ message: 'Invalid equipment id.' })

      const doc = await MachineryEquipmentModel.findOne({ equipmentId })
      if (!doc) return res.status(404).json({ message: 'Equipment not found.' })

      const body = req.body as Record<string, unknown>
      if (typeof body.groupId === 'string' && body.groupId.trim()) doc.groupId = body.groupId.trim()
      if (typeof body.groupTitle === 'string' && body.groupTitle.trim()) doc.groupTitle = body.groupTitle.trim()
      if (typeof body.groupOrder === 'number' && Number.isFinite(body.groupOrder)) {
        doc.groupOrder = Math.max(0, Math.floor(body.groupOrder))
      }
      if (typeof body.itemSortOrder === 'number' && Number.isFinite(body.itemSortOrder)) {
        doc.itemSortOrder = Math.max(0, Math.floor(body.itemSortOrder))
      }
      if (typeof body.label === 'string' && body.label.trim()) doc.label = body.label.trim()
      if (typeof body.description === 'string') doc.description = body.description.trim()
      if (typeof body.imageSrc === 'string' && body.imageSrc.trim()) doc.imageSrc = body.imageSrc.trim()
      if (typeof body.dailyRate === 'number' && Number.isFinite(body.dailyRate)) {
        doc.dailyRate = Math.max(0, Math.floor(body.dailyRate))
      }
      if (body.active === true || body.active === false) doc.active = body.active

      if (body.districts !== undefined) {
        const current = doc.districts.map((d) => ({
          district: d.district,
          available: d.available,
          units: d.units ?? null,
        }))
        doc.set('districts', normalizeDistrictInput(body.districts, current))
      }

      await doc.save()
      const fresh = await MachineryEquipmentModel.findById(doc._id).lean()
      return res.json({ equipment: mapEquipmentToAdminApi(fresh!) })
    } catch {
      return res.status(500).json({ message: 'Could not update equipment.' })
    }
  })

  router.patch('/machinery-equipment/:equipmentId/active', requireAdmin, async (req, res) => {
    try {
      const equipmentId = pid(req.params.equipmentId)
      if (!equipmentId) return res.status(400).json({ message: 'Invalid equipment id.' })

      const active = (req.body as { active?: unknown }).active
      if (active !== true && active !== false) {
        return res.status(400).json({ message: 'active must be a boolean.' })
      }

      const doc = await MachineryEquipmentModel.findOneAndUpdate(
        { equipmentId },
        { $set: { active } },
        { returnDocument: 'after' },
      ).lean()
      if (!doc) return res.status(404).json({ message: 'Equipment not found.' })
      return res.json({ equipment: mapEquipmentToAdminApi(doc) })
    } catch {
      return res.status(500).json({ message: 'Could not update equipment.' })
    }
  })

  router.delete('/machinery-equipment/:equipmentId', requireAdmin, async (req, res) => {
    try {
      const equipmentId = pid(req.params.equipmentId)
      if (!equipmentId) return res.status(400).json({ message: 'Invalid equipment id.' })

      const deleted = await MachineryEquipmentModel.findOneAndDelete({ equipmentId }).lean()
      if (!deleted) return res.status(404).json({ message: 'Equipment not found.' })

      return res.json({ ok: true })
    } catch {
      return res.status(500).json({ message: 'Could not delete equipment.' })
    }
  })
}
