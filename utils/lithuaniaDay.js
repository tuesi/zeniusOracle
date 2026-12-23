/** Today's date in Lithuania as YYYY-MM-DD (sv-SE formats dates that way) */
function todayInLithuania() {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vilnius' }).format(new Date());
}

/** The calendar day before a YYYY-MM-DD date */
function dayBefore(day) {
    return new Date(Date.parse(`${day}T00:00:00Z`) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

module.exports = { todayInLithuania, dayBefore };
