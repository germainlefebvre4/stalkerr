package models

import (
	"go/ast"
	"go/parser"
	"go/token"
	"strings"
	"testing"
	"time"
)

func TestProcessedLine_TableName(t *testing.T) {
	line := ProcessedLine{}
	expected := "processed_lines"
	if line.TableName() != expected {
		t.Errorf("expected table name %s, got %s", expected, line.TableName())
	}
}

func TestMovie_TableName(t *testing.T) {
	movie := Movie{}
	expected := "movies"
	if movie.TableName() != expected {
		t.Errorf("expected table name %s, got %s", expected, movie.TableName())
	}
}

func TestTVShow_TableName(t *testing.T) {
	tvshow := TVShow{}
	expected := "tvshows"
	if tvshow.TableName() != expected {
		t.Errorf("expected table name %s, got %s", expected, tvshow.TableName())
	}
}

func TestContentType_Constants(t *testing.T) {
	tests := []struct {
		contentType ContentType
		expected    string
	}{
		{ContentTypeMovies, "movies"},
		{ContentTypeTVShows, "tvshows"},
		{ContentTypeChannels, "channels"},
		{ContentTypeUncategorized, "uncategorized"},
	}

	for _, tc := range tests {
		if string(tc.contentType) != tc.expected {
			t.Errorf("expected %s, got %s", tc.expected, tc.contentType)
		}
	}
}

func TestProcessingState_Constants(t *testing.T) {
	tests := []struct {
		state    ProcessingState
		expected string
	}{
		{StateProcessed, "processed"},
		{StatePending, "pending"},
		{StateDownloading, "downloading"},
		{StateDownloaded, "downloaded"},
		{StateFailed, "failed"},
		{StateCancelled, "cancelled"},
	}

	for _, tc := range tests {
		if string(tc.state) != tc.expected {
			t.Errorf("expected %s, got %s", tc.expected, tc.state)
		}
	}
}

func TestProcessedLine_Creation(t *testing.T) {
	lineURL := "http://example.com/stream"
	now := time.Now()

	line := ProcessedLine{
		LineContent: "#EXTINF:-1 tvg-name=\"Test Movie\" group-title=\"Movies\",Test Movie",
		LineURL:     &lineURL,
		LineHash:    "abc123",
		SourceName:  "provider-a",
		TvgName:     "Test Movie",
		GroupTitle:  "Movies",
		ProcessedAt: now,
		ContentType: ContentTypeMovies,
		State:       StateProcessed,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	if line.TvgName != "Test Movie" {
		t.Errorf("expected TvgName 'Test Movie', got %s", line.TvgName)
	}
	if line.ContentType != ContentTypeMovies {
		t.Errorf("expected ContentType movies, got %s", line.ContentType)
	}
	if line.State != StateProcessed {
		t.Errorf("expected State processed, got %s", line.State)
	}
	if line.SourceName != "provider-a" {
		t.Errorf("expected SourceName 'provider-a', got %s", line.SourceName)
	}
}

func TestMovie_Creation(t *testing.T) {
	genres := "[\"Action\", \"Thriller\"]"
	duration := 120
	now := time.Now()

	movie := Movie{
		TMDBID:     12345,
		TMDBTitle:  "Test Movie",
		TMDBYear:   2024,
		TMDBGenres: &genres,
		Duration:   &duration,
		CreatedAt:  now,
		UpdatedAt:  now,
	}

	if movie.TMDBID != 12345 {
		t.Errorf("expected TMDBID 12345, got %d", movie.TMDBID)
	}
	if movie.TMDBTitle != "Test Movie" {
		t.Errorf("expected TMDBTitle 'Test Movie', got %s", movie.TMDBTitle)
	}
	if *movie.Duration != 120 {
		t.Errorf("expected Duration 120, got %d", *movie.Duration)
	}
}

func TestTVShow_Creation(t *testing.T) {
	genres := "[\"Drama\", \"Comedy\"]"
	season := 1
	episode := 5
	now := time.Now()

	tvshow := TVShow{
		TMDBID:     67890,
		TMDBTitle:  "Test Show",
		TMDBYear:   2024,
		TMDBGenres: &genres,
		Season:     &season,
		Episode:    &episode,
		CreatedAt:  now,
		UpdatedAt:  now,
	}

	if tvshow.TMDBID != 67890 {
		t.Errorf("expected TMDBID 67890, got %d", tvshow.TMDBID)
	}
	if *tvshow.Season != 1 {
		t.Errorf("expected Season 1, got %d", *tvshow.Season)
	}
	if *tvshow.Episode != 5 {
		t.Errorf("expected Episode 5, got %d", *tvshow.Episode)
	}
}

func TestDownloadInfo_IsEligibleForResume_Cancelled(t *testing.T) {
	d := DownloadInfo{Status: string(DownloadStatusCancelled)}
	if d.IsEligibleForResume(0, time.Hour) {
		t.Error("expected IsEligibleForResume to return false for status cancelled")
	}
}

func TestManualMapping_TableName(t *testing.T) {
	mapping := ManualMapping{}
	expected := "manual_mappings"
	if mapping.TableName() != expected {
		t.Errorf("expected table name %s, got %s", expected, mapping.TableName())
	}
}

func TestManualMapping_Creation(t *testing.T) {
	season := 2
	episode := 10
	now := time.Now()

	mapping := ManualMapping{
		TvgName:     "Test TvgName",
		GroupTitle:  "Test Group",
		ContentType: ContentTypeTVShows,
		TMDBID:      9999,
		Season:      &season,
		Episode:     &episode,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	if mapping.TvgName != "Test TvgName" {
		t.Errorf("expected TvgName 'Test TvgName', got %s", mapping.TvgName)
	}
	if mapping.ContentType != ContentTypeTVShows {
		t.Errorf("expected ContentType tvshows, got %s", mapping.ContentType)
	}
	if mapping.TMDBID != 9999 {
		t.Errorf("expected TMDBID 9999, got %d", mapping.TMDBID)
	}
	if *mapping.Season != 2 {
		t.Errorf("expected Season 2, got %d", *mapping.Season)
	}
	if *mapping.Episode != 10 {
		t.Errorf("expected Episode 10, got %d", *mapping.Episode)
	}
}

// AllProcessingStates must list every ProcessingState constant declared in
// processed_line.go so per-state aggregates cannot silently miss a new state.
func TestAllProcessingStatesListsEveryConstant(t *testing.T) {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "processed_line.go", nil, 0)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	declared := map[string]bool{}
	for _, decl := range file.Decls {
		gen, ok := decl.(*ast.GenDecl)
		if !ok || gen.Tok != token.CONST {
			continue
		}
		for _, spec := range gen.Specs {
			vs := spec.(*ast.ValueSpec)
			if id, ok := vs.Type.(*ast.Ident); ok && id.Name == "ProcessingState" {
				for _, v := range vs.Values {
					declared[strings.Trim(v.(*ast.BasicLit).Value, `"`)] = true
				}
			}
		}
	}
	listed := map[string]bool{}
	for _, st := range AllProcessingStates {
		listed[string(st)] = true
	}
	for name := range declared {
		if !listed[name] {
			t.Errorf("ProcessingState %q is not in AllProcessingStates", name)
		}
	}
	if len(declared) != len(listed) {
		t.Errorf("declared %d states, AllProcessingStates lists %d", len(declared), len(listed))
	}
}
