const { SlashCommandBuilder } = require("@discordjs/builders");
const { raskSubineika } = require('../games/rask_subineika');
const SubineikaPlayModel = require('../models/subineikaPlayModel');
const { todayInLithuania } = require('../utils/lithuaniaDay');
const SubineikaFoundModel = require('../models/subineikaFoundModel');

/**
 * Records that the user plays today. Returns false if they already played today.
 * One atomic update, so two quick commands cannot both start a game.
 */
async function claimTodaysGame(userId) {
    const today = todayInLithuania();
    try {
        await SubineikaPlayModel.findOneAndUpdate(
            { userId, lastDay: { $ne: today } },
            { $set: { lastDay: today } },
            { upsert: true }
        );
        return true;
    } catch (e) {
        // The user already has today's record, so the upsert hits the unique userId
        if (e.code === 11000) return false;
        throw e;
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName("rasksubineika")
        .setDescription("Zeniaus zaidimas rask subineika"),
    async execute(interaction) {
        if (!(await claimTodaysGame(interaction.user.id))) {
            await interaction.reply({
                content: `Šiandien jau žaidei, bandyk rytoj!`,
                ephemeral: true
            });
            return;
        }
        // The game removes the player from this list when it ends, so the list
        // must hold this user (a missing id would make it drop someone else).
        const playingUsers = [interaction.user.id];
        const won = await raskSubineika(interaction, [], playingUsers, { standalone: true });
        if (won === true && interaction.guildId) {
            await SubineikaFoundModel.updateOne(
                { guildId: interaction.guildId, userId: interaction.user.id },
                {
                    $inc: { found: 1 },
                    $set: { name: interaction.member?.displayName ?? interaction.user.username },
                },
                { upsert: true }
            );
        }
    }
}
