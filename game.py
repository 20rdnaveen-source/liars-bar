"""Liar's Bar - game engine. Pure logic, no networking."""
import random

CARD_TYPES = ["King", "Queen", "Ace"]
JOKER = "Joker"
HAND_SIZE = 5
CHAMBERS = 6
MAX_PLAY = 3
MIN_PLAYERS = 2
MAX_PLAYERS = 6
BOT_NAMES = ["Fox", "Bear", "Wolf", "Crow", "Snake", "Hawk", "Shark", "Tiger"]


class GameError(Exception):
    """A rule violation or bad request; the message is safe to show players."""


def deck_config(n):
    """(copies of each King/Queen/Ace, jokers) for n players.
    Nothing changes up to 4 players; 5 and 6 get bigger decks."""
    if n <= 4:
        return 6, 2
    if n == 5:
        return 8, 3
    return 10, 4


def is_valid(card, table):
    return card == table or card == JOKER


class Seat:
    def __init__(self, sid, name, is_bot=False, token=None):
        self.id = sid
        self.name = name
        self.is_bot = is_bot
        self.token = token
        self.connected = not is_bot
        self.aggression = random.uniform(0.1, 0.9)
        self.reset()

    def reset(self):
        self.alive = True
        self.hand = []
        self.start_hand = []
        self.bullet = random.randrange(CHAMBERS)
        self.pulls = 0

    def pull(self):
        hit = self.pulls == self.bullet
        self.pulls += 1
        return hit

    @property
    def risk(self):
        return 1 / (CHAMBERS - self.pulls)


class Game:
    def __init__(self, code):
        self.code = code
        self.seats = []
        self.next_id = 0
        self.host = None
        self.phase = "lobby"  # lobby | playing | reveal | over
        self.round_no = 0
        self.table = None
        self.current = None
        self.last_play = None  # {"by": seat_id, "cards": [...]}
        self.result = None
        self.winner = None
        self.next_starter = None
        self.log = []
        self.seq = 0  # bumps on every logged event

    # ------------------------------------------------------------ helpers
    def say(self, msg):
        self.seq += 1
        self.log.append(msg)
        self.log = self.log[-80:]

    def seat(self, sid):
        for s in self.seats:
            if s.id == sid:
                return s
        raise GameError("No such player.")

    def find_token(self, token):
        if not token:
            return None
        for s in self.seats:
            if s.token == token:
                return s
        return None

    def alive_seats(self):
        return [s for s in self.seats if s.alive]

    def next_alive(self, idx):
        n = len(self.seats)
        i = (idx + 1) % n
        while not self.seats[i].alive:
            i = (i + 1) % n
        return i

    def unique_name(self, name):
        base = (name or "Player").strip()[:16] or "Player"
        used = {s.name.lower() for s in self.seats}
        n, i = base, 2
        while n.lower() in used:
            n = f"{base} {i}"
            i += 1
        return n

    # --------------------------------------------------------------- lobby
    def add_seat(self, name, is_bot=False, token=None):
        if self.phase != "lobby":
            raise GameError("The game has already started.")
        if len(self.seats) >= MAX_PLAYERS:
            raise GameError("The room is full (6 players max).")
        seat = Seat(self.next_id, self.unique_name(name), is_bot, token)
        self.next_id += 1
        self.seats.append(seat)
        if self.host is None and not is_bot:
            self.host = seat.id
        return seat

    def add_bot(self):
        used = {s.name for s in self.seats}
        pool = [n for n in BOT_NAMES if n not in used] or ["Bot"]
        return self.add_seat(random.choice(pool), is_bot=True)

    def remove_seat(self, sid):
        if self.phase != "lobby":
            raise GameError("Players can only be removed in the lobby.")
        self.seats = [s for s in self.seats if s.id != sid]
        if self.host == sid:
            humans = [s for s in self.seats if not s.is_bot]
            self.host = humans[0].id if humans else None

    def start(self):
        """Start the game (from the lobby) or a rematch (after a game ends)."""
        if self.phase not in ("lobby", "over"):
            raise GameError("The game is already running.")
        if self.phase == "over":  # drop humans who left, keep everyone else
            host_seat = self.seat(self.host) if self.host is not None else None
            self.seats = [s for s in self.seats if s.is_bot or s.connected]
            if host_seat not in self.seats:
                humans = [s for s in self.seats if not s.is_bot]
                host_seat = humans[0] if humans else None
        else:
            host_seat = self.seat(self.host)
        if len(self.seats) < MIN_PLAYERS:
            raise GameError("You need at least 2 players. Add a bot or invite a friend.")
        for i, s in enumerate(self.seats):
            s.id = i
            s.reset()
        self.next_id = len(self.seats)
        self.host = host_seat.id if host_seat else None
        self.round_no = 0
        self.winner = None
        self.result = None
        self.log = []
        per, jok = deck_config(len(self.seats))
        self.say(f"The game begins. Deck: {per} Kings, {per} Queens, {per} Aces and {jok} Jokers.")
        self.start_round(random.randrange(len(self.seats)))

    # --------------------------------------------------------------- rounds
    def start_round(self, starter):
        self.round_no += 1
        self.table = random.choice(CARD_TYPES)
        per, jok = deck_config(len(self.seats))
        deck = [c for c in CARD_TYPES for _ in range(per)] + [JOKER] * jok
        random.shuffle(deck)
        for s in self.alive_seats():
            s.hand = [deck.pop() for _ in range(HAND_SIZE)]
            s.start_hand = list(s.hand)
        for s in self.seats:
            if not s.alive:
                s.hand, s.start_hand = [], []
        self.last_play = None
        self.result = None
        self.current = starter
        self.phase = "playing"
        self.say(f"Round {self.round_no}: the table card is {self.table}.")

    def must_call(self, seat):
        return self.last_play is not None and not seat.hand

    def play(self, sid, indexes):
        if self.phase != "playing":
            raise GameError("You can't play right now.")
        seat = self.seat(sid)
        if self.current != seat.id:
            raise GameError("It's not your turn.")
        if self.must_call(seat):
            raise GameError("You're out of cards. You must call Liar.")
        try:
            idx = [int(i) for i in indexes]
        except (TypeError, ValueError):
            raise GameError("Pick cards from your hand.")
        if not 1 <= len(idx) <= MAX_PLAY or len(set(idx)) != len(idx):
            raise GameError(f"Play between 1 and {MAX_PLAY} different cards.")
        if any(i < 0 or i >= len(seat.hand) for i in idx):
            raise GameError("That card isn't in your hand.")
        cards = [seat.hand[i] for i in idx]
        for i in sorted(idx, reverse=True):
            seat.hand.pop(i)
        self.last_play = {"by": seat.id, "cards": cards}
        n = len(cards)
        self.say(f"{seat.name} puts down {n} card{'s' if n != 1 else ''} as {self.table}"
                 f"{'s' if n != 1 else ''}.")
        self.current = self.next_alive(seat.id)

    def call(self, sid):
        if self.phase != "playing":
            raise GameError("You can't call right now.")
        caller = self.seat(sid)
        if self.current != caller.id:
            raise GameError("It's not your turn.")
        if self.last_play is None:
            raise GameError("There's nothing to call yet. Play a card first.")
        accused = self.seat(self.last_play["by"])
        cards = self.last_play["cards"]
        lying = any(not is_valid(c, self.table) for c in cards)
        loser = accused if lying else caller
        died = loser.pull()
        if died:
            loser.alive = False
        self.result = {
            "caller": caller.id, "accused": accused.id, "cards": cards,
            "lying": lying, "loser": loser.id, "died": died, "pull": loser.pulls,
        }
        self.say(f"{caller.name} calls Liar on {accused.name}: "
                 f"{', '.join(cards)}. {'A lie' if lying else 'The truth'}.")
        self.say(f"{loser.name} pulls the trigger: "
                 f"{'BANG, eliminated.' if died else 'click, survives.'}")
        if len(self.alive_seats()) <= 1:
            self.winner = self.alive_seats()[0].id
            self.say(f"{self.alive_seats()[0].name} is the last one standing.")
        else:
            self.next_starter = loser.id if loser.alive else self.next_alive(loser.id)
        self.phase = "reveal"

    def advance(self):
        """Leave the reveal screen: start the next round or end the game."""
        if self.phase != "reveal":
            return
        if self.winner is not None:
            self.phase = "over"
        else:
            self.start_round(self.next_starter)

    # ----------------------------------------------------------------- bots
    def bot_should_call(self, seat):
        n = len(self.last_play["cards"])
        per, jok = deck_config(len(self.seats))
        valid_total = per + jok
        mine = sum(1 for c in seat.start_hand if is_valid(c, self.table))
        v = valid_total - mine
        u = sum(per for _ in CARD_TYPES) + jok - len(seat.start_hand)
        if v < n:
            return True
        p_true = 1.0
        for i in range(n):
            p_true *= max(v - i, 0) / max(u - i, 1)
        threshold = 0.30 + 0.25 * seat.aggression + random.uniform(-0.05, 0.05)
        threshold -= 0.05 * seat.pulls
        return p_true < threshold

    def bot_pick(self, seat):
        valid = [i for i, c in enumerate(seat.hand) if is_valid(c, self.table)]
        invalid = [i for i, c in enumerate(seat.hand) if not is_valid(c, self.table)]
        cap = min(MAX_PLAY, len(seat.hand))

        def pick(pool, k):
            return random.sample(pool, max(1, min(k, len(pool), cap)))

        if not invalid:
            return pick(valid, random.choice([1, 1, 2]))
        if not valid:
            ks = [1, 1, 2, 2, 3] if seat.aggression > 0.5 else [1, 1, 2]
            return pick(invalid, random.choice(ks))
        if random.random() < 0.25 + 0.4 * seat.aggression:
            return pick(invalid, random.choice([1, 1, 2]))
        return pick(valid, random.choice([1, 1, 2]))

    def is_bot_turn(self):
        if self.phase != "playing" or self.current is None:
            return False
        s = self.seats[self.current]
        return s.is_bot or not s.connected

    def bot_act(self):
        """Take the current seat's turn if it belongs to a bot (or an absent player)."""
        if not self.is_bot_turn():
            return
        s = self.seats[self.current]
        if self.last_play and (not s.hand or self.bot_should_call(s)):
            self.call(s.id)
        else:
            self.play(s.id, self.bot_pick(s))

    # ---------------------------------------------------------------- state
    def public_state(self, viewer):
        per, jok = deck_config(max(len(self.seats), 2))
        me = viewer if viewer is not None else None
        out = {
            "code": self.code, "phase": self.phase, "host": self.host,
            "you": me.id if me else None,
            "hand": list(me.hand) if me and self.phase != "lobby" else [],
            "round": self.round_no, "table": self.table, "seq": self.seq,
            "deck": {"per_type": per, "jokers": jok, "size": per * 3 + jok},
            "current": self.current,
            "must_call": bool(me and self.phase == "playing" and self.current == me.id
                              and self.must_call(me)),
            "seats": [{
                "id": s.id, "name": s.name, "bot": s.is_bot, "connected": s.connected or s.is_bot,
                "alive": s.alive, "cards": len(s.hand), "pulls": s.pulls,
                "risk": round(s.risk, 3) if s.alive else 0,
            } for s in self.seats],
            "last_play": ({"by": self.last_play["by"], "count": len(self.last_play["cards"])}
                          if self.last_play else None),
            "result": self.result if self.phase in ("reveal", "over") else None,
            "winner": self.winner,
            "log": self.log[-40:],
        }
        return out
