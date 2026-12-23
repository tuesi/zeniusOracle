const PassportStreakModel = require('../models/passportStreakModel');
const { todayInLithuania, dayBefore } = require('./lithuaniaDay');

/**
 * Counts today's passport showing for the user and returns their streak.
 * The first showing each day adds 1 if they also showed it yesterday, otherwise
 * the streak starts again at 1. More showings the same day change nothing.
 */
async function recordPassport(guildId, userId, name) {
    const today = todayInLithuania();
    const doc = await PassportStreakModel.findOne({ guildId, userId });
    if (doc && doc.lastDay === today) {
        return { current: doc.current, best: doc.best, countedNow: false };
    }
    const current = doc && doc.lastDay === dayBefore(today) ? doc.current + 1 : 1;
    const best = Math.max(current, doc ? doc.best : 0);
    // Only if no other command counted today in the meantime
    const result = await PassportStreakModel.updateOne(
        { guildId, userId, lastDay: doc ? doc.lastDay : null },
        { $set: { name, current, best, lastDay: today } },
        { upsert: !doc }
    ).catch(e => {
        if (e.code === 11000) return null; // a parallel first command already created it
        throw e;
    });
    if (!result || (result.matchedCount === 0 && result.upsertedCount === 0)) {
        const now = await PassportStreakModel.findOne({ guildId, userId });
        return { current: now.current, best: now.best, countedNow: false };
    }
    return { current, best, countedNow: true };
}

/** All players on the server, best all-time streak first */
async function bestStreaks(guildId) {
    return PassportStreakModel.find({ guildId }).sort({ best: -1, current: -1 }).lean();
}

module.exports = { recordPassport, bestStreaks };
