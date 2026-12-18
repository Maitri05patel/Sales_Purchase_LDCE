const { Document, Packer, Paragraph, TextRun, AlignmentType } = require('docx');

/**
 * Format Gujarati Note Sheet matching Format-Purchase-2026-27/2.Intitiating process/Note for Purchase-New Item-2026-27.docx
 */
async function generateGujaratiNoteSheetDocx(data = {}) {
  const deptName = (data.dept_name || data.dept_code || '').trim();
  const itemName = (data.item_name_guj || data.item_name || '').trim();
  const schemeYear = (data.scheme_year || 'વિકાસલક્ષી યોજના - ૨૦૨૬-૨૭').trim();
  const qtyStr = (data.qty_str || (data.quantity ? `${String(data.quantity).padStart(2, '0')} નંગ` : '')).trim();
  const rawAmt = Number(data.total_amount ?? data.total_cost ?? 0);
  const amtStr = rawAmt > 0 ? `${rawAmt.toLocaleString('en-IN')}/-` : '...............';
  const wordsStr = (data.amount_words_guj || (rawAmt > 0 ? `રૂ. ${rawAmt.toLocaleString('en-IN')} પૂરા` : '.................................')).trim();
  const procMode = (data.procurement_mode || data.gem_details || 'GeM Bid').trim();
  const budgetHead = (data.budget_head || data.fund_type || 'ટીઇડી-૫ / ટીઇડી-૧૧').trim();
  const dateSource = data.created_at || data.indent_date;
  const dateStr = dateSource ? new Date(dateSource).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');

  const bodyText = (data.content_guj || '').trim() ||
    `અત્રેની સંસ્થાની ${deptName || '...................'} વિદ્યાશાખા માટે ${schemeYear} ની નવીબાબત હેઠળ ખરીદવાના થતાં સાધનોની યાદી પૈકી આઈટમ ${itemName || '...................'} ${qtyStr || '.... નંગ/સેટ'} ની જરૂરિયાત છે. જેની કુલ અંદાજીત કિંમત તમામ પ્રકારના ટેક્ષ તેમજ લાગુ પડતા ચાર્જીસ સાથે રૂ. ${amtStr} (અંકે ${wordsStr}) થાય છે. સદર સાધન U.G Courses / P.G Courses માટે જરૂરી હોવાથી આ સાથે સામેલ ડ્રાફ્ટબીડ / વિગત અનુસાર GeM Portal ઉપર ${procMode} બાબતે રજુ કરેલ છે. આ અંગેનો ખર્ચ ${budgetHead} હેઠળ કરવાનો રહેશે.`;

  // Right-half block starting at 5760 dxa (matching [TAB]x9 / ind left=5760 in official Note Sheet)
  const pHeaderBlock = (text) => new Paragraph({
    indent: { left: 5760 },
    spacing: { before: 0, after: 40 },
    children: [new TextRun({ text, font: 'Shruti', size: 22 })]
  });

  const sigPara = (label, before = 360) => new Paragraph({
    spacing: { before, after: 200 },
    children: [new TextRun({ text: label, font: 'Verdana', size: 22 })]
  });

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          size: { width: 12240, height: 15840 },
          margin: { top: 650, right: 810, bottom: 1440, left: 1440 }
        }
      },
      children: [
        // Top-right letterhead block (left-aligned at 4in column, matching official docx)
        pHeaderBlock(`${deptName || '<વિદ્યાશાખાનું નામ>'}:`),
        pHeaderBlock('એલ.ડી કોલેજ ઓફ એન્જી., અમદાવાદ'),
        pHeaderBlock(`તા. ${dateStr}`),

        // Reference G.R. lines with hanging indent
        new Paragraph({
          indent: { left: 993, hanging: 993 },
          spacing: { before: 220, after: 20 },
          children: [
            new TextRun({ text: 'વંચાણે લીધા:  ', font: 'Shruti', size: 22 }),
            new TextRun({ text: 'Gujarat State Procurement Policy-2024, Industry & Mines Department Resolution No.', font: 'Shruti', size: 22 })
          ]
        }),
        new Paragraph({
          indent: { left: 1520 },
          spacing: { before: 0, after: 220 },
          children: [
            new TextRun({ text: 'SPO-102021-188460-CH, DT.14/03/2024', font: 'Shruti', size: 22 })
          ]
        }),

        // Bold heading + Bold justified Gujarati paragraph (matching template XML)
        new Paragraph({
          alignment: AlignmentType.BOTH,
          spacing: { before: 120, after: 80 },
          children: [new TextRun({ text: 'સાદર રજુ:', bold: true, font: 'Verdana', size: 22 })]
        }),
        new Paragraph({
          alignment: AlignmentType.BOTH,
          spacing: { before: 20, after: 360, line: 360 },
          children: [
            new TextRun({ text: bodyText, bold: true, font: 'Shruti', size: 22 })
          ]
        }),

        // Official left-aligned signature stack matching Note for Purchase-New Item-2026-27.docx
        sigPara('Head of the department,', 300),
        sigPara('Store Officer', 420),
        sigPara('Head, Store & Purchase', 420),
        sigPara('Principal', 520)
      ]
    }]
  });

  return await Packer.toBuffer(doc);
}

module.exports = {
  generateGujaratiNoteSheetDocx
};
