const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../config/db');
const { authorize } = require('../middleware/auth');
const { generateGujaratiNoteSheetDocx } = require('../services/docxGenerator');

// Setup upload directory for specification reports
const uploadDir = path.join(__dirname, '../uploads/specifications');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `spec_${Date.now()}_${cleanBase}${ext}`);
  }
});

const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.xls', '.xlsx'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
];

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext) && !ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new Error('Invalid file type. Only PDF, DOC, DOCX, XLS, XLSX, PNG, and JPG files are allowed.'));
    }
    cb(null, true);
  }
});

// Middleware with friendly error handling
function uploadSpecMiddleware(req, res, next) {
  upload.single('specification_file')(req, res, function (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, error: 'File size exceeds maximum allowed limit of 10MB.' });
      }
      return res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
}

// Get all indents
router.get('/', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT i.*, d.name as dept_name, d.code as dept_code, u.name as indenter_name
      FROM indents i
      JOIN departments d ON i.dept_id = d.id
      LEFT JOIN users u ON i.indenter_user_id = u.id
      ORDER BY i.id DESC
    `);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create new Purchase Indent (FORM-03) with ACID Transaction + optional file upload + Date Validation
router.post('/', authorize('HOD', 'DeptRep', 'StoreOfficer', 'ExpertMember', 'Principal'), uploadSpecMiddleware, async (req, res) => {
  const {
    fund_type, budget_head, dept_id, indenter_user_id,
    item_name, item_description, quantity, unit_cost, gem_details, indent_date
  } = req.body;

  const cleanupUploadedFile = () => {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
    }
  };

  if (!fund_type || !budget_head || !dept_id || !item_name || !quantity || !unit_cost) {
    cleanupUploadedFile();
    return res.status(400).json({ success: false, error: 'Missing mandatory fields' });
  }

  // Date validation: prevent past dates for new indents
  const todayStr = new Date().toISOString().split('T')[0];
  const chosenDate = indent_date ? indent_date.substring(0, 10) : todayStr;
  if (chosenDate < todayStr) {
    cleanupUploadedFile();
    return res.status(400).json({ success: false, error: 'Indent date cannot be set in the past. Please select today or a future date.' });
  }

  const total_cost = parseFloat(quantity) * parseFloat(unit_cost);
  const indent_no = `IND/${new Date().getFullYear()}/${dept_id}/${Date.now().toString().slice(-4)}`;

  const specFilePath = req.file ? req.file.path : null;
  const specFileName = req.file ? req.file.originalname : null;
  const specFileSize = req.file ? req.file.size : null;
  const specFileMime = req.file ? req.file.mimetype : null;
  const specFileUploadedAt = req.file ? new Date() : null;

  try {
    const result = await db.executeTransaction(async (client) => {
      const resIndent = await client.query(
        `INSERT INTO indents 
        (indent_no, fund_type, budget_head, dept_id, indenter_user_id, indent_date, item_name, item_description, quantity, unit_cost, total_cost, gem_details, status,
         spec_file_path, spec_file_name, spec_file_size, spec_file_mimetype, spec_file_uploaded_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Initiated', $13, $14, $15, $16, $17)
        RETURNING *`,
        [
          indent_no, fund_type, budget_head, dept_id, indenter_user_id || req.user?.id || null, chosenDate,
          item_name, item_description, quantity, unit_cost, total_cost, gem_details || '',
          specFilePath, specFileName, specFileSize, specFileMime, specFileUploadedAt
        ]
      );
      return resIndent.rows[0];
    });

    res.json({ success: true, data: result });
  } catch (err) {
    cleanupUploadedFile();
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get full details of an Indent (Specs, ATC, Note Sheets)
router.get('/:id/full', async (req, res) => {
  const indentId = req.params.id;
  try {
    const indent = await db.query(
      `SELECT i.*, d.name as dept_name, d.code as dept_code FROM indents i JOIN departments d ON i.dept_id = d.id WHERE i.id = $1`,
      [indentId]
    );
    if (indent.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Indent not found' });
    }

    const specs = await db.query(`SELECT * FROM specifications WHERE indent_id = $1`, [indentId]);
    const atc = await db.query(`SELECT * FROM atc_terms WHERE indent_id = $1`, [indentId]);
    const noteSheet = await db.query(`SELECT * FROM note_sheets WHERE indent_id = $1 ORDER BY id DESC LIMIT 1`, [indentId]);

    res.json({
      success: true,
      data: {
        indent: indent.rows[0],
        specs: specs.rows[0] || null,
        atc: atc.rows[0] || null,
        noteSheet: noteSheet.rows[0] || null
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create/Update Specifications (FORM-04)
router.post('/:id/specs', authorize('ExpertMember', 'StoreOfficer', 'HOD'), async (req, res) => {
  const indentId = req.params.id;
  const { detailed_specs, spec_notes, expert_signatures, consignees } = req.body;

  try {
    const result = await db.executeTransaction(async (client) => {
      // Get item name from indent
      const indRes = await client.query('SELECT item_name FROM indents WHERE id = $1', [indentId]);
      if (indRes.rows.length === 0) throw new Error('Indent not found');
      const itemName = indRes.rows[0].item_name;

      const specRes = await client.query(
        `INSERT INTO specifications (indent_id, item_name, detailed_specs, notes, expert_signatures)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (indent_id) DO UPDATE SET
           detailed_specs = EXCLUDED.detailed_specs,
           notes = EXCLUDED.notes,
           expert_signatures = EXCLUDED.expert_signatures,
           updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [indentId, itemName, detailed_specs, spec_notes || '', expert_signatures || []]
      );

      // Save Consignees if provided
      if (consignees && Array.isArray(consignees)) {
        await client.query('DELETE FROM consignee_allocations WHERE spec_id = $1', [specRes.rows[0].id]);
        for (const c of consignees) {
          if (c.dept_id && c.quantity) {
            await client.query(
              'INSERT INTO consignee_allocations (spec_id, dept_id, quantity) VALUES ($1, $2, $3)',
              [specRes.rows[0].id, c.dept_id, c.quantity]
            );
          }
        }
      }

      await client.query("UPDATE indents SET status = 'Specs_Defined' WHERE id = $1", [indentId]);
      return specRes.rows[0];
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create/Update ATC Terms (FORM-05)
router.post('/:id/atc', authorize('ExpertMember', 'StoreOfficer', 'HOD'), async (req, res) => {
  const indentId = req.params.id;
  const {
    delivery_location, installation_scope, service_interval,
    response_time, max_downtime, warranty_period, local_office_clause,
    epbg_percentage, emd_amount
  } = req.body;

  try {
    const result = await db.query(
      `INSERT INTO atc_terms 
      (indent_id, delivery_location, installation_scope, service_interval, response_time, max_downtime, warranty_period, local_office_clause, epbg_percentage, emd_amount)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (indent_id) DO UPDATE SET
        delivery_location = EXCLUDED.delivery_location,
        installation_scope = EXCLUDED.installation_scope,
        service_interval = EXCLUDED.service_interval,
        response_time = EXCLUDED.response_time,
        max_downtime = EXCLUDED.max_downtime,
        warranty_period = EXCLUDED.warranty_period,
        local_office_clause = EXCLUDED.local_office_clause,
        epbg_percentage = EXCLUDED.epbg_percentage,
        emd_amount = EXCLUDED.emd_amount
      RETURNING *`,
      [
        indentId, delivery_location, installation_scope, service_interval,
        response_time, max_downtime, warranty_period, local_office_clause,
        epbg_percentage || 5.00, emd_amount || 0.00
      ]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create/Update Gujarati Note Sheet (FORM-06)
router.post('/:id/note-sheet', authorize('StoreOfficer', 'HOD', 'DeptRep', 'Principal'), async (req, res) => {
  const indentId = req.params.id;
  const {
    dept_id, scheme_year, item_name_guj, qty_str, total_amount,
    amount_words_guj, procurement_mode, budget_head, chk_a_verified, chk_c_verified, content_guj
  } = req.body;

  const note_no = `NOTE/${new Date().getFullYear()}/${indentId}/${Date.now().toString().slice(-4)}`;

  try {
    const result = await db.executeTransaction(async (client) => {
      const resNote = await client.query(
        `INSERT INTO note_sheets 
        (note_no, indent_id, dept_id, scheme_year, item_name_guj, qty_str, total_amount, amount_words_guj, procurement_mode, budget_head, chk_a_verified, chk_c_verified, content_guj, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'Pending Principal Sanction')
        RETURNING *`,
        [
          note_no, indentId, dept_id, scheme_year, item_name_guj, qty_str, total_amount,
          amount_words_guj, procurement_mode, budget_head, chk_a_verified ?? true, chk_c_verified ?? false, content_guj
        ]
      );

      await client.query("UPDATE indents SET status = 'Admin_Approved' WHERE id = $1", [indentId]);
      return resNote.rows[0];
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Export Editable Gujarati Note Sheet as Microsoft Word (.docx) Document!
router.get('/:id/docx-note', authorize('StoreOfficer', 'Principal', 'HOD', 'DeptRep'), async (req, res) => {
  const indentId = req.params.id;
  try {
    const noteRes = await db.query(
      `SELECT n.*, d.name as dept_name, d.code as dept_code 
       FROM note_sheets n 
       JOIN departments d ON n.dept_id = d.id 
       WHERE n.indent_id = $1 
       ORDER BY n.id DESC LIMIT 1`,
      [indentId]
    );

    if (noteRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Note sheet not found for this indent.' });
    }

    const docxBuffer = await generateGujaratiNoteSheetDocx(noteRes.rows[0]);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename=Gujarati_Note_Sheet_Indent_${indentId}.docx`);
    res.send(docxBuffer);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Upload Specification Report for an existing indent
router.post('/:id/spec-file', authorize('HOD', 'DeptRep', 'StoreOfficer', 'ExpertMember', 'Principal'), uploadSpecMiddleware, async (req, res) => {
  const indentId = req.params.id;
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No specification file provided for upload.' });
  }

  try {
    // Check if indent exists
    const indRes = await db.query('SELECT * FROM indents WHERE id = $1', [indentId]);
    if (indRes.rows.length === 0) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ success: false, error: 'Indent not found.' });
    }

    const oldFile = indRes.rows[0].spec_file_path;
    if (oldFile && fs.existsSync(oldFile) && oldFile !== req.file.path) {
      try { fs.unlinkSync(oldFile); } catch (e) { /* ignore */ }
    }

    const updated = await db.query(
      `UPDATE indents SET
         spec_file_path = $1,
         spec_file_name = $2,
         spec_file_size = $3,
         spec_file_mimetype = $4,
         spec_file_uploaded_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING *`,
      [req.file.path, req.file.originalname, req.file.size, req.file.mimetype, indentId]
    );

    res.json({
      success: true,
      message: 'Specification report uploaded successfully.',
      data: updated.rows[0]
    });
  } catch (err) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ success: false, error: err.message });
  }
});

// View Specification Report inline
router.get('/:id/spec-file/view', async (req, res) => {
  const indentId = req.params.id;
  try {
    const indRes = await db.query('SELECT spec_file_path, spec_file_name, spec_file_mimetype FROM indents WHERE id = $1', [indentId]);
    if (indRes.rows.length === 0 || !indRes.rows[0].spec_file_path) {
      return res.status(404).send('No specification report found for this indent.');
    }

    const file = indRes.rows[0];
    if (!fs.existsSync(file.spec_file_path)) {
      return res.status(404).send('Specification file could not be found on server disk.');
    }

    const mime = file.spec_file_mimetype || 'application/octet-stream';
    const filename = encodeURIComponent(file.spec_file_name || `spec_report_${indentId}.pdf`);

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `inline; filename="${file.spec_file_name}"; filename*=UTF-8''${filename}`);
    fs.createReadStream(file.spec_file_path).pipe(res);
  } catch (err) {
    res.status(500).send('Error viewing specification report: ' + err.message);
  }
});

// Download Specification Report as attachment
router.get('/:id/spec-file/download', async (req, res) => {
  const indentId = req.params.id;
  try {
    const indRes = await db.query('SELECT spec_file_path, spec_file_name, spec_file_mimetype FROM indents WHERE id = $1', [indentId]);
    if (indRes.rows.length === 0 || !indRes.rows[0].spec_file_path) {
      return res.status(404).json({ success: false, error: 'No specification report found for this indent.' });
    }

    const file = indRes.rows[0];
    if (!fs.existsSync(file.spec_file_path)) {
      return res.status(404).json({ success: false, error: 'Specification file could not be found on server disk.' });
    }

    const filename = file.spec_file_name || `Specification_Report_Indent_${indentId}`;
    res.download(file.spec_file_path, filename);
  } catch (err) {
    res.status(500).json({ success: false, error: 'Error downloading specification report: ' + err.message });
  }
});

// Delete Specification Report
router.delete('/:id/spec-file', authorize('HOD', 'DeptRep', 'StoreOfficer', 'ExpertMember', 'Principal'), async (req, res) => {
  const indentId = req.params.id;
  try {
    const indRes = await db.query('SELECT spec_file_path FROM indents WHERE id = $1', [indentId]);
    if (indRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Indent not found.' });
    }

    const filePath = indRes.rows[0].spec_file_path;
    if (filePath && fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
    }

    await db.query(`
      UPDATE indents SET
        spec_file_path = NULL,
        spec_file_name = NULL,
        spec_file_size = NULL,
        spec_file_mimetype = NULL,
        spec_file_uploaded_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [indentId]);

    res.json({ success: true, message: 'Specification report deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
