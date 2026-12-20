#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/19f633e8ea92dcfff74fab749a3311015796703a8e8c56203f3cf2eec8e8ac27/contract';
import startContract from '../../snapshots/19f633e8ea92dcfff74fab749a3311015796703a8e8c56203f3cf2eec8e8ac27/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/8d7aab5a39a175c49a9a57f9bb852e2ec87a26ef70275ffa70199d7779e8edaf/contract';
import endContract from '../../snapshots/8d7aab5a39a175c49a9a57f9bb852e2ec87a26ef70275ffa70199d7779e8edaf/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'invoice_balance_transfers',
        constraint: 'invoice_balance_transfers_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'invoices',
        constraint: 'invoices_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'payment_allocations',
        constraint: 'payment_allocations_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'payments',
        constraint: 'payments_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'properties',
        constraint: 'properties_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'property_charges',
        constraint: 'property_charges_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'property_units',
        constraint: 'property_units_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'receipts',
        constraint: 'receipts_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'tenancies',
        constraint: 'tenancies_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'tenants',
        constraint: 'tenants_manager_id_fkey',
        kind: 'foreignKey',
      }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'billing_address' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'billing_email' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'billing_phone' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'organization' }),
      this.dropColumn({ schema: 'public', table: 'users', column: 'role' }),
      this.createTable({
        schema: 'public',
        table: 'organization_member_permissions',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('member_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('permission', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'organization_members',
        columns: [
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('is_owner', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('organization_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'organization_members_status_check_ee520df2',
            "\"status\" IN ('ACTIVE', 'INACTIVE')",
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'organizations',
        columns: [
          col('billing_address', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('billing_email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('billing_phone', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz', {
            notNull: true,
            default: fn('now()'),
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('office_address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('owner_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-temporal@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'organizations_status_check_ee520df2',
            "\"status\" IN ('ACTIVE', 'INACTIVE')",
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'organization_member_permissions',
        constraint: 'organization_member_permissions_member_id_permission_key',
        columns: ['member_id', 'permission'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'organization_members',
        constraint: 'organization_members_organization_id_user_id_key',
        columns: ['organization_id', 'user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'organization_member_permissions',
        index: 'organization_member_permissions_member_id_idx_10d5a0e2',
        columns: ['member_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'organization_members',
        index: 'organization_members_organization_id_idx_1a5cd3f5',
        columns: ['organization_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'organization_members',
        index: 'organization_members_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'organizations',
        index: 'organizations_owner_id_idx_ade9f347',
        columns: ['owner_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'organization_member_permissions',
        foreignKey: {
          name: 'organization_member_permissions_member_id_fkey',
          columns: ['member_id'],
          references: { schema: 'public', table: 'organization_members', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'organization_members',
        foreignKey: {
          name: 'organization_members_organization_id_fkey',
          columns: ['organization_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'organization_members',
        foreignKey: {
          name: 'organization_members_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'organizations',
        foreignKey: {
          name: 'organizations_owner_id_fkey',
          columns: ['owner_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'invoice_balance_transfers',
        foreignKey: {
          name: 'invoice_balance_transfers_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'invoices',
        foreignKey: {
          name: 'invoices_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'payment_allocations',
        foreignKey: {
          name: 'payment_allocations_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'payments',
        foreignKey: {
          name: 'payments_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'properties',
        foreignKey: {
          name: 'properties_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'property_charges',
        foreignKey: {
          name: 'property_charges_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'property_units',
        foreignKey: {
          name: 'property_units_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'receipts',
        foreignKey: {
          name: 'receipts_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'tenancies',
        foreignKey: {
          name: 'tenancies_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'tenants',
        foreignKey: {
          name: 'tenants_manager_id_fkey',
          columns: ['manager_id'],
          references: { schema: 'public', table: 'organizations', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
