const path = require('path');
const mongoose = require('mongoose');
const { ChannelType } = require('discord.js');
const AnnouncerState = require('./stateModel');
const { bestRank } = require('./ranks');

// Announces Kiaušinių likeris news in each server's #kiausiniu-likeris channel, only about that server's members:
// who started playing (with a link to the game), who overtook whom, and a new leader of the server's leaderboard.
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
/** Two players close together could pass each other every minute: the same two are announced at most this often */
const OVERTAKE_COOLDOWN_MS = 10 * 60 * 1000;
const MAX_MESSAGE = 2000;

/** Pictures from the game (eggnog-frontend src/assets/eggnog), one per kind of news */
const image = (file) => path.join(__dirname, 'images', file);
const IMAGES = { started: image('drink.webp'), overtake: image('wow.webp'), leader: image('rank_up.webp') };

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

        // Who's new: everyone seen is remembered (with their rank, though new ranks aren't announced: too many)
        const started = [];
        for (const p of players) {
            if (!state.ranks.has(p._id) && !firstLook) started.push(p._id);
            state.ranks.set(p._id, bestRank(p));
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

        const overtakes = findOvertakes(state, players, firstLook, newLeader);

        // Saved before sending: should sending fail, the news is skipped rather than repeated every minute
        await state.save();

        // Each kind of news is its own message, with its picture
        const news = [];
        if (started.length) {
            const lines = started.map((userId) => `🥚 <@${userId}> pradėjo gerti Kiaušinių likerį!`);
            news.push({ lines: [...lines, `Prisijunk ir tu: ${GAME_URL}`], image: IMAGES.started });
        }
        // Whoever took the lead gets one message for it, naming everyone they passed on the way
        const leaderPassed = newLeader && overtakes.find((o) => o.userId === newLeader.userId);
        const others = overtakes.filter((o) => o !== leaderPassed);
        const mentions = (ids) => listOf(ids.map((id) => `<@${id}>`));
        if (others.length) {
            const lines = others.map(({ userId, passed, place }) => `🏁 <@${userId}> aplenkė ${mentions(passed)}! Dabar **${place}** vieta.`);
            news.push({ lines, image: IMAGES.overtake });
        }
        if (newLeader) {
            const passed = [newLeader.previous, ...(leaderPassed?.passed ?? [])].filter(Boolean);
            const overtook = passed.length ? ` aplenkė ${mentions(passed)} ir` : '';
            const line = `👑 <@${newLeader.userId}>${overtook} dabar pirmauja šio serverio lyderių lentelėje!`;
            news.push({ lines: [line], image: IMAGES.leader });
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

/**
 * Who passed whom on this server's leaderboard (by total) since the last look: for each player, the ones who
 * were ahead of them then and are behind now. Remembers the order for next time. Overtaking the leader is left
 * to the new-leader message when there is one, and the same two players are announced at most once in
 * OVERTAKE_COOLDOWN_MS, however often they swap.
 */
function findOvertakes(state, players, firstLook, newLeader) {
    const now = Date.now();
    const ranking = players
        .filter((p) => p.total > 0)
        .sort((a, b) => b.total - a.total)
        .map((p) => p._id);
    const before = new Map((state.order ?? []).map((id, i) => [id, i]));
    state.order = ranking;

    // Forget pairs whose quiet time is over
    for (const [pair, at] of state.overtakes) if (now - at.getTime() >= OVERTAKE_COOLDOWN_MS) state.overtakes.delete(pair);
    if (firstLook) return [];

    const overtakes = [];
    ranking.forEach((userId, i) => {
        if (!before.has(userId)) return;
        const passed = ranking.slice(i + 1).filter((other) => {
            if (!before.has(other) || before.get(other) > before.get(userId)) return false;
            if (newLeader && newLeader.userId === userId && newLeader.previous === other) return false;
            return !state.overtakes.has(pairKey(userId, other));
        });
        if (!passed.length) return;
        for (const other of passed) state.overtakes.set(pairKey(userId, other), new Date(now));
        overtakes.push({ userId, passed, place: i + 1 });
    });
    return overtakes;
}

/** The same key whichever of the two passed the other */
function pairKey(a, b) {
    return a < b ? `${a}_${b}` : `${b}_${a}`;
}

/** "A", "A ir B", "A, B ir C" */
function listOf(items) {
    return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} ir ${items.at(-1)}`;
}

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
