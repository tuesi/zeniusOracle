const mongoose = require('mongoose');

/** How many subineikas each user has found in /rasksubineika, per server */
const SubineikaFoundSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    /** The name to show if the user has left the server */
    name: { type: String, default: '' },
    found: { type: Number, default: 0 },
});
SubineikaFoundSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('subineikaFound', SubineikaFoundSchema);
