const { SlashCommandBuilder, EmbedBuilder } = require("@discordjs/builders");
const { escapeMarkdown } = require("discord.js");
const ZodisModel = require('../models/zodisModel');
const { todayInLithuania, dayBefore } = require('../utils/lithuaniaDay');

const MEDALS = ['🥇', '🥈', '🥉'];
const MAX_PLAYERS = 20;

module.exports = {
    data: new SlashCommandBuilder()
        .setName("zodistop")
        .setDescription("Žodžio lyderiai: ilgiausias streakas, tada mažiausiai spėjimų"),
    async execute(interaction) {
        if (!interaction.guildId) {
            await interaction.reply({ content: 'Sita komanda veikia tik serveryje!', ephemeral: true });
            return;
        }
        const players = await ZodisModel.find({ played: { $gt: 0 } }).lean();
        // Games count on all servers, but each server's list shows only its own members
        const members = await interaction.guild.members.fetch({ user: players.map(p => p.userId) });
        const docs = players.filter(p => members.has(p.userId));
        if (docs.length === 0) {
            await interaction.reply('Dar niekas nebaigė žodžio. Naudok /zodis!');
            return;
        }
        // A streak is alive if the last win was today or yesterday
        const today = todayInLithuania();
        const alive = [today, dayBefore(today)];
        const rows = docs
            .map(d => ({ ...d, streak: alive.includes(d.lastWin) ? d.streak : 0, average: d.totalGuesses / d.played }))
            .sort((a, b) => b.streak - a.streak || a.average - b.average);
        const list = rows.slice(0, MAX_PLAYERS).map((r, i) => {
            const name = escapeMarkdown(members.get(r.userId).displayName);
            return `${MEDALS[i] ?? `**${i + 1}.**`} **${name}**\n🔥 ${r.streak}  ·  🎯 ${r.average.toFixed(1).replace('.', ',')}`;
        });
        const embed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle('/zodis top žaidėjai')
            .setDescription(list.join('\n\n'))
            .setFooter({ text: '🔥 atspėta dienų iš eilės  ·  🎯 vidutiniškai spėjimų' });
        await interaction.reply({ embeds: [embed] });
    }
}
