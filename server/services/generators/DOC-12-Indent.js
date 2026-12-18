const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, VerticalAlign
} = require('docx');
const db = require('../../config/db');

const FONT = 'Verdana';
const BORDER_SINGLE = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const CELL_BORDERS = { top: BORDER_SINGLE, bottom: BORDER_SINGLE, left: BORDER_SINGLE, right: BORDER_SINGLE };
const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NONE_BORDERS = { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER };

const inrNum = (v) => {
  const n = Number(v || 0);
  return isNaN(n) ? '0' : n.toLocaleString('en-IN');
};

/**
 * Shared builder for DOC-12 (Govt. Fund) and DOC-13 (Non-Govt. Fund)
 * strictly matching Format-Purchase-2026-27/2.Intitiating process/Indent for Purchase format_*.docx
 */
async function buildIndentDocument(indent, isNonGovt = false) {
  const deptName = indent.dept_name || indent.dept_code || '';
  const indentNo = indent.indent_no || '';
  const dateStr = indent.indent_date
    ? new Date(indent.indent_date).toLocaleDateString('en-GB')
    : new Date().toLocaleDateString('en-GB');

  const itemText = indent.item_description && indent.item_description !== indent.item_name
    ? `${indent.item_name || ''}\n${indent.item_description}`
    : (indent.item_name || '');
  const qtyStr = indent.quantity != null ? String(indent.quantity) : '';
  const unitCostStr = indent.unit_cost != null ? `${inrNum(indent.unit_cost)}/-` : '';
  const totalCostStr = indent.total_cost != null ? `${inrNum(indent.total_cost)}/-` : '';
  const gemStr = indent.gem_details || '';
  const indenterName = indent.indenter_name ? ` (${indent.indenter_name})` : '';
  const budgetHead = indent.budget_head || '';

  const p = (children, opts = {}) => new Paragraph({
    spacing: { before: 0, after: 0, line: 240 },
    ...opts,
    children: Array.isArray(children)
      ? children
      : [new TextRun({ text: String(children), font: FONT, size: 20 })]
  });

  // 6-column table matching exact template widths: [630, 4608, 720, 1350, 1350, 1800] = 10458 dxa
  const colWidths = [630, 4608, 720, 1350, 1350, 1800];
  const makeCell = (text, width, align = AlignmentType.LEFT, bold = false) => {
    const lines = String(text ?? '').split('\n');
    return new TableCell({
      width: { size: width, type: WidthType.DXA },
      borders: CELL_BORDERS,
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      verticalAlign: VerticalAlign.CENTER,
      children: lines.map((line, i) => new Paragraph({
        alignment: align,
        spacing: { before: i === 0 ? 20 : 40, after: 20 },
        children: [new TextRun({ text: line, font: FONT, size: 20, bold })]
      }))
    });
  };

  const itemsTable = new Table({
    width: { size: 10458, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [
      new TableRow({
        children: [
          makeCell('Sr.No.', colWidths[0], AlignmentType.LEFT, true),
          makeCell('Name of Item & Specifications\n(Please attach separate sheet if require)', colWidths[1], AlignmentType.LEFT, true),
          makeCell('Qty.', colWidths[2], AlignmentType.CENTER, true),
          makeCell('Estimated unit cost in Rs.', colWidths[3], AlignmentType.CENTER, true),
          makeCell('Estimated total Cost in Rs.', colWidths[4], AlignmentType.CENTER, true),
          makeCell('Available on GeM? Yes/No\n(If Yes then pl. mention GeM Product ID)', colWidths[5], AlignmentType.CENTER, true),
        ]
      }),
      new TableRow({
        children: [
          makeCell('1', colWidths[0], AlignmentType.CENTER),
          makeCell(itemText, colWidths[1], AlignmentType.LEFT),
          makeCell(qtyStr, colWidths[2], AlignmentType.CENTER),
          makeCell(unitCostStr, colWidths[3], AlignmentType.CENTER),
          makeCell(totalCostStr, colWidths[4], AlignmentType.CENTER),
          makeCell(gemStr, colWidths[5], AlignmentType.CENTER),
        ]
      })
    ]
  });

  // Borderless 2-column layout rows for Department/Indent No & Indenter/HOD signatures
  const metaRowTable = new Table({
    width: { size: 10458, type: WidthType.DXA },
    columnWidths: [5800, 4658],
    borders: { ...NONE_BORDERS, insideHorizontal: NONE_BORDER, insideVertical: NONE_BORDER },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 5800, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [
              p([
                new TextRun({ text: 'Department: ', font: FONT, size: 20 }),
                new TextRun({ text: deptName, font: FONT, size: 20, bold: true })
              ])
            ]
          }),
          new TableCell({
            width: { size: 4658, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [
              p([
                new TextRun({ text: isNonGovt ? 'Non Govt. Indent No. ' : 'Indent No. ', font: FONT, size: 20 }),
                new TextRun({ text: indentNo, font: FONT, size: 20, bold: true })
              ], { alignment: AlignmentType.RIGHT }),
              p([
                new TextRun({ text: 'Date: ', font: FONT, size: 20 }),
                new TextRun({ text: dateStr, font: FONT, size: 20 })
              ], { alignment: AlignmentType.RIGHT })
            ]
          })
        ]
      })
    ]
  });

  const signRowTable = new Table({
    width: { size: 10458, type: WidthType.DXA },
    columnWidths: [5229, 5229],
    borders: { ...NONE_BORDERS, insideHorizontal: NONE_BORDER, insideVertical: NONE_BORDER },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 5229, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [p(`Indenter${indenterName}`)]
          }),
          new TableCell({
            width: { size: 5229, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [p('HOD / Admin officer / In charge Officer', { alignment: AlignmentType.RIGHT })]
          })
        ]
      })
    ]
  });

  const nonGovtHeads = ['Student welfare', 'Student Amenities', 'Gymkhana', 'CoE Siemens', 'SSIP', 'Domus', 'Incubation'];
  const headDisplay = nonGovtHeads
    .map(h => budgetHead.toLowerCase().includes(h.toLowerCase()) ? `[√] ${h}` : h)
    .join(' / ');

  const principalSectionChildren = isNonGovt
    ? [
        p('Principal Section', { alignment: AlignmentType.CENTER, spacing: { before: 120, after: 140 } }),
        p('Expenditure to be incurred under following (√) marked budget head:', { spacing: { after: 120 } }),
        p(headDisplay, { spacing: { after: 160 } }),
        p(`Please mention if any other fund: ${budgetHead}`, { spacing: { after: 160 } }),
      ]
    : [
        p('Principal Section', { alignment: AlignmentType.CENTER, spacing: { before: 120, after: 140 } }),
        p([new TextRun({
          text: budgetHead
            ? `Expenditure to be incurred under ${budgetHead}`
            : 'Expenditure to be incurred under contingency fund',
          font: FONT, size: 20, bold: true
        })], { spacing: { after: 160 } }),
        p(`Please mention if any other fund: ${budgetHead}`, { spacing: { after: 160 } }),
      ];

  const remarkLines = [];
  if (indent.spec_file_name) {
    remarkLines.push(`Specification Report Attached: ${indent.spec_file_name}`);
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          size: { width: 12240, height: 15840 },
          margin: { top: 450, right: 540, bottom: 450, left: 1080 }
        }
      },
      children: [
        p([new TextRun({ text: 'L.D College of Engineering, Ahmadabad', font: FONT, size: 32, bold: true })], { alignment: AlignmentType.CENTER }),
        p([new TextRun({ text: 'Indent for Purchase', font: FONT, size: 28, bold: true })], {
          alignment: AlignmentType.CENTER,
          spacing: { after: isNonGovt ? 60 : 140 },
          border: isNonGovt ? undefined : { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: '000000' } }
        }),
        ...(isNonGovt ? [
          p([new TextRun({ text: '--------------------------------------------------------------------------------------------------', font: FONT, size: 20, bold: true })], {
            alignment: AlignmentType.CENTER, spacing: { after: 120 }
          })
        ] : []),
        metaRowTable,
        p('', { spacing: { after: 120 } }),
        itemsTable,
        p('', { spacing: { after: 140 } }),
        p(`Remarks: ${remarkLines.join('; ')}`, { spacing: { after: 420 } }),
        signRowTable,
        p('--------------------------------------------------------------------------------------------------------', {
          alignment: AlignmentType.CENTER, spacing: { before: 120, after: 80 }
        }),
        p('General Store section', { alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
        p('Remarks:', { spacing: { after: 360 } }),
        p('Store Officer', { alignment: AlignmentType.RIGHT, spacing: { after: 100 } }),
        p('---------------------------------------------------------------------------------------------------', {
          alignment: AlignmentType.CENTER, spacing: { after: 80 }
        }),
        ...principalSectionChildren,
        p('Remarks:', { spacing: { after: 200 } }),
        p('Approved / Not Approved', { spacing: { after: 360 } }),
        p([new TextRun({ text: 'Principal', font: FONT, size: 20, bold: true })]),
      ]
    }]
  });

  return await Packer.toBuffer(doc);
}

class DOC12Indent {
  /**
   * Generates DOC-12 Purchase Indent (Govt. Fund) matching official LDCE format
   */
  static async generate(entityOrId) {
    let indent = null;
    if (entityOrId && typeof entityOrId === 'object') {
      indent = entityOrId;
    } else if (entityOrId && entityOrId !== '0') {
      const res = await db.query(
        `SELECT i.*, d.name as dept_name, d.code as dept_code, u.name as indenter_name
         FROM indents i
         JOIN departments d ON i.dept_id = d.id
         LEFT JOIN users u ON i.indenter_user_id = u.id
         WHERE i.id = $1`,
        [entityOrId]
      );
      indent = res.rows[0] || null;
    }
    if (!indent) {
      throw new Error('Purchase Indent not found');
    }
    return await buildIndentDocument(indent, false);
  }
}

DOC12Indent.buildIndentDocument = buildIndentDocument;
module.exports = DOC12Indent;
