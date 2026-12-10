import { FeeOrganizationBranding, FeePaymentItem } from '../types/fees';

export interface FeeReceiptPayload {
  receipt_no: string;
  student_name: string;
  father_name?: string | null;
  admission_number?: string | null;
  class_name: string;
  section?: string | null;
  year_name?: string | null;
  payment_date: string;
  payment_mode?: string | null;
  particulars: string;
  paid_amount: number;
  balance_amount: number;
  organization?: FeeOrganizationBranding | null;
  items?: Array<{ particulars: string; amount: number }>;
}

const escapeHtml = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const convertTwoDigits = (n: number): string => {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
};

const convertThreeDigits = (n: number): string => {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rem ? convertTwoDigits(rem) : ''].filter(Boolean).join(' ');
};

export const amountToIndianWords = (amount: number): string => {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  if (num === 0) return 'Rupees Zero Only';

  let n = num;
  const parts: string[] = [];

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore > 0) parts.push(`${convertThreeDigits(crore)} Crore`);

  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh > 0) parts.push(`${convertTwoDigits(lakh)} Lakh`);

  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand > 0) parts.push(`${convertTwoDigits(thousand)} Thousand`);

  if (n > 0) parts.push(convertThreeDigits(n));

  return `Rupees ${parts.join(' ')} Only`;
};

const formatDateDDMMYYYY = (val?: string | null): string => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).substring(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const renderSingleReceiptCopy = (
  payload: FeeReceiptPayload,
  copyLabel?: string
): string => {
  const org = payload.organization || {};
  const schoolName = (org.organization_name || 'School ERP Academy').toUpperCase();
  const logoUrl = org.organization_logo_url || org.logo_url || '';
  const address = [org.address_line_1, org.city, org.state].filter(Boolean).join(', ');
  const yearLabel = payload.year_name || '';
  const gradeLabel = [payload.class_name, payload.section].filter(Boolean).join(' ');
  const lineItems =
    payload.items && payload.items.length > 0
      ? payload.items
      : [{ particulars: payload.particulars || 'Tuition Fee', amount: Number(payload.paid_amount || 0) }];

  const totalPaid = lineItems.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const words = amountToIndianWords(totalPaid);

  const compactDual = Boolean(copyLabel) && lineItems.length <= 4;

  return `
    <div class="receipt-box ${compactDual ? 'compact' : ''}">
      ${logoUrl ? `<img class="watermark" src="${escapeHtml(logoUrl)}" alt="" onerror="this.style.display='none'" />` : ''}
      <div class="receipt-inner">
      <div class="receipt-header">
        <div class="logo-wrap">
          ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" onerror="this.style.display='none'" />` : ''}
        </div>
        <div class="school-info">
          <div class="school-title">${escapeHtml(schoolName)}</div>
          ${address ? `<div class="school-sub">${escapeHtml(address)}</div>` : ''}
          <div class="receipt-subtitle">FEES RECEIPT ${yearLabel ? escapeHtml(yearLabel) : ''}</div>
        </div>
        <div class="copy-tag">${copyLabel ? escapeHtml(copyLabel) : ''}</div>
      </div>

      <div class="meta-grid">
        <div class="meta-col">
          <div class="meta-row"><span class="meta-lbl">Receipt No.</span><span class="meta-val">: <strong>${escapeHtml(payload.receipt_no)}</strong></span></div>
          <div class="meta-row"><span class="meta-lbl">Student Name</span><span class="meta-val">: <strong>${escapeHtml(payload.student_name)}</strong></span></div>
          <div class="meta-row"><span class="meta-lbl">Father's Name</span><span class="meta-val">: ${escapeHtml(payload.father_name || '—')}</span></div>
        </div>
        <div class="meta-col">
          <div class="meta-row"><span class="meta-lbl">Admission No.</span><span class="meta-val">: ${escapeHtml(payload.admission_number || '—')}</span></div>
          <div class="meta-row"><span class="meta-lbl">Grade</span><span class="meta-val">: ${escapeHtml(gradeLabel || '—')}</span></div>
          <div class="meta-row"><span class="meta-lbl">Date of Pay</span><span class="meta-val">: ${escapeHtml(formatDateDDMMYYYY(payload.payment_date))}</span></div>
        </div>
      </div>

      <table class="fee-table">
        <thead>
          <tr>
            <th style="width:64px;">Sl No.</th>
            <th>Particulars</th>
            <th style="width:155px;">Amount Paid</th>
          </tr>
        </thead>
        <tbody>
          ${lineItems
            .map(
              (item, idx) => `
            <tr>
              <td class="center">${idx + 1}</td>
              <td class="part-cell">${escapeHtml(item.particulars)}</td>
              <td class="num">${escapeHtml(Number(item.amount || 0).toLocaleString('en-IN'))}</td>
            </tr>
          `
            )
            .join('')}
          <tr class="grand-row">
            <td colspan="2"><strong>Grand Total</strong></td>
            <td class="num"><strong>Rs. ${escapeHtml(totalPaid.toLocaleString('en-IN'))}</strong></td>
          </tr>
        </tbody>
      </table>

      <table class="summary-table">
        <tbody>
          <tr>
            <td class="lbl-cell">Amount in Words</td>
            <td class="val-cell">${escapeHtml(words)}</td>
          </tr>
          <tr>
            <td class="lbl-cell">Due Amount</td>
            <td class="val-cell"><strong>Rs. ${escapeHtml(Number(payload.balance_amount || 0).toLocaleString('en-IN'))}</strong></td>
          </tr>
        </tbody>
      </table>

      <div class="signatory-row">
        <div class="pay-mode-note">${payload.payment_mode ? `Payment Mode: ${escapeHtml(payload.payment_mode)}` : ''}</div>
        <div class="signatory">Authorised Signatory</div>
      </div>
      </div>
    </div>
  `;
};

export const generateFeeReceiptHtml = (
  payload: FeeReceiptPayload,
  duplicateCopy = true
): string => {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Fee Receipt - ${escapeHtml(payload.receipt_no)}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 8px;
      font-family: Arial, Helvetica, sans-serif;
      color: #111827;
      background: #f8fafc;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-wrap {
      max-width: 780px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .receipt-box {
      position: relative;
      background: #ffffff;
      border: 1.5px solid #111827;
      padding: 14px 18px 16px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-box.compact {
      padding: 11px 16px 12px;
    }
    .receipt-inner {
      position: relative;
      z-index: 1;
    }
    .copy-divider {
      border-top: 1px dashed #94a3b8;
      margin: 0;
    }
    .watermark {
      position: absolute;
      left: 50%;
      top: 56%;
      transform: translate(-50%, -50%);
      width: 175px;
      height: 175px;
      object-fit: contain;
      opacity: 0.08;
      pointer-events: none;
      z-index: 0;
    }
    .receipt-header {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      gap: 10px;
    }
    .logo-wrap {
      width: 72px;
      height: 62px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-wrap img {
      max-width: 68px;
      max-height: 62px;
      object-fit: contain;
    }
    .school-info {
      flex: 1;
      text-align: center;
      min-width: 0;
    }
    .school-title {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0.3px;
      color: #111827;
      word-break: break-word;
    }
    .school-sub {
      font-size: 10.5px;
      color: #374151;
      margin-top: 2px;
      word-break: break-word;
    }
    .receipt-subtitle {
      font-size: 11.5px;
      font-weight: 800;
      margin-top: 4px;
      color: #111827;
    }
    .copy-tag {
      width: 72px;
      flex-shrink: 0;
      text-align: right;
      font-size: 9.5px;
      font-weight: 700;
      color: #4b5563;
      align-self: flex-start;
    }
    .meta-grid {
      position: relative;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px 24px;
      margin-bottom: 10px;
      font-size: 11px;
    }
    .meta-col {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .meta-row {
      display: flex;
      min-width: 0;
    }
    .meta-lbl {
      width: 102px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .meta-val {
      min-width: 0;
      word-break: break-word;
    }
    table.fee-table, table.summary-table {
      position: relative;
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    table.fee-table tr, table.summary-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.fee-table th, table.fee-table td,
    table.summary-table td {
      border: 1.3px solid #111827;
      padding: 4px 7px;
      word-break: break-word;
    }
    table.fee-table thead th {
      text-align: center;
      font-weight: 700;
      background: rgba(248, 250, 252, 0.8);
    }
    table.fee-table td.center {
      text-align: center;
    }
    table.fee-table td.num {
      text-align: right;
      font-weight: 600;
      white-space: nowrap;
    }
    table.summary-table {
      margin-top: 8px;
    }
    table.summary-table td.lbl-cell {
      width: 28%;
      font-weight: 700;
    }
    .signatory-row {
      position: relative;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 28px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-box.compact .signatory-row {
      margin-top: 22px;
    }
    .pay-mode-note {
      font-size: 10px;
      color: #4b5563;
    }
    .signatory {
      font-weight: 700;
      font-size: 11px;
      padding-top: 4px;
      min-width: 140px;
      text-align: right;
    }
    @media (max-width: 600px) {
      body { padding: 4px; }
      .receipt-box { padding: 10px 12px; }
      .meta-grid { grid-template-columns: 1fr; gap: 4px; }
      .logo-wrap, .copy-tag { width: 52px; }
    }
    @media print {
      body { background: #ffffff; padding: 0; margin: 0; }
      .page-wrap { max-width: none; gap: 12px; }
    }
  </style>
</head>
<body>
  <div class="page-wrap">
    ${renderSingleReceiptCopy(payload, duplicateCopy ? 'Parent Copy' : undefined)}
    ${duplicateCopy ? '<hr class="copy-divider" />' : ''}
    ${duplicateCopy ? renderSingleReceiptCopy(payload, 'Office Copy') : ''}
  </div>
</body>
</html>`;
};

export const mapPaymentToReceiptPayload = (
  payment: FeePaymentItem,
  student: {
    student_name: string;
    father_name?: string | null;
    admission_number?: string | null;
    class_name: string;
    section?: string | null;
    year_name?: string | null;
    organization?: FeeOrganizationBranding | null;
  }
): FeeReceiptPayload => ({
  receipt_no: payment.receipt_no,
  student_name: student.student_name,
  father_name: student.father_name,
  admission_number: student.admission_number,
  class_name: payment.class_name || student.class_name,
  section: student.section,
  year_name: student.year_name,
  payment_date: payment.payment_date,
  payment_mode: payment.payment_mode,
  particulars:
    payment.particulars ||
    payment.remarks ||
    String(payment.payment_type || 'Tuition Fee').replace(/_/g, ' '),
  paid_amount: Number(payment.paid_amount || 0),
  balance_amount: Number(payment.balance_after_payment ?? 0),
  organization: student.organization,
});
