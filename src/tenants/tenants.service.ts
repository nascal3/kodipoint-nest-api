import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { Temporal } from '@js-temporal/polyfill';
import { and, or } from '@prisma/orm-postgres/orm-client';

import { DatabaseService } from '@/database/database.service';
import { parseUtcDateBound } from '@/common/utils/date-bound.util';
import {
  CreateTenantDto,
  IdentificationDoc,
  TenantStatus,
} from './dto/create-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';
import { SearchTenantsDto } from './dto/search-tenants.dto';
import {
  ListTenantDocumentsDto,
  TenantDocumentOrderBy,
  TenantDocumentType,
} from './dto/list-tenant-documents.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenancyStatus } from '@/tenancies/dto/assign-tenant.dto';
import { PropertyUnitStatus } from '@/properties/dto/create-property-unit.dto';
import { InvoiceStatus } from '@/invoices/dto/list-invoices.dto';
import { InvoiceType } from '@/invoices/dto/create-invoice.dto';
import { PaymentStatus } from '@/payments/dto/create-payment.dto';

export interface TenantListResponse {
  data: object[];
  pagination: {
    page: number;
    limit: number;
    totalCount: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(private readonly prisma: DatabaseService) {}

  async create(managerId: string, dto: CreateTenantDto) {
    const existingTenant = await this.prisma.db.orm.public.Tenant.where({
      managerId,
      identificationDocNumber: dto.identificationDocNumber,
    }).first();

    if (existingTenant) {
      this.logger.warn(
        `Tenant creation rejected: identificationDocNumber "${dto.identificationDocNumber}" already in use by tenantId=${existingTenant.id}`,
      );
      throw new ConflictException(
        'This identification document number is already in use',
      );
    }

    const tenant = await this.prisma.db.orm.public.Tenant.create({
      managerId,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      identificationDoc: dto.identificationDoc ?? IdentificationDoc.NATIONAL_ID,
      identificationDocNumber: dto.identificationDocNumber,
      phone: dto.phone,
      address: dto.address,
      emergencyContactName: dto.emergencyContactName,
      emergencyContactPhone: dto.emergencyContactPhone,
      emergencyContactRelationship: dto.emergencyContactRelationship,
    });

    this.logger.log(
      `Tenant created: id=${tenant.id} name="${tenant.firstName} ${tenant.lastName}" managerId=${managerId}`,
    );

    return tenant;
  }

  async findAll(
    managerId: string,
    query: ListTenantsDto,
  ): Promise<TenantListResponse> {
    const { status, name, page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;

    let tenants = this.prisma.db.orm.public.Tenant.where({ managerId });

    if (status) {
      tenants = tenants.where((tenant) =>
        tenant.tenancies.some((tenancy) => tenancy.status.eq(status)),
      );
    }

    if (name) {
      tenants = tenants.where((tenant) =>
        or(
          tenant.firstName.ilike(`%${name}%`),
          tenant.lastName.ilike(`%${name}%`),
          tenant.phone.ilike(`%${name}%`),
        ),
      );
    }

    const [data, total] = await Promise.all([
      tenants
        .include('tenancies', (tenancies) =>
          tenancies
            .include('property', (property) => property.select('name', 'currency'))
            .include('unit', (unit) =>
              unit.select('unitNumber', 'propertyUseType', 'marketRent', 'billingFrequency', 'bedroomCount'),
            )
            .include('invoices', (invoices) =>
              invoices
                .where((invoice) =>
                  and(
                    invoice.managerId.eq(managerId),
                    invoice.type.eq(InvoiceType.DEPOSIT),
                    invoice.status.neq(InvoiceStatus.DRAFT),
                    invoice.status.neq(InvoiceStatus.CANCELLED),
                  ),
                )
                .select('totalAmount', 'createdAt')
                .orderBy((invoice) => invoice.createdAt.desc())
                .limit(1),
            ),
        )
        .orderBy((tenant) => tenant.createdAt.desc())
        .offset(offset)
        .limit(limit)
        .all(),
      tenants.aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
    ]);

    const dataWithDepositAmounts = data.map((tenant) => ({
      ...tenant,
      tenancies: tenant.tenancies.map((tenancy) => {
        const { invoices, ...tenancyData } = tenancy;
        const depositInvoice = invoices[0];

        return {
          ...tenancyData,
          unit: tenancy.unit
            ? {
                ...tenancy.unit,
                depositAmount: depositInvoice?.totalAmount ?? null,
              }
            : tenancy.unit,
        };
      }),
    }));

    return {
      data: dataWithDepositAmounts,
      pagination: {
        page,
        limit,
        totalCount: Number(total.total),
        totalPages: Math.ceil(Number(total.total) / limit),
        hasNextPage: page < Math.ceil(Number(total.total) / limit),
        hasPreviousPage: page > 1,
      },
    };
  }

  async search(
    managerId: string,
    query: SearchTenantsDto,
  ): Promise<TenantListResponse> {
    const { q, page = 1, limit = 10 } = query;
    const offset = (page - 1) * limit;
    const term = q.trim();
    const pattern = `%${term}%`;
    const digits = term.replace(/\D/g, '');
    const parts = term.split(/\s+/).filter(Boolean);

    const tenants = this.prisma.db.orm.public.Tenant.where({ managerId }).where(
      (tenant) => {
        const conditions = [
          tenant.firstName.ilike(pattern),
          tenant.lastName.ilike(pattern),
          tenant.phone.ilike(pattern),
        ];

        if (digits.length >= 3 && digits !== term) {
          conditions.push(tenant.phone.ilike(`%${digits}%`));
        }

        if (parts.length > 1) {
          const [first, ...rest] = parts;
          const last = rest.join(' ');
          conditions.push(
            and(
              tenant.firstName.ilike(`%${first}%`),
              tenant.lastName.ilike(`%${last}%`),
            ),
            and(
              tenant.lastName.ilike(`%${first}%`),
              tenant.firstName.ilike(`%${last}%`),
            ),
          );
        }

        return or(...conditions);
      },
    );

    const [data, total] = await Promise.all([
      tenants
        .select('id', 'firstName', 'lastName', 'email', 'phone', 'createdAt')
        .orderBy((tenant) => tenant.createdAt.desc())
        .offset(offset)
        .limit(limit)
        .all(),
      tenants.aggregate((aggregate) => ({
        total: aggregate.count(),
      })),
    ]);

    const totalCount = Number(total.total);
    const totalPages = Math.ceil(totalCount / limit);

    return {
      data,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async listDocuments(
    managerId: string,
    tenantId: string,
    query: ListTenantDocumentsDto,
  ) {
    const tenant = await this.prisma.db.orm.public.Tenant.where({
      id: tenantId,
      managerId,
    })
      .select('id', 'firstName', 'lastName', 'email', 'phone')
      .first();

    if (!tenant) {
      this.logger.warn(
        `Tenant document lookup failed: id=${tenantId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Tenant not found');
    }

    const {
      documentType = TenantDocumentType.ALL,
      orderBy = TenantDocumentOrderBy.CREATED_AT,
      sortOrder = 'DESC',
      page = 1,
      limit = 10,
    } = query;
    const documentNumber = query.documentNumber?.trim();
    const invoiceFromDate = query.fromDate
      ? Temporal.PlainDate.from(query.fromDate.slice(0, 10))
      : undefined;
    const invoiceToDate = query.toDate
      ? Temporal.PlainDate.from(query.toDate.slice(0, 10))
      : undefined;
    const receiptFromDate = parseUtcDateBound(query.fromDate, false);
    const receiptToDate = parseUtcDateBound(query.toDate, true);
    const fetchLimit = (page - 1) * limit + limit;
    const offset = (page - 1) * limit;
    const includeInvoices = documentType !== TenantDocumentType.RECEIPT;
    const includeReceipts = documentType !== TenantDocumentType.INVOICE;
    const descending = sortOrder === 'DESC';

    const invoiceOrderBy = (invoice: any) => {
      const field =
        orderBy === TenantDocumentOrderBy.ISSUED_AT
          ? invoice.issueDate
          : orderBy === TenantDocumentOrderBy.DOCUMENT_NUMBER
            ? invoice.invoiceNumber
            : invoice.createdAt;

      return descending ? field.desc() : field.asc();
    };

    const receiptOrderBy = (receipt: any) => {
      const field =
        orderBy === TenantDocumentOrderBy.ISSUED_AT
          ? receipt.issuedAt
          : orderBy === TenantDocumentOrderBy.DOCUMENT_NUMBER
            ? receipt.receiptNumber
            : receipt.createdAt;

      return descending ? field.desc() : field.asc();
    };

    const invoiceFilters = (invoice: any) =>
      and(
        invoice.managerId.eq(managerId),
        invoice.tenantId.eq(tenantId),
        invoice.status.neq(InvoiceStatus.DRAFT),
        invoice.status.neq(InvoiceStatus.CANCELLED),
        ...(documentNumber
          ? [invoice.invoiceNumber.ilike(`%${documentNumber}%`)]
          : []),
        ...(invoiceFromDate ? [invoice.issueDate.gte(invoiceFromDate)] : []),
        ...(invoiceToDate ? [invoice.issueDate.lte(invoiceToDate)] : []),
      );

    const receiptFilters = (receipt: any) =>
      and(
        receipt.managerId.eq(managerId),
        receipt.payment.some((payment: any) =>
          and(payment.managerId.eq(managerId), payment.tenantId.eq(tenantId)),
        ),
        ...(documentNumber
          ? [receipt.receiptNumber.ilike(`%${documentNumber}%`)]
          : []),
        ...(receiptFromDate ? [receipt.issuedAt.gte(receiptFromDate)] : []),
        ...(receiptToDate ? [receipt.issuedAt.lt(receiptToDate)] : []),
      );

    const today = Temporal.Now.plainDateISO();
    const invoiceSummaryFilters = (invoice: any) =>
      and(
        invoice.managerId.eq(managerId),
        invoice.tenantId.eq(tenantId),
        invoice.status.neq(InvoiceStatus.DRAFT),
        invoice.status.neq(InvoiceStatus.CANCELLED),
      );

    const [
      invoices,
      invoiceCount,
      receipts,
      receiptCount,
      totalInvoiced,
      totalReceived,
      pendingNotOverdue,
      overdueBalance,
    ] = await Promise.all([
      includeInvoices
        ? this.prisma.db.orm.public.Invoice.where(invoiceFilters)
            .include('invoiceItems', (items) => items.select('description'))
            .include('property', (property) => property.select('name', 'currency'))
            .include('tenancy', (tenancy) => tenancy.select('propertyUnit'))
            .orderBy(invoiceOrderBy)
            .limit(fetchLimit)
            .all()
        : Promise.resolve([]),
      includeInvoices
        ? this.prisma.db.orm.public.Invoice.where(invoiceFilters).aggregate(
            (aggregate) => ({ total: aggregate.count() }),
          )
        : Promise.resolve({ total: 0 }),
      includeReceipts
        ? this.prisma.db.orm.public.Receipt.where(receiptFilters)
            .include('payment', (payment) =>
              payment.select(
                'tenantId',
                'invoiceId',
                'amount',
                'paymentMethod',
                'referenceNumber',
                'notes',
              ),
            )
            .include('paymentAllocation', (allocation) =>
              allocation.select('invoiceId', 'amount'),
            )
            .orderBy(receiptOrderBy)
            .limit(fetchLimit)
            .all()
        : Promise.resolve([]),
      includeReceipts
        ? this.prisma.db.orm.public.Receipt.where(receiptFilters).aggregate(
            (aggregate) => ({ total: aggregate.count() }),
          )
        : Promise.resolve({ total: 0 }),
      this.prisma.db.orm.public.Invoice.where(invoiceSummaryFilters).aggregate(
        (aggregate) => ({ total: aggregate.sum('totalAmount') }),
      ),
      this.prisma.db.orm.public.Payment.where((payment) =>
        and(
          payment.managerId.eq(managerId),
          payment.tenantId.eq(tenantId),
          payment.status.eq(PaymentStatus.SUCCESSFUL),
        ),
      ).aggregate((aggregate) => ({ total: aggregate.sum('amount') })),
      this.prisma.db.orm.public.Invoice.where((invoice) =>
        and(
          invoiceSummaryFilters(invoice),
          invoice.status.in([
            InvoiceStatus.ISSUED,
            InvoiceStatus.PARTIALLY_PAID,
          ]),
          invoice.balanceDue.gt('0'),
          invoice.dueDate.gte(today),
        ),
      ).aggregate((aggregate) => ({ total: aggregate.sum('balanceDue') })),
      this.prisma.db.orm.public.Invoice.where((invoice) =>
        and(
          invoiceSummaryFilters(invoice),
          invoice.status.in([
            InvoiceStatus.ISSUED,
            InvoiceStatus.PARTIALLY_PAID,
            InvoiceStatus.OVERDUE,
          ]),
          invoice.balanceDue.gt('0'),
          invoice.dueDate.lt(today),
        ),
      ).aggregate((aggregate) => ({ total: aggregate.sum('balanceDue') })),
    ]);

    const receiptsWithPayments = receipts.map((receipt) => {
      if (!receipt.payment) {
        this.logger.error(
          `Receipt document has no payment: receiptId=${receipt.id} managerId=${managerId}`,
        );
        throw new InternalServerErrorException(
          'Receipt payment data is unavailable',
        );
      }

      return { receipt, payment: receipt.payment };
    });

    const linkedInvoiceIds = [
      ...new Set(
        receiptsWithPayments.map(
          ({ receipt, payment }) =>
            receipt.paymentAllocation?.invoiceId ?? payment.invoiceId,
        ),
      ),
    ];
    const linkedInvoices = linkedInvoiceIds.length
      ? await this.prisma.db.orm.public.Invoice.where((invoice) =>
          and(
            invoice.managerId.eq(managerId),
            invoice.tenantId.eq(tenantId),
            invoice.id.in(linkedInvoiceIds),
          ),
        )
          .include('invoiceItems', (items) => items.select('description'))
          .include('property', (property) => property.select('name', 'currency'))
          .include('tenancy', (tenancy) => tenancy.select('propertyUnit'))
          .all()
      : [];
    const linkedInvoicesById = new Map(
      linkedInvoices.map((invoice) => [invoice.id, invoice]),
    );

    const invoiceDocuments = invoices.map((invoice) => ({
      id: invoice.id,
      documentType: TenantDocumentType.INVOICE,
      documentNumber: invoice.invoiceNumber,
      issuedAt: invoice.issueDate,
      amount: String(invoice.totalAmount),
      currency: invoice.property?.currency ?? null,
      propertyName: invoice.property?.name ?? null,
      description:
        invoice.invoiceItems.map((item) => item.description).join(', ') ||
        invoice.notes ||
        `${invoice.type} invoice`,
      unit: invoice.tenancy?.propertyUnit ?? null,
      status:
        new Decimal(String(invoice.balanceDue)).greaterThan(0) &&
        Temporal.PlainDate.compare(invoice.dueDate, today) < 0 &&
        (invoice.status === InvoiceStatus.ISSUED ||
          invoice.status === InvoiceStatus.PARTIALLY_PAID)
          ? InvoiceStatus.OVERDUE
          : invoice.status,
      dueDate: invoice.dueDate,
      viewUrl: `/api/v1/invoices/${invoice.id}`,
      downloadUrl: `/api/v1/documents/invoices/${invoice.id}/pdf`,
      createdAt: invoice.createdAt,
    }));

    const receiptDocuments = receiptsWithPayments.map(
      ({ receipt, payment }) => {
        const invoiceId =
          receipt.paymentAllocation?.invoiceId ?? payment.invoiceId;
        const invoice = linkedInvoicesById.get(invoiceId);
        const amount =
          receipt.paymentAllocation?.amount ?? receipt.amount ?? payment.amount;

        return {
          id: receipt.id,
          documentType: TenantDocumentType.RECEIPT,
          documentNumber: receipt.receiptNumber,
          issuedAt: receipt.issuedAt,
          amount: String(amount),
          currency: invoice?.property?.currency ?? null,
          propertyName: invoice?.property?.name ?? null,
          description:
            receipt.notes ??
            payment.notes ??
            payment.paymentMethod.replaceAll('_', ' '),
          unit: invoice?.tenancy?.propertyUnit ?? null,
          status: 'ISSUED',
          relatedInvoiceNumber: invoice?.invoiceNumber ?? null,
          paymentMethod: payment.paymentMethod,
          referenceNumber: payment.referenceNumber,
          viewUrl: `/api/v1/receipts/${receipt.id}`,
          downloadUrl: `/api/v1/documents/receipts/${receipt.id}/pdf`,
          createdAt: receipt.createdAt,
        };
      },
    );

    const allDocuments = [...invoiceDocuments, ...receiptDocuments].sort(
      (left, right) => {
        const comparison =
          orderBy === TenantDocumentOrderBy.DOCUMENT_NUMBER
            ? left.documentNumber.localeCompare(right.documentNumber)
            : orderBy === TenantDocumentOrderBy.ISSUED_AT
              ? new Date(String(left.issuedAt)).getTime() -
                new Date(String(right.issuedAt)).getTime()
              : new Date(String(left.createdAt)).getTime() -
                new Date(String(right.createdAt)).getTime();

        if (comparison !== 0) {
          return descending ? -comparison : comparison;
        }

        return (
          new Date(String(right.createdAt)).getTime() -
            new Date(String(left.createdAt)).getTime() ||
          left.documentNumber.localeCompare(right.documentNumber)
        );
      },
    );
    const data = allDocuments
      .slice(offset, offset + limit)
      .map(({ createdAt: _createdAt, ...document }) => document);
    const totalCount = Number(invoiceCount.total) + Number(receiptCount.total);
    const totalPages = Math.ceil(totalCount / limit);

    return {
      tenant,
      summary: {
        totalInvoiced: this.formatSummaryAmount(totalInvoiced.total),
        totalReceived: this.formatSummaryAmount(totalReceived.total),
        toBePaidNotOverdue: this.formatSummaryAmount(pendingNotOverdue.total),
        overdueBalance: this.formatSummaryAmount(overdueBalance.total),
      },
      data,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async findOne(managerId: string, tenantId: string) {
    const tenant = await this.prisma.db.orm.public.Tenant.where({
      id: tenantId,
      managerId,
    })
      .include('tenancies', (tenancies) =>
        tenancies
          .include('property', (property) => property.select('name', 'currency'))
          .include('unit', (unit) =>
            unit.select('unitNumber', 'propertyUseType', 'marketRent', 'billingFrequency', 'bedroomCount'),
          ),
      )
      .first();

    if (!tenant) {
      this.logger.warn(
        `Tenant lookup failed: id=${tenantId} managerId=${managerId} not found`,
      );
      throw new NotFoundException('Tenant not found');
    }

    return tenant;
  }

  async update(managerId: string, tenantId: string, dto: UpdateTenantDto) {
    await this.findOne(managerId, tenantId);

    /*
     * Tenant status is derived from tenancy status, so `status`
     * is not a Tenant column. It is still accepted on the DTO to
     * trigger the tenancy side-effect below.
     */
    const { status: tenantStatus, ...tenantData } = dto;

    if (tenantData.identificationDocNumber !== undefined) {
      const existingTenant = await this.prisma.db.orm.public.Tenant.where({
        managerId,
        identificationDocNumber: tenantData.identificationDocNumber,
      }).first();

      if (existingTenant && existingTenant.id !== tenantId) {
        this.logger.warn(
          `Tenant update rejected: identificationDocNumber "${tenantData.identificationDocNumber}" already in use by tenantId=${existingTenant.id}`,
        );
        throw new ConflictException(
          'This identification document number is already in use',
        );
      }
    }

    const updatedTenant = await this.prisma.db.orm.public.Tenant.where({
      id: tenantId,
      managerId,
    }).update({
      ...tenantData,
    });

    if (tenantStatus === TenantStatus.NOTICE) {
      await this.prisma.db.orm.public.Tenancy.where({
        tenantId,
        managerId,
        status: TenancyStatus.ACTIVE,
      }).update({
        status: TenancyStatus.NOTICE,
      });

      this.logger.log(
        `Tenant ${tenantId} marked as NOTICE; active tenancies updated`,
      );
    }

    this.logger.log(`Tenant updated: id=${tenantId} managerId=${managerId}`);

    return updatedTenant;
  }

  async archive(managerId: string, tenantId: string) {
    await this.findOne(managerId, tenantId);

    /*
     * Archiving a tenant ends their active tenancies and frees
     * their units, mirroring the unassign flow.
     */
    const tenancies = await this.prisma.db.orm.public.Tenancy.where({
      tenantId,
      managerId,
    })
      .where((tenancy) =>
        tenancy.status.in([TenancyStatus.ACTIVE, TenancyStatus.NOTICE]),
      )
      .all();

    for (const tenancy of tenancies) {
      await this.prisma.db.orm.public.Tenancy.where({
        id: tenancy.id,
        managerId,
      }).update({
        status: TenancyStatus.ENDED,
        unassignedAt: Temporal.Now.instant(),
      });

      if (tenancy.propertyUnitId) {
        await this.prisma.db.orm.public.PropertyUnit.where({
          id: tenancy.propertyUnitId,
          managerId,
        }).update({
          status: PropertyUnitStatus.AVAILABLE,
        });
      }
    }

    this.logger.log(
      `Tenant archived: id=${tenantId} managerId=${managerId} endedTenancies=${tenancies.length}`,
    );

    return this.findOne(managerId, tenantId);
  }

  private formatSummaryAmount(amount: string | null) {
    return new Decimal(amount ?? 0).toFixed(2);
  }
}
