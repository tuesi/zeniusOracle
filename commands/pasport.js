const { SlashCommandBuilder } = require("@discordjs/builders");
const emoji = require('../utils/emojiFinder');
const { recordPassport } = require('../utils/passportStreaks');

module.exports = {
    data: new SlashCommandBuilder()
        .setName("zeniauparodykpasa")
        .setDescription("Paprasyk ir tau zenius parodys pasa"),
    async execute(interaction) {
        const ginispasport = emoji.getEmoji(interaction, "ginispassport");
        let streakText = '';
        if (interaction.guildId) {
            const name = interaction.member?.displayName ?? interaction.user.username;
            const streak = await recordPassport(interaction.guildId, interaction.user.id, name);
            streakText = `\nPaso rodymo streakas: ${streak.current}`;
        }
        await interaction.reply(`${ginispasport}${streakText}`);
    }
}
