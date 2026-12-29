-- Run only as the bootstrap administrator of a new, dedicated PostgreSQL cluster.
\set ON_ERROR_STOP on
\getenv business_runtime RIPPLESIGHT_BUSINESS_PASSWORD
\getenv business_migrator RIPPLESIGHT_BUSINESS_MIGRATION_PASSWORD
\getenv agent_runtime RIPPLESIGHT_AGENT_PASSWORD
\getenv agent_migrator RIPPLESIGHT_AGENT_MIGRATION_PASSWORD

BEGIN;
SET LOCAL log_statement = 'none';
SET LOCAL log_min_error_statement = 'panic';
DO $guard$
BEGIN
    IF current_database() <> 'ripplesight'
       AND current_database() !~ '^hotkey_test_[a-z0-9_]+$' THEN
        RAISE EXCEPTION 'Refusing to provision this database';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname IN ('business', 'agent')) THEN
        RAISE EXCEPTION 'Schemas already exist';
    END IF;
END
$guard$;

CREATE ROLE ripplesight_business_runtime LOGIN NOINHERIT PASSWORD :'business_runtime';
CREATE ROLE ripplesight_business_migrator LOGIN NOINHERIT PASSWORD :'business_migrator';
CREATE ROLE ripplesight_agent_runtime LOGIN NOINHERIT PASSWORD :'agent_runtime';
CREATE ROLE ripplesight_agent_migrator LOGIN NOINHERIT PASSWORD :'agent_migrator';

REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO ripplesight_business_runtime, ripplesight_business_migrator,
    ripplesight_agent_runtime, ripplesight_agent_migrator;

CREATE SCHEMA business AUTHORIZATION ripplesight_business_migrator;
CREATE SCHEMA agent AUTHORIZATION ripplesight_agent_migrator;
GRANT USAGE ON SCHEMA business TO ripplesight_business_runtime;
GRANT USAGE ON SCHEMA agent TO ripplesight_agent_runtime;
ALTER ROLE ripplesight_business_runtime IN DATABASE :"DBNAME" SET search_path = business;
ALTER ROLE ripplesight_business_migrator IN DATABASE :"DBNAME" SET search_path = business;
ALTER ROLE ripplesight_agent_runtime IN DATABASE :"DBNAME" SET search_path = agent;
ALTER ROLE ripplesight_agent_migrator IN DATABASE :"DBNAME" SET search_path = agent;
COMMIT;
