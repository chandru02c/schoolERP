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

const pickStr = (primary: unknown, secondary: unknown): string => {
  const p = primary === null || primary === undefined ? '' : String(primary).trim();
  if (p) return p;
  const s = secondary === null || secondary === undefined ? '' : String(secondary).trim();
  return s;
};

export const generateReportCardHtml = (
  reportCard: ReportCardItem,
  orgFallback?: OrgReportCardFallback
): string => {
  const data = reportCard.report_data || {};
  const snapOrg = data.organization || {};
  const fbOrg = orgFallback || {};
  const org = {
    organization_name: pickStr(fbOrg.organization_name, snapOrg.organization_name),
    organization_logo_url: pickStr(fbOrg.organization_logo_url, snapOrg.organization_logo_url),
    logo_url: pickStr(fbOrg.logo_url, snapOrg.logo_url),
    school_image_url: pickStr(fbOrg.school_image_url, snapOrg.school_image_url),
    affiliation_name: pickStr(fbOrg.affiliation_name, snapOrg.affiliation_name),
    affiliation_number: pickStr(fbOrg.affiliation_number, snapOrg.affiliation_number),
    address_line_1: pickStr(fbOrg.address_line_1, snapOrg.address_line_1),
    address_line_2: pickStr(fbOrg.address_line_2, snapOrg.address_line_2),
    city: pickStr(fbOrg.city, snapOrg.city),
    state: pickStr(fbOrg.state, snapOrg.state),
    postal_code: pickStr(fbOrg.postal_code, snapOrg.postal_code),
  };

  const student = data.student || {};
  const term = data.term || {};
  const scholasticSubjects: any[] = Array.isArray(data.scholastic_subjects)
    ? data.scholastic_subjects
    : [];
  const coScholasticSubjects: any[] = Array.isArray(data.co_scholastic_subjects)
    ? data.co_scholastic_subjects
    : [];
  const extraCoCurriculum: any[] = Array.isArray(data.extra_co_curriculum)
    ? data.extra_co_curriculum
    : Array.isArray(data.extra_curricular)
    ? data.extra_curricular
    : Array.isArray(data.extracurricular_activities)
    ? data.extracurricular_activities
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

  // Derive distinct scholastic exams in order and backfill max_marks from subject exam rows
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
      if (!ex?.exam_name) return;
      const existing = examColumnsMap.get(ex.exam_name);
      const exMax = Number(ex.max_marks || 0);
      if (!existing) {
        examColumnsMap.set(ex.exam_name, {
          exam_name: ex.exam_name,
          max_marks: exMax,
        });
      } else if (existing.max_marks <= 0 && exMax > 0) {
        existing.max_marks = exMax;
      }
    });
  });
  const examColumns = Array.from(examColumnsMap.values());

  const schoolName = org.organization_name || 'School Progress Report';
  const orgLogoUrl = org.organization_logo_url || org.logo_url || '';
  const schoolImageUrl = org.school_image_url || '';
  const addressParts = [org.address_line_1, org.address_line_2].filter(Boolean).join(', ');
  const stateWithPin = [org.state, org.postal_code].filter(Boolean).join('-');
  const cityStatePin = [org.city, stateWithPin].filter(Boolean).join(', ');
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

  const coMid = Math.ceil(coScholasticSubjects.length / 2);
  const coLeft = coScholasticSubjects.slice(0, coMid);
  const coRight = coScholasticSubjects.slice(coMid);

  // Build SVG Performance Graph
  const svgWidth = 520;
  const svgHeight = 148;
  const padLeft = 32;
  const padRight = 12;
  const padTop = 20;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const barCount = Math.max(scholasticSubjects.length, 1);
  const slotW = plotW / barCount;
  const barW = Math.min(34, Math.max(14, slotW * 0.5));

  const barsSvg = scholasticSubjects
    .map((subj, idx) => {
      const pct = Math.min(100, Math.max(0, Number(subj.percentage || 0)));
      const h = (pct / 100) * plotH;
      const x = padLeft + idx * slotW + (slotW - barW) / 2;
      const y = padTop + plotH - h;
      const shortLabel =
        String(subj.subject_name || '').length > 10
          ? `${String(subj.subject_name).slice(0, 9)}…`
          : String(subj.subject_name || '');
      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#2c7a7b" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(11, y - 4).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#1a202c">${pct.toFixed(0)}%</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${svgHeight - 9}" text-anchor="middle" font-size="9" fill="#2d3748">${escapeHtml(shortLabel)}</text>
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
      ? `<tr><td colspan="${examColumns.length + 5}" style="text-align:center;color:#718096;padding:10px;">No published scholastic exam marks recorded for this term.</td></tr>`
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
    .map((col) => `<th class="num">${escapeHtml(col.max_marks > 0 ? col.max_marks : '—')}</th>`)
    .join('');

  const examHeadersHtml = examColumns
    .map((col) => `<th class="exam-col"><div class="v-hdr"><span>${escapeHtml(col.exam_name)}</span></div></th>`)
    .join('');

  const renderCoTable = (items: any[], emptyText = 'No records') => {
    const bodyHtml =
      items.length === 0
        ? `<tr><td colspan="2" style="text-align:center;color:#718096;font-size:10px;">${escapeHtml(emptyText)}</td></tr>`
        : items
            .map(
              (item) => `
            <tr>
              <td>${escapeHtml(item.subject_name)}</td>
              <td style="text-align:center;font-weight:700;">${escapeHtml(item.grade || '—')}</td>
            </tr>
          `
            )
            .join('');

    return `
      <table class="mini-table">
        <thead><tr><th>Co-Scholastic Areas</th><th style="width:66px;text-align:center;">${escapeHtml(termName)}</th></tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    `;
  };

  const extraRowsHtml =
    extraCoCurriculum.length === 0
      ? `<tr><td colspan="2" style="text-align:center;color:#718096;font-size:10px;padding:14px 6px;">No activities recorded</td></tr>`
      : extraCoCurriculum
          .map((item) => {
            const label = item.activity_name || item.subject_name || item.name || '';
            const rawVal = item.value ?? item.status ?? item.grade ?? '✓';
            const displayVal =
              rawVal === true || String(rawVal).toUpperCase() === 'ACTIVE' || String(rawVal).toUpperCase() === 'PARTICIPATED'
                ? '✓'
                : String(rawVal || '✓');
            return `
              <tr>
                <td style="font-weight:700;">${escapeHtml(label)}</td>
                <td style="text-align:center;font-weight:800;font-size:13px;">${escapeHtml(displayVal)}</td>
              </tr>
            `;
          })
          .join('');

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
    @page { size: A4 portrait; margin: 7mm 8mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 6px 10px;
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #111827;
      background: #ffffff;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 794px;
      min-height: 279mm;
      margin: 0 auto;
      background: #ffffff;
      border: none;
      padding: 4px 6px 6px;
      display: flex;
      flex-direction: column;
      overflow-wrap: break-word;
    }
    .content-top {
      flex: 1 0 auto;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #2f855a;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .logo-box {
      width: 68px;
      height: 68px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-box img {
      max-width: 68px;
      max-height: 68px;
      object-fit: contain;
      border-radius: 4px;
    }
    .school-center {
      flex: 1;
      text-align: center;
      min-width: 0;
    }
    .school-name {
      font-size: 22px;
      font-weight: 800;
      color: #111827;
      margin: 0 0 2px 0;
      line-height: 1.15;
      word-break: break-word;
    }
    .school-addr {
      font-size: 10.5px;
      color: #1f2937;
      line-height: 1.3;
    }
    .school-affil {
      font-size: 10px;
      font-weight: 700;
      color: #b91c1c;
      margin-top: 2px;
      text-transform: uppercase;
    }
    .report-title {
      text-align: center;
      font-weight: 800;
      font-size: 12px;
      letter-spacing: 0.4px;
      padding: 5px 4px 6px;
      text-transform: uppercase;
      color: #111827;
      break-after: avoid;
    }
    .section-bar {
      background: #67d6b5;
      color: #111827;
      font-weight: 700;
      font-size: 11.5px;
      text-align: center;
      padding: 3px 8px;
      border: 1px solid #4ba88d;
      break-after: avoid;
    }
    .section-bar.amber {
      background: #f5dfbf;
      border-color: #8a7f70;
      text-align: left;
      padding-left: 8px;
    }
    .student-grid {
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 3px 18px;
      padding: 6px 4px 7px;
      font-size: 11px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .info-row {
      display: flex;
      gap: 4px;
      min-width: 0;
    }
    .info-label {
      width: 114px;
      font-weight: 700;
      color: #111827;
      flex-shrink: 0;
    }
    .info-val {
      font-weight: 600;
      color: #111827;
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
      font-size: ${examColumns.length > 5 ? '9.5px' : '10.5px'};
    }
    table.scholastic th, table.scholastic td {
      border: 1px solid #4a8c5c;
      padding: 3px 5px;
      word-break: break-word;
    }
    table.scholastic tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.scholastic thead {
      display: table-header-group;
    }
    table.scholastic tr.top-grp th.part-hdr {
      background: #ead9c7;
      font-weight: 700;
      text-align: center;
      color: #111827;
    }
    table.scholastic tr.top-grp th.term-hdr {
      background: #c3c1d1;
      font-weight: 700;
      text-align: center;
      color: #111827;
    }
    table.scholastic tr.col-hdr th {
      background: #dedede;
      font-weight: 700;
      text-align: center;
      color: #111827;
      vertical-align: middle;
    }
    table.scholastic tr.col-hdr th.subj-hdr {
      background: #ffffff;
    }
    .v-hdr {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 82px;
      margin: 0 auto;
    }
    .v-hdr span {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      white-space: nowrap;
      font-size: 10px;
      font-weight: 700;
    }
    table.scholastic tr.max-row th {
      background: #dedfc7;
      font-weight: 700;
      font-size: 10.5px;
      color: #111827;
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
      gap: 6px 14px;
      padding: 6px 2px 7px;
      font-weight: 800;
      font-size: 11.5px;
      color: #111827;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .part2-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1.25fr;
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
      border: 1px solid #4a8c5c;
      padding: 3.5px 6px;
      word-break: break-word;
    }
    table.mini-table thead th {
      background: #f3f1df;
      font-weight: 700;
      text-align: center;
    }
    .att-grade-box {
      border: 1px solid #4a8c5c;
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
      border-bottom: 1.2px solid #4a8c5c;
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
    .graph-extra-box {
      border: 1px solid #374151;
      margin-top: 5px;
      display: grid;
      grid-template-columns: 2.25fr 1fr;
      align-items: stretch;
      background: #ffffff;
    }
    .graph-pane {
      padding: 4px 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
    }
    .extra-pane {
      border-left: 1px solid #374151;
      padding: 4px;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    table.extra-table {
      width: 100%;
      height: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    table.extra-table th, table.extra-table td {
      border: 1px solid #1f2937;
      padding: 5px 6px;
      word-break: break-word;
    }
    table.extra-table thead th {
      background: #6ad7e5;
      color: #111827;
      font-weight: 700;
      text-align: center;
    }
    .sig-section {
      margin-top: auto;
      padding-top: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-banner {
      background: #e6b8dc;
      border: 1px solid #a87da0;
      text-align: center;
      font-weight: 800;
      font-size: 11px;
      padding: 3px;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      padding: 30px 6px 2px;
      font-weight: 700;
      font-size: 10.5px;
      font-style: italic;
    }
    .sig-item {
      border-top: 1px solid #64748b;
      padding-top: 3px;
      min-width: 135px;
      text-align: center;
    }
    @media (max-width: 640px) {
      body { padding: 4px; }
      .sheet { min-height: auto; padding: 4px; }
      .student-grid { grid-template-columns: 1fr; }
      .part2-grid { grid-template-columns: 1fr; }
      .graph-extra-box { grid-template-columns: 1fr; }
      .extra-pane { border-left: none; border-top: 1px solid #374151; }
      .signatures { flex-direction: column; align-items: stretch; gap: 20px; padding-top: 20px; }
    }
    @media print {
      body { background: #ffffff; padding: 0; margin: 0; }
      .sheet { border: none; max-width: none; width: 100%; min-height: 280mm; padding: 0; }
      .table-wrap { overflow-x: visible; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="content-top">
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
          ${schoolImageUrl ? `<img src="${escapeHtml(schoolImageUrl)}" alt="School Emblem" onerror="this.style.display='none'" />` : ''}
        </div>
      </div>

      <div class="report-title">
        ${escapeHtml(termName)} PROGRESS REPORT${yearName ? ` - ${escapeHtml(yearName)}` : ''}
      </div>

      <div class="section-bar">Student Profile</div>
      <div class="student-grid">
        <div class="info-row"><span class="info-label">STUDENT'S NAME</span><span class="info-val">: ${escapeHtml(studentName)}</span></div>
        <div class="info-row"><span class="info-label">ADMN. NO.</span><span class="info-val">: ${escapeHtml(admissionNo)}</span></div>
        <div class="info-row"><span class="info-label">CLASS - SEC</span><span class="info-val">: ${escapeHtml(classSec)}</span></div>
        <div class="info-row"><span class="info-label">FATHER'S NAME</span><span class="info-val">: ${escapeHtml(fatherName)}</span></div>
        <div class="info-row"><span class="info-label">ROLL NO.</span><span class="info-val">: ${escapeHtml(rollNo)}</span></div>
        <div class="info-row"><span class="info-label">MOTHER'S NAME</span><span class="info-val">: ${escapeHtml(motherName)}</span></div>
      </div>

      <div class="table-wrap">
      <table class="scholastic">
        <thead>
          <tr class="top-grp">
            <th class="part-hdr" style="width:148px;">PART-1<br/>SCHOLASTIC AREAS</th>
            <th class="term-hdr" colspan="${examColumns.length + 4}">${escapeHtml(termName)}</th>
          </tr>
          <tr class="col-hdr">
            <th class="subj-hdr">SUBJECTS</th>
            ${examHeadersHtml}
            <th><div class="v-hdr"><span>Marks Obtained</span></div></th>
            <th><div class="v-hdr"><span>Max Marks</span></div></th>
            <th><div class="v-hdr"><span>Percentage</span></div></th>
            <th><div class="v-hdr"><span>Grade</span></div></th>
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

      <div class="section-bar amber">Part 2: Co-Scholastic Areas</div>
      <div class="part2-grid">
        <div>${renderCoTable(coLeft, 'No co-scholastic subjects')}</div>
        <div>${renderCoTable(coRight, '—')}</div>
        <div class="att-grade-box">
          <div class="att-block">
            <div class="att-title">TOTAL ATTENDANCE</div>
            <div style="font-weight:700;margin-bottom:2px;">${escapeHtml(termName)}</div>
            <div style="font-size:12px;font-weight:800;">${escapeHtml(attendance.present_days)} / ${escapeHtml(attendance.total_working_days)} (${escapeHtml(Number(attendance.attendance_percentage ?? 0).toFixed(1))}%)</div>
            <div style="font-size:9.5px;color:#4a5568;margin-top:1px;">Absent Days: ${escapeHtml(attendance.absent_days)}</div>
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
        <div class="graph-extra-box">
          <div class="graph-pane">
            <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="136" xmlns="http://www.w3.org/2000/svg">
              ${gridLinesSvg}
              <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#718096" stroke-width="1" />
              <line x1="${padLeft}" y1="${padTop + plotH}" x2="${svgWidth - padRight}" y2="${padTop + plotH}" stroke="#718096" stroke-width="1" />
              ${barsSvg}
            </svg>
          </div>
          <div class="extra-pane">
            <table class="extra-table">
              <thead>
                <tr><th colspan="2">Extra Co-Curriculum</th></tr>
              </thead>
              <tbody>
                ${extraRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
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
