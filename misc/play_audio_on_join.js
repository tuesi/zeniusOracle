const { AudioPlayer, entersState, joinVoiceChannel, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus } = require('@discordjs/voice');
const globalVoiceConnection = require('../utils/voiceConnection');

const audioPlayer = new AudioPlayer();

module.exports = (client) => {
    client.on('voiceStateUpdate', async (oldState, newState) => {
        if (!oldState.channelId && (newState.member.user.id === '305028139514593291' || newState.member.user.id === '198493904444588032') && newState.channel) {
            try {
                globalVoiceConnection.checkActivity();
                let audioResource;
                let voiceConnection = globalVoiceConnection.getVoiceConnection();
                if (newState.member.user.id === '305028139514593291') {
                    audioResource = createAudioResource('./assets/as_vel_sugrizau.mp3');
                } else if (newState.member.user.id === '198493904444588032') {
                    audioResource = createAudioResource('./assets/batarke_baigias.mp3');
                }

                voiceConnection = await globalVoiceConnection.connect(newState.channel);

                if (voiceConnection.state.status === VoiceConnectionStatus.Ready) {
                    voiceConnection.subscribe(audioPlayer);
                    audioPlayer.play(audioResource);
                    globalVoiceConnection.setVoiceConnection(voiceConnection);
                    globalVoiceConnection.updateLastInteractionTime();

                    audioPlayer.on("stateChange", (oldState, newState) => {
                        if (newState.status === AudioPlayerStatus.Idle) {
                            //voiceConnection.disconnect();
                            audioPlayer.stop();
                            globalVoiceConnection.updateLastInteractionTime();
                        }
                    });

                    // audioPlayer.on(AudioPlayerStatus.Idle, () => {
                    //     voiceConnection.destroy();
                    // });

                    // voiceConnection.on(VoiceConnectionStatus.Disconnected, () => {
                    //     audioPlayer.stop();
                    //     if (voiceConnection.state.status !== VoiceConnectionStatus.Destroyed) {
                    //         voiceConnection.destroy();
                    //     }
                    // });
                }
            } catch (e) {
                globalVoiceConnection.leave(newState.guild.id);
                console.log(e);
                console.log("Something whent wrong");
            }
        }
    });
}
