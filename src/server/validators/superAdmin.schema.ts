/**
 * Zod schemas for Super Admin CRUD, manual user/workspace onboarding,
 * manual payment collection, and subscription/trial extension.
 */

import { BillingStatus, TenantPlan, TenantStatus, UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";

export const MANUAL_PAYMENT_METHODS = [
  "UPI",
  "BANK_TRANSFER",
  "CASH",
  "CARD",
  "CHEQUE",
  "MANUAL_ADJUSTMENT",
] as const;

export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

const optionalTrimmed = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined));

export const manualPaymentInputSchema = z.object({
  amount: z.coerce.number().min(0).max(10_000_000),
  currency: z.string().trim().min(3).max(3).default("INR"),
  paymentMethod: z.enum(MANUAL_PAYMENT_METHODS).default("UPI"),
  referenceNumber: optionalTrimmed(120),
  notes: optionalTrimmed(500),
});

export const createTenantSchema = z.object({
  name: z.string().trim().min(1, "Workspace name is required").max(150),
  slug: optionalTrimmed(100),
  businessEmail: z
    .string()
    .trim()
    .email("Enter a valid business email")
    .max(255)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v.toLowerCase() : undefined)),
  phone: optionalTrimmed(30),
  website: optionalTrimmed(500),
  industry: optionalTrimmed(120),
  plan: z.nativeEnum(TenantPlan).default(TenantPlan.STARTER),
  status: z.nativeEnum(TenantStatus).default(TenantStatus.ACTIVE),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
  owner: z
    .object({
      firstName: z.string().trim().min(1, "Owner first name is required").max(100),
      lastName: z.string().trim().min(1, "Owner last name is required").max(100),
      email: z.string().trim().toLowerCase().email("Valid owner email required").max(255),
      password: z.string().min(8, "Password must be at least 8 characters").max(128),
      phone: optionalTrimmed(30),
    })
    .optional(),
  manualPayment: manualPaymentInputSchema.optional(),
});

export const updateTenantSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  slug: z.string().trim().min(1).max(100).optional(),
  businessEmail: z
    .string()
    .trim()
    .email("Enter a valid business email")
    .max(255)
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  phone: z.string().trim().max(30).nullable().optional().or(z.literal("").transform(() => null)),
  website: z.string().trim().max(500).nullable().optional().or(z.literal("").transform(() => null)),
  industry: z.string().trim().max(120).nullable().optional().or(z.literal("").transform(() => null)),
  status: z.nativeEnum(TenantStatus).optional(),
  plan: z.nativeEnum(TenantPlan).optional(),
  billingStatus: z.nativeEnum(BillingStatus).optional(),
  subscriptionEndAt: z.string().nullable().optional(),
  trialEndsAt: z.string().nullable().optional(),
});

export const collectManualPaymentSchema = z.object({
  plan: z.nativeEnum(TenantPlan),
  amount: z.coerce.number().min(0).max(10_000_000),
  currency: z.string().trim().min(3).max(3).default("INR"),
  paymentMethod: z.enum(MANUAL_PAYMENT_METHODS).default("UPI"),
  referenceNumber: optionalTrimmed(120),
  durationDays: z.coerce.number().int().min(1).max(3650).default(30),
  notes: optionalTrimmed(500),
  extendFromCurrent: z.boolean().default(true),
  activateWorkspace: z.boolean().default(true),
});

export const extendPlanSchema = z
  .object({
    extendDays: z.coerce.number().int().min(1).max(3650).optional(),
    newEndDate: z.string().trim().optional(),
    target: z.enum(["auto", "subscription", "trial"]).default("auto"),
    reason: optionalTrimmed(300),
  })
  .refine((d) => Boolean(d.extendDays) || Boolean(d.newEndDate), {
    message: "Provide either extendDays or newEndDate",
  });

export const createUserSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: z.string().trim().min(1, "Last name is required").max(100),
    email: z.string().trim().toLowerCase().email("Valid email required").max(255),
    password: z.string().min(8, "Password must be at least 8 characters").max(128),
    phone: optionalTrimmed(30),
    role: z.nativeEnum(UserRole).default(UserRole.TENANT_OWNER),
    status: z.nativeEnum(UserStatus).default(UserStatus.ACTIVE),
    tenantId: z.string().trim().optional(),
    newWorkspace: z
      .object({
        name: z.string().trim().min(1, "Workspace name is required").max(150),
        industry: optionalTrimmed(120),
        website: optionalTrimmed(500),
        phone: optionalTrimmed(30),
        plan: z.nativeEnum(TenantPlan).default(TenantPlan.STARTER),
        durationDays: z.coerce.number().int().min(1).max(3650).optional(),
      })
      .optional(),
  })
  .refine((d) => Boolean(d.tenantId) || Boolean(d.newWorkspace), {
    message: "Select an existing workspace or provide newWorkspace details",
  });

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().toLowerCase().email("Valid email required").max(255).optional(),
  phone: z.string().trim().max(30).nullable().optional().or(z.literal("").transform(() => null)),
  role: z.nativeEnum(UserRole).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  tenantId: z.string().trim().min(1).optional(),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  unlock: z.boolean().optional(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type CollectManualPaymentInput = z.infer<typeof collectManualPaymentSchema>;
export type ExtendPlanInput = z.infer<typeof extendPlanSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
