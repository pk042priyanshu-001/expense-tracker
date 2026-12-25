// Ask AI: answers questions like "where did my money go this month?"
//
// Gemini never sees the database. It gets two read-only lookups that run fixed,
// parameterised queries scoped to the signed-in user, works out the numbers
// with them, and finishes by calling show_answer with a short answer and an
// optional chart.
const { z } = require("zod");
const config = require("../config");
const db = require("../db");
const gemini = require("../gemini");
const { isRealDate } = require("./drafts");
const { CATEGORIES, INCOME_SOURCES } = require("../validation");
const { HttpError } = require("../errors");

// Each step is one Gemini request; a typical question needs two or three.
const MAX_STEPS = 5;
const MAX_POINTS = 12;
// The whole answer must be back before Netlify's proxy gives up (about 26s).
const TOTAL_BUDGET_MS = 22_000;

const TABLES = {
    expense: { table: "expenses", dateColumn: "expense_date" },
    income: { table: "incomes", dateColumn: "income_date" },
};

// SQL for each group_by option. Chosen from this fixed list, never from the request.
function groupExpression(groupBy, dateColumn) {
    return {
        none: "'all'",
        category: "category",
        month: `to_char(${dateColumn}, 'YYYY-MM')`,
        week: `to_char(date_trunc('week', ${dateColumn}), 'YYYY-MM-DD')`,
        day: `to_char(${dateColumn}, 'YYYY-MM-DD')`,
    }[groupBy];
}

const filterProperties = {
    kind: { type: "STRING", enum: ["expense", "income"] },
    from: { type: "STRING", description: "First day to include, YYYY-MM-DD" },
    to: { type: "STRING", description: "Last day to include, YYYY-MM-DD" },
    category: { type: "STRING", nullable: true, description: "Only this category or income source, or null for all" },
    search: { type: "STRING", nullable: true, description: "Only entries whose description contains this text, or null" },
};

const FUNCTIONS = [
    {
        name: "summarize_transactions",
        description:
            "Totals the user's expenses or income between two dates, optionally grouped by category, month, week (starting Monday) or day. Returns each group's total and count, plus the overall total.",
        parameters: {
            type: "OBJECT",
            properties: {
                ...filterProperties,
                group_by: { type: "STRING", enum: ["none", "category", "month", "week", "day"] },
            },
            required: ["kind", "from", "to", "category", "search", "group_by"],
        },
    },
    {
        name: "list_transactions",
        description:
            "Lists individual expenses or income entries between two dates, newest first or largest first. Use it to find specific purchases or the biggest ones.",
        parameters: {
            type: "OBJECT",
            properties: {
                ...filterProperties,
                sort: { type: "STRING", enum: ["newest", "largest"] },
                limit: { type: "INTEGER", description: "How many to return, 1 to 25" },
            },
            required: ["kind", "from", "to", "category", "search", "sort", "limit"],
        },
    },
    {
        name: "show_answer",
        description: "Shows your final answer to the user. Call it exactly once, after you have the numbers.",
        parameters: {
            type: "OBJECT",
            properties: {
                answer: { type: "STRING", description: "One to three short sentences of plain text" },
                chart: {
                    type: "OBJECT",
                    properties: {
                        type: { type: "STRING", enum: ["none", "bar", "line", "donut"] },
                        title: { type: "STRING" },
                        points: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: { label: { type: "STRING" }, value: { type: "NUMBER" } },
                                required: ["label", "value"],
                            },
                        },
                    },
                    required: ["type", "title", "points"],
                },
            },
            required: ["answer", "chart"],
        },
    },
];

// Gemini's arguments are checked again here, so a bad value becomes an error
// Gemini can fix, never a bad query.
const date = z.string().refine(isRealDate, "must be a real date in YYYY-MM-DD format");
const optionalText = (max) =>
    z
        .string()
        .max(max)
        .nullish()
        .transform((value) => value?.trim() || null);

const filterSchema = z
    .object({
        kind: z.enum(["expense", "income"]),
        from: date,
        to: date,
        category: optionalText(50),
        search: optionalText(100),
    })
    .refine((input) => input.from <= input.to, "from must not be after to");

const argSchemas = {
    summarize_transactions: filterSchema.and(z.object({ group_by: z.enum(["none", "category", "month", "week", "day"]) })),
    list_transactions: filterSchema.and(z.object({ sort: z.enum(["newest", "largest"]), limit: z.number().default(10) })),
};

// Builds the WHERE clause shared by both lookups. Returns the SQL and its values.
function whereClause(userId, input, dateColumn) {
    const values = [userId, input.from, input.to];
    let sql = `user_id = $1 AND ${dateColumn} BETWEEN $2 AND $3`;

    if (input.category) {
        values.push(input.category);
        sql += ` AND category = $${values.length}`;
    }

    if (input.search) {
        // Treat % and _ in the search text literally.
        values.push(`%${input.search.replace(/[\\%_]/g, "\\$&")}%`);
        sql += ` AND description ILIKE $${values.length}`;
    }

    return { sql, values };
}

async function summarize(userId, input) {
    const { table, dateColumn } = TABLES[input.kind];
    const { sql, values } = whereClause(userId, input, dateColumn);
    const group = groupExpression(input.group_by, dateColumn);
    const order = input.group_by === "category" ? "SUM(amount) DESC" : "1";

    const { rows } = await db.query(
        `SELECT ${group} AS label, SUM(amount)::text AS total, COUNT(*)::int AS count
         FROM ${table} WHERE ${sql}
         GROUP BY 1 ORDER BY ${order} LIMIT 100`,
        values
    );

    const total = rows.reduce((sum, row) => sum + Number(row.total), 0);
    const count = rows.reduce((sum, row) => sum + row.count, 0);

    return { ...input, total: Math.round(total * 100) / 100, count, groups: rows };
}

async function list(userId, input) {
    const { table, dateColumn } = TABLES[input.kind];
    const { sql, values } = whereClause(userId, input, dateColumn);
    // Qualified with the table name: a bare "amount" would sort the text column below.
    const order = input.sort === "largest" ? `${table}.amount DESC` : `${dateColumn} DESC, id DESC`;
    const limit = Math.min(Math.max(Math.round(input.limit) || 10, 1), 25);

    const { rows } = await db.query(
        `SELECT to_char(${dateColumn}, 'YYYY-MM-DD') AS date, amount::text AS amount, category, description
         FROM ${table} WHERE ${sql}
         ORDER BY ${order} LIMIT ${limit}`,
        values
    );

    return { ...input, entries: rows };
}

const RUNNERS = { summarize_transactions: summarize, list_transactions: list };

// Runs one lookup, records a description of it in `lookups`, and returns the
// part that goes back to Gemini.
async function runLookup(userId, call, lookups) {
    const reply = (response) => ({ functionResponse: { ...(call.id && { id: call.id }), name: call.name, response } });
    const result = argSchemas[call.name]?.safeParse(call.args ?? {});

    if (!result?.success) {
        const issue = result?.error.issues[0];
        return reply({ error: issue ? `${issue.path.join(".") || "input"}: ${issue.message}` : `Unknown function ${call.name}` });
    }

    const output = await RUNNERS[call.name](userId, result.data);
    lookups.push(describeLookup(call.name, result.data));
    return reply({ result: output });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "1–22 Dec 2026", "1 Oct – 22 Dec 2026" or "1 Dec 2025 – 22 Dec 2026".
function formatRange(from, to) {
    const [fy, fm, fd] = from.split("-").map(Number);
    const [ty, tm, td] = to.split("-").map(Number);
    const end = `${td} ${MONTHS[tm - 1]} ${ty}`;

    if (fy !== ty) return `${fd} ${MONTHS[fm - 1]} ${fy} – ${end}`;
    if (fm !== tm) return `${fd} ${MONTHS[fm - 1]} – ${end}`;
    return fd === td ? end : `${fd}–${end}`;
}

// A short, human description of each lookup, shown under the answer so the
// user can see where the numbers came from.
function describeLookup(name, input) {
    const what = input.kind === "income" ? "Income" : "Expenses";
    const by = name === "summarize_transactions" && input.group_by !== "none" ? ` by ${input.group_by}` : "";
    const filter = [input.category, input.search && `"${input.search}"`].filter(Boolean).join(", ");
    const verb = name === "list_transactions" ? (input.sort === "largest" ? "Largest " : "Latest ") : "";

    return `${verb}${verb ? what.toLowerCase() : what}${by}${filter ? ` (${filter})` : ""}, ${formatRange(input.from, input.to)}`;
}

function cleanChart(chart) {
    const points = (Array.isArray(chart?.points) ? chart.points : [])
        .filter((point) => typeof point?.label === "string" && Number.isFinite(Number(point.value)))
        .slice(0, MAX_POINTS)
        .map((point) => ({ label: point.label.slice(0, 40), value: Math.round(Number(point.value) * 100) / 100 }));

    if (!["bar", "line", "donut"].includes(chart?.type) || points.length === 0) {
        return null;
    }

    return { type: chart.type, title: String(chart.title || "").slice(0, 80), points };
}

async function recordSpan(userId) {
    const { rows } = await db.query(
        `SELECT MIN(day)::text AS first, MAX(day)::text AS last, COUNT(*)::int AS count FROM (
             SELECT expense_date AS day FROM expenses WHERE user_id = $1
             UNION ALL
             SELECT income_date FROM incomes WHERE user_id = $1
         ) AS days`,
        [userId]
    );

    return rows[0];
}

function systemPrompt({ today, currency, span }) {
    const records =
        span.count > 0
            ? `Their records run from ${span.first} to ${span.last} (${span.count} entries in total).`
            : "They haven't added any expenses or income yet.";

    return `You are the money assistant inside Expensely, a personal expense tracker. You answer the signed-in user's questions about their own expenses and income.

Today is ${gemini.describeDay(today)}. Their currency is ${currency}. ${records}
Expense categories: ${CATEGORIES.join(", ")}. Income sources: ${INCOME_SOURCES.join(", ")}.

How to answer:
- Get every figure from summarize_transactions or list_transactions. Never guess or invent numbers. You can call several lookups at once.
- Turn relative dates ("this month", "last week", "this year") into exact from/to dates yourself. Weeks start on Monday.
- Finish by calling show_answer exactly once.
- answer: one to three short sentences of plain text, no markdown. Lead with the direct answer, then add one useful insight if the data shows one (the biggest category, a spike, a change from last month). Write amounts with the currency, e.g. ${currency === "INR" ? "₹1,250" : currency === "EUR" ? "€1,250" : "$1,250"}.
- chart: add one when it makes the answer clearer. A breakdown of up to 6 parts is a donut, a bigger breakdown is a bar chart, a trend over time is a line or bar chart. Values are plain numbers in their currency, in display order, at most ${MAX_POINTS} points. Otherwise use type "none" with an empty title and no points.
- If the question isn't about their money, say in one sentence what you can help with, using show_answer with no chart.
- Questions may be in English, Hindi or Hinglish; answer in the language they used.`;
}

// history: earlier questions and answers in this conversation, oldest first.
async function askMoney({ userId, question, history, today, currency }) {
    const span = await recordSpan(userId);
    const contents = [];

    for (const turn of history) {
        contents.push({ role: "user", parts: [{ text: turn.question }] }, { role: "model", parts: [{ text: turn.answer }] });
    }

    contents.push({ role: "user", parts: [{ text: question }] });

    const lookups = [];
    const deadline = Date.now() + TOTAL_BUDGET_MS;

    for (let step = 0; step < MAX_STEPS; step++) {
        const budgetMs = deadline - Date.now();

        if (budgetMs < 3000) break;

        // On the last step, or when time is short, only the final answer is allowed.
        const lastChance = step === MAX_STEPS - 1 || budgetMs < 8000;

        const data = await gemini.generate(
            {
                systemInstruction: { parts: [{ text: systemPrompt({ today, currency, span }) }] },
                contents,
                tools: [{ functionDeclarations: FUNCTIONS }],
                toolConfig: {
                    functionCallingConfig: { mode: "ANY", ...(lastChance && { allowedFunctionNames: ["show_answer"] }) },
                },
                generationConfig: { temperature: 0 },
            },
            { budgetMs, models: config.gemini.askModels }
        );

        const parts = data?.candidates?.[0]?.content?.parts;
        const safeParts = Array.isArray(parts) ? parts : [];
        const calls = safeParts.map((part) => part.functionCall).filter(Boolean);
        const final = calls.find((call) => call.name === "show_answer");
        const finalAnswer = typeof final?.args?.answer === "string" ? final.args.answer.trim() : "";

        if (finalAnswer) {
            return { answer: finalAnswer, chart: cleanChart(final.args.chart), lookups };
        }

        if (calls.length === 0) {
            // Gemini answered in plain text instead of calling show_answer.
            const text = safeParts
                .filter((part) => typeof part.text === "string" && !part.thought)
                .map((part) => part.text)
                .join("\n")
                .trim();

            if (text) {
                return { answer: text, chart: null, lookups };
            }

            console.error("[ask] Gemini gave no usable answer:", JSON.stringify(data)?.slice(0, 500));
            break;
        }

        // Sent back exactly as received: Gemini needs its own parts (with their
        // thought signatures) to carry on.
        contents.push({ role: "model", parts: safeParts });

        // Lookups run one at a time (they take milliseconds); all results go back together.
        const responses = [];

        for (const call of calls) {
            responses.push(
                call.name === "show_answer"
                    ? { functionResponse: { ...(call.id && { id: call.id }), name: call.name, response: { error: "answer must not be empty" } } }
                    : await runLookup(userId, call, lookups)
            );
        }

        contents.push({ role: "user", parts: responses });
    }

    throw new HttpError(502, "The assistant couldn't work that one out. Try asking it a simpler way.");
}

module.exports = { askMoney };
