-- Run explicitly with psql -v ON_ERROR_STOP=1 as the business migrator.
BEGIN;
DO $guard$
BEGIN
    IF current_user <> 'ripplesight_business_migrator' OR current_schema IS DISTINCT FROM 'business'
       OR (current_database() <> 'ripplesight' AND current_database() !~ '^hotkey_test_[a-z0-9_]+$') THEN
        RAISE EXCEPTION 'Unexpected migration identity or database';
    END IF;
END
$guard$;
REVOKE ALL ON SCHEMA business FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE USAGE ON TYPES FROM PUBLIC;
COMMIT;
