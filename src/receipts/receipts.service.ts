import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { DatabaseService } from '@/database/database.service';
import { ListReceiptsDto } from './dto/list-receipts.dto';
import { PaymentStatus } from '@/payments/dto/create-payment.dto';
import { generateReceiptNumber } from '@/common/utils/receipt-number.util';
import { money } from '@/common/utils/money.util';
import { Temporal } from '@js-temporal/polyfill';
import { and, or } from '@prisma/orm-postgres/orm-client';
import Decimal from 'decimal.js';

@Injectable()
export class ReceiptsService {
  private readonly logger = new Logger(ReceiptsService.name);

  constructor(private readonly prisma: DatabaseService) {}

  /**
   * Create receipts for a completed payment.
   *
   * One receipt is produced per payment allocation so a single
   * payment covering several invoices yields one receipt per
   * invoice/period. Allocations that already have a receipt are
   * skipped, which keeps this endpoint idempotent.
   */
  async createForPayment(managerId: string, paymentId: string) {
    return this.prisma.db.transaction(async (tx) => {
      const payment = await tx.orm.public.Payment.where({
        id: paymentId,
        managerId,
      }).first();

      if (!payment) {
        this.logger.warn(
          `Receipt creation failed: paymentId=${paymentId} managerId=${managerId} not found`,
        );
        throw new NotFoundException('Payment not found');
      }

      if (payment.status !== PaymentStatus.SUCCESSFUL) {
        this.logger.warn(
          `Receipt creation rejected: paymentId=${paymentId} status=${payment.status} is not SUCCESSFUL`,
        );
        throw new ConflictException(
          'A receipt can only be created for a successful payment',
        );
      }

      const allocations = await tx.orm.public.PaymentAllocation.where({
        managerId,
        paymentId,
      }).all();

      const existingReceipts = await tx.orm.public.Receipt.where({
        managerId,
        paymentId,
      }).all();

      const receiptedAllocationIds = new Set(
        existingReceipts
          .map((receipt: any) => receipt.paymentAllocationId)
          .filter(Boolean),
      );

      if (!allocations.length) {
        if (existingReceipts.length) {
          return Promise.all(
            existingReceipts.map((receipt: any) =>
              this.getReceiptById(managerId, receipt.id),
            ),
          );
        }

        const receipt = await tx.orm.public.Receipt.create({
          managerId,
          paymentId,
          amount: payment.amount,
          receiptNumber: generateReceiptNumber(),
          issuedAt: Temporal.Now.instant(),
        });

        return [await this.getReceiptById(managerId, receipt.id)];
      }

      const results = [];

      for (const allocation of allocations) {
        if (receiptedAllocationIds.has(allocation.id)) {
          const existing = existingReceipts.find(
            (receipt: any) => receipt.paymentAllocationId === allocation.id,
          );

          if (existing) {
            results.push(await this.getReceiptById(managerId, existing.id));
          }

          continue;
        }

        const receipt = await tx.orm.public.Receipt.create({
          managerId,
          paymentId,
          paymentAllocationId: allocation.id,
          amount: allocation.amount,
          receiptNumber: generateReceiptNumber(),
          issuedAt: Temporal.Now.instant(),
        });

        results.push(await this.getReceiptById(managerId, receipt.id));
      }

      /*
       * Receipts without an allocation certify unallocated payment
       * balance carried forward as tenant credit.
       */
      const allocatedTotal = allocations.reduce(
        (total: Decimal, allocation: any) =>
          total.plus(money(allocation.amount)),
        new Decimal(0),
      );

      const remainder = money(payment.amount).minus(allocatedTotal);
      const remainderReceipts = existingReceipts.filter(
        (receipt: any) => !receipt.paymentAllocationId,
      );

      if (remainder.greaterThan(0) && !remainderReceipts.length) {
        const receipt = await tx.orm.public.Receipt.create({
          managerId,
          paymentId,
          amount: remainder.toFixed(2),
          receiptNumber: generateReceiptNumber(),
          issuedAt: Temporal.Now.instant(),
          notes: 'Unallocated payment balance carried forward',
        });

        remainderReceipts.push(receipt);
      }

      for (const receipt of remainderReceipts) {
        results.push(await this.getReceiptById(managerId, receipt.id));
      }

      this.logger.log(
        `Receipts created for payment: paymentId=${paymentId} managerId=${managerId} count=${results.length}`,
      );

      return results;
    });
  }

  /**
   * Find one receipt owned by the authenticated manager.
   */
  async findOne(managerId: string, receiptId: string) {
    return this.getReceiptById(managerId, receiptId);
  }

  /**
   * Find all receipts issued for a payment.
   */
  async findByPayment(managerId: string, paymentId: string) {
    const payment = await this.prisma.db.orm.public.Payment.where({
      id: paymentId,
      managerId,
    }).first();

    if (!payment) {
      this.logger.warn(
        `Receipts lookup failed: paymentId=${paymentId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Payment not found');
    }

    const receipts = await this.prisma.db.orm.public.Receipt.where({
      managerId,
      paymentId,
    }).all();

    if (!receipts.length) {
      this.logger.warn(`No receipts found for paymentId=${paymentId}`);
      throw new NotFoundException('No receipts found for this payment');
    }

    const results = await this.getReceiptsByIds(managerId, receipts);

    return results;
  }

  /**
   * List receipts owned by the authenticated manager.
   */
  async findAll(
    managerId: string,
    query: ListReceiptsDto,
  ): Promise<{
    data: unknown[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const issuedFrom = this.parseDateBound(query.fromDate, false);
    const issuedToExclusive = this.parseDateBound(query.toDate, true);
    const search = query.search?.trim();

    const searchTenantIds = search
      ? (
          await this.prisma.db.orm.public.Tenant.where((tenant) =>
            and(
              tenant.managerId.eq(managerId),
              or(
                tenant.firstName.ilike(`%${search}%`),
                tenant.lastName.ilike(`%${search}%`),
              ),
            ),
          ).all()
        ).map((tenant) => tenant.id)
      : [];

    /*
     * Receipts resolve their invoice through the payment
     * allocation when present, otherwise through the invoice
     * the payment was recorded against. Collect both id sets
     * up front so the receipt filter only needs scalar fields.
     */
    let invoiceAllocationIds: string[] = [];
    let invoicePaymentIds: string[] = [];

    if (query.invoiceId) {
      const invoiceId = query.invoiceId;
      const [allocations, invoicePayments] = await Promise.all([
        this.prisma.db.orm.public.PaymentAllocation.where((allocation) =>
          and(
            allocation.managerId.eq(managerId),
            allocation.invoiceId.eq(invoiceId),
          ),
        ).all(),
        this.prisma.db.orm.public.Payment.where((payment) =>
          and(
            payment.managerId.eq(managerId),
            payment.invoiceId.eq(invoiceId),
          ),
        ).all(),
      ]);

      invoiceAllocationIds = allocations.map((allocation: any) => allocation.id);
      invoicePaymentIds = invoicePayments.map((payment: any) => payment.id);

      if (!invoiceAllocationIds.length && !invoicePaymentIds.length) {
        return {
          data: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: page > 1,
          },
        };
      }
    }

    const receiptFilters = (receipt: any) =>
      and(
        receipt.managerId.eq(managerId),
        ...(issuedFrom ? [receipt.issuedAt.gte(issuedFrom)] : []),
        ...(issuedToExclusive ? [receipt.issuedAt.lt(issuedToExclusive)] : []),
        ...(query.invoiceId
          ? [
              or(
                ...(invoiceAllocationIds.length
                  ? [receipt.paymentAllocationId.in(invoiceAllocationIds)]
                  : []),
                ...(invoicePaymentIds.length
                  ? [
                      and(
                        receipt.paymentAllocationId.isNull(),
                        receipt.paymentId.in(invoicePaymentIds),
                      ),
                    ]
                  : []),
              ),
            ]
          : []),
        ...(search
          ? [
              or(
                receipt.receiptNumber.ilike(`%${search}%`),
                ...(searchTenantIds.length
                  ? [
                      receipt.payment.some((payment: any) =>
                        payment.tenantId.in(searchTenantIds),
                      ),
                    ]
                  : []),
              ),
            ]
          : []),
      );

    const [receipts, total] = await Promise.all([
      this.prisma.db.orm.public.Receipt.where(receiptFilters)
        .orderBy((receipt) => receipt.createdAt.desc())
        .offset(skip)
        .limit(limit)
        .all(),
      this.prisma.db.orm.public.Receipt.where(receiptFilters).aggregate(
        (aggregate) => ({ total: aggregate.count() }),
      ),
    ]);

    const data = await this.getReceiptsByIds(managerId, receipts);

    const totalPages = Math.ceil(Number(total.total) / limit);
    const hasNextPage = page < totalPages;
    const hasPreviousPage = page > 1;

    return {
      data,
      pagination: {
        page,
        limit,
        total: Number(total.total),
        totalPages,
        hasNextPage,
        hasPreviousPage,
      },
    };
  }

  /**
   * Convert a YYYY-MM-DD query bound into a UTC instant.
   *
   * fromDate maps to the start of that day (inclusive);
   * toDate maps to the start of the next day so the
   * comparison can stay exclusive.
   */
  private parseDateBound(
    value: string | undefined,
    exclusiveNextDay: boolean,
  ): Temporal.Instant | undefined {
    if (!value) {
      return undefined;
    }

    try {
      let date = Temporal.PlainDate.from(value.slice(0, 10));

      if (exclusiveNextDay) {
        date = date.add({ days: 1 });
      }

      return date.toZonedDateTime('UTC').toInstant();
    } catch {
      throw new BadRequestException(`Invalid date: ${value}`);
    }
  }

  /**
   * Prepare receipt data for PDF generation or delivery.
   */
  async getForDocument(managerId: string, receiptId: string) {
    const receipt = await this.getReceiptById(managerId, receiptId);

    return {
      ...receipt,
      payment: receipt.payment,
      paymentAllocation: receipt.paymentAllocation,
      invoice: receipt.invoice,
      tenant: receipt.tenant,
      property: receipt.property,
      tenancy: receipt.tenancy,
      propertyUnit: receipt.propertyUnit,
      allocations: receipt.allocations,
    };
  }

  /**
   * Batch-load receipts with their related records.
   *
   * Same hydration shape as getReceiptById() but fetches
   * each relation once for the whole set instead of per
   * receipt.
   */
  private async getReceiptsByIds(managerId: string, receipts: any[]) {
    if (!receipts.length) {
      return [];
    }

    const paymentIds = [...new Set(receipts.map((r: any) => r.paymentId))];
    const allocationIds = [
      ...new Set(
        receipts
          .map((r: any) => r.paymentAllocationId)
          .filter((id: any) => Boolean(id)),
      ),
    ];

    const [payments, receiptAllocations, paymentAllocations] =
      await Promise.all([
        this.prisma.db.orm.public.Payment.where((payment) =>
          and(payment.managerId.eq(managerId), payment.id.in(paymentIds)),
        ).all(),
        allocationIds.length
          ? this.prisma.db.orm.public.PaymentAllocation.where((allocation) =>
              and(
                allocation.managerId.eq(managerId),
                allocation.id.in(allocationIds),
              ),
            ).all()
          : [],
        this.prisma.db.orm.public.PaymentAllocation.where((allocation) =>
          and(
            allocation.managerId.eq(managerId),
            allocation.paymentId.in(paymentIds),
          ),
        ).all(),
      ]);

    const paymentById = new Map(payments.map((p: any) => [p.id, p]));
    const receiptAllocationById = new Map(
      receiptAllocations.map((a: any) => [a.id, a]),
    );

    /*
     * Receipts linked to an allocation resolve their invoice
     * through it. Legacy receipts fall back to the invoice the
     * payment was recorded against.
     */
    const invoiceIds = new Set<string>();

    for (const receipt of receipts) {
      const payment = paymentById.get(receipt.paymentId);

      if (!payment) {
        throw new NotFoundException('Receipt payment not found');
      }

      const allocation = receipt.paymentAllocationId
        ? receiptAllocationById.get(receipt.paymentAllocationId)
        : null;

      invoiceIds.add(allocation ? allocation.invoiceId : payment.invoiceId);
    }

    const tenantIds = [...new Set(payments.map((p: any) => p.tenantId))];
    const propertyIds = [...new Set(payments.map((p: any) => p.propertyId))];

    const [invoices, tenants, properties] = await Promise.all([
      this.prisma.db.orm.public.Invoice.where((invoice) =>
        and(invoice.managerId.eq(managerId), invoice.id.in([...invoiceIds])),
      ).all(),
      tenantIds.length
        ? this.prisma.db.orm.public.Tenant.where((tenant) =>
            and(tenant.managerId.eq(managerId), tenant.id.in(tenantIds)),
          ).all()
        : [],
      propertyIds.length
        ? this.prisma.db.orm.public.Property.where((property) =>
            and(
              property.managerId.eq(managerId),
              property.id.in(propertyIds),
            ),
          ).all()
        : [],
    ]);

    const tenancyIds = [...new Set(invoices.map((i: any) => i.tenancyId))];

    const tenancies = tenancyIds.length
      ? await this.prisma.db.orm.public.Tenancy.where((tenancy) =>
          and(tenancy.managerId.eq(managerId), tenancy.id.in(tenancyIds)),
        ).all()
      : [];

    const propertyUnitIds = [
      ...new Set(tenancies.map((t: any) => t.propertyUnitId)),
    ];

    const propertyUnits = propertyUnitIds.length
      ? await this.prisma.db.orm.public.PropertyUnit.where((unit) =>
          and(
            unit.managerId.eq(managerId),
            unit.id.in(propertyUnitIds),
          ),
        ).all()
      : [];

    const invoiceById = new Map(invoices.map((i: any) => [i.id, i]));
    const tenantById = new Map(tenants.map((t: any) => [t.id, t]));
    const propertyById = new Map(properties.map((p: any) => [p.id, p]));
    const tenancyById = new Map(tenancies.map((t: any) => [t.id, t]));
    const propertyUnitById = new Map(
      propertyUnits.map((u: any) => [u.id, u]),
    );

    const allocationsByPaymentId = new Map<string, any[]>();
    for (const allocation of paymentAllocations) {
      const existing = allocationsByPaymentId.get(allocation.paymentId) || [];
      existing.push(allocation);
      allocationsByPaymentId.set(allocation.paymentId, existing);
    }

    return receipts.map((receipt: any) => {
      const payment = paymentById.get(receipt.paymentId);
      const paymentAllocation = receipt.paymentAllocationId
        ? (receiptAllocationById.get(receipt.paymentAllocationId) ?? null)
        : null;
      const invoiceId = paymentAllocation
        ? paymentAllocation.invoiceId
        : payment.invoiceId;
      const invoice = invoiceById.get(invoiceId);
      const tenant = tenantById.get(payment.tenantId);
      const property = propertyById.get(payment.propertyId);
      const tenancy = invoice ? tenancyById.get(invoice.tenancyId) : null;
      const propertyUnit = tenancy
        ? propertyUnitById.get(tenancy.propertyUnitId)
        : null;

      if (!invoice) {
        throw new NotFoundException('Receipt invoice not found');
      }

      if (!tenant) {
        throw new NotFoundException('Receipt tenant not found');
      }

      if (!property) {
        throw new NotFoundException('Receipt property not found');
      }

      if (!tenancy) {
        throw new NotFoundException('Receipt tenancy not found');
      }

      if (!propertyUnit) {
        throw new NotFoundException('Receipt property unit not found');
      }

      return {
        ...receipt,
        payment,
        paymentAllocation,
        invoice,
        tenant,
        property,
        tenancy,
        propertyUnit,
        allocations: allocationsByPaymentId.get(payment.id) || [],
      };
    });
  }

  /**
   * Internal receipt lookup with related records.
   *
   * Prisma ORM 8 contract clients may not hydrate all
   * relations automatically, so each related model is
   * queried explicitly.
   */
  private async getReceiptById(managerId: string, receiptId: string) {
    const receipt = await this.prisma.db.orm.public.Receipt.where({
      id: receiptId,
      managerId,
    }).first();

    if (!receipt) {
      this.logger.warn(
        `Receipt lookup failed: id=${receiptId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Receipt not found');
    }

    const payment = await this.prisma.db.orm.public.Payment.where({
      id: receipt.paymentId,
      managerId,
    }).first();

    if (!payment) {
      throw new NotFoundException('Receipt payment not found');
    }

    /*
     * Receipts linked to an allocation resolve their invoice
     * through it. Legacy receipts fall back to the invoice the
     * payment was recorded against.
     */
    let invoiceId = payment.invoiceId;
    let paymentAllocation = null;

    if (receipt.paymentAllocationId) {
      paymentAllocation = await this.prisma.db.orm.public.PaymentAllocation.where(
        {
          id: receipt.paymentAllocationId,
          managerId,
        },
      ).first();

      if (paymentAllocation) {
        invoiceId = paymentAllocation.invoiceId;
      }
    }

    const invoice = await this.prisma.db.orm.public.Invoice.where({
      id: invoiceId,
      managerId,
    }).first();

    if (!invoice) {
      throw new NotFoundException('Receipt invoice not found');
    }

    const tenant = await this.prisma.db.orm.public.Tenant.where({
      id: payment.tenantId,
      managerId,
    }).first();

    if (!tenant) {
      throw new NotFoundException('Receipt tenant not found');
    }

    const property = await this.prisma.db.orm.public.Property.where({
      id: payment.propertyId,
      managerId,
    }).first();

    if (!property) {
      throw new NotFoundException('Receipt property not found');
    }

    const tenancy = await this.prisma.db.orm.public.Tenancy.where({
      id: invoice.tenancyId,
      managerId,
    }).first();

    if (!tenancy) {
      throw new NotFoundException('Receipt tenancy not found');
    }

    const propertyUnit = await this.prisma.db.orm.public.PropertyUnit.where({
      id: tenancy.propertyUnitId,
      managerId,
    }).first();

    if (!propertyUnit) {
      throw new NotFoundException('Receipt property unit not found');
    }

    const allocations = await this.prisma.db.orm.public.PaymentAllocation.where(
      {
        managerId,
        paymentId: payment.id,
      },
    ).all();

    return {
      ...receipt,
      payment,
      paymentAllocation,
      invoice,
      tenant,
      property,
      tenancy,
      propertyUnit,
      allocations,
    };
  }
}
