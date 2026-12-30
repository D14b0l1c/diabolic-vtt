-- What a DM keeps is private until they mark it as shared with the other DMs of this server (docs/shared-homebrew.md). owner says whose a
-- thing of the builders' library is; without one it is the server's own DM's.
-- Never edit this file once released: a change is a new, higher-numbered file.
ALTER TABLE library_entries ADD COLUMN shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0, 1));
-- Until now this only repeated what the author's file said, and granted nothing. From here on it is the keeper's own word and lets other DMs
-- read and use the collection, so nothing that was written before may count as that.
UPDATE content_sources SET sharing = 'private' WHERE source_type = 'homebrew';
