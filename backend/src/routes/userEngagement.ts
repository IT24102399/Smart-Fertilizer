import type { Router } from 'express'
import mongoose from 'mongoose'

import { requireUser } from '../middleware/requireUser'
import { FEEDBACK_TOPICS, UserFeedbackModel } from '../models/UserFeedback'
import { INQUIRY_CATEGORIES, UserInquiryModel } from '../models/UserInquiry'
import { UserReviewModel } from '../models/UserReview'
import { notifyAdmin } from '../services/notificationHelpers'

function pid(p: string | string[] | undefined): string {
  if (Array.isArray(p)) return p[0] ?? ''
  return typeof p === 'string' ? p : ''
}

function userObjectId(userId: string) {
  if (!mongoose.isValidObjectId(userId)) return null
  return new mongoose.Types.ObjectId(userId)
}

function mapFeedback(doc: {
  _id: mongoose.Types.ObjectId
  topic: string
  subject?: string
  message: string
  status: string
  adminNote?: string
  createdAt?: Date
  updatedAt?: Date
}) {
  return {
    id: String(doc._id),
    topic: doc.topic,
    subject: doc.subject ?? '',
    message: doc.message,
    status: doc.status,
    adminNote: doc.adminNote ?? '',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function mapInquiry(doc: {
  _id: mongoose.Types.ObjectId
  category?: string
  subject: string
  message: string
  status: string
  adminReply?: string
  createdAt?: Date
  updatedAt?: Date
}) {
  const cat =
    doc.category && INQUIRY_CATEGORIES.includes(doc.category as (typeof INQUIRY_CATEGORIES)[number])
      ? doc.category
      : 'other'
  return {
    id: String(doc._id),
    category: cat,
    subject: doc.subject,
    message: doc.message,
    status: doc.status,
    adminReply: doc.adminReply ?? '',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

function mapReview(doc: {
  _id: mongoose.Types.ObjectId
  rating: number
  title?: string
  message?: string
  status: string
  adminNote?: string
  createdAt?: Date
  updatedAt?: Date
}) {
  return {
    id: String(doc._id),
    rating: doc.rating,
    title: doc.title ?? '',
    message: doc.message ?? '',
    status: doc.status,
    adminNote: doc.adminNote ?? '',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export function attachUserEngagementRoutes(router: Router) {
  // —— Feedback ——
  router.post('/feedback', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const body = req.body as Record<string, unknown>
      const message = typeof body.message === 'string' ? body.message.trim() : ''
      const subject =
        typeof body.subject === 'string' ? body.subject.trim().slice(0, 200) : ''
      const topicRaw = typeof body.topic === 'string' ? body.topic.trim() : 'general'
      const topic = FEEDBACK_TOPICS.includes(topicRaw as (typeof FEEDBACK_TOPICS)[number])
        ? topicRaw
        : 'general'

      if (!message) return res.status(400).json({ message: 'Message is required.' })
      if (message.length > 8000) return res.status(400).json({ message: 'Message is too long.' })

      const doc = await UserFeedbackModel.create({
        userId: oid,
        topic,
        subject,
        message,
        status: 'submitted',
      })

      void notifyAdmin({
        kind: 'feedback_new',
        title: 'New customer feedback',
        body: subject ? `${topic}: ${subject}` : `New feedback — ${topic}.`,
        link: '/admin/engagement',
      })

      return res.status(201).json({ feedback: mapFeedback(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not save feedback.' })
    }
  })

  router.get('/feedback', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const rows = await UserFeedbackModel.find({ userId: oid }).sort({ createdAt: -1 }).lean()
      return res.json({ items: rows.map((r) => mapFeedback(r as Parameters<typeof mapFeedback>[0])) })
    } catch {
      return res.status(500).json({ message: 'Could not load feedback.' })
    }
  })

  router.get('/feedback/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserFeedbackModel.findOne({ _id: id, userId: oid }).lean()
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      return res.json({ feedback: mapFeedback(doc as Parameters<typeof mapFeedback>[0]) })
    } catch {
      return res.status(500).json({ message: 'Could not load feedback.' })
    }
  })

  router.patch('/feedback/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const uid = userObjectId(userId ?? '')
      if (!uid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserFeedbackModel.findOne({ _id: id, userId: uid })
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      if (doc.status !== 'submitted') {
        return res.status(400).json({ message: 'This feedback can no longer be edited.' })
      }

      const body = req.body as Record<string, unknown>
      if (typeof body.message === 'string') {
        const m = body.message.trim()
        if (!m) return res.status(400).json({ message: 'Message is required.' })
        if (m.length > 8000) return res.status(400).json({ message: 'Message is too long.' })
        doc.message = m
      }
      if (typeof body.topic === 'string') {
        const t = body.topic.trim()
        if (FEEDBACK_TOPICS.includes(t as (typeof FEEDBACK_TOPICS)[number])) {
          doc.topic = t as (typeof FEEDBACK_TOPICS)[number]
        }
      }
      if (typeof body.subject === 'string') {
        doc.subject = body.subject.trim().slice(0, 200)
      }

      await doc.save()
      return res.json({ feedback: mapFeedback(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not update feedback.' })
    }
  })

  router.delete('/feedback/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const uid = userObjectId(userId ?? '')
      if (!uid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const result = await UserFeedbackModel.deleteOne({ _id: id, userId: uid })
      if (result.deletedCount === 0) return res.status(404).json({ message: 'Not found.' })
      return res.sendStatus(204)
    } catch {
      return res.status(500).json({ message: 'Could not delete feedback.' })
    }
  })

  // —— Inquiries ——
  router.post('/inquiries', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const body = req.body as Record<string, unknown>
      const subject = typeof body.subject === 'string' ? body.subject.trim() : ''
      const message = typeof body.message === 'string' ? body.message.trim() : ''
      const categoryRaw = typeof body.category === 'string' ? body.category.trim() : 'other'
      const category = INQUIRY_CATEGORIES.includes(categoryRaw as (typeof INQUIRY_CATEGORIES)[number])
        ? categoryRaw
        : 'other'

      if (!subject) return res.status(400).json({ message: 'Subject is required.' })
      if (!message) return res.status(400).json({ message: 'Message is required.' })
      if (subject.length > 200) return res.status(400).json({ message: 'Subject is too long.' })
      if (message.length > 8000) return res.status(400).json({ message: 'Message is too long.' })

      const doc = await UserInquiryModel.create({
        userId: oid,
        category,
        subject,
        message,
        status: 'open',
      })

      void notifyAdmin({
        kind: 'inquiry_new',
        title: 'New customer inquiry',
        body: subject.length > 140 ? `${subject.slice(0, 137)}…` : subject,
        link: '/admin/engagement',
      })

      return res.status(201).json({ inquiry: mapInquiry(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not save inquiry.' })
    }
  })

  router.get('/inquiries', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const rows = await UserInquiryModel.find({ userId: oid }).sort({ createdAt: -1 }).lean()
      return res.json({ items: rows.map((r) => mapInquiry(r as Parameters<typeof mapInquiry>[0])) })
    } catch {
      return res.status(500).json({ message: 'Could not load inquiries.' })
    }
  })

  router.get('/inquiries/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserInquiryModel.findOne({ _id: id, userId: oid }).lean()
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      return res.json({ inquiry: mapInquiry(doc as Parameters<typeof mapInquiry>[0]) })
    } catch {
      return res.status(500).json({ message: 'Could not load inquiry.' })
    }
  })

  router.patch('/inquiries/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const uid = userObjectId(userId ?? '')
      if (!uid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserInquiryModel.findOne({ _id: id, userId: uid })
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      if (doc.status !== 'open') {
        return res.status(400).json({ message: 'This inquiry can no longer be edited.' })
      }

      const body = req.body as Record<string, unknown>
      if (typeof body.subject === 'string') {
        const s = body.subject.trim()
        if (!s) return res.status(400).json({ message: 'Subject is required.' })
        if (s.length > 200) return res.status(400).json({ message: 'Subject is too long.' })
        doc.subject = s
      }
      if (typeof body.message === 'string') {
        const m = body.message.trim()
        if (!m) return res.status(400).json({ message: 'Message is required.' })
        if (m.length > 8000) return res.status(400).json({ message: 'Message is too long.' })
        doc.message = m
      }
      if (typeof body.category === 'string') {
        const c = body.category.trim()
        if (INQUIRY_CATEGORIES.includes(c as (typeof INQUIRY_CATEGORIES)[number])) {
          doc.category = c as (typeof INQUIRY_CATEGORIES)[number]
        }
      }

      await doc.save()
      return res.json({ inquiry: mapInquiry(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not update inquiry.' })
    }
  })

  router.delete('/inquiries/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const uid = userObjectId(userId ?? '')
      if (!uid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const result = await UserInquiryModel.deleteOne({ _id: id, userId: uid })
      if (result.deletedCount === 0) return res.status(404).json({ message: 'Not found.' })
      return res.sendStatus(204)
    } catch {
      return res.status(500).json({ message: 'Could not delete inquiry.' })
    }
  })

  // —— Reviews ——
  router.post('/reviews', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const body = req.body as Record<string, unknown>
      const rating =
        typeof body.rating === 'number'
          ? body.rating
          : typeof body.rating === 'string'
            ? parseInt(body.rating, 10)
            : NaN
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : ''
      const message = typeof body.message === 'string' ? body.message.trim() : ''

      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ message: 'Rating must be between 1 and 5.' })
      }
      if (message.length > 8000) return res.status(400).json({ message: 'Message is too long.' })

      const doc = await UserReviewModel.create({
        userId: oid,
        rating: Math.round(rating),
        title,
        message,
        status: 'pending',
      })

      const r = Math.round(rating)
      void notifyAdmin({
        kind: 'review_new',
        title: 'New customer review',
        body: title ? `${r}★ — ${title}` : `${r}★ review submitted.`,
        link: '/admin/engagement',
      })

      return res.status(201).json({ review: mapReview(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not save review.' })
    }
  })

  router.get('/reviews', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })

      const rows = await UserReviewModel.find({ userId: oid }).sort({ createdAt: -1 }).lean()
      return res.json({ items: rows.map((r) => mapReview(r as Parameters<typeof mapReview>[0])) })
    } catch {
      return res.status(500).json({ message: 'Could not load reviews.' })
    }
  })

  router.get('/reviews/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const oid = userObjectId(userId ?? '')
      if (!oid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserReviewModel.findOne({ _id: id, userId: oid }).lean()
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      return res.json({ review: mapReview(doc as Parameters<typeof mapReview>[0]) })
    } catch {
      return res.status(500).json({ message: 'Could not load review.' })
    }
  })

  router.patch('/reviews/:id', requireUser, async (req, res) => {
    try {
      const userId = res.locals.user?.sub as string | undefined
      const uid = userObjectId(userId ?? '')
      if (!uid) return res.status(401).json({ message: 'Unauthorized.' })
      const id = pid(req.params.id)
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid id.' })

      const doc = await UserReviewModel.findOne({ _id: id, userId: uid })
      if (!doc) return res.status(404).json({ message: 'Not found.' })
      if (doc.status !== 'pending') {
        return res.status(400).json({ message: 'This review can no longer be edited.' })
      }

      const body = req.body as Record<string, unknown>
      if (body.rating !== undefined) {
        const rating =
          typeof body.rating === 'number'
            ? body.rating
            : typeof body.rating === 'string'
              ? parseInt(body.rating, 10)
              : NaN
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
          return res.status(400).json({ message: 'Rating must be between 1 and 5.' })
        }
        doc.rating = Math.round(rating)
      }
      if (typeof body.title === 'string') {
        doc.title = body.title.trim().slice(0, 120)
      }
      if (typeof body.message === 'string') {
        const m = body.message.trim()
        if (m.length > 8000) return res.status(400).json({ message: 'Message is too long.' })
        doc.message = m
      }

      await doc.save()
      return res.json({ review: mapReview(doc.toObject()) })
    } catch {
      return res.status(500).json({ message: 'Could not update review.' })
    }
  })
}
