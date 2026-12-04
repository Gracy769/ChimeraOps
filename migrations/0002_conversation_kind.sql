-- Persist the conversation kind and work id so restored conversations keep their real type.
ALTER TABLE conversations ADD COLUMN kind TEXT;
ALTER TABLE conversations ADD COLUMN work_id TEXT;
