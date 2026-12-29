-- Email the person asked to vouch, once. The server claims a row by setting told_at, so two runs can't both send.
alter table vouches add column told_at timestamptz;
