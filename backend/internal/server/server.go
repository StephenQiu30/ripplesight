package server

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/StephenQiu30/ripplesight/backend/internal/diagnostic"
	"github.com/gin-gonic/gin"
)

func Address(name string) (string, error) {
	addr := os.Getenv("RIPPLESIGHT_" + strings.ToUpper(name) + "_ADDR")
	if addr == "" {
		addr = map[string]string{"api": "127.0.0.1:8667", "worker": "127.0.0.1:8669", "scheduler": "127.0.0.1:8670"}[name]
	}
	host, port, err := net.SplitHostPort(addr)
	n, e := strconv.Atoi(port)
	ip := net.ParseIP(host)
	if err != nil || e != nil || n < 1 || n > 65535 || ip == nil || (!ip.IsLoopback() && os.Getenv("RIPPLESIGHT_ALLOW_NETWORK") != "1") {
		return "", errors.New("invalid or unauthorized bind address")
	}
	return addr, nil
}

func Run(name string) {
	gin.SetMode(gin.ReleaseMode)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	addr, err := Address(name)
	if err == nil {
		err = serve(ctx, addr, Router(name, diagnostic.FromEnv()))
	}
	if err != nil {
		slog.Error("server_failed", "service", name)
		stop()
		os.Exit(1)
	}
}

func serve(ctx context.Context, addr string, handler http.Handler) error {
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second, WriteTimeout: 8 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 16384}
	done := make(chan error, 1)
	go func() { done <- srv.Serve(listener) }()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		grace, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := srv.Shutdown(grace); err != nil {
			_ = srv.Close()
			return err
		}
		if err := <-done; !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	}
}
