#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/0bda4e8e3572490808b61a4dec19a8566757390fe1c23f5f3747e130ebfd3232/contract';
import endContract from '../../snapshots/0bda4e8e3572490808b61a4dec19a8566757390fe1c23f5f3747e130ebfd3232/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/9f3d3e64e982ab2156211a764070540b7b96944441f3ac0e1ee5e53022b9ddc3/contract';
import startContract from '../../snapshots/9f3d3e64e982ab2156211a764070540b7b96944441f3ac0e1ee5e53022b9ddc3/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';

const { sql: db, raw, contract } = postgres<End>({ contractJson: endContract });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'receipts',
        column: col('email_send', 'date', { codecRef: { codecId: 'pg/date-temporal@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'receipts',
        column: col('sms_sent', 'date', { codecRef: { codecId: 'pg/date-temporal@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'properties',
        column: col('stub', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(contract, 'backfill-properties-stub', {
        check: () =>
          db.public.properties
            .select('id')
            .where((f, fns) => fns.eq(f.stub, null))
            .limit(1),
        run: () =>
          raw.sql`
            UPDATE "public"."properties"
            SET "stub" = regexp_replace(lower(btrim("name")), '[[:space:]]+', '', 'g')
            WHERE "stub" IS NULL
          `.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'properties', column: 'stub' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'payments',
        constraint: 'payments_payment_method_check_91ad3fc1',
        expression:
          "\"payment_method\" IN ('CASH', 'BANK_TRANSFER', 'MPESA', 'CARD', 'CHEQUE', 'OTHER')",
      }),
      this.addUnique({
        schema: 'public',
        table: 'properties',
        constraint: 'properties_manager_id_stub_key',
        columns: ['manager_id', 'stub'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
