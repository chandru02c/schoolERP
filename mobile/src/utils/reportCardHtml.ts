import { Alert, Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { ReportCardItem, GradingScaleItem } from '../services/resultService';

const escapeHtml = (val: unknown): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const DEFAULT_SCALE: GradingScaleItem[] = [
  { grade: 'A+', min_percentage: 90, max_percentage: 100 },
  { grade: 'A', min_percentage: 80, max_percentage: 89 },
  { grade: 'B+', min_percentage: 70, max_percentage: 79 },
  { grade: 'B', min_percentage: 60, max_percentage: 69 },
  { grade: 'C', min_percentage: 50, max_percentage: 59 },
  { grade: 'D', min_percentage: 35, max_percentage: 49 },
  { grade: 'F', min_percentage: 0, max_percentage: 34 },
];

export const buildMobileReportCardHtml = (rc: ReportCardItem): string => {
  const data = rc.report_data || {};
  const org = data.organization || {};
  const student = data.student || {};
  const term = data.term || {};
  const scholastic: any[] = Array.isArray(data.scholastic_subjects) ? data.scholastic_subjects : [];
  const coScholastic: any[] = Array.isArray(data.co_scholastic_subjects) ? data.co_scholastic_subjects : [];
  const extraCoCurriculum: any[] = Array.isArray(data.extra_co_curriculum)
    ? data.extra_co_curriculum
    : Array.isArray(data.extra_curricular)
    ? data.extra_curricular
    : [];
  const attendance = data.attendance_summary || {
    total_working_days: rc.total_working_days ?? 0,
    present_days: rc.present_days ?? 0,
    absent_days: rc.absent_days ?? 0,
    attendance_percentage: rc.attendance_percentage ?? 0,
  };
  const scale: GradingScaleItem[] =
    Array.isArray(data.grading_scale) && data.grading_scale.length > 0 ? data.grading_scale : DEFAULT_SCALE;
  const overall = data.overall_result || {
    total_max_marks: rc.total_max_marks ?? 0,
    total_obtained_marks: rc.total_obtained_marks ?? 0,
    percentage: rc.percentage ?? 0,
    overall_grade: rc.overall_grade || '—',
  };

  const examColsMap = new Map<string, number>();
  (data.exams_list || []).forEach((ex: any) => {
    if (ex?.exam_name && !examColsMap.has(ex.exam_name)) {
      examColsMap.set(ex.exam_name, Number(ex.max_marks || 0));
    }
  });
  scholastic.forEach((s: any) => {
    (s.exams || []).forEach((ex: any) => {
      if (!ex?.exam_name) return;
      const prev = examColsMap.get(ex.exam_name);
      const exMax = Number(ex.max_marks || 0);
      if (prev === undefined || (prev <= 0 && exMax > 0)) {
        examColsMap.set(ex.exam_name, exMax);
      }
    });
  });
  const examCols = Array.from(examColsMap.entries());

  const schoolName = org.organization_name || 'School Report Card';
  const orgLogo = org.organization_logo_url || org.logo_url || '';
  const schoolImage = org.school_image_url || '';
  const addr1 = [org.address_line_1, org.address_line_2].filter(Boolean).join(', ');
  const statePin = [org.state, org.postal_code].filter(Boolean).join('-');
  const cityLine = [org.city, statePin].filter(Boolean).join(', ');
  const affiliation = [
    org.affiliation_name ? `AFFILIATED TO ${org.affiliation_name}` : '',
    org.affiliation_number ? `AFFILIATION NO: ${org.affiliation_number}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const termName = term.term_name || rc.term_name || 'Term';
  const yearName = student.academic_year || rc.year_name || '';
  const coMid = Math.ceil(coScholastic.length / 2);
  const coLeft = coScholastic.slice(0, coMid);
  const coRight = coScholastic.slice(coMid);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page { size: A4 portrait; margin: 7mm 8mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11px; margin: 0; padding: 8px; background: #ffffff; }
    .sheet { border: none; padding: 6px; overflow-wrap: break-word; display: flex; flex-direction: column; min-height: 279mm; }
    .top { flex: 1 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 6px; border-bottom: 1.5px solid #2f855a; break-inside: avoid; page-break-inside: avoid; }
    .logo { width: 62px; height: 62px; object-fit: contain; flex-shrink: 0; }
    .center { text-align: center; flex: 1; min-width: 0; }
    .school { font-size: 18px; font-weight: 800; word-break: break-word; }
    .affil { font-size: 9.5px; font-weight: 700; color: #b91c1c; margin-top: 2px; }
    .banner { text-align: center; font-weight: 800; padding: 5px; margin: 4px 0; text-transform: uppercase; break-after: avoid; }
    .bar { background: #67d6b5; text-align: center; font-weight: 700; padding: 3px 6px; border: 1px solid #4ba88d; break-after: avoid; }
    .amber { background: #f5dfbf; border: 1px solid #8a7f70; text-align: left; font-weight: 700; padding: 3px 8px; margin-top: 8px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 16px; padding: 6px 4px; break-inside: avoid; page-break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; margin-top: 5px; font-size: 10px; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #4a8c5c; padding: 4px 5px; text-align: center; word-break: break-word; }
    th { background: #dedede; }
    td.left, th.left { text-align: left; }
    .totals { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; font-weight: 800; padding: 7px 2px; break-inside: avoid; page-break-inside: avoid; }
    .part2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; break-inside: avoid; page-break-inside: avoid; }
    .sigs-wrap { margin-top: auto; padding-top: 10px; break-inside: avoid; page-break-inside: avoid; }
    .sig-bar { background: #e6b8dc; border: 1px solid #a87da0; text-align: center; font-weight: 800; padding: 3px; }
    .sigs { display: flex; justify-content: space-between; padding-top: 28px; font-weight: 700; font-style: italic; }
    .sig { border-top: 1px solid #4a5568; min-width: 120px; text-align: center; padding-top: 3px; }
    @media print { body { padding: 0; } .sheet { padding: 0; min-height: 280mm; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div class="header">
        <div>${orgLogo ? `<img class="logo" src="${escapeHtml(orgLogo)}" onerror="this.style.display='none'" />` : ''}</div>
        <div class="center">
          <div class="school">${escapeHtml(schoolName)}</div>
          ${addr1 ? `<div>${escapeHtml(addr1)}</div>` : ''}
          ${cityLine ? `<div>${escapeHtml(cityLine)}</div>` : ''}
          ${affiliation ? `<div class="affil">${escapeHtml(affiliation)}</div>` : ''}
        </div>
        <div>${schoolImage ? `<img class="logo" src="${escapeHtml(schoolImage)}" onerror="this.style.display='none'" />` : ''}</div>
      </div>
      <div class="banner">${escapeHtml(termName)} PROGRESS REPORT${yearName ? ` - ${escapeHtml(yearName)}` : ''}</div>
      <div class="bar">Student Profile</div>
      <div class="grid">
        <div><b>STUDENT'S NAME :</b> ${escapeHtml(student.student_name || rc.student_name)}</div>
        <div><b>ADMN. NO. :</b> ${escapeHtml(student.admission_number || rc.registration_no || '—')}</div>
        <div><b>CLASS - SEC :</b> ${escapeHtml(student.class_name || rc.class_name)} ${escapeHtml(student.section || rc.section)}</div>
        <div><b>FATHER'S NAME :</b> ${escapeHtml(student.father_name || '—')}</div>
        <div><b>ROLL NO. :</b> ${escapeHtml(student.roll_number || rc.roll_number || '—')}</div>
        <div><b>MOTHER'S NAME :</b> ${escapeHtml(student.mother_name || '—')}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th class="left" style="background:#ead9c7;">PART-1 SCHOLASTIC AREAS</th>
            ${examCols.map(([name]) => `<th>${escapeHtml(name)}</th>`).join('')}
            <th>Obtained</th><th>Max</th><th>%</th><th>Grade</th>
          </tr>
          <tr style="background:#dedfc7;">
            <th class="left" style="background:#dedfc7;">MAX MARKS</th>
            ${examCols.map(([, max]) => `<th>${max > 0 ? escapeHtml(max) : '—'}</th>`).join('')}
            <th>${escapeHtml(overall.total_max_marks || '—')}</th><th>—</th><th>100%</th><th>—</th>
          </tr>
        </thead>
        <tbody>
          ${scholastic.map((s) => {
            const exMap = new Map<string, any>((s.exams || []).map((e: any) => [e.exam_name, e]));
            return `<tr>
              <td class="left"><b>${escapeHtml(s.subject_name)}</b></td>
              ${examCols.map(([name]) => {
                const entry = exMap.get(name);
                return `<td>${entry ? (entry.is_absent ? 'AB' : escapeHtml(entry.scored_marks)) : '—'}</td>`;
              }).join('')}
              <td><b>${escapeHtml(s.obtained_marks)}</b></td>
              <td>${escapeHtml(s.max_marks)}</td>
              <td>${escapeHtml(s.percentage)}%</td>
              <td><b>${escapeHtml(s.grade)}</b></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="totals">
        <span>TOTAL MARKS: ${escapeHtml(overall.total_obtained_marks)} / ${escapeHtml(overall.total_max_marks)}</span>
        <span>PERCENTAGE: ${escapeHtml(overall.percentage)}%</span>
        ${rc.class_rank ? `<span>RANK: #${escapeHtml(rc.class_rank)}</span>` : ''}
        <span>OVERALL GRADE: ${escapeHtml(overall.overall_grade)}</span>
      </div>
      <div class="amber">Part 2: Co-Scholastic Areas</div>
      <div class="part2">
        <table>
          <thead><tr><th class="left" style="background:#f3f1df;">Co-Scholastic Areas</th><th style="background:#f3f1df;">${escapeHtml(termName)}</th></tr></thead>
          <tbody>${coLeft.length > 0 ? coLeft.map((c) => `<tr><td class="left">${escapeHtml(c.subject_name)}</td><td><b>${escapeHtml(c.grade || '—')}</b></td></tr>`).join('') : '<tr><td colspan="2">No co-scholastic subjects</td></tr>'}</tbody>
        </table>
        <table>
          <thead><tr><th class="left" style="background:#f3f1df;">Co-Scholastic Areas</th><th style="background:#f3f1df;">${escapeHtml(termName)}</th></tr></thead>
          <tbody>${coRight.length > 0 ? coRight.map((c) => `<tr><td class="left">${escapeHtml(c.subject_name)}</td><td><b>${escapeHtml(c.grade || '—')}</b></td></tr>`).join('') : '<tr><td colspan="2">—</td></tr>'}</tbody>
        </table>
      </div>
      ${extraCoCurriculum.length > 0 ? `
      <table>
        <thead><tr><th colspan="2" style="background:#6ad7e5;">Extra Co-Curriculum</th></tr></thead>
        <tbody>${extraCoCurriculum.map((a) => `<tr><td class="left"><b>${escapeHtml(a.activity_name || a.subject_name || a.name)}</b></td><td><b>${escapeHtml(a.status || a.value || '✓')}</b></td></tr>`).join('')}</tbody>
      </table>` : ''}
      <div style="margin-top:6px;"><b>Total Attendance (${escapeHtml(termName)}):</b> ${escapeHtml(attendance.present_days)} / ${escapeHtml(attendance.total_working_days)} (${escapeHtml(attendance.attendance_percentage)}%)</div>
      <div style="margin-top:3px;font-size:9.5px;"><b>Grading Scale:</b> ${scale.map((g) => `${escapeHtml(g.grade)}: ${g.min_percentage}-${g.max_percentage}`).join(' | ')}</div>
    </div>
    <div class="sigs-wrap">
      <div class="sig-bar">SIGNATURES</div>
      <div class="sigs">
        <div class="sig">Parent's Signature</div>
        <div class="sig">Class Teacher's Signature</div>
        <div class="sig">Principal's Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
};

const buildTextSummary = (rc: ReportCardItem): string => {
  const data = rc.report_data || {};
  const org = data.organization || {};
  const scholastic: any[] = Array.isArray(data.scholastic_subjects) ? data.scholastic_subjects : [];
  const coScholastic: any[] = Array.isArray(data.co_scholastic_subjects) ? data.co_scholastic_subjects : [];
  const lines = [
    `${org.organization_name || 'School'} - ${rc.term_name || 'Term'} Report Card`,
    `Student: ${rc.student_name} (${rc.class_name || ''} ${rc.section || ''})`,
    `Total Marks: ${rc.total_obtained_marks}/${rc.total_max_marks} (${Number(rc.percentage ?? 0).toFixed(1)}%) | Grade: ${rc.overall_grade || '—'}${rc.class_rank ? ` | Rank: #${rc.class_rank}` : ''}`,
    `Attendance: ${rc.present_days}/${rc.total_working_days} days (${Number(rc.attendance_percentage ?? 0).toFixed(1)}%)`,
    '',
    'Scholastic Subjects:',
    ...scholastic.map((s) => `• ${s.subject_name}: ${s.obtained_marks}/${s.max_marks} (${s.percentage}%) [${s.grade}]`),
  ];
  if (coScholastic.length > 0) {
    lines.push('', 'Co-Scholastic:', ...coScholastic.map((c) => `• ${c.subject_name}: ${c.grade || '—'}`));
  }
  return lines.join('\n');
};

export const exportOrShareReportCard = async (
  rc: ReportCardItem,
  mode: 'download' | 'share'
): Promise<void> => {
  const html = buildMobileReportCardHtml(rc);
  const safeName = `${rc.student_name || 'Student'}_${rc.term_name || 'Term'}`.replace(/[^a-zA-Z0-9_-]+/g, '_');

  if (Platform.OS === 'web') {
    const win = (globalThis as any).open?.('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 300);
      return;
    }
  }

  // Optional expo-print / expo-sharing if available in native build
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Print = require('expo-print');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Sharing = require('expo-sharing');
    if (Print?.printToFileAsync) {
      const { uri } = await Print.printToFileAsync({ html });
      if (mode === 'share' && Sharing?.isAvailableAsync && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${rc.term_name} Report Card` });
        return;
      }
      if (mode === 'download') {
        if (Sharing?.isAvailableAsync && (await Sharing.isAvailableAsync())) {
          await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Save ${rc.term_name} Report Card PDF` });
          return;
        }
        Alert.alert('Report Card Ready', `PDF generated at:\n${uri}`);
        return;
      }
    }
  } catch {
    // Fallback cleanly when expo-print / expo-sharing native modules are not bundled
  }

  const baseDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory || '';
  if (baseDir) {
    const fileUri = `${baseDir}ReportCard_${safeName}.html`;
    await FileSystem.writeAsStringAsync(fileUri, html);
    if (mode === 'share') {
      await Share.share({
        title: `${rc.student_name} - ${rc.term_name} Report Card`,
        message: buildTextSummary(rc),
        url: fileUri,
      });
      return;
    }
    Alert.alert(
      'Report Card Saved',
      `Report card saved to:\n${fileUri}\n\nYou can also share or print it anytime.`
    );
    return;
  }

  await Share.share({
    title: `${rc.student_name} - ${rc.term_name} Report Card`,
    message: buildTextSummary(rc),
  });
};
