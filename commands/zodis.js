const { SlashCommandBuilder } = require("@discordjs/builders");
const ZodisModel = require('../models/zodisModel');
const { MAX_GUESSES, dayNumber, wordFor, findWord, plain, squares } = require('../games/zodis');
const { todayInLithuania, dayBefore } = require('../utils/lithuaniaDay');

const isOver = (guesses, answer) => guesses.includes(answer) || guesses.length >= MAX_GUESSES;

/** What only the player sees: their guesses with letters. word: the answer with its Lithuanian letters */
function privateBoard(guesses, word) {
    const answer = plain(word);
    const lines = guesses.map(g => `${squares(g, answer).join('')} \`${[...g.toUpperCase()].join(' ')}\``);
    if (guesses.includes(answer)) {
        lines.push(`Atspėjai, tai **${word.toUpperCase()}**! Sugrįžk rytoj.`);
    } else if (guesses.length >= MAX_GUESSES) {
        lines.push(`Neatspėjai, žodis buvo **${word.toUpperCase()}**. Bandyk rytoj!`);
    } else {
        const letters = [...new Set(guesses.join(''))].sort();
        const list = found => letters.filter(l => answer.includes(l) === found).join(' ').toUpperCase();
        if (list(true)) lines.push(`✅ Yra: ${list(true)}`);
        if (list(false)) lines.push(`❌ Nėra: ${list(false)}`);
        lines.push(`Liko spėjimų: ${MAX_GUESSES - guesses.length}. Spėk su \`/zodis spejimas:\``);
    }
    return lines.join('\n');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName("zodis")
        .setDescription("Atspėk dienos žodį iš 5 raidžių per 6 spėjimus")
        .addStringOption(option =>
            option.setName("spejimas")
                .setDescription("Žodis iš 5 raidžių, be lietuviškų raidžių (š = s)")
                .setRequired(false)),
    async execute(interaction) {
        const { guildId, user } = interaction;
        const tell = content => interaction.reply({ content, ephemeral: true });
        if (!guildId) return tell('Sita komanda veikia tik serveryje!');

        const today = todayInLithuania();
        const doc = await ZodisModel.findOne({ userId: user.id }).lean();
        const word = doc?.day === today ? doc.answer : wordFor(today);
        const answer = plain(word);
        const before = doc?.day === today ? doc.guesses.map(plain) : [];
        const text = interaction.options.getString('spejimas');

        if (!text || isOver(before, answer)) {
            const yesterdays = doc?.day === dayBefore(today) ? doc.answer : wordFor(dayBefore(today));
            const yesterday = dayNumber(today) > 1 ? `\nVakar žodis buvo **${yesterdays.toUpperCase()}**.` : '';
            return tell(privateBoard(before, word) + yesterday);
        }

        const guess = findWord(text);
        if (!guess) return tell('Tokio 5 raidžių žodžio nežinau, spėjimas neskaičiuojamas.');

        const guesses = [...before, guess];
        const won = guess === answer;
        const name = interaction.member?.displayName ?? user.username;
        const set = { name, day: today, answer: word, guesses };
        const inc = { played: 0, totalGuesses: 0 };
        // A game left unfinished on an earlier day counts as not solved
        if (doc && doc.day !== today && !isOver(doc.guesses.map(plain), plain(doc.answer))) {
            inc.played += 1;
            inc.totalGuesses += MAX_GUESSES + 1;
        }
        if (isOver(guesses, answer)) {
            inc.played += 1;
            inc.totalGuesses += won ? guesses.length : MAX_GUESSES + 1;
            set.streak = !won ? 0 : doc?.lastWin === dayBefore(today) ? doc.streak + 1 : 1;
            if (won) set.lastWin = today;
        }

        // Only if no other guess was saved in the meantime
        const saved = await ZodisModel.updateOne(
            { userId: user.id, ...(doc && { day: doc.day, guesses: doc.guesses }) },
            doc ? { $set: set, $inc: inc } : { $setOnInsert: { ...set, ...inc } },
            { upsert: !doc }
        ).catch(e => {
            if (e.code === 11000) return null; // a parallel first guess already created it
            throw e;
        });
        if (!saved || (saved.matchedCount === 0 && !saved.upsertedCount) || (!doc && !saved.upsertedCount)) {
            return tell('Per greitai! Pabandyk dar kartą.');
        }

        await tell(privateBoard(guesses, word));
        if (isOver(guesses, answer)) {
            const grid = guesses.map(g => squares(g, answer).join('')).join('\n');
            const result = {
                content: `**Žodis #${dayNumber(today)}**: <@${user.id}> ${won ? guesses.length : 'X'}/${MAX_GUESSES}\n${grid}`,
                allowedMentions: { parse: [] }
            };
            // A follow-up would show the player a preview of their private guesses above the result,
            // so it is only used where the bot may not write in the channel
            await interaction.channel.send(result).catch(() => interaction.followUp(result));
        }
    }
}
