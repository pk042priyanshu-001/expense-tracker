// Every request body is checked against one of these schemas before it touches
// the database. Anything unexpected is rejected with a clear 400 message.
const { z } = require("zod");
const { HttpError } = require("./errors");

const CATEGORIES = ["Food", "Travel", "Shopping", "Entertainment", "Bills", "Other"];
const INCOME_SOURCES = ["Salary", "Freelance", "Business", "Investments", "Gift", "Refund", "Other"];
const CURRENCIES = ["INR", "USD", "EUR"];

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
        })
        .refine((data) => data.name !== undefined || data.currency !== undefined, "Nothing to update"),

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
        kind: z.enum(["expense", "income"]).default("expense"),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"], "Please use a JPEG, PNG or WebP photo"),
        image: z
            .string()
            .min(100, "That photo looks empty")
            .max(7_000_000, "That photo is too large (max about 5 MB)")
            .regex(/^[A-Za-z0-9+/]+={0,2}$/, "That photo couldn't be read"),
        // The user's local date, used when the bill shows no date.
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

module.exports = { schemas, validate, CATEGORIES, INCOME_SOURCES, CURRENCIES };
