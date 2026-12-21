const { SlashCommandBuilder } = require("@discordjs/builders");
const { raskSubineika } = require('../games/rask_subineika');

module.exports = {
    data: new SlashCommandBuilder()
        .setName("rasksubineika")
        .setDescription("Zeniaus zaidimas rask subineika"),
    async execute(interaction) {
        // The game removes the player from this list when it ends, so the list
        // must hold this user (a missing id would make it drop someone else).
        const playingUsers = [interaction.user.id];
        await raskSubineika(interaction, [], playingUsers, { standalone: true });
    }
}
