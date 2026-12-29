BEGIN;
DO $guard$
BEGIN
    IF current_user <> 'ripplesight_agent_migrator' OR current_schema IS DISTINCT FROM 'agent'
       OR (current_database() <> 'ripplesight' AND current_database() !~ '^hotkey_test_[a-z0-9_]+$') THEN
        RAISE EXCEPTION 'Unexpected migration identity or database';
    END IF;
END
$guard$;
REVOKE ALL ON SCHEMA agent FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE USAGE ON TYPES FROM PUBLIC;
COMMIT;
