// Works out insights from a user's own expenses and income: plain arithmetic,
// no AI. Every card and tip carries ready-to-show wording (so the feature works
// even when the AI is busy) plus the exact numbers behind it, which the AI
// writer may reword but must not change.
//
// Dates are "YYYY-MM-DD" strings in the user's own calendar (the browser sends
// its local "today"), so there are no time-zone surprises.

const LOCALES = { INR: "en-IN", USD: "en-US", EUR: "en-IE" };
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// ---------- small date helpers ----------

const toUTC = (iso) => new Date(`${iso}T00:00:00Z`);
const fromUTC = (date) => date.toISOString().slice(0, 10);
const addDays = (iso, days) => fromUTC(new Date(toUTC(iso).getTime() + days * 86_400_000));
const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
const monthOf = (iso) => iso.slice(0, 7);
const dayOf = (iso) => Number(iso.slice(8, 10));
const weekdayOf = (iso) => toUTC(iso).getUTCDay(); // 0 = Sunday

function shiftMonth(key, by) {
    const [year, month] = key.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1 + by, 1));
    return date.toISOString().slice(0, 7);
}

function daysInMonth(key) {
    const [year, month] = key.split("-").map(Number);
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const monthName = (key) => MONTH_NAMES[Number(key.slice(5, 7)) - 1];

function ordinal(n) {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th";
    return `${n}${suffix}`;
}

// ---------- number helpers ----------

const sum = (rows) => rows.reduce((total, row) => total + row.amount, 0);
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function median(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(values, p) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

// Rounds up to a "nice" figure for a threshold: 37 -> 50, 180 -> 200, 1200 -> 1500.
function niceCeil(value) {
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)));
    const step = [1, 1.5, 2, 2.5, 3, 5, 7.5, 10].find((s) => s * magnitude >= value);
    return step * magnitude;
}

const percent = (fraction) => `${Math.round(Math.abs(fraction) * 100)}%`;

// "swiggy order 2" and "Swiggy order #3" are the same thing for spotting habits.
function normalise(description) {
    return (description || "")
        .toLowerCase()
        .replace(/[^a-z\u0900-\u097f ]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function displayName(description) {
    const text = (description || "").replace(/\s+/g, " ").trim();
    return text.length > 28 ? `${text.slice(0, 27)}…` : text;
}

// ---------- the analysis ----------

function computeInsights({ expenses, incomes, today, currency = "INR" }) {
    const formatter = new Intl.NumberFormat(LOCALES[currency] || "en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
    });
    const money = (amount) => formatter.format(Math.round(amount));

    const spend = expenses
        .map((e) => ({ ...e, amount: Number(e.amount) }))
        .filter((e) => e.date <= today && Number.isFinite(e.amount));
    const earned = incomes
        .map((e) => ({ ...e, amount: Number(e.amount) }))
        .filter((e) => e.date <= today && Number.isFinite(e.amount));

    const cards = [];
    const tips = [];
    const add = (card) => cards.push(card);

    const thisMonth = monthOf(today);
    const day = dayOf(today);
    const firstDate = [...spend, ...earned].reduce((min, e) => (e.date < min ? e.date : min), today);
    const historyDays = daysBetween(firstDate, today);
    const enoughData = spend.length >= 10 && historyDays >= 14;

    const inMonth = (rows, key) => rows.filter((e) => monthOf(e.date) === key);
    const spentThisMonth = inMonth(spend, thisMonth);

    // Previous months the user was already using the app for (started by the 3rd).
    const fullMonths = [1, 2, 3].map((back) => shiftMonth(thisMonth, -back)).filter((key) => firstDate <= `${key}-03`);

    // Spending in a past month up to the same day of the month as today.
    const spentByDay = (rows, key) => {
        const limit = Math.min(day, daysInMonth(key));
        return sum(rows.filter((e) => monthOf(e.date) === key && dayOf(e.date) <= limit));
    };

    const typicalMonth = mean(fullMonths.map((key) => sum(inMonth(spend, key))));
    const comparable = fullMonths.length >= 2 && typicalMonth > 0;

    // 1. Pace of spending this month compared with the usual by this date.
    if (comparable && day >= 5) {
        const soFar = sum(spentThisMonth);
        const usual = mean(fullMonths.map((key) => spentByDay(spend, key)));
        const change = usual > 0 ? soFar / usual - 1 : 0;

        if (usual > 0 && Math.abs(change) >= 0.15) {
            const up = change > 0;
            const numbers = { spent: money(soFar), usual: money(usual), change: percent(change) };
            add({
                id: "month_pace",
                kind: "pace",
                tone: up ? "warning" : "positive",
                priority: 80 + Math.min(15, Math.abs(change) * 20),
                numbers,
                title: up ? `Spending is running ${numbers.change} higher` : `Spending is ${numbers.change} lower than usual`,
                body: up
                    ? `You've spent ${numbers.spent} so far this month. By this date you usually spend about ${numbers.usual}.`
                    : `You've spent ${numbers.spent} so far this month, against about ${numbers.usual} by this date usually. Nice going.`,
            });
        }
    }

    // 2. The category that changed the most.
    let categoryUp = null;

    if (comparable && day >= 7) {
        const categories = [...new Set(spend.map((e) => e.category))];
        const changes = categories.map((category) => {
            const rows = spend.filter((e) => e.category === category);
            const soFar = sum(rows.filter((e) => monthOf(e.date) === thisMonth));
            const usual = mean(fullMonths.map((key) => spentByDay(rows, key)));
            const usualMonth = mean(fullMonths.map((key) => sum(inMonth(rows, key))));
            return { category, soFar, usual, usualMonth, diff: soFar - usual };
        });
        const big = typicalMonth * 0.05;

        const up = changes.filter((c) => c.diff >= big && c.usual > 0 && c.soFar >= c.usual * 1.3).sort((a, b) => b.diff - a.diff)[0];
        const down = changes.filter((c) => -c.diff >= big && c.soFar <= c.usual * 0.7).sort((a, b) => a.diff - b.diff)[0];

        if (up) {
            categoryUp = up;
            const numbers = { category: up.category, spent: money(up.soFar), usual: money(up.usual), change: percent(up.soFar / up.usual - 1) };
            add({
                id: "category_up",
                kind: "category",
                tone: "warning",
                priority: 75,
                numbers,
                title: `${up.category} is up ${numbers.change} this month`,
                body: `${numbers.spent} on ${up.category} so far, compared with about ${numbers.usual} by this time usually.`,
            });
        }

        if (down) {
            const numbers = { category: down.category, spent: money(down.soFar), usual: money(down.usual), saved: money(-down.diff) };
            add({
                id: "category_down",
                kind: "category",
                tone: "positive",
                priority: 55,
                numbers,
                title: `Less spent on ${down.category}`,
                body: `${numbers.spent} so far versus your usual ${numbers.usual} by now: ${numbers.saved} kept in your pocket.`,
            });
        }
    }

    // 3. Weekends compared with weekdays (bills left out: rent day isn't a habit).
    let weekend = null;
    const windowStart = [addDays(today, -83), firstDate].sort().pop();
    const windowDays = daysBetween(windowStart, today) + 1;
    const windowRows = spend.filter((e) => e.date >= windowStart && e.category !== "Bills");

    if (windowDays >= 21 && windowRows.length >= 10) {
        let weekendDays = 0;
        for (let i = 0; i < windowDays; i++) {
            const w = weekdayOf(addDays(windowStart, i));
            if (w === 0 || w === 6) weekendDays++;
        }
        const weekdayDays = windowDays - weekendDays;
        const isWeekend = (e) => [0, 6].includes(weekdayOf(e.date));
        const perWeekendDay = sum(windowRows.filter(isWeekend)) / Math.max(1, weekendDays);
        const perWeekday = sum(windowRows.filter((e) => !isWeekend(e))) / Math.max(1, weekdayDays);
        const ratio = perWeekday > 0 ? perWeekendDay / perWeekday : 0;

        if (ratio >= 1.5 && weekendDays >= 6) {
            weekend = { perWeekendDay, perWeekday };
            const numbers = { ratio: `${ratio.toFixed(1)}x`, weekendDay: money(perWeekendDay), weekday: money(perWeekday) };
            add({
                id: "weekend",
                kind: "weekend",
                tone: "neutral",
                priority: 60,
                numbers,
                title: `Weekends cost you ${numbers.ratio} more`,
                body: `On an average Saturday or Sunday you spend ${numbers.weekendDay}, against ${numbers.weekday} on a weekday.`,
            });
        }
    }

    // 4. Regular monthly payments (rent, subscriptions, recharges...).
    const recurringWindow = shiftMonth(thisMonth, -6);
    const groups = new Map();

    for (const e of spend) {
        const key = normalise(e.description);
        if (key.length < 3 || monthOf(e.date) < recurringWindow) continue;
        const group = groups.get(key) || [];
        group.push(e);
        groups.set(key, group);
    }

    const recurring = [];

    for (const [key, rows] of groups) {
        const months = new Set(rows.map((e) => monthOf(e.date)));
        const typical = median(rows.map((e) => e.amount));
        const steady = rows.filter((e) => Math.abs(e.amount - typical) <= typical * 0.2).length / rows.length;

        if (months.size >= 3 && rows.length <= months.size * 1.5 && steady >= 0.75) {
            const latest = rows.reduce((a, b) => (b.date > a.date ? b : a));
            recurring.push({
                key,
                name: displayName(latest.description),
                amount: typical,
                day: Math.round(median(rows.map((e) => dayOf(e.date)))),
                paidThisMonth: months.has(thisMonth),
            });
        }
    }

    recurring.sort((a, b) => b.amount - a.amount);

    if (recurring.length) {
        const total = sum(recurring);
        const shown = recurring.slice(0, 4);
        const list = shown.map((r) => `${r.name} ${money(r.amount)}`).join(", ");
        const numbers = { count: String(recurring.length), total: money(total), list };
        add({
            id: "recurring",
            kind: "recurring",
            tone: "neutral",
            priority: 50,
            numbers,
            items: shown.map((r) => ({ name: r.name, amount: money(r.amount), day: r.day })),
            title:
                recurring.length === 1
                    ? `${shown[0].name} is a monthly regular`
                    : `${recurring.length} regular payments, ${numbers.total} a month`,
            body:
                recurring.length === 1
                    ? `About ${money(shown[0].amount)} goes out around the ${ordinal(shown[0].day)} every month.`
                    : `These come round every month: ${list}${recurring.length > 4 ? ", and more" : ""}.`,
        });

        // One that's due in the next few days and not added yet this month.
        const due = recurring
            .filter((r) => !r.paidThisMonth && r.day >= day && r.day - day <= 5)
            .sort((a, b) => a.day - b.day)[0];

        if (due) {
            const numbers = { name: due.name, amount: money(due.amount), day: ordinal(due.day) };
            add({
                id: "recurring_due",
                kind: "reminder",
                tone: "neutral",
                priority: 90,
                numbers,
                title: `${due.name} is usually due around the ${numbers.day}`,
                body: `About ${numbers.amount}. Add it when it goes out so this month's numbers stay right.`,
            });
        }
    }

    // 5. Savings rate in the last full month.
    const lastMonth = shiftMonth(thisMonth, -1);
    const monthBefore = shiftMonth(thisMonth, -2);
    const incomeLast = sum(inMonth(earned, lastMonth));
    const spentLast = sum(inMonth(spend, lastMonth));
    let savingsRate = null;
    let monthlyIncome = incomeLast;

    if (incomeLast > 0) {
        savingsRate = (incomeLast - spentLast) / incomeLast;
        const incomeBefore = sum(inMonth(earned, monthBefore));
        const rateBefore = incomeBefore > 0 ? (incomeBefore - sum(inMonth(spend, monthBefore))) / incomeBefore : null;
        const name = monthName(lastMonth);
        const numbers = {
            month: name,
            rate: percent(savingsRate),
            saved: money(Math.abs(incomeLast - spentLast)),
            income: money(incomeLast),
            ...(rateBefore !== null && { previousRate: percent(rateBefore), previousMonth: monthName(monthBefore) }),
        };
        const comparison =
            rateBefore === null
                ? ""
                : savingsRate > rateBefore
                  ? ` Up from ${numbers.previousRate} in ${numbers.previousMonth}.`
                  : savingsRate < rateBefore
                    ? ` Down from ${numbers.previousRate} in ${numbers.previousMonth}.`
                    : "";

        if (savingsRate < 0) {
            add({
                id: "savings",
                kind: "savings",
                tone: "warning",
                priority: 85,
                numbers,
                title: `${name}: spending beat income by ${numbers.saved}`,
                body: `You earned ${numbers.income} and spent more than that.${comparison}`,
            });
        } else {
            add({
                id: "savings",
                kind: "savings",
                tone: savingsRate >= 0.2 || (rateBefore !== null && savingsRate > rateBefore) ? "positive" : "neutral",
                priority: 70,
                numbers,
                title: `You saved ${numbers.rate} of your income in ${name}`,
                body: `${numbers.saved} left over from ${numbers.income}.${comparison}${savingsRate < 0.2 ? " Many people aim for 20%." : ""}`,
            });
        }
    } else {
        monthlyIncome = sum(inMonth(earned, thisMonth));
    }

    // 6. A place or habit that keeps coming up (not counting monthly regulars).
    const last30 = spend.filter((e) => e.date > addDays(today, -30));
    const recurringKeys = new Set(recurring.map((r) => r.key));
    const frequent = new Map();

    for (const e of last30) {
        const key = normalise(e.description);
        if (key.length < 3 || recurringKeys.has(key)) continue;
        const group = frequent.get(key) || [];
        group.push(e);
        frequent.set(key, group);
    }

    const topHabit = [...frequent.values()].filter((rows) => rows.length >= 5).sort((a, b) => b.length - a.length)[0];

    if (topHabit) {
        const total = sum(topHabit);
        const latest = topHabit.reduce((a, b) => (b.date > a.date ? b : a));
        const numbers = {
            name: displayName(latest.description),
            count: String(topHabit.length),
            total: money(total),
            each: money(total / topHabit.length),
        };
        add({
            id: "habit",
            kind: "habit",
            tone: "neutral",
            priority: 58,
            numbers,
            title: `${numbers.name}: ${numbers.count} times in 30 days`,
            body: `That's ${numbers.total} in total, about ${numbers.each} each time.`,
        });
    }

    // 7. Small purchases that add up.
    let smallSpends = null;

    if (last30.length >= 15) {
        const threshold = niceCeil(percentile(last30.map((e) => e.amount), 0.35));
        const small = last30.filter((e) => e.amount <= threshold);
        const total = sum(small);

        if (small.length >= 10 && total >= sum(last30) * 0.08) {
            smallSpends = { total };
            const numbers = { total: money(total), count: String(small.length), threshold: money(threshold) };
            add({
                id: "small_spends",
                kind: "small",
                tone: "neutral",
                priority: 52,
                numbers,
                title: `Small spends added up to ${numbers.total}`,
                body: `${numbers.count} purchases of ${numbers.threshold} or less in the last 30 days.`,
            });
        }
    }

    // 8. Biggest category this month (always useful once there's a little data).
    if (spentThisMonth.length >= 5) {
        const byCategory = {};
        for (const e of spentThisMonth) byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
        const [category, amount] = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
        const total = sum(spentThisMonth);
        const numbers = { category, share: percent(amount / total), amount: money(amount), total: money(total) };
        add({
            id: "top_category",
            kind: "category",
            tone: "neutral",
            priority: 20,
            numbers,
            title: `${category} is ${numbers.share} of this month's spending`,
            body: `${numbers.amount} of the ${numbers.total} you've spent in ${monthName(thisMonth)}.`,
        });
    }

    if (!enoughData) {
        const numbers = { count: String(spend.length) };
        add({
            id: "getting_started",
            kind: "start",
            tone: "neutral",
            priority: 100,
            numbers,
            title: "Insights are warming up",
            body: `Keep adding expenses for a couple of weeks and Expensely will spot your patterns here. ${numbers.count} added so far.`,
        });
    }

    // ---------- money tips (general budgeting guidance, never investment picks) ----------

    if (monthlyIncome > 0 && (savingsRate === null || savingsRate < 0.2)) {
        const numbers = {
            income: money(monthlyIncome),
            needs: money(monthlyIncome * 0.5),
            wants: money(monthlyIncome * 0.3),
            save: money(monthlyIncome * 0.2),
        };
        tips.push({
            id: "tip_50_30_20",
            numbers,
            title: "Try the 50/30/20 rule",
            body: `Of ${numbers.income} a month: up to ${numbers.needs} for needs, ${numbers.wants} for wants, and ${numbers.save} saved first, on payday.`,
        });
    }

    if (categoryUp) {
        const weekly = categoryUp.usualMonth / 4.3;
        const numbers = { category: categoryUp.category, weekly: money(weekly), extra: money(categoryUp.diff) };
        tips.push({
            id: "tip_category_limit",
            numbers,
            title: `Set a weekly limit for ${categoryUp.category}`,
            body: `Your usual is about ${numbers.weekly} a week. Sticking to that for the rest of the month would win back much of the extra ${numbers.extra}.`,
        });
    }

    if (recurring.length >= 2) {
        const smallest = recurring[recurring.length - 1];
        const numbers = { name: smallest.name, amount: money(smallest.amount), yearly: money(smallest.amount * 12) };
        tips.push({
            id: "tip_review_regulars",
            numbers,
            title: "Check your regular payments",
            body: `Cancel anything you rarely use. Even ${numbers.name} at ${numbers.amount} a month is ${numbers.yearly} a year.`,
        });
    }

    if (weekend) {
        const target = weekend.perWeekendDay * 2 * 0.8;
        const numbers = { budget: money(target), saving: money(weekend.perWeekendDay * 2 * 0.2 * 4.3) };
        tips.push({
            id: "tip_weekend_budget",
            numbers,
            title: "Give weekends a budget",
            body: `A limit of about ${numbers.budget} per weekend would save roughly ${numbers.saving} a month.`,
        });
    }

    if (smallSpends) {
        const numbers = { saving: money(smallSpends.total / 3) };
        tips.push({
            id: "tip_small_spends",
            numbers,
            title: "Pause before small buys",
            body: `Skipping one in three of those small purchases would keep about ${numbers.saving} a month.`,
        });
    }

    if (savingsRate !== null && savingsRate >= 0.1 && typicalMonth > 0) {
        const numbers = { low: money(typicalMonth * 3), high: money(typicalMonth * 6) };
        tips.push({
            id: "tip_emergency_fund",
            numbers,
            title: "Build an emergency fund",
            body: `Aim for 3 to 6 months of expenses, about ${numbers.low} to ${numbers.high}, in a savings account before you start investing.`,
        });
    }

    if (earned.length === 0 && spend.length >= 10) {
        tips.push({
            id: "tip_add_income",
            numbers: {},
            title: "Add your income too",
            body: "With your salary or other income added, Expensely can show how much you save each month.",
        });
    }

    cards.sort((a, b) => b.priority - a.priority);

    return {
        enoughData,
        cards: cards.slice(0, 5).map(({ priority, ...card }) => card),
        tips: tips.slice(0, 3),
    };
}

module.exports = { computeInsights, niceCeil, normalise };
