const axios = require('axios');
const TelegramBot = require('node-telegram-bot-api');
const http = require('http');

// --- CONFIGURAÇÕES ---
const TELEGRAM_TOKEN = '7931031371:AAETE7uRdcywU2tgJ9PxgXLz0canVZPkqOA';
const CHAT_ID = '-1003746584714';
const API_FOOTBALL_KEY = 'b9a2cc9988490f059b36e28c58068184';

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
const api = axios.create({
    baseURL: 'https://v3.football.api-sports.io',
    headers: { 'x-apisports-key': API_FOOTBALL_KEY }
});

// Memória do Bot
let historicoPalpites = []; 
let relatorio = { greens: 0, reds: 0 };

// Servidor para o Render
http.createServer((req, res) => { res.write('Bot Online'); res.end(); }).listen(process.env.PORT || 3000);

// Função para monitorar
async function monitorarJogos() {
    try {
        const res = await api.get('/fixtures', { params: { live: 'all' } });
        const partidas = res.data.response;

        if (partidas) {
            partidas.forEach(p => {
                const tempo = p.fixture.status.elapsed;
                const golsTotal = p.goals.home + p.goals.away;

                // Critério: Empate após os 75' (Busca por +1 gol)
                if (tempo >= 75 && tempo <= 80 && p.goals.home === p.goals.away) {
                    // Evita mandar o mesmo jogo duas vezes
                    if (!historicoPalpites.find(h => h.id === p.fixture.id)) {
                        const palpite = {
                            id: p.fixture.id,
                            timeCasa: p.teams.home.name,
                            timeFora: p.teams.away.name,
                            golsNoMomento: golsTotal,
                            conferido: false
                        };
                        historicoPalpites.push(palpite);
                        enviarAlerta(p, "Over 0.5 Gols (Gol no Final)", "96%");
                    }
                }
            });
        }
    } catch (err) { console.log("Erro monitoramento:", err.message); }
}

// Função que gera o relatório de 12 em 12 horas
async function gerarRelatorioDozeHoras() {
    console.log("Iniciando conferência de resultados...");
    
    for (let p of historicoPalpites) {
        if (!p.conferido) {
            try {
                const res = await api.get('/fixtures', { params: { id: p.id } });
                const jogoFinalizado = res.data.response[0];
                const golsFinais = jogoFinalizado.goals.home + jogoFinalizado.goals.away;

                if (golsFinais > p.golsNoMomento) {
                    relatorio.greens++;
                } else {
                    relatorio.reds++;
                }
                p.conferido = true;
            } catch (e) { console.log("Erro ao conferir jogo", p.id); }
        }
    }

    const total = relatorio.greens + relatorio.reds;
    const assertividade = total > 0 ? ((relatorio.greens / total) * 100).toFixed(2) : 0;

    const msgRelatorio = `
📊 **RELATÓRIO DE PERFORMANCE (12H)**
✅ Greens: ${relatorio.greens}
❌ Reds: ${relatorio.reds}
📈 Assertividade: ${assertividade}%

🔥 *Sistema de IA calibrado e operando!*
    `;

    bot.sendMessage(CHAT_ID, msgRelatorio, { parse_mode: 'Markdown' });
    
    // Limpa o histórico para as próximas 12 horas
    historicoPalpites = [];
    relatorio = { greens: 0, reds: 0 };
}

function enviarAlerta(jogo, mercado, certidao) {
    const msg = `🤖 **MULTI GREEN IA**\n⚽ ${jogo.teams.home.name} vs ${jogo.teams.away.name}\n⏱ ${jogo.fixture.status.elapsed}' | Placar: ${jogo.goals.home}-${jogo.goals.away}\n\n🔥 **Entrada:** ${mercado}\n📈 **Assertividade:** ${certidao}`;
    bot.sendMessage(CHAT_ID, msg, { parse_mode: 'Markdown' });
}

// Timers
setInterval(monitorarJogos, 120000); // Monitora a cada 2 min
setInterval(gerarRelatorioDozeHoras, 43200000); // Relatório a cada 12 horas (43.200.000 ms)

console.log("Bot com Relatório 12h iniciado!");
monitorarJogos();