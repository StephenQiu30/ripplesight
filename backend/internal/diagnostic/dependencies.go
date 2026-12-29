package diagnostic

import (
	"context"
	"net"
	"net/url"
	"regexp"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/twmb/franz-go/pkg/kgo"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Only the runtime login can make this probe succeed. An admin login is not a valid substitute.
func allowedDatabase(dsn string) bool {
	u, err := url.Parse(dsn)
	if err != nil || (u.Scheme != "postgres" && u.Scheme != "postgresql") || u.Hostname() == "" ||
		u.User.Username() != "ripplesight_business_runtime" || !databaseName.MatchString(u.Path) {
		return false
	}
	for key := range u.Query() {
		if key != "sslmode" {
			return false
		}
	}
	return true
}

var databaseName = regexp.MustCompile(`^/(ripplesight|hotkey_test_[a-z0-9_]+)$`)

func probeDatabase(ctx context.Context, dsn string) bool {
	if !allowedDatabase(dsn) {
		return false
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{DisableAutomaticPing: true, Logger: logger.Discard})
	if err != nil {
		return false
	}
	pool, err := db.DB()
	if err != nil {
		return false
	}
	defer pool.Close()
	var allowed bool
	result := db.WithContext(ctx).Raw(`
 SELECT current_user = 'ripplesight_business_runtime'
 AND current_schema = 'business'
 AND has_schema_privilege('business','USAGE')
 AND NOT has_schema_privilege('business','CREATE')
 AND NOT has_schema_privilege('agent','USAGE')
 AND NOT has_schema_privilege('agent','CREATE')
 AND NOT has_schema_privilege('public','CREATE')`).Scan(&allowed)
	return result.Error == nil && allowed
}

func probeRedis(ctx context.Context, addr string) bool {
	if _, _, err := net.SplitHostPort(addr); err != nil {
		return false
	}
	client := redis.NewClient(&redis.Options{Addr: addr, DialTimeout: time.Second, ReadTimeout: time.Second, WriteTimeout: time.Second, MaxRetries: -1, ContextTimeoutEnabled: true})
	defer client.Close()
	result, err := client.Ping(ctx).Result()
	return err == nil && result == "PONG"
}

func probeKafka(ctx context.Context, addr string) bool {
	if _, _, err := net.SplitHostPort(addr); err != nil {
		return false
	}
	client, err := kgo.NewClient(kgo.SeedBrokers(addr), kgo.DialTimeout(time.Second), kgo.RequestRetries(0))
	if err != nil {
		return false
	}
	defer client.Close()
	return client.Ping(ctx) == nil
}
