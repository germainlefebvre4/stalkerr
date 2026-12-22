package config

import (
	"testing"

	"github.com/spf13/viper"
)

func TestParseDatabaseURLOptions(t *testing.T) {
	tests := []struct {
		name, url, dbname, sslmode string
	}{
		{"no option", "postgres://user:pass@db:5432/stalkerr", "stalkerr", ""},
		{"sslmode", "postgres://user:pass@db:5432/stalkerr?sslmode=require", "stalkerr", "require"},
		{"other option", "postgresql://user:pass@db:5432/stalkerr?connect_timeout=5", "stalkerr", ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			viper.Reset()
			t.Cleanup(viper.Reset)

			parseDatabaseURL(tt.url)

			if got := viper.GetString("database.dbname"); got != tt.dbname {
				t.Errorf("dbname = %q, want %q", got, tt.dbname)
			}
			if got := viper.GetString("database.sslmode"); got != tt.sslmode {
				t.Errorf("sslmode = %q, want %q", got, tt.sslmode)
			}
		})
	}
}
