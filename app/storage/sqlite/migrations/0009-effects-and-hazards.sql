-- What a thing gives or takes, in columns, for an entry of any kind; and the hazards, rules and texts that had no table of their own.
-- Never edit this file once released: a change is a new, higher-numbered file. It touches no table of a game.
-- The rows are made from the data of a definition by sqlite/details.js, like those of 0004. An upgraded database is filled when it opens.

-- A poison, a disease, a trap or a madness: how it starts, how it is found and taken away, and the saving throw against it. The difficulty is
-- a number, or in dc_rule the words of one that grows. What it does is in definition_effects.
CREATE TABLE hazard_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('poison', 'disease', 'trap', 'madness')),
  type TEXT CHECK (type <> '' AND type = lower(type)),
  cost_copper INTEGER CHECK (cost_copper >= 0),
  starts TEXT CHECK (starts <> ''),
  lasts TEXT CHECK (lasts <> ''),
  detect TEXT CHECK (detect <> ''),
  disarm TEXT CHECK (disarm <> ''),
  save TEXT CHECK (save IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  dc INTEGER CHECK (dc BETWEEN 1 AND 40),
  dc_rule TEXT CHECK (dc_rule <> ''),
  PRIMARY KEY (release_id, public_id),
  CHECK (dc IS NULL OR dc_rule IS NULL),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- What has no place among the rules of the game: a mechanic that a campaign made up, and a text that is only story.
CREATE TABLE campaign_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('mechanic', 'lore')),
  item_group TEXT CHECK (item_group <> ''),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- One row for each thing an entry does. operation: the kind of change (app/engine/content-effects.js OPERATIONS). An empty column is something
-- nobody has written down. choose: how many of the subjects are chosen; empty when all of them count. source_file: the file that says it.
CREATE TABLE definition_effects (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  operation TEXT NOT NULL CHECK (operation <> ''),
  name TEXT CHECK (name <> ''),
  stage TEXT CHECK (stage <> ''),
  min_level INTEGER CHECK (min_level BETWEEN 0 AND 20),
  target TEXT CHECK (target <> ''),
  category TEXT CHECK (category <> ''),
  choose INTEGER CHECK (choose >= 1),
  mode TEXT CHECK (mode IN ('advantage', 'disadvantage', 'resistance', 'immunity', 'vulnerability')),
  amount INTEGER CHECK (amount BETWEEN -1000 AND 1000),
  dice TEXT CHECK (dice <> ''),
  dice_times TEXT CHECK (dice_times <> ''),
  plus TEXT CHECK (plus <> ''),
  action TEXT CHECK (action IN ('none', 'action', 'bonus action', 'reaction', 'minute')),
  range_feet INTEGER CHECK (range_feet >= 0),
  uses INTEGER CHECK (uses >= 1),
  recharge TEXT CHECK (recharge <> ''),
  charges INTEGER CHECK (charges >= 1),
  save TEXT CHECK (save IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  save_dc INTEGER CHECK (save_dc BETWEEN 1 AND 40),
  save_dc_rule TEXT CHECK (save_dc_rule <> ''),
  save_half INTEGER CHECK (save_half IN (0, 1)),
  duration_kind TEXT CHECK (duration_kind IN ('instant', 'permanent', 'rounds', 'event', 'turn')),
  rounds INTEGER CHECK (rounds >= 1),
  event TEXT CHECK (event <> ''),
  concentration INTEGER CHECK (concentration IN (0, 1)),
  used_up INTEGER CHECK (used_up IN (0, 1)),
  stacks TEXT CHECK (stacks IN ('cumulative', 'unique', 'replace')),
  lowest INTEGER,
  highest INTEGER,
  applies_when TEXT CHECK (applies_when <> ''),
  words TEXT CHECK (words <> ''),
  source_file TEXT CHECK (source_file <> ''),
  PRIMARY KEY (release_id, public_id, position),
  CHECK (rounds IS NULL OR duration_kind = 'rounds'),
  FOREIGN KEY (release_id, public_id) REFERENCES definitions (release_id, public_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX definition_effects_operation ON definition_effects (release_id, operation);

-- What it is about: a number (ability.str, ac), a roll, a kind of damage, a condition, a skill, a spell or a feature.
CREATE TABLE definition_effect_subjects (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  subject TEXT NOT NULL CHECK (subject <> ''),
  PRIMARY KEY (release_id, public_id, position, subject),
  FOREIGN KEY (release_id, public_id, position) REFERENCES definition_effects (release_id, public_id, position)
) STRICT, WITHOUT ROWID;
CREATE INDEX definition_effect_subjects_subject ON definition_effect_subjects (release_id, subject);

-- What it becomes at a higher level. An empty column stays as it was.
CREATE TABLE definition_effect_levels (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 20),
  amount INTEGER CHECK (amount BETWEEN -1000 AND 1000),
  dice TEXT CHECK (dice <> ''),
  uses INTEGER CHECK (uses >= 0),
  range_feet INTEGER CHECK (range_feet >= 0),
  targets INTEGER CHECK (targets >= 0),
  words TEXT CHECK (words <> ''),
  PRIMARY KEY (release_id, public_id, position, level),
  FOREIGN KEY (release_id, public_id, position) REFERENCES definition_effects (release_id, public_id, position)
) STRICT, WITHOUT ROWID;

CREATE TRIGGER hazard_details_insert BEFORE INSERT ON hazard_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER hazard_details_update BEFORE UPDATE ON hazard_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER hazard_details_delete BEFORE DELETE ON hazard_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER campaign_details_insert BEFORE INSERT ON campaign_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER campaign_details_update BEFORE UPDATE ON campaign_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER campaign_details_delete BEFORE DELETE ON campaign_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effects_insert BEFORE INSERT ON definition_effects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effects_update BEFORE UPDATE ON definition_effects
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effects_delete BEFORE DELETE ON definition_effects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_subjects_insert BEFORE INSERT ON definition_effect_subjects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_subjects_update BEFORE UPDATE ON definition_effect_subjects
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_subjects_delete BEFORE DELETE ON definition_effect_subjects WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_levels_insert BEFORE INSERT ON definition_effect_levels WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_levels_update BEFORE UPDATE ON definition_effect_levels
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER definition_effect_levels_delete BEFORE DELETE ON definition_effect_levels WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
