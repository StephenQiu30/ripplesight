// Package diagnostic provides bounded, read-only probes. No probe starts monitoring.
package diagnostic

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"sync"
	"time"
)

// Settings is deliberately never serialized or logged.
type Settings struct {
	Database, Redis, Kafka, Minio string
	Worker, Scheduler, Agent      string
}

func FromEnv() Settings {
	return Settings{
		Database:  os.Getenv("RIPPLESIGHT_DATABASE_URL"),
		Redis:     os.Getenv("RIPPLESIGHT_REDIS_ADDR"),
		Kafka:     os.Getenv("RIPPLESIGHT_KAFKA_ADDR"),
		Minio:     os.Getenv("RIPPLESIGHT_MINIO_ORIGIN"),
		Worker:    os.Getenv("RIPPLESIGHT_WORKER_ORIGIN"),
		Scheduler: os.Getenv("RIPPLESIGHT_SCHEDULER_ORIGIN"),
		Agent:     os.Getenv("RIPPLESIGHT_AGENT_ORIGIN"),
	}
}

type Check struct {
	Name  string `json:"name" required:"true" enum:"postgresql,redis,kafka,minio,worker,scheduler,agent,pi,agent_database,model"`
	State string `json:"state" required:"true" enum:"online,offline,unconfigured,unknown"`
}

type Heartbeat struct {
	Service string `json:"service" required:"true" enum:"api,worker,scheduler"`
	Status  string `json:"status" required:"true" enum:"up"`
}

type Report struct {
	Service   string  `json:"service" required:"true" enum:"api,worker,scheduler"`
	CheckedAt string  `json:"checked_at" required:"true" format:"date-time"`
	Code      string  `json:"code" required:"true" enum:"READY,NOT_READY"`
	Checks    []Check `json:"checks" required:"true"`
}

func Diagnose(ctx context.Context, settings Settings, service string) Report {
	checks := Inspect(ctx, settings, service)
	result := Report{Service: service, CheckedAt: time.Now().UTC().Format(time.RFC3339), Code: "READY", Checks: checks}
	for _, c := range checks {
		if c.State != "online" {
			result.Code = "NOT_READY"
			break
		}
	}
	return result
}

// Inspect runs independent checks concurrently and returns a stable order even on timeout.
func Inspect(parent context.Context, cfg Settings, service string) []Check {
	ctx, cancel := context.WithTimeout(parent, 3*time.Second)
	defer cancel()
	type probe struct {
		name, target string
		run          func(context.Context, string) bool
	}
	probes := []probe{
		{"postgresql", cfg.Database, probeDatabase},
		{"redis", cfg.Redis, probeRedis},
		{"kafka", cfg.Kafka, probeKafka},
		{"minio", cfg.Minio, probeMinio},
	}
	if service == "api" {
		for _, p := range []struct{ name, origin string }{{"worker", cfg.Worker}, {"scheduler", cfg.Scheduler}} {
			probes = append(probes, probe{p.name, p.origin, func(ctx context.Context, origin string) bool { return Live(ctx, origin, p.name) }})
		}
	}
	var wg sync.WaitGroup
	checks := make([]Check, len(probes))
	for i, p := range probes {
		wg.Go(func() {
			state := "unconfigured"
			if p.target != "" {
				state = "offline"
				if p.run(ctx, p.target) {
					state = "online"
				}
			}
			checks[i] = Check{Name: p.name, State: state}
		})
	}
	var agent []Check
	if service == "api" {
		wg.Go(func() { agent = agentChecks(ctx, cfg.Agent) })
	}
	wg.Wait()
	return append(checks, agent...)
}

var probeClient = &http.Client{
	Timeout:       2500 * time.Millisecond,
	Transport:     &http.Transport{MaxIdleConnsPerHost: 2, IdleConnTimeout: 30 * time.Second, MaxResponseHeaderBytes: 8192},
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse },
}

func get(ctx context.Context, origin, path string, dst any) int {
	base, err := url.Parse(origin)
	if err != nil || (base.Scheme != "http" && base.Scheme != "https") || base.Hostname() == "" || base.User != nil ||
		(base.Path != "" && base.Path != "/") || base.RawQuery != "" || base.Fragment != "" {
		return 0
	}
	base.Path = path
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base.String(), nil)
	if err != nil {
		return 0
	}
	resp, err := probeClient.Do(req)
	if err != nil {
		return 0
	}
	defer resp.Body.Close()
	if dst != nil {
		body, err := io.ReadAll(io.LimitReader(resp.Body, 8193))
		if err != nil || len(body) > 8192 || json.Unmarshal(body, dst) != nil {
			return 0
		}
	}
	return resp.StatusCode
}

func Live(ctx context.Context, origin, name string) bool {
	var body Heartbeat
	return get(ctx, origin, "/health/live", &body) == http.StatusOK && body.Service == name && body.Status == "up"
}

func probeMinio(ctx context.Context, origin string) bool {
	return get(ctx, origin, "/minio/health/live", nil) == http.StatusOK
}

func agentChecks(ctx context.Context, origin string) []Check {
	if origin == "" {
		return []Check{{"agent", "unconfigured"}, {"pi", "unknown"}, {"agent_database", "unknown"}, {"model", "unknown"}}
	}
	checks := []Check{{"agent", "offline"}, {"pi", "unknown"}, {"agent_database", "unknown"}, {"model", "unknown"}}
	var data struct{ Service, Pi, Database, Model, Code string }
	status := get(ctx, origin, "/health/ready", &data)
	if data.Service != "agent" || !((status == 503 && data.Code == "AGENT_NOT_READY") || (status == 200 && data.Code == "READY")) {
		return checks
	}
	checks[0].State = "online"
	for i, s := range []string{data.Pi, data.Database, data.Model} {
		switch s {
		case "online", "offline", "unconfigured":
			checks[i+1].State = s
		}
	}
	if status != 200 && checks[1].State == "online" && checks[2].State == "online" && checks[3].State == "online" {
		checks[3].State = "unknown"
	}
	return checks
}
