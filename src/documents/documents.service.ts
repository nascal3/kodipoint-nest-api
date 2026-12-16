import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { DatabaseService } from '@/database/database.service';
import { InvoicesService } from '@/invoices/invoices.service';
import { ReceiptsService } from '@/receipts/receipts.service';
import { QueuesService } from '@/queues/queues.service';

import { PdfService } from './pdf/pdf.service';
import { EmailService } from './email/email.service';
import { SmsService } from './sms/sms.service';
import { SendDocumentDto } from './dto/send-document.dto';
import { SendTenantMessageDto } from './dto/send-tenant-message.dto';
import { BulkSendTenantMessageDto } from './dto/bulk-send-tenant-message.dto';
import { BulkSendDocumentsDto } from './dto/bulk-send-documents.dto';
import { InvoiceDeliveryChannel } from '@/invoices/dto/send-invoice.dto';
import { buildInvoicePdf } from './pdf/builders/invoice-pdf.builder';
import { buildReceiptPdf } from './pdf/builders/receipt-pdf.builder';
import { Temporal } from '@js-temporal/polyfill';

export interface GeneratedDocument {
  buffer: Buffer;
  filename: string;
  contentType: string;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: DatabaseService,
    private readonly invoicesService: InvoicesService,
    private readonly receiptsService: ReceiptsService,
    private readonly pdfService: PdfService,
    private readonly emailService: EmailService,
    private readonly smsService: SmsService,
    private readonly queuesService: QueuesService,
  ) {}

  /* ============================ INVOICE ============================ */

  async generateInvoicePdf(
    managerId: string,
    invoiceId: string,
  ): Promise<GeneratedDocument> {
    const invoice = (await this.invoicesService.getForDelivery(
      managerId,
      invoiceId,
    )) as any;

    const manager = await this.getManager(managerId);

    // Fetch the tenancy for the property unit (not returned by getForDelivery)
    const tenancy = await this.prisma.db.orm.public.Tenancy.where({
      id: invoice.tenancyId,
      managerId,
    }).first();

    /*
     * Payment activity is tracked through allocations so partial
     * payments and prepayment credits show the amount actually
     * applied to this invoice rather than the full payment total.
     */
    const invoiceAllocations = await this.prisma.db.orm.public
      .PaymentAllocation.where({
        managerId,
        invoiceId: invoice.id,
      })
      .all();

    const paymentRows = invoiceAllocations.length
      ? await Promise.all(
          invoiceAllocations.map(async (alloc: any) => {
            const allocPayment = await this.prisma.db.orm.public.Payment.where(
              {
                id: alloc.paymentId,
                managerId,
              },
            ).first();

            return {
              paymentDate: allocPayment?.paymentDate ?? alloc.allocatedAt,
              amount: alloc.amount,
              paymentMethod: allocPayment?.paymentMethod ?? '—',
              referenceNumber:
                allocPayment?.referenceNumber ?? alloc.notes ?? null,
              kind: alloc.kind ?? 'STANDARD',
            };
          }),
        )
      : (invoice.payments ?? []).map((p: any) => ({
          paymentDate: p.paymentDate,
          amount: p.amount,
          paymentMethod: p.paymentMethod,
          referenceNumber: p.referenceNumber,
        }));

    /*
     * Prepayment credit rolled over from earlier overpayments.
     */
    const creditApplied = invoiceAllocations
      .filter((alloc: any) => alloc.kind === 'PREPAYMENT')
      .reduce(
        (total: number, alloc: any) => total + Number(alloc.amount || 0),
        0,
      )
      .toFixed(2);

    const buffer = await this.pdfService.render((doc) =>
      buildInvoicePdf(doc, {
        manager: {
          firstName: manager.firstName,
          lastName: manager.lastName,
          organization: manager.organization,
          email: manager.billingEmail ?? manager.email,
          phone: manager.billingPhone ?? manager.phone,
          address: manager.billingAddress ?? manager.address,
        },
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          issueDate: invoice.issueDate,
          dueDate: invoice.dueDate,
          status: invoice.status,
          subtotal: invoice.subtotal,
          totalAmount: invoice.totalAmount,
          amountPaid: invoice.amountPaid,
          balanceDue: invoice.balanceDue,
          type: invoice.type,
          prepaymentCredit: creditApplied,
          notes: invoice.notes,
        },
        items: (invoice.items ?? []).map((i: any) => ({
          description: i.description,
          quantity: i.quantity,
          unitAmount: i.unitAmount,
          totalAmount: i.totalAmount,
        })),
        payments: paymentRows,
        tenant: invoice.tenant,
        property: invoice.property,
        tenancy: {
          propertyUnit: tenancy?.propertyUnit ?? '—',
        },
      }),
    );

    return {
      buffer,
      filename: `${invoice.invoiceNumber}.pdf`,
      contentType: 'application/pdf',
    };
  }

  async emailInvoicePdf(
    managerId: string,
    invoiceId: string,
    dto: SendDocumentDto,
  ) {
    const invoice = (await this.invoicesService.getForDelivery(
      managerId,
      invoiceId,
    )) as any;

    const manager = await this.getManager(managerId);
    const doc = await this.generateInvoicePdf(managerId, invoiceId);
    const filename = `invoice-${doc.filename}`;

    const recipient = dto.to ?? invoice.tenant?.email ?? null;
    if (!recipient) {
      this.logger.warn(
        `Invoice email rejected: invoiceId=${invoiceId} has no recipient email`,
      );
      throw new BadRequestException(
        'No recipient email address is available. Provide one in the request body or update the tenant record.',
      );
    }

    await this.queuesService.publishEmail({
      to: recipient,
      subject:
        dto.subject ??
        `Invoice ${invoice.invoiceNumber} from ${manager.firstName} ${manager.lastName}`,
      text:
        dto.message ??
        `Dear ${invoice.tenant?.firstName ?? 'Tenant'}, please find attached invoice ${invoice.invoiceNumber}.`,
      attachment: {
        filename,
        content: doc.buffer,
        contentType: doc.contentType,
      },
    });

    this.logger.log(
      `Invoice email queued: invoiceId=${invoiceId} to=${recipient} managerId=${managerId}`,
    );

    await this.prisma.db.orm.public.Invoice.where({
      id: invoiceId,
      managerId,
    }).update({
      emailSend: Temporal.Now.plainDateISO(),
    });

    return {
      message: 'Invoice email send to queue successfully',
      to: recipient,
      filename,
    };
  }

  async smsInvoicePdf(
    managerId: string,
    invoiceId: string,
    dto: SendDocumentDto,
  ) {
    const invoice = (await this.invoicesService.getForDelivery(
      managerId,
      invoiceId,
    )) as any;

    const manager = await this.getManager(managerId);

    const recipient = dto.to ?? invoice.tenant?.phone ?? null;
    if (!recipient) {
      this.logger.warn(
        `Invoice SMS rejected: invoiceId=${invoiceId} has no recipient phone`,
      );
      throw new BadRequestException(
        'No recipient phone number is available. Provide one in the request body or update the tenant record.',
      );
    }

    const email = invoice.tenant?.email;
    const senderName = manager.organization ?? `${manager.firstName} ${manager.lastName}`;
    const message = `Your invoice ${invoice.invoiceNumber} from ${senderName} has been sent to your email${email ? ` (${email})` : ''}. Please check your inbox.`;

    await this.queuesService.publishSms({
      to: recipient,
      message,
    });

    this.logger.log(
      `Invoice SMS queued: invoiceId=${invoiceId} to=${recipient} managerId=${managerId}`,
    );

    await this.prisma.db.orm.public.Invoice.where({
      id: invoiceId,
      managerId,
    }).update({
      smsSent: Temporal.Now.plainDateISO(),
    });

    return {
      message: 'Invoice SMS notification sent to queue successfully',
      to: recipient,
    };
  }

  /* ============================ RECEIPT ============================ */

  async generateReceiptPdf(
    managerId: string,
    receiptId: string,
  ): Promise<GeneratedDocument> {
    const receipt = (await this.receiptsService.getForDocument(
      managerId,
      receiptId,
    )) as any;

    const manager = await this.getManager(managerId);

    // Invoice (the primary one the payment was made against)
    const invoice = receipt.invoice;

    // Tenancy — for the property unit
    let propertyUnit = '—';
    if (invoice?.tenancyId) {
      const tenancy = await this.prisma.db.orm.public.Tenancy.where({
        id: invoice.tenancyId,
        managerId,
      }).first();
      propertyUnit = tenancy?.propertyUnit ?? '—';
    }

    /*
     * Each receipt certifies a specific amount: the linked
     * allocation's amount, or the unallocated remainder carried
     * forward as tenant credit.
     */
    const ownAllocation = receipt.paymentAllocation ?? null;
    const receiptAmount =
      ownAllocation?.amount ?? receipt.amount ?? receipt.payment.amount;

    const enrichAllocation = async (alloc: any) => {
      const allocInvoice = await this.prisma.db.orm.public.Invoice.where({
        id: alloc.invoiceId,
        managerId,
      }).first();

      return {
        id: alloc.id,
        invoiceId: alloc.invoiceId,
        invoiceNumber: allocInvoice?.invoiceNumber ?? '—',
        amount: alloc.amount,
        paymentReference:
          receipt.payment?.referenceNumber ?? receipt.payment?.id,
      };
    };

    let allocations: any[];

    if (ownAllocation) {
      allocations = [await enrichAllocation(ownAllocation)];
    } else if (receipt.amount) {
      allocations = [
        {
          id: 'carried-forward',
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          amount: receiptAmount,
          paymentReference:
            receipt.payment?.referenceNumber ?? receipt.payment?.id,
          label: 'Unallocated balance — carried forward as credit',
        },
      ];
    } else {
      allocations = await Promise.all(
        (receipt.allocations ?? []).map(enrichAllocation),
      );
    }

    const buffer = await this.pdfService.render((doc) =>
      buildReceiptPdf(doc, {
        manager: {
          firstName: manager.firstName,
          lastName: manager.lastName,
          organization: manager.organization,
          email: manager.billingEmail ?? manager.email,
          phone: manager.billingPhone ?? manager.phone,
          address: manager.billingAddress ?? manager.address,
        },
        receipt: {
          id: receipt.id,
          receiptNumber: receipt.receiptNumber,
          issuedAt: receipt.issuedAt,
          amount: receiptAmount,
          notes: receipt.notes,
        },
        payment: {
          id: receipt.payment.id,
          paymentDate: receipt.payment.paymentDate,
          amount: receipt.payment.amount,
          paymentMethod: receipt.payment.paymentMethod,
          referenceNumber: receipt.payment.referenceNumber,
          status: receipt.payment.status,
          notes: receipt.payment.notes,
        },
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        },
        allocations,
        tenant: receipt.tenant,
        property: receipt.property,
        tenancy: { propertyUnit },
      }),
    );

    return {
      buffer,
      filename: `${receipt.receiptNumber}.pdf`,
      contentType: 'application/pdf',
    };
  }

  async emailReceiptPdf(
    managerId: string,
    receiptId: string,
    dto: SendDocumentDto,
  ) {
    const receipt = (await this.receiptsService.getForDocument(
      managerId,
      receiptId,
    )) as any;

    const manager = await this.getManager(managerId);
    const doc = await this.generateReceiptPdf(managerId, receiptId);
    const filename = `receipt-${doc.filename}`;

    const recipient = dto.to ?? receipt.tenant?.email ?? null;
    if (!recipient) {
      this.logger.warn(
        `Receipt email rejected: receiptId=${receiptId} has no recipient email`,
      );
      throw new BadRequestException(
        'No recipient email address is available. Provide one in the request body or update the tenant record.',
      );
    }

    await this.queuesService.publishEmail({
      to: recipient,
      subject:
        dto.subject ??
        `Receipt ${receipt.receiptNumber} from ${manager.firstName} ${manager.lastName}`,
      text:
        dto.message ??
        `Dear ${receipt.tenant?.firstName ?? 'Tenant'}, please find attached your receipt ${receipt.receiptNumber}.`,
      attachment: {
        filename,
        content: doc.buffer,
        contentType: doc.contentType,
      },
    });

    this.logger.log(
      `Receipt email queued: receiptId=${receiptId} to=${recipient} managerId=${managerId}`,
    );

    await this.prisma.db.orm.public.Receipt.where({
      id: receiptId,
      managerId,
    }).update({
      emailSend: Temporal.Now.plainDateISO(),
    });

    return {
      message: 'Receipt email queued successfully',
      to: recipient,
      filename,
    };
  }

  async smsReceiptPdf(
    managerId: string,
    receiptId: string,
    dto: SendDocumentDto,
  ) {
    const receipt = (await this.receiptsService.getForDocument(
      managerId,
      receiptId,
    )) as any;

    const manager = await this.getManager(managerId);

    const recipient = dto.to ?? receipt.tenant?.phone ?? null;
    if (!recipient) {
      this.logger.warn(
        `Receipt SMS rejected: receiptId=${receiptId} has no recipient phone`,
      );
      throw new BadRequestException(
        'No recipient phone number is available. Provide one in the request body or update the tenant record.',
      );
    }

    const email = receipt.tenant?.email;
    const senderName = manager.organization ?? `${manager.firstName} ${manager.lastName}`;
    const message = `Your receipt ${receipt.receiptNumber} from ${senderName} has been sent to your email${email ? ` (${email})` : ''}. Please check your inbox.`;

    await this.queuesService.publishSms({
      to: recipient,
      message,
    });

    this.logger.log(
      `Receipt SMS queued: receiptId=${receiptId} to=${recipient} managerId=${managerId}`,
    );

    await this.prisma.db.orm.public.Receipt.where({
      id: receiptId,
      managerId,
    }).update({
      smsSent: Temporal.Now.plainDateISO(),
    });

    return {
      message: 'Receipt SMS notification queued successfully',
      to: recipient,
    };
  }

  /* ============================ TENANT MESSAGES ============================ */

  async sendTenantMessage(dto: SendTenantMessageDto) {
    const results: any = {
      emailQueued: false,
      smsQueued: false,
    };

    if (dto.sendEmail) {
      if (!dto.email) {
        this.logger.warn('Tenant message rejected: sendEmail enabled but no email provided');
        throw new BadRequestException(
          'Email address is required when sendEmail is true',
        );
      }

      await this.queuesService.publishEmail({
        to: dto.email,
        subject: dto.subject,
        text: dto.message,
      });

      results.emailQueued = true;
      results.emailTo = dto.email;
    }

    if (dto.sendSms) {
      if (!dto.phone) {
        this.logger.warn('Tenant message rejected: sendSms enabled but no phone provided');
        throw new BadRequestException(
          'Phone number is required when sendSms is true',
        );
      }

      await this.queuesService.publishSms({
        to: dto.phone,
        message: dto.message,
      });

      results.smsQueued = true;
      results.smsTo = dto.phone;
    }

    if (!dto.sendEmail && !dto.sendSms) {
      this.logger.warn('Tenant message rejected: no delivery channel enabled');
      throw new BadRequestException(
        'At least one delivery channel (sendEmail or sendSms) must be enabled',
      );
    }

    this.logger.log(
      `Tenant message queued: email=${results.emailQueued ? results.emailTo : 'no'} sms=${results.smsQueued ? results.smsTo : 'no'}`,
    );

    return {
      message: 'Tenant message queued successfully',
      ...results,
    };
  }

  /* ============================ BULK ============================ */

  async sendBulkTenantMessage(dto: BulkSendTenantMessageDto) {
    if (!dto.sendEmail && !dto.sendSms) {
      this.logger.warn(
        'Bulk tenant message rejected: no delivery channel enabled',
      );
      throw new BadRequestException(
        'At least one delivery channel (sendEmail or sendSms) must be enabled',
      );
    }

    const results = await Promise.allSettled(
      dto.recipients.map((recipient) =>
        this.sendTenantMessage({
          email: recipient.email ?? '',
          phone: recipient.phone ?? '',
          sendEmail: dto.sendEmail,
          sendSms: dto.sendSms,
          subject: dto.subject,
          message: dto.message,
        }),
      ),
    );

    const sent: any[] = [];
    const errors: Array<{ index: number; recipient: any; error: string }> = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        sent.push({
          index,
          recipient: dto.recipients[index],
          ...result.value,
        });
      } else {
        errors.push({
          index,
          recipient: dto.recipients[index],
          error:
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
        });
      }
    });

    if (errors.length > 0) {
      this.logger.warn(
        `Bulk tenant message: ${sent.length}/${dto.recipients.length} queued, ${errors.length} failed`,
      );
    } else {
      this.logger.log(
        `Bulk tenant message: ${sent.length} messages queued for ${dto.recipients.length} recipients`,
      );
    }

    return {
      message: 'Bulk tenant messages processed',
      total: dto.recipients.length,
      successful: sent.length,
      failed: errors.length,
      results: sent,
      errors,
    };
  }

  async bulkSendInvoices(managerId: string, dto: BulkSendDocumentsDto) {
    const results = await Promise.allSettled(
      dto.documentIds.map((invoiceId) =>
        this.invoicesService.queueDelivery(managerId, invoiceId, {
          channels: dto.channels,
        }),
      ),
    );

    const queued: any[] = [];
    const errors: Array<{ index: number; invoiceId: string; error: string }> =
      [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        queued.push(result.value);
      } else {
        errors.push({
          index,
          invoiceId: dto.documentIds[index],
          error:
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
        });
      }
    });

    if (errors.length > 0) {
      this.logger.warn(
        `Bulk invoice send: ${queued.length}/${dto.documentIds.length} queued, ${errors.length} failed managerId=${managerId}`,
      );
    } else {
      this.logger.log(
        `Bulk invoice send: ${queued.length} invoices queued for delivery managerId=${managerId}`,
      );
    }

    return {
      message: 'Bulk invoice delivery processed',
      total: dto.documentIds.length,
      successful: queued.length,
      failed: errors.length,
      results: queued,
      errors,
    };
  }

  async bulkSendReceipts(managerId: string, dto: BulkSendDocumentsDto) {
    const results = await Promise.allSettled(
      dto.documentIds.map(async (receiptId) => {
        const channelNames: InvoiceDeliveryChannel[] = [];
        const sends: Promise<any>[] = [];

        if (dto.channels.includes(InvoiceDeliveryChannel.EMAIL)) {
          channelNames.push(InvoiceDeliveryChannel.EMAIL);
          sends.push(
            this.emailReceiptPdf(managerId, receiptId, {} as SendDocumentDto),
          );
        }

        if (dto.channels.includes(InvoiceDeliveryChannel.SMS)) {
          channelNames.push(InvoiceDeliveryChannel.SMS);
          sends.push(
            this.smsReceiptPdf(managerId, receiptId, {} as SendDocumentDto),
          );
        }

        const channelResults = await Promise.allSettled(sends);

        const channels: Record<string, string> = {};
        let queuedCount = 0;
        channelResults.forEach((channelResult, channelIndex) => {
          const channel = channelNames[channelIndex];
          if (channelResult.status === 'fulfilled') {
            channels[channel] = 'QUEUED';
            queuedCount += 1;
          } else {
            channels[channel] =
              channelResult.reason instanceof Error
                ? channelResult.reason.message
                : String(channelResult.reason);
          }
        });

        if (queuedCount === 0) {
          throw new Error(
            `All channels failed: ${JSON.stringify(channels)}`,
          );
        }

        return { receiptId, channels };
      }),
    );

    const sent: any[] = [];
    const errors: Array<{ index: number; receiptId: string; error: string }> =
      [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        sent.push(result.value);
      } else {
        errors.push({
          index,
          receiptId: dto.documentIds[index],
          error:
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
        });
      }
    });

    if (errors.length > 0) {
      this.logger.warn(
        `Bulk receipt send: ${sent.length}/${dto.documentIds.length} queued, ${errors.length} failed managerId=${managerId}`,
      );
    } else {
      this.logger.log(
        `Bulk receipt send: ${sent.length} receipts queued for delivery managerId=${managerId}`,
      );
    }

    return {
      message: 'Bulk receipt delivery processed',
      total: dto.documentIds.length,
      successful: sent.length,
      failed: errors.length,
      results: sent,
      errors,
    };
  }

  /* ============================ HELPERS ============================ */

  private async getManager(managerId: string) {
    const organization = await this.prisma.db.orm.public.Organization.where({
      id: managerId,
    }).first();

    if (!organization) {
      this.logger.warn(`Manager lookup failed: id=${managerId} not found`);
      throw new NotFoundException('Manager not found');
    }

    const owner = await this.prisma.db.orm.public.User.where({
      id: organization.ownerId,
    }).first();

    return {
      id: organization.id,
      firstName: owner?.firstName ?? '',
      lastName: owner?.lastName ?? '',
      organization: organization.name,
      email: organization.billingEmail,
      phone: organization.billingPhone,
      address: organization.billingAddress,
      billingEmail: organization.billingEmail,
      billingPhone: organization.billingPhone,
      billingAddress: organization.billingAddress,
      officeAddress: organization.officeAddress,
    };
  }
}
