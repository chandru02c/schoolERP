import { ReportCardItem, GradingScaleItem } from '../types/academic';

const escapeHtml = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const DEFAULT_GRADING_SCALE: GradingScaleItem[] = [
  { grade: 'A+', min_percentage: 90, max_percentage: 100 },
  { grade: 'A', min_percentage: 80, max_percentage: 89 },
  { grade: 'B+', min_percentage: 70, max_percentage: 79 },
  { grade: 'B', min_percentage: 60, max_percentage: 69 },
  { grade: 'C', min_percentage: 50, max_percentage: 59 },
  { grade: 'D', min_percentage: 35, max_percentage: 49 },
  { grade: 'F', min_percentage: 0, max_percentage: 34 },
];

export interface OrgReportCardFallback {
  organization_name?: string;
  organization_logo_url?: string;
  logo_url?: string;
  school_image_url?: string;
  affiliation_name?: string;
  affiliation_number?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
}

export const generateReportCardHtml = (
  reportCard: ReportCardItem,
  orgFallback?: OrgReportCardFallback
): string => {
  const data = reportCard.report_data || {};
  const org = { ...(orgFallback || {}), ...(data.organization || {}) };
  const student = data.student || {};
  const term = data.term || {};
  const scholasticSubjects: any[] = Array.isArray(data.scholastic_subjects)
    ? data.scholastic_subjects
    : [];
  const coScholasticSubjects: any[] = Array.isArray(data.co_scholastic_subjects)
    ? data.co_scholastic_subjects
    : [];
  const attendance = data.attendance_summary || {
    total_working_days: reportCard.total_working_days ?? 0,
    present_days: reportCard.present_days ?? 0,
    absent_days: reportCard.absent_days ?? 0,
    attendance_percentage: reportCard.attendance_percentage ?? 0,
  };
  const gradingScale: GradingScaleItem[] =
    Array.isArray(data.grading_scale) && data.grading_scale.length > 0
      ? data.grading_scale
      : DEFAULT_GRADING_SCALE;
  const overall = data.overall_result || {
    total_max_marks: reportCard.total_max_marks ?? 0,
    total_obtained_marks: reportCard.total_obtained_marks ?? 0,
    percentage: reportCard.percentage ?? 0,
    overall_grade: reportCard.overall_grade || '—',
  };

  // Derive distinct exams across scholastic subjects in chronological order
  const examColumnsMap = new Map<string, { exam_name: string; max_marks: number }>();
  if (Array.isArray(data.exams_list) && data.exams_list.length > 0) {
    data.exams_list.forEach((ex: any) => {
      if (ex?.exam_name && !examColumnsMap.has(ex.exam_name)) {
        examColumnsMap.set(ex.exam_name, {
          exam_name: ex.exam_name,
          max_marks: Number(ex.max_marks || 0),
        });
      }
    });
  }
  scholasticSubjects.forEach((subj: any) => {
    (subj.exams || []).forEach((ex: any) => {
      if (ex?.exam_name && !examColumnsMap.has(ex.exam_name)) {
        examColumnsMap.set(ex.exam_name, {
          exam_name: ex.exam_name,
          max_marks: Number(ex.max_marks || 0),
        });
      }
    });
  });
  const examColumns = Array.from(examColumnsMap.values());

  const schoolName = org.organization_name || 'School Progress Report';
  const orgLogoUrl = org.organization_logo_url || org.logo_url || '';
  const schoolImageUrl = org.school_image_url || '';
  const addressParts = [org.address_line_1, org.address_line_2].filter(Boolean).join(', ');
  const cityStatePin = [org.city, org.state, org.postal_code].filter(Boolean).join(', ');
  const affiliationText = [
    org.affiliation_name ? `AFFILIATED TO ${org.affiliation_name}` : '',
    org.affiliation_number ? `AFFILIATION NO: ${org.affiliation_number}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const termName = term.term_name || reportCard.term_name || 'Term';
  const yearName = student.academic_year || reportCard.year_name || '';
  const studentName = student.student_name || reportCard.student_name || '';
  const classSec = `${student.class_name || reportCard.class_name || ''} ${student.section || reportCard.section || ''}`.trim();
  const rollNo = student.roll_number || reportCard.roll_number || '—';
  const admissionNo = student.admission_number || reportCard.registration_no || reportCard.student_code || '—';
  const fatherName = student.father_name || student.guardian_name || '—';
  const motherName = student.mother_name || '—';

  const coScholasticRows = coScholasticSubjects.length;
  const useTwoCoTables = coScholasticRows > 2;
  const coMid = useTwoCoTables ? Math.ceil(coScholasticRows / 2) : coScholasticRows;
  const coLeft = coScholasticSubjects.slice(0, coMid);
  const coRight = useTwoCoTables ? coScholasticSubjects.slice(coMid) : [];

  // Build SVG Performance Graph
  const svgWidth = 720;
  const svgHeight = 148;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const barCount = Math.max(scholasticSubjects.length, 1);
  const slotW = plotW / barCount;
  const barW = Math.min(38, Math.max(16, slotW * 0.52));

  const barsSvg = scholasticSubjects
    .map((subj, idx) => {
      const pct = Math.min(100, Math.max(0, Number(subj.percentage || 0)));
      const h = (pct / 100) * plotH;
      const x = padLeft + idx * slotW + (slotW - barW) / 2;
      const y = padTop + plotH - h;
      const shortLabel =
        String(subj.subject_name || '').length > 11
          ? `${String(subj.subject_name).slice(0, 10)}…`
          : String(subj.subject_name || '');
      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="#2c7a7b" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1a202c">${pct.toFixed(0)}%</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${svgHeight - 10}" text-anchor="middle" font-size="9.5" fill="#2d3748">${escapeHtml(shortLabel)}</text>
      `;
    })
    .join('');

  const gridLinesSvg = [0, 25, 50, 75, 100]
    .map((tick) => {
      const y = padTop + plotH - (tick / 100) * plotH;
      return `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${svgWidth - padRight}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1" />
        <text x="${padLeft - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#718096">${tick}</text>
      `;
    })
    .join('');

  const scholasticRowsHtml =
    scholasticSubjects.length === 0
      ? `<tr><td colspan="${examColumns.length + 5}" style="text-align:center;color:#718096;padding:12px;">No published scholastic exam marks recorded for this term.</td></tr>`
      : scholasticSubjects
          .map((subj) => {
            const examMap = new Map<string, any>();
            (subj.exams || []).forEach((ex: any) => {
              if (ex?.exam_name) examMap.set(ex.exam_name, ex);
            });
            const examCells = examColumns
              .map((col) => {
                const entry = examMap.get(col.exam_name);
                if (!entry) return `<td class="num">—</td>`;
                if (entry.is_absent) return `<td class="num" style="color:#c53030;">AB</td>`;
                return `<td class="num">${escapeHtml(Number(entry.scored_marks ?? 0).toFixed(1).replace(/\.0$/, ''))}</td>`;
              })
              .join('');

            return `
              <tr>
                <td class="subj-name">${escapeHtml(subj.subject_name)}</td>
                ${examCells}
                <td class="num bold">${escapeHtml(Number(subj.obtained_marks ?? 0).toFixed(1))}</td>
                <td class="num">${escapeHtml(Number(subj.max_marks ?? 0).toFixed(0))}</td>
                <td class="num">${escapeHtml(Number(subj.percentage ?? 0).toFixed(1))}%</td>
                <td class="num bold">${escapeHtml(subj.grade || '—')}</td>
              </tr>
            `;
          })
          .join('');

  const totalExamMaxRow = examColumns
    .map((col) => `<th class="num">${escapeHtml(col.max_marks || '—')}</th>`)
    .join('');

  const examHeadersHtml = examColumns
    .map((col) => `<th class="exam-col">${escapeHtml(col.exam_name)}</th>`)
    .join('');

  const renderCoTable = (items: any[]) => {
    if (items.length === 0) {
      return `
        <table class="mini-table">
          <thead><tr><th>Co-Scholastic Areas</th><th>${escapeHtml(termName)}</th></tr></thead>
          <tbody><tr><td colspan="2" style="text-align:center;color:#718096;">No records</td></tr></tbody>
        </table>
      `;
    }
    return `
      <table class="mini-table">
        <thead><tr><th>Co-Scholastic Areas</th><th style="width:74px;text-align:center;">${escapeHtml(termName)}</th></tr></thead>
        <tbody>
          ${items
            .map(
              (item) => `
            <tr>
              <td>${escapeHtml(item.subject_name)}</td>
              <td style="text-align:center;font-weight:700;">${escapeHtml(item.grade || '—')}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;
  };

  const gradeRangeLabel = gradingScale.length > 0
    ? `${gradingScale[0].grade}–${gradingScale[gradingScale.length - 1].grade}`
    : 'A+–F';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(studentName)} - ${escapeHtml(termName)} Report Card</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 8px;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #1a202c;
      background: #f7fafc;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 794px;
      margin: 0 auto;
      background: #ffffff;
      border: 1.5px solid #2d3748;
      padding: 12px 14px 14px;
      overflow-wrap: break-word;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .logo-box {
      width: 66px;
      height: 66px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-box img {
      max-width: 66px;
      max-height: 66px;
      object-fit: contain;
      border-radius: 6px;
    }
    .school-center {
      flex: 1;
      text-align: center;
      min-width: 0;
    }
    .school-name {
      font-size: 19px;
      font-weight: 800;
      color: #111827;
      margin: 0 0 2px 0;
      letter-spacing: 0.2px;
      word-break: break-word;
    }
    .school-addr {
      font-size: 10.5px;
      color: #374151;
      line-height: 1.3;
    }
    .school-affil {
      font-size: 10px;
      font-weight: 700;
      color: #b91c1c;
      margin-top: 2px;
      text-transform: uppercase;
    }
    .report-banner {
      background: #ead1b8;
      text-align: center;
      font-weight: 800;
      font-size: 12px;
      letter-spacing: 0.4px;
      padding: 4px 8px;
      margin: 5px 0 6px;
      text-transform: uppercase;
      border: 1px solid #d4b08c;
      break-after: avoid;
    }
    .section-bar {
      background: #63c5a6;
      color: #111827;
      font-weight: 700;
      font-size: 11.5px;
      text-align: center;
      padding: 3px 8px;
      border: 1px solid #4aa88b;
      break-after: avoid;
    }
    .section-bar.amber {
      background: #f5dfbf;
      border-color: #d6bc96;
      text-align: left;
      padding-left: 8px;
    }
    .student-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3px 16px;
      padding: 6px 4px 8px;
      font-size: 11px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .info-row {
      display: flex;
      gap: 6px;
      min-width: 0;
    }
    .info-label {
      width: 112px;
      font-weight: 700;
      color: #111827;
      flex-shrink: 0;
    }
    .info-val {
      font-weight: 600;
      color: #1f2937;
      word-break: break-word;
      min-width: 0;
    }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }
    table.scholastic {
      width: 100%;
      border-collapse: collapse;
      margin-top: 2px;
      font-size: ${examColumns.length > 4 ? '9.5px' : '10.5px'};
    }
    table.scholastic th, table.scholastic td {
      border: 1px solid #374151;
      padding: 4px 5px;
      word-break: break-word;
    }
    table.scholastic tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.scholastic thead {
      display: table-header-group;
    }
    table.scholastic thead th {
      background: #d8cfd8;
      font-weight: 700;
      text-align: center;
      color: #111827;
    }
    table.scholastic tr.max-row th {
      background: #f1edf1;
      font-weight: 700;
      font-size: 10px;
    }
    table.scholastic td.subj-name {
      font-weight: 600;
      text-align: left;
    }
    table.scholastic td.num, table.scholastic th.num {
      text-align: center;
    }
    table.scholastic td.bold {
      font-weight: 700;
    }
    .totals-strip {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 6px 12px;
      padding: 6px 4px 8px;
      font-weight: 800;
      font-size: 11.5px;
      color: #111827;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .part2-grid {
      display: grid;
      grid-template-columns: ${coRight.length > 0 ? '1fr 1fr 1.2fr' : '1fr 1.15fr'};
      gap: 8px;
      margin: 6px 0 8px;
      align-items: stretch;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.mini-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.mini-table th, table.mini-table td {
      border: 1px solid #374151;
      padding: 3px 5px;
      word-break: break-word;
    }
    table.mini-table thead th {
      background: #f5dfbf;
      font-weight: 700;
      text-align: left;
    }
    .att-grade-box {
      border: 1px solid #374151;
      padding: 6px 8px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .att-block {
      text-align: center;
      padding-bottom: 5px;
      border-bottom: 1px solid #cbd5e0;
    }
    .att-title {
      font-weight: 800;
      font-size: 10.5px;
      margin-bottom: 2px;
    }
    .scale-block {
      padding-top: 5px;
    }
    .scale-title {
      text-align: center;
      font-weight: 800;
      font-size: 10px;
      margin-bottom: 3px;
    }
    .scale-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 2px 6px;
      font-size: 9px;
      font-weight: 600;
    }
    .graph-section {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .graph-box {
      border: 1px solid #374151;
      margin-top: 3px;
      padding: 4px 6px;
      background: #ffffff;
    }
    .sig-section {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-banner {
      background: #e6b8dc;
      border: 1px solid #c795bd;
      text-align: center;
      font-weight: 800;
      font-size: 11px;
      padding: 3px;
      margin-top: 8px;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      padding: 28px 10px 4px;
      font-weight: 700;
      font-size: 10.5px;
    }
    .sig-item {
      border-top: 1px solid #4a5568;
      padding-top: 4px;
      min-width: 135px;
      text-align: center;
    }
    @media (max-width: 640px) {
      body { padding: 4px; }
      .sheet { padding: 10px; }
      .student-grid { grid-template-columns: 1fr; }
      .part2-grid { grid-template-columns: 1fr; }
      .signatures { flex-direction: column; align-items: stretch; gap: 22px; padding-top: 20px; }
    }
    @media print {
      body { background: #ffffff; padding: 0; margin: 0; }
      .sheet { border: 1.5px solid #2d3748; max-width: none; width: 100%; }
      .table-wrap { overflow-x: visible; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="logo-box">
        ${orgLogoUrl ? `<img src="${escapeHtml(orgLogoUrl)}" alt="School Logo" onerror="this.style.display='none'" />` : ''}
      </div>
      <div class="school-center">
        <div class="school-name">${escapeHtml(schoolName)}</div>
        ${addressParts ? `<div class="school-addr">${escapeHtml(addressParts)}</div>` : ''}
        ${cityStatePin ? `<div class="school-addr">${escapeHtml(cityStatePin)}</div>` : ''}
        ${affiliationText ? `<div class="school-affil">${escapeHtml(affiliationText)}</div>` : ''}
      </div>
      <div class="logo-box">
        ${schoolImageUrl ? `<img src="${escapeHtml(schoolImageUrl)}" alt="School Image" onerror="this.style.display='none'" />` : ''}
      </div>
    </div>

    <div class="report-banner">
      ${escapeHtml(termName)} PROGRESS REPORT ${yearName ? `- ${escapeHtml(yearName)}` : ''}
    </div>

    <div class="section-bar">Student Profile</div>
    <div class="student-grid">
      <div class="info-row"><span class="info-label">STUDENT'S NAME :</span><span class="info-val">${escapeHtml(studentName)}</span></div>
      <div class="info-row"><span class="info-label">ADMN. NO. :</span><span class="info-val">${escapeHtml(admissionNo)}</span></div>
      <div class="info-row"><span class="info-label">CLASS - SEC :</span><span class="info-val">${escapeHtml(classSec)}</span></div>
      <div class="info-row"><span class="info-label">FATHER'S NAME :</span><span class="info-val">${escapeHtml(fatherName)}</span></div>
      <div class="info-row"><span class="info-label">ROLL NO. :</span><span class="info-val">${escapeHtml(rollNo)}</span></div>
      <div class="info-row"><span class="info-label">MOTHER'S NAME :</span><span class="info-val">${escapeHtml(motherName)}</span></div>
    </div>

    <div class="table-wrap">
    <table class="scholastic">
      <thead>
        <tr>
          <th style="width:140px;">PART-1<br/>SCHOLASTIC AREAS</th>
          <th colspan="${examColumns.length + 4}">${escapeHtml(termName)}</th>
        </tr>
        <tr>
          <th>SUBJECTS</th>
          ${examHeadersHtml}
          <th>Marks Obtained</th>
          <th>Max Marks</th>
          <th>Percentage</th>
          <th>Grade</th>
        </tr>
        <tr class="max-row">
          <th style="text-align:left;">MAX MARKS</th>
          ${totalExamMaxRow}
          <th class="num">${escapeHtml(overall.total_max_marks || '—')}</th>
          <th class="num">—</th>
          <th class="num">100%</th>
          <th class="num">${escapeHtml(gradeRangeLabel)}</th>
        </tr>
      </thead>
      <tbody>
        ${scholasticRowsHtml}
      </tbody>
    </table>
    </div>

    <div class="totals-strip">
      <span>TOTAL MARKS: ${escapeHtml(overall.total_obtained_marks)} / ${escapeHtml(overall.total_max_marks)}</span>
      <span>PERCENTAGE: ${escapeHtml(Number(overall.percentage ?? 0).toFixed(1))}%</span>
      ${reportCard.class_rank ? `<span>RANK: #${escapeHtml(reportCard.class_rank)}</span>` : ''}
      <span>OVERALL GRADE: ${escapeHtml(overall.overall_grade || '—')}</span>
    </div>

    <div class="section-bar amber">Part 2: Co-Scholastic Areas &amp; Attendance</div>
    <div class="part2-grid">
      <div>${renderCoTable(coLeft)}</div>
      ${coRight.length > 0 ? `<div>${renderCoTable(coRight)}</div>` : ''}
      <div class="att-grade-box">
        <div class="att-block">
          <div class="att-title">TOTAL ATTENDANCE</div>
          <div style="font-weight:600;margin-bottom:2px;">${escapeHtml(termName)}</div>
          <div style="font-size:12.5px;font-weight:800;">${escapeHtml(attendance.present_days)} / ${escapeHtml(attendance.total_working_days)} (${escapeHtml(Number(attendance.attendance_percentage ?? 0).toFixed(1))}%)</div>
          <div style="font-size:10px;color:#4a5568;margin-top:2px;">Absent Days: ${escapeHtml(attendance.absent_days)}</div>
        </div>
        <div class="scale-block">
          <div class="scale-title">GRADING SCALE</div>
          <div class="scale-grid">
            ${gradingScale
              .map(
                (g) =>
                  `<span>${escapeHtml(g.grade)}: ${escapeHtml(g.min_percentage)}–${escapeHtml(g.max_percentage)}</span>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>

    <div class="graph-section">
      <div class="section-bar amber">Part 3: Performance Graph</div>
      <div class="graph-box">
        <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="132" xmlns="http://www.w3.org/2000/svg">
          ${gridLinesSvg}
          <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#718096" stroke-width="1" />
          <line x1="${padLeft}" y1="${padTop + plotH}" x2="${svgWidth - padRight}" y2="${padTop + plotH}" stroke="#718096" stroke-width="1" />
          ${barsSvg}
        </svg>
      </div>
    </div>

    <div class="sig-section">
      <div class="sig-banner">SIGNATURES</div>
      <div class="signatures">
        <div class="sig-item">Parent's Signature</div>
        <div class="sig-item">Class Teacher's Signature</div>
        <div class="sig-item">Principal's Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const downloadReportCardHtml = (html: string, filename: string): void => {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.html') ? filename : `${filename}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const printReportCardHtml = (html: string, documentTitle?: string): void => {
  if (typeof document === 'undefined') return;

  const existing = document.getElementById('erp-print-iframe');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'erp-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.srcdoc = html;

  const previousTitle = document.title;
  const cleanup = () => {
    if (documentTitle) {
      document.title = previousTitle;
    }
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    if (!win || !doc) {
      cleanup();
      return;
    }

    const triggerPrint = () => {
      if (documentTitle) {
        document.title = documentTitle;
      }
      const safetyTimer = setTimeout(cleanup, 60000);
      win.onafterprint = () => {
        clearTimeout(safetyTimer);
        setTimeout(cleanup, 250);
      };
      try {
        win.focus();
        win.print();
      } catch {
        clearTimeout(safetyTimer);
        cleanup();
        const fallbackWin = window.open('', '_blank');
        if (fallbackWin) {
          fallbackWin.document.write(html);
          fallbackWin.document.close();
          fallbackWin.focus();
          setTimeout(() => fallbackWin.print(), 300);
        }
      }
    };

    // Wait briefly for S3 school logo/photos inside iframe to finish or fail before printing
    const images = Array.from(doc.images || []).filter((img) => !img.complete);
    if (images.length === 0) {
      setTimeout(triggerPrint, 80);
      return;
    }

    let settled = false;
    const finishOnce = () => {
      if (settled) return;
      settled = true;
      setTimeout(triggerPrint, 80);
    };
    const imgTimeout = setTimeout(finishOnce, 1800);
    let remaining = images.length;
    const onImgDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        clearTimeout(imgTimeout);
        finishOnce();
      }
    };
    images.forEach((img) => {
      img.addEventListener('load', onImgDone, { once: true });
      img.addEventListener('error', onImgDone, { once: true });
    });
  };
  document.body.appendChild(iframe);
};
