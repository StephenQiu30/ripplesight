package diagnostic

import (
	"context"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

func TestDatabaseScope(t *testing.T) {
	u := url.URL{Scheme: "postgresql", Host: "localhost", Path: "/hotkey", User: url.User("ripplesight_business_runtime")}
	if allowedDatabase(u.String()) {
		t.Fatal("legacy database admitted")
	}
	u.Path = "/hotkey_test_one"
	if !allowedDatabase(u.String()) {
		t.Fatal("isolated database not admitted")
	}
	u.RawQuery = "options=override"
	if allowedDatabase(u.String()) {
		t.Fatal("session override admitted")
	}
	u.RawQuery = ""
	u.User = url.User("ripplesight_agent_runtime")
	if allowedDatabase(u.String()) {
		t.Fatal("cross-domain role admitted")
	}
}

func TestIntegrationRuntime(t *testing.T) {
	dsn, ok := os.LookupEnv("RIPPLESIGHT_TEST_DATABASE_URL")
	if !ok {
		t.Skip("run scripts/check-isolation.mjs to supply an isolated database")
	}
	u, err := url.Parse(dsn)
	if err != nil || !strings.HasPrefix(u.Path, "/hotkey_test_") || u.Hostname() != "127.0.0.1" || !allowedDatabase(dsn) {
		t.Fatal("refusing unsafe test target")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Second)
	defer cancel()
	if !probeDatabase(ctx, dsn) {
		t.Fatal("database privileges failed")
	}
}
