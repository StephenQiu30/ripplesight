// Package server hosts the read-only probes shared by the Go entry points.
package server

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/StephenQiu30/ripplesight/backend/internal/diagnostic"
)

type handler struct {
	service  string
	settings diagnostic.Settings
}

// @Title Process liveness
// @OperationId getLiveness
// @Resource system
// @Success 200 object diagnostic.Heartbeat "Process responding"
// @Route /health/live [get]
func (h handler) live(c *gin.Context) {
	c.JSON(http.StatusOK, diagnostic.Heartbeat{Service: h.service, Status: "up"})
}

// @Title Dependency readiness
// @OperationId getReadiness
// @Resource system
// @Success 200 object diagnostic.Report "Dependencies available"
// @Failure 503 object diagnostic.Report "Missing or unavailable dependencies"
// @Route /health/ready [get]
func (h handler) ready(c *gin.Context) {
	report := diagnostic.Diagnose(c.Request.Context(), h.settings, h.service)
	status := http.StatusOK
	if report.Code != "READY" {
		status = http.StatusServiceUnavailable
	}
	c.JSON(status, report)
}

// @Title Instance diagnostics
// @OperationId getSystemStatus
// @Resource system
// @Success 200 object diagnostic.Report "Snapshot including unavailable dependencies"
// @Route /api/v1/system/status [get]
func (h handler) status(c *gin.Context) {
	c.JSON(http.StatusOK, diagnostic.Diagnose(c.Request.Context(), h.settings, h.service))
}

func Router(name string, settings diagnostic.Settings) *gin.Engine {
	r := gin.New()
	if err := r.SetTrustedProxies(nil); err != nil {
		panic(err)
	}
	r.Use(gin.CustomRecoveryWithWriter(nil, func(c *gin.Context, _ any) { c.AbortWithStatus(http.StatusInternalServerError) }), func(c *gin.Context) {
		c.Header("Cache-Control", "no-store")
		c.Header("X-Content-Type-Options", "nosniff")
		c.Next()
	})
	h := handler{name, settings}
	r.GET("/health/live", h.live)
	r.GET("/health/ready", h.ready)
	if name == "api" {
		r.GET("/api/v1/system/status", h.status)
		documentation(r)
	}
	return r
}
