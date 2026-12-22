package sonarr_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/glefebvre/stalkeer/internal/circuitbreaker"
	"github.com/glefebvre/stalkeer/internal/external/sonarr"
)

func TestPing(t *testing.T) {
	release := make(chan struct{})
	answer := func(status int) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet || r.URL.Path != "/base/ping" {
				t.Errorf("unexpected request %s %s", r.Method, r.URL.Path)
			}
			if key := r.Header.Get("X-Api-Key"); key != "" {
				t.Error("the health check must not carry the API key")
			}
			w.WriteHeader(status)
		}
	}

	tests := []struct {
		name    string
		handler http.HandlerFunc // nil: nothing listens
		wantErr bool
	}{
		{name: "200", handler: answer(http.StatusOK)},
		{name: "401", handler: answer(http.StatusUnauthorized)},
		{name: "404", handler: answer(http.StatusNotFound)},
		{name: "500", handler: answer(http.StatusInternalServerError), wantErr: true},
		{name: "connection refused", wantErr: true},
		{name: "timeout", handler: func(http.ResponseWriter, *http.Request) { <-release }, wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := httptest.NewServer(tt.handler)
			defer srv.Close()
			if tt.handler == nil {
				srv.Close()
			}

			// One failure would open this breaker, and an open one rejects calls.
			breaker := circuitbreaker.New(circuitbreaker.Config{MaxFailures: 1, Timeout: time.Minute})
			client := sonarr.New(sonarr.Config{BaseURL: srv.URL + "/base", APIKey: "k", Timeout: 100 * time.Millisecond, Breaker: breaker})

			err := client.Ping(context.Background())
			if tt.name == "timeout" {
				release <- struct{}{} // let the handler return before Close
			}
			if (err != nil) != tt.wantErr {
				t.Errorf("Ping() error = %v, wantErr %v", err, tt.wantErr)
			}
			if state := breaker.State(); state != circuitbreaker.StateClosed {
				t.Errorf("breaker state = %v, want closed", state)
			}
		})
	}

	t.Run("an open breaker does not block it", func(t *testing.T) {
		srv := httptest.NewServer(answer(http.StatusOK))
		defer srv.Close()

		breaker := circuitbreaker.New(circuitbreaker.Config{MaxFailures: 1, Timeout: time.Minute})
		_ = breaker.Execute(func() error { return context.DeadlineExceeded })
		client := sonarr.New(sonarr.Config{BaseURL: srv.URL + "/base", APIKey: "k", Breaker: breaker})

		if err := client.Ping(context.Background()); err != nil {
			t.Errorf("Ping() error = %v", err)
		}
		if state := breaker.State(); state != circuitbreaker.StateOpen {
			t.Errorf("breaker state = %v, want still open", state)
		}
	})
}
