-- Lets the API change a user's own display name (design docs/designs/display-name-edit.md
-- "DB 設計"). Only the name column is added; email and image stay read only for app_runtime.
GRANT UPDATE ("name") ON "identity"."users" TO app_runtime;
