const express = require("express");
const { Pool } = require("pg");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());




// const pool = new Pool({
//     user: process.env.DB_USER,
//     host: process.env.DB_HOST,
//     database: process.env.DB_NAME,
//     password: process.env.DB_PASSWORD,
//     port: process.env.DB_PORT,
// });

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
    ssl: {
        rejectUnauthorized: false,
    },
});


app.get("/", (req, res) => {
    res.json({
        message: "Expense Tracker API is running"
    });
});

app.get("/api/expenses", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM expenses ORDER BY expense_date DESC"
        );

        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Database query failed"
        });
    }
});




app.post("/api/expenses", async (req, res) => {
    try {
        console.log("POST BODY:", req.body);

        const { amount, category, description, expense_date } = req.body;

        const result = await pool.query(
            `INSERT INTO expenses
            (amount, category, description, expense_date)
            VALUES ($1, $2, $3, $4)
            RETURNING *`,
            [amount, category, description, expense_date]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Failed to create expense"
        });
    }
});

app.put("/api/expenses/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { amount, category, description, expense_date } = req.body;

        const result = await pool.query(
            `UPDATE expenses
             SET amount = $1,
                 category = $2,
                 description = $3,
                 expense_date = $4
             WHERE id = $5
             RETURNING *`,
            [amount, category, description, expense_date, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Expense not found"
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Failed to update expense"
        });
    }
});

app.delete("/api/expenses/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            "DELETE FROM expenses WHERE id = $1 RETURNING *",
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Expense not found"
            });
        }

        res.json({
            message: "Expense deleted successfully",
            expense: result.rows[0]
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Failed to delete expense"
        });
    }
});



app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});