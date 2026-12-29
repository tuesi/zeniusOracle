const mongoose = require('mongoose');

/** Each player's current /zodis game and totals, per server */
const ZodisSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    /** The name to show if the user has left the server */
    name: { type: String, default: '' },
    /** The day (Lithuanian time, YYYY-MM-DD) the guesses below are from */
    day: { type: String, required: true },
    guesses: { type: [String], default: [] },
    /** Days solved in a row, up to lastWin */
    streak: { type: Number, default: 0 },
    lastWin: { type: String, default: null },
    /** Finished games and the guesses they took (an unsolved game counts as 7) */
    played: { type: Number, default: 0 },
    totalGuesses: { type: Number, default: 0 },
});
ZodisSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('zodis', ZodisSchema);
