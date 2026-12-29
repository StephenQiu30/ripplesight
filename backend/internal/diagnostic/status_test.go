package diagnostic

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestUnconfiguredDoesNotDial(t *testing.T) {
	checks := Inspect(t.Context(), Settings{}, "api")
	if len(checks) != 10 {
		t.Fatalf("missing checks: %#v", checks)
	}
	for _, c := range checks {
		if c.State != "unconfigured" && c.State != "unknown" {
			t.Errorf("unexpected state: %+v", c)
		}
	}
}

func TestDependencyCannotSpoofReady(t *testing.T) {
	for _, body := range []string{"", "{}", `{"service":"scheduler","status":"up"}`, `{"service":"worker","status":"down"}`, `{"service":"worker","status":"up"}{}`} {
		t.Run(body, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(body)) }))
			defer srv.Close()
			if Live(t.Context(), srv.URL, "worker") {
				t.Error("malformed or wrong identity accepted")
			}
		})
	}
}

func TestDependencyCancellationAndNoRedirect(t *testing.T) {
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { t.Error("followed redirect") }))
	defer target.Close()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/health/") {
			http.Redirect(w, r, target.URL, http.StatusFound)
			return
		}
		<-r.Context().Done()
	}))
	defer srv.Close()
	if Live(t.Context(), srv.URL, "worker") {
		t.Error("accepted redirect")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 40*time.Millisecond)
	defer cancel()
	if probeMinio(ctx, srv.URL) || ctx.Err() == nil {
		t.Error("probe must honor cancellation")
	}
}
