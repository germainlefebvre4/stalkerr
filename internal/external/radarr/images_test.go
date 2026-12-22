package radarr

import (
	"encoding/json"
	"os"
	"testing"
)

func TestTMDBPosterPath_RadarrSample(t *testing.T) {
	raw, err := os.ReadFile("testdata/movie_images.json")
	if err != nil {
		t.Fatalf("failed to read the sample: %v", err)
	}
	var movies []Movie
	if err := json.Unmarshal(raw, &movies); err != nil {
		t.Fatalf("failed to decode the sample: %v", err)
	}
	if got, want := movies[0].TMDBPosterPath(), "/zSqJ1qFq8NXFfi7JeIYMlzyR0dx.jpg"; got != want {
		t.Errorf("expected %q, got %q", want, got)
	}
}

func TestTMDBPosterPath(t *testing.T) {
	const remote = "https://image.tmdb.org/t/p/original/a.jpg"
	for name, tc := range map[string]struct {
		images []Image
		want   string
	}{
		"cover type in another case": {[]Image{{CoverType: "Poster", RemoteURL: remote}}, "/a.jpg"},
		"poster after other artwork": {[]Image{{CoverType: "fanart", RemoteURL: "https://image.tmdb.org/t/p/original/f.jpg"}, {CoverType: "poster", RemoteURL: remote}}, "/a.jpg"},
		"another host":               {[]Image{{CoverType: "poster", RemoteURL: "https://artworks.thetvdb.com/a.jpg"}}, ""},
		"empty remote URL":           {[]Image{{CoverType: "poster"}}, ""},
		"no file in the URL":         {[]Image{{CoverType: "poster", RemoteURL: "https://image.tmdb.org"}}, ""},
		"no poster entry":            {[]Image{{CoverType: "fanart", RemoteURL: remote}}, ""},
		"no images":                  {nil, ""},
	} {
		if got := (Movie{Images: tc.images}).TMDBPosterPath(); got != tc.want {
			t.Errorf("%s: expected %q, got %q", name, tc.want, got)
		}
	}
}
