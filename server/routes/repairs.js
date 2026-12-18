const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authorize } = require('../middleware/auth');

// Get repair requests
router.get('/requests', authorize('StoreOfficer', 'Principal', 'HOD'), async (req, res) => {
  try {
    const result = await db.query(`
      SELECT r.*, d.name as dept_name 
      FROM repair_requests r
      JOIN departments d ON r.dept_id = d.id
      ORDER BY r.id DESC
    `);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get distinct equipments associated with a department for Repair Register auto-fill
router.get('/equipments', authorize('StoreOfficer', 'Principal', 'HOD'), async (req, res) => {
  const deptId = req.query.dept_id ? parseInt(req.query.dept_id, 10) : null;
  if (!deptId) {
    return res.json({ success: true, data: [] });
  }
  try {
    const [repRes, indRes, cteRes] = await Promise.all([
      db.query(
        `SELECT equipment_name, purchase_date, original_cost, market_value, 'Repair Register' as source
         FROM repair_requests
         WHERE dept_id = $1
         ORDER BY id DESC`,
        [deptId]
      ),
      db.query(
        `SELECT i.item_name as equipment_name,
                COALESCE(ins.receipt_date, po.order_date, i.indent_date) as purchase_date,
                COALESCE(po.total_value, i.unit_cost, i.total_cost) as original_cost,
                NULL::numeric as market_value,
                'Purchase / Indent' as source
         FROM indents i
         LEFT JOIN purchase_orders po ON po.indent_id = i.id
         LEFT JOIN inspections ins ON ins.order_id = po.id
         WHERE i.dept_id = $1
         ORDER BY i.id DESC`,
        [deptId]
      ),
      db.query(
        `SELECT item_name as equipment_name,
                CASE WHEN procurement_year ~ '^[0-9]{4}' THEN (substring(procurement_year from '^[0-9]{4}') || '-06-01')::date ELSE NULL END as purchase_date,
                COALESCE(NULLIF(unit_rate, 0), total_cost) as original_cost,
                NULL::numeric as market_value,
                'CTE Register' as source
         FROM cte_demands
         WHERE dept_id = $1
         ORDER BY id DESC`,
        [deptId]
      )
    ]);

    const seen = new Map();
    for (const row of [...repRes.rows, ...indRes.rows, ...cteRes.rows]) {
      const name = (row.equipment_name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, {
          equipment_name: name,
          purchase_date: row.purchase_date ? new Date(row.purchase_date).toISOString().split('T')[0] : '',
          original_cost: row.original_cost !== null && row.original_cost !== undefined ? Number(row.original_cost) : '',
          market_value: row.market_value !== null && row.market_value !== undefined ? Number(row.market_value) : '',
          source: row.source
        });
      }
    }

    res.json({ success: true, data: Array.from(seen.values()) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create Repair Request (FORM-12) — matches all 10 columns of LDCE Repairable Equipment Register
router.post('/requests', authorize('StoreOfficer', 'HOD'), async (req, res) => {
  const {
    sr_no,
    dept_id, equipment_name, purchase_date, original_cost,
    breakdown_date, prev_repaired,
    last_repair_date, last_repair_amount, last_repair_info,
    market_value, est_repair_cost, fault_desc
  } = req.body;

  if (!dept_id || !equipment_name || !purchase_date || !original_cost || !breakdown_date || !est_repair_cost || !fault_desc) {
    return res.status(400).json({ success: false, error: 'Missing mandatory repair fields' });
  }

  const req_no = `REP/${new Date().getFullYear()}/${dept_id}/${Date.now().toString().slice(-4)}`;

  try {
    const result = await db.query(
      `INSERT INTO repair_requests 
      (req_no, sr_no, dept_id, equipment_name, purchase_date, original_cost, breakdown_date, 
       prev_repaired, last_repair_date, last_repair_amount, last_repair_info, market_value, est_repair_cost, fault_desc, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'Submitted for Approval') RETURNING *`,
      [
        req_no, sr_no || null, dept_id, equipment_name, purchase_date, original_cost, breakdown_date,
        prev_repaired ?? false,
        last_repair_date || null,
        last_repair_amount ? parseFloat(last_repair_amount) : null,
        last_repair_info || '',
        market_value || 0, est_repair_cost, fault_desc
      ]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
