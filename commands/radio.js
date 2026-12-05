const { SlashCommandBuilder } = require("@discordjs/builders");
const { createAudioPlayer, createAudioResource, StreamType } = require("@discordjs/voice");
const globalVoiceConnection = require('../utils/voiceConnection');
const fetch = require('node-fetch');

const RADIO_URL = 'https://stream.goldfm.lt/goldfm.mp3';
const audioPlayer = createAudioPlayer();

audioPlayer.on('error', (error) => {
    console.log("Radio player error:", error.message);
});

module.exports = {
    data: new SlashCommandBuilder()
        .setName("radio")
        .setDescription("Groja Gold FM radija voice chate")
        .addBooleanOption(option =>
            option.setName("sustabdyti")
                .setDescription("Sustabdyti radija")
                .setRequired(false)
        ),
    async execute(interaction) {
        const stop = interaction.options.getBoolean("sustabdyti");

        if (stop) {
            audioPlayer.stop(true);
            globalVoiceConnection.leave(interaction.guildId);
            return await interaction.reply({ content: 'Radijas sustabdytas!', ephemeral: true });
        }

        const channel = interaction.member.voice.channel;
        if (!channel) {
            return await interaction.reply({ content: 'Reikia buti voice chate', ephemeral: true });
        }

        await interaction.reply({ content: 'Jungiamas Gold FM...', ephemeral: true });

        try {
            const voiceConnection = await globalVoiceConnection.connect(channel);

            const response = await fetch(RADIO_URL);
            if (!response.ok) {
                throw new Error(`Radio stream returned HTTP ${response.status}`);
            }
            const audioResource = createAudioResource(response.body, { inputType: StreamType.Arbitrary });

            voiceConnection.subscribe(audioPlayer);
            audioPlayer.play(audioResource);
        } catch (e) {
            console.log(e);
            console.log("Radio error");
            await interaction.editReply({ content: 'Nepavyko paleisti radijo.' }).catch(() => { });
        }
    }
}
