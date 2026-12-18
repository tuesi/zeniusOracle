const path = require('path');
const mongoose = require('mongoose');
const { ChannelType } = require('discord.js');
const AnnouncerState = require('./stateModel');
const { bestRank, rankName } = require('./ranks');

// Announces Kiaušinių likeris news in each server's #kiausiniu-likeris channel, only about that server's members:
// who started playing (with a link to the game), new ranks and a new leader of the server's leaderboard.
// Reads the game's players straight from its database (read-only). Needs EGGNOG_MONGODB_URI, off without it.

const GAME_URL = 'https://kiausiniulikeris.lt';
/** The game's database and players collection (eggnog-backend src/db.ts) */
const GAME_DB = 'eggnog';
const PLAYERS = 'players';
/** Channels whose name starts with this, so "kiausiniu-likeris🥚" matches too */
const CHANNEL_PREFIX = 'kiausiniu-likeris';
const POLL_MS = 60 * 1000;
/** Two players close at the top could swap the lead every minute: announce a new leader at most this often */
const LEADER_COOLDOWN_MS = 10 * 60 * 1000;
const MAX_MESSAGE = 2000;

/** Pictures from the game (eggnog-frontend src/assets/eggnog), one per kind of news */
const image = (file) => path.join(__dirname, 'images', file);
const IMAGES = { started: image('drink.webp'), rankUp: image('wow.webp'), leader: image('rank_up.webp') };

/** Members' names show highlighted, but nobody gets pinged */
const NO_PINGS = { parse: [] };

module.exports = (client) => {
    const uri = process.env.EGGNOG_MONGODB_URI;
    if (!uri) {
        console.log('EGGNOG_MONGODB_URI not set: Kiaušinių likeris announcements are off');
        return;
    }

    const game = mongoose.createConnection(uri, { dbName: GAME_DB });
    game.on('error', (e) => console.log('Kiaušinių likeris database error:', e.message));

    /** Servers whose full member list was loaded once; the cache is kept up to date by Discord events after that */
    const membersLoaded = new Set();
    /** Servers already described in the log since this start */
    const logged = new Set();
    let running = false;

    async function poll() {
        if (running) return;
        running = true;
        try {
            await game.asPromise();
            for (const guild of client.guilds.cache.values()) {
                try {
                    await announceIn(guild);
                } catch (e) {
                    console.log(`Kiaušinių likeris announcements failed in ${guild.name}:`, e.message);
                }
            }
        } catch (e) {
            console.log('Kiaušinių likeris announcements failed:', e.message);
        } finally {
            running = false;
        }
    }

    async function announceIn(guild) {
        const channel = guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name.startsWith(CHANNEL_PREFIX));
        if (!channel) return;

        if (!membersLoaded.has(guild.id)) {
            await guild.members.fetch();
            membersLoaded.add(guild.id);
        }
        const memberIds = guild.members.cache.filter((m) => !m.user.bot).map((m) => m.id);
        const players = await game.db
            .collection(PLAYERS)
            .find({ _id: { $in: memberIds } }, { projection: { total: 1, bestRank: 1 } })
            .toArray();

        let state = await AnnouncerState.findOne({ guildId: guild.id });
        // The first look at a server only remembers where everyone is, or it would announce all of it at once
        const firstLook = !state;
        if (firstLook) state = new AnnouncerState({ guildId: guild.id });

        // Once per start: what the bot sees and remembers for each player, to check against the game
        if (!logged.has(guild.id)) {
            logged.add(guild.id);
            const seenRanks = players.map((p) => `${p._id}: game ${bestRank(p)}, remembered ${state.ranks.get(p._id) ?? '-'}`);
            console.log(`Kiaušinių likeris in ${guild.name} (#${channel.name}), ${players.length} players. ${seenRanks.join('; ')}`);
        }

        const started = [];
        const rankUps = [];
        for (const p of players) {
            const rank = bestRank(p);
            const seen = state.ranks.get(p._id);
            if (seen === undefined) {
                if (!firstLook) started.push(p._id);
                state.ranks.set(p._id, rank);
            } else if (rank > seen) {
                rankUps.push({ userId: p._id, rank });
                state.ranks.set(p._id, rank);
            } else if (rank < seen) {
                // The game's best rank never goes down, so a higher remembered one is stale: an older version of
                // this bot worked ranks out from the total with lower thresholds. Without this, every rank up to
                // the remembered one would pass without a word.
                console.log(`Kiaušinių likeris: ${p._id} remembered at rank ${seen}, the game says ${rank}; corrected`);
                state.ranks.set(p._id, rank);
            }
        }

        let newLeader;
        const leader = players.filter((p) => p.total > 0).sort((a, b) => b.total - a.total)[0];
        if (leader && leader._id !== state.leaderId) {
            const cooledDown = !state.leaderAnnouncedAt || Date.now() - state.leaderAnnouncedAt.getTime() >= LEADER_COOLDOWN_MS;
            if (firstLook) {
                state.leaderId = leader._id;
            } else if (cooledDown) {
                newLeader = { userId: leader._id, previous: state.leaderId };
                state.leaderId = leader._id;
                state.leaderAnnouncedAt = new Date();
            }
        }

        // Saved before sending: should sending fail, the news is skipped rather than repeated every minute
        await state.save();

        // Each kind of news is its own message, with its picture
        const news = [];
        if (started.length) {
            const lines = started.map((userId) => `🥚 <@${userId}> pradėjo gerti Kiaušinių likerį!`);
            news.push({ lines: [...lines, `Prisijunk ir tu: ${GAME_URL}`], image: IMAGES.started });
        }
        if (rankUps.length) {
            const lines = rankUps.map(({ userId, rank }) => `🎖️ <@${userId}> pasiekė rangą **${rankName(rank)}**!`);
            news.push({ lines, image: IMAGES.rankUp });
        }
        if (newLeader) {
            const overtook = newLeader.previous ? ` aplenkė <@${newLeader.previous}> ir` : '';
            const line = `👑 <@${newLeader.userId}>${overtook} dabar pirmauja šio serverio lyderių lentelėje!`;
            news.push({ lines: [line], image: IMAGES.leader });
        }

        if (news.length) {
            console.log(
                `Kiaušinių likeris in ${guild.name}: ${started.length} started, ${rankUps.length} rank-ups, new leader: ${newLeader ? 'yes' : 'no'}`,
            );
        }
        for (const { lines, image } of news) {
            const messages = chunks(lines);
            for (const [i, content] of messages.entries()) {
                // A long list is split; the picture goes with its last part
                const files = i === messages.length - 1 ? [image] : [];
                await channel.send({ content, files, allowedMentions: NO_PINGS });
            }
        }
    }

    client.once('ready', () => {
        poll();
        setInterval(poll, POLL_MS);
    });
};

/** Lines joined into as few messages as fit Discord's length limit */
function chunks(lines) {
    const messages = [];
    let current = '';
    for (const line of lines) {
        if (current && current.length + 1 + line.length > MAX_MESSAGE) {
            messages.push(current);
            current = '';
        }
        current = current ? `${current}\n${line}` : line;
    }
    if (current) messages.push(current);
    return messages;
}
