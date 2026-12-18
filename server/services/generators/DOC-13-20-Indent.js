/**
 * DOC-13: Purchase Indent – Non-Govt Fund (matches Indent for Purchase format_Non Govt. fund.docx)
 * DOC-14: Specification Sheet (matches Format-Specifications Sheet.docx)
 * DOC-15: Additional Terms & Conditions (ATC) (matches Format-Terms and conditions.docx)
 * DOC-16: General GeM Guidelines Sheet (matches General guidelines & Common ATC for bid.docx)
 * DOC-18: Note for Purchase – Other Items (matches Note for Purchase-Other items.docx)
 * DOC-19: Checklist A Verification (matches Check list- A while initiate process.docx)
 * DOC-20: Checklist C Verification (matches Check list- C while initiate Custom Bid or BOQ.pdf)
 */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, VerticalAlign, UnderlineType,
  Header, Footer, PageNumber, TabStopType, HeightRule
} = require('docx');
const { buildIndentDocument } = require('./DOC-12-Indent');

const FONT = 'Verdana';
const BORDER_SINGLE = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const CELL_BORDERS = { top: BORDER_SINGLE, bottom: BORDER_SINGLE, left: BORDER_SINGLE, right: BORDER_SINGLE };
const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NONE_BORDERS = { top: NONE_BORDER, bottom: NONE_BORDER, left: NONE_BORDER, right: NONE_BORDER };

const fmtRs = (v) => {
  const n = Number(v || 0);
  return isNaN(n) ? '' : n.toLocaleString('en-IN');
};

/** Official Header matching Format-Specifications Sheet.docx & Format-Terms and conditions.docx */
function buildOfficialInitHeader(subtitle, withSeparatorLine = false) {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: [new TextRun({ text: 'L.D College of Engineering, Ahmedabad', font: FONT, size: 32 })]
    })
  ];
  if (withSeparatorLine) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: [new TextRun({ text: '----------------------------------------------------------------------------------------------', font: FONT, size: 20 })]
    }));
  } else {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: [new TextRun({ text: '', font: FONT, size: 12 })]
    }));
  }
  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 80 },
    children: [new TextRun({ text: subtitle, font: FONT, size: 22, bold: true })]
  }));
  return new Header({ children });
}

/** Official Footer matching Format-Specifications Sheet.docx & Format-Terms and conditions.docx */
function buildOfficialInitFooter() {
  const todayStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ /g, '-');
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 0 },
        children: [
          new TextRun({ text: 'Page ', font: FONT, size: 20 }),
          new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 }),
          new TextRun({ text: ' of ', font: FONT, size: 20 }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 20 })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 0 },
        children: [new TextRun({ text: todayStr, font: FONT, size: 20 })]
      })
    ]
  });
}

/** Shared Expert Committee Members signature table used in DOC-14 & DOC-15 */
function buildExpertCommitteeBlock(experts = []) {
  const colWidths = [919, 2875, 2344, 1890, 1980];
  const makeCell = (text, width, align = AlignmentType.LEFT, bold = false) => new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: CELL_BORDERS,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 40, bottom: 40, left: 90, right: 90 },
    children: [new Paragraph({
      alignment: align,
      spacing: { line: 280, before: 20, after: 20 },
      children: [new TextRun({ text: String(text || ''), font: FONT, size: 20, bold })]
    })]
  });

  const rows = experts.length > 0
    ? experts
    : Array.from({ length: 5 }, () => ({ name: '', designation: '', dept_name: '' }));

  return [
    new Paragraph({
      spacing: { before: 260, after: 100 },
      children: [new TextRun({ text: 'Expert Committee members of the department:', font: FONT, size: 22 })]
    }),
    new Table({
      width: { size: 10008, type: WidthType.DXA },
      columnWidths: colWidths,
      rows: [
        new TableRow({
          children: [
            makeCell('Sr.No.', colWidths[0], AlignmentType.CENTER, false),
            makeCell('Name', colWidths[1], AlignmentType.CENTER, false),
            makeCell('Designation', colWidths[2], AlignmentType.CENTER, false),
            makeCell('Department', colWidths[3], AlignmentType.CENTER, false),
            makeCell('Signature', colWidths[4], AlignmentType.CENTER, false),
          ]
        }),
        ...rows.map((m, idx) => new TableRow({
          children: [
            makeCell(String(idx + 1), colWidths[0], AlignmentType.LEFT),
            makeCell(m.name || '', colWidths[1]),
            makeCell(m.designation || m.desig || '', colWidths[2]),
            makeCell(m.dept_name || m.department || '', colWidths[3]),
            makeCell('', colWidths[4]),
          ]
        }))
      ]
    }),
    new Paragraph({
      indent: { left: 6480, firstLine: 720 },
      spacing: { before: 560, after: 40 },
      children: [new TextRun({ text: 'HOD, Sign & Stamp', font: FONT, size: 22 })]
    })
  ];
}

/** Shared Checklist layout matching Check list- A & Check list- C templates */
function buildInitChecklistDoc({ title, subtitle, items, numbered = false }) {
  const boxBorders = {
    top: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
    bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
    left: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
    right: { style: BorderStyle.SINGLE, size: 8, color: '000000' }
  };

  const checklistTable = new Table({
    width: { size: 9150, type: WidthType.DXA },
    columnWidths: [8450, 700],
    borders: { ...NONE_BORDERS, insideHorizontal: NONE_BORDER, insideVertical: NONE_BORDER },
    rows: items.map((text, idx) => new TableRow({
      children: [
        new TableCell({
          width: { size: 8450, type: WidthType.DXA },
          borders: NONE_BORDERS,
          margins: { top: 60, bottom: 60, left: 0, right: 120 },
          children: [new Paragraph({
            spacing: { line: 340, before: 20, after: 20 },
            children: [new TextRun({ text: numbered ? `${idx + 1}. ${text}` : text, font: FONT, size: 26 })]
          })]
        }),
        new TableCell({
          width: { size: 700, type: WidthType.DXA },
          borders: boxBorders,
          verticalAlign: VerticalAlign.CENTER,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '', size: 22 })] })]
        })
      ]
    }))
  });

  return new Document({
    sections: [{
      properties: { page: { margin: { top: 900, bottom: 900, left: 1200, right: 1200 } } },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: 'L.D College of Engineering, Ahmedabad', font: FONT, size: 28, bold: true, underline: { type: UnderlineType.SINGLE } })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [new TextRun({ text: title, font: FONT, size: 36, bold: true })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 280 },
          children: [new TextRun({ text: subtitle, font: FONT, size: 24, bold: true })]
        }),
        checklistTable,
        new Paragraph({
          spacing: { before: 280, after: 300 },
          children: [new TextRun({
            text: 'I have checked that the above documents are signed and stamp by the concerned officers/Staff & there is no any missing.',
            font: FONT, size: 22
          })]
        }),
        new Paragraph({
          spacing: { before: 120, after: 160 },
          children: [new TextRun({ text: 'Sign: Dept. Representative', font: FONT, size: 22, bold: true })]
        }),
        new Table({
          width: { size: 9150, type: WidthType.DXA },
          columnWidths: [4575, 4575],
          borders: { ...NONE_BORDERS, insideHorizontal: NONE_BORDER, insideVertical: NONE_BORDER },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 4575, type: WidthType.DXA },
                  borders: NONE_BORDERS,
                  children: [new Paragraph({ children: [new TextRun({ text: 'Name:', font: FONT, size: 22, bold: true })] })]
                }),
                new TableCell({
                  width: { size: 4575, type: WidthType.DXA },
                  borders: NONE_BORDERS,
                  children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'HOD, Sign & Stamp', font: FONT, size: 22, bold: true })] })]
                })
              ]
            })
          ]
        })
      ]
    }]
  });
}

class DOCIndentNonGovt {
  /** DOC-13: Purchase Indent Non-Govt Fund matching Indent for Purchase format_Non Govt. fund.docx */
  static async generate(data = {}) {
    return await buildIndentDocument(data, true);
  }
}

class DOCSpecificationSheet {
  /** DOC-14: Specification Sheet strictly matching Format-Specifications Sheet.docx */
  static async generate(data = {}) {
    const consignees = (data.consignees && data.consignees.length > 0)
      ? data.consignees
      : [{ dept_name: data.dept_name || '', quantity: data.quantity || '' }];
    const displayConsignees = consignees.length === 1
      ? [...consignees, { dept_name: '', quantity: '' }]
      : consignees;
    const totalQty = consignees.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0) || data.quantity || '';
    const qtyDisplay = data.quantity != null ? String(data.quantity).padStart(2, '0') : String(totalQty).padStart(2, '0');
    const unitCostStr = data.unit_cost != null ? `Rs. ${fmtRs(data.unit_cost)}/-` : 'Rs. ________/-';
    const totalCostStr = data.total_cost != null ? `Rs.${fmtRs(data.total_cost)}/-` : 'Rs.________/-';

    const colWidths = [919, 4896, 4358];
    const spanRow = (childrenParas, minHeight = 432) => new TableRow({
      height: { value: minHeight, rule: HeightRule.ATLEAST },
      children: [
        new TableCell({
          columnSpan: 3,
          width: { size: 10173, type: WidthType.DXA },
          borders: CELL_BORDERS,
          margins: { top: 40, bottom: 40, left: 108, right: 108 },
          verticalAlign: VerticalAlign.CENTER,
          children: childrenParas
        })
      ]
    });

    const simpleSpanRow = (text, opts = {}) => spanRow(
      String(text ?? '').split('\n').map(line => new Paragraph({
        alignment: opts.align || AlignmentType.LEFT,
        spacing: { before: 10, after: 10 },
        children: [new TextRun({ text: line, font: FONT, size: 22, bold: Boolean(opts.bold) })]
      })),
      opts.minHeight || 432
    );

    const cell3 = (text, w, align = AlignmentType.LEFT, bold = false) => new TableCell({
      width: { size: w, type: WidthType.DXA },
      borders: CELL_BORDERS,
      margins: { top: 40, bottom: 40, left: 108, right: 108 },
      verticalAlign: VerticalAlign.CENTER,
      children: [new Paragraph({
        alignment: align,
        children: [new TextRun({ text: String(text ?? ''), font: FONT, size: 22, bold })]
      })]
    });

    const specText = data.detailed_specs || data.item_description || '';
    const extraNotes = data.spec_notes || data.notes || '';
    const mainTable = new Table({
      width: { size: 10173, type: WidthType.DXA },
      columnWidths: colWidths,
      rows: [
        simpleSpanRow(`Name of the Department: ${data.dept_name || ''}`),
        spanRow([
          new Paragraph({
            tabStops: [{ type: TabStopType.LEFT, position: 5600 }],
            children: [
              new TextRun({ text: 'Item No.: 1\t', font: FONT, size: 22, bold: true }),
              new TextRun({ text: `Quantity Req. : ${qtyDisplay}`, font: FONT, size: 22, bold: true })
            ]
          })
        ], 419),
        simpleSpanRow(`Name of the Item: ${data.item_name || ''}`),
        spanRow([
          new Paragraph({
            tabStops: [{ type: TabStopType.LEFT, position: 5200 }],
            children: [
              new TextRun({ text: `Estimated unit Cost ${unitCostStr}\t`, font: FONT, size: 22 }),
              new TextRun({ text: `Estimated Total Cost ${totalCostStr}`, font: FONT, size: 22 })
            ]
          })
        ]),
        simpleSpanRow(`Specifications:\n${specText}${extraNotes ? '\n' + extraNotes : ''}`, { minHeight: 1100 }),
        spanRow([
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '', font: FONT, size: 14 })] }),
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Note: Additional Specification is as per bid documents', font: FONT, size: 22 })] })
        ], 548),
        simpleSpanRow('Name of the consignee department(s):'),
        new TableRow({
          height: { value: 432, rule: HeightRule.ATLEAST },
          children: [
            cell3('Sr.No.', colWidths[0], AlignmentType.CENTER, false),
            cell3('Department', colWidths[1], AlignmentType.CENTER, false),
            cell3('Quantity required', colWidths[2], AlignmentType.CENTER, false),
          ]
        }),
        ...displayConsignees.map((c, idx) => new TableRow({
          height: { value: 432, rule: HeightRule.ATLEAST },
          children: [
            cell3(String(idx + 1), colWidths[0], AlignmentType.CENTER),
            cell3(c.dept_name || '', colWidths[1], AlignmentType.LEFT),
            cell3(c.quantity !== '' && c.quantity !== null && c.quantity !== undefined ? String(c.quantity).padStart(2, '0') : '', colWidths[2], AlignmentType.CENTER),
          ]
        })),
        new TableRow({
          height: { value: 432, rule: HeightRule.ATLEAST },
          children: [
            new TableCell({
              columnSpan: 2,
              width: { size: 5815, type: WidthType.DXA },
              borders: CELL_BORDERS,
              margins: { top: 40, bottom: 40, left: 108, right: 108 },
              verticalAlign: VerticalAlign.CENTER,
              children: [new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: 'Total', font: FONT, size: 22 })]
              })]
            }),
            cell3(String(totalQty).padStart(2, '0'), colWidths[2], AlignmentType.CENTER, true)
          ]
        })
      ]
    });

    const doc = new Document({
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1300, right: 566, bottom: 720, left: 1440, header: 280, footer: 280 }
          }
        },
        headers: { default: buildOfficialInitHeader('SPECIFICATIONS SHEET', false) },
        footers: { default: buildOfficialInitFooter() },
        children: [
          mainTable,
          ...buildExpertCommitteeBlock(data.expertMembers || [])
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }
}

class DOCATC {
  /** DOC-15: Additional Terms & Conditions strictly matching Format-Terms and conditions.docx */
  static async generate(data = {}) {
    const itemName = (data.item_name || 'goods/equipment').trim();
    const deliveryLoc = (data.delivery_location || 'L. D. College of Engineering, Ahmedabad-15, Gujarat').trim();
    const serviceInterval = (data.service_interval || 'every three months').trim();
    const warrantyPeriod = (data.warranty_period || 'one year').trim();
    const maxDowntime = (data.max_downtime || '5 days').trim();
    const responseTime = (data.response_time || '48 hrs').trim();
    const localOffice = (data.local_office_clause || 'Ahmedabad or 50 km near to Ahmedabad').trim();
    const epbgPct = data.epbg_percentage || 5;

    const pInfo = (text, opts = {}) => new Paragraph({
      spacing: { before: opts.before ?? 20, after: opts.after ?? 140, line: 276 },
      children: [new TextRun({ text: String(text || ''), font: FONT, size: 22, bold: Boolean(opts.bold) })]
    });

    const pClause = (num, text) => new Paragraph({
      indent: { left: 420, hanging: 420 },
      spacing: { before: 10, after: 50, line: 260 },
      children: [new TextRun({ text: `${num}. ${text}`, font: FONT, size: 22 })]
    });

    const clauses = [
      `Installation and Commissioning of all ${itemName} are required at ${deliveryLoc} at no extra cost.`,
      data.installation_scope
        ? `Installation and Commissioning scope: ${data.installation_scope}`
        : `Installation and Commissioning include all required accessories, wiring, mounting, consumables and labor charges at no extra cost.`,
      `All accessories must be of standard quality with ISO compliance.`,
      `Brochure / technical datasheet of ${itemName} as well as accessories to be supplied must be uploaded at the time of bidding otherwise vendor is liable to reject.`,
      `Periodical preventive and repair service with required spares to keep ${itemName} functional all time at ${serviceInterval}.`,
      `Vendor has to perform additional visit during the contract period in case of breakdown, as and when required.`,
      `The bidder shall maintain the service record showing details of equipment, date of visit, nature of work carried out, changed parts details and signature of authority.`,
      `The work shall be carried out by technically sound technicians/engineers.`,
      `This bid is inclusive of ${warrantyPeriod} warranty including all accessories as well as breakdown service which is inclusive of repairs and replacement of any parts required at the cost of bidder during warranty period.`,
      `Free replacement of all consumables / defective components required during warranty period.`,
      `Repairs of electrical/electronic parts and assemblies include replacement of parts, rewinding or new ones as and when required during period of warranty.`,
      `${data.emd_amount && Number(data.emd_amount) > 0 ? `EMD of Rs. ${fmtRs(data.emd_amount)}/- and ` : ''}Security Deposit (${epbgPct}% of contract value) will be deposited in the form of DD / e-PBG in favour of "Principal, L.D. College of Engineering, Ahmedabad" drawn on a Nationalized Bank. Security deposit will be refunded once the said contract is over. No interest will be borne on the said security deposit.`,
      `The vendor will have to provide comprehensive bid as mentioned in the terms i.e. repairing, cleaning, any kind of service and consumables as well. In case of failing to do so authority has the right to forfeit vendor's security deposit for the same. Any ${itemName} should not remain shut down during the warranty period for more than ${maxDowntime} for requirement of services or replacement of spare parts.`,
      `Service report will have to be duly signed by the concerned officer on half yearly basis or when it is required.`,
      `The vendor shall handover the ${itemName} in perfectly working condition to the department/new agency at the end of their warranty period.`,
      `If the agency does not fully comply with the terms and conditions, then the security deposit will be forfeited and action will be taken accordingly.`,
      `In the event of an accident, death or injury to the employees of the agency in the course of their duty, it shall be the responsibility of the agency. The organization will not pay any amount for damages or claims payable in this regard.`,
      `The instructions received from competent authority shall be followed from time to time.`,
      `The agency will not be able to subcontract. The contract will be terminated with immediate effect in the case of subletting the contract.`,
      `The Bidder/OEM must have branch office/service center in ${localOffice}. If branch office/service center is not already there at the time of bidding, successful bidder or OEM shall have to establish one within 30 days of award of contract. Payment shall be released only after submission of documentary evidence of having functional service center.`,
      `Any disagreement or dispute will be subjected to the Ahmedabad judicial authority.`,
      `Complaints shall be attended within ${responseTime}.`,
      `Agency has to upload this ATC on company letterhead with duly signed by authorized authority.`,
      `Bidder is abiding to follow norms laid as per Gujarat State Procurement Policy-2024.`
    ];

    if (Array.isArray(data.custom_clauses)) {
      data.custom_clauses.forEach(c => {
        if (c && String(c).trim()) clauses.push(String(c).trim());
      });
    }

    const doc = new Document({
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1550, right: 566, bottom: 720, left: 1440, header: 280, footer: 280 }
          }
        },
        headers: { default: buildOfficialInitHeader('Additional Terms and Conditions for the BID/Tender', true) },
        footers: { default: buildOfficialInitFooter() },
        children: [
          pInfo(`Department: ${data.dept_name || ''}`),
          pInfo(`Name of the item(s) to be procured: ${data.item_name || ''}`),
          pInfo(`GeM Bid/Tender number & Date: ${data.bid_no || data.indent_no || ''}`),
          pInfo('Additional Terms & Conditions:', { bold: true, before: 80, after: 120 }),
          pInfo(`Additional Terms and Conditions for ${itemName}`, { before: 40, after: 100 }),
          ...clauses.map((c, idx) => pClause(idx + 1, c)),
          ...buildExpertCommitteeBlock(data.expertMembers || [])
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }
}

class DOCGeMGuidelines {
  /** DOC-16: General GeM Guidelines Sheet strictly matching General guidelines & Common ATC for bid.docx */
  static async generate() {
    const line = (text, opts = {}) => new Paragraph({
      spacing: { before: 20, after: 80, line: 276 },
      alignment: opts.align || AlignmentType.LEFT,
      children: [new TextRun({ text, font: FONT, size: opts.size || 22, bold: Boolean(opts.bold) })]
    });

    const lines = [
      ['L.D COLLEGE OF ENGINEERING, AHMEDABAD', { align: AlignmentType.CENTER, bold: true, size: 26 }],
      ['General Guidelines for Preparing Bid on GeM Portal', { align: AlignmentType.CENTER, bold: true, size: 24 }],
      ['Bid Duration: Min. 21 days'],
      ['Bid Validity: 120 days'],
      ['Turn over Criteria: Twice the Bid Value'],
      ['MSE Exception in turnover/Experience: NO'],
      ['Start-up Exception in turnover/Experience: YES'],
      ['RA: Yes'],
      ['RA rule: Highest (H1) Priced elimination method Preferably for Equipment bids in which less responses are expected.'],
      ['OR 50% Lowest (L1) Priced Technically Qualified Bidders preferably for Furniture, Manpower etc… bids in which more responses are expected.'],
      ['Type of Bid: Two-Packet Bid'],
      ['EMD: 3 % of Bid value'],
      ['e-PBG: 5% of Contract value'],
      ['Evaluation Method: Total value evaluation / Item wise evaluation'],
      ['MSE preference: Yes 20%. Qty. 100% if un divisible …50% if divisible'],
      ['MII preference: Yes 20%. Qty. 100% if un divisible …50% if divisible'],
      ['MII Local Content: for Class-I Local Supplier: 50% & for Class-II Local Supplier: 20 %'],
      ['', {}],
      ['L.D COLLEGE OF ENGINEERING, AHMEDABAD', { align: AlignmentType.CENTER, bold: true, size: 26 }],
      ['Additional Terms & Conditions', { align: AlignmentType.CENTER, bold: true, size: 24 }],
      ['(To be copied and pasted by buyer in Buyer added Text based ATC section)', { align: AlignmentType.CENTER }],
      ['EMD of Rs…………./- & e-PBG @5% of contract value will be applicable as per Gujarat state procurement policy-2024 & to be submitted along with forwarding letter in favour of “PRINCIPAL, L.D COLLEGE OF ENGINEERING”, payable at Ahmedabad, Advisory Bank: All Nationalized Banks.'],
      ['Turn Over: The minimum average annual turnover or actual production of the bidder during the last three years ending 31st March of the previous financial year should be at least twice the bid value. Documentary evidence in the form of Certified audited balance Sheets of relevant period or certificate from the Chartered Accountant/Cost accountant indicating the financial turnover or actual production details for the relevant period shall be uploaded with the bid. In case the date of constitution/incorporation of the bidder is less than 3 years old, the average financial turnover or actual production in respect of the completed financial years after the date of constitution shall be taken into account for this criteria. This will be also applicable for procurement through GeM.'],
      ['All procurement is subject to Gujarat state procurement policy-2024 of Industry & Mines Dept., Govt. of Gujarat Resolution No. SPO-102021-188460-CH, dt. 14/03/2024'],
      ['Buyer has reserved rights to award or cancel the bid at any stage.']
    ];

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 800, bottom: 800, left: 1080, right: 900 } } },
        children: lines.map(([txt, opts]) => line(txt, opts))
      }]
    });
    return await Packer.toBuffer(doc);
  }
}

class DOCNoteOtherItems {
  /** DOC-18: Note for Purchase – Other Items strictly matching Note for Purchase-Other items.docx */
  static async generate(data = {}) {
    const deptName = data.dept_name || '';
    const itemName = data.item_name_guj || data.item_name || '';
    const qtyStr = data.qty_str || (data.quantity ? `${data.quantity} નંગ` : '');
    const totalAmt = data.total_amount ?? data.total_cost ?? 0;
    const totalStr = totalAmt ? `${Number(totalAmt).toLocaleString('en-IN')}/-` : '...............';
    const wordsStr = data.amount_words_guj || (totalAmt ? `રૂ. ${fmtRs(totalAmt)} પૂરા` : '.................................');
    const procMode = data.procurement_mode || data.gem_details || 'GeM Portal';
    const budgetHead = data.budget_head || data.fund_type || 'Contingency/ Gymkhana/ Student Welfare Fund';
    const dateStr = data.created_at
      ? new Date(data.created_at).toLocaleDateString('en-GB')
      : (data.indent_date ? new Date(data.indent_date).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'));

    const pRight = (text) => new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 40 },
      children: [new TextRun({ text, font: 'Shruti', size: 22 })]
    });

    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 900, bottom: 900, left: 1200, right: 1200 } } },
        children: [
          pRight(`${deptName || '<વિદ્યાશાખાનું નામ>'}:`),
          pRight('એલ.ડી કોલેજ ઓફ એન્જી., અમદાવાદ'),
          pRight(`તા. ${dateStr}`),
          new Paragraph({
            spacing: { before: 120, after: 120 },
            children: [
              new TextRun({ text: 'વંચાણે લીધા: ', bold: true, font: 'Shruti', size: 22 }),
              new TextRun({ text: 'Gujarat State Procurement Policy-2024, Industry & Mines Department Resolution No. SPO-102021-188460-CH, DT.14/03/2024', font: 'Times New Roman', size: 22 })
            ]
          }),
          new Paragraph({
            spacing: { before: 80, after: 100 },
            children: [new TextRun({ text: 'સાદર રજુ:', bold: true, font: 'Shruti', size: 22 })]
          }),
          new Paragraph({
            alignment: AlignmentType.BOTH,
            spacing: { before: 40, after: 300, line: 360 },
            children: [new TextRun({
              text: data.content_guj ||
                `અત્રેની સંસ્થાની ${deptName} વિદ્યાશાખા માટે ${itemName} ${qtyStr} ની જરૂરિયાત છે. જેની કુલ અંદાજીત કિંમત તમામ પ્રકારના ટેક્ષ તેમજ લાગુ પડતા ચાર્જીસ સાથે રૂ. ${totalStr} (અંકે ${wordsStr}) થાય છે. સદર સાધન વિભાગીય જરૂરિયાત માટે જરૂરી હોવાથી આ સાથે સામેલ ડ્રાફ્ટબીડ / વિગત અનુસાર ${procMode} મારફતે ખરીદી કરવા બાબતે રજુ કરેલ છે. આ અંગેનો ખર્ચ ${budgetHead} હેઠળ કરવાનો રહેશે.`,
              font: 'Shruti', size: 22
            })]
          }),
          new Paragraph({ spacing: { before: 240, after: 200 }, children: [new TextRun({ text: 'Head of the department,', font: 'Times New Roman', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 200, after: 200 }, children: [new TextRun({ text: 'Store Officer', font: 'Times New Roman', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 200, after: 200 }, children: [new TextRun({ text: 'Head, Store & Purchase', font: 'Times New Roman', size: 22, bold: true })] }),
          new Paragraph({ spacing: { before: 240, after: 40 }, children: [new TextRun({ text: 'Principal', font: 'Times New Roman', size: 22, bold: true })] }),
        ]
      }]
    });
    return await Packer.toBuffer(doc);
  }
}

class DOCChecklistA {
  /** DOC-19: Checklist A – strictly matching Check list- A while initiate process.docx */
  static async generate() {
    const doc = buildInitChecklistDoc({
      title: 'Check list–A',
      subtitle: '(To initiate purchase process from GeM)',
      numbered: false,
      items: [
        'Note for direct purchase / Publish bid',
        'Copy of priority list in which item falls',
        'Screen shot of item & price details (in case of Direct Purchase)',
        'Copy of draft Bid approved by HOD (in case of Bid)',
        'Specification Sheet (in case of Bid)',
        'Terms & Conditions (in case of Bid)'
      ]
    });
    return await Packer.toBuffer(doc);
  }
}

class DOCChecklistC {
  /** DOC-20: Checklist C – strictly matching Check list- C while initiate Custom Bid or BOQ.pdf */
  static async generate() {
    const doc = buildInitChecklistDoc({
      title: 'Check list–C',
      subtitle: '(To initiate purchase process by Custom bid/BOQ on GeM)',
      numbered: true,
      items: [
        'Note for Publish bid',
        'Copy of priority list in which item falls',
        'Copy of draft Bid approved by HOD',
        'Specification Sheet',
        'Terms & Conditions',
        'GeM Availability Report',
        'GeM Prescribed Undertaking'
      ]
    });
    return await Packer.toBuffer(doc);
  }
}

module.exports = { DOCIndentNonGovt, DOCSpecificationSheet, DOCATC, DOCGeMGuidelines, DOCNoteOtherItems, DOCChecklistA, DOCChecklistC };
