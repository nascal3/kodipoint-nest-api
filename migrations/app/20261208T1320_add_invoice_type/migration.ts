#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/0bda4e8e3572490808b61a4dec19a8566757390fe1c23f5f3747e130ebfd3232/contract';
import startContract from '../../snapshots/0bda4e8e3572490808b61a4dec19a8566757390fe1c23f5f3747e130ebfd3232/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/19f633e8ea92dcfff74fab749a3311015796703a8e8c56203f3cf2eec8e8ac27/contract';
import endContract from '../../snapshots/19f633e8ea92dcfff74fab749a3311015796703a8e8c56203f3cf2eec8e8ac27/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'invoices',
        column: col('type', 'text', {
          notNull: true,
          default: lit('RENTAL'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'invoices',
        constraint: 'invoices_type_check_a29322ab',
        expression: "\"type\" IN ('RENTAL', 'DEPOSIT')",
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
