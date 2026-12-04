#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/820dd9565d47791c0c23cb6f1b8d24dd69d59d05b1a751c91e3f9c1a59294e84/contract';
import startContract from '../../snapshots/820dd9565d47791c0c23cb6f1b8d24dd69d59d05b1a751c91e3f9c1a59294e84/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/9f3d3e64e982ab2156211a764070540b7b96944441f3ac0e1ee5e53022b9ddc3/contract';
import endContract from '../../snapshots/9f3d3e64e982ab2156211a764070540b7b96944441f3ac0e1ee5e53022b9ddc3/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropColumn({ schema: 'public', table: 'properties', column: 'monthly_rent' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
