// Festive decorations switch on by themselves around these dates (the user can
// turn them off in Settings). Diwali and Holi follow the lunar calendar, so
// their dates are listed per year: add new years here as they're announced.

const FIXED = [
    { id: "independence", from: "08-14", to: "08-16" },
    { id: "christmas", from: "12-20", to: "12-27" },
    { id: "newyear", from: "12-30", to: "01-02" },
];

const BY_YEAR = [
    // Diwali: Dhanteras to Bhai Dooj around the Lakshmi Puja day.
    { id: "diwali", from: "2026-11-06", to: "2026-11-10" }, // Lakshmi Puja 8 Nov 2026
    { id: "diwali", from: "2027-10-27", to: "2027-10-31" }, // 29 Oct 2027
    { id: "diwali", from: "2028-10-15", to: "2028-10-19" }, // 17 Oct 2028
    // Holi: Holika Dahan, Holi and the day after.
    { id: "holi", from: "2027-03-21", to: "2027-03-23" }, // Holi 22 Mar 2027
    // TODO: add Holi 2028 once the date is confirmed.
];

export const FESTIVALS = {
    diwali: {
        name: "Diwali",
        greetings: ["Happy Diwali, {name}!", "Shubh Deepavali, {name}!"],
        lines: [
            "May your home be bright and your savings brighter.",
            "Light the diyas, and keep an eye on the festive shopping.",
            "Wishing you a sparkling Diwali and a happy budget.",
        ],
    },
    holi: {
        name: "Holi",
        greetings: ["Happy Holi, {name}!", "Holi hai, {name}!"],
        lines: [
            "Splash the colours, not the savings.",
            "Have a colourful one, and keep the party budget in sight.",
        ],
    },
    independence: {
        name: "Independence Day",
        greetings: ["Happy Independence Day, {name}!"],
        lines: ["Here's to freedom, including financial freedom.", "Jai Hind! Every rupee tracked is a step towards freedom."],
    },
    christmas: {
        name: "Christmas",
        greetings: ["Merry Christmas, {name}!", "Season's greetings, {name}!"],
        lines: [
            "Enjoy the season, and the gifts within budget.",
            "Cake, carols and a well-kept budget: the perfect Christmas.",
            "Wishing you a warm and cosy Christmas.",
        ],
    },
    newyear: {
        name: "New Year",
        greetings: ["Happy New Year, {name}!", "Cheers to the new year, {name}!"],
        lines: ["A fresh year, a fresh budget.", "New year, new savings goals. You've got this."],
    },
};

const monthDay = (iso) => iso.slice(5, 10);

function inRange(value, from, to) {
    // Ranges such as 30 Dec to 2 Jan wrap around the year end.
    return from <= to ? value >= from && value <= to : value >= from || value <= to;
}

// The festival running on a "YYYY-MM-DD" date, or null.
export function festivalOn(isoDate) {
    const dated = BY_YEAR.find((f) => isoDate >= f.from && isoDate <= f.to);
    const fixed = FIXED.find((f) => inRange(monthDay(isoDate), f.from, f.to));
    const id = dated?.id || fixed?.id;
    return id ? { id, ...FESTIVALS[id] } : null;
}

// Lets anyone preview a festival with ?festival=diwali in the address bar.
export function currentFestival(isoDate) {
    const preview = new URLSearchParams(window.location.search).get("festival");
    if (preview && FESTIVALS[preview]) return { id: preview, ...FESTIVALS[preview] };
    return festivalOn(isoDate);
}

// A different greeting and line each day, so it doesn't feel repetitive.
export function festiveMessage(festival, firstName, isoDate) {
    const day = Math.floor(new Date(`${isoDate}T00:00:00Z`).getTime() / 86_400_000);
    const pick = (list) => list[day % list.length];
    return { title: pick(festival.greetings).replace("{name}", firstName), line: pick(festival.lines) };
}

// The next festival from a date (for the Settings preview), within a year.
export function nextFestival(isoDate) {
    const start = new Date(`${isoDate}T00:00:00Z`);

    for (let i = 0; i <= 366; i++) {
        const day = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
        const festival = festivalOn(day);
        if (festival) return { ...festival, startsOn: day, today: i === 0 };
    }

    return null;
}
