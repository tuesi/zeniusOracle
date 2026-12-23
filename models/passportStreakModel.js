const mongoose = require('mongoose');

/** A user's streak of days in a row showing Zenius's passport with /zeniauparodykpasa, per server */
const PassportStreakSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    /** The name to show if the user has left the server */
    name: { type: String, default: '' },
    current: { type: Number, default: 0 },
    best: { type: Number, default: 0 },
    /** The last day (Lithuanian time, YYYY-MM-DD) the passport was shown */
    lastDay: { type: String, default: null },
});
PassportStreakSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('passportStreak', PassportStreakSchema);
