const { EmbedBuilder } = require("@discordjs/builders");

/**
 * Replies with a green TOP embed. rows: [{ userId, name, value }], already sorted.
 * Shows current server names; people who left keep the name saved last time.
 */
async function replyTopList(interaction, title, rows) {
    const members = await interaction.guild.members
        .fetch({ user: rows.map(r => r.userId) })
        .catch(() => null);
    // An embed field holds at most 1024 characters
    let list = '';
    rows.forEach((r, i) => {
        const name = members?.get(r.userId)?.displayName ?? (r.name || 'Nežinomas');
        const line = `${i + 1}. ${name} - ${r.value}`;
        if (list.length + line.length + 9 <= 1024) list += line + '\n';
    });
    const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle(title)
        .addFields({ name: 'TOP', value: '```' + list + '```' });
    await interaction.reply({ embeds: [embed] });
}

module.exports = { replyTopList };
