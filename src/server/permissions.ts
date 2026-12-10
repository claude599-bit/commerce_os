import { and, eq, ilike } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  businessMembershipBranches,
  businessMemberships,
  businessSettings,
  users,
} from '../db/schema.ts';

export type BusinessRole = 'owner' | 'manager' | 'cashier' | 'stock_manager' | 'accountant';

export interface EffectivePermissions {
  role: BusinessRole;
  canViewDashboard: boolean;
  canManageCatalog: boolean;
  canSell: boolean;
  canGrantCredit: boolean;
  maxCreditXaf: number | null;
  maxDiscountPct: number;
  canVoidSale: boolean;
  canReceivePurchase: boolean;
  canAdjustStock: boolean;
  canRecordExpense: boolean;
  maxPettyCashExpenseXaf: number | null;
  canCloseAnyCashSession: boolean;
  canCloseOwnCashSession: boolean;
  canManageTeam: boolean;
  canExportReports: boolean;
  canConfigureBusiness: boolean;
  allowedBranchIds: string[] | null; // null = all branches
}

export class ForbiddenError extends Error {
  statusCode = 403;
}

export class BusinessValidationError extends Error {
  statusCode = 400;
  code: string;
  constructor(message: string, code = 'VALIDATION_ERROR') {
    super(message);
    this.code = code;
  }
}

export class ConflictError extends Error {
  statusCode = 409;
  code: string;
  constructor(message: string, code = 'CONFLICT') {
    super(message);
    this.code = code;
  }
}

/**
 * Atomic upsert of authenticated Firebase user + automatic acceptance of pending invitations matching email.
 */
export async function getOrCreateUser(uid: string, email: string, fullName?: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const [userRow] = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      fullName: fullName || normalizedEmail.split('@')[0],
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        updatedAt: new Date(),
      },
    })
    .returning();

  // Auto-link any pending invitations for this email
  if (normalizedEmail) {
    await db
      .update(businessMemberships)
      .set({
        userId: userRow.id,
        status: 'active',
        acceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          ilike(businessMemberships.invitedEmail, normalizedEmail),
          eq(businessMemberships.status, 'invited'),
        ),
      );
  }

  return userRow;
}

export function computeEffectivePermissions(
  role: BusinessRole,
  overrides: Record<string, unknown>,
  defaultDiscountLimit: number,
  allowedBranchIds: string[] | null,
): EffectivePermissions {
  const numOverride = (key: string, fallback: number | null): number | null => {
    const val = overrides[key];
    return typeof val === 'number' && !Number.isNaN(val) ? val : fallback;
  };
  const boolOverride = (key: string, fallback: boolean): boolean => {
    const val = overrides[key];
    return typeof val === 'boolean' ? val : fallback;
  };

  switch (role) {
    case 'owner':
      return {
        role,
        canViewDashboard: true,
        canManageCatalog: true,
        canSell: true,
        canGrantCredit: true,
        maxCreditXaf: null,
        maxDiscountPct: 100,
        canVoidSale: true,
        canReceivePurchase: true,
        canAdjustStock: true,
        canRecordExpense: true,
        maxPettyCashExpenseXaf: null,
        canCloseAnyCashSession: true,
        canCloseOwnCashSession: true,
        canManageTeam: true,
        canExportReports: true,
        canConfigureBusiness: true,
        allowedBranchIds: null,
      };
    case 'manager':
      return {
        role,
        canViewDashboard: boolOverride('canViewDashboard', true),
        canManageCatalog: true,
        canSell: true,
        canGrantCredit: boolOverride('canGrantCredit', true),
        maxCreditXaf: numOverride('maxCreditXaf', 500000),
        maxDiscountPct: numOverride('maxDiscountPct', Math.max(defaultDiscountLimit, 20)) ?? 20,
        canVoidSale: boolOverride('canVoidSale', true),
        canReceivePurchase: true,
        canAdjustStock: boolOverride('canAdjustStock', true),
        canRecordExpense: true,
        maxPettyCashExpenseXaf: numOverride('maxPettyCashExpenseXaf', null),
        canCloseAnyCashSession: true,
        canCloseOwnCashSession: true,
        canManageTeam: boolOverride('canManageTeam', true),
        canExportReports: boolOverride('canExportReports', true),
        canConfigureBusiness: false,
        allowedBranchIds: null,
      };
    case 'cashier':
      return {
        role,
        canViewDashboard: false,
        canManageCatalog: false,
        canSell: true,
        canGrantCredit: boolOverride('canGrantCredit', true),
        maxCreditXaf: numOverride('maxCreditXaf', 50000),
        maxDiscountPct: numOverride('maxDiscountPct', Math.min(defaultDiscountLimit, 5)) ?? 5,
        canVoidSale: boolOverride('canVoidSale', false),
        canReceivePurchase: false,
        canAdjustStock: false,
        canRecordExpense: boolOverride('canRecordExpense', true),
        maxPettyCashExpenseXaf: numOverride('maxPettyCashExpenseXaf', 25000),
        canCloseAnyCashSession: false,
        canCloseOwnCashSession: true,
        canManageTeam: false,
        canExportReports: false,
        canConfigureBusiness: false,
        allowedBranchIds,
      };
    case 'stock_manager':
      return {
        role,
        canViewDashboard: false,
        canManageCatalog: true,
        canSell: false,
        canGrantCredit: false,
        maxCreditXaf: 0,
        maxDiscountPct: 0,
        canVoidSale: false,
        canReceivePurchase: true,
        canAdjustStock: boolOverride('canAdjustStock', true),
        canRecordExpense: false,
        maxPettyCashExpenseXaf: 0,
        canCloseAnyCashSession: false,
        canCloseOwnCashSession: false,
        canManageTeam: false,
        canExportReports: boolOverride('canExportReports', true),
        canConfigureBusiness: false,
        allowedBranchIds,
      };
    case 'accountant':
      return {
        role,
        canViewDashboard: true,
        canManageCatalog: false,
        canSell: false,
        canGrantCredit: false,
        maxCreditXaf: 0,
        maxDiscountPct: 0,
        canVoidSale: false,
        canReceivePurchase: false,
        canAdjustStock: false,
        canRecordExpense: false,
        maxPettyCashExpenseXaf: 0,
        canCloseAnyCashSession: false,
        canCloseOwnCashSession: false,
        canManageTeam: false,
        canExportReports: true,
        canConfigureBusiness: false,
        allowedBranchIds: null,
      };
  }
}

export async function requireBusinessAccess(
  userId: string,
  businessId: string,
  branchId?: string,
) {
  const [membership] = await db
    .select()
    .from(businessMemberships)
    .where(
      and(
        eq(businessMemberships.businessId, businessId),
        eq(businessMemberships.userId, userId),
        eq(businessMemberships.status, 'active'),
      ),
    );

  if (!membership) {
    throw new ForbiddenError('Accès refusé à cette entreprise.');
  }

  const [settingsRow] = await db
    .select()
    .from(businessSettings)
    .where(eq(businessSettings.businessId, businessId));

  const assignedBranches = await db
    .select()
    .from(businessMembershipBranches)
    .where(
      and(
        eq(businessMembershipBranches.businessId, businessId),
        eq(businessMembershipBranches.membershipId, membership.id),
      ),
    );

  const allowedBranchIds =
    assignedBranches.length > 0 ? assignedBranches.map((b) => b.branchId) : null;

  if (
    branchId &&
    !['owner', 'manager', 'accountant'].includes(membership.role) &&
    allowedBranchIds !== null &&
    !allowedBranchIds.includes(branchId)
  ) {
    throw new ForbiddenError('Accès refusé à cet établissement.');
  }

  const defaultDiscount = settingsRow ? Number(settingsRow.defaultDiscountLimit) : 10;
  const permissions = computeEffectivePermissions(
    membership.role as BusinessRole,
    (membership.permissionOverrides || {}) as Record<string, unknown>,
    defaultDiscount,
    allowedBranchIds,
  );

  return {
    membership,
    settings: settingsRow ?? null,
    permissions,
  };
}
