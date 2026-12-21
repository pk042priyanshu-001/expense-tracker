// Every query here includes `user_id = req.user.id`. That single condition is
// what stops one user from reading or changing another user's expenses.
const express = require("express");
const db = require("../db");
const { HttpError } = require("../errors");
const { requireAuth } = require("../middleware");
const { schemas, validate } = require("../validation");

const router = express.Router();

router.use(requireAuth);

const COLUMNS = "id, amount, category, description, expense_date, created_at";

router.get("/", async (req, res) => {
    const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM expenses
         WHERE user_id = $1
         ORDER BY expense_date DESC, id DESC`,
        [req.user.id]
    );

    res.json(rows);
});

router.post("/", async (req, res) => {
    const { amount, category, description, expense_date } = validate(schemas.expense, req.body);

    const { rows } = await db.query(
        `INSERT INTO expenses (user_id, amount, category, description, expense_date)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING ${COLUMNS}`,
        [req.user.id, amount, category, description, expense_date]
    );

    res.status(201).json(rows[0]);
});

router.put("/:id", async (req, res) => {
    const id = validate(schemas.id, req.params.id);
    const { amount, category, description, expense_date } = validate(schemas.expense, req.body);

    const { rows } = await db.query(
        `UPDATE expenses
         SET amount = $1, category = $2, description = $3, expense_date = $4
         WHERE id = $5 AND user_id = $6
         RETURNING ${COLUMNS}`,
        [amount, category, description, expense_date, id, req.user.id]
    );

    if (rows.length === 0) {
        throw new HttpError(404, "Expense not found");
    }

    res.json(rows[0]);
});

router.delete("/:id", async (req, res) => {
    const id = validate(schemas.id, req.params.id);

    const { rowCount } = await db.query("DELETE FROM expenses WHERE id = $1 AND user_id = $2", [
        id,
        req.user.id,
    ]);

    if (rowCount === 0) {
        throw new HttpError(404, "Expense not found");
    }

    res.status(204).end();
});

module.exports = router;
