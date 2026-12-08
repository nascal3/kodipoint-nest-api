import Decimal from 'decimal.js';
import {
  formatCurrency,
  formatDate,
  invoiceStatusBadge,
  managerFullName,
  tenantFullName,
} from '../utils/format';

const COLORS = {
  ink: '#0f172a',
  slate: '#1e293b',
  muted: '#64748b',
  secondary: '#475569',
  border: '#e2e8f0',
  strongBorder: '#cbd5e1',
  panel: '#f8fafc',
  tableHeader: '#f1f5f9',
  tableLabel: '#334155',
};

type TextStyle = {
  size: number;
  color: string;
  bold?: boolean;
  lineGap?: number;
  characterSpacing?: number;
};

const TEXT = {
  issuer: { size: 20, color: COLORS.ink, bold: true },
  invoiceNumber: { size: 14, color: COLORS.ink, bold: true },
  contact: { size: 9.5, color: COLORS.muted, lineGap: 2.5 },
  cardTitle: {
    size: 8.5,
    color: COLORS.muted,
    bold: true,
    characterSpacing: 0.35,
  },
  detail: { size: 9.75, color: COLORS.ink, lineGap: 3 },
  detailBold: { size: 9.75, color: COLORS.ink, lineGap: 3, bold: true },
  reference: { size: 7.75, color: COLORS.ink },
  tableLabel: {
    size: 8.5,
    color: COLORS.tableLabel,
    bold: true,
    characterSpacing: 0.3,
  },
  item: { size: 9.5, color: COLORS.slate, lineGap: 2.5 },
  itemBold: { size: 9.5, color: COLORS.slate, lineGap: 2.5, bold: true },
  note: { size: 9.25, color: COLORS.secondary, lineGap: 2.75 },
  sectionTitle: { size: 9.25, color: COLORS.ink, bold: true },
  balance: { size: 11, color: COLORS.slate, bold: true },
  footer: { size: 8.5, color: COLORS.muted },
} satisfies Record<string, TextStyle>;

export interface InvoicePdfData {
  manager: {
    firstName: string;
    lastName: string;
    organization?: string | null;
    email: string;
    phone: string;
    address: string;
  };
  invoice: {
    id: string;
    invoiceNumber: string;
    issueDate: Date | string;
    dueDate: Date | string;
    status: string;
    type?: string;
    subtotal: string;
    totalAmount: string;
    amountPaid: string;
    balanceDue: string;
    prepaymentCredit?: string;
    notes?: string | null;
  };
  items: Array<{
    description: string;
    quantity: string;
    unitAmount: string;
    totalAmount: string;
  }>;
  payments: Array<{
    paymentDate: Date | string;
    amount: string;
    paymentMethod: string;
    referenceNumber?: string | null;
    kind?: string;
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

export function buildInvoicePdf(
  doc: PDFKit.PDFDocument,
  data: InvoicePdfData,
): void {
  const { invoice, manager, property } = data;
  const invoiceTypeLabel =
    invoice.type === 'DEPOSIT' ? 'Deposit Invoice' : 'Rental Invoice';
  const money = (value: string) =>
    formatCurrency(value, property.currency ?? '--');
  const date = (value: Parameters<typeof formatDate>[0]) =>
    formatDate(value, 'en-US');
  const left = doc.page.margins.left + 2;
  const right = doc.page.width - doc.page.margins.right - 2;
  const width = right - left;
  const pageTop = doc.page.margins.top;
  const pageBottom = doc.page.height - doc.page.margins.bottom - 6;
  doc.info.Title = `${invoiceTypeLabel} - ${invoice.invoiceNumber}`;

  const useStyle = (style: TextStyle) =>
    doc
      .font(style.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(style.size)
      .fillColor(style.color);

  const measure = (value: string, textWidth: number, style: TextStyle) =>
    useStyle(style).heightOfString(value, {
      width: textWidth,
      lineGap: style.lineGap,
      characterSpacing: style.characterSpacing,
    });

  const drawText = (
    value: string,
    x: number,
    y: number,
    textWidth: number,
    style: TextStyle,
    align: 'left' | 'center' | 'right' = 'left',
  ) => {
    useStyle(style).text(value, x, y, {
      width: textWidth,
      lineGap: style.lineGap,
      characterSpacing: style.characterSpacing,
      align,
    });
    return doc.y;
  };

  const rule = (
    x1: number,
    x2: number,
    y: number,
    color: string = COLORS.border,
    thickness = 0.65,
  ) =>
    doc
      .lineWidth(thickness)
      .strokeColor(color)
      .moveTo(x1, y)
      .lineTo(x2, y)
      .stroke();

  const panel = (x: number, y: number, panelWidth: number, height: number) =>
    doc
      .lineWidth(0.75)
      .roundedRect(x, y, panelWidth, height, 4)
      .fillAndStroke(COLORS.panel, COLORS.border);

  let y = pageTop + 20;
  const ensureRoom = (height: number) => {
    if (y + height > pageBottom && y > pageTop) {
      doc.addPage();
      y = pageTop;
    }
  };

  const invoiceColumnWidth = 150;
  const issuerWidth = width - invoiceColumnWidth - 8;
  const status = invoice.status.trim().toUpperCase();
  const badge = invoiceStatusBadge(status);
  const badgeLabel = `STATUS: ${status.replaceAll('_', ' ')}`;
  const badgeStyle = {
    size: 9,
    color: badge.text,
    bold: true,
    characterSpacing: 0.3,
  };
  const badgeWidth =
    useStyle(badgeStyle).widthOfString(badgeLabel, {
      characterSpacing: badgeStyle.characterSpacing,
    }) + 20;
  doc
    .lineWidth(0.75)
    .roundedRect(right - badgeWidth, y, badgeWidth, 17, 3)
    .fillAndStroke(badge.background, badge.border);
  drawText(
    badgeLabel,
    right - badgeWidth,
    y + 3,
    badgeWidth,
    badgeStyle,
    'center',
  );
  const invoiceEnd = drawText(
    `#${invoice.invoiceNumber}`,
    right - invoiceColumnWidth,
    y + 23,
    invoiceColumnWidth,
    TEXT.invoiceNumber,
    'right',
  );

  const issuerName = manager.organization?.trim() || managerFullName(manager);
  let issuerEnd = drawText(issuerName, left, y, issuerWidth, TEXT.issuer) + 6;
  issuerEnd = drawText(
    manager.address,
    left,
    issuerEnd,
    issuerWidth,
    TEXT.contact,
  );
  issuerEnd = drawText(
    `Phone: ${manager.phone} | Email: ${manager.email}`,
    left,
    issuerEnd,
    issuerWidth,
    TEXT.contact,
  );
  y = Math.max(issuerEnd, invoiceEnd) + 17;
  rule(left, right, y);
  y += 20;

  const propertyAddress = [
    property.addressLine1,
    property.addressLine2,
    property.city,
    property.state,
    property.postalCode,
  ]
    .filter(Boolean)
    .join(', ');
  const tenantLines = [
    { value: tenantFullName(data.tenant), style: TEXT.detailBold },
    {
      value: `Unit / Property Details: ${property.name} — ${data.tenancy.propertyUnit}`,
      style: TEXT.detail,
    },
    { value: `Address: ${propertyAddress}`, style: TEXT.detail },
  ];
  const detailRows = [
    {
      label: 'Invoice Date: ',
      value: date(invoice.issueDate),
      style: TEXT.detail,
    },
    { label: 'Due Date: ', value: date(invoice.dueDate), style: TEXT.detail },
    {
      label: 'Invoice Type: ',
      value: invoice.type === 'DEPOSIT' ? 'Deposit' : 'Rental',
      style: TEXT.detail,
    },
    { label: 'Reference ID: ', value: invoice.id, style: TEXT.reference },
  ];
  const cardGap = 15;
  const cardWidth = (width - cardGap) / 2;
  const cardPadding = 12;
  const cardTextWidth = cardWidth - 2 * cardPadding;
  const cardBodyOffset = 27;
  const detailsX = right - cardWidth;
  const details = detailRows.map((row) => {
    const labelWidth = useStyle(TEXT.detailBold).widthOfString(row.label);
    return {
      ...row,
      labelWidth,
      height: Math.max(
        measure(row.label, cardTextWidth, TEXT.detailBold),
        measure(row.value, cardTextWidth - labelWidth, row.style) +
          TEXT.detail.size -
          row.style.size,
      ),
    };
  });
  const tenantHeight = tenantLines.reduce(
    (height, line) => height + measure(line.value, cardTextWidth, line.style),
    0,
  );
  const detailsHeight = details.reduce((height, row) => height + row.height, 0);
  const cardHeight = Math.max(
    82,
    cardBodyOffset + Math.max(tenantHeight, detailsHeight) + cardPadding,
  );
  ensureRoom(cardHeight);
  panel(left, y, cardWidth, cardHeight);
  panel(detailsX, y, cardWidth, cardHeight);

  drawText(
    'ISSUED TO (TENANT)',
    left + cardPadding,
    y + 10,
    cardTextWidth,
    TEXT.cardTitle,
  );
  let cardY = y + cardBodyOffset;
  for (const line of tenantLines) {
    cardY = drawText(
      line.value,
      left + cardPadding,
      cardY,
      cardTextWidth,
      line.style,
    );
  }

  drawText(
    'INVOICE DETAILS',
    detailsX + cardPadding,
    y + 10,
    cardTextWidth,
    TEXT.cardTitle,
  );
  cardY = y + cardBodyOffset;
  for (const row of details) {
    const x = detailsX + cardPadding;
    useStyle(TEXT.detailBold).text(row.label, x, cardY, { lineBreak: false });
    drawText(
      row.value,
      x + row.labelWidth,
      cardY + TEXT.detail.size - row.style.size,
      cardTextWidth - row.labelWidth,
      row.style,
    );
    cardY += row.height;
  }
  y += cardHeight + 22;

  const columnDefinitions = [
    { label: 'DESCRIPTION', fraction: 0.51, align: 'left' },
    { label: 'QTY', fraction: 0.13, align: 'center' },
    { label: 'UNIT PRICE', fraction: 0.185, align: 'right' },
    { label: 'TOTAL AMOUNT', fraction: 0.175, align: 'right' },
  ] as const;
  const cellPadding = 9;
  let columnX = left;
  const columns = columnDefinitions.map((column) => {
    const columnWidth = width * column.fraction;
    const x = columnX + cellPadding;
    columnX += columnWidth;
    return { ...column, x, width: columnWidth - 2 * cellPadding };
  });

  const tableHeaderHeight = 26;
  const minimumRowHeight = 30;
  const drawTableHeader = () => {
    doc.rect(left, y, width, tableHeaderHeight).fill(COLORS.tableHeader);
    for (const column of columns) {
      const extraWidth = column.align === 'right' ? cellPadding : 0;
      drawText(
        column.label,
        column.x - extraWidth,
        y + 7,
        column.width + extraWidth,
        TEXT.tableLabel,
        column.align,
      );
    }
    y += tableHeaderHeight;
    rule(left, right, y, COLORS.strongBorder, 1);
  };

  ensureRoom(tableHeaderHeight + (data.items.length ? minimumRowHeight : 0));
  drawTableHeader();
  for (const item of data.items) {
    const values = [
      item.description,
      String(item.quantity),
      money(item.unitAmount),
      money(item.totalAmount),
    ];
    const cells = columns.map((column, index) => ({
      ...column,
      value: values[index],
      style: index === 0 ? TEXT.itemBold : TEXT.item,
    }));
    const rowHeight = Math.max(
      minimumRowHeight,
      ...cells.map((cell) => measure(cell.value, cell.width, cell.style) + 16),
    );
    if (y + rowHeight > pageBottom && y > pageTop + tableHeaderHeight) {
      doc.addPage();
      y = pageTop;
      drawTableHeader();
    }

    const drawCell = (cell: (typeof cells)[number]) =>
      drawText(cell.value, cell.x, y + 8, cell.width, cell.style, cell.align);

    if (y + rowHeight <= pageBottom) {
      cells.forEach(drawCell);
      y += rowHeight;
    } else {
      // A description taller than a page flows after its quantities and prices.
      cells.slice(1).forEach(drawCell);
      const continueTable = () => {
        y = pageTop;
        drawTableHeader();
        useStyle(TEXT.itemBold);
        doc.y = y + 8;
      };
      doc.on('pageAdded', continueTable);
      try {
        y = drawCell(cells[0]) + 8;
      } finally {
        doc.off('pageAdded', continueTable);
      }
    }
    rule(left, right, y);
  }
  y += 19;

  const isDepositInvoice = invoice.type === 'DEPOSIT';
  const totals = {
    rent: new Decimal(0),
    charges: new Decimal(0),
    broughtForward: new Decimal(0),
  };
  if (!isDepositInvoice) {
    for (const item of data.items) {
      const description = item.description.trim().toLowerCase();
      if (description === 'monthly rent') {
        totals.rent = totals.rent.plus(item.totalAmount);
      } else if (description === 'balance brought forward') {
        totals.broughtForward = totals.broughtForward.plus(item.totalAmount);
      } else {
        totals.charges = totals.charges.plus(item.totalAmount);
      }
    }
  }
  const summaryRows: Array<{
    label: string;
    amount: string;
    style?: TextStyle;
    divider?: boolean;
  }> = isDepositInvoice
    ? []
    : [
        { label: 'Rent', amount: totals.rent.toFixed(2) },
        { label: 'Service Charges', amount: totals.charges.toFixed(2) },
        {
          label: 'Balance Brought Forward',
          amount: totals.broughtForward.toFixed(2),
        },
      ];
  summaryRows.push(
    {
      label: 'Subtotal',
      amount: invoice.subtotal,
      style: TEXT.sectionTitle,
      divider: true,
    },
    {
      label: 'Total Amount',
      amount: invoice.totalAmount,
      style: TEXT.sectionTitle,
    },
    { label: 'Amount Paid', amount: invoice.amountPaid },
  );
  if (
    invoice.prepaymentCredit &&
    !new Decimal(invoice.prepaymentCredit).isZero()
  ) {
    summaryRows.push({
      label: 'Prepayment Brought Forward',
      amount: invoice.prepaymentCredit,
    });
  }
  summaryRows.push({
    label: 'Balance Due',
    amount: invoice.balanceDue,
    style: TEXT.balance,
    divider: true,
  });

  const summaryWidth = width * 0.448;
  const summaryX = right - summaryWidth;
  const summaryPadding = 13;
  const summaryTextWidth = summaryWidth - 2 * summaryPadding;
  const summary = summaryRows.map((row) => {
    const label = `${row.label}:`;
    const amount = money(row.amount);
    const style = row.style ?? TEXT.note;
    const amountWidth = Math.min(
      summaryTextWidth * 0.5,
      useStyle(style).widthOfString(amount) + 1,
    );
    const labelWidth = summaryTextWidth - amountWidth - 5;
    const height = Math.max(
      17.25,
      measure(label, labelWidth, style) + 3,
      measure(amount, amountWidth, style) + 3,
    );
    return { ...row, label, amount, style, height, amountWidth, labelWidth };
  });
  const summaryHeight = summary.reduce(
    (height, row) => height + row.height + (row.divider ? 6 : 0),
    2 * summaryPadding,
  );

  const notesTitle = 'Payment Instructions & Notes';
  const instructions =
    invoice.notes?.trim() ||
    'Please make payments directly to the designated property management account.';
  const notes = `${instructions}\n• Reference: ${invoice.id}`;
  const notesWidth = summaryX - left - 19;
  const notesPadding = 11;
  const notesTextWidth = notesWidth - 2 * notesPadding;
  const notesHeight =
    2 * notesPadding + 13 + measure(notes, notesTextWidth, TEXT.note);
  const notesFitOnPage = notesHeight <= pageBottom - pageTop;
  ensureRoom(
    notesFitOnPage ? Math.max(notesHeight, summaryHeight) : summaryHeight,
  );

  panel(summaryX, y, summaryWidth, summaryHeight);
  const summaryLeft = summaryX + summaryPadding;
  const summaryRight = right - summaryPadding;
  let summaryY = y + summaryPadding;
  for (const row of summary) {
    if (row.divider) {
      rule(
        summaryLeft,
        summaryRight,
        summaryY + 2,
        row.style === TEXT.balance ? COLORS.strongBorder : COLORS.border,
      );
      summaryY += 6;
    }
    drawText(row.label, summaryLeft, summaryY, row.labelWidth, row.style);
    drawText(
      row.amount,
      summaryRight - row.amountWidth,
      summaryY,
      row.amountWidth,
      row.style,
      'right',
    );
    summaryY += row.height;
  }

  if (notesFitOnPage) {
    doc
      .save()
      .lineWidth(0.75)
      .dash(2, { space: 1.5 })
      .roundedRect(left, y, notesWidth, notesHeight, 4)
      .stroke(COLORS.strongBorder)
      .restore();
  }
  drawText(
    notesTitle,
    left + notesPadding,
    y + notesPadding,
    notesTextWidth,
    TEXT.sectionTitle,
  );
  const notesEnd = drawText(
    notes,
    left + notesPadding,
    y + notesPadding + 13,
    notesTextWidth,
    TEXT.note,
  );
  y =
    (notesFitOnPage ? y + Math.max(notesHeight, summaryHeight) : notesEnd) + 19;

  let showPaymentHeading = true;
  for (const payment of data.payments) {
    const line = [
      date(payment.paymentDate),
      payment.kind === 'PREPAYMENT' ? 'Prepayment' : payment.paymentMethod,
      money(payment.amount),
      payment.referenceNumber,
    ]
      .filter(Boolean)
      .join('  ·  ');
    const paymentHeight = measure(line, width, TEXT.note);
    const page = doc.page;
    ensureRoom(paymentHeight + (showPaymentHeading ? 16 : 0));
    if (showPaymentHeading || doc.page !== page) {
      drawText('Payments Received', left, y, width, TEXT.sectionTitle);
      y += 16;
      showPaymentHeading = false;
    }
    y = drawText(line, left, y, width, TEXT.note) + 2;
  }

  const { start, count } = doc.bufferedPageRange();
  for (let index = 0; index < count; index++) {
    doc.switchToPage(start + index);
    doc
      .lineWidth(0.65)
      .rect(0.4, 18, doc.page.width - 0.8, doc.page.height - 36)
      .stroke('#e0e0e0');
    const footerY = doc.page.height - 45;
    rule(left, right, footerY);
    useStyle(TEXT.footer);
    const pageLabel = `Page ${index + 1} of ${count}`;
    doc.text(
      `${invoiceTypeLabel} — ${invoice.invoiceNumber}`,
      left,
      footerY + 10,
      { lineBreak: false },
    );
    doc.text(pageLabel, right - doc.widthOfString(pageLabel), footerY + 10, {
      lineBreak: false,
    });
  }
}
