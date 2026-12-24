const { SlashCommandBuilder } = require("@discordjs/builders");
const SubineikaFoundModel = require('../models/subineikaFoundModel');
const { replyTopList } = require('../utils/topList');

module.exports = {
    data: new SlashCommandBuilder()
        .setName("subineikutop")
        .setDescription("Kas daugiausiai rado subineikų"),
    async execute(interaction) {
        if (!interaction.guildId) {
            await interaction.reply({ content: 'Sita komanda veikia tik serveryje!', ephemeral: true });
            return;
        }
        const rows = await SubineikaFoundModel.find({ guildId: interaction.guildId, found: { $gt: 0 } })
            .sort({ found: -1 }).lean();
        if (rows.length === 0) {
            await interaction.reply('Dar niekas nerado subineikos. Naudok /rasksubineika!');
            return;
        }
        await replyTopList(interaction, 'Daugiausiai rastų subineikų',
            rows.map(r => ({ userId: r.userId, name: r.name, value: r.found })));
    }
}
