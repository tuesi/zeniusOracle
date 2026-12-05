const {
    joinVoiceChannel,
    entersState,
    getVoiceConnection: getGuildVoiceConnection,
    VoiceConnectionStatus,
    AudioPlayerStatus,
} = require('@discordjs/voice');

const DISCONNECT_TIMEOUT = 5 * 60 * 1000;
const ACTIVITY_CHECK_INTERVAL = 30 * 1000;
const CONNECT_TIMEOUT = 20 * 1000;

let voiceConnection = null;
let lastInteractionTime = Date.now();
let activityTimer = null;

function setVoiceConnection(connection) {
    voiceConnection = connection;
}

function getVoiceConnection() {
    return voiceConnection ?? null;
}

function updateLastInteractionTime() {
    lastInteractionTime = Date.now();
}

function isPlaying(connection) {
    const player = connection?.state.subscription?.player;
    return player?.state.status === AudioPlayerStatus.Playing
        || player?.state.status === AudioPlayerStatus.Buffering;
}

// Joins (or moves to) the given voice channel and waits until audio can be sent.
async function connect(channel) {
    const connection = joinVoiceChannel({
        channelId: channel.id,
        guildId: channel.guild.id,
        adapterCreator: channel.guild.voiceAdapterCreator,
    });

    try {
        await entersState(connection, VoiceConnectionStatus.Ready, CONNECT_TIMEOUT);
    } catch (e) {
        leave(channel.guild.id);
        throw e;
    }

    voiceConnection = connection;
    updateLastInteractionTime();
    checkActivity();
    return connection;
}

// Stops whatever is playing and leaves the voice channel.
function leave(guildId) {
    const connection = voiceConnection ?? (guildId ? getGuildVoiceConnection(guildId) : null);
    if (connection && connection.state.status !== VoiceConnectionStatus.Destroyed) {
        connection.state.subscription?.player.stop(true);
        connection.destroy();
    }
    voiceConnection = null;
    clearInterval(activityTimer);
    activityTimer = null;
}

// Leaves after DISCONNECT_TIMEOUT without activity. Audio that is still playing (e.g. radio) counts as activity.
function checkActivity() {
    if (activityTimer) return;
    activityTimer = setInterval(() => {
        if (!voiceConnection || voiceConnection.state.status === VoiceConnectionStatus.Destroyed) {
            voiceConnection = null;
            clearInterval(activityTimer);
            activityTimer = null;
            return;
        }
        if (isPlaying(voiceConnection)) {
            updateLastInteractionTime();
            return;
        }
        if (Date.now() - lastInteractionTime >= DISCONNECT_TIMEOUT) {
            leave();
        }
    }, ACTIVITY_CHECK_INTERVAL);
}

// Leaves the voice channel as soon as no real users are left in it.
function leaveWhenChannelEmpty(client) {
    client.on('voiceStateUpdate', (oldState, newState) => {
        const botChannel = oldState.guild.members.me?.voice.channel;
        if (!botChannel) return;
        // Only react to someone leaving (or moving out of) the bot's channel.
        if (oldState.channelId !== botChannel.id || newState.channelId === botChannel.id) return;

        const usersLeft = botChannel.members.filter(member => !member.user.bot).size;
        if (usersLeft === 0) {
            leave(botChannel.guild.id);
        }
    });
}

module.exports = {
    setVoiceConnection,
    getVoiceConnection,
    checkActivity,
    updateLastInteractionTime,
    connect,
    leave,
    leaveWhenChannelEmpty,
};
