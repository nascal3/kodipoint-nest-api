import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { DatabaseService } from '@/database/database.service';
import { PropertyIncomeReportDto } from './dto/property-income-report.dto';
import { PropertyInvoicesReportDto } from './dto/property-invoices-report.dto';
import { TenantInvoicesReportDto } from './dto/tenant-invoices-report.dto';
import { AllPropertiesIncomeReportDto } from './dto/all-properties-income-report.dto';
import { TotalRentOwedReportDto } from './dto/total-rent-owed-report.dto';
import { InvoiceTableReportDto } from './dto/invoice-table-report.dto';
import { InvoiceSummaryReportDto } from './dto/invoice-summary-report.dto';
import { InvoiceStatus } from '@/invoices/dto/list-invoices.dto';
import { InvoiceType } from '@/invoices/dto/create-invoice.dto';
import { ProjectedRentReportDto } from './dto/projected-rent-report.dto';
import { SortOrder } from './dto/pagination.dto';
import Decimal from 'decimal.js';
import { Temporal } from '@js-temporal/polyfill';
import { PropertyUnitStatus } from "@/properties/dto/create-property-unit.dto";
import { PropertyStatus } from "@/properties/dto/create-property.dto";

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(private readonly prisma: DatabaseService) {}

  async getPropertyIncomeReport(
    managerId: string,
    dto: PropertyIncomeReportDto,
  ) {
    const property = await this.prisma.db.orm.public.Property.where({
      id: dto.propertyId,
      managerId,
    }).first();

    if (!property) {
      this.logger.warn(
        `Property income report failed: propertyId=${dto.propertyId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Property not found');
    }

    const payments = await this.prisma.db.orm.public.Payment.where((payment) =>
      and(
        payment.managerId.eq(managerId),
        payment.propertyId.eq(dto.propertyId),
        ...(dto.fromDate
          ? [
              payment.paymentDate.gte(
                Temporal.PlainDate.from(dto.fromDate.slice(0, 10)),
              ),
            ]
          : []),
        ...(dto.toDate
          ? [
              payment.paymentDate.lte(
                Temporal.PlainDate.from(dto.toDate.slice(0, 10)),
              ),
            ]
          : []),
      ),
    ).all();

    const totalIncome = payments.reduce(
      (sum, payment) => sum.plus(new Decimal(String(payment.amount))),
      new Decimal(0),
    );

    const sortedPayments = this.sortResults(
      payments,
      dto.sortBy || 'paymentDate',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedPayments = this.paginateResults(
      sortedPayments,
      dto.page || 1,
      dto.limit || 10,
    );

    this.logger.log(
      `Property income report generated: propertyId=${dto.propertyId} payments=${payments.length} totalIncome=${totalIncome.toFixed(2)} managerId=${managerId}`,
    );

    return {
      property: {
        id: property.id,
        name: property.name,
        address: `${property.addressLine1}, ${property.city}`,
      },
      summary: {
        totalIncome: totalIncome.toFixed(2),
        totalPayments: payments.length,
        currency: property.currency,
      },
      payments: paginatedPayments.data,
      pagination: paginatedPayments.pagination,
    };
  }

  async getPropertyInvoicesReport(
    managerId: string,
    dto: PropertyInvoicesReportDto,
  ) {
    const property = await this.prisma.db.orm.public.Property.where({
      id: dto.propertyId,
      managerId,
    }).first();

    if (!property) {
      this.logger.warn(
        `Property invoices report failed: propertyId=${dto.propertyId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Property not found');
    }

    const invoices = await this.prisma.db.orm.public.Invoice.where({
      managerId,
      propertyId: dto.propertyId,
    }).all();

    const totalIssued = invoices.reduce(
      (sum, invoice) => sum.plus(new Decimal(String(invoice.totalAmount))),
      new Decimal(0),
    );

    const totalPaid = invoices.reduce(
      (sum, invoice) => sum.plus(new Decimal(String(invoice.amountPaid))),
      new Decimal(0),
    );

    const totalOutstanding = totalIssued.minus(totalPaid);

    const sortedInvoices = this.sortResults(
      invoices,
      dto.sortBy || 'issueDate',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedInvoices = this.paginateResults(
      sortedInvoices,
      dto.page || 1,
      dto.limit || 10,
    );

    this.logger.log(
      `Property invoices report generated: propertyId=${dto.propertyId} invoices=${invoices.length} totalIssued=${totalIssued.toFixed(2)} managerId=${managerId}`,
    );

    return {
      property: {
        id: property.id,
        name: property.name,
        address: `${property.addressLine1}, ${property.city}`,
      },
      summary: {
        totalIssued: totalIssued.toFixed(2),
        totalPaid: totalPaid.toFixed(2),
        totalOutstanding: totalOutstanding.toFixed(2),
        totalInvoices: invoices.length,
        currency: property.currency,
      },
      invoices: paginatedInvoices.data,
      pagination: paginatedInvoices.pagination,
    };
  }

  async getTenantInvoicesReport(
    managerId: string,
    dto: TenantInvoicesReportDto,
  ) {
    const tenant = await this.prisma.db.orm.public.Tenant.where({
      id: dto.tenantId,
      managerId,
    }).first();

    if (!tenant) {
      this.logger.warn(
        `Tenant invoices report failed: tenantId=${dto.tenantId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Tenant not found');
    }

    const invoices = await this.prisma.db.orm.public.Invoice.where({
      managerId,
      tenantId: dto.tenantId,
    }).all();

    const totalIssued = invoices.reduce(
      (sum, invoice) => sum.plus(new Decimal(String(invoice.totalAmount))),
      new Decimal(0),
    );

    const totalPaid = invoices.reduce(
      (sum, invoice) => sum.plus(new Decimal(String(invoice.amountPaid))),
      new Decimal(0),
    );

    const totalOutstanding = totalIssued.minus(totalPaid);

    const sortedInvoices = this.sortResults(
      invoices,
      dto.sortBy || 'issueDate',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedInvoices = this.paginateResults(
      sortedInvoices,
      dto.page || 1,
      dto.limit || 10,
    );

    this.logger.log(
      `Tenant invoices report generated: tenantId=${dto.tenantId} invoices=${invoices.length} totalIssued=${totalIssued.toFixed(2)} managerId=${managerId}`,
    );

    return {
      tenant: {
        id: tenant.id,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        email: tenant.email,
      },
      summary: {
        totalIssued: totalIssued.toFixed(2),
        totalPaid: totalPaid.toFixed(2),
        totalOutstanding: totalOutstanding.toFixed(2),
        totalInvoices: invoices.length,
      },
      invoices: paginatedInvoices.data,
      pagination: paginatedInvoices.pagination,
    };
  }

  async getAllPropertiesIncomeReport(
    managerId: string,
    dto: AllPropertiesIncomeReportDto,
  ) {
    const payments = await this.prisma.db.orm.public.Payment.where((payment) =>
      and(
        payment.managerId.eq(managerId),
        ...(dto.fromDate
          ? [
              payment.paymentDate.gte(
                Temporal.PlainDate.from(dto.fromDate.slice(0, 10)),
              ),
            ]
          : []),
        ...(dto.toDate
          ? [
              payment.paymentDate.lte(
                Temporal.PlainDate.from(dto.toDate.slice(0, 10)),
              ),
            ]
          : []),
      ),
    ).all();

    const totalIncome = payments.reduce(
      (sum, payment) => sum.plus(new Decimal(String(payment.amount))),
      new Decimal(0),
    );

    const incomeByProperty = new Map<string, Decimal>();

    for (const payment of payments) {
      const current =
        incomeByProperty.get(payment.propertyId) || new Decimal(0);
      incomeByProperty.set(
        payment.propertyId,
        current.plus(new Decimal(String(payment.amount))),
      );
    }

    const occupiedUnits = await this.prisma.db.orm.public.PropertyUnit.where(
      (unit) =>
        and(
          unit.managerId.eq(managerId),
          unit.status.eq(PropertyUnitStatus.OCCUPIED),
        ),
    ).all();

    const propertyIds = new Set([
      ...incomeByProperty.keys(),
      ...occupiedUnits.map((unit) => unit.propertyId),
    ]);
    const properties = await this.prisma.db.orm.public.Property.where((p) =>
      and(p.managerId.eq(managerId), p.id.in(Array.from(propertyIds))),
    ).all();

    const occupiedRentByProperty = new Map<string, Decimal>();
    const occupiedUnitsByProperty = new Map<string, number>();

    for (const unit of occupiedUnits) {
      const currentRent =
        occupiedRentByProperty.get(unit.propertyId) || new Decimal(0);
      occupiedRentByProperty.set(
        unit.propertyId,
        currentRent.plus(new Decimal(String(unit.marketRent))),
      );

      occupiedUnitsByProperty.set(
        unit.propertyId,
        (occupiedUnitsByProperty.get(unit.propertyId) || 0) + 1,
      );
    }

    const totalOccupiedRent = occupiedUnits.reduce(
      (sum, unit) => sum.plus(new Decimal(String(unit.marketRent))),
      new Decimal(0),
    );

    const propertyIncomeData = properties.map((property) => ({
      property: {
        id: property.id,
        name: property.name,
        address: `${property.addressLine1}, ${property.city}`,
      },
      income: incomeByProperty.get(property.id)?.toFixed(2) || '0.00',
      occupiedRent: occupiedRentByProperty.get(property.id)?.toFixed(2) || '0.00',
      occupiedUnits: occupiedUnitsByProperty.get(property.id) || 0,
      status: property.status,
      currency: property.currency,
    }));

    const sortedData = this.sortResults(
      propertyIncomeData,
      dto.sortBy || 'income',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedData = this.paginateResults(
      sortedData,
      dto.page || 1,
      dto.limit || 10,
    );

    const incomeByMonth = new Map<string, Decimal>();
    for (const payment of payments) {
      const monthKey = `${payment.paymentDate.year}-${String(payment.paymentDate.month).padStart(2, '0')}`;
      const current = incomeByMonth.get(monthKey) || new Decimal(0);
      incomeByMonth.set(
        monthKey,
        current.plus(new Decimal(String(payment.amount))),
      );
    }

    const monthlyTotals = this.generateMonthlyTotals(
      incomeByMonth,
      dto.fromDate,
      dto.toDate,
    );

    this.logger.log(
      `All-properties income report generated: payments=${payments.length} properties=${properties.length} totalIncome=${totalIncome.toFixed(2)} managerId=${managerId}`,
    );

    return {
      summary: {
        totalIncome: totalIncome.toFixed(2),
        totalOccupiedRent: totalOccupiedRent.toFixed(2),
        totalPayments: payments.length,
        totalProperties: properties.length,
        currency: await this.getManagerCurrency(managerId),
      },
      monthlyTotals,
      properties: paginatedData.data,
      pagination: paginatedData.pagination,
    };
  }

  async getTotalRentOwedReport(managerId: string, dto: TotalRentOwedReportDto) {
    const invoices = await this.prisma.db.orm.public.Invoice.where((i) =>
      and(
        i.managerId.eq(managerId),
        i.type.eq(InvoiceType.RENTAL),
        i.status.in(['ISSUED', 'PARTIALLY_PAID', 'OVERDUE']),
        ...(dto.fromDate
          ? [
              i.issueDate.gte(
                Temporal.PlainDate.from(dto.fromDate.slice(0, 10)),
              ),
            ]
          : []),
        ...(dto.toDate
          ? [i.issueDate.lte(Temporal.PlainDate.from(dto.toDate.slice(0, 10)))]
          : []),
      ),
    ).all();

    const totalOwed = invoices.reduce(
      (sum, invoice) => sum.plus(new Decimal(String(invoice.balanceDue))),
      new Decimal(0),
    );

    const owedByProperty = new Map<string, Decimal>();

    for (const invoice of invoices) {
      const current = owedByProperty.get(invoice.propertyId) || new Decimal(0);
      owedByProperty.set(
        invoice.propertyId,
        current.plus(new Decimal(String(invoice.balanceDue))),
      );
    }

    const propertyIds = Array.from(owedByProperty.keys());
    const properties = await this.prisma.db.orm.public.Property.where((p) =>
      p.id.in(propertyIds),
    ).all();

    const occupiedUnits = await this.prisma.db.orm.public.PropertyUnit.where(
      (unit) =>
        and(
          unit.managerId.eq(managerId),
          unit.status.eq(PropertyUnitStatus.OCCUPIED),
        ),
    ).all();

    const occupiedRentByProperty = new Map<string, Decimal>();
    const occupiedUnitsByProperty = new Map<string, number>();

    for (const unit of occupiedUnits) {
      const currentRent =
        occupiedRentByProperty.get(unit.propertyId) || new Decimal(0);
      occupiedRentByProperty.set(
        unit.propertyId,
        currentRent.plus(new Decimal(String(unit.marketRent))),
      );

      occupiedUnitsByProperty.set(
        unit.propertyId,
        (occupiedUnitsByProperty.get(unit.propertyId) || 0) + 1,
      );
    }

    const totalOccupiedRent = occupiedUnits.reduce(
      (sum, unit) => sum.plus(new Decimal(String(unit.marketRent))),
      new Decimal(0),
    );

    const propertyOwedData = properties.map((property) => ({
      property: {
        id: property.id,
        name: property.name,
        address: `${property.addressLine1}, ${property.city}`,
      },
      amountOwed: owedByProperty.get(property.id)?.toFixed(2) || '0.00',
      occupiedRent:
        occupiedRentByProperty.get(property.id)?.toFixed(2) || '0.00',
      occupiedUnits: occupiedUnitsByProperty.get(property.id) || 0,
      currency: property.currency,
    }));

    const sortedData = this.sortResults(
      propertyOwedData,
      dto.sortBy || 'amountOwed',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedData = this.paginateResults(
      sortedData,
      dto.page || 1,
      dto.limit || 10,
    );

    const today = Temporal.Now.plainDateISO();
    const owedByMonth = new Map<string, Decimal>();
    const unpaidByMonth = new Map<string, Decimal>();
    const overdueByMonth = new Map<string, Decimal>();
    for (const invoice of invoices) {
      const monthKey = `${invoice.issueDate.year}-${String(invoice.issueDate.month).padStart(2, '0')}`;
      const current = owedByMonth.get(monthKey) || new Decimal(0);
      const balanceDue = new Decimal(String(invoice.balanceDue));
      owedByMonth.set(monthKey, current.plus(balanceDue));

      const isOverdue =
        invoice.status === InvoiceStatus.OVERDUE ||
        Temporal.PlainDate.compare(
          invoice.dueDate,
          today,
        ) < 0;
      const monthlyStatusTotals = isOverdue ? overdueByMonth : unpaidByMonth;
      const statusMonthTotal = monthlyStatusTotals.get(monthKey) || new Decimal(0);
      monthlyStatusTotals.set(monthKey, statusMonthTotal.plus(balanceDue));
    }

    const monthlyTotals = this.generateMonthlyTotals(
      owedByMonth,
      dto.fromDate,
      dto.toDate,
    );
    const monthlyUnpaidTotals = this.generateMonthlyTotals(
      unpaidByMonth,
      dto.fromDate,
      dto.toDate,
    );
    const monthlyOverdueTotals = this.generateMonthlyTotals(
      overdueByMonth,
      dto.fromDate,
      dto.toDate,
    );

    this.logger.log(
      `Total rent owed report generated: invoices=${invoices.length} totalOwed=${totalOwed.toFixed(2)} managerId=${managerId}`,
    );

    return {
      summary: {
        totalOwed: totalOwed.toFixed(2),
        totalOccupiedRent: totalOccupiedRent.toFixed(2),
        totalOutstandingInvoices: invoices.length,
        totalProperties: properties.length,
        currency: await this.getManagerCurrency(managerId),
      },
      monthlyTotals,
      monthlyUnpaidTotals,
      monthlyOverdueTotals,
      properties: paginatedData.data,
      pagination: paginatedData.pagination,
    };
  }

  async getInvoiceSummaryReport(
    managerId: string,
    dto: InvoiceSummaryReportDto,
  ) {
    const invoices = await this.prisma.db.orm.public.Invoice.where((i) =>
      and(
        i.managerId.eq(managerId),
        i.status.neq(InvoiceStatus.DRAFT),
        i.status.neq(InvoiceStatus.CANCELLED),
        ...(dto.fromDate
          ? [
              i.issueDate.gte(
                Temporal.PlainDate.from(dto.fromDate.slice(0, 10)),
              ),
            ]
          : []),
        ...(dto.toDate
          ? [i.issueDate.lte(Temporal.PlainDate.from(dto.toDate.slice(0, 10)))]
          : []),
      ),
    ).all();

    const billableStatuses = [
      InvoiceStatus.ISSUED,
      InvoiceStatus.PARTIALLY_PAID,
      InvoiceStatus.PAID,
      InvoiceStatus.OVERDUE,
    ];
    const outstandingStatuses = [
      InvoiceStatus.ISSUED,
      InvoiceStatus.PARTIALLY_PAID,
      InvoiceStatus.OVERDUE,
    ];

    const totalInvoiced = invoices
      .filter((invoice) =>
        billableStatuses.includes(invoice.status as InvoiceStatus),
      )
      .reduce(
        (sum, invoice) => sum.plus(new Decimal(String(invoice.totalAmount))),
        new Decimal(0),
      );

    const totalCollected = invoices
      .filter((invoice) =>
        billableStatuses.includes(invoice.status as InvoiceStatus),
      )
      .reduce(
        (sum, invoice) => sum.plus(new Decimal(String(invoice.amountPaid))),
        new Decimal(0),
      );

    const totalUnpaid = invoices
      .filter((invoice) =>
        outstandingStatuses.includes(invoice.status as InvoiceStatus),
      )
      .reduce(
        (sum, invoice) => sum.plus(new Decimal(String(invoice.balanceDue))),
        new Decimal(0),
      );

    const paidUnits = invoices.filter(
      (invoice) => invoice.status === InvoiceStatus.PAID,
    ).length;
    const unpaidTenancies = invoices.filter((invoice) =>
      outstandingStatuses.includes(invoice.status as InvoiceStatus),
    ).length;

    const settledPercentage = totalInvoiced.isZero()
      ? 0
      : totalCollected.div(totalInvoiced).mul(100).toDecimalPlaces(1).toNumber();

    this.logger.log(
      `Invoice summary report generated: invoices=${invoices.length} totalInvoiced=${totalInvoiced.toFixed(2)} managerId=${managerId}`,
    );

    return {
      summary: {
        totalInvoiced: totalInvoiced.toFixed(2),
        totalCollected: totalCollected.toFixed(2),
        totalUnpaid: totalUnpaid.toFixed(2),
        settledPercentage,
        paidUnits,
        unpaidTenancies,
        currency: await this.getManagerCurrency(managerId),
      },
    };
  }

  async getInvoiceTableReport(managerId: string, dto: InvoiceTableReportDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const offset = (page - 1) * limit;
    const search = dto.search?.trim();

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

    const [invoices, totalResult] = await Promise.all([
      this.prisma.db.orm.public.Invoice.where((invoice) =>
        and(
          invoice.managerId.eq(managerId),
          ...(dto.status ? [invoice.status.eq(dto.status)] : []),
          ...(dto.fromDate
            ? [invoice.issueDate.gte(Temporal.PlainDate.from(dto.fromDate))]
            : []),
          ...(dto.toDate
            ? [invoice.issueDate.lte(Temporal.PlainDate.from(dto.toDate))]
            : []),
          ...(search
            ? [
                or(
                  invoice.invoiceNumber.ilike(`%${search}%`),
                  ...(searchTenantIds.length
                    ? [invoice.tenantId.in(searchTenantIds)]
                    : []),
                ),
              ]
            : []),
        ),
      )
        .orderBy((invoice) => invoice.issueDate.desc())
        .offset(offset)
        .limit(limit)
        .all(),
      this.prisma.db.orm.public.Invoice.where((invoice) =>
        and(
          invoice.managerId.eq(managerId),
          ...(dto.status ? [invoice.status.eq(dto.status)] : []),
          ...(dto.fromDate
            ? [invoice.issueDate.gte(Temporal.PlainDate.from(dto.fromDate))]
            : []),
          ...(dto.toDate
            ? [invoice.issueDate.lte(Temporal.PlainDate.from(dto.toDate))]
            : []),
          ...(search
            ? [
                or(
                  invoice.invoiceNumber.ilike(`%${search}%`),
                  ...(searchTenantIds.length
                    ? [invoice.tenantId.in(searchTenantIds)]
                    : []),
                ),
              ]
            : []),
        ),
      ).aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);

    const invoiceIds = invoices.map((invoice) => invoice.id);
    const tenantIds = [...new Set(invoices.map((invoice) => invoice.tenantId))];
    const propertyIds = [
      ...new Set(invoices.map((invoice) => invoice.propertyId)),
    ];
    const tenancyIds = [
      ...new Set(invoices.map((invoice) => invoice.tenancyId)),
    ];

    const [tenants, properties, tenancies, allocations, directPayments] =
      invoiceIds.length
        ? await Promise.all([
            this.prisma.db.orm.public.Tenant.where((tenant) =>
              and(tenant.managerId.eq(managerId), tenant.id.in(tenantIds)),
            ).all(),
            this.prisma.db.orm.public.Property.where((property) =>
              and(
                property.managerId.eq(managerId),
                property.id.in(propertyIds),
              ),
            ).all(),
            this.prisma.db.orm.public.Tenancy.where((tenancy) =>
              and(tenancy.managerId.eq(managerId), tenancy.id.in(tenancyIds)),
            ).all(),
            this.prisma.db.orm.public.PaymentAllocation.where((allocation) =>
              and(
                allocation.managerId.eq(managerId),
                allocation.invoiceId.in(invoiceIds),
              ),
            ).all(),
            this.prisma.db.orm.public.Payment.where((payment) =>
              and(
                payment.managerId.eq(managerId),
                payment.invoiceId.in(invoiceIds),
              ),
            ).all(),
          ])
        : [[], [], [], [], []];

    const allocatedPaymentIds = [
      ...new Set(allocations.map((item) => item.paymentId)),
    ];
    const allocatedPayments = allocatedPaymentIds.length
      ? await this.prisma.db.orm.public.Payment.where((payment) =>
          and(
            payment.managerId.eq(managerId),
            payment.id.in(allocatedPaymentIds),
          ),
        ).all()
      : [];

    const tenantsById = new Map(tenants.map((tenant) => [tenant.id, tenant]));
    const propertiesById = new Map(
      properties.map((property) => [property.id, property]),
    );
    const tenanciesById = new Map(
      tenancies.map((tenancy) => [tenancy.id, tenancy]),
    );
    const paymentsByInvoice = new Map<string, typeof directPayments>();
    const allocationInvoiceIdsByPayment = new Map<string, string[]>();
    for (const allocation of allocations) {
      const relatedInvoiceIds =
        allocationInvoiceIdsByPayment.get(allocation.paymentId) ?? [];
      relatedInvoiceIds.push(allocation.invoiceId);
      allocationInvoiceIdsByPayment.set(
        allocation.paymentId,
        relatedInvoiceIds,
      );
    }
    for (const payment of [...directPayments, ...allocatedPayments]) {
      const relatedInvoiceIds = [
        ...(allocationInvoiceIdsByPayment.get(payment.id) ?? []),
        ...(invoiceIds.includes(payment.invoiceId) ? [payment.invoiceId] : []),
      ];
      for (const invoiceId of relatedInvoiceIds) {
        const invoicePayments = paymentsByInvoice.get(invoiceId) ?? [];
        if (!invoicePayments.some((item) => item.id === payment.id)) {
          invoicePayments.push(payment);
        }
        paymentsByInvoice.set(invoiceId, invoicePayments);
      }
    }

    const data = invoices.map((invoice) => {
      const tenant = tenantsById.get(invoice.tenantId);
      const property = propertiesById.get(invoice.propertyId);
      const tenancy = tenanciesById.get(invoice.tenancyId);
      const payments = (paymentsByInvoice.get(invoice.id) ?? []).sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      );
      const latestPayment = payments[0];
      const amountPaid = new Decimal(String(invoice.amountPaid));
      const balanceDue = new Decimal(String(invoice.balanceDue));

      return {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        tenant: {
          id: invoice.tenantId,
          name: tenant ? `${tenant.firstName} ${tenant.lastName}` : null,
        },
        property: {
          unit: tenancy?.propertyUnit ?? null,
          name: property?.name ?? null,
          currency: property?.currency ?? null,
        },
        totalAmount: new Decimal(String(invoice.totalAmount)).toFixed(2),
        amountPaid: amountPaid.toFixed(2),
        balanceDue: balanceDue.toFixed(2),
        status: invoice.status,
        type: invoice.type,
        paymentStatus: balanceDue.isZero()
          ? 'PAID'
          : amountPaid.greaterThan(0)
            ? 'PARTIALLY_PAID'
            : 'UNPAID',
        payment: latestPayment
          ? {
              method: latestPayment.paymentMethod,
              reference: latestPayment.referenceNumber,
              status: latestPayment.status,
            }
          : null,
        dateTime: latestPayment?.createdAt ?? invoice.createdAt,
      };
    });
    const total = Number(totalResult.total);
    const totalPages = Math.ceil(total / limit);

    this.logger.log(
      `Invoice table report generated: invoices=${data.length} total=${total} managerId=${managerId}`,
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async getProjectedRentReport(managerId: string, dto: ProjectedRentReportDto) {
    const propertyUnits = await this.prisma.db.orm.public.PropertyUnit.where((unit) =>
      and(
        unit.managerId.eq(managerId),
        unit.status.in([
          PropertyUnitStatus.OCCUPIED,
          PropertyUnitStatus.NOTICE,
        ]),
        ...(dto.propertyId ? [unit.propertyId.eq(dto.propertyId)] : []),
      ),
    ).all();

    const totalProjectedRent = propertyUnits.reduce(
      (sum, unit) => sum.plus(new Decimal(String(unit.marketRent))),
      new Decimal(0),
    );

    const rentByProperty = new Map<string, Decimal>();
    const unitsByProperty = new Map<string, number>();

    for (const unit of propertyUnits) {
      const currentRent =
        rentByProperty.get(unit.propertyId) || new Decimal(0);
      rentByProperty.set(
        unit.propertyId,
        currentRent.plus(new Decimal(String(unit.marketRent))),
      );

      const currentUnits = unitsByProperty.get(unit.propertyId) || 0;
      unitsByProperty.set(unit.propertyId, currentUnits + 1);
    }

    const activeProperties = await this.prisma.db.orm.public.Property.where({
      managerId,
      status: PropertyStatus.ACTIVE,
    }).all();
    const propertyIds = new Set(activeProperties.map((property) => property.id));

    const countableUnits = await this.prisma.db.orm.public.PropertyUnit.where(
      (unit) =>
        and(
          unit.managerId.eq(managerId),
          unit.propertyId.in([...propertyIds]),
          unit.status.in([
            PropertyUnitStatus.AVAILABLE,
            PropertyUnitStatus.OCCUPIED,
            PropertyUnitStatus.NOTICE,
          ]),
          ...(dto.propertyId ? [unit.propertyId.eq(dto.propertyId)] : []),
        ),
    ).all();

    const properties = await this.prisma.db.orm.public.Property.where((p) =>
      and(
        p.managerId.eq(managerId),
        p.status.neq(PropertyStatus.ARCHIVED),
      ),
    ).all();

    const totalPotentialRent = countableUnits.reduce(
      (sum, unit) => sum.plus(new Decimal(String(unit.marketRent))),
      new Decimal(0),
    );

    const propertyData = properties.map((property) => ({
      property: {
        id: property.id,
        name: property.name,
        address: `${property.addressLine1}, ${property.city}`,
      },
      occupiedUnits: unitsByProperty.get(property.id) || 0,
      projectedRent: rentByProperty.get(property.id)?.toFixed(2) || '0.00',
      currency: property.currency,
    }));

    const sortedData = this.sortResults(
      propertyData,
      dto.sortBy || 'projectedRent',
      dto.sortOrder || SortOrder.DESC,
    );

    const paginatedData = this.paginateResults(
      sortedData,
      dto.page || 1,
      dto.limit || 10,
    );

    this.logger.log(
      `Projected rent report generated: units=${propertyUnits.length} properties=${properties.length} totalProjectedRent=${totalProjectedRent.toFixed(2)} managerId=${managerId}`,
    );

    return {
      summary: {
        totalProjectedRent: totalProjectedRent.toFixed(2),
        totalPotentialRent: totalPotentialRent.toFixed(2),
        totalOccupiedUnits: propertyUnits.length,
        totalVacantUnits: countableUnits.length - propertyUnits.length,
        totalProperties: properties.length,
        currency: properties[0]?.currency ?? null,
      },
      properties: paginatedData.data,
      pagination: paginatedData.pagination,
    };
  }

  private async getManagerCurrency(managerId: string): Promise<string> {
    const property = await this.prisma.db.orm.public.Property.where({
      managerId,
    }).first();

    return property?.currency ?? '--';
  }

  private sortResults<T>(
    results: T[],
    sortBy: string,
    sortOrder: SortOrder,
  ): T[] {
    const sorted = [...results].sort((a, b) => {
      const aValue = this.getNestedValue(a, sortBy);
      const bValue = this.getNestedValue(b, sortBy);

      if (aValue === bValue) return 0;

      const comparison = aValue < bValue ? -1 : 1;
      return sortOrder === SortOrder.ASC ? comparison : -comparison;
    });

    return sorted;
  }

  private paginateResults<T>(
    results: T[],
    page: number,
    limit: number,
  ): { data: T[]; pagination: any } {
    const total = results.length;
    const totalPages = Math.ceil(total / limit);
    const offset = (page - 1) * limit;
    const data = results.slice(offset, offset + limit);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private generateMonthlyTotals(
    dataByMonth: Map<string, Decimal>,
    fromDate?: string,
    toDate?: string,
  ): Array<{ month: string; total: string }> {
    if (!fromDate || !toDate) {
      return Array.from(dataByMonth.entries())
        .map(([month, total]) => ({
          month,
          total: total.toFixed(2),
        }))
        .sort((a, b) => a.month.localeCompare(b.month));
    }

    const start = Temporal.PlainDate.from(fromDate.slice(0, 10));
    const end = Temporal.PlainDate.from(toDate.slice(0, 10));
    const monthlyTotals: Array<{ month: string; total: string }> = [];

    let current = Temporal.PlainDate.from({
      year: start.year,
      month: start.month,
      day: 1,
    });

    const endDate = Temporal.PlainDate.from({
      year: end.year,
      month: end.month,
      day: 1,
    });

    while (Temporal.PlainDate.compare(current, endDate) <= 0) {
      const monthKey = `${current.year}-${String(current.month).padStart(2, '0')}`;
      const total = dataByMonth.get(monthKey) || new Decimal(0);
      monthlyTotals.push({
        month: monthKey,
        total: total.toFixed(2),
      });

      current = current.add({ months: 1 });
    }

    return monthlyTotals;
  }
}
