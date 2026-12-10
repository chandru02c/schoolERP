import { Alert, Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { FeeOrgBranding, ParentFeePaymentItem, ParentStudentFeeData } from '../services/feesService';

const escapeHtml = (val: unknown): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const twoDigits = (n: number): string =>
  n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;

const threeDigits = (n: number): string => {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rem ? twoDigits(rem) : ''].filter(Boolean).join(' ');
};

export const amountToIndianWords = (amount: number): string => {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  if (num === 0) return 'Rupees Zero Only';
  let n = num;
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  if (crore > 0) parts.push(`${threeDigits(crore)} Crore`);
  const lakh = Math.floor(n / 100000); n %= 100000;
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n > 0) parts.push(threeDigits(n));
  return `Rupees ${parts.join(' ')} Only`;
};

const formatDDMMYYYY = (val?: string | null): string => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).substring(0, 10);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

export const buildMobileFeeReceiptHtml = (
  payment: ParentFeePaymentItem,
  student: ParentStudentFeeData,
  orgFallback?: FeeOrgBranding | null
): string => {
  const org = student.organization || orgFallback || {};
  const schoolName = (org.organization_name || 'School ERP Academy').toUpperCase();
  const logoUrl = org.organization_logo_url || org.logo_url || '';
  const addr = [org.address_line_1, org.city, org.state].filter(Boolean).join(', ');
  const yearLabel = student.year_name || '';
  const gradeLabel = [student.class_name, student.section].filter(Boolean).join(' ');
  const particulars = payment.particulars || payment.remarks || String(payment.payment_type || 'Tuition Fee').replace(/_/g, ' ');
  const paidAmt = Number(payment.paid_amount || 0);
  const dueAmt = Number(payment.balance_after_payment ?? student.balance_amount ?? 0);
  const words = amountToIndianWords(paidAmt);

  const singleBlock = `
    <div class="box">
      ${logoUrl ? `<img class="wm" src="${escapeHtml(logoUrl)}" onerror="this.style.display='none'" />` : ''}
      <div class="inner">
      <div class="hdr">
        <div class="logo">${logoUrl ? `<img src="${escapeHtml(logoUrl)}" onerror="this.style.display='none'" />` : ''}</div>
        <div class="ctr">
          <div class="sname">${escapeHtml(schoolName)}</div>
          ${addr ? `<div class="addr">${escapeHtml(addr)}</div>` : ''}
          <div class="rsub">FEES RECEIPT ${escapeHtml(yearLabel)}</div>
        </div>
        <div class="logo"></div>
      </div>
      <div class="meta">
        <div class="mcol">
          <div class="mrow"><span class="lbl">Receipt No.</span><span class="val">: <b>${escapeHtml(payment.receipt_no)}</b></span></div>
          <div class="mrow"><span class="lbl">Student Name</span><span class="val">: <b>${escapeHtml(student.student_name)}</b></span></div>
          <div class="mrow"><span class="lbl">Father's Name</span><span class="val">: ${escapeHtml(student.father_name || '—')}</span></div>
        </div>
        <div class="mcol">
          <div class="mrow"><span class="lbl">Admission No.</span><span class="val">: ${escapeHtml(student.admission_number || '—')}</span></div>
          <div class="mrow"><span class="lbl">Grade</span><span class="val">: ${escapeHtml(gradeLabel)}</span></div>
          <div class="mrow"><span class="lbl">Date of Pay</span><span class="val">: ${escapeHtml(formatDDMMYYYY(payment.payment_date))}</span></div>
        </div>
      </div>
      <table>
        <thead><tr><th style="width:60px;">Sl No.</th><th>Particulars</th><th style="width:140px;">Amount Paid</th></tr></thead>
        <tbody>
          <tr><td class="c">1</td><td>${escapeHtml(particulars)}</td><td class="r">${paidAmt.toLocaleString('en-IN')}</td></tr>
          <tr><td colspan="2"><b>Grand Total</b></td><td class="r"><b>Rs. ${paidAmt.toLocaleString('en-IN')}</b></td></tr>
        </tbody>
      </table>
      <table style="margin-top:8px;">
        <tbody>
          <tr><td style="width:30%;font-weight:700;">Amount in Words</td><td>${escapeHtml(words)}</td></tr>
          <tr><td style="width:30%;font-weight:700;">Due Amount</td><td><b>Rs. ${dueAmt.toLocaleString('en-IN')}</b></td></tr>
        </tbody>
      </table>
      <div class="sig">Authorised Signatory</div>
      </div>
    </div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111827; margin: 0; padding: 8px; }
    .wrap { display: flex; flex-direction: column; gap: 14px; }
    .box { position: relative; border: 1.5px solid #111827; padding: 12px 14px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
    .inner { position: relative; z-index: 1; }
    .wm { position: absolute; left: 50%; top: 55%; transform: translate(-50%,-50%); width: 165px; opacity: 0.08; z-index: 0; pointer-events: none; }
    .hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; gap: 8px; }
    .logo { width: 58px; height: 58px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
    .logo img { max-width: 58px; max-height: 58px; object-fit: contain; }
    .ctr { flex: 1; text-align: center; min-width: 0; }
    .sname { font-size: 16.5px; font-weight: 800; word-break: break-word; }
    .addr { font-size: 10px; color: #374151; margin-top: 2px; word-break: break-word; }
    .rsub { font-size: 11px; font-weight: 800; margin-top: 4px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 18px; margin-bottom: 8px; }
    .mcol { min-width: 0; }
    .mrow { display: flex; margin-bottom: 2px; min-width: 0; }
    .lbl { width: 96px; font-weight: 700; flex-shrink: 0; }
    .val { min-width: 0; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1.2px solid #111827; padding: 4px 6px; word-break: break-word; }
    th { text-align: center; }
    td.c { text-align: center; }
    td.r { text-align: right; font-weight: 700; white-space: nowrap; }
    .sig { text-align: right; font-weight: 700; margin-top: 24px; break-inside: avoid; page-break-inside: avoid; }
    @media print { body { padding: 0; } .wrap { gap: 12px; } }
  </style>
</head>
<body><div class="wrap">${singleBlock}${singleBlock}</div></body>
</html>`;
};

export const exportOrShareFeeReceipt = async (
  payment: ParentFeePaymentItem,
  student: ParentStudentFeeData,
  mode: 'download' | 'share',
  orgFallback?: FeeOrgBranding | null
): Promise<void> => {
  const html = buildMobileFeeReceiptHtml(payment, student, orgFallback);
  const safeNo = (payment.receipt_no || 'Receipt').replace(/[^a-zA-Z0-9_-]+/g, '_');

  if (Platform.OS === 'web') {
    const win = (globalThis as any).open?.('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
      return;
    }
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Print = require('expo-print');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Sharing = require('expo-sharing');
    if (Print?.printToFileAsync) {
      const { uri } = await Print.printToFileAsync({ html });
      if (Sharing?.isAvailableAsync && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Fee Receipt ${payment.receipt_no}` });
        return;
      }
      Alert.alert('Receipt PDF Ready', `Saved PDF receipt at:\n${uri}`);
      return;
    }
  } catch {
    // Fall back when expo-print is not bundled in native binary
  }

  const msg = [
    `${student.organization?.organization_name || 'School'} Fees Receipt #${payment.receipt_no}`,
    `Student: ${student.student_name} (${student.class_name} ${student.section})`,
    `Admission No: ${student.admission_number || '—'}`,
    `Date: ${formatDDMMYYYY(payment.payment_date)}`,
    `Particulars: ${payment.particulars || payment.payment_type}`,
    `Amount Paid: Rs. ${payment.paid_amount} (${amountToIndianWords(payment.paid_amount)})`,
    `Due Amount: Rs. ${payment.balance_after_payment ?? student.balance_amount}`,
  ].join('\n');

  const baseDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory || '';
  if (baseDir) {
    const fileUri = `${baseDir}FeeReceipt_${safeNo}.html`;
    await FileSystem.writeAsStringAsync(fileUri, html);
    if (mode === 'share') {
      await Share.share({ title: `Fee Receipt #${payment.receipt_no}`, message: msg, url: fileUri });
      return;
    }
    Alert.alert('Fee Receipt Saved', `Receipt saved to device:\n${fileUri}`);
    return;
  }

  await Share.share({ title: `Fee Receipt #${payment.receipt_no}`, message: msg });
};
