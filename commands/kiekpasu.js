const { SlashCommandBuilder } = require("@discordjs/builders");
const { bestStreaks } = require('../utils/passportStreaks');
const { replyTopList } = require('../utils/topList');

module.exports = {
    data: new SlashCommandBuilder()
        .setName("kiekpasu")
        .setDescription("Visų laikų geriausi pasų rodymo streakai"),
    async execute(interaction) {
        if (!interaction.guildId) {
            await interaction.reply({ content: 'Sita komanda veikia tik serveryje!', ephemeral: true });
            return;
        }
        const streaks = await bestStreaks(interaction.guildId);
        if (streaks.length === 0) {
            await interaction.reply('Dar niekas nerodė paso. Naudok /zeniauparodykpasa!');
            return;
        }
        await replyTopList(interaction, 'Visų laikų geriausi pasų rodymo streakai',
            streaks.map(s => ({ userId: s.userId, name: s.name, value: s.best })));
    }
}
