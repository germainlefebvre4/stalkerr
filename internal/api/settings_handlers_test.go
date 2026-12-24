package api

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/glefebvre/stalkeer/internal/config"
	"github.com/glefebvre/stalkeer/internal/logger"
	"github.com/glefebvre/stalkeer/internal/settings"
)

func setupSettingsTestConfig() {
	config.SetConfig(&config.Config{
		Radarr: config.RadarrConfig{
			URL:     "http://file-radarr.example.com",
			Enabled: true,
		},
		Database: config.DatabaseConfig{
			Host:     "db-host",
			Port:     5432,
			User:     "stalkeer",
			Password: "s3cret-db-pass",
			DBName:   "stalkeer",
			SSLMode:  "disable",
		},
		API:     config.APIConfig{Port: 8080},
		Metrics: config.MetricsConfig{Enabled: false, Port: 8081, Path: "/metrics"},
	})
}

func TestListSettings_ReturnsEffectiveValuesWithOrigin(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	req, _ := http.NewRequest("GET", "/api/v1/settings", nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	var body struct {
		Settings []SettingsFieldResponse `json:"settings"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}

	var radarrURL *SettingsFieldResponse
	for i := range body.Settings {
		if body.Settings[i].Key == "radarr.url" {
			radarrURL = &body.Settings[i]
		}
	}
	if radarrURL == nil {
		t.Fatal("expected radarr.url in settings list")
	}
	if radarrURL.Value != "http://file-radarr.example.com" {
		t.Errorf("radarr.url value = %v, want file value", radarrURL.Value)
	}
	if radarrURL.Origin != "config" {
		t.Errorf("radarr.url origin = %q, want config", radarrURL.Origin)
	}
}

func TestSetSettingsField_SuccessUpdatesOriginToInterface(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"http://override.example.com"`)})
	req, _ := http.NewRequest("PUT", "/api/v1/settings/radarr.url", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	var field SettingsFieldResponse
	if err := json.Unmarshal(w.Body.Bytes(), &field); err != nil {
		t.Fatalf("failed to unmarshal response: %v", err)
	}
	if field.Origin != "interface" {
		t.Errorf("origin = %q, want interface", field.Origin)
	}
	if field.Value != "http://override.example.com" {
		t.Errorf("value = %v, want override", field.Value)
	}
}

// adaptive-download-throttling's new scalar settings fields are exposed
// through the existing generic settings-override endpoints with no
// dedicated handler code, exactly like every other Tier-1 field.
func TestSetSettingsField_NewAdaptiveThrottlingFieldsRoundTrip(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	cases := []struct {
		key   string
		raw   string
		value interface{}
	}{
		{"downloads.throttle_rate_kbps", `2048`, float64(2048)},
		{"jellyfin.playback_check_enabled", `true`, true},
		{"jellyfin.playback_action", `"stop"`, "stop"},
		{"jellyfin.playback_poll_interval_seconds", `45`, float64(45)},
	}

	for _, c := range cases {
		body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(c.raw)})
		req, _ := http.NewRequest("PUT", "/api/v1/settings/"+c.key, bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		server.router.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("key %q: expected 200, got %d: %s", c.key, w.Code, w.Body.String())
		}
		var field SettingsFieldResponse
		json.Unmarshal(w.Body.Bytes(), &field)
		if field.Origin != "interface" {
			t.Errorf("key %q: origin = %q, want interface", c.key, field.Origin)
		}
		if field.Value != c.value {
			t.Errorf("key %q: value = %v (%T), want %v (%T)", c.key, field.Value, field.Value, c.value, c.value)
		}
		if field.RestartRequired {
			t.Errorf("key %q: must not be restart-required", c.key)
		}
	}

	// Also confirm they appear in the generic list endpoint.
	listReq, _ := http.NewRequest("GET", "/api/v1/settings", nil)
	listW := httptest.NewRecorder()
	server.router.ServeHTTP(listW, listReq)
	var body struct {
		Settings []SettingsFieldResponse `json:"settings"`
	}
	json.Unmarshal(listW.Body.Bytes(), &body)
	found := make(map[string]bool)
	for _, f := range body.Settings {
		found[f.Key] = true
	}
	for _, c := range cases {
		if !found[c.key] {
			t.Errorf("expected %q in GET /api/v1/settings response", c.key)
		}
	}
}

func TestSetSettingsField_UnknownKeyReturns404(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"value"`)})
	req, _ := http.NewRequest("PUT", "/api/v1/settings/does.not.exist", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d: %s", w.Code, w.Body.String())
	}
	var errResp ErrorResponse
	json.Unmarshal(w.Body.Bytes(), &errResp)
	if errResp.Error != "unknown_settings_field" {
		t.Errorf("error code = %q, want unknown_settings_field", errResp.Error)
	}
}

func TestSetSettingsField_BootstrapKeyReturns400(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"evil-host"`)})
	req, _ := http.NewRequest("PUT", "/api/v1/settings/database.host", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d: %s", w.Code, w.Body.String())
	}
	var errResp ErrorResponse
	json.Unmarshal(w.Body.Bytes(), &errResp)
	if errResp.Error != "bootstrap_field_readonly" {
		t.Errorf("error code = %q, want bootstrap_field_readonly", errResp.Error)
	}
}

func TestClearSettingsField_RevertsToConfigValue(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	putBody, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"http://override.example.com"`)})
	putReq, _ := http.NewRequest("PUT", "/api/v1/settings/radarr.url", bytes.NewBuffer(putBody))
	putReq.Header.Set("Content-Type", "application/json")
	server.router.ServeHTTP(httptest.NewRecorder(), putReq)

	delReq, _ := http.NewRequest("DELETE", "/api/v1/settings/radarr.url", nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, delReq)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var field SettingsFieldResponse
	json.Unmarshal(w.Body.Bytes(), &field)
	if field.Origin != "config" {
		t.Errorf("origin after clear = %q, want config", field.Origin)
	}
	if field.Value != "http://file-radarr.example.com" {
		t.Errorf("value after clear = %v, want file value", field.Value)
	}
}

func TestGetBootstrapSettings_MasksDatabasePassword(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	req, _ := http.NewRequest("GET", "/api/v1/settings/origin", nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var body struct {
		Bootstrap []BootstrapFieldResponse `json:"bootstrap"`
	}
	json.Unmarshal(w.Body.Bytes(), &body)

	var password *BootstrapFieldResponse
	for i := range body.Bootstrap {
		if body.Bootstrap[i].Key == "database.password" {
			password = &body.Bootstrap[i]
		}
	}
	if password == nil {
		t.Fatal("expected database.password in bootstrap response")
	}
	if password.Value != nil {
		t.Errorf("expected database.password value to be omitted, got %v", password.Value)
	}
	if password.IsSet == nil || !*password.IsSet {
		t.Error("expected database.password IsSet=true")
	}
	if password.Origin != "config" {
		t.Errorf("database.password origin = %q, want config", password.Origin)
	}
}

func TestSetSettingsField_LoggingOverrideAppliesLiveWithoutRestart(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()

	// Baseline: app logging at "error", so a Debug call produces no output.
	logger.InitializeLoggersWithFormat("error", "error", "json")

	origStdout := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w
	defer func() { os.Stdout = origStdout }()

	server := NewServer()
	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"debug"`)})
	req, _ := http.NewRequest("PUT", "/api/v1/settings/logging.app.level", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	respW := httptest.NewRecorder()
	server.router.ServeHTTP(respW, req)
	if respW.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", respW.Code, respW.Body.String())
	}

	logger.AppLogger().Debug("visible-after-live-override")

	w.Close()
	os.Stdout = origStdout
	var buf bytes.Buffer
	io.Copy(&buf, r)

	if !strings.Contains(buf.String(), "visible-after-live-override") {
		t.Errorf("expected debug log to be emitted immediately after the override, without a restart; got: %q", buf.String())
	}
}

func TestListSettings_RestartRequiredFlagMatchesExactFieldSet(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	req, _ := http.NewRequest("GET", "/api/v1/settings", nil)
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)

	var body struct {
		Settings []SettingsFieldResponse `json:"settings"`
	}
	json.Unmarshal(w.Body.Bytes(), &body)

	expectedRestartRequired := map[string]bool{
		"tmdb.api_key":               true,
		"tmdb.language":              true,
		"tmdb.requests_per_second":   true,
		"downloads.timeout":          true,
		"downloads.retry_attempts":   true,
		"downloads.min_file_size_mb": true,
	}
	for _, f := range body.Settings {
		want := expectedRestartRequired[f.Key]
		if f.RestartRequired != want {
			t.Errorf("field %q: restart_required = %v, want %v", f.Key, f.RestartRequired, want)
		}
	}
}

// 10.2: an override set through the settings API must be visible to
// whatever calls settings.Effective() next, with no restart of any
// long-lived process in between - this is exactly what a freshly-invoked
// CLI command (process/download/m3u-download) does on every run, since
// every Tier-1 call site now reads settings.Effective() instead of
// config.Get() (see design.md's Migration Plan and tasks 6.1/6.2).
func TestSettingsOverride_VisibleToEffectiveConfigWithoutRestart(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"http://cli-visible-override.example.com"`)})
	req, _ := http.NewRequest("PUT", "/api/v1/settings/radarr.url", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}

	eff := settings.Effective()
	if eff.Radarr.URL != "http://cli-visible-override.example.com" {
		t.Errorf("expected settings.Effective() to reflect the override set via the API, got %q", eff.Radarr.URL)
	}
}

// PUT to a bootstrap field via the settings endpoint must not succeed for
// any of the enumerated bootstrap keys, not just database.host.
func TestSetSettingsField_RejectsEveryBootstrapKey(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	for _, key := range []string{
		"database.host", "database.port", "database.user", "database.password",
		"database.dbname", "database.sslmode", "api.port", "metrics.port",
		"metrics.enabled", "metrics.path",
	} {
		body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"x"`)})
		req, _ := http.NewRequest("PUT", "/api/v1/settings/"+key, bytes.NewBuffer(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		server.router.ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Errorf("key %q: expected 400, got %d", key, w.Code)
		}
	}
}

// The MDBList key is sensitive (never echoed back) and takes effect without a
// restart (restart_required false), per the app-settings spec.
func TestSettings_MDBListAPIKeyIsMaskedAndNotRestartRequired(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	server := NewServer()

	body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(`"super-secret-mdblist-key"`)})
	put, _ := http.NewRequest("PUT", "/api/v1/settings/mdblist.api_key", bytes.NewBuffer(body))
	put.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	server.router.ServeHTTP(w, put)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	if strings.Contains(w.Body.String(), "super-secret-mdblist-key") {
		t.Errorf("PUT response must not echo the raw key: %s", w.Body.String())
	}

	get, _ := http.NewRequest("GET", "/api/v1/settings", nil)
	w = httptest.NewRecorder()
	server.router.ServeHTTP(w, get)
	if strings.Contains(w.Body.String(), "super-secret-mdblist-key") {
		t.Errorf("settings list must not contain the raw key: %s", w.Body.String())
	}

	var list struct {
		Settings []SettingsFieldResponse `json:"settings"`
	}
	json.Unmarshal(w.Body.Bytes(), &list)
	var found *SettingsFieldResponse
	for i := range list.Settings {
		if list.Settings[i].Key == "mdblist.api_key" {
			found = &list.Settings[i]
		}
	}
	if found == nil {
		t.Fatal("expected mdblist.api_key in settings list")
	}
	if !found.Sensitive || found.IsSet == nil || !*found.IsSet || found.Value != nil {
		t.Errorf("mdblist.api_key must be sensitive, set and valueless, got %+v", found)
	}
	if found.RestartRequired {
		t.Error("mdblist.api_key must not require a restart")
	}
	if found.Origin != "interface" {
		t.Errorf("origin = %q, want interface", found.Origin)
	}
}

func TestSettingsSuggestionsMaxResults_ListedSetAndRefused(t *testing.T) {
	setupTestDB(t)
	setupSettingsTestConfig()
	config.Get().Suggestions.MaxResults = 100
	server := NewServer()

	put := func(key, value string) *httptest.ResponseRecorder {
		body, _ := json.Marshal(SetSettingsFieldRequest{Value: json.RawMessage(value)})
		req, _ := http.NewRequest("PUT", "/api/v1/settings/"+key, bytes.NewBuffer(body))
		w := httptest.NewRecorder()
		server.router.ServeHTTP(w, req)
		return w
	}
	listed := func() SettingsFieldResponse {
		t.Helper()
		req, _ := http.NewRequest("GET", "/api/v1/settings", nil)
		w := httptest.NewRecorder()
		server.router.ServeHTTP(w, req)
		var body struct {
			Settings []SettingsFieldResponse `json:"settings"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("failed to unmarshal response: %v", err)
		}
		for _, f := range body.Settings {
			if f.Key == "suggestions.max_results" {
				return f
			}
		}
		t.Fatal("expected suggestions.max_results in settings list")
		return SettingsFieldResponse{}
	}

	if f := listed(); f.Value != float64(100) || f.Origin != "config" || f.RestartRequired || f.Sensitive {
		t.Errorf("unoverridden field = %+v, want value 100, origin config, no restart", f)
	}

	for _, value := range []string{`0`, `-5`, `1.5`, `"fifty"`} {
		w := put("suggestions.max_results", value)
		if w.Code != http.StatusBadRequest || !strings.Contains(w.Body.String(), "invalid_settings_value") {
			t.Errorf("PUT %s = %d %s, want 400 invalid_settings_value", value, w.Code, w.Body.String())
		}
	}
	if f := listed(); f.Origin != "config" {
		t.Errorf("origin after refused values = %q, want config", f.Origin)
	}

	if w := put("suggestions.max_results", `50`); w.Code != http.StatusOK {
		t.Fatalf("PUT 50 = %d: %s", w.Code, w.Body.String())
	}
	if f := listed(); f.Value != float64(50) || f.Origin != "interface" {
		t.Errorf("overridden field = %+v, want value 50, origin interface", f)
	}

	if w := put("suggestions.discovery_window", `50`); w.Code != http.StatusNotFound {
		t.Errorf("PUT discovery_window = %d, want 404 unknown field", w.Code)
	}
}
