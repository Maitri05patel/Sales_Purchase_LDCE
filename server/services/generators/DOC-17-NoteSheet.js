const db = require('../../config/db');
const { generateGujaratiNoteSheetDocx } = require('../docxGenerator');

class DOC17NoteSheet {
  /**
   * Generates DOC-17 Note Sheet dynamically from DB note_sheets or indents table
   */
  static async generate(entityOrId) {
    if (entityOrId && typeof entityOrId === 'object') {
      return generateGujaratiNoteSheetDocx(entityOrId);
    }

    const id = entityOrId;
    if (!id || id === '0') {
      throw new Error('Indent or Note Sheet ID is required');
    }

    // Try saved note sheet first
    const noteRes = await db.query(
      `SELECT n.*, d.name as dept_name, d.code as dept_code
       FROM note_sheets n
       JOIN departments d ON n.dept_id = d.id
       WHERE n.indent_id = $1 OR n.id = $1
       ORDER BY n.id DESC LIMIT 1`,
      [id]
    );
    if (noteRes.rows.length > 0) {
      return generateGujaratiNoteSheetDocx(noteRes.rows[0]);
    }

    // Fall back to the indent itself
    const indRes = await db.query(
      `SELECT i.*, d.name as dept_name, d.code as dept_code
       FROM indents i
       JOIN departments d ON i.dept_id = d.id
       WHERE i.id = $1`,
      [id]
    );
    if (indRes.rows.length === 0) {
      throw new Error('Indent / Note Sheet not found');
    }

    const ind = indRes.rows[0];
    return generateGujaratiNoteSheetDocx({
      note_no: `NOTE/${new Date().getFullYear()}/${ind.id}`,
      dept_name: ind.dept_name,
      dept_code: ind.dept_code,
      budget_head: ind.budget_head,
      item_name: ind.item_name,
      item_name_guj: ind.item_name,
      qty_str: `${ind.quantity} નંગ`,
      total_amount: ind.total_cost,
      amount_words_guj: `રૂ. ${Number(ind.total_cost || 0).toLocaleString('en-IN')}`,
      procurement_mode: ind.gem_details || 'GeM Bid',
      created_at: ind.indent_date
    });
  }
}

module.exports = DOC17NoteSheet;
