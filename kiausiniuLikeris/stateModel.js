const mongoose = require('mongoose');

/**
 * What the announcer already told a server about, so nothing is announced twice (also across restarts):
 * the players seen (with their rank), the leaderboard order, recent overtakes and who was announced as the leader.
 */
const EggnogAnnouncerSchema = new mongoose.Schema({
    guildId: { type: String, required: true, unique: true },
    ranks: { type: Map, of: Number, default: {} },
    leaderId: { type: String, default: null },
    leaderAnnouncedAt: { type: Date, default: null },
    /** The server's leaderboard order at the last look (user ids, most drunk first), to see who passed whom */
    order: { type: [String], default: [] },
    /** When each pair of players ("id_id") was last announced passing each other */
    overtakes: { type: Map, of: Date, default: {} },
});

module.exports = mongoose.model('eggnogAnnouncer', EggnogAnnouncerSchema);
