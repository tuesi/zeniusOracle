const mongoose = require('mongoose');

/**
 * What the announcer already told a server about, so nothing is announced twice (also across restarts):
 * the rank last seen for each player and who was announced as the leader.
 */
const EggnogAnnouncerSchema = new mongoose.Schema({
    guildId: { type: String, required: true, unique: true },
    ranks: { type: Map, of: Number, default: {} },
    leaderId: { type: String, default: null },
    leaderAnnouncedAt: { type: Date, default: null },
});

module.exports = mongoose.model('eggnogAnnouncer', EggnogAnnouncerSchema);
