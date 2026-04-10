import fs from 'fs'
import type { Router } from 'express'
import mongoose from 'mongoose'

import { ALLOWED_CATEGORIES, ALLOWED_DISTRICTS } from '../constants/consultation'
import { canAssignOfficerToSlot, countOpenAssignmentsForOfficer } from '../lib/consultationAvailability'
import { resolveConsultationDocumentFilePath } from '../lib/consultationDocumentFile'
import { requireAdmin } from '../middleware/requireAdmin'
import { AgriculturalOfficerModel } from '../models/AgriculturalOfficer'
import { ConsultationRequestModel } from '../models/ConsultationRequest'
import { notifyUser } from '../services/notificationHelpers'

function pid(p: string | string[] | undefined): string {
  if (Array.isArray(p)) return p[0] ?? ''
  return typeof p === 'string' ? p : ''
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

function csvEscape(s: string) {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function attachConsultationManagementRoutes(router: Router) {
  router.get('/consultation-stats', requireAdmin, async (_req, res) => {
    try {
      const now = new Date()
      const dayStart = startOfLocalDay(now)
      const monthStart = startOfLocalMonth(now)

      const [pendingRequests, assignedToday, completedThisMonth, activeOfficers] = await Promise.all([
        ConsultationRequestModel.countDocuments({ status: 'pending' }),
        /** Same “assigned” family as the admin table (in_review is shown as Assigned in the UI). */
        ConsultationRequestModel.countDocuments({
          assignedOfficerId: { $ne: null },
          status: { $in: ['assigned', 'in_progress', 'in_review'] },
          updatedAt: { $gte: dayStart },
        }),
        ConsultationRequestModel.countDocuments({
          status: 'completed',
          updatedAt: { $gte: monthStart },
        }),
        AgriculturalOfficerModel.countDocuments({ active: true }),
      ])

      return res.json({
        pendingRequests,
        assignedToday,
        completedThisMonth,
        activeOfficers,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load stats.' })
    }
  })

  router.get('/officers', requireAdmin, async (_req, res) => {
    try {
      const officers = await AgriculturalOfficerModel.find().sort({ name: 1 }).lean()
      const agg = await ConsultationRequestModel.aggregate<{ _id: mongoose.Types.ObjectId; c: number }>([
        {
          $match: {
            assignedOfficerId: { $ne: null },
            status: { $nin: ['completed', 'cancelled'] },
          },
        },
        { $group: { _id: '$assignedOfficerId', c: { $sum: 1 } } },
      ])
      const countMap = new Map(agg.map((x) => [String(x._id), x.c]))
      return res.json({
        officers: officers.map((o) => {
          const open = countMap.get(String(o._id)) ?? 0
          return {
            id: String(o._id),
            name: o.name,
            specializations: o.specializations ?? [],
            phone: o.phone,
            email: o.email ?? '',
            active: o.active,
            districts: o.districts,
            serviceTypes: o.serviceTypes,
            maxConcurrentRequests: o.maxConcurrentRequests,
            notes: o.notes ?? '',
            openRequestCount: open,
            availability: open >= o.maxConcurrentRequests ? 'busy' : 'available',
            createdAt: o.createdAt,
            updatedAt: o.updatedAt,
          }
        }),
      })
    } catch {
      return res.status(500).json({ message: 'Could not load officers.' })
    }
  })

  router.post('/officers', requireAdmin, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
      const email = typeof body.email === 'string' ? body.email.trim() : ''
      const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
      const districts = body.districts
      const serviceTypes = body.serviceTypes
      const specializations = body.specializations
      const maxConcurrentRequests =
        typeof body.maxConcurrentRequests === 'number' && Number.isFinite(body.maxConcurrentRequests)
          ? Math.min(50, Math.max(1, Math.floor(body.maxConcurrentRequests)))
          : 5
      const active = body.active !== false

      if (!name || !phone) {
        return res.status(400).json({ message: 'Name and phone are required.' })
      }
      if (!Array.isArray(specializations) || specializations.length === 0) {
        return res.status(400).json({ message: 'At least one specialization (service category) is required.' })
      }
      if (
        !specializations.every(
          (c) => typeof c === 'string' && ALLOWED_CATEGORIES.includes(c as (typeof ALLOWED_CATEGORIES)[number]),
        )
      ) {
        return res.status(400).json({ message: 'Invalid specializations list.' })
      }
      if (!Array.isArray(districts) || districts.length === 0) {
        return res.status(400).json({ message: 'At least one district is required.' })
      }
      if (!districts.every((d) => typeof d === 'string' && ALLOWED_DISTRICTS.includes(d as never))) {
        return res.status(400).json({ message: 'Invalid districts list.' })
      }
      if (!Array.isArray(serviceTypes) || serviceTypes.length === 0) {
        return res.status(400).json({ message: 'At least one service type is required.' })
      }
      if (
        !serviceTypes.every(
          (s) => s === 'Online service' || s === 'Onsite visit',
        )
      ) {
        return res.status(400).json({ message: 'Invalid service types list.' })
      }

      const doc = await AgriculturalOfficerModel.create({
        name,
        phone,
        email,
        districts,
        serviceTypes,
        specializations: specializations as string[],
        maxConcurrentRequests,
        notes,
        active,
      })

      return res.status(201).json({
        officer: {
          id: String(doc._id),
          name: doc.name,
          specializations: doc.specializations,
          phone: doc.phone,
          email: doc.email,
          active: doc.active,
          districts: doc.districts,
          serviceTypes: doc.serviceTypes,
          maxConcurrentRequests: doc.maxConcurrentRequests,
          notes: doc.notes,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not create officer.' })
    }
  })

  router.patch('/officers/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid officer id.' })
      }
      const o = await AgriculturalOfficerModel.findById(id)
      if (!o) return res.status(404).json({ message: 'Officer not found.' })

      const body = req.body as Record<string, unknown>
      if (typeof body.name === 'string') o.name = body.name.trim()
      if (typeof body.phone === 'string') o.phone = body.phone.trim()
      if (typeof body.email === 'string') o.email = body.email.trim()
      if (typeof body.notes === 'string') o.notes = body.notes.trim()
      if (typeof body.active === 'boolean') o.active = body.active
      if (
        typeof body.maxConcurrentRequests === 'number' &&
        Number.isFinite(body.maxConcurrentRequests)
      ) {
        o.maxConcurrentRequests = Math.min(50, Math.max(1, Math.floor(body.maxConcurrentRequests)))
      }
      if (Array.isArray(body.districts)) {
        if (
          body.districts.length === 0 ||
          !body.districts.every((d) => typeof d === 'string' && ALLOWED_DISTRICTS.includes(d as never))
        ) {
          return res.status(400).json({ message: 'Invalid districts list.' })
        }
        o.districts = body.districts as string[]
      }
      if (Array.isArray(body.serviceTypes)) {
        if (
          body.serviceTypes.length === 0 ||
          !body.serviceTypes.every((s) => s === 'Online service' || s === 'Onsite visit')
        ) {
          return res.status(400).json({ message: 'Invalid service types list.' })
        }
        o.serviceTypes = body.serviceTypes as ('Online service' | 'Onsite visit')[]
      }
      if (Array.isArray(body.specializations)) {
        if (
          body.specializations.length === 0 ||
          !body.specializations.every(
            (c) => typeof c === 'string' && ALLOWED_CATEGORIES.includes(c as (typeof ALLOWED_CATEGORIES)[number]),
          )
        ) {
          return res.status(400).json({ message: 'Invalid specializations list.' })
        }
        o.specializations = body.specializations as string[]
      }

      await o.save()
      return res.json({
        officer: {
          id: String(o._id),
          name: o.name,
          specializations: o.specializations,
          phone: o.phone,
          email: o.email,
          active: o.active,
          districts: o.districts,
          serviceTypes: o.serviceTypes,
          maxConcurrentRequests: o.maxConcurrentRequests,
          notes: o.notes,
          updatedAt: o.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update officer.' })
    }
  })

  /** Permanently remove officer from the database (only if no requests reference them). */
  router.delete('/officers/:id/permanent', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid officer id.' })
      }
      const linked = await ConsultationRequestModel.countDocuments({ assignedOfficerId: id })
      if (linked > 0) {
        return res.status(400).json({
          message: `Cannot delete: ${linked} consultation request(s) are linked to this officer. Reassign those requests or use Deactivate instead.`,
        })
      }
      const deleted = await AgriculturalOfficerModel.findByIdAndDelete(id)
      if (!deleted) return res.status(404).json({ message: 'Officer not found.' })
      return res.json({ ok: true })
    } catch {
      return res.status(500).json({ message: 'Could not delete officer.' })
    }
  })

  /** Soft-delete: mark officer inactive (keeps history and references). */
  router.delete('/officers/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid officer id.' })
      }
      const o = await AgriculturalOfficerModel.findById(id)
      if (!o) return res.status(404).json({ message: 'Officer not found.' })
      o.active = false
      await o.save()
      return res.json({ ok: true })
    } catch {
      return res.status(500).json({ message: 'Could not deactivate officer.' })
    }
  })

  router.get('/consultation-requests/export.csv', requireAdmin, async (req, res) => {
    try {
      const { status, district, category, search } = req.query as Record<string, string | undefined>
      const filter: Record<string, unknown> = {}
      if (status && status !== 'all') {
        if (status === 'assigned_group') {
          filter.status = { $in: ['assigned', 'in_progress', 'in_review'] }
        } else {
          filter.status = status
        }
      }
      if (district && district !== 'all') filter.district = district
      if (category && category !== 'all') filter.category = category
      if (search && search.trim()) {
        const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [{ contactName: rx }, { phone: rx }, { email: rx }]
      }

      const rows = await ConsultationRequestModel.find(filter).sort({ createdAt: -1 }).lean()
      const header = [
        'id',
        'date',
        'timeSlot',
        'farmerName',
        'district',
        'category',
        'serviceType',
        'priority',
        'status',
        'officer',
        'email',
        'phone',
      ]
      const lines = [header.join(',')]
      for (const r of rows) {
        const priority = r.urgentPestOutbreak ? 'URGENT' : 'Normal'
        lines.push(
          [
            csvEscape(String(r._id)),
            csvEscape(r.date),
            csvEscape(r.timeSlot),
            csvEscape(r.contactName),
            csvEscape(r.district),
            csvEscape(r.category),
            csvEscape(r.serviceType),
            csvEscape(priority),
            csvEscape(r.status),
            csvEscape(r.assignedAgentName || ''),
            csvEscape(r.email),
            csvEscape(r.phone),
          ].join(','),
        )
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="consultation-requests.csv"')
      return res.send(lines.join('\n'))
    } catch {
      return res.status(500).json({ message: 'Export failed.' })
    }
  })

  router.get('/consultation-requests', requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
      const { status, district, category, search } = req.query as Record<string, string | undefined>
      const filter: Record<string, unknown> = {}
      if (status && status !== 'all') {
        if (status === 'assigned_group') {
          filter.status = { $in: ['assigned', 'in_progress', 'in_review'] }
        } else {
          filter.status = status
        }
      }
      if (district && district !== 'all') filter.district = district
      if (category && category !== 'all') filter.category = category
      if (search && search.trim()) {
        const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [{ contactName: rx }, { phone: rx }, { email: rx }]
      }

      const total = await ConsultationRequestModel.countDocuments(filter)
      const rows = await ConsultationRequestModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()

      return res.json({
        total,
        page,
        limit,
        requests: rows.map((r) => ({
          id: String(r._id),
          date: r.date,
          timeSlot: r.timeSlot,
          district: r.district,
          category: r.category,
          serviceType: r.serviceType,
          contactName: r.contactName,
          phone: r.phone,
          email: r.email,
          address: r.address,
          notes: r.notes,
          urgentPestOutbreak: r.urgentPestOutbreak,
          status: r.status === 'in_review' ? 'assigned' : r.status,
          rawStatus: r.status,
          assignedOfficerId: r.assignedOfficerId ? String(r.assignedOfficerId) : null,
          assignedAgentName: r.assignedAgentName || '',
          officerInstructions: r.officerInstructions || '',
          meetingUrl: r.meetingUrl || '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
      })
    } catch {
      return res.status(500).json({ message: 'Could not load consultation requests.' })
    }
  })

  router.get('/consultation-requests/:id/eligible-officers', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const doc = await ConsultationRequestModel.findById(id).lean()
      if (!doc) return res.status(404).json({ message: 'Not found.' })

      const excludeRequestId = doc.status !== 'pending' ? id : undefined
      const ctxBase = {
        date: doc.date,
        timeSlot: doc.timeSlot,
        district: doc.district,
        serviceType: doc.serviceType as 'Online service' | 'Onsite visit',
        category: doc.category,
        ...(excludeRequestId ? { excludeRequestId } : {}),
      }

      const officers = await AgriculturalOfficerModel.find({ active: true }).sort({ name: 1 }).lean()
      const eligible: Array<{
        id: string
        name: string
        openRequestCount: number
        maxConcurrentRequests: number
        availability: 'available' | 'busy'
      }> = []

      for (const o of officers) {
        const ok = await canAssignOfficerToSlot(o._id, ctxBase)
        if (!ok) continue
        const open = await countOpenAssignmentsForOfficer(o._id)
        eligible.push({
          id: String(o._id),
          name: o.name,
          openRequestCount: open,
          maxConcurrentRequests: o.maxConcurrentRequests,
          availability: open >= o.maxConcurrentRequests ? 'busy' : 'available',
        })
      }

      return res.json({ officers: eligible })
    } catch {
      return res.status(500).json({ message: 'Could not load eligible officers.' })
    }
  })

  router.get('/consultation-requests/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const r = await ConsultationRequestModel.findById(id).populate('assignedOfficerId').lean()
      if (!r) return res.status(404).json({ message: 'Not found.' })
      const off = r.assignedOfficerId as unknown as {
        _id: mongoose.Types.ObjectId
        name: string
        phone: string
        email: string
        specializations?: string[]
      } | null
      return res.json({
        request: {
          id: String(r._id),
          date: r.date,
          timeSlot: r.timeSlot,
          district: r.district,
          category: r.category,
          serviceType: r.serviceType,
          contactName: r.contactName,
          phone: r.phone,
          email: r.email,
          address: r.address,
          notes: r.notes,
          urgentPestOutbreak: r.urgentPestOutbreak,
          status: r.status,
          assignedAgentName: r.assignedAgentName || '',
          officerInstructions: r.officerInstructions || '',
          meetingUrl: r.meetingUrl || '',
          assignedOfficerId: off ? String(off._id) : null,
          officer: off
            ? {
                id: String(off._id),
                name: off.name,
                phone: off.phone,
                email: off.email || '',
                specializations: off.specializations ?? [],
              }
            : null,
          documents: (r.documents ?? []).map((d) => ({
            id: String(d._id),
            originalName: d.originalName,
            mimeType: d.mimeType,
            uploadedAt: d.uploadedAt,
          })),
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not load request.' })
    }
  })

  router.get('/consultation-requests/:id/documents/:docId/file', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      const docId = pid(req.params.docId)
      if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(docId)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const r = await ConsultationRequestModel.findById(id).lean()
      if (!r) return res.status(404).json({ message: 'Not found.' })
      const d = (r.documents ?? []).find((x) => String(x._id) === docId)
      if (!d) return res.status(404).json({ message: 'Document not found.' })
      const resolved = resolveConsultationDocumentFilePath(d.storageKey)
      if (!resolved.ok) return res.status(400).json({ message: 'Invalid path.' })
      if (!fs.existsSync(resolved.fullPath)) return res.status(404).json({ message: 'File missing.' })
      res.setHeader('Content-Type', d.mimeType)
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(d.originalName)}"`)
      return fs.createReadStream(resolved.fullPath).pipe(res)
    } catch {
      return res.status(500).json({ message: 'Could not read file.' })
    }
  })

  router.patch('/consultation-requests/:id/assign', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      const officerId = (req.body as { officerId?: string })?.officerId
      if (!mongoose.isValidObjectId(id) || typeof officerId !== 'string' || !mongoose.isValidObjectId(officerId)) {
        return res.status(400).json({ message: 'Invalid request or officer id.' })
      }
      const doc = await ConsultationRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })
      if (doc.status !== 'pending') {
        return res.status(400).json({ message: 'Only pending requests can be assigned.' })
      }

      const officer = await AgriculturalOfficerModel.findById(officerId).lean()
      if (!officer || !officer.active) {
        return res.status(400).json({ message: 'Invalid officer.' })
      }

      const ok = await canAssignOfficerToSlot(officerId, {
        date: doc.date,
        timeSlot: doc.timeSlot,
        district: doc.district,
        serviceType: doc.serviceType as 'Online service' | 'Onsite visit',
        category: doc.category,
      })
      if (!ok) {
        return res.status(409).json({
          message:
            'Officer is not available for this district, service type, slot, or capacity. Choose another officer or ask the farmer to reschedule.',
        })
      }

      doc.assignedOfficerId = officer._id
      doc.assignedAgentName = officer.name
      doc.status = 'assigned'
      await doc.save()

      void notifyUser(String(doc.userId), {
        kind: 'consultation_assigned',
        title: 'Officer assigned',
        body: `${doc.assignedAgentName} is assigned to your consultation on ${doc.date} (${doc.timeSlot}).`,
        link: '/services/my-consultation-requests',
      })

      return res.json({
        request: {
          id: String(doc._id),
          status: doc.status,
          assignedOfficerId: String(doc.assignedOfficerId),
          assignedAgentName: doc.assignedAgentName,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not assign.' })
    }
  })

  router.patch('/consultation-requests/:id/reassign', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      const officerId = (req.body as { officerId?: string })?.officerId
      if (!mongoose.isValidObjectId(id) || typeof officerId !== 'string' || !mongoose.isValidObjectId(officerId)) {
        return res.status(400).json({ message: 'Invalid request or officer id.' })
      }
      const doc = await ConsultationRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })
      if (!['assigned', 'in_progress', 'in_review'].includes(doc.status)) {
        return res.status(400).json({ message: 'Request cannot be reassigned in its current state.' })
      }

      const officer = await AgriculturalOfficerModel.findById(officerId).lean()
      if (!officer || !officer.active) {
        return res.status(400).json({ message: 'Invalid officer.' })
      }

      const ok = await canAssignOfficerToSlot(officerId, {
        date: doc.date,
        timeSlot: doc.timeSlot,
        district: doc.district,
        serviceType: doc.serviceType as 'Online service' | 'Onsite visit',
        category: doc.category,
        excludeRequestId: id,
      })
      if (!ok) {
        return res.status(409).json({ message: 'Officer is not available for this slot.' })
      }

      doc.assignedOfficerId = officer._id
      doc.assignedAgentName = officer.name
      if (doc.status === 'in_review') doc.status = 'assigned'
      await doc.save()

      void notifyUser(String(doc.userId), {
        kind: 'consultation_reassigned',
        title: 'Consultation reassigned',
        body: `Your consultation is now assigned to ${doc.assignedAgentName}.`,
        link: '/services/my-consultation-requests',
      })

      return res.json({
        request: {
          id: String(doc._id),
          status: doc.status,
          assignedOfficerId: String(doc.assignedOfficerId),
          assignedAgentName: doc.assignedAgentName,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not reassign.' })
    }
  })

  router.patch('/consultation-requests/:id/start', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const doc = await ConsultationRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })
      if (doc.status !== 'assigned' && doc.status !== 'in_review') {
        return res.status(400).json({ message: 'Only assigned requests can be marked in progress.' })
      }
      doc.status = 'in_progress'
      await doc.save()

      void notifyUser(String(doc.userId), {
        kind: 'consultation_in_progress',
        title: 'Consultation in progress',
        body: 'Your consultation is in progress.',
        link: '/services/my-consultation-requests',
      })

      return res.json({ request: { id: String(doc._id), status: doc.status } })
    } catch {
      return res.status(500).json({ message: 'Could not update status.' })
    }
  })

  router.patch('/consultation-requests/:id/complete', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const doc = await ConsultationRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })
      if (!['assigned', 'in_progress', 'in_review'].includes(doc.status)) {
        return res.status(400).json({ message: 'Request cannot be completed from this state.' })
      }
      doc.status = 'completed'
      await doc.save()

      void notifyUser(String(doc.userId), {
        kind: 'consultation_completed',
        title: 'Consultation completed',
        body: 'Your consultation has been marked as completed.',
        link: '/services/my-consultation-requests',
      })

      return res.json({ request: { id: String(doc._id), status: doc.status } })
    } catch {
      return res.status(500).json({ message: 'Could not complete request.' })
    }
  })

  router.patch('/consultation-requests/:id/fields', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid id.' })
      }
      const doc = await ConsultationRequestModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Request not found.' })
      const body = req.body as Record<string, unknown>
      if (typeof body.officerInstructions === 'string') {
        doc.officerInstructions = body.officerInstructions.trim()
      }
      if (typeof body.meetingUrl === 'string') {
        doc.meetingUrl = body.meetingUrl.trim()
      }
      await doc.save()
      return res.json({
        request: {
          id: String(doc._id),
          officerInstructions: doc.officerInstructions,
          meetingUrl: doc.meetingUrl,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update fields.' })
    }
  })
}
