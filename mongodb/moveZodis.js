const mongoose = require('mongoose');
const ZodisModel = require('../models/zodisModel');
const { wordFor } = require('../games/zodis');

/**
 * /zodis used to keep a separate game per server. Copies each player's first one to the
 * shared collection; players already there are left alone, so running it again changes nothing.
 */
module.exports = async () => {
    const old = await mongoose.connection.collection('zodis').find().sort({ _id: 1 }).toArray();
    for (const { userId, guildId, name, day, guesses, streak, lastWin, played, totalGuesses } of old) {
        await ZodisModel.updateOne(
            { userId },
            { $setOnInsert: { name, day, answer: wordFor(day, guildId), guesses, streak, lastWin, played, totalGuesses } },
            { upsert: true }
        );
    }
}
