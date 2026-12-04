import { Temporal } from '@js-temporal/polyfill';

vi.mock('@/database/database.service', () => ({
  DatabaseService: class {},
}));

import { ReportsService } from './reports.service';

const queryResult = (rows: unknown[]) => ({
  all: vi.fn(async () => rows),
  first: vi.fn(async () => rows[0]),
});

describe('ReportsService.getTotalRentOwedReport', () => {
  const managerId = 'manager-1';
  const property = {
    id: 'property-1',
    name: 'Sunset Court',
    addressLine1: '1 Main St',
    city: 'Nairobi',
    currency: 'KES',
  };

  const invoice = (
    id: string,
    status: string,
    dueDate: string,
    balanceDue: string,
  ) => ({
    id,
    propertyId: property.id,
    status,
    balanceDue,
    issueDate: Temporal.PlainDate.from('2026-11-15'),
    dueDate: Temporal.PlainDate.from(dueDate),
  });

  const buildService = (invoices: unknown[]) => {
    const prisma = {
      db: {
        orm: {
          public: {
            Invoice: { where: vi.fn(() => queryResult(invoices)) },
            Property: { where: vi.fn(() => queryResult([property])) },
            PropertyUnit: { where: vi.fn(() => queryResult([])) },
          },
        },
      },
    };

    return new ReportsService(prisma as never);
  };

  beforeEach(() => {
    vi.spyOn(Temporal.Now, 'plainDateISO').mockReturnValue(
      Temporal.PlainDate.from('2026-12-04'),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('counts outstanding balances past their due date as overdue regardless of stored status', async () => {
    const service = buildService([
      invoice('issued-past-due', 'ISSUED', '2026-12-01', '750.00'),
      invoice('partial-past-due', 'PARTIALLY_PAID', '2026-11-30', '200.00'),
      invoice('marked-overdue', 'OVERDUE', '2026-11-20', '50.00'),
      invoice('due-today', 'ISSUED', '2026-12-04', '300.00'),
      invoice('partial-not-due', 'PARTIALLY_PAID', '2026-12-10', '100.00'),
    ]);

    const report = await service.getTotalRentOwedReport(managerId, {
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
    });

    expect(report.monthlyOverdueTotals).toEqual([
      { month: '2026-11', total: '1000.00' },
    ]);
    expect(report.monthlyUnpaidTotals).toEqual([
      { month: '2026-11', total: '400.00' },
    ]);
    expect(report.monthlyTotals).toEqual([
      { month: '2026-11', total: '1400.00' },
    ]);
  });
});
