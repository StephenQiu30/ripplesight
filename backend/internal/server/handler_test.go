package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/StephenQiu30/ripplesight/backend/internal/diagnostic"
	"github.com/gin-gonic/gin"
)

func read(t *testing.T, r http.Handler, path string, status int) []byte {
	t.Helper()
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	if w.Code != status || w.Body.Len() == 0 {
		t.Fatalf("%s got %d", path, w.Code)
	}
	return w.Body.Bytes()
}

func TestContractMatchesRouter(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := Router("api", diagnostic.Settings{})
	var contract struct {
		OpenAPI string
		Paths   map[string]map[string]struct {
			OperationID string
			Responses   map[string]json.RawMessage
		}
	}
	if err := json.Unmarshal(read(t, r, "/openapi.json", 200), &contract); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(contract.OpenAPI, "3.0.") {
		t.Fatal("invalid version")
	}
	seen := map[string]bool{}
	for _, route := range r.Routes() {
		if route.Path == "/openapi.json" || strings.HasPrefix(route.Path, "/docs") {
			continue
		}
		ops := contract.Paths[route.Path]
		op := ops[strings.ToLower(route.Method)]
		if len(ops) != 1 || op.OperationID == "" || seen[op.OperationID] || op.Responses["200"] == nil {
			t.Fatalf("undocumented operation: %s", route.Path)
		}
		seen[op.OperationID] = true
		if route.Path == "/health/ready" && op.Responses["503"] == nil {
			t.Fatal("not-ready response missing")
		}
	}
	if len(seen) != 3 || len(contract.Paths) != len(seen) {
		t.Fatal("stale or missing contract")
	}
	if !bytes.Contains(read(t, r, "/docs/init.js", 200), []byte("validatorUrl:null")) {
		t.Fatal("external validation enabled")
	}
	for _, path := range []string{"/docs", "/docs/swagger-ui-bundle.js", "/docs/swagger-ui.css"} {
		read(t, r, path, 200)
	}
}

func TestIsolation(t *testing.T) {
	for _, name := range []string{"api", "worker", "scheduler"} {
		r := Router(name, diagnostic.Settings{Database: "not-a-connection"})
		read(t, r, "/health/live", 200)
		body := read(t, r, "/health/ready", 503)
		if !bytes.Contains(body, []byte("NOT_READY")) || bytes.Contains(body, []byte("not-a-connection")) {
			t.Fatal("unsafe status")
		}
		if name == "api" {
			read(t, r, "/api/v1/system/status", 200)
		} else {
			for _, path := range []string{"/api/v1/system/status", "/docs", "/openapi.json"} {
				read(t, r, path, 404)
			}
		}
	}
}

func TestBindAndShutdown(t *testing.T) {
	t.Setenv("RIPPLESIGHT_API_ADDR", "0.0.0.0:8667")
	t.Setenv("RIPPLESIGHT_ALLOW_NETWORK", "")
	if _, err := Address("api"); err == nil {
		t.Error("external bind allowed without opt-in")
	}
	t.Setenv("RIPPLESIGHT_ALLOW_NETWORK", "1")
	if _, err := Address("api"); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	done := make(chan error, 1)
	go func() { done <- serve(ctx, "127.0.0.1:0", http.NotFoundHandler()) }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(time.Second):
		t.Fatal("shutdown timed out")
	}
}
