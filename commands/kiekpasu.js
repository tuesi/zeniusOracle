const { SlashCommandBuilder, EmbedBuilder } = require("@discordjs/builders");
const { bestStreaks } = require('../utils/passportStreaks');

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
        // Current server names; people who left keep the name saved last time
        const members = await interaction.guild.members
            .fetch({ user: streaks.map(s => s.userId) })
            .catch(() => null);
        const lines = streaks.map((s, i) => {
            const name = members?.get(s.userId)?.displayName ?? (s.name || 'Nežinomas');
            return `${i + 1}. ${name} - ${s.best}`;
        });
        // An embed field holds at most 1024 characters
        let list = '';
        for (const line of lines) {
            if (list.length + line.length + 9 > 1024) break;
            list += line + '\n';
        }
        const embed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle('Visų laikų geriausi pasų rodymo streakai')
            .addFields({ name: 'TOP', value: '```' + list + '```' });
        await interaction.reply({ embeds: [embed] });
    }
}
