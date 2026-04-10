import type { Router } from 'express'
import mongoose from 'mongoose'

import { requireAdmin } from '../middleware/requireAdmin'
import { FEEDBACK_STATUSES, UserFeedbackModel } from '../models/UserFeedback'
import { notifyUser } from '../services/notificationHelpers'
import { INQUIRY_STATUSES, UserInquiryModel } from '../models/UserInquiry'
import { REVIEW_STATUSES, UserReviewModel } from '../models/UserReview'

function parseSearchQ(raw: unknown, maxLen = 120) {
  if (typeof raw !== 'string') return ''
  return raw.trim().slice(0, maxLen)
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function pid(p: string | string[] | undefined): string {
  if (Array.isArray(p)) return p[0] ?? ''
  return typeof p === 'string' ? p : ''
}

function parsePage(raw: unknown) {
  const n = typeof raw === 'string' ? parseInt(raw, 10) : typeof raw === 'number' ? raw : 1
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1
}

function parseLimit(raw: unknown, max = 50) {
  const n = typeof raw === 'string' ? parseInt(raw, 10) : typeof raw === 'number' ? raw : 20
  if (!Number.isFinite(n) || n < 1) return 20
  return Math.min(Math.floor(n), max)
}

function countsFromAggregate(
  agg: Array<{ _id?: string | null; c?: number }>,
  statuses: readonly string[],
) {
  const countsByStatus: Record<string, number> = {}
  for (const s of statuses) countsByStatus[s] = 0
  for (const row of agg) {
    if (row._id != null && typeof row.c === 'number') countsByStatus[String(row._id)] = row.c
  }
  return countsByStatus
}

export function attachAdminEngagementRoutes(router: Router) {
  // —— Feedback ——
  router.get('/engagement/feedback', requireAdmin, async (req, res) => {
    try {
      const page = parsePage(req.query.page)
      const limit = parseLimit(req.query.limit)
      const status =
        typeof req.query.status === 'string' && FEEDBACK_STATUSES.includes(req.query.status as never)
          ? req.query.status
          : undefined
      const q = parseSearchQ(req.query.q)
      const sortOrder = req.query.sort === 'oldest' ? 1 : -1

      const filter: Record<string, unknown> = {}
      if (status) filter.status = status
      if (q) {
        const re = new RegExp(escapeRegex(q), 'i')
        filter.$or = [{ subject: re }, { message: re }]
      }

      const [total, rows, agg] = await Promise.all([
        UserFeedbackModel.countDocuments(filter),
        UserFeedbackModel.find(filter)
          .sort({ createdAt: sortOrder })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('userId', 'name email')
          .lean(),
        UserFeedbackModel.aggregate([{ $group: { _id: '$status', c: { $sum: 1 } } }]),
      ])
      const countsByStatus = countsFromAggregate(agg, FEEDBACK_STATUSES)

      return res.json({
        items: rows.map((r) => ({
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          topic: r.topic,
          subject: r.subject ?? '',
          message: r.message,
          status: r.status,
          adminNote: r.adminNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        total,
        page,
        limit,
        countsByStatus,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load feedback.' })
    }
  })

  router.get('/engagement/feedback/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const r = await UserFeedbackModel.findById(id).populate('userId', 'name email').lean()
      if (!r) return res.status(404).json({ message: 'Not found.' })
      return res.json({
        item: {
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          topic: r.topic,
          subject: r.subject ?? '',
          message: r.message,
          status: r.status,
          adminNote: r.adminNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not load feedback.' })
    }
  })

  router.patch('/engagement/feedback/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const doc = await UserFeedbackModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Not found.' })

      const prevNote = (doc.adminNote ?? '').trim()
      const prevStatus = doc.status

      const body = req.body as Record<string, unknown>
      if (typeof body.adminNote === 'string') {
        doc.adminNote = body.adminNote.trim().slice(0, 4000)
      }

      if ((doc.adminNote ?? '').trim().length > 0) {
        doc.status = 'read'
      } else if (typeof body.status === 'string' && FEEDBACK_STATUSES.includes(body.status as never)) {
        doc.status = body.status as (typeof FEEDBACK_STATUSES)[number]
      }

      await doc.save()

      const newNote = (doc.adminNote ?? '').trim()
      if (newNote && newNote !== prevNote) {
        void notifyUser(String(doc.userId), {
          kind: 'feedback_reply',
          title: 'Update on your feedback',
          body: 'The team left a note on your feedback. Open Feedback in your account to read it.',
          link: '/profile?section=feedback',
        })
      } else if (doc.status !== prevStatus) {
        void notifyUser(String(doc.userId), {
          kind: 'feedback_status',
          title: 'Feedback status updated',
          body: `Your feedback is now marked as ${doc.status}.`,
          link: '/profile?section=feedback',
        })
      }
      return res.json({
        item: {
          id: String(doc._id),
          userId: String(doc.userId),
          topic: doc.topic,
          subject: doc.subject ?? '',
          message: doc.message,
          status: doc.status,
          adminNote: doc.adminNote ?? '',
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update feedback.' })
    }
  })

  // —— Inquiries ——
  router.get('/engagement/inquiries', requireAdmin, async (req, res) => {
    try {
      const page = parsePage(req.query.page)
      const limit = parseLimit(req.query.limit)
      const status =
        typeof req.query.status === 'string' && INQUIRY_STATUSES.includes(req.query.status as never)
          ? req.query.status
          : undefined
      const q = parseSearchQ(req.query.q)
      const sortOrder = req.query.sort === 'oldest' ? 1 : -1

      const filter: Record<string, unknown> = {}
      if (status) filter.status = status
      if (q) {
        const re = new RegExp(escapeRegex(q), 'i')
        filter.$or = [{ subject: re }, { message: re }]
      }

      const [total, rows, agg] = await Promise.all([
        UserInquiryModel.countDocuments(filter),
        UserInquiryModel.find(filter)
          .sort({ createdAt: sortOrder })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('userId', 'name email')
          .lean(),
        UserInquiryModel.aggregate([{ $group: { _id: '$status', c: { $sum: 1 } } }]),
      ])
      const countsByStatus = countsFromAggregate(agg, INQUIRY_STATUSES)

      return res.json({
        items: rows.map((r) => ({
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          category: (r as { category?: string }).category ?? 'other',
          subject: r.subject,
          message: r.message,
          status: r.status,
          adminReply: r.adminReply ?? '',
          internalNote: r.internalNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        total,
        page,
        limit,
        countsByStatus,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load inquiries.' })
    }
  })

  router.get('/engagement/inquiries/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const r = await UserInquiryModel.findById(id).populate('userId', 'name email').lean()
      if (!r) return res.status(404).json({ message: 'Not found.' })
      return res.json({
        item: {
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          category: (r as { category?: string }).category ?? 'other',
          subject: r.subject,
          message: r.message,
          status: r.status,
          adminReply: r.adminReply ?? '',
          internalNote: r.internalNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not load inquiry.' })
    }
  })

  router.patch('/engagement/inquiries/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const doc = await UserInquiryModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Not found.' })

      const prevReply = (doc.adminReply ?? '').trim()
      const prevStatus = doc.status

      const body = req.body as Record<string, unknown>
      if (typeof body.adminReply === 'string') {
        doc.adminReply = body.adminReply.trim().slice(0, 8000)
      }
      if (typeof body.internalNote === 'string') {
        doc.internalNote = body.internalNote.trim().slice(0, 4000)
      }

      if ((doc.adminReply ?? '').trim().length > 0) {
        doc.status = 'resolved'
      } else if (typeof body.status === 'string' && INQUIRY_STATUSES.includes(body.status as never)) {
        doc.status = body.status as (typeof INQUIRY_STATUSES)[number]
      }

      await doc.save()

      const newReply = (doc.adminReply ?? '').trim()
      if (newReply && newReply !== prevReply) {
        void notifyUser(String(doc.userId), {
          kind: 'inquiry_reply',
          title: 'Reply to your inquiry',
          body: 'You have a reply from GoviSmart. Open Inquiries in your account.',
          link: '/profile?section=inquiries',
        })
      } else if (doc.status !== prevStatus) {
        void notifyUser(String(doc.userId), {
          kind: 'inquiry_status',
          title: 'Inquiry updated',
          body:
            doc.status === 'resolved'
              ? 'Your inquiry was marked resolved.'
              : 'Your inquiry status was updated.',
          link: '/profile?section=inquiries',
        })
      }
      return res.json({
        item: {
          id: String(doc._id),
          userId: String(doc.userId),
          category: doc.category ?? 'other',
          subject: doc.subject,
          message: doc.message,
          status: doc.status,
          adminReply: doc.adminReply ?? '',
          internalNote: doc.internalNote ?? '',
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update inquiry.' })
    }
  })

  // —— Reviews ——
  router.get('/engagement/reviews', requireAdmin, async (req, res) => {
    try {
      const page = parsePage(req.query.page)
      const limit = parseLimit(req.query.limit)
      const status =
        typeof req.query.status === 'string' && REVIEW_STATUSES.includes(req.query.status as never)
          ? req.query.status
          : undefined
      const q = parseSearchQ(req.query.q)
      const sortOrder = req.query.sort === 'oldest' ? 1 : -1

      const filter: Record<string, unknown> = {}
      if (status) filter.status = status
      if (q) {
        const re = new RegExp(escapeRegex(q), 'i')
        filter.$or = [{ title: re }, { message: re }]
      }

      const [total, rows, agg] = await Promise.all([
        UserReviewModel.countDocuments(filter),
        UserReviewModel.find(filter)
          .sort({ createdAt: sortOrder })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('userId', 'name email')
          .lean(),
        UserReviewModel.aggregate([{ $group: { _id: '$status', c: { $sum: 1 } } }]),
      ])
      const countsByStatus = countsFromAggregate(agg, REVIEW_STATUSES)

      return res.json({
        items: rows.map((r) => ({
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          rating: r.rating,
          title: r.title ?? '',
          message: r.message ?? '',
          status: r.status,
          adminNote: r.adminNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        total,
        page,
        limit,
        countsByStatus,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load reviews.' })
    }
  })

  router.get('/engagement/reviews/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const r = await UserReviewModel.findById(id).populate('userId', 'name email').lean()
      if (!r) return res.status(404).json({ message: 'Not found.' })
      return res.json({
        item: {
          id: String(r._id),
          userId: String(r.userId?._id ?? r.userId),
          userName: (r.userId as { name?: string } | null)?.name ?? '',
          userEmail: (r.userId as { email?: string } | null)?.email ?? '',
          rating: r.rating,
          title: r.title ?? '',
          message: r.message ?? '',
          status: r.status,
          adminNote: r.adminNote ?? '',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not load review.' })
    }
  })

  router.patch('/engagement/reviews/:id', requireAdmin, async (req, res) => {
    try {
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })
      const doc = await UserReviewModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Not found.' })

      const prevNote = (doc.adminNote ?? '').trim()
      const prevStatus = doc.status

      const body = req.body as Record<string, unknown>
      if (typeof body.status === 'string' && REVIEW_STATUSES.includes(body.status as never)) {
        doc.status = body.status as (typeof REVIEW_STATUSES)[number]
      }
      if (typeof body.adminNote === 'string') {
        doc.adminNote = body.adminNote.trim().slice(0, 4000)
      }

      await doc.save()

      const newNote = (doc.adminNote ?? '').trim()
      if (newNote && newNote !== prevNote) {
        void notifyUser(String(doc.userId), {
          kind: 'review_admin_note',
          title: 'Note on your review',
          body: 'The team added a note to your review. Open Ratings & reviews in your account.',
          link: '/profile?section=reviews',
        })
      } else if (doc.status !== prevStatus) {
        let reviewBody = 'Your review status was updated.'
        if (doc.status === 'published') reviewBody = 'Your review is now published.'
        if (doc.status === 'hidden') reviewBody = 'Your review was hidden from the public site.'
        void notifyUser(String(doc.userId), {
          kind: 'review_status',
          title: 'Review update',
          body: reviewBody,
          link: '/profile?section=reviews',
        })
      }
      return res.json({
        item: {
          id: String(doc._id),
          userId: String(doc.userId),
          rating: doc.rating,
          title: doc.title ?? '',
          message: doc.message ?? '',
          status: doc.status,
          adminNote: doc.adminNote ?? '',
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update review.' })
    }
  })
}
