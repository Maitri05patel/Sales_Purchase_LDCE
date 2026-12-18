const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authorize } = require('../middleware/auth');

// Get committee meetings
router.get('/meetings', authorize('StoreOfficer', 'Principal', 'DLPCMember', 'AccountsOfficer', 'HOD'), async (req, res) => {
  try {
    const result = await db.query(`
      SELECT m.*, i.item_name, i.fund_type, d.name as dept_name 
      FROM committee_meetings m
      LEFT JOIN indents i ON m.indent_id = i.id
      LEFT JOIN departments d ON i.dept_id = d.id
      ORDER BY m.id DESC
    `);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create DLPC / DPC Sanction (FORM-09)
router.post('/meetings', authorize('StoreOfficer', 'DLPCMember', 'Principal'), async (req, res) => {
  const {
    committee_type, meeting_ref, meeting_date, indent_id, bid_id,
    l1_vendor, l1_amount, rate_reasonability, recommendation, attendee_ids, chk_b_verified, agenda_data
  } = req.body;

  if (!committee_type || !meeting_ref || !l1_vendor || !l1_amount) {
    return res.status(400).json({ success: false, error: 'Missing mandatory committee sanction fields' });
  }

  // Prevent past dates for newly scheduled meetings
  const todayStr = new Date().toISOString().split('T')[0];
  if (meeting_date && meeting_date.substring(0, 10) < todayStr) {
    return res.status(400).json({ success: false, error: 'Meeting date cannot be scheduled in the past. Please select today or a future date.' });
  }

  try {
    const result = await db.executeTransaction(async (client) => {
      const resMeet = await client.query(
        `INSERT INTO committee_meetings 
        (committee_type, meeting_ref, meeting_date, indent_id, bid_id, l1_vendor, l1_amount, rate_reasonability, recommendation, attendee_ids, chk_b_verified, agenda_data, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Sanctioned')
        RETURNING *`,
        [
          committee_type, meeting_ref, meeting_date || new Date(), indent_id || null, bid_id || null,
          l1_vendor, l1_amount, rate_reasonability || '', recommendation || '', attendee_ids || [], chk_b_verified ?? true,
          agenda_data ? JSON.stringify(agenda_data) : null
        ]
      );

      // Auto-generate Purchase Order record
      const poNo = `PO/${new Date().getFullYear()}/${resMeet.rows[0].id}`;
      await client.query(
        `INSERT INTO purchase_orders (order_no, indent_id, meeting_id, supplier_name, supplier_address, total_value, order_date)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE)`,
        [poNo, indent_id || null, resMeet.rows[0].id, l1_vendor, 'Vendor Address', l1_amount]
      );

      if (indent_id) {
        await client.query("UPDATE indents SET status = 'Sanctioned' WHERE id = $1", [indent_id]);
      }

      return resMeet.rows[0];
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Agenda Data for a Committee Meeting
router.put('/meetings/:id/agenda', async (req, res) => {
  const { agenda_data } = req.body;
  try {
    const result = await db.query(
      `UPDATE committee_meetings SET agenda_data = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *`,
      [JSON.stringify(agenda_data || {}), req.params.id]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
