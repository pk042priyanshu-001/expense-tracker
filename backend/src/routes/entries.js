// Create / read / update / delete routes for one kind of money entry
// (expenses or incomes). Both tables have the same shape, so they share this code.
//
// Every query includes `user_id = req.user.id`. That single condition is what
// stops one user from reading or changing another user's data.
const express = require("express");
const db = require("../db");
const { HttpError } = require("../errors");
const { requireAuth } = require("../middleware");
const { schemas, validate } = require("../validation");

// `table` and `dateColumn` come from our own code below, never from a request,
// so putting them into the SQL text is safe.
function createEntryRouter({ table, dateColumn, schema, notFound }) {
    const router = express.Router();
    const columns = `id, amount, category, description, ${dateColumn}, created_at`;

    router.use(requireAuth);

    router.get("/", async (req, res) => {
        const { rows } = await db.query(
            `SELECT ${columns} FROM ${table}
             WHERE user_id = $1
             ORDER BY ${dateColumn} DESC, id DESC`,
            [req.user.id]
        );

        res.json(rows);
    });

    router.post("/", async (req, res) => {
        const entry = validate(schema, req.body);

        const { rows } = await db.query(
            `INSERT INTO ${table} (user_id, amount, category, description, ${dateColumn})
             VALUES ($1, $2, $3, $4, $5)
             RETURNING ${columns}`,
            [req.user.id, entry.amount, entry.category, entry.description, entry[dateColumn]]
        );

        res.status(201).json(rows[0]);
    });

    router.put("/:id", async (req, res) => {
        const id = validate(schemas.id, req.params.id);
        const entry = validate(schema, req.body);

        const { rows } = await db.query(
            `UPDATE ${table}
             SET amount = $1, category = $2, description = $3, ${dateColumn} = $4
             WHERE id = $5 AND user_id = $6
             RETURNING ${columns}`,
            [entry.amount, entry.category, entry.description, entry[dateColumn], id, req.user.id]
        );

        if (rows.length === 0) {
            throw new HttpError(404, notFound);
        }

        res.json(rows[0]);
    });

    router.delete("/:id", async (req, res) => {
        const id = validate(schemas.id, req.params.id);

        const { rowCount } = await db.query(`DELETE FROM ${table} WHERE id = $1 AND user_id = $2`, [
            id,
            req.user.id,
        ]);

        if (rowCount === 0) {
            throw new HttpError(404, notFound);
        }

        res.status(204).end();
    });

    return router;
}

const expensesRouter = createEntryRouter({
    table: "expenses",
    dateColumn: "expense_date",
    schema: schemas.expense,
    notFound: "Expense not found",
});

const incomesRouter = createEntryRouter({
    table: "incomes",
    dateColumn: "income_date",
    schema: schemas.income,
    notFound: "Income not found",
});

module.exports = { expensesRouter, incomesRouter };
