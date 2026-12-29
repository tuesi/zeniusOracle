const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX_GUESSES = 6;
const FIRST_DAY = '2026-12-29';

const readList = file => fs.readFileSync(path.join(__dirname, '../lists/zodis', file), 'utf8').trim().split('\n');
const answers = readList('atsakymai.txt');
const allowed = new Set(readList('spejimai.txt'));

/** "žodis" -> "zodis" */
const plain = word => word.normalize('NFD').replace(/\p{M}/gu, '');
const byPlain = new Map();
for (const word of allowed) {
    byPlain.set(plain(word), [...(byPlain.get(plain(word)) ?? []), word]);
}

/** Žodis #1 is FIRST_DAY */
function dayNumber(day) {
    return Math.round((Date.parse(day) - Date.parse(FIRST_DAY)) / (24 * 60 * 60 * 1000)) + 1;
}

/**
 * The word for a day, the same on all servers. No word repeats until all were used. The order depends
 * on the bot's secret key, because the word list itself is public on GitHub.
 * (group: only for old games, from when each server had its own word)
 */
function wordFor(day, group = 'all') {
    const order = word => crypto.createHmac('sha256', process.env.DISCORD_KEY).update(`${group}:${word}`).digest('hex');
    const sorted = answers.map(word => [order(word), word]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const n = sorted.length;
    return sorted[((dayNumber(day) % n) + n) % n][1];
}

/** Words the typed text can mean: itself, or if typed without Lithuanian letters, the ones it matches */
function findWords(text) {
    const word = text.trim().normalize('NFC').toLowerCase();
    if (allowed.has(word)) return [word];
    return word === plain(word) ? byPlain.get(word) ?? [] : [];
}

/** The coloured squares for a guess, as an array */
function squares(guess, answer) {
    const result = Array(5).fill('⬛');
    const left = [...answer];
    [...guess].forEach((letter, i) => {
        if (letter === answer[i]) {
            result[i] = '🟩';
            left[i] = null;
        }
    });
    [...guess].forEach((letter, i) => {
        const at = left.indexOf(letter);
        if (result[i] === '⬛' && at !== -1) {
            result[i] = '🟨';
            left[at] = null;
        }
    });
    return result;
}

module.exports = { MAX_GUESSES, dayNumber, wordFor, findWords, squares };
