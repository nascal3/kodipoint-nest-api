import {
  formatCurrency,
  formatDateTime,
  formatPaymentStatus,
  managerFullName,
  tenantFullName,
} from '../utils/format';

const COLORS = {
  primary: '#0e1729',
  body: '#1d293b',
  soft: '#465469',
  muted: '#64748b',
  line: '#e2e8f0',
  lineStrong: '#cbd5e1',
  frame: '#e0e0e0',
  card: '#f8fafc',
  headerBg: '#f1f5f9',
  green: '#166533',
  signatureLine: '#94a3b8',
};

export interface ReceiptPdfData {
  manager: {
    firstName: string;
    lastName: string;
    organization?: string | null;
    email: string;
    phone: string;
    address: string;
  };
  receipt: {
    id: string;
    receiptNumber: string;
    issuedAt: Date | string;
    amount?: string | null;
    notes?: string | null;
  };
  payment: {
    id: string;
    paymentDate: Date | string;
    amount: string;
    paymentMethod: string;
    referenceNumber?: string | null;
    status: string;
    notes?: string | null;
  };
  invoice: {
    id: string;
    invoiceNumber: string;
  };
  allocations: Array<{
    id: string;
    invoiceId: string;
    invoiceNumber: string;
    amount: string;
    paymentReference?: string | null;
    label?: string | null;
  }>;
  tenant: {
    firstName: string;
    lastName: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  };
  property: {
    name: string;
    addressLine1: string;
    addressLine2?: string | null;
    city: string;
    state?: string | null;
    postalCode?: string | null;
    country: string;
    currency?: string;
  };
  tenancy: {
    propertyUnit: string;
  };
}

function statusTone(status: string) {
  const s = String(status ?? '')
    .trim()
    .toUpperCase();
  if (['SUCCESSFUL', 'COMPLETED', 'CONFIRMED'].includes(s)) {
    return {
      bg: '#f0fdf4',
      border: '#bbf7d0',
      text: '#166533',
      accent: '#16a34a',
    };
  }
  if (['FAILED', 'DECLINED'].includes(s)) {
    return {
      bg: '#fef2f2',
      border: '#fecaca',
      text: '#dc2626',
      accent: '#ef4444',
    };
  }
  if (['PENDING', 'PROCESSING'].includes(s)) {
    return {
      bg: '#fffbeb',
      border: '#fde68a',
      text: '#d97706',
      accent: '#f59e0b',
    };
  }
  if (s === 'REVERSED') {
    return {
      bg: '#faf5ff',
      border: '#e9d5ff',
      text: '#7e22ce',
      accent: '#a855f7',
    };
  }
  return {
    bg: '#f8fafc',
    border: '#e2e8f0',
    text: '#475569',
    accent: '#64748b',
  };
}

export function buildReceiptPdf(
  doc: PDFKit.PDFDocument,
  data: ReceiptPdfData,
): void {
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const contentWidth = right - left;
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  const managerName =
    data.manager.organization?.trim() || managerFullName(data.manager);
  const tenantName = tenantFullName(data.tenant);
  const statusLabel = formatPaymentStatus(data.payment.status);
  const tone = statusTone(data.payment.status);
  const amountReceived = data.receipt.amount ?? data.payment.amount;
  const money = (value: string) =>
    formatCurrency(value, data.property.currency ?? '--');

  const propertyAddress = [
    data.property.addressLine1,
    data.property.addressLine2,
    data.property.city,
    data.property.state,
    data.property.postalCode,
    data.property.country,
  ]
    .filter(Boolean)
    .join(', ');

  /* ============================================================
   * 1. HEADER — issuer details (left) | status pill + receipt no.
   *    (The page frame is drawn for every page in the footer pass.)
   * ============================================================ */

  const y = doc.page.margins.top + 16;

  doc.font('Helvetica-Bold').fontSize(19).fillColor(COLORS.primary);
  doc.text(managerName, left, y, { width: contentWidth - 180 });

  const statusText = statusLabel.toUpperCase();
  doc.font('Helvetica-Bold').fontSize(9);
  const pillW = doc.widthOfString(statusText) + 22;
  const pillH = 18;
  const pillX = right - pillW;
  const pillY = y + 2;

  doc
    .roundedRect(pillX, pillY, pillW, pillH, 4)
    .fillAndStroke(tone.bg, tone.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(tone.text)
    .text(statusText, pillX, pillY + 4.5, {
      width: pillW,
      align: 'center',
      lineBreak: false,
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor(COLORS.primary)
    .text(`#${data.receipt.receiptNumber}`, left, y + 26, {
      width: contentWidth,
      align: 'right',
      lineBreak: false,
    });

  doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted);
  doc.text(data.manager.address, left, y + 34, {
    width: contentWidth - 180,
  });
  doc.text(
    `Phone: ${data.manager.phone}  |  Email: ${data.manager.email}`,
    left,
    y + 46,
    { width: contentWidth - 180 },
  );

  /* ============================================================
   * 3. HEADER DIVIDER
   * ============================================================ */

  const dividerY = y + 79;
  doc
    .strokeColor(COLORS.line)
    .lineWidth(0.75)
    .moveTo(left, dividerY)
    .lineTo(right, dividerY)
    .stroke();

  /* ============================================================
   * 4. PAYER + RECEIPT DETAILS CARDS
   * ============================================================ */

  const cardY = dividerY + 19;
  const cardH = 81;
  const cardGap = 16;
  const cardW = (contentWidth - cardGap) / 2;
  const cardRightX = left + cardW + cardGap;

  const drawCard = (x: number) => {
    doc
      .roundedRect(x, cardY, cardW, cardH, 5)
      .fillAndStroke(COLORS.card, COLORS.line);
  };

  const cardPad = 14;
  const labelY = cardY + 12;

  // Left card — payer
  drawCard(left);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text('RECEIVED FROM (PAYER)', left + cardPad, labelY, {
      width: cardW - cardPad * 2,
      lineBreak: false,
    });

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(COLORS.primary)
    .text(tenantName, left + cardPad, cardY + 30, {
      width: cardW - cardPad * 2,
    });

  doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.primary);
  doc.text(
    `Unit / Property: ${data.property.name} — ${data.tenancy.propertyUnit}`,
    left + cardPad,
    cardY + 46,
    { width: cardW - cardPad * 2 },
  );
  doc.text(`Address: ${propertyAddress}`, left + cardPad, cardY + 59, {
    width: cardW - cardPad * 2,
  });

  // Right card — receipt details
  drawCard(cardRightX);
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text('RECEIPT DETAILS', cardRightX + cardPad, labelY, {
      width: cardW - cardPad * 2,
      lineBreak: false,
    });

  const detailRows: Array<[string, string, number]> = [
    ['Issued Date:', formatDateTime(data.receipt.issuedAt), 10],
    ['Payment Method:', data.payment.paymentMethod, 10],
    ['Payment ID:', data.payment.id, 8],
  ];

  detailRows.forEach((row, idx) => {
    const rowY = cardY + 30 + idx * 16;
    const rowX = cardRightX + cardPad;

    doc.font('Helvetica-Bold').fontSize(row[2]).fillColor(COLORS.primary);
    const labelWidth = doc.widthOfString(row[0]);
    doc.text(row[0], rowX, rowY, { lineBreak: false });

    doc.font('Helvetica').fontSize(row[2]).fillColor(COLORS.primary);
    doc.text(row[1], rowX + labelWidth + 4, rowY, {
      width: cardW - cardPad * 2 - labelWidth - 4,
    });
  });

  /* ============================================================
   * 5. TOTAL AMOUNT RECEIVED CARD
   * ============================================================ */

  const amountCardY = cardY + cardH + 19;
  const amountCardH = 50;

  doc
    .roundedRect(left, amountCardY, contentWidth, amountCardH, 5)
    .fillAndStroke(COLORS.card, COLORS.lineStrong);

  doc
    .save()
    .strokeColor(tone.accent)
    .lineWidth(3)
    .lineCap('round')
    .moveTo(left + 1.5, amountCardY + 5)
    .lineTo(left + 1.5, amountCardY + amountCardH - 5)
    .stroke()
    .restore();

  const labelHeight = doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .heightOfString('TOTAL AMOUNT RECEIVED');

  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(COLORS.soft)
    .text(
      'TOTAL AMOUNT RECEIVED',
      left + 14,
      amountCardY + (amountCardH - labelHeight) / 2,
      { lineBreak: false },
    );

  const amountText = money(amountReceived);
  const amountHeight = doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .heightOfString(amountText);

  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor(COLORS.green)
    .text(amountText, left, amountCardY + (amountCardH - amountHeight) / 2, {
      width: contentWidth - 28,
      align: 'right',
      lineBreak: false,
    });

  /* ============================================================
   * 6. ALLOCATIONS TABLE
   *    Columns: APPLIED TO DOCUMENT | PAYMENT REFERENCE | ALLOCATED AMOUNT
   * ============================================================ */

  const tableTop = amountCardY + amountCardH + 18;
  const headerH = 26;

  // Column boundaries match the template proportions (~45% / ~30% / ~25%)
  const colBoundary1 = left + contentWidth * 0.45;
  const colBoundary2 = left + contentWidth * 0.75;

  const colDocX = left + 12;
  const colDocW = colBoundary1 - colDocX - 8;
  const colRefX = colBoundary1 + 12;
  const colRefW = colBoundary2 - colRefX - 8;
  const colAmtX = colBoundary2 + 12;
  const colAmtW = right - colAmtX - 12;

  // Header row
  doc.rect(left, tableTop, contentWidth, headerH).fill(COLORS.headerBg);
  doc
    .strokeColor(COLORS.lineStrong)
    .lineWidth(0.75)
    .rect(left, tableTop, contentWidth, headerH)
    .stroke();
  doc
    .moveTo(colBoundary1, tableTop)
    .lineTo(colBoundary1, tableTop + headerH)
    .moveTo(colBoundary2, tableTop)
    .lineTo(colBoundary2, tableTop + headerH)
    .stroke();

  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.muted);
  doc.text('APPLIED TO DOCUMENT', colDocX, tableTop + 9, {
    width: colDocW,
    lineBreak: false,
  });
  doc.text('PAYMENT REFERENCE', colRefX, tableTop + 9, {
    width: colRefW,
    lineBreak: false,
  });
  doc.text('ALLOCATED AMOUNT', colAmtX, tableTop + 9, {
    width: colAmtW,
    align: 'right',
    lineBreak: false,
  });

  doc
    .strokeColor(COLORS.lineStrong)
    .lineWidth(0.75)
    .moveTo(left, tableTop + headerH)
    .lineTo(right, tableTop + headerH)
    .stroke();

  let rowY = tableTop + headerH;

  const rows = data.allocations.length
    ? data.allocations
    : [
        {
          id: 'primary',
          invoiceId: data.invoice.id,
          invoiceNumber: data.invoice.invoiceNumber,
          amount: amountReceived,
          paymentReference: data.payment.referenceNumber ?? data.payment.id,
        },
      ];

  for (const alloc of rows) {
    const docTitle = alloc.label ?? `Invoice ${alloc.invoiceNumber}`;
    const docRef = `(Ref: ${alloc.invoiceId})`;
    const refLabel =
      alloc.paymentReference ?? data.payment.referenceNumber ?? data.payment.id;
    const amountLabel = money(alloc.amount);

    const titleHeight = doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .heightOfString(docTitle, { width: colDocW });
    const refHeight = doc
      .font('Helvetica')
      .fontSize(8.5)
      .heightOfString(docRef, { width: colDocW });
    const rowH = Math.max(24, titleHeight + refHeight + 16);

    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.body);
    doc.text(docTitle, colDocX, rowY + 8, { width: colDocW });

    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted);
    doc.text(docRef, colDocX, rowY + 8 + titleHeight + 2, {
      width: colDocW,
    });

    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.body);
    doc.text(refLabel, colRefX, rowY + 8, { width: colRefW });
    doc.text(amountLabel, colAmtX, rowY + 8, {
      width: colAmtW,
      align: 'right',
    });

    rowY += rowH;
    doc
      .strokeColor(COLORS.line)
      .lineWidth(0.5)
      .moveTo(left, rowY)
      .lineTo(right, rowY)
      .stroke();
  }

  doc
    .strokeColor(COLORS.lineStrong)
    .lineWidth(0.75)
    .rect(left, tableTop, contentWidth, rowY - tableTop)
    .stroke();

  /* ============================================================
   * 7. DOTTED DIVIDER
   * ============================================================ */

  const dottedY = rowY + 16;
  doc
    .dash(2, { space: 2 })
    .strokeColor(COLORS.lineStrong)
    .lineWidth(1)
    .moveTo(left, dottedY)
    .lineTo(right, dottedY)
    .stroke()
    .undash();

  /* ============================================================
   * 8. ACKNOWLEDGMENT + SIGNATURE BLOCK
   * ============================================================ */

  const sigX = left + contentWidth * 0.58;
  const sigWidth = right - sigX;
  const ackY = dottedY + 18;

  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text('Official Receipt Acknowledgment', left, ackY, {
      width: sigX - left - 16,
      lineBreak: false,
    });

  const acknowledgment =
    `This document serves as an official proof of payment for invoice ` +
    `${data.invoice.invoiceNumber} in the amount of ` +
    `${money(amountReceived)} processed via ` +
    `${data.payment.paymentMethod}.`;

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(acknowledgment, left, ackY + 16, {
      width: sigX - left - 16,
    });

  const sigLineY = ackY + 40;
  doc
    .strokeColor(COLORS.signatureLine)
    .lineWidth(0.75)
    .moveTo(sigX, sigLineY)
    .lineTo(right, sigLineY)
    .stroke();

  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(COLORS.soft)
    .text('Authorized Signature', sigX, sigLineY + 7, {
      width: sigWidth,
      align: 'center',
      lineBreak: false,
    });

  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor(COLORS.soft)
    .text(managerName, sigX, sigLineY + 20, {
      width: sigWidth,
      align: 'center',
    });

  /* ============================================================
   * 9. FOOTER — "Official Receipt — {no.}" | "Page i of n"
   *    plus the page frame, applied to every page
   * ============================================================ */

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);

    doc
      .lineWidth(0.75)
      .strokeColor(COLORS.frame)
      .rect(1, 18, pageWidth - 2, pageHeight - 36)
      .stroke();

    // PDFKit paginates text drawn below page.maxY(), so keep the
    // footer just inside the bottom margin.
    const footerY = doc.page.maxY() - 12;
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted);
    doc.text(`Official Receipt — #${data.receipt.receiptNumber}`, left, footerY, {
      width: contentWidth / 2,
      lineBreak: false,
    });
    doc.text(`Page ${i + 1} of ${range.count}`, left + contentWidth / 2, footerY, {
      width: contentWidth / 2,
      align: 'right',
      lineBreak: false,
    });
  }
}
