/**
 * DOC-08: Office Order – Department Representatives (matches 1a.Committee/Order- Dept. representatives-*.docx)
 * DOC-09: Office Order – Expert Committees (matches 1a.Committee/Order-Expert Committee-*.docx)
 * DOC-10: Office Order – Special Committees (matches 1a.Committee/Order-Local PurchaseCommittee-*.docx & Order-Write off Committee-*.docx)
 * DOC-11: Note for Change in Expert Committee / Representatives (matches 1a.Committee/2026-27-Format-Note for change in expert committee & Dept. Representatives.docx)
 */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, VerticalAlign
} = require('docx');
const { spacer, fmtDate } = require('./DOC-common');

const BORDER_SINGLE = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const CELL_BORDERS = { top: BORDER_SINGLE, bottom: BORDER_SINGLE, left: BORDER_SINGLE, right: BORDER_SINGLE };
const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NONE_BORDERS = { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER };

function orderHeaderRow(orderNo, dateStr) {
  return new Table({
    width: { size: 10000, type: WidthType.DXA },
    columnWidths: [6500, 3500],
    borders: { ...NONE_BORDERS, insideHorizontal: NONE_BORDER, insideVertical: NONE_BORDER },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 6500, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [new Paragraph({ children: [new TextRun({ text: `No. ${orderNo}`, font: 'Verdana', size: 20, bold: true })] })]
          }),
          new TableCell({
            width: { size: 3500, type: WidthType.DXA },
            borders: NONE_BORDERS,
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Date: ${dateStr}`, font: 'Verdana', size: 20, bold: true })] })]
          })
        ]
      })
    ]
  });
}

function styledTable(headers, rows, colWidths) {
  const mkCell = (txt, w, align = AlignmentType.LEFT, bold = false) => new TableCell({
    width: { size: w, type: WidthType.DXA },
    borders: CELL_BORDERS,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    children: [new Paragraph({
      alignment: align,
      children: [new TextRun({ text: String(txt || ''), font: 'Verdana', size: 19, bold })]
    })]
  });
  return new Table({
    width: { size: colWidths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [
      new TableRow({ children: headers.map((h, i) => mkCell(h, colWidths[i], AlignmentType.CENTER, true)) }),
      ...rows.map(r => new TableRow({ children: r.map((v, i) => mkCell(v, colWidths[i], i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT)) }))
    ]
  });
}

class DOCCommitteeOrders {

  /** DOC-08: Department Representatives Office Order */
  static async generateDeptRepsOrder(data = {}) {
    const fin_year = data.fin_year || '2026-27';
    const orderNo = data.order_no || `LDCE/Pur/Dept.Rep/${fin_year}/`;
    const reps = data.reps || [];

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 800, bottom: 800, left: 1080, right: 800 } } },
        children: [
          orderHeaderRow(orderNo, fmtDate(data.date)),
          ...spacer(1),
          new Paragraph({ children: [new TextRun({ text: 'વંચાણે લીધા:', font: 'Shruti', size: 21, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: '૧) અત્રેની સંસ્થાનો પરિપત્ર ક્રમાંક: LDCE/STORE/CIRCULAR/2020-21/1789, તા.૦૯/૦૭/૨૦૨૦', font: 'Shruti', size: 20 })] }),
          new Paragraph({ children: [new TextRun({ text: '૨) અત્રેની સંસ્થાનો ગત વર્ષનો કચેરી આદેશ ક્રમાંક: LDCE/Pur/Dept.Rep', font: 'Shruti', size: 20 })] }),
          new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: '૩) અત્રેની વિવિધ વિદ્યાશાખાઓ/ ઓફિસોના વડાઓ તરફથી મળેલ રજુઆત.', font: 'Shruti', size: 20 })] }),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            spacing: { after: 180, line: 300 },
            children: [
              new TextRun({ text: 'કચેરી આદેશ: ', font: 'Shruti', size: 21, bold: true }),
              new TextRun({
                text: `અત્રેની સંસ્થા ખાતેની વિવિધ વિદ્યાશાખાઓ/ ઓફિસોની સ્ટોર અને ખરીદી, રાઇટ ઓફ તેમજ ઓડિટ વગેરે સંબંધિત કામગીરી માટે સ્ટોર, ઓડિટ તેમજ રાઇટઓફ સમિતિના સભ્યોના પરામર્શમાં રહી સંલગ્ન કામગીરી સંપન્ન કરવા માટે વર્ષ ${fin_year} માટે નીચેની યાદી મુજબ પ્રતિનિધિઓની નિમણૂક કરવામાં આવે છે.`,
                font: 'Shruti', size: 21
              })
            ]
          }),
          styledTable(
            ['Sr.No.', 'Dept.', 'Name', 'Designation'],
            reps.map((r, i) => [String(i + 1), r.name || r.dept_name || '', r.rep1_name || '-', r.rep1_desig || '-']),
            [919, 3050, 3037, 3260]
          ),
          ...spacer(2),
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Principal', font: 'Verdana', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: 'નકલ રવાના:', font: 'Shruti', size: 20, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: '૧) ઉક્ત તમામ સભ્યો તરફ જાણ તેમજ જરૂરી કાર્યવાહી સારું, સંલગ્ન વિદ્યાશાખાના વડા મારફત.', font: 'Shruti', size: 20 })] }),
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }

  /** DOC-09: Expert Committees Office Order */
  static async generateExpertCommitteeOrder(data = {}) {
    const fin_year = data.fin_year || '2026-27';
    const orderNo = data.order_no || `LDCE/Pur/Dept/Committee/${fin_year}/`;
    const committees = data.committees || [];

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 800, bottom: 800, left: 1080, right: 800 } } },
        children: [
          orderHeaderRow(orderNo, fmtDate(data.date)),
          ...spacer(1),
          new Paragraph({ children: [new TextRun({ text: 'વંચાણે લીધા:', font: 'Shruti', size: 21, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: '૧) ઉદ્યોગ અને ખાણ વિભાગ, સચિવાલય, ગાંધીનગરનો ઠરાવ ક્રમાંક: એસપીઓ/૧૦૨૦૧૫/૬૯૧૦૯૩/ચ, તા.૦૩-૦૨-૨૦૨૧', font: 'Shruti', size: 20 })] }),
          new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: '૨) વિવિધ વિદ્યાશાખાઓના વડાઓની સમિતિ અંગેની રજુઆત.', font: 'Shruti', size: 20 })] }),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            spacing: { after: 180, line: 300 },
            children: [
              new TextRun({ text: 'કચેરી આદેશ: ', font: 'Shruti', size: 21, bold: true }),
              new TextRun({
                text: `અત્રેની સંસ્થાની વિવિધ વિદ્યાશાખાઓ/ઓફિસો માટે જરૂરી સાધન સામગ્રી, ફર્નીચર ઈત્યાદી ખરીદીની કાર્યવાહી માટે વિદ્યાશાખા દીઠ તજજ્ઞ સમિતિના સભ્યોની વર્ષ ${fin_year} માટે નીચેની વિગતે નિમણુક કરવામાં આવે છે.`,
                font: 'Shruti', size: 21
              })
            ]
          }),
          ...committees.flatMap((comm) => {
            const members = comm.members || [];
            return [
              new Paragraph({ spacing: { before: 120, after: 80 }, children: [new TextRun({ text: comm.committee_name || `${comm.discipline || ''} Expert Committee`, font: 'Verdana', size: 21, bold: true })] }),
              styledTable(
                ['Sr.No.', 'Department', 'Name', 'Designation'],
                members.map((m, i) => [String(i + 1), m.dept_name || comm.discipline || '', m.name || '', m.designation || m.desig || '']),
                [855, 2713, 3782, 2803]
              )
            ];
          }),
          ...spacer(2),
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Principal', font: 'Verdana', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: 'નકલ રવાના:', font: 'Shruti', size: 20, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: '૧) ઉક્ત તમામ સભ્યો તરફ જાણ તેમજ જરૂરી કાર્યવાહી સારું, સંલગ્ન વિદ્યાશાખાના વડા મારફત.', font: 'Shruti', size: 20 })] }),
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }

  /** DOC-10: Special Committees Order (DLPC / Local Purchase / Write-off) */
  static async generateSpecialCommitteeOrder(data = {}) {
    const fin_year = data.fin_year || '2026-27';
    const isWriteOff = String(data.committee_name || '').toLowerCase().includes('write');
    const orderNo = data.order_no || (isWriteOff ? `LDCE/Write-off/Comm/${fin_year}/` : `LDCE/Store/Committee/${fin_year}/`);
    const committee_name = data.committee_name || 'Local Purchase Committee (DLPC)';
    const members = data.members || [];

    const orderText = isWriteOff
      ? 'અત્રેની કચેરી ખાતે બિનઉપયોગી થયેલ સાધન સામગ્રી, ફર્નીચર તેમજ ઈ-વેસ્ટને લખી માંડવાળ (રાઈટ ઓફ) કરવા માટેની વખતો વખતની કાર્યવાહી કરવા માટે સંસ્થાની સ્થાનિક સમિતિમાં બીજા આદેશ ન થાય ત્યાં સુધી નીચેનાં અધિકારીઓની નિમણુક કરવામાં આવે છે.'
      : 'અત્રેની સંસ્થા ખાતેની વિવિધ વિદ્યાશાખાઓ/ઓફિસો માટે વખતો વખત કરવામાં આવતી ખરીદી તેમજ સ્ટોર સંલગ્ન કાર્યવાહી સંપન્ન કરવા બીજા આદેશ ન થાય ત્યાં સુધી ખરીદી અને સ્ટોરની સ્થાનિક સમિતીમાં નીચે મુજબનાં અધિકારીઓની નિમણુંક કરવામાં આવે છે.';

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 800, bottom: 800, left: 1080, right: 800 } } },
        children: [
          orderHeaderRow(orderNo, fmtDate(data.date)),
          ...spacer(1),
          new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: `કચેરી આદેશ (${committee_name}):`, font: 'Shruti', size: 22, bold: true })] }),
          new Paragraph({ alignment: AlignmentType.BOTH, spacing: { after: 180, line: 300 }, children: [new TextRun({ text: orderText, font: 'Shruti', size: 21 })] }),
          styledTable(
            ['Sr.No.', 'Name', 'Designation & Dept.', 'Role'],
            members.map((m, i) => [
              String(i + 1),
              m.name || '',
              `${m.designation || m.desig || ''}${m.dept_name ? ', ' + m.dept_name : ''}`,
              i === 0 ? 'Chairman' : (i === members.length - 1 ? 'Member Secretary' : 'Member')
            ]),
            [900, 3200, 4000, 1900]
          ),
          ...spacer(2),
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Principal', font: 'Verdana', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: 'પ્રતિ,', font: 'Shruti', size: 20, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: `ઉક્ત ક્રમ ૧ થી ${members.length || '...'} નાં અધિકારીશ્રી તરફ જાણ તેમજ જરૂરી કાર્યવાહી સારું.`, font: 'Shruti', size: 20 })] }),
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }

  /** DOC-11: Note for Change in Expert Committee / Representatives (matches 1a.Committee Gujarati Note) */
  static async generateChangeNote(data = {}) {
    const deptLabel = data.dept_name || '<વિદ્યાશાખાનું નામ>';
    const emptyRows = (rows) => (rows && rows.length ? rows : [
      { name: data.outgoing_name || '', desig: data.outgoing_desig || '', phone: '', email: '' },
      { name: '', desig: '', phone: '', email: '' }
    ]);
    const incomingRows = (rows) => (rows && rows.length ? rows : [
      { name: data.incoming_name || '', desig: data.incoming_desig || '', phone: '', email: '' },
      { name: '', desig: '', phone: '', email: '' }
    ]);

    const widths = [800, 2600, 2200, 1800, 2600];
    const pRight = (txt) => new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 40 }, children: [new TextRun({ text: txt, font: 'Shruti', size: 21 })] });

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 720, bottom: 720, left: 1080, right: 800 } } },
        children: [
          pRight(deptLabel),
          pRight('એલ.ડી. કોલેજ ઓફ એન્જી., અમદાવાદ'),
          pRight(`તા. ${fmtDate(data.date)}`),
          new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: 'વંચાણે લેવા વિનંતી:', font: 'Shruti', size: 21, bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: 'અત્રેની સંસ્થાનો કચેરી આદેશ ક્રમાંક: 1) LDCE/Pur/Dept/Committee/2025-26/1371, dt.15/05/2025', font: 'Shruti', size: 20 })] }),
          new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: '2) LDCE/Pur/Dept. Rep./2025-26/1372, dt.15/05/2025', font: 'Verdana', size: 19 })] }),
          new Paragraph({ children: [new TextRun({ text: 'સાદર રજુ: (ભાગ-૧)', font: 'Shruti', size: 21, bold: true })] }),
          new Paragraph({
            spacing: { after: 100 },
            children: [new TextRun({ text: `ઉક્ત વંચાણે લીધેલ કચેરી આદેશ-૧ અન્વયે ${deptLabel} માટે વખતોવખત ખરીદી અંગેની જરૂરી કાર્યવાહી માટે નીચેની વિગતે તજજ્ઞ સમિતિની નિમણુક કરવામાં આવેલ છે.`, font: 'Shruti', size: 20 })]
          }),
          styledTable(
            ['Sr.No', 'Name', 'Designation', 'Contact No.', 'Email address'],
            emptyRows(data.existing_experts).map((r, i) => [String(i + 1), r.name, r.desig, r.phone, r.email]),
            widths
          ),
          new Paragraph({
            spacing: { before: 120, after: 100 },
            children: [new TextRun({ text: `ચાલુ નાણાંકીય વર્ષથી ${deptLabel} ખાતે વહીવટી કારણોસર અનુ. નંબર ........... ઉપરના અધિકારીને બદલે / ઉપરાંત વધારાના નીચે મુજબના અધિકારીની નિમણુક કરવા બાબતે રજુ કરેલ છે.`, font: 'Shruti', size: 20 })]
          }),
          styledTable(
            ['Sr.No', 'Name', 'Designation', 'Contact No.', 'Email address'],
            incomingRows(data.proposed_experts).map((r, i) => [String(i + 1), r.name, r.desig, r.phone, r.email]),
            widths
          ),
          ...spacer(2),
          new Paragraph({ children: [new TextRun({ text: 'Head of the department', font: 'Verdana', size: 21, bold: true })] }),
          new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: 'પ્રતિ, સ્ટોર ઓફિસર તરફ જાણ તેમજ જરૂરી કાર્યવાહી સારું', font: 'Shruti', size: 20 })] }),
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }
}

module.exports = DOCCommitteeOrders;
