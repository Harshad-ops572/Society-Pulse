import { z } from 'zod';

/**
 * Returns true if a phone string is empty or a dummy placeholder such as "+91 00000 00000".
 */
export function isPlaceholderPhone(phone?: string | null): boolean {
  if (!phone) return true;
  const trimmed = phone.trim();
  if (!trimmed) return true;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return true;
  // Reject all-zero numbers (e.g., 0000000000 or 910000000000)
  const localDigits = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (/^0+$/.test(localDigits)) return true;
  return false;
}

/**
 * Validates Indian mobile numbers (+91 optional, starting 6-9, 10 digits),
 * Indian landlines (0 + STD + number, 10-11 digits), or short emergency codes (100, 101, 102, 108, 112).
 * Empty string is allowed for optional/unconfigured entries.
 */
export const indianPhoneSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val === '') return true;
      if (isPlaceholderPhone(val)) return false;
      const compact = val.replace(/[\s\-()]/g, '');
      const mobileRegex = /^(?:\+91|91)?[6-9]\d{9}$/;
      const landlineRegex = /^(?:\+91|91)?0\d{9,10}$/;
      const emergencyRegex = /^(?:100|101|102|108|112)$/;
      return mobileRegex.test(compact) || landlineRegex.test(compact) || emergencyRegex.test(compact);
    },
    {
      message: 'Enter a valid Indian phone number (e.g. +91 98765 43210, 022-26401234, or 100/101/112), or leave blank.',
    }
  );

export const helplineEntrySchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required').max(80),
  role: z.string().trim().min(1, 'Role or desk is required').max(80),
  phone: indianPhoneSchema,
});

export const settingsUpdateSchema = z.object({
  slaHours: z
    .object({
      critical: z.number().int().min(1).max(24),
      high: z.number().int().min(1).max(48),
      medium: z.number().int().min(2).max(96),
      low: z.number().int().min(4).max(168),
    })
    .optional(),
  categories: z.array(z.string().trim().min(1)).optional(),
  wings: z.array(z.string().trim().min(1)).optional(),
  societyName: z.string().trim().min(2, 'Society name is required').max(120).optional(),
  totalFlats: z.number().int().min(1).max(10000).optional(),
  helpline: z.array(helplineEntrySchema).max(12).optional(),
  resolvedArchiveDays: z.number().int().min(1).max(3650).optional(),
  resolvedDeleteAfterDays: z.number().int().min(1).max(3650).nullable().optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['admin', 'member']).default('member'),
  phone: indianPhoneSchema.optional().default(''),
});

export const complaintSubmitSchema = z.object({
  text: z.string().min(5, 'Complaint description must be at least 5 characters long'),
  wing: z.string().min(1, 'Wing is required'),
  flatNumber: z.string().min(1, 'Flat number is required'),
  commonArea: z.string().optional().default(''),
  residentName: z.string().min(2, 'Name must be at least 2 characters long'),
  phone: z.string().optional().default(''),
  photoUrl: z.string().optional().default(''),
  attachmentId: z.string().optional().default(''),
  voiceTranscript: z.string().optional().default(''),
  honeypot: z.string().max(0, 'Spam detected').optional().default(''),
  confirmedCategory: z
    .enum(['water', 'lift', 'parking', 'noise', 'cleaning', 'electrical', 'security', 'other'])
    .optional(),
  reportSeparately: z.boolean().optional(),
  idempotencyKey: z.string().optional(),
});

export const complaintUpdateSchema = z.object({
  status: z
    .enum(['new', 'triaged', 'assigned', 'in_progress', 'resolved', 'rejected', 'reopened'])
    .optional(),
  assignedTo: z.string().nullable().optional(),
  category: z
    .enum(['water', 'lift', 'parking', 'noise', 'cleaning', 'electrical', 'security', 'other'])
    .optional(),
  urgency: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  urgencyScore: z.number().min(0).max(100).optional(),
  internalNote: z.string().optional(),
  timelineNote: z.string().optional(),
  actorName: z.string().optional().default('Committee Member'),
});

export const residentCommentSchema = z.object({
  comment: z.string().min(2, 'Comment cannot be empty'),
  author: z.string().min(1, 'Author name is required'),
});

export const residentConfirmSchema = z.object({
  resolved: z.boolean(),
  feedback: z.string().optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
