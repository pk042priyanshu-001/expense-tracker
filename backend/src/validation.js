// Every request body is checked against one of these schemas before it touches
// the database. Anything unexpected is rejected with a clear 400 message.
const { z } = require("zod");
const { HttpError } = require("./errors");

const CATEGORIES = ["Food", "Travel", "Shopping", "Entertainment", "Bills", "Other"];
const INCOME_SOURCES = ["Salary", "Freelance", "Business", "Investments", "Gift", "Refund", "Other"];
const CURRENCIES = ["INR", "USD", "EUR"];
const THEMES = ["system", "light", "dark"];
const ACCENTS = ["purple", "blue", "teal", "pink", "orange"];

const email = z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email is too long")
    .pipe(z.email("Enter a valid email address"));

// bcrypt only looks at the first 72 bytes of a password, so cap it there.
const newPassword = z
    .string()
    .min(8, "Password must be at least 8 characters")
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long (max 72 characters)");

const name = z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(60, "Name must be 60 characters or fewer");

// Amounts are handled as strings so 0.1 + 0.2 style float errors never reach the DB.
const amount = z
    .union([z.string(), z.number()], { error: "Amount is required" })
    .transform((value) => String(value).trim())
    .pipe(
        z
            .string()
            .regex(/^\d{1,10}(\.\d{1,2})?$/, "Amount must be a number with at most 2 decimal places")
    )
    .refine((value) => Number(value) > 0, "Amount must be greater than 0");

const expenseDate = z.iso
    .date("Date must be in YYYY-MM-DD format")
    .refine((value) => value >= "1970-01-01" && value <= "2100-12-31", "Date is out of range");

const description = z
    .string()
    .trim()
    .max(200, "Description must be 200 characters or fewer");

const entryKind = z.enum(["expense", "income"]).default("expense");

// A file sent inside JSON as base64 text.
function base64File({ empty, tooBig, max, bad }) {
    return z.string().min(100, empty).max(max, tooBig).regex(/^[A-Za-z0-9+/]+={0,2}$/, bad);
}

// A voice note, recorded by the app as 16 kHz mono WAV (about 1.3 MB of base64 for 30 seconds).
const recording = {
    mimeType: z.enum(["audio/wav"], "Please send a WAV recording"),
    audio: base64File({
        max: 2_000_000,
        empty: "That recording is empty",
        tooBig: "That recording is too long (max 30 seconds)",
        bad: "That recording couldn't be read",
    }),
};

const schemas = {
    signup: z.object({ name, email, password: newPassword }),

    login: z.object({
        email,
        password: z.string().min(1, "Password is required").max(200),
    }),

    forgotPassword: z.object({ email }),

    resetPassword: z.object({
        token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is invalid"),
        password: newPassword,
    }),

    updateProfile: z
        .object({
            name: name.optional(),
            currency: z.enum(CURRENCIES, "Unsupported currency").optional(),
            theme: z.enum(THEMES, "Unsupported theme").optional(),
            accent: z.enum(ACCENTS, "Unsupported accent colour").optional(),
            festive: z.boolean("Festive must be true or false").optional(),
        })
        .refine((data) => Object.values(data).some((value) => value !== undefined), "Nothing to update"),

    changePassword: z.object({
        currentPassword: z.string().min(1, "Current password is required").max(200),
        newPassword,
    }),

    deleteAccount: z.object({
        password: z.string().min(1, "Password is required").max(200),
    }),

    expense: z.object({
        amount,
        category: z.enum(CATEGORIES, "Choose a valid category"),
        description: description.min(1, "Description is required"),
        expense_date: expenseDate,
    }),

    // Description is optional for income: "Salary" often says it all.
    income: z.object({
        amount,
        category: z.enum(INCOME_SOURCES, "Choose a valid income source"),
        description: description.optional().default("").transform((value) => value || null),
        income_date: expenseDate,
    }),

    id: z.coerce.number().int().positive().max(2147483647),

    // A photo for bill scanning, sent as base64 (the app shrinks it first).
    scan: z.object({
        kind: entryKind,
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"], "Please use a JPEG, PNG or WebP photo"),
        image: base64File({
            max: 7_000_000,
            empty: "That photo looks empty",
            tooBig: "That photo is too large (max about 5 MB)",
            bad: "That photo couldn't be read",
        }),
        // The user's local date, used when the bill shows no date.
        today: expenseDate,
    }),

    // Quick add: a typed note such as "dinner 450 yesterday, auto 80".
    aiText: z.object({
        text: z.string().trim().min(1, "Type what you spent or received").max(500, "Keep it under 500 characters"),
        today: expenseDate,
    }),

    // Quick add by voice: a recording that may describe several entries, plus
    // anything already typed.
    aiVoice: z.object({
        ...recording,
        text: z.string().trim().max(500, "Keep it under 500 characters").default(""),
        today: expenseDate,
    }),

    // Live captions: the rate the browser will send audio at.
    voiceSession: z.object({ sampleRate: z.number().int().min(8000).max(48000) }),

    // Ask AI. history = earlier questions and answers, so "and last month?" works.
    aiAsk: z.object({
        question: z.string().trim().min(1, "Ask a question").max(500, "Keep your question under 500 characters"),
        today: expenseDate,
        history: z
            .array(z.object({ question: z.string().max(500), answer: z.string().max(2000) }))
            .max(6)
            .default([]),
    }),

    // GET /api/insights?today=YYYY-MM-DD: the user's own date, from the browser.
    insights: z.object({ today: expenseDate }),

    // A voice note describing one entry.
    voice: z.object({
        kind: entryKind,
        ...recording,
        // The user's local date, used to work out "yesterday" and so on.
        today: expenseDate,
    }),
};

// Returns the cleaned data, or throws a 400 whose message is the first problem found.
function validate(schema, data) {
    const result = schema.safeParse(data ?? {});

    if (!result.success) {
        const details = {};

        for (const issue of result.error.issues) {
            const field = issue.path.join(".") || "_";
            details[field] ??= issue.message;
        }

        throw new HttpError(400, result.error.issues[0].message, details);
    }

    return result.data;
}

module.exports = { schemas, validate, CATEGORIES, INCOME_SOURCES, CURRENCIES, THEMES, ACCENTS };
