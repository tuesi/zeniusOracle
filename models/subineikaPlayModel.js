const mongoose = require('mongoose');

/** The last day (Lithuanian time, YYYY-MM-DD) each user played the standalone /rasksubineika game */
const SubineikaPlaySchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    lastDay: { type: String, required: true },
});

module.exports = mongoose.model('subineikaPlay', SubineikaPlaySchema);
