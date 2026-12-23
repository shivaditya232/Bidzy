# Bidzy

[![CI](https://github.com/shivaditya232/Bidzy/actions/workflows/ci.yml/badge.svg)](https://github.com/shivaditya232/Bidzy/actions/workflows/ci.yml)

**Run an IPL-style player auction with your friends, live.** Create a room, share the code, and every team bids with its own paddle against a ticking clock. Every player you win drops into your Playing XI, which stays secret until the hammer falls on the last lot.

**▶ Live app: [bidzy-kappa.vercel.app](https://bidzy-kappa.vercel.app)**

The server runs on a free plan that sleeps when nobody is around, so the first visit can take up to a minute to wake it. To try an auction alone, host in one browser and join with two more accounts in others: it needs at least two teams.

![The auction board: Virat Kohli on the block, Bengaluru leading at ₹14.75 Cr, Mumbai's paddle and XI](docs/screenshots/board.jpg)

## Features

- **Rooms with invite codes.** The creator hosts; friends join with an invite link or a 6-letter code as one of the 10 IPL franchises (or as custom teams with their own name and colour). Many auctions run at the same time, each in its own room.
- **Real IPL 2026 squads.** The host deals in any of 274 players in one tap, grouped into sets (Marquee, Batters, Spinners...). 98 come with Wikimedia Commons photos, each credited to its photographer.
- **The live auction.** One lot at a time, with a server-side clock that every bid resets and price steps that grow with the price. Teams get a paddle that thrusts on a bid, then the gavel with SOLD or UNSOLD, plus a live bid feed. Sounds are synthesised in the browser with Web Audio, so there are no audio files.
- **IPL rules, enforced by the server.** Squads of 19 to 25 with 5 to 8 overseas players, and a purse reserve so you can't bid so much that you can't fill a minimum squad.
- **Your Playing XI.** Arrange your XI during the auction by dragging team-coloured cards, with backups for any position and at most 4 overseas starters. Every XI stays secret until the auction ends, then the results page flips the team sheets to reveal them.
- **Host screen.** Set the purse, clock and rules, manage sets and players (photo upload with in-browser crop), then run the room with a live leaderboard.
- **History.** Starting a new round archives the old one, with every squad and price.
- **Phones too.** On a small screen a bid bar slides up when the paddle scrolls out of view, and your XI shows as a strip.

| Host screen | Your XI | Results |
| --- | --- | --- |
| ![Host screen with the lot, the bid clock and the teams' purses](docs/screenshots/host.jpg) | ![Arranging the XI with team-coloured cards](docs/screenshots/xi-builder.jpg) | ![Every team's Playing XI revealed after the auction](docs/screenshots/results-xi.jpg) |

<p align="center"><img src="docs/screenshots/phone.jpg" alt="The board on a phone, with the bid bar at the bottom" width="300"></p>

## What happens when two teams bid at the same moment?

Both requests arrive with the same price in mind, say ₹2.20 Cr. A naive server reads the auction, checks the bid in Node and writes it back. If two requests land in that gap, both "win", and one silently overwrites the other. Node being single-threaded doesn't help, because the gap sits at every `await`.

Bidzy makes the database the referee. A bid is a single **compare-and-set**: update the auction only if it is still exactly what this request saw.

```js
const updatedSession=await AuctionSession.findOneAndUpdate(
    {
        _id:session._id,
        status:'live',
        currentPlayer:session.currentPlayer,
        currentPrice:session.currentPrice,   // the price this bid was placed against
        timerEndsAt:{$gt:now},               // the clock hasn't run out
        highestBidder:{$ne:memberId}         // you can't outbid yourself
    },
    {$set:{currentPrice:newAmount,highestBidder:memberId,timerEndsAt:nextDeadline}},
    {returnDocument:'after'}
);
if(!updatedSession) return res.status(409).json({message:"You were outbid, try again"});
```

MongoDB applies a single-document update atomically, so exactly one request matches and the other gets a clean "outbid".

```mermaid
sequenceDiagram
    participant M as Mumbai
    participant C as Chennai
    participant S as Server
    participant D as MongoDB
    M->>S: bid (saw ₹2.20 Cr)
    C->>S: bid (saw ₹2.20 Cr)
    S->>D: update if price is still 2.20 → 2.40, Mumbai leads
    S->>D: update if price is still 2.20 → 2.40, Chennai leads
    D-->>S: matched (Mumbai)
    D-->>S: no match (price is now 2.40)
    S-->>M: you lead at ₹2.40 Cr
    S-->>C: 409, you were outbid
```

The same idea guards everything else that must happen exactly once:

- **Closing a lot.** A 1-second loop finalises every room whose clock has run out. Each step claims its work with a conditional update first: freeze the lot, flip the player to sold, then move to the next player. Overlapping ticks or a slow database can't sell a player twice.
- **Paying for a player.** The purse is charged with a conditional `$inc` that only matches if the team can still afford it, so it can never go negative or be charged twice.
- **Starting an auction** (lobby → live), **joining a room** (claiming a free team slot) and **loading the IPL pack** (a lock that expires by itself) are atomic claims too.

The tests fire these at the server in parallel and check the outcome: many simultaneous bids give exactly one winner per price step, a finalize fired many times deducts the purse once, five pack loads at once add each player once, and two rooms bidding at the same time never cross over (`server/tests/concurrency.test.js`, `pack.test.js`).

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser: React 19 + Vite, on Vercel"]
        UI["Lobby · host screen · auction board · results"]
    end
    subgraph Server["Node 22: Express 5 + Socket.IO, on Render"]
        REST["REST API /api"]
        IO["Socket.IO: one channel per room"]
        LOOP["1 s loop: closes lots whose clock ran out"]
    end
    DB[("MongoDB Atlas")]
    UI -- "HTTPS, JSON, JWT" --> REST
    IO -- "bid-placed · next-player · auction-ended" --> UI
    REST --> DB
    LOOP --> DB
    REST -. emits .-> IO
    LOOP -. emits .-> IO
```

- **Rooms scope everything.** A `Membership` holds a user's role, team, purse and XI in one room, and players, sets, the auction session, bids and archived rounds all belong to a room. Roles are per room: the same account can host one auction and bid in another.
- **The server owns the clock.** Clients only display `timerEndsAt`. The loop reads deadlines from the database, so a restart picks up where it left off.
- **Sockets are authenticated.** The JWT is checked in the handshake, and a socket can only join a room its user belongs to. Events go only to that room.

## Tech stack

| Layer | Used |
| --- | --- |
| Client | React 19, Vite, React Router 7, Tailwind CSS 4, Axios, Socket.IO client, Web Audio |
| Server | Node 22, Express 5, Socket.IO 4, Mongoose 9, JWT, bcrypt |
| Database | MongoDB Atlas |
| Quality | node:test (server and client), oxlint, GitHub Actions |
| Hosting | Vercel (client), Render (API), Atlas (database) |

## Run it locally

You need Node 22 and a MongoDB connection string (a free Atlas cluster works).

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Fill in `MONGO_URI` and `JWT_SECRET` in `server/.env` before `npm run dev`. The API runs on http://localhost:5050. Without a Brevo key, password reset emails are printed in this terminal.

Then start the client in a second terminal:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173, make an account, create a room and deal in players from the IPL 2026 pack. An auction needs at least two teams, so join with two more accounts, each in its own browser or private window.

## Tests and CI

```bash
cd server && npm test
```

```bash
cd client && npm test
```

Server tests go through the real controllers and HTTP stack against throwaway databases (`bidzy_test_*`): concurrency, rooms, IPL rules, XI rules, sockets, the IPL pack and security (headers, CORS, rate limits, input checks). Client tests cover the pure logic behind the pages. GitHub Actions runs both on every push, with a fresh MongoDB for the server.

## Security

- Passwords hashed with bcrypt; JWTs hold only the user id and a login version, and roles are looked up per room on every request.
- CORS and sockets only accept the site in `CLIENT_ORIGIN`.
- Password reset by email: links work once, expire in 30 minutes and are stored only as a hash. A reset logs out every other device, and the reply never says whether an account exists.
- Rate limits: logins per IP and email, reset emails per address, sign-ups per IP, bids per team, and an overall ceiling.
- Security headers on every reply; crash details are hidden in production.
- Inputs are checked: only known player fields are saved, ids are validated, and uploaded photos are size- and type-checked.

## Deploying

The live app runs at [bidzy-kappa.vercel.app](https://bidzy-kappa.vercel.app), with its API on Render. To put up your own copy:

- **API on Render.** New → Blueprint → this repo. `render.yaml` sets everything up and generates `JWT_SECRET`; you paste `MONGO_URI` and set `CLIENT_ORIGIN` to the Vercel address, plus `BREVO_API_KEY` and `MAIL_FROM` for password reset emails (a free Brevo account). The free plan sleeps when idle, and the client shows a "waking up the server" notice while it starts.
- **Client on Vercel.** Import the repo with root directory `client`, and set `VITE_API_URL` to the Render address.
- **Database on Atlas.** Allow Render to connect under Network Access.

## Project structure

```
client/src
  pages/        lobby, host screen, auction board, results, history
  components/   board/, host/, xi/, results/, ui/ (paddle, gavel, popups, sounds...)
  utils/        pure logic, unit-tested (bid steps, XI rules, pack picker...)
  api/          axios, socket, server address
server
  controllers/  rooms, players, sets, auction, IPL pack
  middleware/   auth, room roles, rate limits, security
  models/       User, Room, Membership, Player, Set, AuctionSession, Bid, AuctionRound
  utils/        IPL rules, XI rules, photo checks, pack planner
  data/         IPL 2026 squads
  tests/
```

## Credits

- Squads, roles and career numbers: [Wikipedia](https://en.wikipedia.org), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Stats are T20 career numbers, not IPL-only.
- Player photos: [Wikimedia Commons](https://commons.wikimedia.org), credited to each photographer in the app and in `server/data/iplPlayers2026.json`.
- Fonts: Big Shoulders Display and Instrument Sans (SIL Open Font License), self-hosted via Fontsource.
- Team names and colours are used only to label teams; no logos. Bidzy is a fan project, not affiliated with the IPL or the BCCI.

Built by [Shivaditya](https://github.com/shivaditya232).
