// Command cli checks local process liveness or inspects configured dependencies.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"time"

	"github.com/StephenQiu30/ripplesight/backend/internal/diagnostic"
)

func main() { os.Exit(run(os.Args[1:])) }

func run(args []string) int {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	if len(args) == 1 && args[0] == "status" {
		report := diagnostic.Diagnose(ctx, diagnostic.FromEnv(), "api")
		if err := json.NewEncoder(os.Stdout).Encode(report); err != nil {
			return 1
		}
		if report.Code != "READY" {
			return 1
		}
		return 0
	}
	if len(args) == 3 && args[0] == "live" {
		switch args[1] {
		case "api", "agent", "scheduler", "worker":
			if diagnostic.Live(ctx, args[2], args[1]) {
				return 0
			}
			return 1
		}
	}
	fmt.Fprintln(os.Stderr, "usage: cli status | cli live <service> <origin>")
	return 2
}
