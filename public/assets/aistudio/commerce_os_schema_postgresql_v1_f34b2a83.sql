-- ============================================================================
-- COMMERCE OS — PostgreSQL / Supabase initial schema
-- Version: 1.0 | Date: 2026-12-10
-- Scope: MVP commercial operations for small shops in Cameroon (XAF).
--
-- IMPORTANT:
-- 1. Run in a DEVELOPMENT Supabase project first, using Supabase migrations.
-- 2. This migration establishes tables, constraints, indexes and read policies.
-- 3. Financial posting (sales, purchase receiving, payments, cash closing,
--    stock adjustments) must be implemented as SECURITY DEFINER RPC functions
--    with server-side permission checks and atomic transactions. Do not let
--    clients write directly to immutable financial ledgers.
-- 4. Never expose SUPABASE_SERVICE_ROLE_KEY to the browser.
-- 5. Review the RLS test cases and customize privileges before production.
-- ============================================================================

begin;

create extension if not exists pgcrypto;

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.business_role as enum ('owner','manager','cashier','stock_manager','accountant');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.membership_status as enum ('invited','active','suspended','removed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.document_status as enum ('draft','posted','void');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.stock_movement_type as enum (
    'opening','purchase_in','sale_out','sale_return_in','purchase_return_out',
    'adjustment_in','adjustment_out','transfer_in','transfer_out'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('cash','mtn_momo','orange_money','bank_transfer','card','other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_direction as enum ('inflow','outflow');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_purpose as enum (
    'sale_payment','customer_collection','purchase_payment','supplier_payment',
    'expense_payment','refund','cash_adjustment'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.cash_session_status as enum ('open','closed','reopened_for_review');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sync_event_status as enum ('queued','processing','posted','conflict','rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_category_kind as enum ('operating','owner_withdrawal','asset_purchase','debt_repayment','other');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- COMMON TRIGGER
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- IDENTITY AND TENANCY
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_path text,
  preferred_language text not null default 'fr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  business_type text,
  phone text,
  email text,
  address text,
  city text,
  country_code char(2) not null default 'CM',
  currency_code char(3) not null default 'XAF' check (currency_code = 'XAF'),
  timezone text not null default 'Africa/Douala',
  status text not null default 'active' check (status in ('active','suspended','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_user_id)
);

create table if not exists public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.business_role not null,
  status public.membership_status not null default 'invited',
  invited_by uuid references auth.users(id),
  invited_at timestamptz,
  accepted_at timestamptz,
  suspended_at timestamptz,
  permission_overrides jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id),
  unique (business_id, id)
);

create table if not exists public.business_branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  name text not null,
  phone text,
  address text,
  city text,
  is_main boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code),
  unique (business_id, id)
);

create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, branch_id, code),
  unique (business_id, id),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id) on delete cascade
);

-- Explicit branch assignment for team members. Owners, managers and accountants
-- are treated as business-wide roles by private.can_access_branch().
create table if not exists public.business_membership_branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  membership_id uuid not null,
  branch_id uuid not null,
  created_at timestamptz not null default now(),
  unique (business_id, membership_id, branch_id),
  foreign key (business_id, membership_id)
    references public.business_memberships(business_id, id) on delete cascade,
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- CATALOGUE
-- ---------------------------------------------------------------------------
create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  parent_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, parent_id)
    references public.product_categories(business_id, id) on delete restrict
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid,
  sku text,
  barcode text,
  name text not null check (length(trim(name)) between 1 and 180),
  description text,
  image_path text,
  base_unit text not null default 'unité',
  sale_price numeric(18,2) not null default 0 check (sale_price >= 0),
  purchase_cost numeric(18,4) not null default 0 check (purchase_cost >= 0),
  min_stock_qty numeric(18,3) not null default 0 check (min_stock_qty >= 0),
  allow_fractional_qty boolean not null default false,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, category_id)
    references public.product_categories(business_id, id) on delete restrict
);

create unique index if not exists products_business_sku_uq
  on public.products (business_id, lower(sku)) where sku is not null;
create unique index if not exists products_business_barcode_uq
  on public.products (business_id, barcode) where barcode is not null;
create index if not exists products_business_name_idx
  on public.products (business_id, lower(name));

-- ---------------------------------------------------------------------------
-- CUSTOMERS AND SUPPLIERS
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_code text,
  full_name text not null,
  phone text,
  email text,
  address text,
  credit_limit numeric(18,2),
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, customer_code),
  check (credit_limit is null or credit_limit >= 0)
);
create index if not exists customers_business_name_idx
  on public.customers (business_id, lower(full_name));
create index if not exists customers_business_phone_idx
  on public.customers (business_id, phone) where phone is not null;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  supplier_code text,
  name text not null,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, supplier_code)
);
create index if not exists suppliers_business_name_idx
  on public.suppliers (business_id, lower(name));

-- ---------------------------------------------------------------------------
-- CASH SESSION HEADER (must exist before sales/payments)
-- ---------------------------------------------------------------------------
create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  register_id uuid not null,
  opened_by uuid not null references auth.users(id),
  closed_by uuid references auth.users(id),
  status public.cash_session_status not null default 'open',
  opening_float numeric(18,2) not null default 0 check (opening_float >= 0),
  expected_cash numeric(18,2),
  counted_cash numeric(18,2),
  variance numeric(18,2),
  opening_note text,
  closing_note text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, register_id)
    references public.cash_registers(business_id, id),
  check ((status = 'open' and closed_at is null) or (status <> 'open'))
);
create unique index if not exists cash_sessions_one_open_per_register
  on public.cash_sessions (business_id, register_id)
  where status = 'open';
create index if not exists cash_sessions_branch_date_idx
  on public.cash_sessions (business_id, branch_id, opened_at desc);

-- ---------------------------------------------------------------------------
-- SALES AND PURCHASES
-- ---------------------------------------------------------------------------
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  sale_no text not null,
  customer_id uuid,
  cash_session_id uuid,
  status public.document_status not null default 'draft',
  sale_date timestamptz not null default now(),
  subtotal numeric(18,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(18,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(18,2) not null default 0 check (tax_total >= 0),
  grand_total numeric(18,2) not null default 0 check (grand_total >= 0),
  paid_total numeric(18,2) not null default 0 check (paid_total >= 0),
  balance_due numeric(18,2) not null default 0 check (balance_due >= 0),
  note text,
  created_by uuid not null references auth.users(id),
  posted_by uuid references auth.users(id),
  posted_at timestamptz,
  voided_by uuid references auth.users(id),
  voided_at timestamptz,
  void_reason text,
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, sale_no),
  unique (business_id, idempotency_key),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, customer_id)
    references public.customers(business_id, id),
  foreign key (business_id, cash_session_id)
    references public.cash_sessions(business_id, id),
  check (paid_total + balance_due = grand_total),
  check ((status = 'posted' and posted_at is not null) or status <> 'posted')
);
create index if not exists sales_business_date_idx
  on public.sales (business_id, sale_date desc);
create index if not exists sales_customer_date_idx
  on public.sales (business_id, customer_id, sale_date desc)
  where customer_id is not null;

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  sale_id uuid not null,
  product_id uuid not null,
  product_name_snapshot text not null,
  sku_snapshot text,
  quantity numeric(18,3) not null check (quantity > 0),
  unit_snapshot text not null,
  unit_price numeric(18,2) not null check (unit_price >= 0),
  discount_amount numeric(18,2) not null default 0 check (discount_amount >= 0),
  unit_cost_snapshot numeric(18,4) not null default 0 check (unit_cost_snapshot >= 0),
  tax_amount numeric(18,2) not null default 0 check (tax_amount >= 0),
  line_total numeric(18,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, sale_id)
    references public.sales(business_id, id) on delete restrict,
  foreign key (business_id, product_id)
    references public.products(business_id, id) on delete restrict
);
create index if not exists sale_items_sale_idx on public.sale_items (business_id, sale_id);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  supplier_id uuid,
  purchase_no text not null,
  supplier_invoice_no text,
  status public.document_status not null default 'draft',
  purchase_date timestamptz not null default now(),
  subtotal numeric(18,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(18,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(18,2) not null default 0 check (tax_total >= 0),
  extra_costs numeric(18,2) not null default 0 check (extra_costs >= 0),
  grand_total numeric(18,2) not null default 0 check (grand_total >= 0),
  paid_total numeric(18,2) not null default 0 check (paid_total >= 0),
  balance_due numeric(18,2) not null default 0 check (balance_due >= 0),
  note text,
  created_by uuid not null references auth.users(id),
  received_by uuid references auth.users(id),
  received_at timestamptz,
  posted_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, purchase_no),
  unique (business_id, idempotency_key),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, supplier_id)
    references public.suppliers(business_id, id),
  check (paid_total + balance_due = grand_total)
);
create index if not exists purchases_business_date_idx
  on public.purchases (business_id, purchase_date desc);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  purchase_id uuid not null,
  product_id uuid not null,
  product_name_snapshot text not null,
  quantity_received numeric(18,3) not null check (quantity_received > 0),
  unit_snapshot text not null,
  unit_cost numeric(18,4) not null check (unit_cost >= 0),
  discount_amount numeric(18,2) not null default 0 check (discount_amount >= 0),
  tax_amount numeric(18,2) not null default 0 check (tax_amount >= 0),
  line_total numeric(18,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, purchase_id)
    references public.purchases(business_id, id) on delete restrict,
  foreign key (business_id, product_id)
    references public.products(business_id, id) on delete restrict
);
create index if not exists purchase_items_purchase_idx
  on public.purchase_items (business_id, purchase_id);

-- ---------------------------------------------------------------------------
-- EXPENSES
-- ---------------------------------------------------------------------------
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  kind public.expense_category_kind not null default 'operating',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, name)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  category_id uuid not null,
  cash_session_id uuid,
  expense_no text not null,
  title text not null,
  description text,
  amount numeric(18,2) not null check (amount > 0),
  payment_method public.payment_method not null,
  expense_date timestamptz not null default now(),
  receipt_path text,
  status public.document_status not null default 'posted',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, expense_no),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, category_id)
    references public.expense_categories(business_id, id),
  foreign key (business_id, cash_session_id)
    references public.cash_sessions(business_id, id),
  check ((payment_method = 'cash' and cash_session_id is not null) or payment_method <> 'cash')
);
create index if not exists expenses_business_date_idx
  on public.expenses (business_id, expense_date desc);

-- ---------------------------------------------------------------------------
-- STOCK LEDGER AND BALANCES
-- ---------------------------------------------------------------------------
create table if not exists public.stock_balances (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  product_id uuid not null,
  qty_on_hand numeric(18,3) not null default 0,
  avg_unit_cost numeric(18,4) not null default 0 check (avg_unit_cost >= 0),
  updated_at timestamptz not null default now(),
  unique (business_id, branch_id, product_id),
  unique (business_id, id),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, product_id)
    references public.products(business_id, id)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  product_id uuid not null,
  movement_type public.stock_movement_type not null,
  qty_delta numeric(18,3) not null check (qty_delta <> 0),
  unit_cost numeric(18,4) not null default 0 check (unit_cost >= 0),
  reference_type text not null,
  reference_id uuid,
  reason text,
  idempotency_key uuid,
  created_by uuid not null references auth.users(id),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, idempotency_key),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, product_id)
    references public.products(business_id, id)
);
create index if not exists stock_movements_product_date_idx
  on public.stock_movements (business_id, branch_id, product_id, occurred_at desc);
create index if not exists stock_movements_reference_idx
  on public.stock_movements (business_id, reference_type, reference_id);

-- ---------------------------------------------------------------------------
-- PAYMENTS AND THIRD-PARTY LEDGERS
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  cash_session_id uuid,
  direction public.payment_direction not null,
  purpose public.payment_purpose not null,
  method public.payment_method not null,
  amount numeric(18,2) not null check (amount > 0),
  payment_date timestamptz not null default now(),
  external_reference text,
  sale_id uuid,
  purchase_id uuid,
  customer_id uuid,
  supplier_id uuid,
  expense_id uuid,
  refund_of_payment_id uuid,
  note text,
  status text not null default 'posted' check (status in ('pending','posted','void')),
  created_by uuid not null references auth.users(id),
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, idempotency_key),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, cash_session_id)
    references public.cash_sessions(business_id, id),
  foreign key (business_id, sale_id)
    references public.sales(business_id, id),
  foreign key (business_id, purchase_id)
    references public.purchases(business_id, id),
  foreign key (business_id, customer_id)
    references public.customers(business_id, id),
  foreign key (business_id, supplier_id)
    references public.suppliers(business_id, id),
  foreign key (business_id, expense_id)
    references public.expenses(business_id, id),
  foreign key (business_id, refund_of_payment_id)
    references public.payments(business_id, id),
  check (
    (method = 'cash' and cash_session_id is not null)
    or method <> 'cash'
  ),
  check (
    (purpose = 'sale_payment' and direction = 'inflow' and sale_id is not null)
    or (purpose = 'customer_collection' and direction = 'inflow' and customer_id is not null)
    or (purpose = 'purchase_payment' and direction = 'outflow' and purchase_id is not null)
    or (purpose = 'supplier_payment' and direction = 'outflow' and supplier_id is not null)
    or (purpose = 'expense_payment' and direction = 'outflow' and expense_id is not null)
    or (purpose = 'refund' and sale_id is not null and direction = 'outflow')
    or (purpose = 'cash_adjustment')
  )
);
create index if not exists payments_business_date_idx
  on public.payments (business_id, payment_date desc);
create index if not exists payments_customer_idx
  on public.payments (business_id, customer_id, payment_date desc)
  where customer_id is not null;
create index if not exists payments_supplier_idx
  on public.payments (business_id, supplier_id, payment_date desc)
  where supplier_id is not null;

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id uuid not null,
  sale_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, payment_id)
    references public.payments(business_id, id) on delete restrict,
  foreign key (business_id, sale_id)
    references public.sales(business_id, id) on delete restrict,
  unique (business_id, payment_id, sale_id)
);

create table if not exists public.supplier_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  payment_id uuid not null,
  purchase_id uuid not null,
  amount numeric(18,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, payment_id)
    references public.payments(business_id, id) on delete restrict,
  foreign key (business_id, purchase_id)
    references public.purchases(business_id, id) on delete restrict,
  unique (business_id, payment_id, purchase_id)
);

create table if not exists public.customer_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  customer_id uuid not null,
  entry_type text not null check (entry_type in ('sale_debit','payment_credit','credit_note','adjustment_debit','adjustment_credit')),
  source_type text not null,
  source_id uuid not null,
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, customer_id)
    references public.customers(business_id, id),
  check (not (debit > 0 and credit > 0)),
  check (debit > 0 or credit > 0)
);
create unique index if not exists customer_ledger_source_uq
  on public.customer_ledger_entries (business_id, customer_id, source_type, source_id, entry_type);
create index if not exists customer_ledger_customer_date_idx
  on public.customer_ledger_entries (business_id, customer_id, created_at desc);

create table if not exists public.supplier_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  supplier_id uuid not null,
  entry_type text not null check (entry_type in ('purchase_credit','payment_debit','debit_note','adjustment_credit','adjustment_debit')),
  source_type text not null,
  source_id uuid not null,
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, supplier_id)
    references public.suppliers(business_id, id),
  check (not (debit > 0 and credit > 0)),
  check (debit > 0 or credit > 0)
);
create unique index if not exists supplier_ledger_source_uq
  on public.supplier_ledger_entries (business_id, supplier_id, source_type, source_id, entry_type);
create index if not exists supplier_ledger_supplier_date_idx
  on public.supplier_ledger_entries (business_id, supplier_id, created_at desc);

-- ---------------------------------------------------------------------------
-- CASH MOVEMENTS
-- ---------------------------------------------------------------------------
create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  branch_id uuid not null,
  cash_session_id uuid not null,
  direction public.payment_direction not null,
  movement_type text not null,
  amount numeric(18,2) not null check (amount > 0),
  payment_id uuid,
  expense_id uuid,
  reference_type text,
  reference_id uuid,
  reason text,
  created_by uuid not null references auth.users(id),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, branch_id)
    references public.business_branches(business_id, id),
  foreign key (business_id, cash_session_id)
    references public.cash_sessions(business_id, id),
  foreign key (business_id, payment_id)
    references public.payments(business_id, id),
  foreign key (business_id, expense_id)
    references public.expenses(business_id, id)
);
create index if not exists cash_movements_session_idx
  on public.cash_movements (business_id, cash_session_id, occurred_at);

-- ---------------------------------------------------------------------------
-- AUDIT, SETTINGS, AND OFFLINE SYNC
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  reason text,
  changed_fields jsonb not null default '{}'::jsonb,
  request_id text,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now(),
  unique (business_id, id)
);
create index if not exists audit_logs_business_date_idx
  on public.audit_logs (business_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (business_id, entity_type, entity_id, created_at desc);

create table if not exists public.business_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  allow_negative_stock boolean not null default false,
  default_discount_limit numeric(5,2) not null default 0 check (default_discount_limit between 0 and 100),
  require_customer_for_credit boolean not null default true,
  require_reason_for_stock_adjustment boolean not null default true,
  require_reason_for_sale_void boolean not null default true,
  receipt_footer text,
  settings_json jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id),
  device_id uuid not null,
  client_event_id uuid not null,
  event_type text not null,
  payload_hash text not null,
  payload jsonb not null,
  status public.sync_event_status not null default 'queued',
  server_entity_type text,
  server_entity_id uuid,
  result jsonb not null default '{}'::jsonb,
  failure_code text,
  failure_message text,
  client_occurred_at timestamptz,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (business_id, client_event_id),
  unique (business_id, id)
);
create index if not exists sync_events_status_idx
  on public.sync_events (business_id, status, received_at);

-- ---------------------------------------------------------------------------
-- UPDATED_AT TRIGGERS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','businesses','business_memberships','business_branches','cash_registers',
    'product_categories','products','customers','suppliers','cash_sessions','sales',
    'purchases','expense_categories','expenses','business_settings'
  ] loop
    execute format('drop trigger if exists %I on public.%I', 'trg_'||t||'_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()', 'trg_'||t||'_updated_at', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- ACCESS HELPERS (keep in non-exposed schema)
-- ---------------------------------------------------------------------------
create or replace function private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.has_business_role(
  p_business_id uuid,
  p_allowed_roles public.business_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_allowed_roles)
  );
$$;

create or replace function private.can_access_branch(
  p_business_id uuid,
  p_branch_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        m.role in ('owner','manager','accountant')
        or exists (
          select 1 from public.business_membership_branches mb
          where mb.business_id = m.business_id
            and mb.membership_id = m.id
            and mb.branch_id = p_branch_id
        )
      )
  );
$$;

revoke all on function private.is_business_member(uuid) from public;
revoke all on function private.has_business_role(uuid, public.business_role[]) from public;
revoke all on function private.can_access_branch(uuid, uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.has_business_role(uuid, public.business_role[]) to authenticated;
grant execute on function private.can_access_branch(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS ENABLEMENT
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','businesses','business_memberships','business_branches','cash_registers','business_membership_branches',
    'product_categories','products','customers','suppliers','cash_sessions','sales',
    'sale_items','purchases','purchase_items','expense_categories','expenses',
    'stock_balances','stock_movements','payments','payment_allocations',
    'supplier_payment_allocations','customer_ledger_entries','supplier_ledger_entries',
    'cash_movements','audit_logs','business_settings','sync_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Explicit table privileges. Authenticated users read through RLS.
-- Direct writes on operational ledgers are intentionally withheld; implement
-- controlled SECURITY DEFINER RPCs for atomic posting operations.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select on public.businesses, public.business_memberships, public.business_branches,
  public.cash_registers, public.business_membership_branches, public.product_categories, public.products,
  public.customers, public.suppliers, public.cash_sessions, public.sales, public.sale_items,
  public.purchases, public.purchase_items, public.expense_categories, public.expenses,
  public.stock_balances, public.stock_movements, public.payments, public.payment_allocations,
  public.supplier_payment_allocations, public.customer_ledger_entries,
  public.supplier_ledger_entries, public.cash_movements, public.audit_logs,
  public.business_settings, public.sync_events to authenticated;

-- Profiles: user reads and updates only own profile. (Update requires grant.)
grant update (full_name, phone, avatar_path, preferred_language) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Businesses and membership visibility.
create policy businesses_select_member on public.businesses
  for select to authenticated using (private.is_business_member(id));
create policy memberships_select_member on public.business_memberships
  for select to authenticated using (private.is_business_member(business_id));
create policy membership_branches_select_member on public.business_membership_branches
  for select to authenticated using (private.is_business_member(business_id));

-- Tenant-scoped read policies.
do $$
declare t text;
begin
  foreach t in array array[
    'business_branches','cash_registers','product_categories','products','customers','suppliers',
    'expense_categories','business_settings'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_business_member(business_id))',
      t||'_select_member', t
    );
  end loop;
end $$;


-- Branch-scoped and role-scoped read policies for operational records.
create policy stock_balances_select_branch on public.stock_balances
  for select to authenticated using (private.can_access_branch(business_id, branch_id));
create policy cash_sessions_select_scope on public.cash_sessions
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (opened_by = (select auth.uid()) and private.can_access_branch(business_id, branch_id))
  );
create policy sales_select_scope on public.sales
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (created_by = (select auth.uid()) and private.can_access_branch(business_id, branch_id))
  );
create policy sale_items_select_scope on public.sale_items
  for select to authenticated using (
    exists (
      select 1 from public.sales s
      where s.business_id = sale_items.business_id and s.id = sale_items.sale_id
    )
  );
create policy purchases_select_scope on public.purchases
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (private.has_business_role(business_id, array['stock_manager']::public.business_role[])
        and private.can_access_branch(business_id, branch_id))
  );
create policy purchase_items_select_scope on public.purchase_items
  for select to authenticated using (
    exists (
      select 1 from public.purchases p
      where p.business_id = purchase_items.business_id and p.id = purchase_items.purchase_id
    )
  );
create policy expenses_select_scope on public.expenses
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (created_by = (select auth.uid()) and private.can_access_branch(business_id, branch_id))
  );
create policy stock_movements_select_scope on public.stock_movements
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (private.has_business_role(business_id, array['stock_manager']::public.business_role[])
        and private.can_access_branch(business_id, branch_id))
  );
create policy payments_select_scope on public.payments
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (created_by = (select auth.uid())
        and purpose in ('sale_payment','customer_collection')
        and private.can_access_branch(business_id, branch_id))
  );
create policy payment_allocations_select_scope on public.payment_allocations
  for select to authenticated using (
    exists (select 1 from public.payments p
      where p.business_id = payment_allocations.business_id and p.id = payment_allocations.payment_id)
  );
create policy supplier_allocations_select_scope on public.supplier_payment_allocations
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
  );
create policy customer_ledger_select_scope on public.customer_ledger_entries
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
  );
create policy supplier_ledger_select_scope on public.supplier_ledger_entries
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
  );
create policy cash_movements_select_scope on public.cash_movements
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
    or (created_by = (select auth.uid()) and private.can_access_branch(business_id, branch_id))
  );

create policy audit_logs_select_privileged on public.audit_logs
  for select to authenticated using (
    private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[])
  );
create policy sync_events_select_actor_or_manager on public.sync_events
  for select to authenticated using (
    actor_user_id = (select auth.uid())
    or private.has_business_role(business_id, array['owner','manager']::public.business_role[])
  );

-- Direct CRUD policies for relatively low-risk reference data.
-- All transactional posting tables remain read-only to authenticated users.
grant insert, update, delete on public.business_branches, public.cash_registers, public.business_membership_branches,
  public.product_categories, public.products, public.customers, public.suppliers,
  public.expense_categories, public.business_settings to authenticated;

create policy membership_branches_insert_managers on public.business_membership_branches
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));
create policy membership_branches_delete_managers on public.business_membership_branches
  for delete to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));

create policy branches_insert_managers on public.business_branches
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));
create policy branches_update_managers on public.business_branches
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));
create policy branches_delete_owner on public.business_branches
  for delete to authenticated using (private.has_business_role(business_id, array['owner']::public.business_role[]));

create policy registers_insert_managers on public.cash_registers
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));
create policy registers_update_managers on public.cash_registers
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));
create policy registers_delete_owner on public.cash_registers
  for delete to authenticated using (private.has_business_role(business_id, array['owner']::public.business_role[]));

create policy categories_insert_managers on public.product_categories
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]));
create policy categories_update_managers on public.product_categories
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]));
create policy categories_delete_owner_manager on public.product_categories
  for delete to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));

create policy products_insert_managers on public.products
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]));
create policy products_update_managers on public.products
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.business_role[]));
create policy products_delete_owner_manager on public.products
  for delete to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));

create policy customers_insert_team on public.customers
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager','cashier','accountant']::public.business_role[]));
create policy customers_update_team on public.customers
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager','cashier','accountant']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','cashier','accountant']::public.business_role[]));
create policy customers_delete_owner_manager on public.customers
  for delete to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));

create policy suppliers_insert_managers on public.suppliers
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]));
create policy suppliers_update_managers on public.suppliers
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]));
create policy suppliers_delete_owner_manager on public.suppliers
  for delete to authenticated using (private.has_business_role(business_id, array['owner','manager']::public.business_role[]));

create policy expense_categories_insert_managers on public.expense_categories
  for insert to authenticated with check (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]));
create policy expense_categories_update_managers on public.expense_categories
  for update to authenticated using (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','accountant']::public.business_role[]));
create policy expense_categories_delete_owner on public.expense_categories
  for delete to authenticated using (private.has_business_role(business_id, array['owner']::public.business_role[]));

create policy settings_select_member on public.business_settings
  for select to authenticated using (private.is_business_member(business_id));
create policy settings_insert_owner on public.business_settings
  for insert to authenticated with check (private.has_business_role(business_id, array['owner']::public.business_role[]));
create policy settings_update_owner on public.business_settings
  for update to authenticated using (private.has_business_role(business_id, array['owner']::public.business_role[]))
  with check (private.has_business_role(business_id, array['owner']::public.business_role[]));

-- Ensure no anonymous read/write path exists.
revoke all on schema private from anon;
revoke all on all functions in schema private from anon;

commit;

-- ============================================================================
-- REQUIRED SERVER-SIDE RPCS TO ADD IN FOLLOW-UP MIGRATIONS
-- ============================================================================
-- public.create_business_with_owner(...)
-- public.post_sale(p_business_id, p_branch_id, p_cash_session_id,
--                  p_customer_id, p_lines, p_payments, p_idempotency_key)
-- public.receive_purchase(...)
-- public.collect_customer_payment(...)
-- public.pay_supplier(...)
-- public.post_expense(...)
-- public.adjust_stock(...)
-- public.close_cash_session(...)
-- public.void_sale(...)
-- public.process_sync_event(...)
--
-- Every RPC must:
-- * verify auth.uid() is present;
-- * verify active membership and role using private.has_business_role;
-- * validate business_id / branch_id / referenced entities;
-- * lock stock_balances rows in stable product_id order (SELECT ... FOR UPDATE);
-- * recompute totals and limits on the server;
-- * write document + lines + ledgers + projections + audit in one transaction;
-- * enforce idempotency_key uniqueness;
-- * use SET search_path = '' if SECURITY DEFINER and schema-qualify all objects;
-- * REVOKE EXECUTE from PUBLIC and grant only to authenticated where appropriate.
