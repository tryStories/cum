const { Client, GatewayIntentBits, REST, Routes } = require('discord.js');
const mysql = require('mysql2/promise');
const config = require('./config.json');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

let db;

async function connectDB() {
    try {
        db = await mysql.createConnection({
            host: config.db.host,
            user: config.db.user,
            password: config.db.password,
            database: config.db.database
        });
        console.log('Polaczono z baza danych!');
    } catch (err) {
        console.error('Blad polaczenia z baza danych:', err);
    }
}

const commands = [
    {
        name: 'link',
        description: 'Połącz swoje konto w grze z kontem Discord',
        options: [
            {
                name: 'kod',
                description: 'Podaj 6-znakowy kod wygenerowany w MTA',
                type: 3,
                required: true,
            }
        ]
    }
];

client.once('ready', async () => {
    console.log(`Zalogowano jako ${client.user.tag}`);
    await connectDB();
    
    const rest = new REST({ version: '10' }).setToken(config.token);
    try {
        console.log('Rejestrowanie komend slash (/)...');
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        console.log('Pomyślnie zarejestrowano komendy!');
    } catch (error) {
        console.error('Blad podczas rejestracji komend:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'link') {
        const code = interaction.options.getString('kod');

        if (!db) {
            await interaction.reply({ content: 'Bot nie jest połączony z bazą danych.', ephemeral: true });
            return;
        }

        try {
            const [rows] = await db.query('SELECT login FROM jbb_discord_links WHERE link_code = ?', [code]);
            
            if (rows.length === 0) {
                await interaction.reply({ content: 'Podany kod jest nieprawidłowy lub nie istnieje. Wygeneruj nowy kod w panelu F1 -> Ustawienia -> Konto.', ephemeral: true });
                return;
            }

            const login = rows[0].login;
            const discordId = interaction.user.id;
            const avatarUrl = interaction.user.displayAvatarURL({ extension: 'png', size: 256 });

            await db.query('UPDATE jbb_discord_links SET discord_id = ?, avatar_url = ?, link_code = NULL WHERE login = ?', [discordId, avatarUrl, login]);

            await interaction.reply({ content: `✅ Twoje konto MTA (**${login}**) zostało pomyślnie połączone z Discordem! Możesz teraz wejść w grze do F1 -> Ustawienia -> Konto i kliknąć "Odśwież Avatar".`, ephemeral: true });

        } catch (error) {
            console.error('Blad SQL:', error);
            await interaction.reply({ content: 'Wystąpił błąd po stronie bazy danych.', ephemeral: true });
        }
    }
});

client.login(config.token);
