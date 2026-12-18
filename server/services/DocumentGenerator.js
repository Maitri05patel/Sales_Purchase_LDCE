/**
 * DocumentGenerator.js
 * Central dispatcher — fetches live DB data and routes to the correct generator.
 * Supports all 47 documents (DOC-01 through DOC-47).
 */
const db = require('../config/db');

// Existing generators (unchanged)
const doc12Indent = require('./generators/DOC-12-Indent');
const doc17NoteSheet = require('./generators/DOC-17-NoteSheet');

// New generators — all 47 documents
const { DOCCTEStatements, DOCITSummary, DOCCTESummary } = require('./generators/DOC-01-07-CTE');
const DOCCommitteeOrders = require('./generators/DOC-08-11-Committee');
const { DOCIndentNonGovt, DOCSpecificationSheet, DOCATC, DOCGeMGuidelines, DOCNoteOtherItems, DOCChecklistA, DOCChecklistC } = require('./generators/DOC-13-20-Indent');
const { DOCEMDRefund, DOCSecurityDepositNote } = require('./generators/DOC-21-22-EMD');
const { DOCScrutinyReport, DOCDisqualificationSheet, DOCDLPCAgenda, DOCGeMDLPCAgenda, DOCRateReasonability, DOCDLPCMOM, DOCChecklistB, DOCDirectPurchaseNote } = require('./generators/DOC-23-29-DLPC');
const { DOCDPCIndex, DOCDPCForwardingLetter, DOCDPCAgenda, DOCInstituteBIDCertificate, DOCL1InfoSheet } = require('./generators/DOC-30-35-DPC');
const { DOCReceiptNote, DOCInspectionReport, DOCPassForPayment, DOCChecklistDE, DOCProcurementStatus } = require('./generators/DOC-36-40-Delivery');
const { DOCInquiryLetter, DOCComparativeStatement, DOCPurchaseOrderNonGeM, DOCRepairableEquipment, DOCRepairApprovalNote, DOCWorkOrder, DOCPassForPaymentRepair } = require('./generators/DOC-41-47-Services');
const { generateGujaratiNoteSheetDocx } = require('./docxGenerator');

// ─── DB Fetch Helpers ──────────────────────────────────────────────────────────

async function fetchCTEData(fin_year, category) {
  const res = await db.query(`
    SELECT c.*, d.name as dept_name, d.code as dept_code
    FROM cte_demands c JOIN departments d ON c.dept_id = d.id
    WHERE ($1::text IS NULL OR c.fin_year = $1)
      AND ($2::text IS NULL OR c.category = $2)
    ORDER BY d.name, c.item_name
  `, [fin_year || null, category || null]);
  return res.rows;
}

async function fetchIndent(id) {
  const res = await db.query(`
    SELECT i.*, d.name as dept_name, d.code as dept_code, u.name as indenter_name
    FROM indents i
    JOIN departments d ON i.dept_id = d.id
    LEFT JOIN users u ON i.indenter_user_id = u.id
    WHERE i.id = $1`, [id]);
  return res.rows[0];
}

async function fetchExpertCommitteeMembers() {
  const res = await db.query(
    `SELECT u.name, u.designation, d.name as dept_name
     FROM users u
     LEFT JOIN departments d ON u.dept_id = d.id
     WHERE u.role = 'ExpertMember' AND u.is_active = TRUE
     ORDER BY u.id ASC`
  );
  return res.rows;
}

async function fetchSpecsWithConsignees(indent_id) {
  const expertMembers = await fetchExpertCommitteeMembers();
  const specRes = await db.query(`
    SELECT s.*, i.indent_no, i.fund_type, i.quantity, i.unit_cost, i.total_cost, i.item_description, d.name as dept_name
    FROM specifications s
    JOIN indents i ON s.indent_id = i.id
    JOIN departments d ON i.dept_id = d.id
    WHERE s.indent_id = $1`, [indent_id]);
  const spec = specRes.rows[0];
  if (spec) {
    const conRes = await db.query(`
      SELECT ca.*, d.name as dept_name FROM consignee_allocations ca
      JOIN departments d ON ca.dept_id = d.id
      WHERE ca.spec_id = $1`, [spec.id]);
    spec.consignees = conRes.rows;
    spec.spec_notes = spec.notes || '';
    spec.expertMembers = expertMembers;
    return spec;
  }

  // Fallback to indent details when specifications row has not been saved yet
  const indent = await fetchIndent(indent_id);
  if (!indent) return null;
  return {
    indent_id: indent.id,
    indent_no: indent.indent_no,
    fund_type: indent.fund_type,
    dept_name: indent.dept_name,
    item_name: indent.item_name,
    quantity: indent.quantity,
    unit_cost: indent.unit_cost,
    total_cost: indent.total_cost,
    detailed_specs: indent.item_description || '',
    notes: indent.spec_file_name ? `Attached Specification Report: ${indent.spec_file_name}` : '',
    spec_notes: indent.spec_file_name ? `Attached Specification Report: ${indent.spec_file_name}` : '',
    consignees: [{ dept_name: indent.dept_name, quantity: indent.quantity }],
    expertMembers
  };
}

async function fetchATC(indent_id) {
  const [indent, expertMembers] = await Promise.all([fetchIndent(indent_id), fetchExpertCommitteeMembers()]);
  const res = await db.query('SELECT * FROM atc_terms WHERE indent_id = $1', [indent_id]);
  const row = res.rows[0] || {};
  const estEmd = indent?.total_cost ? (parseFloat(indent.total_cost) * 0.03).toFixed(2) : 0;
  const bidRes = await db.query('SELECT bid_no FROM bids WHERE indent_id = $1 ORDER BY id DESC LIMIT 1', [indent_id]).catch(() => ({ rows: [] }));
  return {
    ...row,
    item_name: indent?.item_name || '',
    indent_no: indent?.indent_no || '',
    bid_no: bidRes.rows[0]?.bid_no || '',
    dept_name: indent?.dept_name || '',
    emd_amount: row.emd_amount ?? estEmd,
    expertMembers
  };
}

async function fetchNoteSheet(indent_id) {
  const res = await db.query(`
    SELECT n.*, d.name as dept_name, d.code as dept_code FROM note_sheets n
    JOIN departments d ON n.dept_id = d.id
    WHERE n.indent_id = $1 ORDER BY n.id DESC LIMIT 1`, [indent_id]);
  return res.rows[0];
}

async function fetchFinancialInstrument(id) {
  const res = await db.query('SELECT * FROM financial_instruments WHERE id = $1', [id]);
  const fi = res.rows[0];
  if (!fi) return null;
  const bidRes = await db.query(`
    SELECT b.*, i.item_name
    FROM bids b
    LEFT JOIN indents i ON b.indent_id = i.id
    WHERE b.bid_no = $1`, [fi.bid_order_no]).catch(() => ({ rows: [] }));
  fi.item_name = fi.item_service_name || bidRes.rows[0]?.item_name || '';
  return fi;
}

async function fetchBidWithScrutiny(bid_id) {
  const bidRes = await db.query(`
    SELECT b.*, i.item_name, i.total_cost as est_cost, d.name as dept_name
    FROM bids b LEFT JOIN indents i ON b.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    WHERE b.id = $1`, [bid_id]);
  const bid = bidRes.rows[0];
  if (!bid) return null;
  const scrRes = await db.query('SELECT * FROM scrutiny_details WHERE bid_id = $1 ORDER BY id ASC', [bid_id]);
  bid.bidders = scrRes.rows;
  return bid;
}

async function fetchMeeting(meeting_id) {
  const res = await db.query(`
    SELECT m.*, i.item_name, i.total_cost as est_cost, i.budget_head, i.quantity as indent_qty, d.name as dept_name,
           b.bid_no, b.bid_publish_date, b.bid_end_date, b.bid_opening_date, b.scrutiny_params
    FROM committee_meetings m
    LEFT JOIN indents i ON m.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE m.id = $1`, [meeting_id]);
  const meeting = res.rows[0];
  if (!meeting) return null;

  // Fetch attendees
  if (meeting.attendee_ids && meeting.attendee_ids.length > 0) {
    const attRes = await db.query(
      `SELECT u.*, d.name as dept_name FROM users u LEFT JOIN departments d ON u.dept_id = d.id WHERE u.id = ANY($1)`,
      [meeting.attendee_ids]
    );
    meeting.attendees = attRes.rows;
  } else {
    meeting.attendees = [];
  }

  // Fetch bidders if bid_id is associated
  if (meeting.bid_id) {
    const scrRes = await db.query('SELECT * FROM scrutiny_details WHERE bid_id = $1 ORDER BY id ASC', [meeting.bid_id]);
    meeting.bidders = scrRes.rows;
    meeting.total_bidders = scrRes.rows.length;
    meeting.qualified_bidders = scrRes.rows.filter(b => b.final_tech_status === 'Qualified').length;
    meeting.disqualified_bidders = scrRes.rows.filter(b => b.final_tech_status === 'Disqualified').length;
    
    // Auto-resolve L1 bidder address
    const l1Bidder = scrRes.rows.find(b => b.bidder_name && meeting.l1_vendor && b.bidder_name.toLowerCase().includes(meeting.l1_vendor.toLowerCase().replace(/^m\/s\s*/i, '')));
    if (l1Bidder && l1Bidder.bidder_address) {
      meeting.vendor_address = l1Bidder.bidder_address;
    }
  } else {
    meeting.bidders = [];
  }

  // Check purchase_orders for additional vendor metadata
  try {
    const poRes = await db.query('SELECT * FROM purchase_orders WHERE meeting_id = $1 OR indent_id = $2 LIMIT 1', [meeting_id, meeting.indent_id]);
    if (poRes.rows[0]?.supplier_address && !meeting.vendor_address) {
      meeting.vendor_address = poRes.rows[0].supplier_address;
    }
  } catch (_) {}

  return meeting;
}

function mergeNonEmpty(base = {}, extra = {}) {
  const merged = { ...(base || {}) };
  for (const [k, v] of Object.entries(extra || {})) {
    if (v !== '' && v !== null && v !== undefined) {
      merged[k] = v;
    }
  }
  return merged;
}

async function fetchOrder(order_id) {
  const res = await db.query(`
    SELECT po.*, i.item_name, i.quantity, i.quantity as indent_qty, i.unit_cost as unit_price, i.total_cost,
           d.name as dept_name, b.bid_no as gem_bid_no, b.bid_publish_date as gem_bid_date, m.meeting_ref
    FROM purchase_orders po
    LEFT JOIN indents i ON po.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN committee_meetings m ON po.meeting_id = m.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE po.id = $1`, [order_id]);
  return res.rows[0];
}

async function fetchInspection(id) {
  if (!id || id === '0' || id === 'undefined' || id === 'null') return null;
  const baseSelect = `
    SELECT ins.*, po.order_no, po.order_date, po.total_value,
           po.supplier_name, po.supplier_address,
           i.item_name, i.quantity, i.quantity as indent_qty, i.unit_cost as unit_price, d.name as dept_name,
           b.bid_no as gem_bid_no, b.bid_publish_date as gem_bid_date
  `;
  // Try by inspection id
  let res = await db.query(`
    ${baseSelect}
    FROM inspections ins
    JOIN purchase_orders po ON ins.order_id = po.id
    LEFT JOIN indents i ON po.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN committee_meetings m ON po.meeting_id = m.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE ins.id = $1`, [id]).catch(() => ({ rows: [] }));
  if (res.rows.length > 0) return res.rows[0];

  // Try by order_id
  res = await db.query(`
    ${baseSelect}
    FROM inspections ins
    JOIN purchase_orders po ON ins.order_id = po.id
    LEFT JOIN indents i ON po.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN committee_meetings m ON po.meeting_id = m.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE ins.order_id = $1
    ORDER BY ins.id DESC LIMIT 1`, [id]).catch(() => ({ rows: [] }));
  if (res.rows.length > 0) return res.rows[0];

  // Try by voucher_id
  res = await db.query(`
    ${baseSelect}
    FROM payment_vouchers v
    JOIN inspections ins ON v.inspection_id = ins.id
    JOIN purchase_orders po ON ins.order_id = po.id
    LEFT JOIN indents i ON po.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN committee_meetings m ON po.meeting_id = m.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE v.id = $1`, [id]).catch(() => ({ rows: [] }));
  if (res.rows.length > 0) return res.rows[0];

  return null;
}

async function fetchVoucher(voucher_id) {
  const res = await db.query(`
    SELECT v.*, ins.invoice_no_date, ins.receipt_date, ins.inspection_date,
           ins.serial_numbers, ins.specs_verified, ins.accessories_ok, ins.working_status,
           po.order_no, po.order_date, po.supplier_name, po.supplier_address, po.total_value,
           i.item_name, i.quantity, i.quantity as indent_qty, i.unit_cost as unit_price, d.name as dept_name,
           b.bid_no as gem_bid_no, b.bid_publish_date as gem_bid_date
    FROM payment_vouchers v
    JOIN inspections ins ON v.inspection_id = ins.id
    JOIN purchase_orders po ON ins.order_id = po.id
    LEFT JOIN indents i ON po.indent_id = i.id
    LEFT JOIN departments d ON i.dept_id = d.id
    LEFT JOIN committee_meetings m ON po.meeting_id = m.id
    LEFT JOIN bids b ON m.bid_id = b.id
    WHERE v.id = $1`, [voucher_id]);
  return res.rows[0];
}

async function fetchRepair(repair_id) {
  const res = await db.query(`
    SELECT r.*, d.name as dept_name FROM repair_requests r
    JOIN departments d ON r.dept_id = d.id
    WHERE r.id = $1`, [repair_id]);
  return res.rows[0];
}

async function fetchCommitteesForOrder(committee_type) {
  const res = await db.query(`
    SELECT c.*, d.name as dept_name FROM committees c
    LEFT JOIN departments d ON c.dept_id = d.id
    WHERE c.committee_type = $1 AND c.is_active = TRUE
    ORDER BY c.id DESC LIMIT 1`, [committee_type]);
  const comm = res.rows[0];
  if (!comm || !comm.member_ids?.length) return comm;
  const membRes = await db.query(
    `SELECT u.*, d.name as dept_name FROM users u LEFT JOIN departments d ON u.dept_id = d.id WHERE u.id = ANY($1)`,
    [comm.member_ids]
  );
  comm.members = membRes.rows;
  return comm;
}

// ─── Main Dispatcher ───────────────────────────────────────────────────────────

class DocumentGenerator {
  /**
   * @param {string} docId  - e.g. 'DOC-12'
   * @param {string} entityId - Primary key of the entity (indent_id, meeting_id, etc.)
   * @param {Object} extra  - Optional extra params passed via query string
   */
  static async generateDocument(docId, entityId, extra = {}) {
    const id = entityId;

    switch (docId) {

      // ── Phase 2: CTE Statements ─────────────────────────────────────────
      case 'DOC-01': {
        const items = await fetchCTEData(extra.fin_year, 'Non-IT Equipment');
        if (extra.format === 'xlsx') {
          return DOCCTEStatements.generateExcel('DOC-01', { fin_year: extra.fin_year, items });
        }
        return DOCCTEStatements.generate('DOC-01', { fin_year: extra.fin_year, items });
      }
      case 'DOC-02': {
        const items = await fetchCTEData(extra.fin_year, 'IT Equipment');
        if (extra.format === 'xlsx') {
          return DOCCTEStatements.generateExcel('DOC-02', { fin_year: extra.fin_year, items });
        }
        return DOCCTEStatements.generate('DOC-02', { fin_year: extra.fin_year, items });
      }
      case 'DOC-03': {
        const items = await fetchCTEData(extra.fin_year, 'Furniture');
        if (extra.format === 'xlsx') {
          return DOCCTEStatements.generateExcel('DOC-03', { fin_year: extra.fin_year, items });
        }
        return DOCCTEStatements.generate('DOC-03', { fin_year: extra.fin_year, items });
      }
      case 'DOC-04': {
        const items = await fetchCTEData(extra.fin_year, 'Books');
        if (extra.format === 'xlsx') {
          return DOCCTEStatements.generateExcel('DOC-04', { fin_year: extra.fin_year, items });
        }
        return DOCCTEStatements.generate('DOC-04', { fin_year: extra.fin_year, items });
      }
      case 'DOC-05': {
        const items = await fetchCTEData(extra.fin_year, 'Maintenance');
        if (extra.format === 'xlsx') {
          return DOCCTEStatements.generateExcel('DOC-05', { fin_year: extra.fin_year, items });
        }
        return DOCCTEStatements.generate('DOC-05', { fin_year: extra.fin_year, items });
      }
      case 'DOC-06': {
        const items = await fetchCTEData(extra.fin_year, 'IT Equipment');
        if (extra.format === 'xlsx') {
          return DOCITSummary.generateExcel({ fin_year: extra.fin_year, items });
        }
        return DOCITSummary.generate({ fin_year: extra.fin_year, items });
      }
      case 'DOC-07': {
        const items = await fetchCTEData(extra.fin_year, null);
        if (extra.format === 'xlsx') {
          return DOCCTESummary.generateExcel({ fin_year: extra.fin_year, items });
        }
        return DOCCTESummary.generate({ fin_year: extra.fin_year, items });
      }

      // ── Phase 1: Committee Orders ───────────────────────────────────────
      case 'DOC-08': {
        const deptRes = await db.query(`SELECT d.*, u.name as rep1_name, u.designation as rep1_desig FROM departments d LEFT JOIN users u ON u.dept_id = d.id AND u.role = 'DeptRep' WHERE d.is_active = TRUE ORDER BY d.name`);
        return DOCCommitteeOrders.generateDeptRepsOrder({ fin_year: extra.fin_year, reps: deptRes.rows });
      }
      case 'DOC-09': {
        const comm = await fetchCommitteesForOrder('DisciplineExpert');
        let committees = comm ? [comm] : [];
        if (committees.length === 0) {
          const expertMembers = await fetchExpertCommitteeMembers();
          committees = [{ committee_name: 'Discipline-wise Expert Committee', members: expertMembers }];
        }
        return DOCCommitteeOrders.generateExpertCommitteeOrder({ fin_year: extra.fin_year, committees });
      }
      case 'DOC-10': {
        const commType = extra.committee_type || 'DLPC';
        const comm = await fetchCommitteesForOrder(commType);
        let members = comm?.members || [];
        if (members.length === 0) {
          const isDPC = commType.toUpperCase().includes('DPC');
          const roles = isDPC ? ['Principal', 'DPCMember', 'StoreOfficer'] : ['Principal', 'DLPCMember', 'StoreOfficer'];
          const fallbackRes = await db.query(
            `SELECT u.name, u.designation, d.name as dept_name
             FROM users u
             LEFT JOIN departments d ON u.dept_id = d.id
             WHERE u.role = ANY($1) AND u.is_active = TRUE
             ORDER BY CASE u.role WHEN 'Principal' THEN 1 WHEN 'DLPCMember' THEN 2 WHEN 'DPCMember' THEN 2 WHEN 'StoreOfficer' THEN 3 ELSE 4 END, u.id ASC`,
            [roles]
          );
          members = fallbackRes.rows;
        }
        return DOCCommitteeOrders.generateSpecialCommitteeOrder({
          fin_year: extra.fin_year,
          committee_name: comm?.committee_name || (extra.committee_type || 'Local Purchase Committee (DLPC)'),
          members
        });
      }
      case 'DOC-11': {
        return DOCCommitteeOrders.generateChangeNote(extra);
      }

      // ── Phase 3: Indent & Pre-Bid ───────────────────────────────────────
      case 'DOC-12': {
        const indent = await fetchIndent(id);
        return doc12Indent.generate(indent || id);
      }
      case 'DOC-13': {
        const indent = await fetchIndent(id);
        return DOCIndentNonGovt.generate(indent || {});
      }
      case 'DOC-14': {
        const spec = await fetchSpecsWithConsignees(id);
        return DOCSpecificationSheet.generate(spec || {});
      }
      case 'DOC-15': {
        const atc = await fetchATC(id);
        return DOCATC.generate(atc || {});
      }
      case 'DOC-16': {
        return DOCGeMGuidelines.generate({});
      }
      case 'DOC-17': {
        const note = id && id !== '0' ? await fetchNoteSheet(id) : null;
        if (note) {
          return generateGujaratiNoteSheetDocx(mergeNonEmpty(note, extra));
        }
        const indent = id && id !== '0' ? await fetchIndent(id) : null;
        if (indent || Object.keys(extra).length > 1) {
          const base = indent ? {
            note_no: `NOTE/${new Date().getFullYear()}/${indent.id}`,
            dept_name: indent.dept_name,
            dept_code: indent.dept_code,
            budget_head: indent.budget_head,
            item_name: indent.item_name,
            item_name_guj: indent.item_name,
            qty_str: `${String(indent.quantity || 1).padStart(2, '0')} નંગ`,
            total_amount: indent.total_cost,
            amount_words_guj: `રૂ. ${Number(indent.total_cost || 0).toLocaleString('en-IN')} પૂરા`,
            procurement_mode: indent.gem_details || 'GeM Bid',
            created_at: indent.indent_date
          } : {};
          return generateGujaratiNoteSheetDocx(mergeNonEmpty(base, extra));
        }
        return doc17NoteSheet.generate(id);
      }
      case 'DOC-18': {
        const note = await fetchNoteSheet(id);
        if (note) return DOCNoteOtherItems.generate(note);
        const indent = await fetchIndent(id);
        return DOCNoteOtherItems.generate(indent || {});
      }
      case 'DOC-19': {
        const indent = await fetchIndent(id);
        return DOCChecklistA.generate(indent || {});
      }
      case 'DOC-20': {
        const indent = await fetchIndent(id);
        return DOCChecklistC.generate(indent || {});
      }

      // ── Phase 4: EMD & Security Deposit ────────────────────────────────
      case 'DOC-21': {
        const fi = await fetchFinancialInstrument(id);
        return DOCEMDRefund.generate(fi || {});
      }
      case 'DOC-22': {
        const fi = await fetchFinancialInstrument(id);
        return DOCSecurityDepositNote.generate(fi || {});
      }

      // ── Phase 5: Scrutiny & Committee ──────────────────────────────────
      case 'DOC-23': {
        const bid = await fetchBidWithScrutiny(id);
        return DOCScrutinyReport.generate(bid || {});
      }
      case 'DOC-24': {
        const bid = await fetchBidWithScrutiny(id);
        return DOCDisqualificationSheet.generate(bid || {});
      }
      case 'DOC-25': {
        const meeting = await fetchMeeting(id);
        return DOCDLPCAgenda.generate(meeting || {});
      }
      case 'DOC-25A': {
        const meeting = await fetchMeeting(id);
        return DOCGeMDLPCAgenda.generate(meeting || {});
      }
      case 'DOC-26': {
        const meeting = await fetchMeeting(id);
        return DOCRateReasonability.generate({ ...meeting, committee_type: meeting?.committee_type || 'DLPC', ...extra });
      }
      case 'DOC-27': {
        const meeting = await fetchMeeting(id);
        return DOCDLPCMOM.generate(meeting || {});
      }
      case 'DOC-28': {
        const meeting = await fetchMeeting(id);
        return DOCChecklistB.generate(meeting || {});
      }
      case 'DOC-29': {
        const meeting = await fetchMeeting(id);
        return DOCDirectPurchaseNote.generate(meeting || {});
      }

      // ── Phase 5: DPC ───────────────────────────────────────────────────
      case 'DOC-30': {
        const meeting = await fetchMeeting(id);
        return DOCDPCIndex.generate(meeting || {});
      }
      case 'DOC-31': {
        const meeting = await fetchMeeting(id);
        return DOCDPCForwardingLetter.generate(meeting || {});
      }
      case 'DOC-32': {
        const meeting = await fetchMeeting(id);
        return DOCDPCAgenda.generate(meeting || {});
      }
      case 'DOC-33': {
        const meeting = await fetchMeeting(id);
        return DOCInstituteBIDCertificate.generate({ ...meeting, ...extra });
      }
      case 'DOC-34': {
        const meeting = await fetchMeeting(id);
        const orderRes = await db.query('SELECT * FROM purchase_orders WHERE meeting_id = $1 LIMIT 1', [id]);
        const order = orderRes.rows[0] || {};
        let fiRows = [];
        if (meeting?.bid_no) {
          const fiRes = await db.query('SELECT * FROM financial_instruments WHERE bid_order_no = $1 ORDER BY id ASC', [meeting.bid_no]);
          fiRows = fiRes.rows;
        }
        const l1Norm = (meeting?.l1_vendor || '').toLowerCase().replace(/^m\/s\s*/i, '');
        const l1Fi = fiRows.find(f => l1Norm && (f.vendor_name || '').toLowerCase().includes(l1Norm)) || fiRows[0];
        const emdDetails = l1Fi
          ? `${l1Fi.instrument_type || 'EMD'} No. ${l1Fi.dd_number || '-'}\nRs. ${Number(l1Fi.amount || 0).toLocaleString('en-IN')}/-\n${l1Fi.bank_name || ''} (${l1Fi.vendor_name || ''})`
          : '';
        const payload = {
          ...meeting,
          vendor_address: order.supplier_address,
          emd_bidders_count: fiRows.length ? String(fiRows.length) : meeting?.emd_bidders_count,
          emd_details: emdDetails,
          ...extra
        };
        if (extra.format === 'xlsx') {
          return DOCL1InfoSheet.generateExcel(payload);
        }
        return DOCL1InfoSheet.generate(payload);
      }
      // ── Phase 6: Delivery, Inspection, Payment ─────────────────────────
      case 'DOC-36': {
        const order = await fetchOrder(id);
        const data = mergeNonEmpty(order || {}, extra);
        const qty = data.qty || data.indent_qty || data.quantity || 1;
        const total = data.total_value || data.total_cost || 0;
        const unit = data.unit_price || (qty > 0 ? (total / qty) : total);
        data.qty = qty;
        data.total_price = data.total_price || total;
        data.unit_price = data.unit_price || unit;
        return DOCReceiptNote.generate(data);
      }
      case 'DOC-37': {
        let insp = null;
        if (id) {
          insp = await fetchInspection(id);
          if (!insp) {
            const ord = await fetchOrder(id);
            insp = ord || {};
          }
        }
        return DOCInspectionReport.generate(mergeNonEmpty(insp || {}, extra));
      }
      case 'DOC-38': {
        let vData = await fetchVoucher(id);
        if (!vData) {
          const ord = await fetchOrder(id);
          if (ord) vData = ord;
          else {
            const insp = await fetchInspection(id);
            if (insp) vData = insp;
          }
        }
        return DOCPassForPayment.generate(mergeNonEmpty(vData || {}, extra));
      }
      case 'DOC-39': {
        let vData = await fetchVoucher(id);
        if (!vData) {
          const ord = await fetchOrder(id);
          if (ord) vData = ord;
          else {
            const insp = await fetchInspection(id);
            if (insp) vData = insp;
          }
        }
        return DOCChecklistDE.generate(mergeNonEmpty(vData || {}, extra));
      }
      case 'DOC-40': {
        const fin_year = extra.fin_year;
        const [indRes, poRes, payRes] = await Promise.all([
          db.query(`SELECT i.*, d.name as dept_name FROM indents i JOIN departments d ON i.dept_id = d.id ORDER BY d.name, i.updated_at DESC`),
          db.query(`SELECT po.indent_id, po.total_value, po.order_no FROM purchase_orders po`),
          db.query(`SELECT ins.order_id, po.indent_id, pv.net_payable as net_amount, pv.gross_amount FROM payment_vouchers pv JOIN inspections ins ON pv.inspection_id = ins.id JOIN purchase_orders po ON ins.order_id = po.id`)
        ]);
        return DOCProcurementStatus.generate({ fin_year, indents: indRes.rows, orders: poRes.rows, vouchers: payRes.rows });
      }

      // ── Phase 7: Non-GeM & Repairs ─────────────────────────────────────
      case 'DOC-41': {
        const indent = id && id !== '0' ? await fetchIndent(id) : null;
        return DOCInquiryLetter.generate(mergeNonEmpty(indent || {}, extra));
      }
      case 'DOC-42': {
        return DOCComparativeStatement.generate({ ...extra });
      }
      case 'DOC-43': {
        const order = id && id !== '0' ? await fetchOrder(id) : null;
        return DOCPurchaseOrderNonGeM.generate(mergeNonEmpty(order || {}, extra));
      }
      case 'DOC-44': {
        const dept_id = extra.dept_id;
        const repRes = await db.query(`
          SELECT r.*, d.name as dept_name FROM repair_requests r
          JOIN departments d ON r.dept_id = d.id
          ${dept_id ? 'WHERE r.dept_id = $1' : ''} ORDER BY r.id DESC`,
          dept_id ? [dept_id] : []);
        return DOCRepairableEquipment.generate({ repairs: repRes.rows, dept_name: extra.dept_name, fin_year: extra.fin_year });
      }
      case 'DOC-45': {
        const repair = id && id !== '0' ? await fetchRepair(id) : null;
        return DOCRepairApprovalNote.generate(mergeNonEmpty(repair || {}, extra));
      }
      case 'DOC-46': {
        const repair = id && id !== '0' ? await fetchRepair(id) : null;
        return DOCWorkOrder.generate(mergeNonEmpty(repair || {}, extra));
      }
      case 'DOC-47': {
        const repair = id && id !== '0' ? await fetchRepair(id) : null;
        return DOCPassForPaymentRepair.generate(mergeNonEmpty(repair || {}, extra));
      }

      default:
        throw new Error(`Generator for document ID "${docId}" is not implemented.`);
    }
  }
}

module.exports = DocumentGenerator;
