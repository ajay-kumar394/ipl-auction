-- ============================================================
-- IPL AUCTION SYSTEM — COMPLETE DATABASE SCHEMA
-- All monetary values stored as BIGINT in LAKHS
-- ₹100 Cr = 10000 | ₹2 Cr = 200 | ₹20L = 20
-- ============================================================

-- ============================================================
-- 1. ROOMS
-- ============================================================
CREATE TABLE rooms (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code  text UNIQUE NOT NULL,
  host_id    uuid NOT NULL REFERENCES auth.users(id),
  status     text NOT NULL DEFAULT 'waiting'
               CHECK (status IN ('waiting', 'auctioning', 'ended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. ROOM PLAYERS
-- ============================================================
CREATE TABLE room_players (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code   text NOT NULL REFERENCES rooms(room_code) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id),
  player_name text NOT NULL,
  franchise   text NOT NULL,
  is_host     boolean NOT NULL DEFAULT false,
  joined_at   timestamptz NOT NULL DEFAULT now(),

  UNIQUE (room_code, franchise),   -- no duplicate franchises per room
  UNIQUE (room_code, user_id)      -- one seat per user per room
);

CREATE INDEX idx_room_players_room_code ON room_players(room_code);

-- ============================================================
-- 3. TEAM PURSE
-- ============================================================
CREATE TABLE team_purse (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code       text NOT NULL REFERENCES rooms(room_code) ON DELETE CASCADE,
  franchise       text NOT NULL,
  remaining_purse bigint NOT NULL DEFAULT 10000
                    CHECK (remaining_purse >= 0),   -- DB-level guard: no negative purse
  user_id         uuid NOT NULL REFERENCES auth.users(id),

  UNIQUE (room_code, franchise)
);

CREATE INDEX idx_team_purse_room_code ON team_purse(room_code);

-- ============================================================
-- 4. AUCTION STATE  (exactly ONE row per room)
-- ============================================================
CREATE TABLE auction_state (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code      text UNIQUE NOT NULL REFERENCES rooms(room_code) ON DELETE CASCADE,
  player_name    text NOT NULL,
  current_bid    bigint NOT NULL DEFAULT 200,      -- ₹2 Cr base price
  last_bidder_id uuid REFERENCES auth.users(id),   -- NULL until first bid
  status         text NOT NULL DEFAULT 'bidding'
                   CHECK (status IN ('bidding', 'sold')),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 5. AUCTION PASSES
-- ============================================================
CREATE TABLE auction_passes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code      text NOT NULL REFERENCES rooms(room_code) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users(id),
  auction_player text NOT NULL,

  UNIQUE (room_code, user_id, auction_player)   -- one pass per user per auctioned player
);

CREATE INDEX idx_auction_passes_room_player ON auction_passes(room_code, auction_player);

-- ============================================================
-- 6. SOLD PLAYERS
-- ============================================================
CREATE TABLE sold_players (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code         text NOT NULL REFERENCES rooms(room_code) ON DELETE CASCADE,
  player_name       text NOT NULL,
  sold_price        bigint NOT NULL,               -- in lakhs
  winning_user_id   uuid NOT NULL REFERENCES auth.users(id),
  winning_franchise text NOT NULL,
  sold_by           text NOT NULL
                      CHECK (sold_by IN ('auto', 'manual')),
  sold_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sold_players_room_code ON sold_players(room_code);


-- ============================================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ============================================================

-- Enable RLS on every table
ALTER TABLE rooms           ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_players    ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_purse      ENABLE ROW LEVEL SECURITY;
ALTER TABLE auction_state   ENABLE ROW LEVEL SECURITY;
ALTER TABLE auction_passes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE sold_players    ENABLE ROW LEVEL SECURITY;

-- ---- ROOMS ----
CREATE POLICY "rooms_select" ON rooms
  FOR SELECT TO authenticated
  USING (true);   -- any authenticated user can see rooms

CREATE POLICY "rooms_insert" ON rooms
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = host_id);

CREATE POLICY "rooms_update" ON rooms
  FOR UPDATE TO authenticated
  USING (auth.uid() = host_id);

-- ---- ROOM PLAYERS ----
CREATE POLICY "room_players_select" ON room_players
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "room_players_insert" ON room_players
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "room_players_delete" ON room_players
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ---- TEAM PURSE ----
CREATE POLICY "team_purse_select" ON team_purse
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "team_purse_insert" ON team_purse
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "team_purse_update" ON team_purse
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.room_code = team_purse.room_code
        AND rooms.host_id = auth.uid()
    )
    OR auth.uid() = user_id
  );

-- ---- AUCTION STATE ----
CREATE POLICY "auction_state_select" ON auction_state
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "auction_state_insert" ON auction_state
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.room_code = auction_state.room_code
        AND rooms.host_id = auth.uid()
    )
  );

CREATE POLICY "auction_state_update" ON auction_state
  FOR UPDATE TO authenticated
  USING (true);   -- RPC functions handle authorization logic

-- ---- AUCTION PASSES ----
CREATE POLICY "auction_passes_select" ON auction_passes
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "auction_passes_insert" ON auction_passes
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "auction_passes_delete" ON auction_passes
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.room_code = auction_passes.room_code
        AND rooms.host_id = auth.uid()
    )
  );

-- ---- SOLD PLAYERS ----
CREATE POLICY "sold_players_select" ON sold_players
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "sold_players_insert" ON sold_players
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM rooms
      WHERE rooms.room_code = sold_players.room_code
        AND rooms.host_id = auth.uid()
    )
    OR auth.uid() = winning_user_id
  );


-- ============================================================
-- 8. REALTIME PUBLICATION
-- ============================================================
-- Enable realtime for all tables that the frontend subscribes to.
-- Supabase requires tables to be added to the "supabase_realtime" publication.

ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE room_players;
ALTER PUBLICATION supabase_realtime ADD TABLE team_purse;
ALTER PUBLICATION supabase_realtime ADD TABLE auction_state;
ALTER PUBLICATION supabase_realtime ADD TABLE auction_passes;
ALTER PUBLICATION supabase_realtime ADD TABLE sold_players;
