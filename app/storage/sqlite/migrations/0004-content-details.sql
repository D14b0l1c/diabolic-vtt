-- What lists search, sort and limit by, in columns, one table for each kind of thing. Never edit this file once released.
-- Each row stands beside a row of definitions and is made from its data by sqlite/details.js; the data stays the source of everything.
-- The collections share these tables: release_id says whose a row is. No collection and no campaign has a table of its own.
-- A pack may hold any data, so a column that a value does not fit stays empty. An upgraded database is filled when it opens.

-- A race a hero or an NPC has, and a subrace with the id of its race.
CREATE TABLE race_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('race', 'subrace')),
  subrace_of TEXT CHECK (subrace_of <> '' AND subrace_of = lower(subrace_of)),
  size TEXT CHECK (size IN ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  speed INTEGER CHECK (speed >= 0),
  darkvision INTEGER CHECK (darkvision >= 0),
  hp_per_level INTEGER CHECK (hp_per_level BETWEEN -100 AND 100),
  PRIMARY KEY (release_id, public_id),
  CHECK (kind = 'subrace' OR subrace_of IS NULL),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE TABLE race_traits (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  name TEXT NOT NULL CHECK (name <> ''),
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES race_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE class_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'class' CHECK (kind = 'class'),
  hit_die INTEGER CHECK (hit_die IN (6, 8, 10, 12)),
  skill_count INTEGER CHECK (skill_count BETWEEN 0 AND 18),
  casting_type TEXT CHECK (casting_type IN ('full', 'half', 'pact')),
  casting_ability TEXT CHECK (casting_ability IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- class: the id of one of the program's classes, or the key of another
CREATE TABLE subclass_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'subclass' CHECK (kind = 'subclass'),
  class TEXT CHECK (class <> '' AND class = lower(class)),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- The features of a class or of a path, in their order, and the level each comes at.
CREATE TABLE class_features (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  level INTEGER CHECK (level BETWEEN 0 AND 20),
  name TEXT NOT NULL CHECK (name <> ''),
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES definitions (release_id, public_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE background_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'background' CHECK (kind = 'background'),
  tool_choices INTEGER CHECK (tool_choices BETWEEN 0 AND 10),
  language_choices INTEGER CHECK (language_choices BETWEEN 0 AND 10),
  feature TEXT CHECK (feature <> ''),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE TABLE feat_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'feat' CHECK (kind = 'feat'),
  prerequisite TEXT CHECK (prerequisite <> ''),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- A rule or a feature has only a name and a text.
CREATE TABLE ability_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'ability' CHECK (kind = 'ability'),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- levels: how many it has, for one that has any
CREATE TABLE condition_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'condition' CHECK (kind = 'condition'),
  levels INTEGER CHECK (levels >= 1),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- level 0 is a cantrip
CREATE TABLE spell_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'spell' CHECK (kind = 'spell'),
  level INTEGER CHECK (level BETWEEN 0 AND 9),
  school TEXT CHECK (school <> '' AND school = lower(school)),
  casting_time TEXT CHECK (casting_time <> ''),
  range TEXT CHECK (range <> ''),
  verbal INTEGER CHECK (verbal IN (0, 1)),
  somatic INTEGER CHECK (somatic IN (0, 1)),
  material INTEGER CHECK (material IN (0, 1)),
  duration TEXT CHECK (duration <> ''),
  concentration INTEGER NOT NULL CHECK (concentration IN (0, 1)),
  ritual INTEGER NOT NULL CHECK (ritual IN (0, 1)),
  damage_type TEXT CHECK (damage_type <> '' AND damage_type = lower(damage_type)),
  attack TEXT CHECK (attack IN ('melee', 'ranged')),
  save TEXT CHECK (save IN ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE INDEX spell_details_level ON spell_details (release_id, level, school);

-- The classes that have a spell on their list.
CREATE TABLE spell_classes (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  class TEXT NOT NULL CHECK (class <> '' AND class = lower(class)),
  PRIMARY KEY (release_id, public_id, class),
  FOREIGN KEY (release_id, public_id) REFERENCES spell_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX spell_classes_class ON spell_classes (release_id, class);

-- A price is in copper pieces, a weight in pounds.
CREATE TABLE item_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'item' CHECK (kind = 'item'),
  cost_copper INTEGER CHECK (cost_copper >= 0),
  weight REAL CHECK (weight >= 0),
  item_group TEXT CHECK (item_group <> ''),
  tool INTEGER NOT NULL CHECK (tool IN (0, 1)),
  pack INTEGER NOT NULL CHECK (pack IN (0, 1)),
  mount_or_vehicle INTEGER NOT NULL CHECK (mount_or_vehicle IN (0, 1)),
  capacity REAL CHECK (capacity >= 0),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- Also for an ordinary item that has a field of a magic one.
CREATE TABLE magic_item_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('magic-item', 'item')),
  type TEXT CHECK (type <> ''),
  category TEXT CHECK (category <> '' AND category = lower(category)),
  attunement INTEGER CHECK (attunement IN (0, 1)),
  charges_max INTEGER CHECK (charges_max >= 0),
  recharge TEXT CHECK (recharge <> ''),
  consumable INTEGER NOT NULL CHECK (consumable IN (0, 1)),
  ac_bonus INTEGER CHECK (ac_bonus BETWEEN -100 AND 100),
  attack_bonus INTEGER CHECK (attack_bonus BETWEEN -100 AND 100),
  damage_bonus INTEGER CHECK (damage_bonus BETWEEN -100 AND 100),
  save_bonus INTEGER CHECK (save_bonus BETWEEN -100 AND 100),
  ability_check_bonus INTEGER CHECK (ability_check_bonus BETWEEN -100 AND 100),
  spell_attack_bonus INTEGER CHECK (spell_attack_bonus BETWEEN -100 AND 100),
  spell_dc_bonus INTEGER CHECK (spell_dc_bonus BETWEEN -100 AND 100),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- More than one when it comes in several strengths.
CREATE TABLE magic_item_rarities (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact', 'varies')),
  PRIMARY KEY (release_id, public_id, rarity),
  FOREIGN KEY (release_id, public_id) REFERENCES magic_item_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX magic_item_rarities_rarity ON magic_item_rarities (release_id, rarity);

CREATE TABLE weapon_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'weapon' CHECK (kind = 'weapon'),
  category TEXT CHECK (category IN ('simple', 'martial')),
  weapon_kind TEXT CHECK (weapon_kind IN ('melee', 'ranged')),
  damage TEXT CHECK (damage <> ''),
  damage_type TEXT CHECK (damage_type <> '' AND damage_type = lower(damage_type)),
  range_normal INTEGER CHECK (range_normal >= 0),
  range_long INTEGER CHECK (range_long >= 0),
  versatile TEXT CHECK (versatile <> ''),
  attack_bonus INTEGER CHECK (attack_bonus BETWEEN -100 AND 100),
  damage_bonus INTEGER CHECK (damage_bonus BETWEEN -100 AND 100),
  cost_copper INTEGER CHECK (cost_copper >= 0),
  weight REAL CHECK (weight >= 0),
  PRIMARY KEY (release_id, public_id),
  CHECK ((range_normal IS NULL) = (range_long IS NULL) AND range_normal <= range_long),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE TABLE weapon_properties (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  property TEXT NOT NULL CHECK (property <> '' AND property = lower(property)),
  PRIMARY KEY (release_id, public_id, property),
  FOREIGN KEY (release_id, public_id) REFERENCES weapon_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE armor_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'armor' CHECK (kind = 'armor'),
  category TEXT CHECK (category IN ('light', 'medium', 'heavy', 'shield')),
  base_ac INTEGER CHECK (base_ac BETWEEN 0 AND 30),
  dex TEXT CHECK (dex IN ('full', 'max2', 'none')),
  strength INTEGER CHECK (strength BETWEEN 0 AND 30),
  stealth_disadvantage INTEGER NOT NULL CHECK (stealth_disadvantage IN (0, 1)),
  ac_bonus INTEGER CHECK (ac_bonus BETWEEN -100 AND 100),
  cost_copper INTEGER CHECK (cost_copper >= 0),
  weight REAL CHECK (weight >= 0),
  PRIMARY KEY (release_id, public_id),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE TABLE effect_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'effect' CHECK (kind = 'effect'),
  duration_kind TEXT CHECK (duration_kind IN ('permanent', 'rounds', 'event', 'turn')),
  rounds INTEGER CHECK (rounds BETWEEN 1 AND 10000),
  event TEXT CHECK (event <> ''),
  PRIMARY KEY (release_id, public_id),
  CHECK (rounds IS NULL OR duration_kind = 'rounds'),
  CHECK (event IS NULL OR duration_kind = 'event'),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

-- What an effect changes: the kind of change, and the number, roll, damage or entry it is about.
CREATE TABLE effect_operations (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  operation TEXT NOT NULL CHECK (operation <> ''),
  target TEXT CHECK (target <> ''),
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES effect_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

-- What a monster is, which is all the race it has: size, type and tags. Some have a class with a level as well. form says how its numbers
-- are kept; one whose numbers grow with the party has no armor class, hit points or challenge here. The challenge is a fraction: 1/4 is 1 and 4.
CREATE TABLE monster_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'monster' CHECK (kind = 'monster'),
  form TEXT CHECK (form IN ('stat-block', 'levels', 'formula')),
  size TEXT CHECK (size IN ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  type TEXT CHECK (type <> '' AND type = lower(type)),
  tags TEXT CHECK (tags <> ''),
  alignment TEXT CHECK (alignment <> ''),
  class TEXT CHECK (class <> '' AND class = lower(class)),
  class_level INTEGER CHECK (class_level BETWEEN 1 AND 20),
  ac INTEGER CHECK (ac BETWEEN 1 AND 40),
  hp INTEGER CHECK (hp BETWEEN 1 AND 9999),
  hit_dice TEXT CHECK (hit_dice <> ''),
  walk INTEGER CHECK (walk >= 0),
  burrow INTEGER CHECK (burrow >= 0),
  climb INTEGER CHECK (climb >= 0),
  fly INTEGER CHECK (fly >= 0),
  swim INTEGER CHECK (swim >= 0),
  hover INTEGER CHECK (hover IN (0, 1)),
  str INTEGER CHECK (str BETWEEN 1 AND 30),
  dex INTEGER CHECK (dex BETWEEN 1 AND 30),
  con INTEGER CHECK (con BETWEEN 1 AND 30),
  int INTEGER CHECK (int BETWEEN 1 AND 30),
  wis INTEGER CHECK (wis BETWEEN 1 AND 30),
  cha INTEGER CHECK (cha BETWEEN 1 AND 30),
  challenge_num INTEGER CHECK (challenge_num BETWEEN 0 AND 30),
  challenge_den INTEGER CHECK (challenge_den IN (1, 2, 4, 8)),
  xp INTEGER CHECK (xp >= 0),
  blindsight INTEGER CHECK (blindsight >= 0),
  darkvision INTEGER CHECK (darkvision >= 0),
  tremorsense INTEGER CHECK (tremorsense >= 0),
  truesight INTEGER CHECK (truesight >= 0),
  passive_perception INTEGER CHECK (passive_perception >= 0),
  PRIMARY KEY (release_id, public_id),
  CHECK ((challenge_num IS NULL) = (challenge_den IS NULL)),
  CHECK (challenge_den = 1 OR challenge_num = 1),
  CHECK (class_level IS NULL OR class IS NOT NULL),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE INDEX monster_details_type ON monster_details (release_id, type);

-- Its traits, actions, reactions and legendary actions in their order. level: from which level it has one that comes later.
CREATE TABLE monster_features (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  section TEXT NOT NULL CHECK (section IN ('trait', 'action', 'bonus action', 'reaction', 'legendary')),
  level INTEGER CHECK (level BETWEEN 0 AND 20),
  name TEXT NOT NULL CHECK (name <> ''),
  PRIMARY KEY (release_id, public_id, position),
  FOREIGN KEY (release_id, public_id) REFERENCES monster_details (release_id, public_id)
) STRICT, WITHOUT ROWID;

-- Somebody with a name of their own (the name of the definition) and a race, perhaps with a class. stats: where their numbers are;
-- monster_id is the key of the monster that has them. An empty column is something nobody has written down.
CREATE TABLE npc_details (
  release_id TEXT NOT NULL,
  public_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'npc' CHECK (kind = 'npc'),
  race TEXT CHECK (race <> ''),
  class TEXT CHECK (class <> '' AND class = lower(class)),
  level INTEGER CHECK (level BETWEEN 1 AND 20),
  role TEXT CHECK (role <> ''),
  size TEXT CHECK (size IN ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  type TEXT CHECK (type <> '' AND type = lower(type)),
  alignment TEXT CHECK (alignment <> ''),
  ac INTEGER CHECK (ac BETWEEN 1 AND 40),
  hp INTEGER CHECK (hp BETWEEN 1 AND 9999),
  stats TEXT CHECK (stats IN ('stat-block', 'sheet', 'monster')),
  monster_id TEXT CHECK (monster_id <> ''),
  PRIMARY KEY (release_id, public_id),
  CHECK (level IS NULL OR class IS NOT NULL),
  CHECK (monster_id IS NULL OR stats = 'monster'),
  FOREIGN KEY (release_id, public_id, kind) REFERENCES definitions (release_id, public_id, kind)
) STRICT, WITHOUT ROWID;

CREATE INDEX npc_details_race ON npc_details (release_id, race COLLATE NOCASE);

-- That the rows of a release are all there, and by which version of sqlite/details.js they were made. While this line is there they cannot
-- change. They are made from the definitions and can be made again: that takes the line away first.
CREATE TABLE release_details (
  release_id TEXT PRIMARY KEY REFERENCES releases,
  format INTEGER NOT NULL CHECK (format >= 1)
) STRICT, WITHOUT ROWID;
CREATE TRIGGER release_details_update BEFORE UPDATE ON release_details
BEGIN SELECT RAISE(ABORT, 'the details of a release are made again, not changed'); END;

CREATE TRIGGER race_details_insert BEFORE INSERT ON race_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER race_details_update BEFORE UPDATE ON race_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER race_details_delete BEFORE DELETE ON race_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER race_traits_insert BEFORE INSERT ON race_traits WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER race_traits_update BEFORE UPDATE ON race_traits
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER race_traits_delete BEFORE DELETE ON race_traits WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_details_insert BEFORE INSERT ON class_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_details_update BEFORE UPDATE ON class_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_details_delete BEFORE DELETE ON class_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER subclass_details_insert BEFORE INSERT ON subclass_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER subclass_details_update BEFORE UPDATE ON subclass_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER subclass_details_delete BEFORE DELETE ON subclass_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_features_insert BEFORE INSERT ON class_features WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_features_update BEFORE UPDATE ON class_features
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER class_features_delete BEFORE DELETE ON class_features WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER background_details_insert BEFORE INSERT ON background_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER background_details_update BEFORE UPDATE ON background_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER background_details_delete BEFORE DELETE ON background_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER feat_details_insert BEFORE INSERT ON feat_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER feat_details_update BEFORE UPDATE ON feat_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER feat_details_delete BEFORE DELETE ON feat_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER ability_details_insert BEFORE INSERT ON ability_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER ability_details_update BEFORE UPDATE ON ability_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER ability_details_delete BEFORE DELETE ON ability_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER condition_details_insert BEFORE INSERT ON condition_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER condition_details_update BEFORE UPDATE ON condition_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER condition_details_delete BEFORE DELETE ON condition_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_details_insert BEFORE INSERT ON spell_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_details_update BEFORE UPDATE ON spell_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_details_delete BEFORE DELETE ON spell_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_classes_insert BEFORE INSERT ON spell_classes WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_classes_update BEFORE UPDATE ON spell_classes
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER spell_classes_delete BEFORE DELETE ON spell_classes WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER item_details_insert BEFORE INSERT ON item_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER item_details_update BEFORE UPDATE ON item_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER item_details_delete BEFORE DELETE ON item_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_details_insert BEFORE INSERT ON magic_item_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_details_update BEFORE UPDATE ON magic_item_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_details_delete BEFORE DELETE ON magic_item_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_rarities_insert BEFORE INSERT ON magic_item_rarities WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_rarities_update BEFORE UPDATE ON magic_item_rarities
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER magic_item_rarities_delete BEFORE DELETE ON magic_item_rarities WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_details_insert BEFORE INSERT ON weapon_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_details_update BEFORE UPDATE ON weapon_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_details_delete BEFORE DELETE ON weapon_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_properties_insert BEFORE INSERT ON weapon_properties WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_properties_update BEFORE UPDATE ON weapon_properties
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER weapon_properties_delete BEFORE DELETE ON weapon_properties WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER armor_details_insert BEFORE INSERT ON armor_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER armor_details_update BEFORE UPDATE ON armor_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER armor_details_delete BEFORE DELETE ON armor_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_details_insert BEFORE INSERT ON effect_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_details_update BEFORE UPDATE ON effect_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_details_delete BEFORE DELETE ON effect_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_operations_insert BEFORE INSERT ON effect_operations WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_operations_update BEFORE UPDATE ON effect_operations
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER effect_operations_delete BEFORE DELETE ON effect_operations WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_details_insert BEFORE INSERT ON monster_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_details_update BEFORE UPDATE ON monster_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_details_delete BEFORE DELETE ON monster_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_features_insert BEFORE INSERT ON monster_features WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_features_update BEFORE UPDATE ON monster_features
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER monster_features_delete BEFORE DELETE ON monster_features WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER npc_details_insert BEFORE INSERT ON npc_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = NEW.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER npc_details_update BEFORE UPDATE ON npc_details
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
CREATE TRIGGER npc_details_delete BEFORE DELETE ON npc_details WHEN EXISTS (SELECT 1 FROM release_details WHERE release_id = OLD.release_id)
BEGIN SELECT RAISE(ABORT, 'the details of a release do not change'); END;
