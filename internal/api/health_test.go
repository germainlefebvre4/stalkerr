package api

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/require"
)

// The dashboard probes health under /api/v1 so that it is routed like the rest
// of the API; /health stays for the container and Kubernetes probes.
func TestHealthCheck_ServedOnBothPaths(t *testing.T) {
	setupTestDB(t)
	server := NewServer()

	for path, cacheControl := range map[string]string{"/health": "", "/api/v1/health": "no-store"} {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		server.ServeHTTP(w, req)

		require.Equal(t, http.StatusOK, w.Code, path)
		require.JSONEq(t, `{"status":"healthy"}`, w.Body.String(), path)
		require.Equal(t, cacheControl, w.Header().Get("Cache-Control"), path)
	}
}
