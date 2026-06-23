/** Modos Carreira e Torneio */
const STORAGE_KEY = 'stoner_weeds_save';

export const CAREER_OPPONENTS = [
  { id: 0, name: 'Zé do Café', difficulty: 'easy', desc: 'Aprendiz do balcão', prize: 50 },
  { id: 1, name: 'Marina Verde', difficulty: 'easy', desc: 'Fuma e erra tacada', prize: 75 },
  { id: 2, name: 'Rasta Bill', difficulty: 'medium', desc: 'Veterano da mesa 2', prize: 100 },
  { id: 3, name: 'DJ Kush', difficulty: 'medium', desc: 'Groove na sinuca', prize: 150 },
  { id: 4, name: 'Lady Haze', difficulty: 'medium', desc: 'Rainha do coffee shop', prize: 200 },
  { id: 5, name: 'Big Smoke', difficulty: 'hard', desc: 'Hustler da esquina', prize: 300 },
  { id: 6, name: 'Professor Green', difficulty: 'hard', desc: 'Geometria da tacada', prize: 400 },
  { id: 7, name: 'The Dealer', difficulty: 'hard', desc: 'Chefe final do lounge', prize: 1000 },
];

export const TOURNAMENT_ROUNDS = [
  { name: 'Oitavas', opponents: ['Rookie', 'Buzzer', 'Mellow', 'Chill'] },
  { name: 'Quartas', opponents: ['Stoner', 'Haze'] },
  { name: 'Semi', opponents: ['Pro'] },
  { name: 'Final', opponents: ['Champion'] },
];

const TOURNAMENT_DIFF = ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'];

export class SaveData {
  constructor() {
    this.coins = 0;
    this.careerLevel = 0;
    this.wins = 0;
    this.losses = 0;
    this.tournamentsWon = 0;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) Object.assign(this, JSON.parse(raw));
    } catch { /* ignore */ }
  }

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      coins: this.coins,
      careerLevel: this.careerLevel,
      wins: this.wins,
      losses: this.losses,
      tournamentsWon: this.tournamentsWon,
    }));
  }

  recordWin(coins = 0) {
    this.wins++;
    this.coins += coins;
    this.save();
  }

  recordLoss() {
    this.losses++;
    this.save();
  }

  advanceCareer() {
    if (this.careerLevel < CAREER_OPPONENTS.length - 1) {
      this.careerLevel++;
      this.save();
    }
  }

  isOpponentUnlocked(id) {
    return id <= this.careerLevel;
  }
}

export class Tournament {
  constructor() {
    this.reset();
  }

  reset() {
    this.round = 0;
    this.match = 0;
    this.bracket = this._generateBracket();
    this.eliminated = false;
    this.won = false;
  }

  _generateBracket() {
    const names = ['Você', 'Rookie', 'Buzzer', 'Mellow', 'Chill', 'Stoner', 'Haze', 'Champion'];
    // Embaralhar oponentes (exceto jogador na pos 0)
    const opponents = names.slice(1).sort(() => Math.random() - 0.5);
    return ['Você', ...opponents];
  }

  getCurrentMatch() {
    if (this.eliminated || this.won) return null;
    const matchIndex = this.round * 2 + this.match;
    const diffIndex = Math.min(this.round * 2 + this.match, TOURNAMENT_DIFF.length - 1);
    const opponentSlot = matchIndex + 1;
    const opponentName = this.bracket[opponentSlot] || 'Oponente';

    return {
      round: this.round,
      roundName: ['Oitavas', 'Quartas', 'Semi', 'Final'][this.round] || 'Final',
      opponent: opponentName,
      difficulty: TOURNAMENT_DIFF[diffIndex],
      matchIndex,
    };
  }

  onWin() {
    this.match++;
    if (this.match >= 1) {
      this.round++;
      this.match = 0;
    }
    if (this.round >= 3) {
      this.won = true;
    }
  }

  onLoss() {
    this.eliminated = true;
  }

  getProgress() {
    return {
      round: this.round,
      roundName: ['Oitavas', 'Quartas', 'Semi', 'Final'][Math.min(this.round, 3)],
      eliminated: this.eliminated,
      won: this.won,
    };
  }
}
